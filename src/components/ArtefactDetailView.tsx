import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Feather,
  Info,
  Pause,
  Play,
  Shield,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  extractEmbedUrl,
  MEDIA_TYPE_LABELS,
  type MediaCollection,
  type MediaItem,
} from '../types/media';
import {
  getDomainConfig,
  isExternalArtistItem,
  type MediaDomain,
} from '../data/journeyCatalog';
import { ProtectedMediaFrame } from './ProtectedMediaFrame';
import { ClpMotionImage } from './ClpMotionImage';
import { useTheme } from '../context/ThemeContext';
import { useAudioPlayer } from '../context/AudioContext';

type InfoOverlayCategory = 'poetry' | 'process' | 'accession' | 'rights' | null;

interface ArtefactDetailViewProps {
  item: MediaItem;
  siblingItems: MediaItem[];
  domain: MediaDomain;
  categoryTitle: string;
  collections: MediaCollection[];
  watermarkLabel: string;
  onGoHome: () => void;
  onGoDomain: (domain: MediaDomain) => void;
  onBackToCategory: () => void;
  onSelectSibling: (itemId: string) => void;
  onNotify: (message: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Level 3 Deepest Leaf: Full-Viewport Creative Artefact Experience
 * Opens immediately with a 100dvh canvas of the artefact and offers
 * categorical transparent frosted roll-in info boxes (Poetry, Process,
 * Accession, Digital Rights) that glide cleanly over the artwork.
 */
export function ArtefactDetailView({
  item,
  siblingItems,
  domain,
  categoryTitle,
  collections,
  watermarkLabel,
  onGoHome,
  onGoDomain,
  onBackToCategory,
  onSelectSibling,
  onNotify,
}: ArtefactDetailViewProps) {
  const { largePoetryText, reducedMotion } = useTheme();
  const audio = useAudioPlayer();

  const [activeInfoBox, setActiveInfoBox] = useState<InfoOverlayCategory>(
    item.poemBody ? 'poetry' : 'accession'
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const domainCfg = getDomainConfig(domain);

  const activeIdx = Math.max(
    0,
    siblingItems.findIndex((i) => i.id === item.id)
  );
  const pages = item.storybookPages && item.storybookPages.length > 0 ? item.storybookPages : null;
  const currentPage = pages ? pages[Math.min(pageIndex, pages.length - 1)] : null;

  useEffect(() => {
    setPageIndex(0);
    setIsZoomed(false);
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [item.id, reducedMotion]);

  const handleNext = useCallback(() => {
    if (pages && pageIndex < pages.length - 1) {
      setPageIndex((p) => p + 1);
      return;
    }
    if (siblingItems.length > 1) {
      const next = siblingItems[(activeIdx + 1) % siblingItems.length];
      if (next) onSelectSibling(next.id);
    }
  }, [activeIdx, onSelectSibling, pageIndex, pages, siblingItems]);

  const handlePrev = useCallback(() => {
    if (pages && pageIndex > 0) {
      setPageIndex((p) => p - 1);
      return;
    }
    if (siblingItems.length > 1) {
      const prev = siblingItems[(activeIdx - 1 + siblingItems.length) % siblingItems.length];
      if (prev) onSelectSibling(prev.id);
    }
  }, [activeIdx, onSelectSibling, pageIndex, pages, siblingItems]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeInfoBox) {
          setActiveInfoBox(null);
        } else {
          onBackToCategory();
        }
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key.toLowerCase() === 'p') {
        setActiveInfoBox((prev) => (prev === 'poetry' ? null : 'poetry'));
      } else if (e.key.toLowerCase() === 'z' && item.mediaType === 'image') {
        setIsZoomed((z) => !z);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeInfoBox, handleNext, handlePrev, item.mediaType, onBackToCategory]);

  const collectionTitle =
    collections.find((c) => c.id === item.collectionId)?.title || 'Selected Archive';
  const isExternal = isExternalArtistItem(item);
  const embedUrl =
    item.mediaType === 'video' || item.mediaType === 'livestream'
      ? extractEmbedUrl(item.mediaUrl, item.embedProvider)
      : null;
  const isCurrentAudioActive = audio.activeTrack?.id === item.id;

  const toggleCategoryBox = (cat: Exclude<InfoOverlayCategory, null>) => {
    setActiveInfoBox((prev) => (prev === cat ? null : cat));
  };

  const handleCopyCitation = async () => {
    const citation = `${item.authorName}, "${item.title}" (${item.yearCreated || '2026'}). ${item.rightsNotice}`;
    try {
      await navigator.clipboard.writeText(citation);
      onNotify('Attribution citation copied to clipboard.');
    } catch {
      onNotify(citation);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 55) return;
    if (delta < 0) handleNext();
    else handlePrev();
  };

  const infoTabs: { id: Exclude<InfoOverlayCategory, null>; label: string; icon: React.ReactNode }[] = [
    { id: 'poetry', label: 'Poetic Verse', icon: <Feather className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'process', label: 'Process & Notes', icon: <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'accession', label: 'Accession', icon: <Info className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'rights', label: 'Digital Rights', icon: <Shield className="w-3.5 h-3.5" aria-hidden="true" /> },
  ];

  const displayBackdrop = currentPage?.imageUrl || item.thumbnailUrl || item.mediaUrl;

  return (
    <section
      aria-label={`Artefact detail view: ${item.title}`}
      className="relative w-full min-h-[calc(100dvh-52px)] sm:min-h-[calc(100dvh-64px)] text-white flex flex-col justify-between overflow-hidden"
      style={{ backgroundColor: 'var(--stage-bg)' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Full-Viewport Ambient Cover Canvas */}
      {item.mediaType === 'image' && (
        <div
          className={`absolute inset-0 flex items-center justify-center transition-transform duration-500 ${
            isZoomed ? 'scale-125 sm:scale-150 cursor-zoom-out' : 'cursor-zoom-in'
          }`}
          onClick={() => setIsZoomed((z) => !z)}
        >
          <ProtectedMediaFrame
            key={item.id}
            src={item.mediaUrl}
            alt={item.altText}
            title={item.title}
            watermarkLabel={watermarkLabel}
            watermarkEnabled={item.watermarkEnabled}
            motion="reveal"
            priority={true}
            onProtectionNotice={onNotify}
            showCornerMark={false}
            className="w-full h-full"
            imgClassName="!object-cover sm:!object-contain"
          />
        </div>
      )}

      {item.mediaType !== 'image' && (
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="w-full h-full opacity-30 blur-2xl scale-110">
            <ClpMotionImage
              src={displayBackdrop}
              alt=""
              motion="ambient"
              priority={true}
              aspectRatio=""
              roundedClassName="rounded-none"
              referrerPolicy="no-referrer"
              className="w-full h-full"
            />
          </div>
          <div className="absolute inset-0 opacity-65" style={{ backgroundColor: 'var(--stage-bg)' }} />
        </div>
      )}

      {/* TOP TRANSPARENT CONTEXT BAR (Theme-Adaptive) */}
      <div className="relative z-20 px-4 sm:px-6 lg:px-8 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToCategory}
            className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 text-xs font-medium theme-section-overlay cursor-pointer shrink-0"
            style={{
              borderRadius: 'var(--radius-control)',
            }}
          >
            <ArrowLeft className="w-4 h-4" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />
            <span>Back</span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="hidden md:flex items-center gap-1.5 text-xs px-3.5 py-2 theme-section-overlay truncate"
            style={{
              borderRadius: 'var(--radius-control)',
            }}
          >
            <button type="button" onClick={onGoHome} className="hover:underline cursor-pointer">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => onGoDomain(domain)}
              className="hover:underline cursor-pointer"
            >
              {domainCfg.label}
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" onClick={onBackToCategory} className="hover:underline cursor-pointer">
              {categoryTitle}
            </button>
            <span aria-hidden="true">/</span>
            <span
              className="font-medium truncate max-w-[200px]"
              style={{ color: 'var(--overlay-text)' }}
            >
              {item.title}
            </span>
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="clp-mono !text-xs px-3 py-2 theme-section-overlay"
            style={{
              borderRadius: 'var(--radius-control)',
              color: 'var(--overlay-text)',
            }}
          >
            {String(activeIdx + 1).padStart(2, '0')} / {String(Math.max(1, siblingItems.length)).padStart(2, '0')}
          </span>

          {item.mediaType === 'image' && (
            <button
              type="button"
              onClick={() => setIsZoomed((z) => !z)}
              aria-label={isZoomed ? 'Reset zoom' : 'Zoom artwork'}
              className="min-h-[42px] min-w-[42px] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium theme-section-overlay cursor-pointer"
              style={{
                borderRadius: 'var(--radius-control)',
                color: 'var(--overlay-text)',
              }}
            >
              {isZoomed ? (
                <ZoomOut className="w-4 h-4" style={{ color: 'var(--overlay-icon-color)' }} />
              ) : (
                <ZoomIn className="w-4 h-4" style={{ color: 'var(--overlay-icon-color)' }} />
              )}
              <span className="hidden sm:inline">{isZoomed ? 'Fit' : 'Zoom'}</span>
            </button>
          )}
        </div>
      </div>

      {/* CENTER INTERACTIVE STAGE (For Storybook, Video/Live, Audio) */}
      <div className="relative z-20 flex-1 flex items-center justify-center px-4 sm:px-14 py-4">
        {/* Prev / Next Navigation Controls */}
        {(siblingItems.length > 1 || (pages && pages.length > 1)) && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label={pages && pageIndex > 0 ? 'Previous plate' : 'Previous artefact'}
              className="absolute left-2.5 sm:left-5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] theme-section-overlay flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
              style={{
                borderRadius: 'var(--radius-icon)',
                color: 'var(--overlay-icon-color)',
              }}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label={pages && pageIndex < pages.length - 1 ? 'Next plate' : 'Next artefact'}
              className="absolute right-2.5 sm:right-5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] theme-section-overlay flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
              style={{
                borderRadius: 'var(--radius-icon)',
                color: 'var(--overlay-icon-color)',
              }}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Storybook Multi-Plate Spread */}
        {item.mediaType === 'storybook' && (
          <div className="w-full max-w-4xl flex flex-col items-center gap-4">
            <div
              className="w-full max-h-[54dvh] aspect-[4/3] overflow-hidden shadow-2xl border"
              style={{
                borderRadius: 'var(--radius-card)',
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--stage-bg)',
              }}
            >
              <ProtectedMediaFrame
                key={`${item.id}-${pageIndex}`}
                src={currentPage?.imageUrl || item.mediaUrl}
                alt={currentPage?.caption || item.altText}
                title={item.title}
                watermarkLabel={watermarkLabel}
                watermarkEnabled={item.watermarkEnabled}
                motion="reveal"
                priority={true}
                onProtectionNotice={onNotify}
                className="w-full h-full"
                imgClassName="!object-contain"
              />
            </div>
            {currentPage && (
              <div
                className="max-w-2xl w-full p-4 backdrop-blur-xl shadow-lg border text-center space-y-1.5"
                style={{
                  backgroundColor: 'var(--detail-drawer-bg)',
                  borderColor: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-card)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="clp-mono !text-xs" style={{ color: 'var(--clp-muted)' }}>
                  Page {currentPage.pageNumber} of {pages?.length} · {currentPage.caption}
                </div>
                {currentPage.stanza && (
                  <p
                    className={`clp-quote mx-auto whitespace-pre-line ${
                      largePoetryText ? '!text-xl' : '!text-base'
                    }`}
                    style={{ color: 'var(--clp-ink)' }}
                  >
                    {currentPage.stanza}
                  </p>
                )}
              </div>
            )}
            {pages && pages.length > 1 && (
              <div className="flex items-center gap-2" role="tablist" aria-label="Storybook plates">
                {pages.map((p, idx) => (
                  <button
                    key={p.pageNumber}
                    type="button"
                    role="tab"
                    aria-selected={idx === pageIndex}
                    onClick={() => setPageIndex(idx)}
                    className={`min-w-[40px] min-h-[40px] px-2.5 clp-mono !text-xs font-medium cursor-pointer transition-colors ${
                      idx === pageIndex ? '' : 'theme-section-overlay'
                    }`}
                    style={{
                      backgroundColor: idx === pageIndex ? 'var(--accent)' : undefined,
                      color: idx === pageIndex ? 'var(--accent-contrast)' : undefined,
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Video & Live Stream Player */}
        {(item.mediaType === 'video' || item.mediaType === 'livestream') && (
          <div className="w-full max-w-4xl space-y-3">
            <div
              className="w-full aspect-video overflow-hidden border shadow-2xl"
              style={{
                backgroundColor: 'var(--stage-bg)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              {embedUrl ? (
                <iframe
                  src={embedUrl}
                  title={item.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={item.mediaUrl}
                  poster={item.thumbnailUrl}
                  controls
                  controlsList="nodownload"
                  playsInline
                  className="w-full h-full object-contain"
                >
                  Your browser does not support video playback.
                </video>
              )}
            </div>
          </div>
        )}

        {/* Audio Listening Canvas */}
        {item.mediaType === 'audio' && (
          <div className="w-full max-w-xl flex flex-col items-center gap-5">
            <div
              className="w-56 h-56 sm:w-72 sm:h-72 overflow-hidden border shadow-2xl"
              style={{
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <ProtectedMediaFrame
                key={item.id}
                src={item.thumbnailUrl || item.mediaUrl}
                alt={item.altText}
                title={item.title}
                watermarkLabel={watermarkLabel}
                watermarkEnabled={item.watermarkEnabled}
                motion="reveal"
                priority={true}
                onProtectionNotice={onNotify}
                className="w-full h-full"
              />
            </div>
            <div
              className="w-full p-4 sm:p-5 backdrop-blur-xl border shadow-xl space-y-3"
              style={{
                backgroundColor: 'var(--detail-drawer-bg)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-card)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div
                    className="clp-h3 !text-lg truncate"
                    style={{ color: 'var(--clp-ink)' }}
                  >
                    {item.title}
                  </div>
                  <div className="clp-muted !text-xs truncate" style={{ color: 'var(--clp-muted)' }}>
                    {item.mediumLabel || 'Spoken Audio'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isCurrentAudioActive) audio.togglePlay();
                    else audio.playTrack(item);
                  }}
                  aria-label={isCurrentAudioActive && audio.isPlaying ? 'Pause audio' : 'Play audio'}
                  className="min-w-[48px] min-h-[48px] flex items-center justify-center cursor-pointer shrink-0 transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    borderRadius: 'var(--radius-icon)',
                  }}
                >
                  {isCurrentAudioActive && audio.isPlaying ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 ml-0.5" />
                  )}
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={isCurrentAudioActive && audio.duration > 0 ? audio.duration : 160}
                value={isCurrentAudioActive ? audio.currentTime : 0}
                onChange={(e) => {
                  if (!isCurrentAudioActive) audio.playTrack(item);
                  audio.seek(Number(e.target.value));
                }}
                aria-label="Audio scrub progress"
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
              <div
                className="flex items-center justify-between text-xs font-mono-tabular"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>{formatTime(isCurrentAudioActive ? audio.currentTime : 0)}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      audio.setRate(audio.playbackRate === 1 ? 1.25 : audio.playbackRate === 1.25 ? 0.75 : 1)
                    }
                    className="min-h-[36px] px-2.5 border cursor-pointer transition-opacity hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    {audio.playbackRate}×
                  </button>
                  <button
                    type="button"
                    onClick={audio.toggleMute}
                    aria-label={audio.isMuted ? 'Unmute audio' : 'Mute audio'}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center border cursor-pointer transition-opacity hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    {audio.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
                <span>
                  {isCurrentAudioActive && audio.duration > 0
                    ? formatTime(audio.duration)
                    : item.dimensionsOrDuration || '2:40'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* CATEGORICAL TRANSPARENT ROLL-IN INFO BOX (Adapts fully to active Theme Pack & Light/Dark mode) */}
        <AnimatePresence mode="wait">
          {activeInfoBox && (
            <motion.aside
              key={activeInfoBox}
              aria-label={`Artefact information: ${activeInfoBox}`}
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 24, y: 10 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 24, y: 10 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="fixed lg:absolute left-3 right-3 bottom-[124px] sm:bottom-[92px] lg:left-auto lg:right-8 lg:bottom-24 lg:w-[410px] max-h-[46dvh] lg:max-h-[58dvh] z-30 flex flex-col backdrop-blur-xl shadow-2xl overflow-hidden"
              style={{
                backgroundColor: 'var(--detail-drawer-bg)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-card)',
              }}
            >
              <div
                className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <span className="clp-eyebrow">
                  {activeInfoBox === 'poetry' && 'Poetic Writeup'}
                  {activeInfoBox === 'process' && 'Process & Notes'}
                  {activeInfoBox === 'accession' && 'Accession'}
                  {activeInfoBox === 'rights' && 'Digital Rights'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveInfoBox(null)}
                  aria-label="Collapse info panel"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer transition-opacity hover:opacity-75"
                  style={{
                    color: 'var(--text-secondary)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {activeInfoBox === 'poetry' && (
                  <>
                    <h3 className="clp-display !text-2xl" style={{ color: 'var(--clp-ink)' }}>
                      {item.poemTitle || item.title}
                    </h3>
                    {item.poemBody ? (
                      <blockquote
                        className={`clp-quote whitespace-pre-line ${
                          largePoetryText ? '!text-xl !leading-loose' : '!text-base !leading-[1.8]'
                        }`}
                        style={{ color: 'var(--clp-ink)' }}
                      >
                        {item.poemBody}
                      </blockquote>
                    ) : (
                      <p className="clp-muted" style={{ color: 'var(--clp-muted)' }}>
                        No poetic writeup attached to this piece yet.
                      </p>
                    )}
                  </>
                )}

                {activeInfoBox === 'process' && (
                  <>
                    <h3 className="clp-h3" style={{ color: 'var(--clp-ink)' }}>
                      Craft, Materials &amp; Story
                    </h3>
                    <p className="clp-body" style={{ color: 'var(--clp-ink)' }}>
                      {item.artistNotes ||
                        'Created inside the studio archive with curated material fidelity.'}
                    </p>
                    {item.tags && item.tags.length > 0 && (
                      <div
                        className="pt-2 border-t clp-mono !text-xs"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--clp-muted)' }}
                      >
                        Keywords: {item.tags.join(' · ')}
                      </div>
                    )}
                  </>
                )}

                {activeInfoBox === 'accession' && (
                  <dl className="divide-y text-sm" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="py-2 flex justify-between gap-4" style={{ borderColor: 'var(--border-hairline)' }}>
                      <dt style={{ color: 'var(--text-muted)' }}>Artist</dt>
                      <dd className="font-medium text-right" style={{ color: 'var(--text-primary)' }}>{item.authorName}</dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4" style={{ borderColor: 'var(--border-hairline)' }}>
                      <dt style={{ color: 'var(--text-muted)' }}>Provenance</dt>
                      <dd className="text-right" style={{ color: 'var(--text-primary)' }}>
                        {isExternal ? 'Guest Artist' : 'Original'}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4" style={{ borderColor: 'var(--border-hairline)' }}>
                      <dt style={{ color: 'var(--text-muted)' }}>Collection</dt>
                      <dd className="text-right" style={{ color: 'var(--text-primary)' }}>{collectionTitle}</dd>
                    </div>
                    <div className="py-2 flex justify-between gap-4" style={{ borderColor: 'var(--border-hairline)' }}>
                      <dt style={{ color: 'var(--text-muted)' }}>Medium</dt>
                      <dd className="text-right" style={{ color: 'var(--text-primary)' }}>
                        {item.mediumLabel || MEDIA_TYPE_LABELS[item.mediaType]}
                      </dd>
                    </div>
                    {item.dimensionsOrDuration && (
                      <div className="py-2 flex justify-between gap-4" style={{ borderColor: 'var(--border-hairline)' }}>
                        <dt style={{ color: 'var(--text-muted)' }}>Scale / Duration</dt>
                        <dd className="font-mono-tabular text-right" style={{ color: 'var(--text-primary)' }}>
                          {item.dimensionsOrDuration}
                        </dd>
                      </div>
                    )}
                    <div className="py-2 flex justify-between gap-4" style={{ borderColor: 'var(--border-hairline)' }}>
                      <dt style={{ color: 'var(--text-muted)' }}>Year</dt>
                      <dd className="font-mono-tabular text-right" style={{ color: 'var(--text-primary)' }}>
                        {item.yearCreated || '2026'}
                      </dd>
                    </div>
                  </dl>
                )}

                {activeInfoBox === 'rights' && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium flex items-center gap-2" style={{ color: 'var(--clp-ink)' }}>
                      <Shield className="w-4 h-4 shrink-0" style={{ color: 'var(--clp-text-accent)' }} />
                      <span>{item.rightsNotice}</span>
                    </p>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Protected public exhibition display. Direct saving and drag extraction are
                      restricted; licensing or press inquiries require attribution.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyCitation()}
                      className="w-full min-h-[42px] px-4 text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Attribution Citation</span>
                    </button>
                  </div>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* FULL-WIDTH FLUSH-BOTTOM 90% TRANSPARENT TITLE & ROLL-IN DOCK (No Outline, Theme-Adaptive) */}
      <div className="relative z-20 w-full theme-section-overlay pb-16 sm:pb-0">
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-xl min-w-0 space-y-0.5">
            <h1
              className="clp-display truncate"
              style={{
                fontSize: 'clamp(1.65rem, 3vw, 2.5rem)',
                color: 'var(--overlay-text)',
              }}
            >
              {item.title}
            </h1>
            <p
              className="clp-mono !text-xs sm:!text-[13px] truncate"
              style={{
                color: 'var(--overlay-description-themed)',
              }}
            >
              {item.authorName} · {categoryTitle} · {item.yearCreated || '2026'}
            </p>
          </div>

          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
            role="toolbar"
            aria-label="Toggle transparent artefact information overlays"
          >
            {infoTabs.map((tab) => {
              const active = activeInfoBox === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => toggleCategoryBox(tab.id)}
                  aria-pressed={active}
                  className="min-h-[40px] px-3.5 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--overlay-icon-bg)',
                    color: active ? 'var(--accent-contrast)' : 'var(--overlay-text)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  <span style={{ color: active ? 'var(--accent-contrast)' : 'var(--overlay-icon-color)' }}>
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
