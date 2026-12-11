import {
  buildCoverPosterTags,
  detectDriveCoverPoster,
  normalizeCoverScope,
  type CoverScope,
} from './coverResolver';
import {
  buildDriveMediaUrls,
  formatDriveDimensions,
  getBaseFilename,
  inferMediaTypeFromMime,
  type DriveMediaFile,
  type DriveSidecarFile,
  type ParsedSidecarMetadata,
} from './drive';
import {
  FIELD_LIMITS,
  RIGHTS_PRESETS,
  sanitizeString,
  type MediaType,
  type ModerationStatus,
} from '../types/media';

export const DRIVE_DOC_ID_PREFIX = 'drive_';
export const DEFAULT_SYNC_AUTHOR_ID = 'clp_drive_sync_bot';
export const DEFAULT_SYNC_AUTHOR_NAME = 'CLP Drive Sync';

export interface SyncedDriveRecord {
  docId: string;
  externalId: string;
  isCoverPoster: boolean;
  coverScope: CoverScope | null;
  title: string;
  mediaType: MediaType;
  mediaUrl: string;
  thumbnailUrl: string;
  embedProvider: 'google_drive';
  altText: string;
  collectionId: string;
  poemTitle: string;
  poemBody: string;
  artistNotes: string;
  storybookPages: [];
  mediumLabel: string;
  dimensionsOrDuration: string;
  yearCreated: string;
  tags: string[];
  rightsNotice: string;
  watermarkEnabled: boolean;
  isLiveNow: boolean;
  status: ModerationStatus;
}

export interface ExistingSyncedDoc {
  docId: string;
  externalId?: string;
  title?: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  altText?: string;
  collectionId?: string;
  poemTitle?: string;
  poemBody?: string;
  artistNotes?: string;
  mediumLabel?: string;
  dimensionsOrDuration?: string;
  yearCreated?: string;
  tags?: string[];
  rightsNotice?: string;
  watermarkEnabled?: boolean;
  status?: string;
  authorId?: string;
  authorName?: string;
  createdAt?: string;
}

export interface DriveSyncPlan {
  toCreate: SyncedDriveRecord[];
  toUpdate: Array<{ record: SyncedDriveRecord; existing: ExistingSyncedDoc }>;
  toArchive: ExistingSyncedDoc[];
  unchanged: SyncedDriveRecord[];
}

/**
 * Generates a deterministic, firestore.rules-compliant document ID (`^[a-zA-Z0-9_-]{1,128}$`)
 * from a Google Drive file ID so scheduled & on-demand syncs upsert without duplicating records.
 */
export function makeDriveMediaDocId(driveFileId: string): string {
  const safe = driveFileId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safe) {
    throw new Error('Invalid Google Drive file ID for Firestore document key.');
  }
  return `${DRIVE_DOC_ID_PREFIX}${safe}`.slice(0, 128);
}

export function isDriveSyncedDocId(docId: string): boolean {
  return docId.startsWith(DRIVE_DOC_ID_PREFIX);
}

/**
 * Matches a Google Drive media file to its paired `.md` sidecar (checking same folder first).
 */
export function matchDriveSidecar(
  file: DriveMediaFile,
  sidecars: DriveSidecarFile[]
): DriveSidecarFile | undefined {
  const targetBase = getBaseFilename(file.name);
  if (file.folderId) {
    const sameFolder = sidecars.find(
      (sc) => sc.folderId === file.folderId && getBaseFilename(sc.name) === targetBase
    );
    if (sameFolder) return sameFolder;
  }
  return sidecars.find((sc) => getBaseFilename(sc.name) === targetBase);
}

/**
 * Converts a scanned Google Drive file + optional parsed `.md` sidecar into a fully validated
 * Firestore-compliant media record (separating cover posters from gallery artefacts automatically).
 */
