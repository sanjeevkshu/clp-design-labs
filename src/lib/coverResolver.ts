import type { MediaDomain } from '../data/journeyCatalog';
import type { MediaItem } from '../types/media';

export type CoverPriority = 'poster' | 'hero-banner';

export type CoverScope =
  | 'home'
  | 'collaborate'
  | `domain:${MediaDomain}`
  | `category:${MediaDomain}/${string}`;

export interface CoverPosterMeta {
  isCover: boolean;
  priority: CoverPriority;
  scope: CoverScope;
  scopeLabel: string;
}

export interface ResolvedCover {
  src: string;
  alt: string;
  source: 'poster' | 'hero-banner' | 'random-group' | 'default' | 'loading';
  item?: MediaItem;
  videoCover?: MediaItem;
  audioCover?: MediaItem;
}

export interface CoverScopeOption {
  scope: CoverScope;
  label: string;
  drivePathHint: string;
}

export const COVER_POSTER_TAG = 'cover-poster';
export const COVER_SCOPE_TAG_PREFIX = 'cover-scope:';
export const COVER_PRIORITY_TAG_PREFIX = 'cover-priority:';
export const COVER_FORMAT_TAG_PREFIX = 'cover-format:';

export const CANONICAL_COVER_NAME = 'poster';
export const ALIAS_COVER_NAME = 'hero-banner';

/** Preferred web-optimized video formats in priority order (highest score first). */
export const VIDEO_COVER_FORMAT_PRIORITY: Record<string, number> = {
  webm: 5,
  mp4: 4,
  m4v: 3,
  mov: 2,
  ogv: 1,
};

/** Preferred web-optimized audio formats in priority order (highest score first). */
export const AUDIO_COVER_FORMAT_PRIORITY: Record<string, number> = {
  opus: 6,
  ogg: 5,
  m4a: 4,
  aac: 4,
  mp3: 3,
  webm: 2,
  wav: 1,
  flac: 1,
};

export const COVER_CACHE_STORAGE_KEY = 'clp_cached_cover_posters_v1';

export const COVER_SCOPE_OPTIONS: CoverScopeOption[] = [
  {
    scope: 'home',
    label: 'Home Opening Cover',
    drivePathHint: 'clp-design-lab/poster.webp',
  },
  {
    scope: 'collaborate',
    label: 'Collaborate Studio Cover',
    drivePathHint: 'clp-design-lab/collaborate/poster.webp',
  },
  {
    scope: 'domain:imagery',
    label: 'Domain · Imagery',
    drivePathHint: 'clp-design-lab/imagery/poster.webp',
  },
  {
    scope: 'domain:storybooks',
    label: 'Domain · Story Books',
    drivePathHint: 'clp-design-lab/storybooks/poster.webp',
  },
  {
    scope: 'domain:videos',
    label: 'Domain · Videos & Live',
    drivePathHint: 'clp-design-lab/videos/poster.webp',
  },
  {
    scope: 'domain:audios',
    label: 'Domain · Audio',
    drivePathHint: 'clp-design-lab/audios/poster.webp',
  },
  {
    scope: 'category:imagery/original-creations',
    label: 'Category · Imagery / Originals',
    drivePathHint: 'clp-design-lab/imagery/original-creations/poster.webp',
  },
  {
    scope: 'category:imagery/external-artists',
    label: 'Category · Imagery / Guest Artists',
    drivePathHint: 'clp-design-lab/imagery/external-artists/poster.webp',
  },
  {
    scope: 'category:imagery/poetic-editions',
    label: 'Category · Imagery / Poetic Works',
    drivePathHint: 'clp-design-lab/imagery/poetic-editions/poster.webp',
  },
  {
    scope: 'category:imagery/all-works',
    label: 'Category · Imagery / All Imagery',
    drivePathHint: 'clp-design-lab/imagery/all-works/poster.webp',
  },
  {
    scope: 'category:storybooks/original-creations',
    label: 'Category · Story Books / Originals',
    drivePathHint: 'clp-design-lab/storybooks/original-creations/poster.webp',
  },
  {
    scope: 'category:storybooks/external-artists',
    label: 'Category · Story Books / Guest Artists',
    drivePathHint: 'clp-design-lab/storybooks/external-artists/poster.webp',
  },
  {
    scope: 'category:storybooks/poetic-editions',
    label: 'Category · Story Books / Poetic Works',
    drivePathHint: 'clp-design-lab/storybooks/poetic-editions/poster.webp',
  },
  {
    scope: 'category:videos/original-creations',
    label: 'Category · Videos / Originals',
    drivePathHint: 'clp-design-lab/videos/original-creations/poster.webp',
  },
  {
    scope: 'category:videos/external-artists',
    label: 'Category · Videos / Guest Artists',
    drivePathHint: 'clp-design-lab/videos/external-artists/poster.webp',
  },
  {
    scope: 'category:videos/live-salons',
    label: 'Category · Videos / Live Salons',
    drivePathHint: 'clp-design-lab/videos/live-salons/poster.webp',
  },
  {
    scope: 'category:audios/original-creations',
    label: 'Category · Audio / Originals',
    drivePathHint: 'clp-design-lab/audios/original-creations/poster.webp',
  },
  {
    scope: 'category:audios/external-artists',
    label: 'Category · Audio / Guest Artists',
    drivePathHint: 'clp-design-lab/audios/external-artists/poster.webp',
  },
  {
    scope: 'category:audios/poetic-editions',
    label: 'Category · Audio / Poetic Works',
    drivePathHint: 'clp-design-lab/audios/poetic-editions/poster.webp',
  },
];

