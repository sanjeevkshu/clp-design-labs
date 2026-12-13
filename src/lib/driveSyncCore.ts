import {
  buildCoverPosterTags,
  COVER_FORMAT_TAG_PREFIX,
  detectDriveCoverPoster,
  normalizeCoverScope,
  type CoverPosterMeta,
  type CoverScope,
} from './coverResolver';
import {
  buildDriveMediaUrls,
  extractDriveFileId,
  formatDriveDimensions,
  getBaseFilename,
  getFileExtension,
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
export const DEFAULT_SYNC_AUTHOR_NAME = 'Unknown';
const LEGACY_BOT_AUTHOR_NAMES = new Set(['clp drive sync', 'clp_drive_sync_bot']);

const MINOR_TITLE_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'by',
  'for',
  'from',
  'in',
  'into',
  'nor',
  'of',
  'on',
  'or',
  'over',
  'the',
  'to',
  'with',
]);

const TECHNICAL_FILENAME_TOKENS = new Set([
  '4k',
  '8k',
  'hd',
  'uhd',
  'fhd',
  'final',
  'web',
  'export',
  'edited',
  'master',
  'print',
  'draft',
  'copy',
  'compressed',
  'optimized',
  'raw',
  'hires',
  'highres',
]);

const MEDIUM_FILENAME_CUES: Array<{ pattern: RegExp; label: string; tag: string }> = [
  { pattern: /\bwatercolou?r\b/i, label: 'Watercolour Study', tag: 'watercolour' },
  { pattern: /\bink\b/i, label: 'Ink Study', tag: 'ink' },
  { pattern: /\bcharcoal\b/i, label: 'Charcoal Drawing', tag: 'charcoal' },
  { pattern: /\boil\b/i, label: 'Oil Study', tag: 'oil' },
  { pattern: /\bpastel\b/i, label: 'Pastel Study', tag: 'pastel' },
  { pattern: /\bsketch\b/i, label: 'Studio Sketch', tag: 'sketch' },
  { pattern: /\betching\b/i, label: 'Archival Etching', tag: 'etching' },
  { pattern: /\bprint\b/i, label: 'Archival Print', tag: 'print' },
  { pattern: /\billustration\b/i, label: 'Editorial Illustration', tag: 'illustration' },
  { pattern: /\bphoto(?:graph)?\b/i, label: 'Editorial Photograph', tag: 'photography' },
  { pattern: /\bstorybook\b|\bfolio\b/i, label: 'Illustrated Storybook', tag: 'storybook' },
  { pattern: /\brecitation\b|\bspoken\b|\bpoem\b|\bverse\b/i, label: 'Spoken Verse', tag: 'spoken-word' },
  { pattern: /\bflute\b|\bsitar\b|\braga\b|\bambient\b|\bsoundscape\b/i, label: 'Soundscape Study', tag: 'soundscape' },
  { pattern: /\bfilm\b|\bdocumentary\b|\breel\b|\btimelapse\b/i, label: 'Studio Film', tag: 'film' },
];

const FIRESTORE_REQUIRED_KEYS = [
  'title',
  'mediaType',
  'mediaUrl',
  'embedProvider',
  'altText',
  'rightsNotice',
  'watermarkEnabled',
  'isLiveNow',
  'status',
  'authorId',
  'authorName',
  'createdAt',
  'updatedAt',
] as const;

const FIRESTORE_ALLOWED_KEYS = new Set<string>([
  'title',
  'mediaType',
  'mediaUrl',
  'thumbnailUrl',
  'embedProvider',
  'externalId',
  'altText',
  'collectionId',
  'poemTitle',
  'poemBody',
  'artistNotes',
  'storybookPages',
  'mediumLabel',
  'dimensionsOrDuration',
  'yearCreated',
  'tags',
  'rightsNotice',
  'watermarkEnabled',
  'isLiveNow',
  'status',
  'authorId',
  'authorName',
  'moderationNote',
  'moderatedBy',
  'createdAt',
  'updatedAt',
]);

export interface SyncedDriveRecord {
  docId: string;
  externalId: string;
  isCoverPoster: boolean;
  coverScope: CoverScope | null;
  title: string;
  authorName: string;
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
  embedProvider?: string;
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
  moderationNote?: string;
  moderatedBy?: string;
  createdAt?: string;
}

