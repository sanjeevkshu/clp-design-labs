import type { MediaCollection, MediaItem } from '../types/media';
import {
  isCoverPosterItem,
  partitionCoverPosters,
  resolveCoverImage,
  type CoverScope,
} from '../lib/coverResolver';
import { GENERATED_ASSETS } from './curatedShowcase';

export type MediaDomain = 'imagery' | 'storybooks' | 'videos' | 'audios';

export interface DomainConfig {
  id: MediaDomain;
  label: string;
  shortLabel: string;
  allLabel: string;
  kicker: string;
  headline: string;
  description: string;
  coverImage: string;
  coverAlt: string;
  mediaTypes: MediaItem['mediaType'][];
}

export interface AdvisedCategory {
  id: string;
  domain: MediaDomain;
  title: string;
  subtitle: string;
  curatorialNote: string;
  coverImage: string;
  coverAlt: string;
  coverSource?: 'poster' | 'hero-banner' | 'random-group' | 'default' | 'loading';
  videoCover?: MediaItem;
  audioCover?: MediaItem;
  items: MediaItem[];
}

export const DOMAIN_CONFIGS: DomainConfig[] = [
  {
    id: 'imagery',
    label: 'Imagery',
    shortLabel: 'Imagery',
    allLabel: 'All Imagery',
    kicker: '01. Graphics & Ink',
    headline: 'Original gouache, ink studies, and fine-art graphics.',
    description:
      'Original illustrations and invited graphic works preserved with full-bleed framing.',
    coverImage: GENERATED_ASSETS.heroMural,
    coverAlt:
      'Twilight Mediterranean courtyard gouache and ink illustration illuminated by a single warm amber lantern.',
    mediaTypes: ['image'],
  },
  {
    id: 'storybooks',
    label: 'Story Books',
    shortLabel: 'Story Books',
    allLabel: 'All Books',
    kicker: '02. Illustrated Editions',
    headline: 'Sequential plates where hand-drawn art meets verse.',
    description:
      'Multi-plate illustrated story books crafted for unhurried page turns and reading.',
    coverImage: GENERATED_ASSETS.storybookRiver,
    coverAlt:
      'Ink and watercolor storybook plate of a folded ivory paper boat carrying a glowing ember down a moonlit willow river.',
    mediaTypes: ['storybook'],
  },
  {
    id: 'videos',
    label: 'Videos & Live',
    shortLabel: 'Videos & Live',
    allLabel: 'All Videos',
    kicker: '03. Films & Salons',
    headline: 'Studio process reels and intimate live desk broadcasts.',
    description:
      'Watch brushwork unfold across curated reels and live ink-and-verse sessions.',
    coverImage: GENERATED_ASSETS.videoStudio,
    coverAlt:
      'Sunlit illustrator studio desk with brass fountain pens, ceramic pigment bowls, and an open watercolor sketchbook.',
    mediaTypes: ['video', 'livestream'],
  },
  {
    id: 'audios',
    label: 'Audio',
    shortLabel: 'Audio',
    allLabel: 'All Audio',
    kicker: '04. Spoken Poetry',
    headline: 'Voice, rain, and acoustic textures for quiet listening.',
    description:
      'Spoken-word poetry and studio soundscapes paired with floating verse.',
    coverImage: GENERATED_ASSETS.audioRain,
    coverAlt:
      'Charcoal etching and warm bronze wash of rain falling across an arched studio window beside a lit candle and inkwell.',
    mediaTypes: ['audio'],
  },
];

export function getDomainConfig(domain: MediaDomain): DomainConfig {
  return DOMAIN_CONFIGS.find((d) => d.id === domain) || DOMAIN_CONFIGS[0];
}

export function getDomainForMediaType(type: MediaItem['mediaType']): MediaDomain {
  if (type === 'storybook') return 'storybooks';
  if (type === 'video' || type === 'livestream') return 'videos';
  if (type === 'audio') return 'audios';
  return 'imagery';
}

export function isExternalArtistItem(item: MediaItem): boolean {
  const tags = (item.tags || []).map((t) => t.toLowerCase());
  return (
    tags.includes('external-artist') ||
    tags.includes('guest-artist') ||
    tags.includes('collaborator')
  );
}

export function getItemsForDomain(domain: MediaDomain, allItems: MediaItem[]): MediaItem[] {
  const cfg = getDomainConfig(domain);
  return allItems.filter(
    (item) => !isCoverPosterItem(item) && cfg.mediaTypes.includes(item.mediaType)
  );
}

/**
 * Generates short, intuitive, synced advised categories for a given medium domain.
 * Cover images prioritize explicit IA cover posters (`poster` > `hero-banner`),
 * falling back to a per-session random visual item from that category's group.
 */
