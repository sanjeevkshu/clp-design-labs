import type { MediaType } from '../types/media';

export interface DriveFolder {
  id: string;
  name: string;
  modifiedTime?: string;
  path?: string;
}

export interface DriveMediaFile {
  id: string;
  name: string;
  mimeType: string;
  description?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  createdTime?: string;
  modifiedTime?: string;
  size?: string;
  folderId?: string;
  folderPath?: string;
  imageMediaMetadata?: {
    width?: number;
    height?: number;
  };
  videoMediaMetadata?: {
    width?: number;
    height?: number;
    durationMillis?: string;
  };
}

export interface DriveSidecarFile {
  id: string;
  name: string;
  mimeType: string;
  folderId?: string;
}

export interface DriveFolderScanResult {
  rootFolder: DriveFolder;
  subfolders: DriveFolder[];
  files: DriveMediaFile[];
  sidecars: DriveSidecarFile[];
}

export interface ParsedSidecarMetadata {
  title?: string;
  authorName?: string;
  poemTitle?: string;
  poemBody?: string;
  altText?: string;
  origin?: 'original' | 'external-artist';
  role?: 'artefact' | 'cover-poster';
  coverScope?: string;
  mediumLabel?: string;
  dimensionsOrDuration?: string;
  yearCreated?: string;
  tags?: string[];
  rightsNotice?: string;
  watermarkEnabled?: boolean;
  artistNotes?: string;
}

export function getBaseFilename(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').trim().toLowerCase();
}

/**
 * Extracts a Google Drive folder ID from a pasted share URL or raw folder ID.
 * Supports:
 * - https://drive.google.com/drive/folders/<ID>?usp=sharing
 * - https://drive.google.com/drive/u/0/folders/<ID>
 * - https://drive.google.com/open?id=<ID>
 * - https://drive.google.com/folderview?id=<ID>
 * - Raw folder ID string
 */
export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const folderPathMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderPathMatch?.[1]) return folderPathMatch[1];

  const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (queryIdMatch?.[1]) return queryIdMatch[1];

  // Raw Drive ID (no slashes, spaces, or protocol)
  if (/^[a-zA-Z0-9_-]{15,64}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Extracts a Google Drive file ID from a share link (e.g. /file/d/<ID>/view or ?id=<ID>).
 */
export function extractDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const filePathMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (filePathMatch?.[1]) return filePathMatch[1];

  if (trimmed.includes('drive.google.com')) {
    const queryIdMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if (queryIdMatch?.[1]) return queryIdMatch[1];
  }

  return null;
}

/**
 * Normalizes a pasted Google Drive file link into a renderable durable URL.
 */