export interface DriveSyncPlan {
  toCreate: SyncedDriveRecord[];
  toUpdate: Array<{ record: SyncedDriveRecord; existing: ExistingSyncedDoc }>;
  toArchive: ExistingSyncedDoc[];
  unchanged: SyncedDriveRecord[];
}

export interface InferredFilenameMetadata {
  title: string;
  yearCreated: string;
  mediumLabel: string;
  altText: string;
  tags: string[];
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
 * Extracts a Google Drive file ID from a Firestore media document (checking canonical `drive_*`
 * IDs, `externalId`, and Drive URLs like `thumbnail?id=...` or `/file/d/...`).
 */
export function extractDriveFileIdFromDoc(doc: {
  docId?: string;
  id?: string;
  externalId?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
}): string | null {
  const idStr = doc.docId || doc.id || '';
  if (idStr.startsWith(DRIVE_DOC_ID_PREFIX) && idStr.length > DRIVE_DOC_ID_PREFIX.length) {
    return idStr.slice(DRIVE_DOC_ID_PREFIX.length);
  }
  if (doc.externalId && /^[a-zA-Z0-9_-]{10,128}$/.test(doc.externalId.trim())) {
    return doc.externalId.trim();
  }
  for (const url of [doc.mediaUrl, doc.thumbnailUrl]) {
    if (!url) continue;
    const fromFile = extractDriveFileId(url);
    if (fromFile) return fromFile;
    const thumbMatch = url.match(/drive\.google\.com\/thumbnail\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/);
    if (thumbMatch?.[1]) return thumbMatch[1];
  }
  return null;
}

export function isLegacyGoogleDriveDoc(doc: ExistingSyncedDoc): boolean {
  if (isDriveSyncedDocId(doc.docId)) return false;
  if (doc.embedProvider === 'google_drive') return true;
  if ((doc.tags || []).some((t) => t.toLowerCase().trim() === 'google-drive')) return true;
  return Boolean(extractDriveFileIdFromDoc(doc));
}

export function normalizeDisplayAuthorName(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned || LEGACY_BOT_AUTHOR_NAMES.has(cleaned.toLowerCase())) {
    return DEFAULT_SYNC_AUTHOR_NAME;
  }
  return cleaned;
}

/**
 * Defensively deduplicates approved exhibition items that reference the same Google Drive
 * file ID (e.g. a canonical `drive_<fileId>` doc alongside an older `work_*` import).
 * Always prefers the canonical `drive_<fileId>` record and leaves non-Drive items untouched.
 */
export function deduplicateDriveMediaItems<
  T extends {
    id: string;
    externalId?: string;
    mediaUrl?: string;
    thumbnailUrl?: string;
  },
>(items: T[]): T[] {
  const canonicalDriveIds = new Set<string>();
  for (const item of items) {
    if (isDriveSyncedDocId(item.id)) {
      const fileId = extractDriveFileIdFromDoc(item);
      if (fileId) canonicalDriveIds.add(fileId);
    }
  }

  const seenDriveIds = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const fileId = extractDriveFileIdFromDoc(item);
    if (!fileId) {
      result.push(item);
      continue;
    }
    if (!isDriveSyncedDocId(item.id) && canonicalDriveIds.has(fileId)) {
      continue;
    }
    if (seenDriveIds.has(fileId)) {
      continue;
    }
    seenDriveIds.add(fileId);
    result.push(item);
  }
  return result;
}

/**
 * Detects whether a Google Drive file is a platform cover poster (image, video, OR audio).
 * Cover posters (`poster.*` / `hero-banner.*`) are excluded from `.md` sidecar lookup and kept
 * separate from content artefact galleries.
 */
export function isDriveCoverPosterFile(
  file: Pick<DriveMediaFile, 'name' | 'mimeType' | 'folderPath'>,
  rootFolderName?: string,
  activeFolderName?: string
): CoverPosterMeta | null {
  const mediaType = inferMediaTypeFromMime(file.mimeType, file.name, file.folderPath);
  if (mediaType !== 'image' && mediaType !== 'video' && mediaType !== 'audio') {
    return null;
  }
  return detectDriveCoverPoster(file.name, file.folderPath, rootFolderName || activeFolderName);
}

/**
 * Matches a Google Drive media file to its paired `.md` sidecar (checking same folder first).
 * Poster images and poster videos are intentionally skipped by callers prior to sidecar lookup.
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

function toTitleCaseWord(word: string, isEdgeWord: boolean): string {
  if (!word) return '';
  if (/^[A-Z0-9]{2,5}$/.test(word)) return word;
  const lower = word.toLowerCase();
  if (!isEdgeWord && MINOR_TITLE_WORDS.has(lower)) {
    return lower;
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Intelligently derives rich exhibition metadata from a Drive filename and folder context
 * whenever a matching `.md` sidecar file is not provided.
 * Never fabricates fake poetry or boilerplate artist notes so adaptive UI can respond truthfully.
 */
