import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Feather,
  Info,
  Maximize2,
  Minimize2,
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
import { normalizeDisplayAuthorName } from '../lib/driveSyncCore';
import { useTheme } from '../context/ThemeContext';
import { useAudioPlayer } from '../context/AudioContext';

export type InfoOverlayCategory = 'poetry' | 'process' | 'accession' | 'rights' | null;

/** Auto-close duration (ms) after pointer leaves hover trigger / slide-out overlay on desktop */
export const OVERLAY_AUTO_CLOSE_MS = 3500;
/** Idle auto-close duration (ms) if hovered on trigger without moving into panel */
export const OVERLAY_IDLE_CLOSE_MS = 7500;

const SYSTEM_INTERNAL_TAGS = new Set([
  'google-drive',
  'cover-poster',
  'image',
  'video',
  'audio',
  'storybook',
  'livestream',
  'external-artist',
  'original',
]);

const LEGACY_BOILERPLATE_NOTES = new Set([
  'synced via google drive archive.',
  'platform cover poster synced from google drive.',
]);

/**
 * Strips internal system/sync routing tags so only meaningful curatorial keywords are displayed.
 */
export function getDisplayTags(tags?: string[]): string[] {
  if (!tags || tags.length === 0) return [];
  return tags
    .map((t) => t.trim())
    .filter((t) => {
      if (!t) return false;
      const lower = t.toLowerCase();
      if (SYSTEM_INTERNAL_TAGS.has(lower)) return false;
      if (lower.startsWith('cover-scope:') || lower.startsWith('cover-priority:')) return false;
      return true;
    });
}

export interface ArtefactInfoAvailability {
  availableIds: Exclude<InfoOverlayCategory, null>[];
  hasPoetry: boolean;
  hasProcess: boolean;
  hasAccession: boolean;
  hasRights: boolean;
  cleanNotes: string;
  displayTags: string[];
  accessionRows: Array<{ label: string; value: string; mono?: boolean }>;
}

/**
 * Computes which detail-view information overlays and accession rows have real data for an artefact,
 * enabling adaptive UI controls that appear only when backing information is available.
 */
export function getAvailableInfoOverlays(
  item: MediaItem,
  collections: MediaCollection[]
): ArtefactInfoAvailability {
  const hasPoetry = Boolean(item.poemBody?.trim() || item.poemTitle?.trim());

  const rawNotes = (item.artistNotes || '').trim();
  const cleanNotes = LEGACY_BOILERPLATE_NOTES.has(rawNotes.toLowerCase()) ? '' : rawNotes;
  const hasProcess = Boolean(cleanNotes);

  const displayTags = getDisplayTags(item.tags);
  const matchedCollectionTitle = item.collectionId
    ? collections.find((c) => c.id === item.collectionId)?.title?.trim() || ''
    : '';
  const isExternal = isExternalArtistItem(item);

  const accessionRows: Array<{ label: string; value: string; mono?: boolean }> = [];
  const displayAuthor = normalizeDisplayAuthorName(item.authorName);
  if (displayAuthor) {
    accessionRows.push({ label: 'Artist', value: displayAuthor });
  }
  accessionRows.push({
    label: 'Provenance',
    value: isExternal ? 'Guest Artist' : 'Original',
  });
  if (matchedCollectionTitle) {
    accessionRows.push({ label: 'Collection', value: matchedCollectionTitle });
  }
  const mediumValue = (item.mediumLabel || '').trim() || MEDIA_TYPE_LABELS[item.mediaType];
  if (mediumValue) {
    accessionRows.push({ label: 'Medium', value: mediumValue });
  }
  const dimValue = (item.dimensionsOrDuration || '').trim();
  if (dimValue && dimValue.toLowerCase() !== 'synced from drive') {
    accessionRows.push({ label: 'Scale / Duration', value: dimValue, mono: true });
  }
  if (item.yearCreated?.trim()) {
    accessionRows.push({ label: 'Year', value: item.yearCreated.trim(), mono: true });
  }
  if (displayTags.length > 0) {
    accessionRows.push({ label: 'Keywords', value: displayTags.join(' · '), mono: true });
  }

  const hasAccession = accessionRows.length > 0;
  const hasRights = Boolean(item.rightsNotice?.trim());

  const availableIds: Exclude<InfoOverlayCategory, null>[] = [];
  if (hasPoetry) availableIds.push('poetry');
  if (hasProcess) availableIds.push('process');
  if (hasAccession) availableIds.push('accession');
  if (hasRights) availableIds.push('rights');

  return {
    availableIds,
    hasPoetry,
    hasProcess,
    hasAccession,
    hasRights,
    cleanNotes,
    displayTags,
    accessionRows,
  };
}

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

function detectFineHoverPointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  const hasHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const isLargeViewport = window.matchMedia('(min-width: 1024px)').matches;
  return hasHover && isLargeViewport;
}

/**
 * Level 3 Deepest Leaf: Full-Viewport Creative Artefact Experience
 * - Full-viewport edge-to-edge artefact canvas (100dvh minus header)
 * - Floating translucent overlay Prev/Next navigation icons
 * - Desktop (hover-capable): Poetic Verse, Process & Notes, Accession, Digital Rights
 *   appear as slide-out overlays on mouse over and auto-close after timeout unless closed
 *   explicitly (pausing cleanly while the pointer is reading inside the overlay)
 * - Tablet & Mobile: Responsive slide-up frosted glass sheet with grab handle, swipe-down
 *   dismissal, inline category tabs, and tap-outside backdrop scrim.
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

  // Start unobstructed so the full-viewport artefact commands 100% presence on entry
  const [activeInfoBox, setActiveInfoBox] = useState<InfoOverlayCategory>(null);
  const [isAutoClosing, setIsAutoClosing] = useState(false);
  const [isHoverCapable, setIsHoverCapable] = useState<boolean>(() => detectFineHoverPointer());
  const [pageIndex, setPageIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');

  const touchStartX = useRef<number | null>(null);
  const sheetTouchStartY = useRef<number | null>(null);
  const autoCloseTimerRef = useRef<number | null>(null);
  const pointerInPanelRef = useRef(false);
  const pointerInDockRef = useRef(false);

  const domainCfg = getDomainConfig(domain);

  const activeIdx = Math.max(
    0,
    siblingItems.findIndex((i) => i.id === item.id)
  );
  const pages = item.storybookPages && item.storybookPages.length > 0 ? item.storybookPages : null;
  const currentPage = pages ? pages[Math.min(pageIndex, pages.length - 1)] : null;

  const clearAutoCloseTimer = useCallback(() => {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
    setIsAutoClosing(false);
  }, []);

  const scheduleAutoClose = useCallback(
    (delayMs: number) => {
      clearAutoCloseTimer();
      setIsAutoClosing(true);
      autoCloseTimerRef.current = window.setTimeout(() => {
        autoCloseTimerRef.current = null;
        setIsAutoClosing(false);
        setActiveInfoBox(null);
      }, delayMs);
    },
    [clearAutoCloseTimer]
  );

  const closeOverlayExplicit = useCallback(() => {
    clearAutoCloseTimer();
    pointerInPanelRef.current = false;
    setActiveInfoBox(null);
  }, [clearAutoCloseTimer]);

  // Listen for viewport / pointer capability changes (desktop vs tablet/mobile)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const hoverMq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const widthMq = window.matchMedia('(min-width: 1024px)');
    const syncPointerMode = () => setIsHoverCapable(hoverMq.matches && widthMq.matches);
    syncPointerMode();
    hoverMq.addEventListener?.('change', syncPointerMode);
    widthMq.addEventListener?.('change', syncPointerMode);
    return () => {
      hoverMq.removeEventListener?.('change', syncPointerMode);
      widthMq.removeEventListener?.('change', syncPointerMode);
    };
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (autoCloseTimerRef.current !== null) {
        window.clearTimeout(autoCloseTimerRef.current);
      }
    };
  }, []);

  // Reset stage state cleanly when switching artefacts
  useEffect(() => {
    setPageIndex(0);
    setIsZoomed(false);
    setFitMode('cover');
    clearAutoCloseTimer();
    setActiveInfoBox(null);
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [item.id, reducedMotion, clearAutoCloseTimer]);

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

  const infoAvailability = getAvailableInfoOverlays(item, collections);

  useEffect(() => {
    if (activeInfoBox && !infoAvailability.availableIds.includes(activeInfoBox)) {
      closeOverlayExplicit();
    }
  }, [activeInfoBox, closeOverlayExplicit, infoAvailability.availableIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeInfoBox) {
          closeOverlayExplicit();
        } else {
          onBackToCategory();
        }
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key.toLowerCase() === 'p' && infoAvailability.hasPoetry) {
        clearAutoCloseTimer();
        setActiveInfoBox((prev) => (prev === 'poetry' ? null : 'poetry'));
      } else if (e.key.toLowerCase() === 'z' && item.mediaType === 'image') {
        setIsZoomed((z) => !z);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeInfoBox,
    clearAutoCloseTimer,
    closeOverlayExplicit,
    handleNext,
    handlePrev,
    infoAvailability.hasPoetry,
    item.mediaType,
    onBackToCategory,
  ]);

  const embedUrl =
    item.mediaType === 'video' || item.mediaType === 'livestream'
      ? extractEmbedUrl(item.mediaUrl, item.embedProvider)
      : null;
  const isCurrentAudioActive = audio.activeTrack?.id === item.id;

  // Desktop hover handlers (mouse over opens slide-out + idle auto-close; leaving starts short auto-close)
  const handleTabMouseEnter = (cat: Exclude<InfoOverlayCategory, null>) => {
    if (!isHoverCapable) return;
    pointerInDockRef.current = true;
    setActiveInfoBox(cat);
    scheduleAutoClose(OVERLAY_IDLE_CLOSE_MS);
  };

  const handleDockMouseLeave = () => {
    if (!isHoverCapable) return;
    pointerInDockRef.current = false;
    if (!pointerInPanelRef.current && activeInfoBox) {
      scheduleAutoClose(OVERLAY_AUTO_CLOSE_MS);
    }
  };

  const handlePanelMouseEnter = () => {
    if (!isHoverCapable) return;
    pointerInDockRef.current = false;
    pointerInPanelRef.current = true;
    clearAutoCloseTimer();
  };

  const handlePanelMouseLeave = () => {
    if (!isHoverCapable) return;
    pointerInPanelRef.current = false;
    if (!pointerInDockRef.current) {
      scheduleAutoClose(OVERLAY_AUTO_CLOSE_MS);
    }
  };

  // Click / Tap toggles explicitly (on touch devices, stays open until explicitly closed or swiped down)
  const handleTabClick = (cat: Exclude<InfoOverlayCategory, null>) => {
    if (activeInfoBox === cat) {
      closeOverlayExplicit();
      return;
    }
    setActiveInfoBox(cat);
    if (isHoverCapable) {
      scheduleAutoClose(OVERLAY_IDLE_CLOSE_MS);
    } else {
      clearAutoCloseTimer();
    }
  };

  const handleCopyCitation = async () => {
    const displayAuthor = normalizeDisplayAuthorName(item.authorName);
    const citation =
      displayAuthor === 'Unknown'
        ? `"${item.title}" (${item.yearCreated || '2026'}). ${item.rightsNotice}`
        : `${displayAuthor}, "${item.title}" (${item.yearCreated || '2026'}). ${item.rightsNotice}`;
    try {
      await navigator.clipboard.writeText(citation);
      onNotify('Attribution citation copied to clipboard.');
    } catch {
      onNotify(citation);
    }
  };

  // Horizontal swipe on stage for Prev / Next artefact
  const handleStageTouchStart = (e: React.TouchEvent) => {
    if (activeInfoBox) return;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleStageTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 55) return;
    if (delta < 0) handleNext();
    else handlePrev();
  };

  // Vertical swipe-down on mobile/tablet bottom sheet to dismiss explicitly
  const handleSheetTouchStart = (e: React.TouchEvent) => {
    sheetTouchStartY.current = e.touches[0].clientY;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent) => {
    if (sheetTouchStartY.current === null) return;
    const deltaY = e.changedTouches[0].clientY - sheetTouchStartY.current;
    sheetTouchStartY.current = null;
    if (deltaY > 55) {
      closeOverlayExplicit();
    }
  };

  const allInfoTabs: { id: Exclude<InfoOverlayCategory, null>; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { id: 'poetry', label: 'Poetic Verse', shortLabel: 'Verse', icon: <Feather className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'process', label: 'Process & Notes', shortLabel: 'Notes', icon: <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'accession', label: 'Accession', shortLabel: 'Details', icon: <Info className="w-3.5 h-3.5" aria-hidden="true" /> },
    { id: 'rights', label: 'Digital Rights', shortLabel: 'Rights', icon: <Shield className="w-3.5 h-3.5" aria-hidden="true" /> },
  ];
  const infoTabs = allInfoTabs.filter((tab) => infoAvailability.availableIds.includes(tab.id));

  const displayBackdrop = currentPage?.imageUrl || item.thumbnailUrl || item.mediaUrl;
  const hasPrevNext = siblingItems.length > 1 || Boolean(pages && pages.length > 1);

  return (
    <section
      aria-label={`Artefact detail view: ${item.title}`}
      data-testid="artefact-detail-viewport"
      className="relative w-full h-[calc(100dvh-58px)] sm:h-[calc(100dvh-64px)] text-white overflow-hidden"
      style={{ backgroundColor: 'var(--stage-bg)' }}
      onTouchStart={handleStageTouchStart}
      onTouchEnd={handleStageTouchEnd}
    >
      {/* 1. FULL-VIEWPORT ARTEFACT CANVAS (Edge-to-Edge) */}
      {item.mediaType === 'image' && (
        <div
          data-testid="artefact-image-stage"
          className={`absolute inset-0 flex items-center justify-center transition-transform duration-500 ${
            isZoomed ? 'scale-125 sm:scale-150 cursor-zoom-out' : 'cursor-zoom-in'
          }`}
          onClick={() => {
            if (activeInfoBox) {
              closeOverlayExplicit();
            } else {
              setIsZoomed((z) => !z);
            }
          }}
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
            imgClassName={fitMode === 'cover' ? '!object-cover' : '!object-contain'}
          />
        </div>
      )}

      {item.mediaType !== 'image' && (
        <>
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="w-full h-full opacity-35 blur-2xl scale-110">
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
            <div className="absolute inset-0 opacity-60" style={{ backgroundColor: 'var(--stage-bg)' }} />
          </div>

          <div className="absolute inset-0 z-10 flex items-center justify-center px-14 sm:px-20 pt-16 pb-28 sm:pb-24">
            {/* Storybook Multi-Plate Full-Viewport Stage */}
            {item.mediaType === 'storybook' && (
              <div className="w-full max-w-5xl h-full flex flex-col items-center justify-center gap-3">
                <div
                  className="w-full flex-1 min-h-0 max-h-[62dvh] overflow-hidden shadow-2xl border"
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
                    className="max-w-2xl w-full px-4 py-3 backdrop-blur-xl shadow-lg border text-center space-y-1 shrink-0"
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
                          largePoetryText ? '!text-lg' : '!text-sm sm:!text-base'
                        }`}
                        style={{ color: 'var(--clp-ink)' }}
                      >
                        {currentPage.stanza}
                      </p>
                    )}
                  </div>
                )}
                {pages && pages.length > 1 && (
                  <div className="flex items-center gap-1.5 shrink-0" role="tablist" aria-label="Storybook plates">
                    {pages.map((p, idx) => (
                      <button
                        key={p.pageNumber}
                        type="button"
                        role="tab"
                        aria-selected={idx === pageIndex}
                        onClick={() => setPageIndex(idx)}
                        className={`min-w-[36px] min-h-[36px] px-2 clp-mono !text-xs font-medium cursor-pointer transition-colors ${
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

            {/* Video & Live Stream Full-Viewport Stage */}
            {(item.mediaType === 'video' || item.mediaType === 'livestream') && (
              <div className="w-full max-w-5xl">
                <div
                  className="w-full aspect-video max-h-[68dvh] overflow-hidden border shadow-2xl"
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

            {/* Audio Listening Full-Viewport Stage */}
            {item.mediaType === 'audio' && (
              <div className="w-full max-w-xl flex flex-col items-center gap-5">
                <div
                  className="w-52 h-52 sm:w-72 sm:h-72 overflow-hidden border shadow-2xl"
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
          </div>
        </>
      )}

      {/* 2. TOP FLOATING TRANSPARENT CONTEXT BAR (Overlay) */}
      <div className="absolute top-0 inset-x-0 z-20 px-4 sm:px-6 lg:px-8 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
        <div className="flex items-center gap-2 min-w-0 pointer-events-auto">
          <button
            type="button"
            onClick={onBackToCategory}
            className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 text-xs font-medium theme-section-overlay cursor-pointer shrink-0"
            style={{ borderRadius: 'var(--radius-control)' }}
          >
            <ArrowLeft className="w-4 h-4" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />
            <span>Back</span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="hidden md:flex items-center gap-1.5 text-xs px-3.5 py-2 theme-section-overlay truncate"
            style={{ borderRadius: 'var(--radius-control)' }}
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

        <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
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
            <>
              <button
                type="button"
                onClick={() => {
                  setIsZoomed(false);
                  setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'));
                }}
                aria-label={fitMode === 'cover' ? 'Fit entire artwork inside frame' : 'Fill full viewport'}
                className="min-h-[42px] min-w-[42px] px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium theme-section-overlay cursor-pointer"
                style={{
                  borderRadius: 'var(--radius-control)',
                  color: 'var(--overlay-text)',
                }}
              >
                {fitMode === 'cover' ? (
                  <Minimize2 className="w-4 h-4" style={{ color: 'var(--overlay-icon-color)' }} />
                ) : (
                  <Maximize2 className="w-4 h-4" style={{ color: 'var(--overlay-icon-color)' }} />
                )}
                <span className="hidden sm:inline">{fitMode === 'cover' ? 'Fit' : 'Fill'}</span>
              </button>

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
                <span className="hidden sm:inline">{isZoomed ? 'Reset' : 'Zoom'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3. FLOATING OVERLAY PREV / NEXT NAVIGATION CONTROL ICONS */}
      {hasPrevNext && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label={pages && pageIndex > 0 ? 'Previous plate' : 'Previous artefact'}
            data-testid="detail-prev-overlay"
            className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-30 min-w-[48px] min-h-[48px] theme-section-overlay flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 shadow-md"
            style={{
              borderRadius: 'var(--radius-icon)',
              color: 'var(--overlay-icon-color)',
            }}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label={pages && pageIndex < pages.length - 1 ? 'Next plate' : 'Next artefact'}
            data-testid="detail-next-overlay"
            className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-30 min-w-[48px] min-h-[48px] theme-section-overlay flex items-center justify-center cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 shadow-md"
            style={{
              borderRadius: 'var(--radius-icon)',
              color: 'var(--overlay-icon-color)',
            }}
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </>
      )}

      {/* 4. MOBILE / TABLET DISMISS BACKDROP SCRIM (When slide-up overlay is open on <lg viewports) */}
      <AnimatePresence>
        {activeInfoBox && (
          <motion.div
            key="overlay-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
            aria-hidden="true"
            onClick={closeOverlayExplicit}
            className="lg:hidden fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* 5. SLIDE-OUT TRANSPARENT INFO OVERLAY (Hover + Auto-Close on Desktop; Slide-Up Sheet on Tablet/Mobile) */}
      <AnimatePresence mode="wait">
        {activeInfoBox && (
          <motion.aside
            key={activeInfoBox}
            data-testid="detail-info-slideout"
            data-category={activeInfoBox}
            data-auto-closing={isAutoClosing ? 'true' : 'false'}
            aria-label={`Artefact information: ${activeInfoBox}`}
            onMouseEnter={handlePanelMouseEnter}
            onMouseLeave={handlePanelMouseLeave}
            onTouchStart={handleSheetTouchStart}
            onTouchEnd={handleSheetTouchEnd}
            initial={
              reducedMotion
                ? { opacity: 1 }
                : isHoverCapable
                  ? { opacity: 0, x: 40 }
                  : { opacity: 0, y: 36 }
            }
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : isHoverCapable
                  ? { opacity: 0, x: 40 }
                  : { opacity: 0, y: 36 }
            }
            transition={{ duration: reducedMotion ? 0.01 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed lg:absolute left-3 right-3 bottom-[134px] sm:bottom-[92px] lg:left-auto lg:right-6 lg:bottom-[92px] lg:w-[420px] max-h-[54dvh] lg:max-h-[62dvh] z-40 flex flex-col backdrop-blur-xl shadow-2xl border overflow-hidden"
            style={{
              backgroundColor: 'var(--detail-drawer-bg)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            {/* Mobile / Tablet Grab Handle */}
            <div className="lg:hidden pt-2.5 pb-1 flex justify-center shrink-0" aria-hidden="true">
              <div className="w-10 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
            </div>

            {/* Subtle Auto-Close Countdown Hairline (Desktop Hover Mode) */}
            {isHoverCapable && isAutoClosing && !reducedMotion && (
              <motion.div
                key={`timer-${activeInfoBox}-${isAutoClosing}`}
                aria-hidden="true"
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{
                  duration:
                    (pointerInDockRef.current ? OVERLAY_IDLE_CLOSE_MS : OVERLAY_AUTO_CLOSE_MS) / 1000,
                  ease: 'linear',
                }}
                className="h-[2px] w-full origin-left shrink-0"
                style={{ backgroundColor: 'var(--clp-text-accent)' }}
              />
            )}

            <div
              className="px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="clp-eyebrow truncate">
                  {activeInfoBox === 'poetry' && 'Poetic Writeup'}
                  {activeInfoBox === 'process' && 'Process & Notes'}
                  {activeInfoBox === 'accession' && 'Accession'}
                  {activeInfoBox === 'rights' && 'Digital Rights'}
                </span>
              </div>
              <button
                type="button"
                onClick={closeOverlayExplicit}
                aria-label="Close info panel"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer transition-opacity hover:opacity-75"
                style={{
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mobile & Tablet Inline Quick-Switch Tabs inside Sheet (only when multiple panels exist) */}
            {infoTabs.length > 1 && (
              <div
                className="lg:hidden px-3 py-2 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
                style={{ borderColor: 'var(--border-hairline)' }}
                role="tablist"
                aria-label="Switch artefact information panel"
              >
                {infoTabs.map((tab) => {
                  const selected = activeInfoBox === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveInfoBox(tab.id)}
                      className="min-h-[36px] px-3 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--accent)' : 'var(--bg-surface)',
                        color: selected ? 'var(--accent-contrast)' : 'var(--text-primary)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      <span style={{ color: selected ? 'var(--accent-contrast)' : 'var(--clp-text-accent)' }}>
                        {tab.icon}
                      </span>
                      <span>{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {activeInfoBox === 'poetry' && infoAvailability.hasPoetry && (
                <>
                  <h3 className="clp-display !text-2xl" style={{ color: 'var(--clp-ink)' }}>
                    {item.poemTitle?.trim() || item.title}
                  </h3>
                  {item.poemBody?.trim() && (
                    <blockquote
                      className={`clp-quote whitespace-pre-line ${
                        largePoetryText ? '!text-xl !leading-loose' : '!text-base !leading-[1.8]'
                      }`}
                      style={{ color: 'var(--clp-ink)' }}
                    >
                      {item.poemBody}
                    </blockquote>
                  )}
                </>
              )}

              {activeInfoBox === 'process' && infoAvailability.hasProcess && (
                <>
                  <h3 className="clp-h3" style={{ color: 'var(--clp-ink)' }}>
                    Craft, Materials &amp; Story
                  </h3>
                  <p className="clp-body whitespace-pre-line" style={{ color: 'var(--clp-ink)' }}>
                    {infoAvailability.cleanNotes}
                  </p>
                  {infoAvailability.displayTags.length > 0 && (
                    <div
                      className="pt-2 border-t clp-mono !text-xs"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--clp-muted)' }}
                    >
                      Keywords: {infoAvailability.displayTags.join(' · ')}
                    </div>
                  )}
                </>
              )}

              {activeInfoBox === 'accession' && infoAvailability.hasAccession && (
                <dl className="divide-y text-sm" style={{ borderColor: 'var(--border-hairline)' }}>
                  {infoAvailability.accessionRows.map((row) => (
                    <div
                      key={row.label}
                      className="py-2 flex justify-between gap-4"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <dt className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {row.label}
                      </dt>
                      <dd
                        className={`text-right ${row.mono ? 'font-mono-tabular' : 'font-medium'}`}
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {activeInfoBox === 'rights' && infoAvailability.hasRights && (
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

      {/* 6. FULL-WIDTH FLUSH-BOTTOM HORIZONTAL OVERLAY BAR (Hover-Trigger on Desktop, Tap-Trigger on Tablet/Mobile) */}
      <div className="absolute bottom-0 inset-x-0 z-20 w-full theme-section-overlay pb-14 sm:pb-0">
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="max-w-xl min-w-0 space-y-0.5">
            <h1
              className="clp-display truncate"
              style={{
                fontSize: 'clamp(1.5rem, 2.8vw, 2.35rem)',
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
              {[normalizeDisplayAuthorName(item.authorName), categoryTitle, item.yearCreated]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          {infoTabs.length > 0 && (
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
              role="toolbar"
              aria-label="Artefact information overlays"
              onMouseLeave={handleDockMouseLeave}
            >
              {infoTabs.map((tab) => {
                const active = activeInfoBox === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onMouseEnter={() => handleTabMouseEnter(tab.id)}
                    onFocus={() => {
                      if (isHoverCapable) {
                        setActiveInfoBox(tab.id);
                        scheduleAutoClose(OVERLAY_IDLE_CLOSE_MS);
                      }
                    }}
                    onClick={() => handleTabClick(tab.id)}
                    aria-expanded={active}
                    aria-pressed={active}
                    className="min-h-[42px] px-3.5 text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--overlay-icon-bg)',
                      color: active ? 'var(--accent-contrast)' : 'var(--overlay-text)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    <span style={{ color: active ? 'var(--accent-contrast)' : 'var(--overlay-icon-color)' }}>
                      {tab.icon}
                    </span>
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