export function getAdvisedCategories(
  domain: MediaDomain,
  allItems: MediaItem[],
  collections: MediaCollection[],
  options?: {
    coverPosters?: MediaItem[];
    sessionSeed?: number;
    deferFallback?: boolean;
  }
): AdvisedCategory[] {
  const cfg = getDomainConfig(domain);
  const partitioned = partitionCoverPosters(allItems);
  const effectiveCoverPosters =
    options?.coverPosters && options.coverPosters.length > 0
      ? options.coverPosters
      : partitioned.coverPosters;
  const sessionSeed = options?.sessionSeed ?? 1;
  const deferFallback = options?.deferFallback ?? false;

  const domainItems = getItemsForDomain(domain, partitioned.contentItems);

  const originals = domainItems.filter((i) => !isExternalArtistItem(i));
  const externals = domainItems.filter((i) => isExternalArtistItem(i));
  const poetic = domainItems.filter((i) => Boolean(i.poemBody && i.poemBody.trim().length > 0));

  const pickCategoryCover = (categoryId: string, groupItems: MediaItem[], explicitColCover?: string) => {
    const scope: CoverScope = `category:${domain}/${categoryId}`;
    const resolved = resolveCoverImage({
      scope,
      coverPosters: effectiveCoverPosters,
      fallbackGroupItems: groupItems,
      defaultSrc: explicitColCover || cfg.coverImage,
      defaultAlt: cfg.coverAlt,
      sessionSeed,
      deferFallback,
    });
    // If no explicit poster exists and a collection specifies a dedicated coverUrl, honor it when group has no visual items
    if (resolved.source === 'default' && explicitColCover) {
      return {
        src: explicitColCover,
        alt: cfg.coverAlt,
        source: resolved.source,
        videoCover: resolved.videoCover,
        audioCover: resolved.audioCover,
      };
    }
    return resolved;
  };

  const origCover = pickCategoryCover('original-creations', originals);
  const extCover = pickCategoryCover('external-artists', externals);

  const categories: AdvisedCategory[] = [
    {
      id: 'original-creations',
      domain,
      title: 'Originals',
      subtitle: 'Studio Editions',
      curatorialNote: `Signature ${cfg.label.toLowerCase()} authored directly in the studio.`,
      coverImage: origCover.src,
      coverAlt: origCover.alt,
      coverSource: origCover.source,
      videoCover: origCover.videoCover,
      audioCover: origCover.audioCover,
      items: originals,
    },
    {
      id: 'external-artists',
      domain,
      title: 'Guest Artists',
      subtitle: 'Collaborations',
      curatorialNote:
        'Selected works contributed by visiting illustrators and guest poets.',
      coverImage: extCover.src,
      coverAlt: extCover.alt,
      coverSource: extCover.source,
      videoCover: extCover.videoCover,
      audioCover: extCover.audioCover,
      items: externals,
    },
  ];

  if (domain === 'videos') {
    const liveItems = domainItems.filter((i) => i.mediaType === 'livestream');
    const liveCover = pickCategoryCover('live-salons', liveItems);
    categories.push({
      id: 'live-salons',
      domain,
      title: 'Live Salons',
      subtitle: 'Live Streams',
      curatorialNote: 'Real-time drawing desks, readings, and studio transmissions.',
      coverImage: liveCover.src,
      coverAlt: liveCover.alt,
      coverSource: liveCover.source,
      videoCover: liveCover.videoCover,
      audioCover: liveCover.audioCover,
      items: liveItems,
    });
  } else {
    const poeticCover = pickCategoryCover('poetic-editions', poetic);
    categories.push({
      id: 'poetic-editions',
      domain,
      title: 'Poetic Works',
      subtitle: 'Paired with Verse',
      curatorialNote: 'Pieces paired with original stanzas and margin reflections.',
      coverImage: poeticCover.src,
      coverAlt: poeticCover.alt,
      coverSource: poeticCover.source,
      videoCover: poeticCover.videoCover,
      audioCover: poeticCover.audioCover,
      items: poetic,
    });
  }

  for (const col of collections) {
    const colItems = domainItems.filter((i) => i.collectionId === col.id);
    if (colItems.length > 0) {
      const colCatId = `collection:${col.id}`;
      const colCover = pickCategoryCover(colCatId, colItems, col.coverUrl);
      categories.push({
        id: colCatId,
        domain,
        title: col.title,
        subtitle: col.sourceType === 'google_drive' ? 'Drive Album' : 'Series',
        curatorialNote: col.description || 'Curated series within the studio archive.',
        coverImage: colCover.src,
        coverAlt: colCover.alt,
        coverSource: colCover.source,
        videoCover: colCover.videoCover,
        audioCover: colCover.audioCover,
        items: colItems,
      });
    }
  }

  const allCover = pickCategoryCover('all-works', domainItems);
  categories.push({
    id: 'all-works',
    domain,
    title: cfg.allLabel,
    subtitle: 'Full Archive',
    curatorialNote: `Every published piece across ${cfg.label.toLowerCase()} in one gallery.`,
    coverImage: allCover.src,
    coverAlt: allCover.alt,
    coverSource: allCover.source,
    videoCover: allCover.videoCover,
    audioCover: allCover.audioCover,
    items: domainItems,
  });

  return categories;
}
