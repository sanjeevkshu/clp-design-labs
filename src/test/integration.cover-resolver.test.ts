import { describe, expect, it } from 'vitest';
import {
  buildCoverPosterTags,
  detectDriveCoverPoster,
  isCoverPosterItem,
  parseCoverPosterFilename,
  partitionCoverPosters,
  resolveCoverImage,
} from '../lib/coverResolver';
import { parseClpMarkdownSidecar } from '../lib/drive';
import { getAdvisedCategories, getItemsForDomain } from '../data/journeyCatalog';
import type { MediaItem } from '../types/media';

function makeMediaItem(overrides: Partial<MediaItem> & { id: string }): MediaItem {
  return {
    title: overrides.title || `Work ${overrides.id}`,
    mediaType: overrides.mediaType || 'image',
    mediaUrl: overrides.mediaUrl || `https://cdn.example.com/${overrides.id}.webp`,
    thumbnailUrl: overrides.thumbnailUrl ?? `https://cdn.example.com/${overrides.id}-thumb.webp`,
    embedProvider: 'direct',
    altText: overrides.altText || `Alt text for ${overrides.id}`,
    rightsNotice: '© Artist · All Rights Reserved',
    watermarkEnabled: true,
    isLiveNow: false,
    status: 'approved',
    authorId: 'u1',
    authorName: 'CLP Studio',
    tags: overrides.tags || ['original-creation'],
    ...overrides,
  };
}

