export type ThemeId =
  | 'ocean'
  | 'forest'
  | 'terracotta'
  | 'dusk'
  | 'mono'
  | 'modern-gallery'
  | 'ember-hearth';

export type MediaType = 'image' | 'video' | 'storybook' | 'audio' | 'livestream';

export type EmbedProvider = 'direct' | 'youtube' | 'vimeo' | 'hls' | 'google_drive';

export type ModerationStatus =
  | 'pending'
  | 'approved'
  | 'revision_requested'
  | 'archived';

export type UserRole = 'curator' | 'collaborator';

export type ShellSection = 'gallery' | 'storybooks' | 'audio_live' | 'studio';

export interface StorybookPage {
  pageNumber: number;
  imageUrl: string;
  caption: string;
  stanza: string;
}

export interface MediaItem {
  id: string;
  title: string;
  mediaType: MediaType;
  mediaUrl: string;
  thumbnailUrl?: string;
  embedProvider: EmbedProvider;
  externalId?: string;
  altText: string;
  collectionId?: string;
  poemTitle?: string;
  poemBody?: string;
  artistNotes?: string;
  storybookPages?: StorybookPage[];
  mediumLabel?: string;
  dimensionsOrDuration?: string;
  yearCreated?: string;
  tags?: string[];
  rightsNotice: string;
  watermarkEnabled: boolean;
  isLiveNow: boolean;
  status: ModerationStatus;
  authorId: string;
  authorName: string;
  moderationNote?: string;
  moderatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSeedPreview?: boolean;
}

export interface MediaCollection {
  id: string;
  title: string;
  description?: string;
  coverUrl?: string;
  sourceType: 'manual' | 'google_drive';
  driveFolderId?: string;
  visibility: 'public';
  authorId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  bio?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudioSettings {
  studioName: string;
  artistName: string;
  artistTagline?: string;
  watermarkLabel: string;
  defaultThemeId: ThemeId;
  updatedBy: string;
  updatedAt?: unknown;
}

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json
 * and firestore.rules so outgoing payloads are guaranteed compliant.
 */
export const FIELD_LIMITS = {
  titleMax: 140,
  mediaUrlMax: 2000,
  thumbnailUrlMax: 2000,
  externalIdMax: 256,
  altTextMin: 3,
  altTextMax: 400,
  collectionIdMax: 128,
  poemTitleMax: 160,
  poemBodyMax: 6000,
  artistNotesMax: 2000,
  storybookPagesMax: 24,
  mediumLabelMax: 120,
  dimensionsMax: 80,
  yearCreatedMax: 16,
  tagsMax: 10,
  rightsNoticeMax: 200,
  authorNameMax: 120,
  moderationNoteMax: 800,
  studioNameMax: 80,
  artistNameMax: 100,
  artistTaglineMax: 280,
  watermarkLabelMax: 100,
} as const;

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  image: 'Visual Art',
  video: 'Video',
  storybook: 'Story Book',
  audio: 'Audio Clip',
  livestream: 'Live Stream',
};

export const STATUS_LABELS: Record<ModerationStatus, string> = {
  pending: 'Awaiting Review',
  approved: 'Published',
  revision_requested: 'Revision Requested',
  archived: 'Archived',
};

export const RIGHTS_PRESETS = [
  '© Artist · All Rights Reserved',
  '© Artist · Attribution-NonCommercial-NoDerivatives (CC BY-NC-ND 4.0)',
  '© Artist · Protected Digital Exhibition Print',
  '© Collaborative Work · Licensed for Exhibition Only',
] as const;

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function inferEmbedProvider(url: string): EmbedProvider {
  const lower = url.toLowerCase();
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'youtube';
  if (lower.includes('vimeo.com')) return 'vimeo';
  if (lower.includes('.m3u8')) return 'hls';
  if (lower.includes('drive.google.com')) return 'google_drive';
  return 'direct';
}

export function extractEmbedUrl(url: string, provider: EmbedProvider): string | null {
  if (provider === 'youtube') {
    const match =
      url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/) ||
      null;
    if (match?.[1]) {
      return `https://www.youtube-nocookie.com/embed/${match[1]}?rel=0&modestbranding=1`;
    }
  }
  if (provider === 'vimeo') {
    const match = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (match?.[1]) {
      return `https://player.vimeo.com/video/${match[1]}?dnt=1`;
    }
  }
  if (provider === 'google_drive') {
    const match = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match?.[1]) {
      return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
  }
  return null;
}
