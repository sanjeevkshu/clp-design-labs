import { describe, expect, it } from 'vitest';
import {
  buildDriveMediaUrls,
  extractDriveFileId,
  extractDriveFolderId,
  normalizeDriveMediaUrl,
  parseClpMarkdownSidecar,
} from '../lib/drive';
import { getAdvisedCategories, isExternalArtistItem } from '../data/journeyCatalog';
import { STARTER_COLLECTIONS, STARTER_MEDIA_ITEMS } from '../data/curatedShowcase';
import { extractEmbedUrl, inferEmbedProvider, type MediaItem } from '../types/media';

describe('Integration — Google Drive Sync & Sidecar Markdown Pipeline', () => {
  it('extracts Google Drive folder IDs from all common share URL formats and raw IDs', () => {
    expect(
      extractDriveFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWx?usp=sharing')
    ).toBe('1AbCdEfGhIjKlMnOpQrStUvWx');
    expect(
      extractDriveFolderId('https://drive.google.com/drive/u/0/folders/1XyZ9876543210AbCdEf')
    ).toBe('1XyZ9876543210AbCdEf');
    expect(
      extractDriveFolderId('https://drive.google.com/open?id=1OpenFolderId12345678')
    ).toBe('1OpenFolderId12345678');
    expect(extractDriveFolderId('1RawFolderIdExample987654')).toBe('1RawFolderIdExample987654');
    expect(extractDriveFolderId('https://example.com/not-a-drive-folder')).toBeNull();
  });

  it('normalizes pasted Google Drive file links into durable renderable endpoints', () => {
    const shareLink = 'https://drive.google.com/file/d/1MonsoonArtworkId999/view?usp=sharing';
    expect(extractDriveFileId(shareLink)).toBe('1MonsoonArtworkId999');
    expect(normalizeDriveMediaUrl(shareLink, 'image')).toBe(
      'https://drive.google.com/thumbnail?id=1MonsoonArtworkId999&sz=w1600'
    );
    expect(normalizeDriveMediaUrl(shareLink, 'video')).toBe(
      'https://drive.google.com/file/d/1MonsoonArtworkId999/preview'
    );
  });

  it('produces durable thumbnail URLs for Drive image imports', () => {
    const urls = buildDriveMediaUrls({
      id: 'drive_img_42',
      name: 'monsoon-courtyard.webp',
      mimeType: 'image/webp',
      thumbnailLink: 'https://lh3.googleusercontent.com/ephemeral=s220',
    });
    expect(urls.mediaUrl).toBe('https://drive.google.com/thumbnail?id=drive_img_42&sz=w1600');
    expect(urls.thumbnailUrl).toBe('https://drive.google.com/thumbnail?id=drive_img_42&sz=w1600');
    expect(urls.previewUrl).toBe('https://lh3.googleusercontent.com/ephemeral=s600');
  });

  it('parses YAML frontmatter, artist attribution, tags, origin routing, and Markdown poem bodies', () => {
    const sampleMd = `---
title: Monsoon Courtyard in Indigo
artist: Meera Kapoor
altText: Watercolour study of a stone courtyard in indigo rain.
origin: external-artist
medium: Watercolour & Indian Ink
year: 2026
dimensions: 2400 × 3000 px
tags: [monsoon, indigo, watercolour]
rights: © 2026 CLP Design Labs. All rights reserved.
watermark: false
artistNotes: Painted during the first June downpour.
---

# After the First Rain

The red stone remembers every footstep
before the sky opens its slate drawer.`;

    const parsed = parseClpMarkdownSidecar(sampleMd);
    expect(parsed.title).toBe('Monsoon Courtyard in Indigo');
    expect(parsed.authorName).toBe('Meera Kapoor');
    expect(parsed.poemTitle).toBe('After the First Rain');
    expect(parsed.poemBody).toContain('The red stone remembers every footstep');
    expect(parsed.origin).toBe('external-artist');
    expect(parsed.mediumLabel).toBe('Watercolour & Indian Ink');
    expect(parsed.yearCreated).toBe('2026');
    expect(parsed.dimensionsOrDuration).toBe('2400 × 3000 px');
    expect(parsed.tags).toEqual(['monsoon', 'indigo', 'watercolour']);
    expect(parsed.watermarkEnabled).toBe(false);
    expect(parsed.artistNotes).toBe('Painted during the first June downpour.');

    expect(parseClpMarkdownSidecar('---\nowner: Sanjeev Kumar\n---').authorName).toBe(
      'Sanjeev Kumar'
    );
    expect(parseClpMarkdownSidecar('---\nby: Studio Guest\n---').authorName).toBe('Studio Guest');
  });
});

describe('Integration — Advised Categories & Privacy-Enhanced Embeds', () => {
  it('routes external-artist and poetic items into the right Advised Categories', () => {
    const guestItem: MediaItem = {
      ...STARTER_MEDIA_ITEMS[0],
      id: 'guest-test-1',
      title: 'Visiting Ink Study',
      mediaType: 'image',
      tags: ['external-artist', 'ink'],
      poemBody: 'Rain over quiet roofs.',
    };

    expect(isExternalArtistItem(guestItem)).toBe(true);

    const categories = getAdvisedCategories(
      'imagery',
      [...STARTER_MEDIA_ITEMS, guestItem],
      STARTER_COLLECTIONS
    );
    const guestCat = categories.find((c) => c.id === 'external-artists');
    const poeticCat = categories.find((c) => c.id === 'poetic-editions');
    expect(guestCat?.items.some((i) => i.id === 'guest-test-1')).toBe(true);
    expect(poeticCat?.items.some((i) => i.id === 'guest-test-1')).toBe(true);
  });

  it('converts YouTube and Vimeo links into privacy-enhanced embeds', () => {
    const ytUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    expect(inferEmbedProvider(ytUrl)).toBe('youtube');
    expect(extractEmbedUrl(ytUrl, 'youtube')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1'
    );

    const vimeoUrl = 'https://vimeo.com/123456789';
    expect(inferEmbedProvider(vimeoUrl)).toBe('vimeo');
    expect(extractEmbedUrl(vimeoUrl, 'vimeo')).toBe(
      'https://player.vimeo.com/video/123456789?dnt=1'
    );
  });
});
