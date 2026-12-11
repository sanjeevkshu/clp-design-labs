import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  FIELD_LIMITS,
  inferEmbedProvider,
  MEDIA_TYPE_LABELS,
  RIGHTS_PRESETS,
  type MediaCollection,
  type MediaItem,
  type MediaType,
  type StorybookPage,
} from '../types/media';
import { reviseMediaItem, submitMediaItem } from '../lib/mediaService';
import { normalizeDriveMediaUrl } from '../lib/drive';
import {
  buildCoverPosterTags,
  COVER_POSTER_TAG,
  COVER_PRIORITY_TAG_PREFIX,
  COVER_SCOPE_OPTIONS,
  COVER_SCOPE_TAG_PREFIX,
  getCoverPosterMeta,
  isCoverPosterItem,
  type CoverScope,
} from '../lib/coverResolver';

interface UploadComposerModalProps {
  open: boolean;
  user: User;
  isCurator: boolean;
  collections: MediaCollection[];
  editingItem?: MediaItem | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const MEDIA_TYPES: MediaType[] = ['image', 'video', 'storybook', 'audio', 'livestream'];

export function UploadComposerModal({
  open,
  user,
  isCurator,
  collections,
  editingItem,
  onClose,
  onSuccess,
}: UploadComposerModalProps) {
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [mediaUrl, setMediaUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [altText, setAltText] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [mediumLabel, setMediumLabel] = useState('');
  const [dimensionsOrDuration, setDimensionsOrDuration] = useState('');
  const [yearCreated, setYearCreated] = useState(new Date().getFullYear().toString());
  const [tagsText, setTagsText] = useState('');
  const [assetRole, setAssetRole] = useState<'artefact' | 'cover-poster'>('artefact');
  const [coverScope, setCoverScope] = useState<CoverScope>('home');
  const [creatorOrigin, setCreatorOrigin] = useState<'original-creation' | 'external-artist'>(
    'original-creation'
  );
  const [rightsNotice, setRightsNotice] = useState<string>(RIGHTS_PRESETS[0]);
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [isLiveNow, setIsLiveNow] = useState(false);
  const [poemTitle, setPoemTitle] = useState('');
  const [poemBody, setPoemBody] = useState('');
  const [artistNotes, setArtistNotes] = useState('');
  const [storybookPages, setStorybookPages] = useState<StorybookPage[]>([]);
  const [publishImmediately, setPublishImmediately] = useState(isCurator);
  const [showPoemPreview, setShowPoemPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setTitle(editingItem.title);
      setMediaType(editingItem.mediaType);
      setMediaUrl(editingItem.mediaUrl);
      setThumbnailUrl(editingItem.thumbnailUrl || '');
      setAltText(editingItem.altText);
      setCollectionId(editingItem.collectionId || '');
      setMediumLabel(editingItem.mediumLabel || '');
      setDimensionsOrDuration(editingItem.dimensionsOrDuration || '');
      setYearCreated(editingItem.yearCreated || new Date().getFullYear().toString());
      const existingTags = editingItem.tags || [];
      const itemIsCover = isCoverPosterItem(editingItem);
      setAssetRole(itemIsCover ? 'cover-poster' : 'artefact');
      setCoverScope(getCoverPosterMeta(editingItem).scope || 'home');
      setCreatorOrigin(
        existingTags.includes('external-artist') ? 'external-artist' : 'original-creation'
      );
      setTagsText(
        existingTags
          .filter(
            (t) =>
              t !== 'original-creation' &&
              t !== 'external-artist' &&
              t !== COVER_POSTER_TAG &&
              !t.startsWith(COVER_SCOPE_TAG_PREFIX) &&
              !t.startsWith(COVER_PRIORITY_TAG_PREFIX)
          )
          .join(', ')
      );
      setRightsNotice(editingItem.rightsNotice || RIGHTS_PRESETS[0]);
      setWatermarkEnabled(editingItem.watermarkEnabled);
      setIsLiveNow(editingItem.isLiveNow);
      setPoemTitle(editingItem.poemTitle || '');
      setPoemBody(editingItem.poemBody || '');
      setArtistNotes(editingItem.artistNotes || '');
      setStorybookPages(editingItem.storybookPages || []);
      setPublishImmediately(isCurator && editingItem.status === 'approved');
    } else {
      setTitle('');
      setMediaType('image');
      setMediaUrl('');
      setThumbnailUrl('');
      setAltText('');
      setCollectionId(collections[0]?.id || '');
      setMediumLabel('');
      setDimensionsOrDuration('');
      setYearCreated(new Date().getFullYear().toString());
      setAssetRole('artefact');
      setCoverScope('home');
      setCreatorOrigin(isCurator ? 'original-creation' : 'external-artist');
      setTagsText('');
      setRightsNotice(RIGHTS_PRESETS[0]);
      setWatermarkEnabled(true);
      setIsLiveNow(false);
      setPoemTitle('');
      setPoemBody('');
      setArtistNotes('');
      setStorybookPages([]);
      setPublishImmediately(isCurator);
    }
    setErrorMsg('');
    setShowPoemPreview(false);
  }, [open, editingItem, collections, isCurator]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const addStorybookPage = () => {
    if (storybookPages.length >= FIELD_LIMITS.storybookPagesMax) return;
    setStorybookPages((prev) => [
      ...prev,
      {
        pageNumber: prev.length + 1,
        imageUrl: '',
        caption: `Plate ${prev.length + 1}`,
        stanza: '',
      },
    ]);
  };

  const updatePage = (idx: number, field: keyof StorybookPage, value: string) => {
    setStorybookPages((prev) =>
      prev.map((page, i) => (i === idx ? { ...page, [field]: value } : page))
    );
  };

  const removePage = (idx: number) => {
    setStorybookPages((prev) =>
      prev.filter((_, i) => i !== idx).map((p, i) => ({ ...p, pageNumber: i + 1 }))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanTitle = title.trim();
    const cleanUrl = mediaUrl.trim();
    const cleanAlt = altText.trim();

    if (!cleanTitle) {
      setErrorMsg('Please enter a work title.');
      return;
    }
    if (!cleanUrl) {
      setErrorMsg('Please provide an external media URL, embed link, or Drive preview link.');
      return;
    }
    if (cleanAlt.length < FIELD_LIMITS.altTextMin) {
      setErrorMsg('Please add a brief accessibility description (alt text, at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const customTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(
          (t) =>
            t &&
            t !== 'original-creation' &&
            t !== 'external-artist' &&
            t !== COVER_POSTER_TAG &&
            !t.startsWith(COVER_SCOPE_TAG_PREFIX) &&
            !t.startsWith(COVER_PRIORITY_TAG_PREFIX)
        );
      const effectiveMediaType: MediaType = assetRole === 'cover-poster' ? 'image' : mediaType;
      const tags =
        assetRole === 'cover-poster'
          ? buildCoverPosterTags(coverScope, 'poster', customTags).slice(0, FIELD_LIMITS.tagsMax)
          : [creatorOrigin, ...customTags].slice(0, FIELD_LIMITS.tagsMax);

      const resolvedMediaUrl = normalizeDriveMediaUrl(cleanUrl, effectiveMediaType);
      const resolvedThumbnailUrl = thumbnailUrl.trim()
        ? normalizeDriveMediaUrl(thumbnailUrl.trim(), 'image')
        : effectiveMediaType === 'image'
          ? resolvedMediaUrl
          : '';

      const input = {
        title: cleanTitle,
        mediaType: effectiveMediaType,
        mediaUrl: resolvedMediaUrl,
        thumbnailUrl: resolvedThumbnailUrl,
        embedProvider: inferEmbedProvider(cleanUrl),
        altText: cleanAlt,
        collectionId: assetRole === 'cover-poster' ? '' : collectionId,
        poemTitle,
        poemBody,
        artistNotes,
        storybookPages: effectiveMediaType === 'storybook' ? storybookPages : [],
        mediumLabel:
          mediumLabel || (assetRole === 'cover-poster' ? 'Platform Cover Poster' : ''),
        dimensionsOrDuration,
        yearCreated,
        tags,
        rightsNotice,
        watermarkEnabled,
        isLiveNow: effectiveMediaType === 'livestream' ? isLiveNow : false,
        publishImmediately,
      };

      if (editingItem && !editingItem.isSeedPreview) {
        await reviseMediaItem(editingItem.id, input, user, isCurator);
        onSuccess(
          isCurator && publishImmediately
            ? `Updated and published “${cleanTitle}”.`
            : `Submitted revised “${cleanTitle}” for curator moderation.`
        );
      } else {
        await submitMediaItem(input, user, isCurator);
        onSuccess(
          isCurator && publishImmediately
            ? `Published “${cleanTitle}” to the public exhibition.`
            : `Submitted “${cleanTitle}” to the Curator Moderation Queue.`
        );
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to save submission. Verify your network and permissions.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="composer-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[92dvh] flex flex-col border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        {/* Header */}
        <div
          className="px-5 sm:px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2
              id="composer-modal-title"
              className="clp-h2 !text-xl"
              style={{ color: 'var(--clp-ink)' }}
            >
              {editingItem ? 'Revise Work & Metadata' : 'Contribute Work to CLP Design Labs'}
            </h2>
            <p className="clp-muted !text-xs mt-0.5" style={{ color: 'var(--clp-muted)' }}>
              {isCurator
                ? 'Curator privileges active — publish directly or queue for review.'
                : 'Submissions enter the Curator Moderation Queue before appearing publicly.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload composer"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="media-composer-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 text-sm border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--status-danger)',
                color: 'var(--status-danger)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              {errorMsg}
            </div>
          )}

          {/* Asset Role: Content Artefact vs Platform Cover Poster */}
          <div>
            <span className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
              Asset Role
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAssetRole('artefact')}
                aria-pressed={assetRole === 'artefact'}
                className="min-h-[42px] px-3.5 text-xs font-medium border text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    assetRole === 'artefact' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor:
                    assetRole === 'artefact' ? 'var(--accent)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                Exhibition Artefact (Appears in Galleries)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssetRole('cover-poster');
                  setMediaType('image');
                }}
                aria-pressed={assetRole === 'cover-poster'}
                className="min-h-[42px] px-3.5 text-xs font-medium border text-left cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    assetRole === 'cover-poster' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor:
                    assetRole === 'cover-poster' ? 'var(--accent)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                Page Cover Poster (Home / Domain / Category Hero)
              </button>
            </div>
          </div>

          {assetRole === 'cover-poster' ? (
            <div
              className="p-4 border space-y-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <label
                htmlFor="cover-scope-select"
                className="block text-xs font-semibold"
                style={{ color: 'var(--clp-ink)' }}
              >
                Cover Poster Target Scope
              </label>
              <select
                id="cover-scope-select"
                value={coverScope}
                onChange={(e) => setCoverScope(e.target.value as CoverScope)}
                className="w-full min-h-[44px] px-3 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {COVER_SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.scope} value={opt.scope}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--clp-muted)' }}>
                Kept strictly separate from gallery artefacts. Overrides random group fallback for this scope (equivalent to placing{' '}
                <code className="clp-mono !text-[11px]">
                  {COVER_SCOPE_OPTIONS.find((o) => o.scope === coverScope)?.drivePathHint || 'clp-design-lab/poster.webp'}
                </code>{' '}
                in Google Drive).
              </p>
            </div>
          ) : (
            <>
              {/* Medium Selector */}
              <div>
                <span className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                  Medium Format
                </span>
                <div className="flex flex-wrap gap-2">
                  {MEDIA_TYPES.map((type) => {
                    const active = mediaType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setMediaType(type)}
                        aria-pressed={active}
                        className="min-h-[40px] px-3.5 text-xs font-medium border cursor-pointer transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                          color: active ? 'var(--accent-contrast)' : 'var(--text-primary)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                          borderRadius: 'var(--radius-control)',
                        }}
                      >
                        {MEDIA_TYPE_LABELS[type]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Creator Provenance / Advised Category Routing */}
              <div>
                <span className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                  Provenance Category
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatorOrigin('original-creation')}
                    aria-pressed={creatorOrigin === 'original-creation'}
                    className="min-h-[42px] px-3.5 text-xs font-medium border text-left cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        creatorOrigin === 'original-creation' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor:
                        creatorOrigin === 'original-creation' ? 'var(--accent)' : 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    Original Studio Creation
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatorOrigin('external-artist')}
                    aria-pressed={creatorOrigin === 'external-artist'}
                    className="min-h-[42px] px-3.5 text-xs font-medium border text-left cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        creatorOrigin === 'external-artist' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor:
                        creatorOrigin === 'external-artist' ? 'var(--accent)' : 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    External / Guest Artist Collaboration
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Core Identity & External Media URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="work-title" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Title *
              </label>
              <input
                id="work-title"
                type="text"
                required
                maxLength={FIELD_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Lanterns of the Salt Courtyard"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="work-url" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                External Media / Stream / CDN URL *
              </label>
              <input
                id="work-url"
                type="url"
                required
                maxLength={FIELD_LIMITS.mediaUrlMax}
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://... (Image CDN, YouTube, Vimeo, MP4, MP3, HLS .m3u8, or Google Drive)"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
              <p className="clp-muted !text-[11px] mt-1" style={{ color: 'var(--clp-muted)' }}>
                Detected renderer: <code className="clp-mono !text-[11px] font-medium">{inferEmbedProvider(mediaUrl || 'direct')}</code>
              </p>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="work-thumb" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Cover / Poster Image URL (Optional — recommended for Video, Audio & Live Streams)
              </label>
              <input
                id="work-thumb"
                type="url"
                maxLength={FIELD_LIMITS.thumbnailUrlMax}
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="https://... poster image URL"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="work-alt" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Accessibility Description (Alt Text — Required for WCAG AA) *
              </label>
              <input
                id="work-alt"
                type="text"
                required
                minLength={FIELD_LIMITS.altTextMin}
                maxLength={FIELD_LIMITS.altTextMax}
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe the artwork, composition, lighting, or scene for screen readers"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            <div>
              <label htmlFor="work-collection" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Album / Collection
              </label>
              <select
                id="work-collection"
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <option value="">General Exhibition</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="work-year" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Year Created
              </label>
              <input
                id="work-year"
                type="text"
                maxLength={FIELD_LIMITS.yearCreatedMax}
                value={yearCreated}
                onChange={(e) => setYearCreated(e.target.value)}
                className="w-full min-h-[44px] px-3.5 text-sm border clp-mono"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            <div>
              <label htmlFor="work-medium" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Medium & Technique
              </label>
              <input
                id="work-medium"
                type="text"
                maxLength={FIELD_LIMITS.mediumLabelMax}
                value={mediumLabel}
                onChange={(e) => setMediumLabel(e.target.value)}
                placeholder="e.g., Gouache & Dip Pen on 300gsm Rag"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            <div>
              <label htmlFor="work-dims" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Dimensions or Duration
              </label>
              <input
                id="work-dims"
                type="text"
                maxLength={FIELD_LIMITS.dimensionsMax}
                value={dimensionsOrDuration}
                onChange={(e) => setDimensionsOrDuration(e.target.value)}
                placeholder="e.g., 42 × 59 cm or 03:45"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="work-tags" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Keywords / Tags (comma-separated, up to 10)
              </label>
              <input
                id="work-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="illustration, watercolor, nocturnal, poetry"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>
          </div>

          {/* Storybook Multi-Page Builder */}
          {mediaType === 'storybook' && (
            <div
              className="p-4 border space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Illustrated Story Book Plates</h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Add illustrated spreads with synchronized poetic stanzas (up to 24 plates)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addStorybookPage}
                  className="min-h-[40px] px-3 text-xs font-medium border flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Plate
                </button>
              </div>

              {storybookPages.map((page, idx) => (
                <div
                  key={idx}
                  className="p-3.5 border space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="clp-mono !text-xs font-medium">Plate {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removePage(idx)}
                      aria-label={`Remove plate ${idx + 1}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer hover:opacity-75"
                      style={{ color: 'var(--status-danger)', borderRadius: 'var(--radius-control)' }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="url"
                    value={page.imageUrl}
                    onChange={(e) => updatePage(idx, 'imageUrl', e.target.value)}
                    placeholder="Plate image URL"
                    className="w-full min-h-[40px] px-3 text-xs border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  />
                  <input
                    type="text"
                    value={page.caption}
                    onChange={(e) => updatePage(idx, 'caption', e.target.value)}
                    placeholder="Plate title or caption"
                    className="w-full min-h-[40px] px-3 text-xs border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  />
                  <textarea
                    rows={3}
                    value={page.stanza}
                    onChange={(e) => updatePage(idx, 'stanza', e.target.value)}
                    placeholder="Stanza or narrative verse for this plate..."
                    className="w-full p-3 text-xs border resize-y"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Optional Poetic Writeup & Artist Notes */}
          <div
            className="pt-5 border-t space-y-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="clp-h3 !text-base">Poetic Writeup &amp; Liner Notes</h3>
                <p className="clp-muted !text-xs" style={{ color: 'var(--clp-muted)' }}>
                  Optional accompaniment displayed inside the expandable Poetry Drawer
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPoemPreview((p) => !p)}
                className="min-h-[40px] px-3 text-xs font-medium border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {showPoemPreview ? 'Edit Verse' : 'Preview Typography'}
              </button>
            </div>

            <div>
              <label htmlFor="poem-title" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Poem or Essay Title
              </label>
              <input
                id="poem-title"
                type="text"
                maxLength={FIELD_LIMITS.poemTitleMax}
                value={poemTitle}
                onChange={(e) => setPoemTitle(e.target.value)}
                placeholder="Optional poetic title"
                className="w-full min-h-[44px] px-3.5 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>

            {showPoemPreview ? (
              <div
                className="p-5 border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-card)',
                }}
              >
                <div className="clp-display !text-lg mb-3" style={{ color: 'var(--clp-ink)' }}>
                  {poemTitle || title || 'Untitled Verse'}
                </div>
                <div className="clp-quote whitespace-pre-line !text-base !leading-loose" style={{ color: 'var(--clp-ink)' }}>
                  {poemBody || 'Write your stanzas in Edit Verse mode to preview typographic cadence.'}
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="poem-body" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                  Poetic Writeup (Line breaks and stanzas preserved)
                </label>
                <textarea
                  id="poem-body"
                  rows={5}
                  maxLength={FIELD_LIMITS.poemBodyMax}
                  value={poemBody}
                  onChange={(e) => setPoemBody(e.target.value)}
                  placeholder="Write an accompanying poem, reflection, or literary fragment..."
                  className="w-full p-3.5 text-sm border leading-relaxed resize-y"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-control)',
                  }}
                />
              </div>
            )}

            <div>
              <label htmlFor="artist-notes" className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Process & Material Notes
              </label>
              <textarea
                id="artist-notes"
                rows={2}
                maxLength={FIELD_LIMITS.artistNotesMax}
                value={artistNotes}
                onChange={(e) => setArtistNotes(e.target.value)}
                placeholder="Paper stock, pigments, recording gear, or story inspiration..."
                className="w-full p-3.5 text-sm border resize-y"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              />
            </div>
          </div>

          {/* Digital Rights & Publishing Options */}
          <div
            className="pt-5 border-t space-y-3"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <h3 className="clp-eyebrow">
              Digital Rights Protection &amp; Publication
            </h3>

            <div>
              <label htmlFor="rights-notice" className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Copyright & License Ledger
              </label>
              <select
                id="rights-notice"
                value={rightsNotice}
                onChange={(e) => setRightsNotice(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                {RIGHTS_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={watermarkEnabled}
                onChange={(e) => setWatermarkEnabled(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span>Enable public watermark overlay & download deterrence</span>
            </label>

            {mediaType === 'livestream' && (
              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={isLiveNow}
                  onChange={(e) => setIsLiveNow(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>Mark stream as currently broadcasting live</span>
              </label>
            )}

            {isCurator && (
              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={publishImmediately}
                  onChange={(e) => setPublishImmediately(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                <span>Publish immediately to public exhibition (uncheck to place in Moderation Queue)</span>
              </label>
            )}
          </div>
        </form>

        {/* Pinned Bottom Action Bar (Thumb-Zone Ergonomics) */}
        <div
          className="px-5 sm:px-6 py-4 border-t pb-safe flex items-center justify-end gap-3 shrink-0"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 text-sm font-medium border cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="media-composer-form"
            disabled={submitting}
            className="min-h-[46px] px-6 text-sm font-medium cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            {submitting
              ? 'Saving…'
              : editingItem
                ? 'Save Revision'
                : isCurator && publishImmediately
                  ? 'Publish Work'
                  : 'Submit for Review'}
          </button>
        </div>
      </div>
    </div>
  );
}
