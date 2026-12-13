import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { partitionCoverPosters } from '../lib/coverResolver';
import { buildDriveMediaUrls, type DriveMediaFile } from '../lib/drive';
import {
  buildDriveMediaRecord,
  deduplicateDriveMediaItems,
  fromFirestoreDocument,
  hasSyncedRecordChanged,
  inferMetadataFromDriveFilename,
  isDriveCoverPosterFile,
  makeDriveMediaDocId,
  matchDriveSidecar,
  normalizeDisplayAuthorName,
  planDriveSyncDiff,
  toFirestoreFields,
  validateFirestoreFieldsParity,
  type ExistingSyncedDoc,
} from '../lib/driveSyncCore';
import type { MediaItem } from '../types/media';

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

  it('detects both poster images and poster videos, excludes them from .md metadata, and separates them from content galleries', () => {
    const imagePoster: DriveMediaFile = {
      id: 'posterImg01',
      name: 'poster.webp',
      mimeType: 'image/webp',
      folderPath: 'imagery',
    };
    const videoPoster: DriveMediaFile = {
      id: 'posterVid01',
      name: 'poster.mp4',
      mimeType: 'video/mp4',
      folderPath: 'videos',
    };
    const audioPoster: DriveMediaFile = {
      id: 'posterAud01',
      name: 'poster.m4a',
      mimeType: 'audio/mp4',
      folderPath: 'audios',
    };

    expect(isDriveCoverPosterFile(imagePoster, 'clp-design-lab')?.scope).toBe('domain:imagery');
    expect(isDriveCoverPosterFile(videoPoster, 'clp-design-lab')?.scope).toBe('domain:videos');
    expect(isDriveCoverPosterFile(audioPoster, 'clp-design-lab')?.scope).toBe('domain:audios');

    // Even if a sidecar payload were passed accidentally, poster records strip poems & notes
    const videoPosterRecord = buildDriveMediaRecord({
      file: videoPoster,
      parsedSidecar: {
        title: 'Should Be Ignored',
        poemTitle: 'Should Be Ignored',
        poemBody: 'Should Be Ignored',
        artistNotes: 'Should Be Ignored',
      },
      rootFolderName: 'clp-design-lab',
    });
    const audioPosterRecord = buildDriveMediaRecord({
      file: audioPoster,
      parsedSidecar: {
        title: 'Should Be Ignored',
        poemTitle: 'Should Be Ignored',
        poemBody: 'Should Be Ignored',
        artistNotes: 'Should Be Ignored',
      },
      rootFolderName: 'clp-design-lab',
    });

    expect(videoPosterRecord.isCoverPoster).toBe(true);
    expect(videoPosterRecord.mediaType).toBe('video');
    expect(videoPosterRecord.coverScope).toBe('domain:videos');
    expect(videoPosterRecord.poemTitle).toBe('');
    expect(videoPosterRecord.poemBody).toBe('');
    expect(videoPosterRecord.artistNotes).toBe('');
    expect(videoPosterRecord.tags).toContain('cover-poster');
    expect(videoPosterRecord.tags).toContain('cover-scope:domain:videos');
    expect(videoPosterRecord.tags).toContain('cover-format:mp4');

    expect(audioPosterRecord.isCoverPoster).toBe(true);
    expect(audioPosterRecord.mediaType).toBe('audio');
    expect(audioPosterRecord.coverScope).toBe('domain:audios');
    expect(audioPosterRecord.poemTitle).toBe('');
    expect(audioPosterRecord.artistNotes).toBe('');
    expect(audioPosterRecord.tags).toContain('cover-poster');
    expect(audioPosterRecord.tags).toContain('cover-scope:domain:audios');
    expect(audioPosterRecord.tags).toContain('cover-format:m4a');

    const { contentItems, coverPosters } = partitionCoverPosters([
      {
        ...videoPosterRecord,
        id: videoPosterRecord.docId,
        authorId: 'clp_drive_sync_bot',
        authorName: 'Unknown',
      } as MediaItem,
      {
        ...audioPosterRecord,
        id: audioPosterRecord.docId,
        authorId: 'clp_drive_sync_bot',
        authorName: 'Unknown',
      } as MediaItem,
    ]);
    expect(contentItems).toHaveLength(0);
    expect(coverPosters).toHaveLength(2);
  });

  it('classifies video and audio cover posters accurately even when Google Drive reports application/octet-stream, video/mp4 (.m4a), or video/webm (audios/)', () => {
    const opusAudio: DriveMediaFile = {
      id: 'posterOpus01',
      name: 'poster.opus',
      mimeType: 'application/octet-stream',
      folderPath: 'audios',
    };
    const m4aAudio: DriveMediaFile = {
      id: 'posterM4a01',
      name: 'poster.m4a',
      mimeType: 'video/mp4',
      folderPath: 'audios',
    };
    const webmAudio: DriveMediaFile = {
      id: 'posterWebmAud01',
      name: 'poster.webm',
      mimeType: 'video/webm',
      folderPath: 'audios',
    };
    const mp4Video: DriveMediaFile = {
      id: 'posterMp4Vid01',
      name: 'poster.mp4',
      mimeType: 'application/octet-stream',
      folderPath: 'videos',
    };

    const opusRec = buildDriveMediaRecord({ file: opusAudio, rootFolderName: 'clp-design-lab' });
    const m4aRec = buildDriveMediaRecord({ file: m4aAudio, rootFolderName: 'clp-design-lab' });
    const webmAudRec = buildDriveMediaRecord({ file: webmAudio, rootFolderName: 'clp-design-lab' });
    const mp4VidRec = buildDriveMediaRecord({ file: mp4Video, rootFolderName: 'clp-design-lab' });

    expect(opusRec.mediaType).toBe('audio');
    expect(opusRec.isCoverPoster).toBe(true);
    expect(opusRec.coverScope).toBe('domain:audios');
    expect(opusRec.tags).toContain('cover-format:opus');
    expect(opusRec.mediaUrl).toContain('/file/d/posterOpus01/preview');

    expect(m4aRec.mediaType).toBe('audio');
    expect(m4aRec.coverScope).toBe('domain:audios');
    expect(m4aRec.tags).toContain('cover-format:m4a');

    expect(webmAudRec.mediaType).toBe('audio');
    expect(webmAudRec.coverScope).toBe('domain:audios');
    expect(webmAudRec.tags).toContain('cover-format:webm');

    expect(mp4VidRec.mediaType).toBe('video');
    expect(mp4VidRec.isCoverPoster).toBe(true);
    expect(mp4VidRec.coverScope).toBe('domain:videos');
    expect(mp4VidRec.tags).toContain('cover-format:mp4');
    expect(mp4VidRec.mediaUrl).toContain('/file/d/posterMp4Vid01/preview');
  });

  it('infers rich exhibition metadata from filenames when .md sidecar is absent without inventing fake poetry or boilerplate notes', () => {
    const file: DriveMediaFile = {
      id: 'artFilenameOnly99',
      name: '03_monsoon-in-the-courtyard_ink_2025_final.webp',
      mimeType: 'image/webp',
      folderPath: 'imagery / original-creations',
    };

    const inferred = inferMetadataFromDriveFilename(file, 'clp-design-lab');
    expect(inferred.title).toBe('Monsoon in the Courtyard Ink');
    expect(inferred.yearCreated).toBe('2025');
    expect(inferred.mediumLabel).toBe('Ink Study · WEBP');
    expect(inferred.altText).toContain('Monsoon in the Courtyard Ink');
    expect(inferred.tags).toContain('ink');

    const record = buildDriveMediaRecord({
      file,
      rootFolderName: 'clp-design-lab',
    });
    expect(record.title).toBe('Monsoon in the Courtyard Ink');
    expect(record.yearCreated).toBe('2025');
    expect(record.mediumLabel).toBe('Ink Study · WEBP');
    expect(record.poemTitle).toBe('');
    expect(record.poemBody).toBe('');
    expect(record.artistNotes).toBe('');
    expect(record.dimensionsOrDuration).toBe('');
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
      {
        ...homeRecord,
        mediaUrl: 'https://drive.google.com/thumbnail?id=homePosterV2&sz=w1600&v=1000',
        thumbnailUrl: 'https://drive.google.com/thumbnail?id=homePosterV2&sz=w1600&v=1000',
        authorId: 'clp_drive_sync_bot',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        ...unchangedRecord,
        authorId: 'clp_drive_sync_bot',
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        docId: 'drive_deletedPoster99',
        externalId: 'deletedPoster99',
        title: 'Old Poster',
        status: 'approved',
      },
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

  it('enforces Firestore schema parity and preserves curator collection/moderation fields across cross-sync updates', () => {
    const record = buildDriveMediaRecord({
      file: {
        id: 'imageryArt88',
        name: 'twilight-courtyard-2026.webp',
        mimeType: 'image/webp',
        folderPath: 'imagery / original-creations',
        modifiedTime: '2026-12-11T08:00:00.000Z',
      },
      rootFolderName: 'clp-design-lab',
    });

    const fields = toFirestoreFields(record, {
      authorId: 'curator_uid_123',
      authorName: 'Studio Curator',
      createdAtIso: '2026-12-01T00:00:00.000Z',
      updatedAtIso: '2026-12-11T08:00:00.000Z',
      collectionIdOverride: 'col_monsoon_series',
      moderationNote: 'Featured in Winter Showcase',
      moderatedBy: 'curator_uid_123',
    });

    expect(() => validateFirestoreFieldsParity(fields)).not.toThrow();

    const parsed = fromFirestoreDocument({
      name: `projects/test/databases/(default)/documents/media_items/${record.docId}`,
      fields,
    });

    expect(parsed.docId).toBe('drive_imageryArt88');
    expect(parsed.collectionId).toBe('col_monsoon_series');
    expect(parsed.moderationNote).toBe('Featured in Winter Showcase');
    expect(parsed.moderatedBy).toBe('curator_uid_123');
    expect(parsed.authorId).toBe('curator_uid_123');
    expect(parsed.createdAt).toBe('2026-12-01T00:00:00.000Z');

    // Schema validator rejects unexpected extra fields that firestore.rules would deny
    expect(() =>
      validateFirestoreFieldsParity({
        ...fields,
        rogueField: { stringValue: 'not-allowed' },
      })
    ).toThrow(/unexpected field/i);
  });

  it('attributes artist from .md frontmatter, falls back to Unknown (never CLP Drive Sync), scopes default artist to Originals only, and triggers repair of legacy bot names', () => {
    const originalFile: DriveMediaFile = {
      id: 'origFile01',
      name: 'monsoon-study.webp',
      mimeType: 'image/webp',
      folderPath: 'imagery / original-creations',
    };
    const guestFile: DriveMediaFile = {
      id: 'guestFile01',
      name: 'guest-sketch.webp',
      mimeType: 'image/webp',
      folderPath: 'imagery / external-artists',
    };

    // 1. No .md artist & no studio default → Unknown (never CLP Drive Sync)
    const fallbackRecord = buildDriveMediaRecord({
      file: originalFile,
      rootFolderName: 'clp-design-lab',
    });
    expect(fallbackRecord.authorName).toBe('Unknown');

    // 2. Explicit .md artist wins for both Originals and Guest Artists
    const sidecarRecord = buildDriveMediaRecord({
      file: guestFile,
      parsedSidecar: { authorName: 'Meera Kapoor' },
      defaultOriginalAuthorName: 'CLP Studio Lead',
      rootFolderName: 'clp-design-lab',
    });
    expect(sidecarRecord.authorName).toBe('Meera Kapoor');

    // 3. Optional defaultOriginalAuthorName applies to Originals ONLY, never Guest Artists
    const defaultOriginalRecord = buildDriveMediaRecord({
      file: originalFile,
      defaultOriginalAuthorName: 'Sanjeev Kumar',
      rootFolderName: 'clp-design-lab',
    });
    const guestWithoutSidecarRecord = buildDriveMediaRecord({
      file: guestFile,
      defaultOriginalAuthorName: 'Sanjeev Kumar',
      rootFolderName: 'clp-design-lab',
    });
    expect(defaultOriginalRecord.authorName).toBe('Sanjeev Kumar');
    expect(guestWithoutSidecarRecord.authorName).toBe('Unknown');

    // 4. Existing doc stamped with legacy 'CLP Drive Sync' is detected as changed so next sync repairs it
    const existingBotDoc: ExistingSyncedDoc = {
      ...fallbackRecord,
      authorName: 'CLP Drive Sync',
    };
    expect(hasSyncedRecordChanged(existingBotDoc, fallbackRecord)).toBe(true);
    expect(normalizeDisplayAuthorName('CLP Drive Sync')).toBe('Unknown');
    expect(normalizeDisplayAuthorName('')).toBe('Unknown');
    expect(normalizeDisplayAuthorName('Sanjeev Kumar')).toBe('Sanjeev Kumar');
  });

  it('auto-archives legacy non-drive_* Google Drive duplicates on sync and deduplicates them in UI while preserving manual uploads', () => {
    const fileA: DriveMediaFile = {
      id: '1DriveFileIdAlpha1234',
      name: 'lantern.webp',
      mimeType: 'image/webp',
      folderPath: 'imagery / original-creations',
    };
    const canonicalRecord = buildDriveMediaRecord({
      file: fileA,
      rootFolderName: 'clp-design-lab',
    });

    const existingDocs: ExistingSyncedDoc[] = [
      {
        ...canonicalRecord,
        authorName: 'Unknown',
        status: 'approved',
      },
      {
        docId: 'work_1710000000_abcd1234',
        embedProvider: 'google_drive',
        externalId: '1DriveFileIdAlpha1234',
        mediaUrl: 'https://drive.google.com/thumbnail?id=1DriveFileIdAlpha1234&sz=w1600',
        title: 'Lantern',
        authorName: 'Sanjeev Kumar',
        status: 'approved',
      },
      {
        docId: 'work_manual_direct_99',
        embedProvider: 'direct',
        mediaUrl: 'https://cdn.example.com/manual-art.webp',
        title: 'Manual Direct Upload',
        authorName: 'Sanjeev Kumar',
        status: 'approved',
      },
    ];

    const plan = planDriveSyncDiff([canonicalRecord], existingDocs, { allowArchive: true });
    expect(plan.toArchive.map((d) => d.docId)).toEqual(['work_1710000000_abcd1234']);
    expect(plan.unchanged.map((r) => r.docId)).toEqual([canonicalRecord.docId]);

    // Defensive UI deduplication prefers drive_<fileId> over legacy work_* duplicate
    const deduped = deduplicateDriveMediaItems([
      {
        id: 'work_1710000000_abcd1234',
        externalId: '1DriveFileIdAlpha1234',
        mediaUrl: 'https://drive.google.com/thumbnail?id=1DriveFileIdAlpha1234&sz=w1600',
      },
      {
        id: canonicalRecord.docId,
        externalId: '1DriveFileIdAlpha1234',
        mediaUrl: canonicalRecord.mediaUrl,
      },
      {
        id: 'work_manual_direct_99',
        mediaUrl: 'https://cdn.example.com/manual-art.webp',
      },
    ]);
    expect(deduped.map((i) => i.id)).toEqual([canonicalRecord.docId, 'work_manual_direct_99']);
  });

  it('configures scheduled GitHub Actions drive-sync workflow with keyless WIF OIDC, valid expressions, least privilege, concurrency, and daily 8:00 AM IST cron', () => {
    const workflowPath = path.resolve(process.cwd(), '.github/workflows/drive-sync.yml');
    const yml = fs.readFileSync(workflowPath, 'utf8');
    expect(yml).toContain('schedule:');
    expect(yml).toContain("cron: '30 2 * * *'");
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
