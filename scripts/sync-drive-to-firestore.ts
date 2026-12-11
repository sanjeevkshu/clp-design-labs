import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractDriveFolderId,
  fetchDriveTextFile,
  parseClpMarkdownSidecar,
  scanDriveFolderTree,
} from '../src/lib/drive.ts';
import {
  buildDriveMediaRecord,
  DEFAULT_SYNC_AUTHOR_ID,
  DEFAULT_SYNC_AUTHOR_NAME,
  fromFirestoreDocument,
  isDriveCoverPosterFile,
  isDriveSyncedDocId,
  matchDriveSidecar,
  planDriveSyncDiff,
  toFirestoreFields,
  type ExistingSyncedDoc,
  type FirestoreRestValue,
  type SyncedDriveRecord,
} from '../src/lib/driveSyncCore.ts';

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

const DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function parseServiceAccountJson(raw: string): ServiceAccountKey {
  const trimmed = raw.trim();
  let jsonText = trimmed;
  if (!trimmed.startsWith('{')) {
    // Allow base64-encoded service account JSON in GitHub Secrets
    jsonText = Buffer.from(trimmed, 'base64').toString('utf8');
  }
  const parsed = JSON.parse(jsonText) as Partial<ServiceAccountKey>;
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error(
      'GOOGLE_SERVICE_ACCOUNT_JSON must contain valid "client_email" and "private_key" fields.'
    );
  }
  return {
    client_email: parsed.client_email,
    private_key: parsed.private_key.replace(/\\n/g, '\n'),
    token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
  };
}

function loadDefaultFirebaseConfig(): FirebaseAppletConfig {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const configPath = path.resolve(scriptDir, '..', 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

/**
 * Exchanges a signed RS256 Service Account JWT for a short-lived Google OAuth2 access token.
 * Zero external packages required (uses Node.js built-in node:crypto).
 */
async function mintGoogleAccessToken(
  serviceAccount: ServiceAccountKey,
  scopes: string[]
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const tokenUri = serviceAccount.token_uri || 'https://oauth2.googleapis.com/token';

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: scopes.join(' '),
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(serviceAccount.private_key));
  const assertion = `${signingInput}.${signature}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Google OAuth token exchange failed with status ${res.status}.`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Google OAuth token response did not include an access_token.');
  }
  return data.access_token;
}

function getFirestoreDocumentsBaseUrl(projectId: string, databaseId: string): string {
  const safeProject = encodeURIComponent(projectId);
  const safeDb = encodeURIComponent(databaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${safeProject}/databases/${safeDb}/documents`;
}

async function listExistingDriveMediaDocs(
  accessToken: string,
  baseUrl: string
): Promise<ExistingSyncedDoc[]> {
  const docs: ExistingSyncedDoc[] = [];
  let pageToken = '';

  do {
    const params = new URLSearchParams({ pageSize: '100' });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(`${baseUrl}/media_items?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 404) {
      return [];
    }
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Firestore list media_items failed (${res.status}): ${errText.slice(0, 240)}`);
    }

    const data = (await res.json()) as {
      documents?: Array<{ name: string; fields?: Record<string, FirestoreRestValue> }>;
      nextPageToken?: string;
    };

    for (const rawDoc of data.documents || []) {
      const parsed = fromFirestoreDocument(rawDoc);
      if (isDriveSyncedDocId(parsed.docId)) {
        docs.push(parsed);
      }
    }

    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return docs;
}

async function upsertFirestoreMediaDoc(
  accessToken: string,
  baseUrl: string,
  record: SyncedDriveRecord,
  meta: {
    authorId: string;
    authorName: string;
    createdAtIso: string;
    updatedAtIso: string;
    collectionIdOverride?: string;
    moderationNote?: string;
    moderatedBy?: string;
  }
): Promise<void> {
  const url = `${baseUrl}/media_items/${encodeURIComponent(record.docId)}`;
  const fields = toFirestoreFields(record, meta);

  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Firestore upsert failed for ${record.docId} (${res.status}): ${errText.slice(0, 240)}`
    );
  }
}

async function archiveFirestoreMediaDoc(
  accessToken: string,
  baseUrl: string,
  docId: string,
  updatedAtIso: string
): Promise<void> {
  const params = new URLSearchParams();
  params.append('updateMask.fieldPaths', 'status');
  params.append('updateMask.fieldPaths', 'updatedAt');

  const url = `${baseUrl}/media_items/${encodeURIComponent(docId)}?${params.toString()}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        status: { stringValue: 'archived' },
        updatedAt: { timestampValue: updatedAtIso },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Firestore archive failed for ${docId} (${res.status}): ${errText.slice(0, 240)}`
    );
  }
}

function writeGitHubStepSummary(lines: string[]): void {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  try {
    fs.appendFileSync(summaryPath, `${lines.join('\n')}\n`, 'utf8');
  } catch {
    // Ignore non-critical summary write errors
  }
}

