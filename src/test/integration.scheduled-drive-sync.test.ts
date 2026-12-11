import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDriveMediaUrls, type DriveMediaFile } from '../lib/drive';
import {
  buildDriveMediaRecord,
  fromFirestoreDocument,
  makeDriveMediaDocId,
  matchDriveSidecar,
  planDriveSyncDiff,
  toFirestoreFields,
  type ExistingSyncedDoc,
} from '../lib/driveSyncCore';

describe('Integration — Scheduled Google Drive Sync & Idempotent Diff Engine', () => {
  it('generates firestore.rules-compliant deterministic drive_* document IDs', () => {
    const id = makeDriveMediaDocId('1AbC-dEf_9876543210');
    expect(id).toBe('drive_1AbC-dEf_9876543210');
    expect(id).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);
  });

  it('appends a cache-busting version query param when modifiedTime changes on a Drive poster', () => {
    const v1 = buildDriveMediaUrls({
      id: 'posterFile123',
      name: 'poster.webp',
      mimeType: 'image/webp',
      modifiedTime: '2026-12-10T10:00:00.000Z',
    });
    const v2 = buildDriveMediaUrls({
      id: 'posterFile123',
      name: 'poster.webp',
      mimeType: 'image/webp',
      modifiedTime: '2026-12-11T12:30:00.000Z',
    });

    expect(v1.mediaUrl).toContain('https://drive.google.com/thumbnail?id=posterFile123&sz=w1600&v=');
    expect(v2.mediaUrl).toContain('https://drive.google.com/thumbnail?id=posterFile123&sz=w1600&v=');
    expect(v1.mediaUrl).not.toBe(v2.mediaUrl);
  });

  it('matches same-folder .md sidecars before falling back to filename matches', () => {
    const file: DriveMediaFile = {
      id: 'f1',
      name: 'courtyard.webp',
      mimeType: 'image/webp',
      folderId: 'folderB',
    };
    const sidecars = [
      { id: 'scA', name: 'courtyard.md', mimeType: 'text/markdown', folderId: 'folderA' },
      { id: 'scB', name: 'courtyard.md', mimeType: 'text/markdown', folderId: 'folderB' },
    ];
    expect(matchDriveSidecar(file, sidecars)?.id).toBe('scB');
  });

  it('plans creates, updates (poster change), archives (deleted Drive file), and skips unchanged docs with 0 writes', () => {
    const homePosterFile: DriveMediaFile = {
      id: 'homePosterV2',
      name: 'poster.webp',
      mimeType: 'image/webp',
      folderPath: 'clp-design-lab',
      modifiedTime: '2026-12-11T08:00:00.000Z',
    };
    const unchangedArtFile: DriveMediaFile = {
      id: 'artStable01',
      name: 'lantern-study.webp',
      mimeType: 'image/webp',
      folderPath: 'imagery / original-creations',
      modifiedTime: '2026-12-09T09:00:00.000Z',
    };
    const brandNewFile: DriveMediaFile = {
      id: 'artNew02',
      name: 'river-boat.webp',
      mimeType: 'image/webp',
      folderPath: 'storybooks',
      modifiedTime: '2026-12-11T07:45:00.000Z',
    };

    const homeRecord = buildDriveMediaRecord({
      file: homePosterFile,
      rootFolderName: 'clp-design-lab',
    });
    const unchangedRecord = buildDriveMediaRecord({
      file: unchangedArtFile,
      rootFolderName: 'clp-design-lab',
    });
    const newRecord = buildDriveMediaRecord({
      file: brandNewFile,
      rootFolderName: 'clp-design-lab',
    });

    expect(homeRecord.isCoverPoster).toBe(true);
    expect(homeRecord.coverScope).toBe('home');
    expect(homeRecord.tags).toContain('cover-poster');
    expect(homeRecord.tags).toContain('cover-scope:home');

    const existingDocs: ExistingSyncedDoc[] = [
      // Previously synced home poster with older version URL -> must be updated!
      {
        ...homeRecord,
        mediaUrl: 'https://drive.google.com/thumbnail?id=homePosterV2&sz=w1600&v=1000',
        thumbnailUrl: 'https://drive.google.com/thumbnail?id=homePosterV2&sz=w1600&v=1000',
        authorId: 'clp_drive_sync_bot',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      // Exact match -> must be unchanged (0 writes)
      {
        ...unchangedRecord,
        authorId: 'clp_drive_sync_bot',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      // Old deleted poster in Drive -> must be archived!
      {
        docId: 'drive_deletedPoster99',
        externalId: 'deletedPoster99',
        title: 'Old Poster',
        status: 'approved',
      },
      // Manually uploaded studio work (non drive_*) -> must NEVER be archived by Drive sync!
      {
        docId: 'work_manual_12345',
        title: 'Manual Upload',
        status: 'approved',
      },
    ];

    const plan = planDriveSyncDiff([homeRecord, unchangedRecord, newRecord], existingDocs, {
      allowArchive: true,
    });

    expect(plan.toCreate.map((r) => r.docId)).toEqual(['drive_artNew02']);
    expect(plan.toUpdate.map((u) => u.record.docId)).toEqual(['drive_homePosterV2']);
    expect(plan.unchanged.map((r) => r.docId)).toEqual(['drive_artStable01']);
    expect(plan.toArchive.map((d) => d.docId)).toEqual(['drive_deletedPoster99']);
  });

  it('round-trips SyncedDriveRecord cleanly through Firestore REST v1 fields format', () => {
    const record = buildDriveMediaRecord({
      file: {
        id: 'imageryPoster88',
        name: 'poster.webp',
        mimeType: 'image/webp',
        folderPath: 'imagery',
        modifiedTime: '2026-12-11T08:00:00.000Z',
      },
      rootFolderName: 'clp-design-lab',
    });

    const fields = toFirestoreFields(record, {
      authorId: 'clp_drive_sync_bot',
      authorName: 'CLP Drive Sync',
      createdAtIso: '2026-12-11T08:00:00.000Z',
      updatedAtIso: '2026-12-11T08:00:00.000Z',
    });

    const parsed = fromFirestoreDocument({
      name: `projects/test/databases/(default)/documents/media_items/${record.docId}`,
      fields,
    });

    expect(parsed.docId).toBe('drive_imageryPoster88');
    expect(parsed.tags).toEqual(record.tags);
    expect(parsed.status).toBe('approved');
    expect(parsed.watermarkEnabled).toBe(true);
    expect(parsed.createdAt).toBe('2026-12-11T08:00:00.000Z');
  });

  it('configures scheduled GitHub Actions drive-sync workflow with keyless WIF OIDC, valid expressions, least privilege, concurrency, and optimal cron', () => {
    const workflowPath = path.resolve(process.cwd(), '.github/workflows/drive-sync.yml');
    const yml = fs.readFileSync(workflowPath, 'utf8');
    expect(yml).toContain('schedule:');
    expect(yml).toContain("cron: '17 */2 * * *'");
    expect(yml).toContain('workflow_dispatch:');
    expect(yml).toContain('contents: read');
    expect(yml).toContain('id-token: write');
    expect(yml).toContain('concurrency:');
    expect(yml).toContain('google-github-actions/auth@v2');
    expect(yml).toContain('GCP_WORKLOAD_IDENTITY_PROVIDER');
    expect(yml).toContain('GCP_SERVICE_ACCOUNT_EMAIL');
    expect(yml).toContain('GOOGLE_ACCESS_TOKEN');
    expect(yml).toContain('GOOGLE_DRIVE_ROOT_FOLDER_ID');

    // GitHub Actions rejects `secrets.*` inside any `if:` expression with `startup_failure`
    const ifLines = yml.split('\n').filter((line) => /^\s*if:\s*/.test(line));
    for (const line of ifLines) {
      expect(line, `Invalid secrets reference in workflow if condition: ${line}`).not.toMatch(
        /\bsecrets\./
      );
    }
  });
});