export function inferMetadataFromDriveFilename(
  file: DriveMediaFile,
  rootFolderName?: string,
  activeFolderName?: string
): InferredFilenameMetadata {
  const mediaType = inferMediaTypeFromMime(file.mimeType, file.name, file.folderPath);
  const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
  const extUpper = (extMatch?.[1] || file.mimeType.split('/')[1] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  // Strip extension and insert spaces on camelCase boundaries
  let stem = file.name
    .replace(/\.[^/.]+$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');

  // Remove leading sort index prefixes like "01-", "02_", "003 "
  stem = stem.replace(/^\d{1,3}[\s._-]+(?=[a-zA-Z])/, '');

  // Extract standalone 4-digit year (1900..2099) from filename tokens
  let extractedYear = '';
  const yearMatches = stem.match(/(?:^|[\s._(-])((?:19|20)\d{2})(?=$|[\s._)-])/g);
  if (yearMatches && yearMatches.length > 0) {
    const lastYearToken = yearMatches[yearMatches.length - 1];
    const digits = lastYearToken.match(/(19|20)\d{2}/);
    if (digits?.[0]) {
      extractedYear = digits[0];
    }
  }

  // Split into clean word tokens, filtering out extracted year and technical export suffixes
  const rawTokens = stem
    .replace(/[()[\]{}]/g, ' ')
    .split(/[\s._-]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const filteredTokens = rawTokens.filter((token) => {
    const lower = token.toLowerCase();
    if (extractedYear && lower === extractedYear) return false;
    if (TECHNICAL_FILENAME_TOKENS.has(lower)) return false;
    if (/^v\d{1,2}$/i.test(lower)) return false;
    if (/^\d{3,4}x\d{3,4}$/i.test(lower)) return false;
    return true;
  });

  const finalTokens = filteredTokens.length > 0 ? filteredTokens : rawTokens;
  const title =
    finalTokens
      .map((word, idx) => toTitleCaseWord(word, idx === 0 || idx === finalTokens.length - 1))
      .join(' ')
      .trim() || 'Untitled Work';

  const yearCreated =
    extractedYear ||
    (file.createdTime ? file.createdTime.slice(0, 4) : '') ||
    new Date().getFullYear().toString();

  // Detect medium cues from tokenized filename words or folder path (avoids `_` breaking `\b`)
  const cueContext = `${rawTokens.join(' ')} ${(file.folderPath || '').replace(/[_-]+/g, ' ')} ${(activeFolderName || '').replace(/[_-]+/g, ' ')}`;
  const matchedCue = MEDIUM_FILENAME_CUES.find((cue) => cue.pattern.test(cueContext));

  const baseMedium = matchedCue
    ? matchedCue.label
    : mediaType === 'video'
      ? 'Studio Film'
      : mediaType === 'audio'
        ? 'Audio Recording'
        : mediaType === 'storybook'
          ? 'Illustrated Storybook'
          : 'Digital Artwork';

  const mediumLabel = extUpper && extUpper.length <= 6 ? `${baseMedium} · ${extUpper}` : baseMedium;

  // Derive clean folder context label for altText (skipping root folder name)
  const folderParts = (file.folderPath || '')
    .split(/[\\/]/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        Boolean(p) &&
        p.toLowerCase() !== (rootFolderName || '').toLowerCase() &&
        p.toLowerCase() !== 'clp-design-lab' &&
        p.toLowerCase() !== 'clp-design-labs'
    );
  const contextLabel = folderParts
    .map((seg) =>
      seg
        .split(/[\s_-]+/)
        .map((w, i, arr) => toTitleCaseWord(w, i === 0 || i === arr.length - 1))
        .join(' ')
    )
    .join(' / ');

  const altText = contextLabel
    ? `${title} — ${baseMedium} in ${contextLabel}`
    : `${title} — ${baseMedium}`;

  const inferredTags: string[] = [];
  if (matchedCue) inferredTags.push(matchedCue.tag);

  return {
    title,
    yearCreated,
    mediumLabel,
    altText,
    tags: inferredTags,
  };
}

/**
 * Converts a scanned Google Drive file + optional parsed `.md` sidecar into a fully validated
 * Firestore-compliant media record (separating cover posters — both image and video — from
 * gallery artefacts automatically).
 */
export function buildDriveMediaRecord(params: {
  file: DriveMediaFile;
  parsedSidecar?: ParsedSidecarMetadata;
  rootFolderName?: string;
  activeFolderName?: string;
  collectionId?: string;
  fallbackPoemNote?: string;
  defaultOriginalAuthorName?: string;
  status?: ModerationStatus;
}): SyncedDriveRecord {
  const {
    file,
    parsedSidecar = {},
    rootFolderName,
    activeFolderName,
    collectionId = '',
    fallbackPoemNote = '',
    defaultOriginalAuthorName = '',
    status = 'approved',
  } = params;

  const inferredMediaType = inferMediaTypeFromMime(file.mimeType, file.name, file.folderPath);
  const { mediaUrl, thumbnailUrl } = buildDriveMediaUrls(file);

  const pathContext = `${file.folderPath || ''} ${activeFolderName || ''}`;
  const folderSuggestsExternal = /external|guest|collab/i.test(pathContext);

  const detectedCover = isDriveCoverPosterFile(file, rootFolderName, activeFolderName);
  const effectiveSidecar: ParsedSidecarMetadata = detectedCover ? {} : parsedSidecar;
  const sidecarScope = detectedCover ? null : normalizeCoverScope(effectiveSidecar.coverScope);
  const isCoverPoster =
    Boolean(detectedCover) ||
    ((inferredMediaType === 'image' ||
      inferredMediaType === 'video' ||
      inferredMediaType === 'audio') &&
      (effectiveSidecar.role === 'cover-poster' || Boolean(sidecarScope)));

  const resolvedScope: CoverScope | null = isCoverPoster
    ? detectedCover?.scope || sidecarScope || 'home'
    : null;
  const resolvedPriority = detectedCover?.priority || 'poster';
  const isExternalWork =
    effectiveSidecar.origin === 'external-artist' || folderSuggestsExternal;

  const inferred = inferMetadataFromDriveFilename(file, rootFolderName, activeFolderName);

  // Attribution hierarchy:
  // 1. Explicit `.md` sidecar `artist` / `author` / `owner` (highest priority for all works)
  // 2. Optional configured studio default artist for Original works (never applied to Guest/External works)
  // 3. Honest fallback: 'Unknown' (never a system sync bot name)
  const sidecarAuthor = sanitizeString(
    effectiveSidecar.authorName || '',
    FIELD_LIMITS.authorNameMax
  );
  const studioDefaultAuthor =
    !isCoverPoster && !isExternalWork
      ? sanitizeString(defaultOriginalAuthorName || '', FIELD_LIMITS.authorNameMax)
      : '';
  const resolvedAuthorName = normalizeDisplayAuthorName(
    isCoverPoster ? DEFAULT_SYNC_AUTHOR_NAME : sidecarAuthor || studioDefaultAuthor
  );

  const fileExt = getFileExtension(file.name);
  const coverExtraTags = ['google-drive'];
  if ((inferredMediaType === 'video' || inferredMediaType === 'audio') && fileExt) {
    coverExtraTags.push(`${COVER_FORMAT_TAG_PREFIX}${fileExt}`);
  }

  const rawTags =
    isCoverPoster && resolvedScope
      ? buildCoverPosterTags(resolvedScope, resolvedPriority, coverExtraTags)
      : Array.from(
          new Set([
            ...(effectiveSidecar.tags || []),
            ...inferred.tags,
            'google-drive',
            inferredMediaType,
            ...(isExternalWork ? ['external-artist'] : []),
          ])
        );

  const cleanedTags = rawTags
    .map((t) => sanitizeString(t, 40))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.tagsMax);

  const rawTitle = isCoverPoster
    ? `Cover Poster — ${detectedCover?.scopeLabel || resolvedScope || 'Home'}`
    : effectiveSidecar.title || inferred.title;

  const title = sanitizeString(rawTitle, FIELD_LIMITS.titleMax) || 'Untitled Work';

  const coverKindLabel =
    inferredMediaType === 'video'
      ? 'video'
      : inferredMediaType === 'audio'
        ? 'audio'
        : 'image';
  const rawAlt = isCoverPoster
    ? `${detectedCover?.scopeLabel || resolvedScope || 'Home'} cover ${coverKindLabel}`
    : effectiveSidecar.altText || file.description || inferred.altText;

  const altText =
    sanitizeString(rawAlt, FIELD_LIMITS.altTextMax).length >= FIELD_LIMITS.altTextMin
      ? sanitizeString(rawAlt, FIELD_LIMITS.altTextMax)
      : `Artwork titled ${title}`.slice(0, FIELD_LIMITS.altTextMax);

  const resolvedArtistNotes = isCoverPoster
    ? ''
    : sanitizeString(
        effectiveSidecar.artistNotes || file.description || '',
        FIELD_LIMITS.artistNotesMax
      );

  const resolvedMedium = isCoverPoster
    ? inferredMediaType === 'video'
      ? `Platform Cover Video${fileExt ? ` · ${fileExt.toUpperCase()}` : ''}`
      : inferredMediaType === 'audio'
        ? `Platform Cover Audio${fileExt ? ` · ${fileExt.toUpperCase()}` : ''}`
        : 'Platform Cover Poster'
    : sanitizeString(
        effectiveSidecar.mediumLabel || inferred.mediumLabel,
        FIELD_LIMITS.mediumLabelMax
      );

  return {
    docId: makeDriveMediaDocId(file.id),
    externalId: sanitizeString(file.id, FIELD_LIMITS.externalIdMax),
    isCoverPoster,
    coverScope: resolvedScope,
    title,
    authorName: resolvedAuthorName,
    mediaType: inferredMediaType,
    mediaUrl: sanitizeString(mediaUrl, FIELD_LIMITS.mediaUrlMax),
    thumbnailUrl: sanitizeString(thumbnailUrl, FIELD_LIMITS.thumbnailUrlMax),
    embedProvider: 'google_drive',
    altText,
    collectionId: isCoverPoster ? '' : sanitizeString(collectionId, FIELD_LIMITS.collectionIdMax),
    poemTitle: isCoverPoster
      ? ''
      : sanitizeString(effectiveSidecar.poemTitle || '', FIELD_LIMITS.poemTitleMax),
    poemBody: isCoverPoster
      ? ''
      : sanitizeString(effectiveSidecar.poemBody || fallbackPoemNote, FIELD_LIMITS.poemBodyMax),
    artistNotes: resolvedArtistNotes,
    storybookPages: [],
    mediumLabel: resolvedMedium,
    dimensionsOrDuration: sanitizeString(
      effectiveSidecar.dimensionsOrDuration || formatDriveDimensions(file),
      FIELD_LIMITS.dimensionsMax
    ),
    yearCreated: sanitizeString(
      effectiveSidecar.yearCreated || inferred.yearCreated,
      FIELD_LIMITS.yearCreatedMax
    ),
    tags: cleanedTags,
    rightsNotice:
      sanitizeString(
        effectiveSidecar.rightsNotice || RIGHTS_PRESETS[0],
        FIELD_LIMITS.rightsNoticeMax
      ) || RIGHTS_PRESETS[0],
    watermarkEnabled: effectiveSidecar.watermarkEnabled ?? true,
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
    (existing.authorName || '') !== next.authorName ||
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
 * Firestore documents. Archives missing `drive_*` docs AND deduplicates legacy non-`drive_*`
 * Google Drive imports (e.g. older `work_*` records pointing to the same Drive file ID)
 * while leaving manual non-Drive uploads untouched.
 */
export function planDriveSyncDiff(
  scannedRecords: SyncedDriveRecord[],
  existingDocs: ExistingSyncedDoc[],
  options: { allowArchive?: boolean } = {}
): DriveSyncPlan {
  const { allowArchive = true } = options;
  const existingById = new Map<string, ExistingSyncedDoc>();
  for (const doc of existingDocs) {
    existingById.set(doc.docId, doc);
  }

  const seenIds = new Set<string>();
  const seenExternalIds = new Set<string>();
  const toCreate: SyncedDriveRecord[] = [];
  const toUpdate: Array<{ record: SyncedDriveRecord; existing: ExistingSyncedDoc }> = [];
  const unchanged: SyncedDriveRecord[] = [];

  for (const record of scannedRecords) {
    seenIds.add(record.docId);
    if (record.externalId) seenExternalIds.add(record.externalId);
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
  for (const doc of existingDocs) {
    if (doc.status === 'archived') continue;

    // 1. Canonical `drive_*` doc removed from Google Drive
    if (isDriveSyncedDocId(doc.docId)) {
      if (allowArchive && !seenIds.has(doc.docId)) {
        toArchive.push(doc);
      }
      continue;
    }

    // 2. Legacy non-`drive_*` Google Drive import (e.g. `work_*` created before deterministic IDs)
    if (isLegacyGoogleDriveDoc(doc)) {
      const legacyDriveId = extractDriveFileIdFromDoc(doc);
      const isDuplicateOfCanonical = Boolean(legacyDriveId && seenExternalIds.has(legacyDriveId));
      if (isDuplicateOfCanonical || allowArchive) {
        toArchive.push(doc);
      }
    }
  }

  return { toCreate, toUpdate, toArchive, unchanged };
}

// =============================================================================
// Lightweight Firestore REST v1 Value Converters & Schema Integrity Guard
// =============================================================================

export type FirestoreRestValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

/**
 * Validates that a Firestore REST v1 payload matches `firestore.rules` (`isValidMediaItem`)
 * and `firebase-blueprint.json` verbatim so GitHub Actions sync can never corrupt the data model.
 */
export function validateFirestoreFieldsParity(
  fields: Record<string, FirestoreRestValue>
): void {
  const keys = Object.keys(fields);
  for (const required of FIRESTORE_REQUIRED_KEYS) {
    if (!(required in fields)) {
      throw new Error(`Firestore schema violation: missing required field "${required}".`);
    }
  }
  for (const key of keys) {
    if (!FIRESTORE_ALLOWED_KEYS.has(key)) {
      throw new Error(`Firestore schema violation: unexpected field "${key}".`);
    }
  }

  const title = readString(fields.title);
  if (title.length < 1 || title.length > FIELD_LIMITS.titleMax) {
    throw new Error(`Firestore schema violation: title length (${title.length}) out of bounds.`);
  }
  const altText = readString(fields.altText);
  if (altText.length < FIELD_LIMITS.altTextMin || altText.length > FIELD_LIMITS.altTextMax) {
    throw new Error(`Firestore schema violation: altText length (${altText.length}) out of bounds.`);
  }
  const authorId = readString(fields.authorId);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(authorId)) {
    throw new Error(`Firestore schema violation: invalid authorId "${authorId}".`);
  }
  const tags = readStringArray(fields.tags);
  if (tags.length > FIELD_LIMITS.tagsMax) {
    throw new Error(`Firestore schema violation: tags count (${tags.length}) exceeds limit.`);
  }
  if (!readTimestamp(fields.createdAt) || !readTimestamp(fields.updatedAt)) {
    throw new Error('Firestore schema violation: createdAt and updatedAt must be timestamps.');
  }
}

export function toFirestoreFields(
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
): Record<string, FirestoreRestValue> {
  const resolvedCollectionId = record.isCoverPoster
    ? ''
    : sanitizeString(
        meta.collectionIdOverride !== undefined ? meta.collectionIdOverride : record.collectionId,
        FIELD_LIMITS.collectionIdMax
      );

  const fields: Record<string, FirestoreRestValue> = {
    title: { stringValue: record.title },
    mediaType: { stringValue: record.mediaType },
    mediaUrl: { stringValue: record.mediaUrl },
    thumbnailUrl: { stringValue: record.thumbnailUrl },
    embedProvider: { stringValue: record.embedProvider },
    externalId: { stringValue: record.externalId },
    altText: { stringValue: record.altText },
    collectionId: { stringValue: resolvedCollectionId },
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
    authorId: {
      stringValue:
        sanitizeString(meta.authorId, 128).replace(/[^a-zA-Z0-9_-]/g, '') ||
        DEFAULT_SYNC_AUTHOR_ID,
    },
    authorName: {
      stringValue: normalizeDisplayAuthorName(
        sanitizeString(meta.authorName || record.authorName, FIELD_LIMITS.authorNameMax)
      ),
    },
    moderationNote: {
      stringValue: sanitizeString(meta.moderationNote || '', FIELD_LIMITS.moderationNoteMax),
    },
    moderatedBy: {
      stringValue: sanitizeString(meta.moderatedBy || '', 128),
    },
    createdAt: { timestampValue: meta.createdAtIso },
    updatedAt: { timestampValue: meta.updatedAtIso },
  };

  validateFirestoreFieldsParity(fields);
  return fields;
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
    embedProvider: readString(f.embedProvider),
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
    moderationNote: readString(f.moderationNote),
    moderatedBy: readString(f.moderatedBy),
    createdAt: readTimestamp(f.createdAt),
  };
}