export function normalizeDriveMediaUrl(url: string, mediaType: MediaType): string {
  const trimmed = url.trim();
  if (!trimmed.includes('drive.google.com')) return trimmed;
  if (trimmed.includes('/thumbnail?id=') || trimmed.includes('/preview')) return trimmed;

  const fileId = extractDriveFileId(trimmed);
  if (!fileId) return trimmed;

  if (mediaType === 'image' || mediaType === 'storybook') {
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;
  }
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

/**
 * Builds an ordered list of streamable URLs for a publicly shared Google Drive video/audio file:
 * 1. Same-origin Range-streaming proxy (`/api/drive-media/<id>`) — eliminates cross-origin
 *    Drive hotlinking/ORB blocks so `<video>` and `<audio>` play natively in-place.
 * 2. Direct `drive.usercontent.google.com` download endpoint (fallback for static hosts).
 * 3. Legacy `drive.google.com/uc?export=download` endpoint.
 */
export function buildDriveDirectStreamUrls(fileIdOrUrl: string, formatHint?: string): string[] {
  const trimmed = (fileIdOrUrl || '').trim();
  if (!trimmed) return [];
  const fileId = /^[a-zA-Z0-9_-]{10,128}$/.test(trimmed) ? trimmed : extractDriveFileId(trimmed);
  if (!fileId) return [];

  const encodedId = encodeURIComponent(fileId);
  const safeExt = (formatHint || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const extQuery = safeExt ? `?ext=${encodeURIComponent(safeExt)}` : '';

  return [
    `/api/drive-media/${encodedId}${extQuery}`,
    `https://drive.usercontent.google.com/download?id=${encodedId}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${encodedId}`,
  ];
}

/**
 * Primary direct stream URL suitable for native HTML5 `<video>` and `<audio>` elements.
 */
export function buildDriveDirectStreamUrl(fileIdOrUrl: string, formatHint?: string): string | null {
  return buildDriveDirectStreamUrls(fileIdOrUrl, formatHint)[0] || null;
}

/**
 * Extracts a lowercase file extension (without leading dot) from a filename or URL.
 */
export function getFileExtension(fileNameOrUrl: string): string {
  const clean = (fileNameOrUrl || '').split(/[?#]/)[0];
  const match = clean.match(/\.([a-zA-Z0-9]{2,6})$/);
  return match ? match[1].toLowerCase() : '';
}

export async function getDriveFolderMetadata(
  accessToken: string,
  folderId: string
): Promise<DriveFolder> {
  const params = new URLSearchParams({
    fields: 'id,name,modifiedTime,mimeType',
    supportsAllDrives: 'true',
  });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        'That Google Drive folder link could not be found. Check that the link is valid and shared with your signed-in Google account.'
      );
    }
    const errText = await res.text();
    throw new Error(`Unable to open Google Drive folder (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as DriveFolder & { mimeType?: string };
  if (data.mimeType && data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error(
      'That link points to a single file rather than a folder. Paste a Google Drive folder link (drive.google.com/drive/folders/...) instead.'
    );
  }
  return {
    id: data.id,
    name: data.name,
    modifiedTime: data.modifiedTime,
    path: data.name,
  };
}

export async function listDriveSubfolders(
  accessToken: string,
  parentFolderId: string
): Promise<DriveFolder[]> {
  const safeId = parentFolderId.replace(/'/g, '');
  const params = new URLSearchParams({
    q: `'${safeId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id,name,modifiedTime)',
    orderBy: 'name',
    pageSize: '60',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as { files?: DriveFolder[] };
  return data.files ?? [];
}

export async function listDriveFolders(accessToken: string): Promise<DriveFolder[]> {
  const params = new URLSearchParams({
    q: "mimeType = 'application/vnd.google-apps.folder' and trashed = false",
    fields: 'files(id,name,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '60',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive folder request failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { files?: DriveFolder[] };
  return data.files ?? [];
}

export async function listDriveMediaFiles(
  accessToken: string,
  folderId?: string,
  searchQuery?: string
): Promise<DriveMediaFile[]> {
  const filters: string[] = [
    "(mimeType contains 'image/' or mimeType contains 'video/' or mimeType contains 'audio/' or mimeType = 'application/ogg' or mimeType = 'application/mp4' or name contains '.mp4' or name contains '.webm' or name contains '.m4v' or name contains '.mov' or name contains '.m4a' or name contains '.mp3' or name contains '.opus' or name contains '.ogg' or name contains '.aac' or name contains '.wav' or name contains '.flac')",
    'trashed = false',
  ];
  if (folderId) {
    const safeId = folderId.replace(/'/g, '');
    filters.push(`'${safeId}' in parents`);
  }
  if (searchQuery && searchQuery.trim()) {
    const safeQuery = searchQuery.trim().replace(/'/g, "\\'");
    filters.push(`name contains '${safeQuery}'`);
  }

  const params = new URLSearchParams({
    q: filters.join(' and '),
    fields:
      'files(id,name,mimeType,description,thumbnailLink,webViewLink,createdTime,modifiedTime,size,imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis))',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive media request failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { files?: DriveMediaFile[] };
  return (data.files ?? [])
    .filter(
      (f) =>
        f.mimeType !== 'application/vnd.google-apps.folder' &&
        !/\.(md|markdown|txt|json)$/i.test(f.name || '')
    )
    .map((f) => ({
      ...f,
      folderId: folderId || undefined,
    }));
}

export async function listDriveSidecarFiles(
  accessToken: string,
  folderId?: string
): Promise<DriveSidecarFile[]> {
  const filters: string[] = [
    "(name contains '.md' or mimeType = 'text/markdown' or mimeType = 'text/plain')",
    'trashed = false',
  ];
  if (folderId) {
    const safeId = folderId.replace(/'/g, '');
    filters.push(`'${safeId}' in parents`);
  }

  const params = new URLSearchParams({
    q: filters.join(' and '),
    fields: 'files(id,name,mimeType)',
    orderBy: 'modifiedTime desc',
    pageSize: '80',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as { files?: DriveSidecarFile[] };
  return (data.files ?? [])
    .filter((f) => /\.(md|markdown|txt)$/i.test(f.name))
    .map((f) => ({
      ...f,
      folderId: folderId || undefined,
    }));
}

/**
 * Recursively scans a linked Google Drive folder (e.g. `clp-design-lab`) and its
 * nested subfolders so media files and paired `.md` sidecars in `imagery/original-creations/`
 * are discovered automatically in one paste.
 */
export async function scanDriveFolderTree(
  accessToken: string,
  rootFolderId: string,
  searchQuery?: string,
  maxDepth = 4
): Promise<DriveFolderScanResult> {
  const rootFolder = await getDriveFolderMetadata(accessToken, rootFolderId);

  const visited = new Set<string>([rootFolder.id]);
  const foldersToScan: Array<{ id: string; name: string; path: string; depth: number }> = [
    { id: rootFolder.id, name: rootFolder.name, path: '', depth: 0 },
  ];
  const discoveredSubfolders: DriveFolder[] = [];

  // Breadth-first traversal up to maxDepth (cap at 30 folders to stay snappy)
  let cursor = 0;
  while (cursor < foldersToScan.length && foldersToScan.length < 30) {
    const current = foldersToScan[cursor++];
    if (current.depth >= maxDepth) continue;

    const children = await listDriveSubfolders(accessToken, current.id);
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      const childPath = current.path ? `${current.path} / ${child.name}` : child.name;
      discoveredSubfolders.push({ ...child, path: childPath });
      foldersToScan.push({
        id: child.id,
        name: child.name,
        path: childPath,
        depth: current.depth + 1,
      });
      if (foldersToScan.length >= 30) break;
    }
  }

  const batchResults = await Promise.all(
    foldersToScan.map(async (folder) => {
      const [mediaFiles, sidecarFiles] = await Promise.all([
        listDriveMediaFiles(accessToken, folder.id, searchQuery),
        listDriveSidecarFiles(accessToken, folder.id),
      ]);
      return {
        mediaFiles: mediaFiles.map((f) => ({
          ...f,
          folderId: folder.id,
          folderPath: folder.path || rootFolder.name,
        })),
        sidecarFiles: sidecarFiles.map((sc) => ({
          ...sc,
          folderId: folder.id,
        })),
      };
    })
  );

  const allFiles: DriveMediaFile[] = [];
  const allSidecars: DriveSidecarFile[] = [];
  for (const batch of batchResults) {
    allFiles.push(...batch.mediaFiles);
    allSidecars.push(...batch.sidecarFiles);
  }

  return {
    rootFolder,
    subfolders: discoveredSubfolders,
    files: allFiles,
    sidecars: allSidecars,
  };
}

export async function fetchDriveTextFile(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to read sidecar markdown (${res.status})`);
  }
  return res.text();
}

function unquoteYamlValue(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Parses a CLP Design Labs sidecar Markdown file (.md) with optional YAML frontmatter
 * and Markdown poem body into MediaItem metadata fields.
 */
export function parseClpMarkdownSidecar(rawMarkdown: string): ParsedSidecarMetadata {
  const normalized = rawMarkdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) return {};

  const result: ParsedSidecarMetadata = {};
  let body = normalized;

  const frontmatterMatch = normalized.match(/^---\s*\n([\s\S]*?)\n---\s*(?:\n([\s\S]*))?$/);
  if (frontmatterMatch) {
    const yamlBlock = frontmatterMatch[1];
    body = (frontmatterMatch[2] || '').trim();

    const lines = yamlBlock.split('\n');
    let activeListKey: string | null = null;
    const collectedTags: string[] = [];

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      if (activeListKey === 'tags' && trimmed.startsWith('- ')) {
        const tagVal = unquoteYamlValue(trimmed.slice(2));
        if (tagVal) collectedTags.push(tagVal);
        continue;
      }

      const kvMatch = rawLine.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
      if (!kvMatch) continue;

      const key = kvMatch[1].toLowerCase();
      const rawVal = kvMatch[2].trim();
      activeListKey = null;

      if (key === 'tags') {
        if (!rawVal) {
          activeListKey = 'tags';
        } else {
          const inner = rawVal.replace(/^\[/, '').replace(/\]$/, '');
          inner
            .split(',')
            .map((t) => unquoteYamlValue(t))
            .filter(Boolean)
            .forEach((t) => collectedTags.push(t));
        }
        continue;
      }

      const val = unquoteYamlValue(rawVal);
      if (!val) continue;

      switch (key) {
        case 'title':
          result.title = val;
          break;
        case 'artist':
        case 'author':
        case 'owner':
        case 'creator':
        case 'by':
        case 'authorname':
        case 'author_name':
        case 'artistname':
        case 'artist_name':
          result.authorName = val;
          break;
        case 'poemtitle':
        case 'poem_title':
          result.poemTitle = val;
          break;
        case 'alttext':
        case 'alt_text':
        case 'alt':
          result.altText = val;
          break;
        case 'origin':
          if (val.toLowerCase().includes('external') || val.toLowerCase().includes('guest')) {
            result.origin = 'external-artist';
          } else {
            result.origin = 'original';
          }
          break;
        case 'role':
        case 'assetrole':
        case 'asset_role':
          if (val.toLowerCase().includes('cover') || val.toLowerCase().includes('poster')) {
            result.role = 'cover-poster';
          } else {
            result.role = 'artefact';
          }
          break;
        case 'coverscope':
        case 'cover_scope':
        case 'scope':
          result.coverScope = val;
          break;
        case 'medium':
        case 'mediumlabel':
        case 'medium_label':
          result.mediumLabel = val;
          break;
        case 'dimensions':
        case 'dimensionsorduration':
        case 'duration':
          result.dimensionsOrDuration = val;
          break;
        case 'year':
        case 'yearcreated':
        case 'year_created':
          result.yearCreated = val;
          break;
        case 'rights':
        case 'rightsnotice':
        case 'rights_notice':
          result.rightsNotice = val;
          break;
        case 'watermark':
        case 'watermarkenabled':
        case 'watermark_enabled':
          result.watermarkEnabled = val.toLowerCase() !== 'false';
          break;
        case 'artistnotes':
        case 'artist_notes':
        case 'notes':
          result.artistNotes = val;
          break;
      }
    }

    if (collectedTags.length > 0) {
      result.tags = Array.from(new Set(collectedTags));
    }
  }

  // If the poem body starts with a Markdown H1/H2 heading and poemTitle wasn't set, extract it
  if (body) {
    const headingMatch = body.match(/^#{1,2}\s+(.+)\n+([\s\S]*)$/);
    if (headingMatch && !result.poemTitle) {
      result.poemTitle = headingMatch[1].trim();
      result.poemBody = headingMatch[2].trim();
    } else {
      result.poemBody = body;
    }
  }

  return result;
}

const AUDIO_FILE_EXTENSIONS = new Set([
  'mp3',
  'm4a',
  'aac',
  'opus',
  'ogg',
  'oga',
  'wav',
  'flac',
]);

const VIDEO_FILE_EXTENSIONS = new Set(['mp4', 'm4v', 'mov', 'ogv', 'mkv', 'avi']);

const IMAGE_FILE_EXTENSIONS = new Set(['webp', 'jpg', 'jpeg', 'png', 'gif', 'avif', 'svg']);

/**
 * Infers canonical MediaType from Google Drive MIME type with extension & folder fallback so
 * Drive MIME quirks (e.g. `application/octet-stream` on `.opus`/`.m4a`, `video/mp4` on `.m4a`,
 * or `video/webm` for audio-only `.webm` inside `audios/`) are classified accurately.
 */
export function inferMediaTypeFromMime(
  mimeType: string,
  fileName?: string,
  folderPath?: string
): MediaType {
  const mime = (mimeType || '').toLowerCase().trim();
  const ext = fileName ? getFileExtension(fileName) : '';

  if (ext && AUDIO_FILE_EXTENSIONS.has(ext)) return 'audio';
  if (ext && VIDEO_FILE_EXTENSIONS.has(ext)) return 'video';
  if (ext === 'webm') {
    const inAudioFolder = /(^|[\s/\\_-])audios?($|[\s/\\_-])/i.test(folderPath || '');
    if (mime.startsWith('audio/') || inAudioFolder) return 'audio';
    return 'video';
  }
  if (ext && IMAGE_FILE_EXTENSIONS.has(ext)) return 'image';

  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/') || mime === 'application/ogg') return 'audio';
  return 'image';
}

export function formatDriveDimensions(file: DriveMediaFile): string {
  if (file.imageMediaMetadata?.width && file.imageMediaMetadata?.height) {
    return `${file.imageMediaMetadata.width} × ${file.imageMediaMetadata.height} px`;
  }
  if (file.videoMediaMetadata?.durationMillis) {
    const totalSec = Math.max(1, Math.round(Number(file.videoMediaMetadata.durationMillis) / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }
  if (file.size) {
    const mb = Number(file.size) / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(Number(file.size) / 1024))} KB`;
  }
  return '';
}

export function buildDriveMediaUrls(file: DriveMediaFile): {
  mediaUrl: string;
  thumbnailUrl: string;
  previewUrl: string;
} {
  // Append deterministic version token from modifiedTime so in-place Drive file updates bust browser cache
  let versionSuffix = '';
  if (file.modifiedTime) {
    const parsedMs = Date.parse(file.modifiedTime);
    if (!Number.isNaN(parsedMs)) {
      versionSuffix = `&v=${Math.floor(parsedMs / 1000)}`;
    }
  }

  // Durable Google Drive thumbnail endpoint (works cleanly when folder is shared "Anyone with the link")
  const durableImageUrl = `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w1600${versionSuffix}`;
  const previewUrl = file.thumbnailLink
    ? file.thumbnailLink.replace(/=s\d+$/, '=s600')
    : durableImageUrl;

  const mediaType = inferMediaTypeFromMime(file.mimeType, file.name, file.folderPath);
  if (mediaType === 'image') {
    return {
      mediaUrl: durableImageUrl,
      thumbnailUrl: durableImageUrl,
      previewUrl,
    };
  }
  return {
    mediaUrl: `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview`,
    thumbnailUrl: durableImageUrl,
    previewUrl,
  };
}
