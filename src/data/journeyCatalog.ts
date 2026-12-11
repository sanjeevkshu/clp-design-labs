import type { MediaCollection, MediaItem } from '../types/media';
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
  return allItems.filter((item) => cfg.mediaTypes.includes(item.mediaType));
}

/**
 * Generates short, intuitive, synced advised categories for a given medium domain.
 */
export function getAdvisedCategories(
  domain: MediaDomain,
  allItems: MediaItem[],
  collections: MediaCollection[]
): AdvisedCategory[] {
  const cfg = getDomainConfig(domain);
  const domainItems = getItemsForDomain(domain, allItems);

  const originals = domainItems.filter((i) => !isExternalArtistItem(i));
  const externals = domainItems.filter((i) => isExternalArtistItem(i));
  const poetic = domainItems.filter((i) => Boolean(i.poemBody && i.poemBody.trim().length > 0));

  const categories: AdvisedCategory[] = [
    {
      id: 'original-creations',
      domain,
      title: 'Originals',
      subtitle: 'Studio Editions',
      curatorialNote: `Signature ${cfg.label.toLowerCase()} authored directly in the studio.`,
      coverImage: originals[0]?.thumbnailUrl || originals[0]?.mediaUrl || cfg.coverImage,
      coverAlt: originals[0]?.altText || cfg.coverAlt,
      items: originals,
    },
    {
      id: 'external-artists',
      domain,
      title: 'Guest Artists',
      subtitle: 'Collaborations',
      curatorialNote:
        'Selected works contributed by visiting illustrators and guest poets.',
      coverImage: externals[0]?.thumbnailUrl || externals[0]?.mediaUrl || cfg.coverImage,
      coverAlt: externals[0]?.altText || cfg.coverAlt,
      items: externals,
    },
  ];

  if (domain === 'videos') {
    const liveItems = domainItems.filter((i) => i.mediaType === 'livestream');
    categories.push({
      id: 'live-salons',
      domain,
      title: 'Live Salons',
      subtitle: 'Live Streams',
      curatorialNote: 'Real-time drawing desks, readings, and studio transmissions.',
      coverImage: liveItems[0]?.thumbnailUrl || cfg.coverImage,
      coverAlt: liveItems[0]?.altText || cfg.coverAlt,
      items: liveItems,
    });
  } else {
    categories.push({
      id: 'poetic-editions',
      domain,
      title: 'Poetic Works',
      subtitle: 'Paired with Verse',
      curatorialNote: 'Pieces paired with original stanzas and margin reflections.',
      coverImage: poetic[0]?.thumbnailUrl || poetic[0]?.mediaUrl || cfg.coverImage,
      coverAlt: poetic[0]?.altText || cfg.coverAlt,
      items: poetic,
    });
  }

  for (const col of collections) {
    const colItems = domainItems.filter((i) => i.collectionId === col.id);
    if (colItems.length > 0) {
      categories.push({
        id: `collection:${col.id}`,
        domain,
        title: col.title,
        subtitle: col.sourceType === 'google_drive' ? 'Drive Album' : 'Series',
        curatorialNote: col.description || 'Curated series within the studio archive.',
        coverImage: col.coverUrl || colItems[0]?.thumbnailUrl || colItems[0]?.mediaUrl || cfg.coverImage,
        coverAlt: colItems[0]?.altText || cfg.coverAlt,
        items: colItems,
      });
    }
  }

  categories.push({
    id: 'all-works',
    domain,
    title: cfg.allLabel,
    subtitle: 'Full Archive',
    curatorialNote: `Every published piece across ${cfg.label.toLowerCase()} in one gallery.`,
    coverImage: domainItems[0]?.thumbnailUrl || domainItems[0]?.mediaUrl || cfg.coverImage,
    coverAlt: domainItems[0]?.altText || cfg.coverAlt,
    items: domainItems,
  });

  return categories;
}