const DOMAIN_SEGMENT_MAP: Record<string, MediaDomain> = {
  imagery: 'imagery',
  images: 'imagery',
  graphics: 'imagery',
  art: 'imagery',
  storybooks: 'storybooks',
  'story-books': 'storybooks',
  books: 'storybooks',
  videos: 'videos',
  'videos-live': 'videos',
  'videos-and-live': 'videos',
  films: 'videos',
  video: 'videos',
  audios: 'audios',
  audio: 'audios',
  poetry: 'audios',
};

const CATEGORY_SEGMENT_MAP: Record<string, string> = {
  'original-creations': 'original-creations',
  originals: 'original-creations',
  original: 'original-creations',
  'studio-editions': 'original-creations',
  'external-artists': 'external-artists',
  'guest-artists': 'external-artists',
  guests: 'external-artists',
  collaborations: 'external-artists',
  external: 'external-artists',
  'poetic-editions': 'poetic-editions',
  'poetic-works': 'poetic-editions',
  poetic: 'poetic-editions',
  verse: 'poetic-editions',
  'live-salons': 'live-salons',
  livestreams: 'live-salons',
  live: 'live-salons',
  'all-works': 'all-works',
  archive: 'all-works',
};

function normalizeSegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

/**
 * Checks whether a filename represents a dedicated platform cover image
 * (`poster.<ext>` primary, `hero-banner.<ext>` supported alias, or explicit scoped
 * variants like `poster-home.webp`, `poster-imagery.webp`, `hero-banner-videos.jpg`).
 */
export function parseCoverPosterFilename(fileName: string): {
  isCover: boolean;
  priority: CoverPriority | null;
  explicitScopeHint: CoverScope | null;
} {
  const base = fileName.replace(/\.[^/.]+$/, '').trim().toLowerCase();
  const normalized = base.replace(/[_\s]+/g, '-');

  if (normalized === 'poster') {
    return { isCover: true, priority: 'poster', explicitScopeHint: null };
  }
  if (normalized === 'hero-banner' || normalized === 'herobanner') {
    return { isCover: true, priority: 'hero-banner', explicitScopeHint: null };
  }

  // Explicit filename suffix hints (e.g. poster-home.webp, poster-imagery.jpg, hero-banner-collaborate.png)
  const scopedMatch = normalized.match(/^(poster|hero-banner|herobanner)-([a-z0-9-]+)$/);
  if (scopedMatch) {
    const rawPrefix = scopedMatch[1];
    const suffix = scopedMatch[2];
    const priority: CoverPriority = rawPrefix === 'poster' ? 'poster' : 'hero-banner';

    if (suffix === 'home' || suffix === 'root' || suffix === 'landing') {
      return { isCover: true, priority, explicitScopeHint: 'home' };
    }
    if (suffix === 'collaborate' || suffix === 'studio') {
      return { isCover: true, priority, explicitScopeHint: 'collaborate' };
    }
    const domain = DOMAIN_SEGMENT_MAP[suffix];
    if (domain) {
      return { isCover: true, priority, explicitScopeHint: `domain:${domain}` };
    }
  }

  return { isCover: false, priority: null, explicitScopeHint: null };
}