async function run(): Promise<void> {
  const preMintedAccessToken = (process.env.GOOGLE_ACCESS_TOKEN || '').trim();
  const rawServiceAccount = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '';
  const rawRootFolder = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID || '';
  const dryRun = (process.env.CLP_SYNC_DRY_RUN || '').toLowerCase() === 'true';
  const allowArchive = (process.env.CLP_SYNC_ARCHIVE_MISSING || 'true').toLowerCase() !== 'false';
  const authorId = (process.env.CLP_SYNC_AUTHOR_ID || DEFAULT_SYNC_AUTHOR_ID)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const authorName = process.env.CLP_SYNC_AUTHOR_NAME || DEFAULT_SYNC_AUTHOR_NAME;

  if (!preMintedAccessToken && !rawServiceAccount.trim()) {
    throw new Error(
      'Missing Google Cloud credentials. Configure keyless Workload Identity Federation (GCP_WORKLOAD_IDENTITY_PROVIDER + GCP_SERVICE_ACCOUNT_EMAIL) or GOOGLE_SERVICE_ACCOUNT_JSON in GitHub Actions.'
    );
  }

  const rootFolderId = extractDriveFolderId(rawRootFolder);
  if (!rootFolderId || !/^[a-zA-Z0-9_-]{10,128}$/.test(rootFolderId)) {
    throw new Error(
      'Missing or invalid GOOGLE_DRIVE_ROOT_FOLDER_ID. Provide the clp-design-lab folder ID or full Google Drive folder URL.'
    );
  }

  const defaults = loadDefaultFirebaseConfig();
  const projectId = (process.env.FIREBASE_PROJECT_ID || defaults.projectId || '').trim();
  const databaseId = (
    process.env.FIREBASE_DATABASE_ID ||
    defaults.firestoreDatabaseId ||
    '(default)'
  ).trim();

  if (!projectId) {
    throw new Error(
      'Missing FIREBASE_PROJECT_ID (and firebase-applet-config.json did not define projectId).'
    );
  }

  console.log(
    `[CLP Drive Sync] Starting ${dryRun ? 'DRY-RUN ' : ''}sync for project "${projectId}" (database "${databaseId}") via ${preMintedAccessToken ? 'keyless OIDC/WIF token' : 'service account JWT'}...`
  );

  const accessToken = preMintedAccessToken
    ? preMintedAccessToken
    : await mintGoogleAccessToken(parseServiceAccountJson(rawServiceAccount), [
        DRIVE_READONLY_SCOPE,
        FIRESTORE_SCOPE,
      ]);

  const scan = await scanDriveFolderTree(accessToken, rootFolderId);
  console.log(
    `[CLP Drive Sync] Scanned root "${scan.rootFolder.name}": ${scan.subfolders.length} subfolders, ${scan.files.length} media files, ${scan.sidecars.length} .md sidecars.`
  );

  const scannedRecords: SyncedDriveRecord[] = [];
  let pairedSidecarCount = 0;
  let filenameInferredCount = 0;
  let coverPosterCount = 0;

  for (const file of scan.files) {
    const isCoverPoster = Boolean(isDriveCoverPosterFile(file, scan.rootFolder.name));
    let parsedSidecar = {};

    // Poster images and poster videos skip .md metadata sidecar lookup completely
    if (!isCoverPoster) {
      const matchedSidecar = matchDriveSidecar(file, scan.sidecars);
      if (matchedSidecar) {
        try {
          const rawMd = await fetchDriveTextFile(accessToken, matchedSidecar.id);
          parsedSidecar = parseClpMarkdownSidecar(rawMd);
          pairedSidecarCount += 1;
        } catch {
          console.warn(`[CLP Drive Sync] Could not read sidecar "${matchedSidecar.name}"; inferring from filename.`);
          filenameInferredCount += 1;
        }
      } else {
        filenameInferredCount += 1;
      }
    }

    const record = buildDriveMediaRecord({
      file,
      parsedSidecar,
      rootFolderName: scan.rootFolder.name,
      status: 'approved',
    });

    if (record.isCoverPoster) {
      coverPosterCount += 1;
    }
    scannedRecords.push(record);
  }

  const baseUrl = getFirestoreDocumentsBaseUrl(projectId, databaseId);
  const existingDriveDocs = await listExistingDriveMediaDocs(accessToken, baseUrl);
  const plan = planDriveSyncDiff(scannedRecords, existingDriveDocs, { allowArchive });

  console.log(
    `[CLP Drive Sync] Diff summary — create: ${plan.toCreate.length}, update: ${plan.toUpdate.length}, archive: ${plan.toArchive.length}, unchanged: ${plan.unchanged.length} (cover posters: ${coverPosterCount}, .md paired: ${pairedSidecarCount}, filename-inferred: ${filenameInferredCount}).`
  );

  const nowIso = new Date().toISOString();

  if (!dryRun) {
    for (const record of plan.toCreate) {
      await upsertFirestoreMediaDoc(accessToken, baseUrl, record, {
        authorId,
        authorName,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }

    for (const { record, existing } of plan.toUpdate) {
      await upsertFirestoreMediaDoc(accessToken, baseUrl, record, {
        authorId: existing.authorId || authorId,
        authorName: existing.authorName || authorName,
        createdAtIso: existing.createdAt || nowIso,
        updatedAtIso: nowIso,
        collectionIdOverride: existing.collectionId ?? '',
        moderationNote: existing.moderationNote ?? '',
        moderatedBy: existing.moderatedBy ?? '',
      });
    }

    for (const stale of plan.toArchive) {
      await archiveFirestoreMediaDoc(accessToken, baseUrl, stale.docId, nowIso);
    }
  }

  const summaryLines = [
    `### CLP Design Labs — Scheduled Google Drive Sync ${dryRun ? '(Dry Run)' : ''}`,
    '',
    `- **Root Folder:** \`${scan.rootFolder.name}\` (${scan.subfolders.length} subfolders)`,
    `- **Scanned Assets:** ${scannedRecords.length} total (${coverPosterCount} cover posters [skipped \`.md\`], ${pairedSidecarCount} paired with \`.md\`, ${filenameInferredCount} filename-inferred)`,
    `- **Firestore Changes:** **${plan.toCreate.length}** created · **${plan.toUpdate.length}** updated · **${plan.toArchive.length}** archived · **${plan.unchanged.length}** unchanged (0 writes)`,
  ];
  writeGitHubStepSummary(summaryLines);
  console.log('[CLP Drive Sync] Completed cleanly.');
}

run().catch((err) => {
  console.error('[CLP Drive Sync] Error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