export function buildDriveMediaRecord(params: {
  file: DriveMediaFile;
  parsedSidecar?: ParsedSidecarMetadata;
  rootFolderName?: string;
  activeFolderName?: string;
  collectionId?: string;
  fallbackPoemNote?: string;
  status?: ModerationStatus;
}): SyncedDriveRecord {
  const {
    file,
    parsedSidecar = {},
    rootFolderName,
    activeFolderName,
    collectionId = '',
    fallbackPoemNote = '',
    status = 'approved',
  } = params;

  const inferredMediaType = inferMediaTypeFromMime(file.mimeType);
  const { mediaUrl, thumbnailUrl } = buildDriveMediaUrls(file);
  const fallbackTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const fallbackYear = file.createdTime
    ? file.createdTime.slice(0, 4)
    : new Date().getFullYear().toString();

  const pathContext = `${file.folderPath || ''} ${activeFolderName || ''}`;
  const folderSuggestsExternal = /external|guest|collab/i.test(pathContext);

  const detectedCover =
    inferredMediaType === 'image'
      ? detectDriveCoverPoster(file.name, file.folderPath, rootFolderName || activeFolderName)
      : null;
  const sidecarScope = normalizeCoverScope(parsedSidecar.coverScope);
  const isCoverPoster =
    inferredMediaType === 'image' &&
    (Boolean(detectedCover) || parsedSidecar.role === 'cover-poster' || Boolean(sidecarScope));

  const resolvedScope: CoverScope | null = isCoverPoster
    ? sidecarScope || detectedCover?.scope || 'home'
    : null;
  const resolvedPriority = detectedCover?.priority || 'poster';

  const rawTags = isCoverPoster && resolvedScope
    ? buildCoverPosterTags(resolvedScope, resolvedPriority, [
        ...(parsedSidecar.tags || []),
        'google-drive',
      ])
    : Array.from(
        new Set([
          ...(parsedSidecar.tags || []),
          'google-drive',
          inferredMediaType,
          ...(parsedSidecar.origin === 'external-artist' || folderSuggestsExternal
            ? ['external-artist']
            : []),
        ])
      );

  const cleanedTags = rawTags
    .map((t) => sanitizeString(t, 40))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.tagsMax);

  const rawTitle =
    parsedSidecar.title ||
    (isCoverPoster && detectedCover
      ? `Cover Poster — ${detectedCover.scopeLabel}`
      : fallbackTitle || file.name);

  const title = sanitizeString(rawTitle, FIELD_LIMITS.titleMax) || 'Untitled Work';

  const rawAlt =
    parsedSidecar.altText ||
    file.description ||
    (isCoverPoster && detectedCover
      ? `${detectedCover.scopeLabel} cover image synced from Google Drive`
      : `${title} imported from Google Drive archive`);

  const altText =
    sanitizeString(rawAlt, FIELD_LIMITS.altTextMax).length >= FIELD_LIMITS.altTextMin
      ? sanitizeString(rawAlt, FIELD_LIMITS.altTextMax)
      : `Artwork titled ${title}`.slice(0, FIELD_LIMITS.altTextMax);

  return {
    docId: makeDriveMediaDocId(file.id),
    externalId: sanitizeString(file.id, FIELD_LIMITS.externalIdMax),
    isCoverPoster,
    coverScope: resolvedScope,
    title,
    mediaType: isCoverPoster ? 'image' : inferredMediaType,
    mediaUrl: sanitizeString(mediaUrl, FIELD_LIMITS.mediaUrlMax),
    thumbnailUrl: sanitizeString(thumbnailUrl, FIELD_LIMITS.thumbnailUrlMax),
    embedProvider: 'google_drive',
    altText,
    collectionId: isCoverPoster ? '' : sanitizeString(collectionId, FIELD_LIMITS.collectionIdMax),
    poemTitle: sanitizeString(parsedSidecar.poemTitle || '', FIELD_LIMITS.poemTitleMax),
    poemBody: sanitizeString(
      parsedSidecar.poemBody || (isCoverPoster ? '' : fallbackPoemNote),
      FIELD_LIMITS.poemBodyMax
    ),
    artistNotes: sanitizeString(
      parsedSidecar.artistNotes ||
        file.description ||
        (isCoverPoster
          ? 'Platform cover poster synced from Google Drive.'
          : 'Synced via Google Drive Archive.'),
      FIELD_LIMITS.artistNotesMax
    ),
    storybookPages: [],
    mediumLabel: sanitizeString(
      parsedSidecar.mediumLabel ||
        (isCoverPoster
          ? 'Platform Cover Poster'
          : `Google Drive · ${file.mimeType.split('/')[1]?.toUpperCase() || 'Media'}`),
      FIELD_LIMITS.mediumLabelMax
    ),
    dimensionsOrDuration: sanitizeString(
      parsedSidecar.dimensionsOrDuration || formatDriveDimensions(file),
      FIELD_LIMITS.dimensionsMax
    ),
    yearCreated: sanitizeString(
      parsedSidecar.yearCreated || fallbackYear,
      FIELD_LIMITS.yearCreatedMax
    ),
    tags: cleanedTags,
    rightsNotice:
      sanitizeString(parsedSidecar.rightsNotice || RIGHTS_PRESETS[0], FIELD_LIMITS.rightsNoticeMax) ||
      RIGHTS_PRESETS[0],
    watermarkEnabled: parsedSidecar.watermarkEnabled ?? true,
    isLiveNow: false,
    status,
  };
}