/**
 * Formats a CoverScope key into a human-friendly label for UI badges & Studio forms.
 */
export function formatCoverScopeLabel(scope: CoverScope): string {
  const preset = COVER_SCOPE_OPTIONS.find((opt) => opt.scope === scope);
  if (preset) return preset.label;
  if (scope === 'home') return 'Home Opening Cover';
  if (scope === 'collaborate') return 'Collaborate Studio Cover';
  if (scope.startsWith('domain:')) {
    return `Domain · ${scope.slice('domain:'.length)}`;
  }
  if (scope.startsWith('category:')) {
    const rest = scope.slice('category:'.length).replace('/', ' / ');
    return `Category · ${rest}`;
  }
  return scope;
}

/**
 * Normalizes a raw scope string (from Markdown sidecar frontmatter or tag) into a valid CoverScope.
 */
export function normalizeCoverScope(rawScope?: string): CoverScope | null {
  if (!rawScope) return null;
  const cleaned = rawScope.trim().toLowerCase().replace(/\s+/g, '');
  if (cleaned === 'home' || cleaned === 'root' || cleaned === 'landing') return 'home';
  if (cleaned === 'collaborate' || cleaned === 'studio') return 'collaborate';

  if (cleaned.startsWith('domain:')) {
    const d = DOMAIN_SEGMENT_MAP[normalizeSegment(cleaned.slice('domain:'.length))];
    return d ? `domain:${d}` : null;
  }
  if (cleaned.startsWith('category:')) {
    const parts = cleaned.slice('category:'.length).split('/');
    if (parts.length >= 2) {
      const d = DOMAIN_SEGMENT_MAP[normalizeSegment(parts[0])];
      const rawCat = parts.slice(1).join('/');
      const cat = rawCat.startsWith('collection:')
        ? rawCat
        : CATEGORY_SEGMENT_MAP[normalizeSegment(rawCat)] || normalizeSegment(rawCat);
      if (d && cat) return `category:${d}/${cat}`;
    }
    return null;
  }

  // Shorthand like "imagery" or "imagery/original-creations"
  const slashParts = cleaned.split('/').filter(Boolean);
  if (slashParts.length === 1) {
    const d = DOMAIN_SEGMENT_MAP[normalizeSegment(slashParts[0])];
    return d ? `domain:${d}` : null;
  }
  if (slashParts.length >= 2) {
    const d = DOMAIN_SEGMENT_MAP[normalizeSegment(slashParts[0])];
    const cat =
      CATEGORY_SEGMENT_MAP[normalizeSegment(slashParts[1])] || normalizeSegment(slashParts[1]);
    if (d && cat) return `category:${d}/${cat}`;
  }

  return null;
}

/**
 * Infers the IA cover scope from a Drive file's name and folder path inside `clp-design-lab/`.
 * Examples:
 * - `clp-design-lab/poster.webp` -> `home`
 * - `clp-design-lab/imagery/poster.webp` -> `domain:imagery`
 * - `clp-design-lab/imagery/original-creations/hero-banner.jpg` -> `category:imagery/original-creations`
 * - `clp-design-lab/collaborate/poster.png` -> `collaborate`
 */