describe('Cover Poster IA, Content Separation & Random Group Fallback', () => {
  it('recognizes poster (primary) and hero-banner (alias) without false-positiving normal artworks', () => {
    expect(parseCoverPosterFilename('poster.webp')).toEqual({
      isCover: true,
      priority: 'poster',
      explicitScopeHint: null,
    });
    expect(parseCoverPosterFilename('POSTER.JPG')).toEqual({
      isCover: true,
      priority: 'poster',
      explicitScopeHint: null,
    });
    expect(parseCoverPosterFilename('hero-banner.png')).toEqual({
      isCover: true,
      priority: 'hero-banner',
      explicitScopeHint: null,
    });
    expect(parseCoverPosterFilename('hero_banner.avif')).toEqual({
      isCover: true,
      priority: 'hero-banner',
      explicitScopeHint: null,
    });
    expect(parseCoverPosterFilename('poster-imagery.webp')).toEqual({
      isCover: true,
      priority: 'poster',
      explicitScopeHint: 'domain:imagery',
    });

    // Normal artworks containing the word "poster" must NOT be flagged as platform covers
    expect(parseCoverPosterFilename('vintage-poster-study.jpg').isCover).toBe(false);
    expect(parseCoverPosterFilename('01_lanterns_courtyard.webp').isCover).toBe(false);
  });

  it('infers exact IA cover scope from clp-design-lab Google Drive folder hierarchy', () => {
    const home = detectDriveCoverPoster('poster.webp', 'clp-design-lab', 'clp-design-lab');
    expect(home?.scope).toBe('home');
    expect(home?.priority).toBe('poster');

    const imageryDomain = detectDriveCoverPoster('poster.jpg', 'imagery', 'clp-design-lab');
    expect(imageryDomain?.scope).toBe('domain:imagery');

    const originalsCat = detectDriveCoverPoster(
      'hero-banner.png',
      'imagery / original-creations',
      'clp-design-lab'
    );
    expect(originalsCat?.scope).toBe('category:imagery/original-creations');
    expect(originalsCat?.priority).toBe('hero-banner');

    const liveSalonsCat = detectDriveCoverPoster(
      'poster.webp',
      'videos / live-salons',
      'clp-design-lab'
    );
    expect(liveSalonsCat?.scope).toBe('category:videos/live-salons');

    const collaborate = detectDriveCoverPoster(
      'poster.webp',
      'collaborate',
      'clp-design-lab'
    );
    expect(collaborate?.scope).toBe('collaborate');
  });

  it('strictly excludes cover posters from content artefacts, domain lists, and category item counts', () => {
    const homePoster = makeMediaItem({
      id: 'cover-home',
      title: 'Cover Poster — Home',
      tags: buildCoverPosterTags('home', 'poster'),
    });
    const domainPoster = makeMediaItem({
      id: 'cover-imagery',
      title: 'Cover Poster — Imagery',
      tags: buildCoverPosterTags('domain:imagery', 'poster'),
    });
    const catPoster = makeMediaItem({
      id: 'cover-orig',
      title: 'Cover Poster — Originals',
      tags: buildCoverPosterTags('category:imagery/original-creations', 'poster'),
    });
    const art1 = makeMediaItem({ id: 'art-1', title: 'Lantern Courtyard' });
    const art2 = makeMediaItem({
      id: 'art-2',
      title: 'Guest Botanical Study',
      tags: ['external-artist'],
    });

    const mixed = [homePoster, domainPoster, catPoster, art1, art2];
    const { contentItems, coverPosters } = partitionCoverPosters(mixed);

    expect(isCoverPosterItem(homePoster)).toBe(true);
    expect(isCoverPosterItem(art1)).toBe(false);
    expect(contentItems.map((i) => i.id)).toEqual(['art-1', 'art-2']);
    expect(coverPosters.map((i) => i.id)).toEqual([
      'cover-home',
      'cover-imagery',
      'cover-orig',
    ]);

    // Even if mixed items are passed directly into catalog helpers, cover posters never leak in
    const domainItems = getItemsForDomain('imagery', mixed);
    expect(domainItems.map((i) => i.id)).toEqual(['art-1', 'art-2']);

    const cats = getAdvisedCategories('imagery', mixed, []);
    const originalsCat = cats.find((c) => c.id === 'original-creations');
    expect(originalsCat?.items.map((i) => i.id)).toEqual(['art-1']);
    expect(originalsCat?.coverImage).toBe(catPoster.thumbnailUrl);
    expect(originalsCat?.coverSource).toBe('poster');
  });

  it('prioritizes poster over hero-banner for the same IA scope', () => {
    const heroBanner = makeMediaItem({
      id: 'hb-1',
      thumbnailUrl: 'https://cdn.example.com/hero-banner.webp',
      tags: buildCoverPosterTags('domain:imagery', 'hero-banner'),
    });
    const poster = makeMediaItem({
      id: 'p-1',
      thumbnailUrl: 'https://cdn.example.com/poster.webp',
      tags: buildCoverPosterTags('domain:imagery', 'poster'),
    });

    // Even when hero-banner appears earlier in the list, poster takes precedence
    const resolved = resolveCoverImage({
      scope: 'domain:imagery',
      coverPosters: [heroBanner, poster],
      fallbackGroupItems: [makeMediaItem({ id: 'art-1' })],
      defaultSrc: '/default.webp',
      defaultAlt: 'Default',
      sessionSeed: 42,
    });

    expect(resolved.src).toBe('https://cdn.example.com/poster.webp');
    expect(resolved.source).toBe('poster');

    // When only hero-banner exists, hero-banner is selected over random fallback
    const resolvedAlias = resolveCoverImage({
      scope: 'domain:imagery',
      coverPosters: [heroBanner],
      fallbackGroupItems: [makeMediaItem({ id: 'art-1' })],
      defaultSrc: '/default.webp',
      defaultAlt: 'Default',
      sessionSeed: 42,
    });

    expect(resolvedAlias.src).toBe('https://cdn.example.com/hero-banner.webp');
    expect(resolvedAlias.source).toBe('hero-banner');
  });

  it('falls back to a random visual item from the exact target group when no cover poster exists, and varies across session seeds', () => {
    const groupItems = [
      makeMediaItem({ id: 'g1', thumbnailUrl: 'https://cdn.example.com/g1.webp' }),
      makeMediaItem({ id: 'g2', thumbnailUrl: 'https://cdn.example.com/g2.webp' }),
      makeMediaItem({ id: 'g3', thumbnailUrl: 'https://cdn.example.com/g3.webp' }),
      makeMediaItem({ id: 'g4', thumbnailUrl: 'https://cdn.example.com/g4.webp' }),
      makeMediaItem({ id: 'g5', thumbnailUrl: 'https://cdn.example.com/g5.webp' }),
    ];

    const allowedUrls = new Set(groupItems.map((i) => i.thumbnailUrl));
    const observed = new Set<string>();

    for (let seed = 1; seed <= 40; seed++) {
      const picked = resolveCoverImage({
        scope: 'category:imagery/original-creations',
        coverPosters: [],
        fallbackGroupItems: groupItems,
        defaultSrc: '/default.webp',
        defaultAlt: 'Default',
        sessionSeed: seed,
      });
      expect(picked.source).toBe('random-group');
      expect(allowedUrls.has(picked.src)).toBe(true);
      observed.add(picked.src);
    }

    // Must genuinely vary across sessions (not hardcoded to index 0)
    expect(observed.size).toBeGreaterThanOrEqual(3);

    // Same seed must stay stable within a session (no render flicker)
    const first = resolveCoverImage({
      scope: 'home',
      coverPosters: [],
      fallbackGroupItems: groupItems,
      defaultSrc: '/default.webp',
      defaultAlt: 'Default',
      sessionSeed: 99,
    });
    const second = resolveCoverImage({
      scope: 'home',
      coverPosters: [],
      fallbackGroupItems: groupItems,
      defaultSrc: '/default.webp',
      defaultAlt: 'Default',
      sessionSeed: 99,
    });
    expect(first.src).toBe(second.src);

    // Empty group falls back cleanly to static default
    const emptyFallback = resolveCoverImage({
      scope: 'domain:audios',
      coverPosters: [],
      fallbackGroupItems: [],
      defaultSrc: '/static-audio-cover.webp',
      defaultAlt: 'Static audio cover',
      sessionSeed: 99,
    });
    expect(emptyFallback.source).toBe('default');
    expect(emptyFallback.src).toBe('/static-audio-cover.webp');
  });

  it('parses optional cover role and cover_scope from Markdown sidecars', () => {
    const parsed = parseClpMarkdownSidecar(`---
title: Story Books Seasonal Cover
role: cover-poster
cover_scope: domain:storybooks
alt_text: Hand-inked twilight river lantern cover
---
`);
    expect(parsed.role).toBe('cover-poster');
    expect(parsed.coverScope).toBe('domain:storybooks');
    expect(parsed.altText).toBe('Hand-inked twilight river lantern cover');
  });

  it('defers random/default fallback while Firestore is cold-loading to prevent home hero flicker, while painting cached posters immediately', () => {
    const groupItems = [makeMediaItem({ id: 'g1', thumbnailUrl: 'https://cdn.example.com/g1.webp' })];
    const cachedHomePoster = makeMediaItem({
      id: 'cover-home',
      thumbnailUrl: 'https://cdn.example.com/home-poster.webp',
      tags: buildCoverPosterTags('home', 'poster'),
    });

    // Cold load with no cached poster yet → holds calm loading stage (no random fallback flash)
    const coldLoading = resolveCoverImage({
      scope: 'home',
      coverPosters: [],
      fallbackGroupItems: groupItems,
      defaultSrc: '/default-home.webp',
      defaultAlt: 'Default Home',
      sessionSeed: 17,
      deferFallback: true,
    });
    expect(coldLoading.source).toBe('loading');
    expect(coldLoading.src).toBe('');

    // Warm load with cached poster → paints exact poster on Frame 0 even while Firestore syncs
    const warmLoading = resolveCoverImage({
      scope: 'home',
      coverPosters: [cachedHomePoster],
      fallbackGroupItems: groupItems,
      defaultSrc: '/default-home.webp',
      defaultAlt: 'Default Home',
      sessionSeed: 17,
      deferFallback: true,
    });
    expect(warmLoading.source).toBe('poster');
    expect(warmLoading.src).toBe('https://cdn.example.com/home-poster.webp');
  });

  it('coexists image poster with ranked video/audio covers without overriding visual backdrop with audio', () => {
    const videoImagePoster = makeMediaItem({
      id: 'vid-img',
      mediaType: 'image',
      thumbnailUrl: 'https://cdn.example.com/videos-poster.webp',
      tags: [...buildCoverPosterTags('domain:videos', 'poster'), 'cover-format:webp'],
    });
    const videoMp4 = makeMediaItem({
      id: 'vid-mp4',
      mediaType: 'video',
      mediaUrl: 'https://drive.google.com/file/d/mp4id/preview',
      thumbnailUrl: 'https://drive.google.com/thumbnail?id=mp4id&sz=w1600',
      tags: [...buildCoverPosterTags('domain:videos', 'poster'), 'cover-format:mp4'],
    });
    const videoWebm = makeMediaItem({
      id: 'vid-webm',
      mediaType: 'video',
      mediaUrl: 'https://drive.google.com/file/d/webmid/preview',
      thumbnailUrl: 'https://drive.google.com/thumbnail?id=webmid&sz=w1600',
      tags: [...buildCoverPosterTags('domain:videos', 'poster'), 'cover-format:webm'],
    });

    const resolvedVideo = resolveCoverImage({
      scope: 'domain:videos',
      coverPosters: [videoMp4, videoWebm, videoImagePoster],
      fallbackGroupItems: [],
      defaultSrc: '/default-videos.webp',
      defaultAlt: 'Default videos',
      sessionSeed: 7,
    });
    expect(resolvedVideo.src).toBe('https://cdn.example.com/videos-poster.webp');
    expect(resolvedVideo.videoCover?.id).toBe('vid-webm');
    expect(resolvedVideo.audioCover).toBeUndefined();

    const audioImagePoster = makeMediaItem({
      id: 'aud-img',
      mediaType: 'image',
      thumbnailUrl: 'https://cdn.example.com/audios-poster.webp',
      tags: [...buildCoverPosterTags('domain:audios', 'poster'), 'cover-format:webp'],
    });
    const audioMp3 = makeMediaItem({
      id: 'aud-mp3',
      mediaType: 'audio',
      mediaUrl: 'https://drive.google.com/file/d/mp3id/preview',
      thumbnailUrl: '',
      tags: [...buildCoverPosterTags('domain:audios', 'poster'), 'cover-format:mp3'],
    });
    const audioOpus = makeMediaItem({
      id: 'aud-opus',
      mediaType: 'audio',
      mediaUrl: 'https://drive.google.com/file/d/opusid/preview',
      thumbnailUrl: '',
      tags: [...buildCoverPosterTags('domain:audios', 'poster'), 'cover-format:opus'],
    });

    const resolvedAudio = resolveCoverImage({
      scope: 'domain:audios',
      coverPosters: [audioMp3, audioOpus, audioImagePoster],
      fallbackGroupItems: [],
      defaultSrc: '/default-audios.webp',
      defaultAlt: 'Default audios',
      sessionSeed: 7,
    });
    expect(resolvedAudio.src).toBe('https://cdn.example.com/audios-poster.webp');
    expect(resolvedAudio.audioCover?.id).toBe('aud-opus');
    expect(resolvedAudio.videoCover).toBeUndefined();

    // Audio-only cover poster still preserves static visual backdrop fallback for `src`
    const audioOnlyResolved = resolveCoverImage({
      scope: 'domain:audios',
      coverPosters: [audioOpus],
      fallbackGroupItems: [],
      defaultSrc: '/default-audios.webp',
      defaultAlt: 'Default audios',
      sessionSeed: 7,
    });
    expect(audioOnlyResolved.src).toBe('/default-audios.webp');
    expect(audioOnlyResolved.audioCover?.id).toBe('aud-opus');
  });
});