function sameStringArray(a: string[] = [], b: string[] = []): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Checks whether a scanned Drive record differs from an existing Firestore document.
 * Returning false avoids unnecessary Firestore writes and preserves runtime/DB quotas.
 */
export function hasSyncedRecordChanged(
  existing: ExistingSyncedDoc,
  next: SyncedDriveRecord
): boolean {
  return (
    (existing.title || '') !== next.title ||
    (existing.mediaType || '') !== next.mediaType ||
    (existing.mediaUrl || '') !== next.mediaUrl ||
    (existing.thumbnailUrl || '') !== next.thumbnailUrl ||
    (existing.altText || '') !== next.altText ||
    (existing.poemTitle || '') !== next.poemTitle ||
    (existing.poemBody || '') !== next.poemBody ||
    (existing.artistNotes || '') !== next.artistNotes ||
    (existing.mediumLabel || '') !== next.mediumLabel ||
    (existing.dimensionsOrDuration || '') !== next.dimensionsOrDuration ||
    (existing.yearCreated || '') !== next.yearCreated ||
    (existing.rightsNotice || '') !== next.rightsNotice ||
    Boolean(existing.watermarkEnabled) !== next.watermarkEnabled ||
    (existing.status || '') !== next.status ||
    !sameStringArray(existing.tags || [], next.tags)
  );
}

/**
 * Plans an idempotent sync diff between the scanned Google Drive tree and existing
 * `drive_*` Firestore documents. Only archives missing `drive_*` documents when `allowArchive` is true.
 */
export function planDriveSyncDiff(
  scannedRecords: SyncedDriveRecord[],
  existingDriveDocs: ExistingSyncedDoc[],
  options: { allowArchive?: boolean } = {}
): DriveSyncPlan {
  const { allowArchive = true } = options;
  const existingById = new Map<string, ExistingSyncedDoc>();
  for (const doc of existingDriveDocs) {
    existingById.set(doc.docId, doc);
  }

  const seenIds = new Set<string>();
  const toCreate: SyncedDriveRecord[] = [];
  const toUpdate: Array<{ record: SyncedDriveRecord; existing: ExistingSyncedDoc }> = [];
  const unchanged: SyncedDriveRecord[] = [];

  for (const record of scannedRecords) {
    seenIds.add(record.docId);
    const existing = existingById.get(record.docId);
    if (!existing) {
      toCreate.push(record);
    } else if (hasSyncedRecordChanged(existing, record)) {
      toUpdate.push({ record, existing });
    } else {
      unchanged.push(record);
    }
  }

  const toArchive: ExistingSyncedDoc[] = [];
  if (allowArchive) {
    for (const doc of existingDriveDocs) {
      if (!isDriveSyncedDocId(doc.docId)) continue;
      if (seenIds.has(doc.docId)) continue;
      if (doc.status === 'archived') continue;
      toArchive.push(doc);
    }
  }

  return { toCreate, toUpdate, toArchive, unchanged };
}