export function detectDriveCoverPoster(
  fileName: string,
  folderPath?: string,
  rootFolderName?: string
): CoverPosterMeta | null {
  const parsed = parseCoverPosterFilename(fileName);
  if (!parsed.isCover || !parsed.priority) return null;

  if (parsed.explicitScopeHint) {
    return {
      isCover: true,
      priority: parsed.priority,
      scope: parsed.explicitScopeHint,
      scopeLabel: formatCoverScopeLabel(parsed.explicitScopeHint),
    };
  }

  // Build ordered path segments from rootFolderName + folderPath
  const rawSegments: string[] = [];
  if (rootFolderName) rawSegments.push(rootFolderName);
  if (folderPath) {
    folderPath
      .split(/[\\/]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((seg) => {
        if (rawSegments.length === 0 || normalizeSegment(rawSegments[rawSegments.length - 1]) !== normalizeSegment(seg)) {
          rawSegments.push(seg);
        }
      });
  }

  const normalizedSegments = rawSegments.map(normalizeSegment).filter(Boolean);

  // Strip root prefix like `clp-design-lab`
  const meaningfulSegments = normalizedSegments.filter(
    (seg) => seg !== 'clp-design-lab' && seg !== 'clp-design-labs' && seg !== 'covers'
  );

  if (meaningfulSegments.length === 0) {
    return {
      isCover: true,
      priority: parsed.priority,
      scope: 'home',
      scopeLabel: formatCoverScopeLabel('home'),
    };
  }

  if (meaningfulSegments.some((s) => s === 'collaborate' || s === 'studio')) {
    return {
      isCover: true,
      priority: parsed.priority,
      scope: 'collaborate',
      scopeLabel: formatCoverScopeLabel('collaborate'),
    };
  }

  let matchedDomain: MediaDomain | null = null;
  let domainIndex = -1;
  for (let i = 0; i < meaningfulSegments.length; i++) {
    const candidate = DOMAIN_SEGMENT_MAP[meaningfulSegments[i]];
    if (candidate) {
      matchedDomain = candidate;
      domainIndex = i;
      break;
    }
  }

  if (matchedDomain) {
    // Check subsequent segment for category
    const afterDomain = meaningfulSegments.slice(domainIndex + 1);
    for (const seg of afterDomain) {
      const cat = CATEGORY_SEGMENT_MAP[seg];
      if (cat) {
        const scope: CoverScope = `category:${matchedDomain}/${cat}`;
        return {
          isCover: true,
          priority: parsed.priority,
          scope,
          scopeLabel: formatCoverScopeLabel(scope),
        };
      }
    }

    const scope: CoverScope = `domain:${matchedDomain}`;
    return {
      isCover: true,
      priority: parsed.priority,
      scope,
      scopeLabel: formatCoverScopeLabel(scope),
    };
  }

  // If linked directly to a category folder (e.g. `original-creations`) without parent domain
  for (const seg of meaningfulSegments) {
    const cat = CATEGORY_SEGMENT_MAP[seg];
    if (cat) {
      const fallbackDomain: MediaDomain = cat === 'live-salons' ? 'videos' : 'imagery';
      const scope: CoverScope = `category:${fallbackDomain}/${cat}`;
      return {
        isCover: true,
        priority: parsed.priority,
        scope,
        scopeLabel: formatCoverScopeLabel(scope),
      };
    }
  }

  return {
    isCover: true,
    priority: parsed.priority,
    scope: 'home',
    scopeLabel: formatCoverScopeLabel('home'),
  };
}

/**
 * Builds the canonical cover tags to store on a MediaItem (within Firestore's 10-tag budget).
 */
export function buildCoverPosterTags(
  scope: CoverScope,
  priority: CoverPriority = 'poster',
  extraTags: string[] = []
): string[] {
  const cleanedExtra = extraTags.filter(
    (t) =>
      t !== COVER_POSTER_TAG &&
      !t.startsWith(COVER_SCOPE_TAG_PREFIX) &&
      !t.startsWith(COVER_PRIORITY_TAG_PREFIX)
  );
  return Array.from(
    new Set([
      COVER_POSTER_TAG,
      `${COVER_SCOPE_TAG_PREFIX}${scope}`,
      `${COVER_PRIORITY_TAG_PREFIX}${priority}`,
      ...cleanedExtra,
    ])
  );
}

/**
 * Returns true when a MediaItem is designated as a platform Cover Poster
 * and must be kept separate from content artefact galleries and counts.
 */
export function isCoverPosterItem(item: MediaItem): boolean {
  const tags = (item.tags || []).map((t) => t.toLowerCase().trim());
  return (
    tags.includes(COVER_POSTER_TAG) ||
    tags.some((t) => t.startsWith(COVER_SCOPE_TAG_PREFIX))
  );
}

/**
 * Extracts cover scope & priority from an existing cover poster MediaItem.
 */
export function getCoverPosterMeta(item: MediaItem): {
  scope: CoverScope | null;
  priority: CoverPriority;
  format: string;
} {
  const tags = (item.tags || []).map((t) => t.toLowerCase().trim());
  const scopeTag = tags.find((t) => t.startsWith(COVER_SCOPE_TAG_PREFIX));
  const priorityTag = tags.find((t) => t.startsWith(COVER_PRIORITY_TAG_PREFIX));
  const formatTag = tags.find((t) => t.startsWith(COVER_FORMAT_TAG_PREFIX));

  const scope = scopeTag
    ? normalizeCoverScope(scopeTag.slice(COVER_SCOPE_TAG_PREFIX.length))
    : null;

  let priority: CoverPriority = 'poster';
  if (priorityTag) {
    priority = priorityTag.includes('hero-banner') ? 'hero-banner' : 'poster';
  } else {
    const fromTitle = parseCoverPosterFilename(item.title || '');
    if (fromTitle.priority) priority = fromTitle.priority;
  }

  let format = formatTag ? formatTag.slice(COVER_FORMAT_TAG_PREFIX.length) : '';
  if (!format && item.mediaUrl) {
    const extMatch = item.mediaUrl.split(/[?#]/)[0].match(/\.([a-z0-9]{2,6})$/i);
    if (extMatch?.[1]) format = extMatch[1].toLowerCase();
  }

  return { scope, priority, format };
}

/**
 * Loads previously synced public cover poster metadata from localStorage so returning visitors
 * paint the exact `poster.*` image on frame 0 without flashing a random fallback first.
 * Stores strictly public cover URLs (never auth tokens or PII).
 */
export function loadCachedCoverPosters(): MediaItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COVER_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MediaItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.mediaUrl === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCachedCoverPosters(posters: MediaItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const slim = posters.slice(0, 40).map((p) => ({
      id: p.id,
      title: p.title,
      mediaType: p.mediaType,
      mediaUrl: p.mediaUrl,
      thumbnailUrl: p.thumbnailUrl || '',
      embedProvider: p.embedProvider,
      externalId: p.externalId || '',
      altText: p.altText,
      mediumLabel: p.mediumLabel || '',
      dimensionsOrDuration: p.dimensionsOrDuration || '',
      tags: p.tags || [],
      rightsNotice: p.rightsNotice,
      watermarkEnabled: p.watermarkEnabled,
      isLiveNow: false,
      status: 'approved' as const,
      authorId: p.authorId,
      authorName: p.authorName,
    }));
    window.localStorage.setItem(COVER_CACHE_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

/**
 * Separates platform cover poster items from regular content artefacts.
 */
export function partitionCoverPosters(items: MediaItem[]): {
  contentItems: MediaItem[];
  coverPosters: MediaItem[];
} {
  const contentItems: MediaItem[] = [];
  const coverPosters: MediaItem[] = [];
  for (const item of items) {
    if (isCoverPosterItem(item)) {
      coverPosters.push(item);
    } else {
      contentItems.push(item);
    }
  }
  return { contentItems, coverPosters };
}

/**
 * Returns a valid visual image URL for a MediaItem (avoiding raw video/audio stream URLs as image src).
 */
export function getVisualCoverUrl(item: MediaItem): string | null {
  if (item.thumbnailUrl && item.thumbnailUrl.trim()) {
    return item.thumbnailUrl.trim();
  }
  if (item.mediaType === 'image' || item.mediaType === 'storybook') {
    if (item.mediaUrl && item.mediaUrl.trim()) {
      return item.mediaUrl.trim();
    }
  }
  return null;
}

/**
 * Deterministic 32-bit FNV-1a hash used to turn `(sessionSeed, scope)` into a stable-per-session
 * random selection index without flickering across React re-renders.
 */
function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createCoverSessionSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

/**
 * Resolves the cover image for any IA scope (Home, Collaborate, Domain, or Category):
 * 1. Explicit cover poster matching `scope`, prioritizing `poster` over `hero-banner`.
 * 2. Random visual artwork from `fallbackGroupItems` (seeded per viewing session so it varies
 *    across visits without flickering mid-session).
 * 3. Built-in static `defaultSrc` fallback only when the group has no eligible visual items.
 */
export function resolveCoverImage(options: {
  scope: CoverScope;
  coverPosters: MediaItem[];
  fallbackGroupItems: MediaItem[];
  defaultSrc: string;
  defaultAlt: string;
  sessionSeed?: number;
  /**
   * When true (initial Firestore snapshot still connecting), returns an empty `loading` stage
   * if no explicit/cached poster exists yet — preventing a random-image-to-poster flicker.
   */
  deferFallback?: boolean;
}): ResolvedCover {
  const {
    scope,
    coverPosters,
    fallbackGroupItems,
    defaultSrc,
    defaultAlt,
    sessionSeed = 1,
    deferFallback = false,
  } = options;

  // 1. Collect matching cover posters for this exact IA scope separated by media role:
  //    image posters (visual frame), video posters (short swimlane preview), audio posters (sound preview).
  const imagePosters: Array<{ item: MediaItem; src: string; priority: CoverPriority; rank: number }> =
    [];
  const videoPosters: Array<{ item: MediaItem; src: string | null; priority: CoverPriority; rank: number }> =
    [];
  const audioPosters: Array<{ item: MediaItem; priority: CoverPriority; rank: number }> = [];

  for (const poster of coverPosters) {
    const meta = getCoverPosterMeta(poster);
    if (meta.scope !== scope) continue;
    const priorityRank = meta.priority === 'poster' ? 20 : 10;

    if (poster.mediaType === 'video') {
      const fmtScore = VIDEO_COVER_FORMAT_PRIORITY[meta.format] ?? 0;
      videoPosters.push({
        item: poster,
        src: getVisualCoverUrl(poster),
        priority: meta.priority,
        rank: priorityRank + fmtScore,
      });
    } else if (poster.mediaType === 'audio') {
      const fmtScore = AUDIO_COVER_FORMAT_PRIORITY[meta.format] ?? 0;
      audioPosters.push({
        item: poster,
        priority: meta.priority,
        rank: priorityRank + fmtScore,
      });
    } else {
      const src = getVisualCoverUrl(poster);
      if (!src) continue;
      imagePosters.push({
        item: poster,
        src,
        priority: meta.priority,
        rank: priorityRank,
      });
    }
  }

  videoPosters.sort((a, b) => b.rank - a.rank);
  audioPosters.sort((a, b) => b.rank - a.rank);
  imagePosters.sort((a, b) => b.rank - a.rank);

  const videoCover = videoPosters[0]?.item;
  const audioCover = audioPosters[0]?.item;

  // Prefer crisp image poster for visual `src`, then video poster's thumbnail if no separate image poster exists
  if (imagePosters.length > 0) {
    const chosen = imagePosters[0];
    return {
      src: chosen.src,
      alt: chosen.item.altText || defaultAlt,
      source: chosen.priority,
      item: chosen.item,
      videoCover,
      audioCover,
    };
  }

  const primaryVideoPoster = videoPosters[0];
  if (primaryVideoPoster && primaryVideoPoster.src) {
    return {
      src: primaryVideoPoster.src,
      alt: primaryVideoPoster.item.altText || defaultAlt,
      source: primaryVideoPoster.priority,
      item: primaryVideoPoster.item,
      videoCover,
      audioCover,
    };
  }

  // While Firestore's initial snapshot is still in flight on a cold browser, hold a clean
  // stage canvas rather than flashing a random fallback that will swap moments later.
  if (deferFallback) {
    return {
      src: '',
      alt: defaultAlt,
      source: 'loading',
      videoCover,
      audioCover,
    };
  }

  // 2. Random fallback from the respective content group (strictly excluding cover-poster items)
  const visualGroupCandidates: Array<{ item: MediaItem; src: string }> = [];
  for (const item of fallbackGroupItems) {
    if (isCoverPosterItem(item)) continue;
    const src = getVisualCoverUrl(item);
    if (src) {
      visualGroupCandidates.push({ item, src });
    }
  }

  if (visualGroupCandidates.length > 0) {
    const idx = hashString(`${sessionSeed}::${scope}`) % visualGroupCandidates.length;
    const picked = visualGroupCandidates[idx];
    return {
      src: picked.src,
      alt: picked.item.altText || defaultAlt,
      source: 'random-group',
      item: picked.item,
      videoCover,
      audioCover,
    };
  }

  // 3. Static default cover fallback when the group is empty
  return {
    src: defaultSrc,
    alt: defaultAlt,
    source: 'default',
    videoCover,
    audioCover,
  };
}