// =============================================================================
// Lightweight Firestore REST v1 Value Converters (Zero external SDK needed)
// =============================================================================

export type FirestoreRestValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export function toFirestoreFields(
  record: SyncedDriveRecord,
  meta: {
    authorId: string;
    authorName: string;
    createdAtIso: string;
    updatedAtIso: string;
  }
): Record<string, FirestoreRestValue> {
  return {
    title: { stringValue: record.title },
    mediaType: { stringValue: record.mediaType },
    mediaUrl: { stringValue: record.mediaUrl },
    thumbnailUrl: { stringValue: record.thumbnailUrl },
    embedProvider: { stringValue: record.embedProvider },
    externalId: { stringValue: record.externalId },
    altText: { stringValue: record.altText },
    collectionId: { stringValue: record.collectionId },
    poemTitle: { stringValue: record.poemTitle },
    poemBody: { stringValue: record.poemBody },
    artistNotes: { stringValue: record.artistNotes },
    storybookPages: { arrayValue: { values: [] } },
    mediumLabel: { stringValue: record.mediumLabel },
    dimensionsOrDuration: { stringValue: record.dimensionsOrDuration },
    yearCreated: { stringValue: record.yearCreated },
    tags: {
      arrayValue: {
        values: record.tags.map((t) => ({ stringValue: t })),
      },
    },
    rightsNotice: { stringValue: record.rightsNotice },
    watermarkEnabled: { booleanValue: record.watermarkEnabled },
    isLiveNow: { booleanValue: record.isLiveNow },
    status: { stringValue: record.status },
    authorId: { stringValue: sanitizeString(meta.authorId, 128) || DEFAULT_SYNC_AUTHOR_ID },
    authorName: {
      stringValue: sanitizeString(meta.authorName, FIELD_LIMITS.authorNameMax) || DEFAULT_SYNC_AUTHOR_NAME,
    },
    moderationNote: { stringValue: '' },
    moderatedBy: { stringValue: '' },
    createdAt: { timestampValue: meta.createdAtIso },
    updatedAt: { timestampValue: meta.updatedAtIso },
  };
}

function readString(field?: FirestoreRestValue): string {
  return field && 'stringValue' in field ? field.stringValue : '';
}

function readBool(field?: FirestoreRestValue): boolean {
  return field && 'booleanValue' in field ? field.booleanValue : false;
}

function readTimestamp(field?: FirestoreRestValue): string {
  return field && 'timestampValue' in field ? field.timestampValue : '';
}

function readStringArray(field?: FirestoreRestValue): string[] {
  if (!field || !('arrayValue' in field) || !field.arrayValue.values) return [];
  return field.arrayValue.values
    .map((v) => ('stringValue' in v ? v.stringValue : ''))
    .filter(Boolean);
}

export function fromFirestoreDocument(doc: {
  name: string;
  fields?: Record<string, FirestoreRestValue>;
}): ExistingSyncedDoc {
  const docId = doc.name.split('/').pop() || '';
  const f = doc.fields || {};
  return {
    docId,
    externalId: readString(f.externalId),
    title: readString(f.title),
    mediaType: readString(f.mediaType),
    mediaUrl: readString(f.mediaUrl),
    thumbnailUrl: readString(f.thumbnailUrl),
    altText: readString(f.altText),
    collectionId: readString(f.collectionId),
    poemTitle: readString(f.poemTitle),
    poemBody: readString(f.poemBody),
    artistNotes: readString(f.artistNotes),
    mediumLabel: readString(f.mediumLabel),
    dimensionsOrDuration: readString(f.dimensionsOrDuration),
    yearCreated: readString(f.yearCreated),
    tags: readStringArray(f.tags),
    rightsNotice: readString(f.rightsNotice),
    watermarkEnabled: readBool(f.watermarkEnabled),
    status: readString(f.status),
    authorId: readString(f.authorId),
    authorName: readString(f.authorName),
    createdAt: readTimestamp(f.createdAt),
  };
}
