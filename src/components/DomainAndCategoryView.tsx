import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  BookOpen,
  Feather,
  Film,
  FolderOpen,
  Headphones,
  Image as ImageIcon,
  Layers,
  Radio,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  getAdvisedCategories,
  getDomainConfig,
  getItemsForDomain,
  type AdvisedCategory,
  type MediaDomain,
} from '../data/journeyCatalog';
import { resolveCoverImage } from '../lib/coverResolver';
import type { MediaCollection, MediaItem, StudioSettings } from '../types/media';
import { CoverMediaBackdrop, CoverPlaybackControls } from './CoverMediaStage';
import { TransparentOverlayCard } from './TransparentOverlayCard';
import { useTheme } from '../context/ThemeContext';
import { useAudioPlayer } from '../context/AudioContext';

interface DomainAndCategoryViewProps {
  mode: 'domain' | 'category';
  domain: MediaDomain;
  categoryId?: string;
  allItems: MediaItem[];
  coverPosters?: MediaItem[];
  coverSessionSeed?: number;
  isCatalogLoading?: boolean;
  collections: MediaCollection[];
  studioSettings: StudioSettings;
  footer?: React.ReactNode;
  onGoHome: () => void;
  onSelectDomain: (domain: MediaDomain) => void;
  onSelectCategory: (domain: MediaDomain, categoryId: string) => void;
  onSelectDetail: (domain: MediaDomain, categoryId: string, itemId: string) => void;
  onEnterCollaborate: () => void;
  onProtectionNotice: (message: string) => void;
}

function getDomainIcon(domain: MediaDomain): React.ReactNode {
  switch (domain) {
    case 'imagery':
      return <ImageIcon className="w-5 h-5" aria-hidden="true" />;
    case 'storybooks':
      return <BookOpen className="w-5 h-5" aria-hidden="true" />;
    case 'videos':
      return <Film className="w-5 h-5" aria-hidden="true" />;
    case 'audios':
      return <Headphones className="w-5 h-5" aria-hidden="true" />;
  }
}

function getCategoryIcon(catId: string): React.ReactNode {
  if (catId === 'original-creations') return <Sparkles className="w-5 h-5" aria-hidden="true" />;
  if (catId === 'external-artists') return <Users className="w-5 h-5" aria-hidden="true" />;
  if (catId === 'poetic-editions') return <Feather className="w-5 h-5" aria-hidden="true" />;
  if (catId === 'live-salons') return <Radio className="w-5 h-5" aria-hidden="true" />;
  if (catId.startsWith('collection:')) return <FolderOpen className="w-5 h-5" aria-hidden="true" />;
  return <Layers className="w-5 h-5" aria-hidden="true" />;
}

/**
 * Level 2A (Domain Landing) & Level 2B (Category Gallery):
 * Full-width flush-bottom 90%-transparent theme-adaptive overlays with zero outline,
 * strictly Icon, Title, and Description.
 */
export function DomainAndCategoryView({
  mode,
  domain,
  categoryId,
  allItems,
  coverPosters = [],
  coverSessionSeed = 1,
  isCatalogLoading = false,
  collections,
  studioSettings,
  footer,
  onGoHome,
  onSelectDomain,
  onSelectCategory,
  onSelectDetail,
  onEnterCollaborate,
  onProtectionNotice,
}: DomainAndCategoryViewProps) {
  const { reducedMotion } = useTheme();
  const audio = useAudioPlayer();
  const [searchQuery, setSearchQuery] = useState('');

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isFooterVisible, setIsFooterVisible] = useState(false);

  // Swimlane Video & Audio Preview State (Poster renders first; explicit Play/Stop streams media)
  const [videoPlayingByKey, setVideoPlayingByKey] = useState<Record<string, boolean>>({});
  const [videoMuted, setVideoMuted] = useState(false);
  const [failedVideoKeys, setFailedVideoKeys] = useState<Record<string, boolean>>({});
  const [audioEmbedKey, setAudioEmbedKey] = useState<string | null>(null);

  const domainCfg = getDomainConfig(domain);
  const domainItems = useMemo(() => getItemsForDomain(domain, allItems), [domain, allItems]);
  const categories = useMemo(
    () =>
      getAdvisedCategories(domain, allItems, collections, {
        coverPosters,
        sessionSeed: coverSessionSeed,
        deferFallback: isCatalogLoading,
      }),
    [domain, allItems, collections, coverPosters, coverSessionSeed, isCatalogLoading]
  );

  const domainCover = useMemo(
    () =>
      resolveCoverImage({
        scope: `domain:${domain}`,
        coverPosters,
        fallbackGroupItems: domainItems,
        defaultSrc: domainCfg.coverImage,
        defaultAlt: domainCfg.coverAlt,
        sessionSeed: coverSessionSeed,
        deferFallback: isCatalogLoading,
      }),
    [
      coverPosters,
      coverSessionSeed,
      domain,
      domainCfg.coverAlt,
      domainCfg.coverImage,
      domainItems,
      isCatalogLoading,
    ]
  );

  const activeCategory: AdvisedCategory = useMemo(() => {
    if (mode === 'category' && categoryId) {
      return categories.find((c) => c.id === categoryId) || categories[0];
    }
    return categories[0];
  }, [categories, categoryId, mode]);

  const filteredCategoryItems = useMemo(() => {
    const base = activeCategory.items;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((item) => {
      const hay = [
        item.title,
        item.poemTitle,
        item.poemBody,
        item.authorName,
        item.mediumLabel,
        ...(item.tags || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeCategory.items, searchQuery]);

  useEffect(() => {
    setActiveSlide(0);
    setIsFooterVisible(false);
    setSearchQuery('');
    setVideoPlayingByKey({});
    setAudioEmbedKey(null);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [domain, mode, categoryId]);

  // Stop any streaming cover video when changing slides so the poster is restored
  useEffect(() => {
    setVideoPlayingByKey({});
  }, [activeSlide]);

  // If native <audio> triggers a Drive stream error, smoothly show the Drive audio preview fallback
  useEffect(() => {
    if (!audio.hasPlaybackError || !audio.activeTrack) return;
    if (domainCover.audioCover?.id === audio.activeTrack.id) {
      setAudioEmbedKey(`domain:${domain}`);
      return;
    }
    const matchedCat = categories.find((c) => c.audioCover?.id === audio.activeTrack?.id);
    if (matchedCat) {
      setAudioEmbedKey(
        mode === 'domain'
          ? `cat:${domain}:${matchedCat.id}`
          : `cat-gallery:${domain}:${matchedCat.id}`
      );
    }
  }, [audio.activeTrack, audio.hasPlaybackError, categories, domain, domainCover.audioCover, mode]);

  const toggleCoverVideo = (key: string) => {
    setVideoPlayingByKey((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const toggleCoverAudio = (key: string, audioItem?: MediaItem) => {
    if (!audioItem) return;
    if (audioEmbedKey === key) {
      setAudioEmbedKey(null);
      audio.closePlayer();
      return;
    }
    if (audio.activeTrack?.id === audioItem.id && audio.isPlaying) {
      audio.closePlayer();
      return;
    }
    if (audio.activeTrack?.id === audioItem.id && audio.hasPlaybackError) {
      setAudioEmbedKey(key);
      return;
    }
    audio.playTrack(audioItem);
  };

  const totalDomainSlides = 1 + categories.length;

  const scrollToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, totalDomainSlides - 1));
      const target = slideRefs.current[clamped];
      if (target) {
        target.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    },
    [reducedMotion, totalDomainSlides]
  );

  const scrollToFooter = useCallback(() => {
    footerRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [reducedMotion]);

  useEffect(() => {
    if (mode !== 'domain') return;
    const root = scrollerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === footerRef.current) {
            setIsFooterVisible(entry.isIntersecting && entry.intersectionRatio >= 0.25);
            continue;
          }
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number(entry.target.getAttribute('data-slide-index'));
            if (!Number.isNaN(idx)) {
              setActiveSlide(idx);
              setIsFooterVisible(false);
            }
          }
        }
      },
      { root, threshold: [0.25, 0.55, 0.75] }
    );

    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    if (footerRef.current) observer.observe(footerRef.current);
    return () => observer.disconnect();
  }, [footer, mode, totalDomainSlides]);

  useEffect(() => {
    if (mode !== 'domain') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        if (activeSlide < totalDomainSlides - 1) {
          e.preventDefault();
          scrollToSlide(activeSlide + 1);
        } else if (footer && footerRef.current && !isFooterVisible) {
          e.preventDefault();
          scrollToFooter();
        }
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        if (isFooterVisible) {
          e.preventDefault();
          scrollToSlide(totalDomainSlides - 1);
        } else if (activeSlide > 0) {
          e.preventDefault();
          scrollToSlide(activeSlide - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSlide, footer, isFooterVisible, mode, scrollToFooter, scrollToSlide, totalDomainSlides]);

  // =========================================================================
  // LEVEL 2A: DOMAIN LANDING — FULL-VIEWPORT SNAP-PAUSE CATEGORY UNFOLD
  // =========================================================================
  if (mode === 'domain') {
    const domainKey = `domain:${domain}`;
    const isDomainVideoPlaying = Boolean(videoPlayingByKey[domainKey]) && activeSlide === 0;
    const isDomainAudioPlaying = Boolean(
      domainCover.audioCover &&
        ((audio.activeTrack?.id === domainCover.audioCover.id && audio.isPlaying) ||
          audioEmbedKey === domainKey)
    );

    return (
      <div
        className="relative w-full h-[calc(100dvh-110px)] sm:h-[calc(100dvh-64px)] overflow-hidden"
        style={{ backgroundColor: 'var(--stage-bg)' }}
      >
        {/* Quiet Top-Left Return Control (Theme-Adapted) */}
        <div
          className={`absolute top-4 left-4 sm:left-6 z-30 transition-opacity duration-200 ${
            isFooterVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[40px] px-3.5 theme-section-overlay text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              borderRadius: 'var(--radius-control)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />
            <span>Home</span>
          </button>
        </div>

        {/* Right-Edge Vertical Category Snap Rail */}
        <nav
          aria-label={`${domainCfg.label} categories`}
          className={`hidden sm:flex absolute right-5 lg:right-7 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-3 transition-opacity duration-200 ${
            isFooterVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {Array.from({ length: totalDomainSlides }).map((_, idx) => {
            const isCurrent = idx === activeSlide;
            const label = idx === 0 ? domainCfg.label : categories[idx - 1].title;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={`Jump to ${label}`}
                aria-current={isCurrent ? 'step' : undefined}
                className="group flex items-center gap-2.5 py-1 cursor-pointer"
              >
                <span
                  className={`clp-mono text-xs font-medium px-2.5 py-1 theme-section-overlay transition-opacity duration-200 ${
                    isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-95'
                  }`}
                  style={{
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  {label}
                </span>
                <span
                  className={`block transition-all duration-300 ${
                    isCurrent ? 'w-2 h-7' : 'w-1.5 h-3 opacity-55 group-hover:opacity-90'
                  }`}
                  style={{
                    backgroundColor: isCurrent ? 'var(--accent)' : '#ffffff',
                    borderRadius: 'var(--radius-icon)',
                  }}
                />
              </button>
            );
          })}
        </nav>

        {/* Smooth Snap-Pause Vertical Container */}
        <div
          ref={scrollerRef}
          className="w-full h-full overflow-y-auto overflow-x-hidden snap-y snap-mandatory scroll-smooth no-scrollbar"
        >
          {/* SLIDE 0: DOMAIN OPENING COVER */}
          <section
            ref={(el) => {
              slideRefs.current[0] = el;
            }}
            data-slide-index={0}
            aria-labelledby="domain-cover-title"
            className="relative w-full h-full snap-start snap-always flex flex-col justify-end overflow-hidden"
          >
            <CoverMediaBackdrop
              src={domainCover.src}
              alt={domainCover.alt}
              title={domainCfg.label}
              watermarkLabel={studioSettings.watermarkLabel}
              watermarkEnabled={true}
              priority={true}
              isActive={activeSlide === 0}
              reducedMotion={reducedMotion}
              videoCover={domainCover.videoCover}
              isVideoPlaying={isDomainVideoPlaying}
              isVideoMuted={videoMuted}
              videoStreamFailed={Boolean(failedVideoKeys[domainKey])}
              onVideoStreamError={() => {
                setFailedVideoKeys((prev) => ({ ...prev, [domainKey]: true }));
              }}
              onVideoPlayingChange={(playing) =>
                setVideoPlayingByKey((prev) => ({ ...prev, [domainKey]: playing }))
              }
              audioCover={domainCover.audioCover}
              audioEmbedFallbackOpen={audioEmbedKey === domainKey}
              onCloseAudioEmbedFallback={() => setAudioEmbedKey(null)}
              onProtectionNotice={onProtectionNotice}
            />

            {/* Full-Width Flush-Bottom 90% Transparent Theme Overlay */}
            <motion.div
              initial={false}
              animate={
                reducedMotion
                  ? { opacity: 1, y: 0 }
                  : { opacity: activeSlide === 0 ? 1 : 0.4, y: activeSlide === 0 ? 0 : 14 }
              }
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-20 w-full theme-section-overlay"
            >
              <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 lg:px-12 py-4 sm:py-5 flex items-center justify-between gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSlide(1)}
                  aria-label={`Unfold ${domainCfg.label} categories`}
                  className="group text-left flex-1 min-w-0 flex items-center gap-4 cursor-pointer"
                >
                  <span
                    className="w-11 h-11 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{
                      backgroundColor: 'var(--overlay-icon-bg)',
                      color: 'var(--overlay-icon-color)',
                      borderRadius: 'var(--radius-icon)',
                    }}
                  >
                    {getDomainIcon(domain)}
                  </span>
                  <span className="block flex-1 min-w-0 space-y-1">
                    <span
                      className="block clp-eyebrow truncate"
                      style={{ color: 'var(--overlay-eyebrow)' }}
                    >
                      {domainCfg.label} · {categories.length}{' '}
                      {categories.length === 1 ? 'Chapter' : 'Chapters'} · {domainItems.length}{' '}
                      {domainItems.length === 1 ? 'Work' : 'Works'}
                    </span>
                    <h1
                      id="domain-cover-title"
                      className="clp-h2 truncate"
                      style={{
                        fontSize: 'clamp(1.75rem, 3vw, 2.5rem)',
                        color: 'var(--overlay-text)',
                      }}
                    >
                      {domainCfg.label}
                    </h1>
                    <p
                      className="clp-body line-clamp-2 sm:line-clamp-1"
                      style={{
                        color: 'var(--overlay-description-themed)',
                      }}
                    >
                      {domainCfg.headline}
                    </p>
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {domainCover.videoCover && (
                    <CoverPlaybackControls
                      kind="video"
                      label={domainCfg.label}
                      isPlaying={isDomainVideoPlaying}
                      isMuted={videoMuted}
                      showMuteToggle={!failedVideoKeys[domainKey]}
                      onTogglePlay={() => toggleCoverVideo(domainKey)}
                      onToggleMute={() => setVideoMuted((m) => !m)}
                    />
                  )}
                  {!domainCover.videoCover && domainCover.audioCover && (
                    <CoverPlaybackControls
                      kind="audio"
                      label={domainCfg.label}
                      isPlaying={isDomainAudioPlaying}
                      isMuted={audio.isMuted}
                      showMuteToggle={audioEmbedKey !== domainKey}
                      onTogglePlay={() => toggleCoverAudio(domainKey, domainCover.audioCover)}
                      onToggleMute={audio.toggleMute}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => scrollToSlide(1)}
                    aria-label="Scroll to first category"
                    className="w-10 h-10 flex items-center justify-center cursor-pointer transition-transform hover:translate-y-0.5 shrink-0"
                    style={{
                      backgroundColor: 'var(--overlay-icon-bg)',
                      color: 'var(--overlay-icon-color)',
                      borderRadius: 'var(--radius-icon)',
                    }}
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.div>
          </section>

          {/* SLIDES 1..N: FULL-VIEWPORT ADVISED CATEGORY PORTALS */}
          {categories.map((cat, idx) => {
            const slideNum = idx + 1;
            const isCurrent = activeSlide === slideNum;
            const nextCat = categories[idx + 1];
            const catKey = `cat:${domain}:${cat.id}`;
            const isCatVideoPlaying = Boolean(videoPlayingByKey[catKey]) && isCurrent;
            const isCatAudioPlaying = Boolean(
              cat.audioCover &&
                ((audio.activeTrack?.id === cat.audioCover.id && audio.isPlaying) ||
                  audioEmbedKey === catKey)
            );

            return (
              <section
                key={cat.id}
                ref={(el) => {
                  slideRefs.current[slideNum] = el;
                }}
                data-slide-index={slideNum}
                aria-labelledby={`cat-slide-${cat.id}`}
                className="relative w-full h-full snap-start snap-always flex flex-col justify-end overflow-hidden"
              >
                <CoverMediaBackdrop
                  src={cat.coverImage}
                  alt={cat.coverAlt}
                  title={cat.title}
                  watermarkLabel={studioSettings.watermarkLabel}
                  watermarkEnabled={true}
                  priority={idx === 0}
                  isActive={isCurrent}
                  reducedMotion={reducedMotion}
                  videoCover={cat.videoCover}
                  isVideoPlaying={isCatVideoPlaying}
                  isVideoMuted={videoMuted}
                  videoStreamFailed={Boolean(failedVideoKeys[catKey])}
                  onVideoStreamError={() => {
                    setFailedVideoKeys((prev) => ({ ...prev, [catKey]: true }));
                  }}
                  onVideoPlayingChange={(playing) =>
                    setVideoPlayingByKey((prev) => ({ ...prev, [catKey]: playing }))
                  }
                  audioCover={cat.audioCover}
                  audioEmbedFallbackOpen={audioEmbedKey === catKey}
                  onCloseAudioEmbedFallback={() => setAudioEmbedKey(null)}
                  onProtectionNotice={onProtectionNotice}
                />

                {/* Full-Width Flush-Bottom 90% Transparent Theme Overlay */}
                <motion.div
                  initial={false}
                  animate={
                    reducedMotion
                      ? { opacity: 1, y: 0 }
                      : { opacity: isCurrent ? 1 : 0.4, y: isCurrent ? 0 : 14 }
                  }
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-20 w-full theme-section-overlay"
                >
                  <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 lg:px-12 py-4 sm:py-5 flex items-center justify-between gap-3 sm:gap-4">
                    <button
                      type="button"
                      onClick={() => onSelectCategory(domain, cat.id)}
                      aria-label={`Open ${cat.title} gallery`}
                      className="group text-left flex-1 min-w-0 flex items-center gap-4 cursor-pointer"
                    >
                      <span
                        className="w-11 h-11 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                        style={{
                          backgroundColor: 'var(--overlay-icon-bg)',
                          color: 'var(--overlay-icon-color)',
                          borderRadius: 'var(--radius-icon)',
                        }}
                      >
                        {getCategoryIcon(cat.id)}
                      </span>
                      <span className="block flex-1 min-w-0 space-y-1">
                        <span
                          className="block clp-eyebrow truncate"
                          style={{ color: 'var(--overlay-eyebrow)' }}
                        >
                          {domainCfg.label} · {cat.items.length}{' '}
                          {cat.items.length === 1 ? 'Work' : 'Works'}
                        </span>
                        <h2
                          id={`cat-slide-${cat.id}`}
                          className="clp-h2 truncate"
                          style={{
                            color: 'var(--overlay-text)',
                          }}
                        >
                          {cat.title}
                        </h2>
                        <p
                          className="clp-body line-clamp-2 sm:line-clamp-1"
                          style={{
                            color: 'var(--overlay-description-themed)',
                          }}
                        >
                          {cat.curatorialNote}
                        </p>
                      </span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {cat.videoCover && (
                        <CoverPlaybackControls
                          kind="video"
                          label={cat.title}
                          isPlaying={isCatVideoPlaying}
                          isMuted={videoMuted}
                          showMuteToggle={!failedVideoKeys[catKey]}
                          onTogglePlay={() => toggleCoverVideo(catKey)}
                          onToggleMute={() => setVideoMuted((m) => !m)}
                        />
                      )}
                      {!cat.videoCover && cat.audioCover && (
                        <CoverPlaybackControls
                          kind="audio"
                          label={cat.title}
                          isPlaying={isCatAudioPlaying}
                          isMuted={audio.isMuted}
                          showMuteToggle={audioEmbedKey !== catKey}
                          onTogglePlay={() => toggleCoverAudio(catKey, cat.audioCover)}
                          onToggleMute={audio.toggleMute}
                        />
                      )}

                      {nextCat ? (
                        <button
                          type="button"
                          onClick={() => scrollToSlide(slideNum + 1)}
                          aria-label={`Next category: ${nextCat.title}`}
                          className="w-10 h-10 flex items-center justify-center cursor-pointer transition-transform hover:translate-y-0.5 shrink-0"
                          style={{
                            backgroundColor: 'var(--overlay-icon-bg)',
                            color: 'var(--overlay-icon-color)',
                            borderRadius: 'var(--radius-icon)',
                          }}
                        >
                          <ArrowDown className="w-4 h-4" aria-hidden="true" />
                        </button>
                      ) : footer ? (
                        <button
                          type="button"
                          onClick={scrollToFooter}
                          aria-label="Scroll to footer directory"
                          className="w-10 h-10 flex items-center justify-center cursor-pointer transition-transform hover:translate-y-0.5 shrink-0"
                          style={{
                            backgroundColor: 'var(--overlay-icon-bg)',
                            color: 'var(--overlay-icon-color)',
                            borderRadius: 'var(--radius-icon)',
                          }}
                        >
                          <ArrowDown className="w-4 h-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              </section>
            );
          })}

          {footer && (
            <div ref={footerRef} className="w-full min-w-0 snap-end shrink-0">
              {footer}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 2B: CATEGORY GALLERY VIEW
  // =========================================================================
  const scrollToGalleryCards = () => {
    document.getElementById('category-gallery-cards')?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const galleryCoverKey = `cat-gallery:${domain}:${activeCategory.id}`;
  const isGalleryVideoPlaying = Boolean(videoPlayingByKey[galleryCoverKey]);
  const isGalleryAudioPlaying = Boolean(
    activeCategory.audioCover &&
      ((audio.activeTrack?.id === activeCategory.audioCover.id && audio.isPlaying) ||
        audioEmbedKey === galleryCoverKey)
  );

  return (
    <div className="w-full overflow-x-clip">
      {/* Full-Viewport Category Cover Image / Optional Cover Video or Audio */}
      <section
        aria-labelledby="category-cover-title"
        className="relative w-full h-[calc(100dvh-110px)] sm:h-[calc(100dvh-64px)] flex flex-col justify-between overflow-hidden"
        style={{ backgroundColor: 'var(--stage-bg)' }}
      >
        <CoverMediaBackdrop
          src={activeCategory.coverImage}
          alt={activeCategory.coverAlt}
          title={activeCategory.title}
          watermarkLabel={studioSettings.watermarkLabel}
          watermarkEnabled={true}
          priority={true}
          isActive={true}
          reducedMotion={reducedMotion}
          videoCover={activeCategory.videoCover}
          isVideoPlaying={isGalleryVideoPlaying}
          isVideoMuted={videoMuted}
          videoStreamFailed={Boolean(failedVideoKeys[galleryCoverKey])}
          onVideoStreamError={() => {
            setFailedVideoKeys((prev) => ({ ...prev, [galleryCoverKey]: true }));
          }}
          onVideoPlayingChange={(playing) =>
            setVideoPlayingByKey((prev) => ({ ...prev, [galleryCoverKey]: playing }))
          }
          audioCover={activeCategory.audioCover}
          audioEmbedFallbackOpen={audioEmbedKey === galleryCoverKey}
          onCloseAudioEmbedFallback={() => setAudioEmbedKey(null)}
          onProtectionNotice={onProtectionNotice}
        />

        {/* Minimal Top-Left Context Return */}
        <div className="relative z-10 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectDomain(domain)}
            className="min-h-[40px] px-3.5 theme-section-overlay text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{
              borderRadius: 'var(--radius-control)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />
            <span>{domainCfg.label}</span>
          </button>
        </div>

        {/* Full-Width Flush-Bottom 90% Transparent Theme Overlay */}
        <div className="relative z-20 w-full theme-section-overlay">
          <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 lg:px-12 py-4 sm:py-5 flex items-center justify-between gap-3 sm:gap-4">
            <button
              type="button"
              onClick={scrollToGalleryCards}
              aria-label={`Scroll to ${activeCategory.title} gallery`}
              className="group text-left flex-1 min-w-0 flex items-center gap-4 cursor-pointer"
            >
              <span
                className="w-11 h-11 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                style={{
                  backgroundColor: 'var(--overlay-icon-bg)',
                  color: 'var(--overlay-icon-color)',
                  borderRadius: 'var(--radius-icon)',
                }}
              >
                {getCategoryIcon(activeCategory.id)}
              </span>
              <span className="block flex-1 min-w-0 space-y-1">
                <span
                  className="block clp-eyebrow truncate"
                  style={{ color: 'var(--overlay-eyebrow)' }}
                >
                  {domainCfg.label} · {filteredCategoryItems.length}{' '}
                  {filteredCategoryItems.length === 1 ? 'Work' : 'Works'}
                </span>
                <h1
                  id="category-cover-title"
                  className="clp-h2 truncate"
                  style={{
                    fontSize: 'clamp(1.75rem, 3vw, 2.5rem)',
                    color: 'var(--overlay-text)',
                  }}
                >
                  {activeCategory.title}
                </h1>
                <p
                  className="clp-body line-clamp-2 sm:line-clamp-1"
                  style={{
                    color: 'var(--overlay-description-themed)',
                  }}
                >
                  {activeCategory.curatorialNote}
                </p>
              </span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {activeCategory.videoCover && (
                <CoverPlaybackControls
                  kind="video"
                  label={activeCategory.title}
                  isPlaying={isGalleryVideoPlaying}
                  isMuted={videoMuted}
                  showMuteToggle={!failedVideoKeys[galleryCoverKey]}
                  onTogglePlay={() => toggleCoverVideo(galleryCoverKey)}
                  onToggleMute={() => setVideoMuted((m) => !m)}
                />
              )}
              {!activeCategory.videoCover && activeCategory.audioCover && (
                <CoverPlaybackControls
                  kind="audio"
                  label={activeCategory.title}
                  isPlaying={isGalleryAudioPlaying}
                  isMuted={audio.isMuted}
                  showMuteToggle={audioEmbedKey !== galleryCoverKey}
                  onTogglePlay={() => toggleCoverAudio(galleryCoverKey, activeCategory.audioCover)}
                  onToggleMute={audio.toggleMute}
                />
              )}

              <button
                type="button"
                onClick={scrollToGalleryCards}
                aria-label="Scroll to gallery cards"
                className="w-10 h-10 flex items-center justify-center cursor-pointer transition-transform hover:translate-y-0.5 shrink-0"
                style={{
                  backgroundColor: 'var(--overlay-icon-bg)',
                  color: 'var(--overlay-icon-color)',
                  borderRadius: 'var(--radius-icon)',
                }}
              >
                <ArrowDown className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Gallery Grid of Transparent-Overlay Cards */}
      <section
        id="category-gallery-cards"
        aria-label={`${activeCategory.title} gallery`}
        className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8"
      >
        {/* Editorial Category Header (Dark/Light Hooked Copy) */}
        <header className="space-y-2">
          <div className="clp-eyebrow">
            {domainCfg.label} · {filteredCategoryItems.length}{' '}
            {filteredCategoryItems.length === 1 ? 'Work' : 'Works'}
          </div>
          <h2 className="clp-h2">{activeCategory.title}</h2>
          <p className="clp-body" style={{ color: 'var(--clp-muted)' }}>
            {activeCategory.curatorialNote}
          </p>
        </header>

        <div
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b pb-5"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div
            className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar snap-x py-0.5"
            role="tablist"
            aria-label="Switch category"
          >
            {categories.map((cat) => {
              const active = cat.id === activeCategory.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectCategory(domain, cat.id)}
                  className="snap-start min-h-[42px] px-3.5 text-xs sm:text-sm font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                    color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  {cat.title}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--clp-text-accent)' }}
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter works..."
              aria-label="Filter works in this category"
              className="w-full min-h-[42px] pl-10 pr-4 text-sm border"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
              }}
            />
          </div>
        </div>

        <div className="sr-only" aria-live="polite">
          Showing {filteredCategoryItems.length} works in {activeCategory.title}.
        </div>

        {filteredCategoryItems.length === 0 ? (
          <div
            className="py-16 px-6 text-center border space-y-4"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <h2 className="clp-h2">
              No works in “{activeCategory.title}” yet
            </h2>
            <p className="clp-body mx-auto" style={{ color: 'var(--clp-muted)' }}>
              {searchQuery
                ? 'Try clearing your search keyword to view all works in this category.'
                : 'Sign in to contribute an artwork, story book, audio piece, or film.'}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[44px] px-5 text-sm font-medium border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  Clear Search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onEnterCollaborate}
                  className="min-h-[44px] px-5 text-sm font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  Contribute
                </button>
              )}
            </div>
          </div>
        ) : (
          (() => {
            const galleryAspectClass =
              domain === 'audios'
                ? 'aspect-square'
                : domain === 'videos'
                  ? 'aspect-[16/10]'
                  : domain === 'storybooks'
                    ? 'aspect-[4/3]'
                    : 'aspect-[4/5]';

            const gridColsClass =
              filteredCategoryItems.length === 1
                ? 'grid-cols-1 max-w-xl mx-auto'
                : filteredCategoryItems.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

            return (
              <div
                data-testid="category-gallery-grid"
                className={`grid ${gridColsClass} gap-6 items-stretch`}
              >
                {filteredCategoryItems.map((item) => (
                  <div key={item.id} className="h-full">
                    <TransparentOverlayCard
                      item={item}
                      watermarkLabel={studioSettings.watermarkLabel}
                      aspectClassOverride={galleryAspectClass}
                      onOpen={(target) => onSelectDetail(domain, activeCategory.id, target.id)}
                      onProtectionNotice={onProtectionNotice}
                    />
                  </div>
                ))}
              </div>
            );
          })()
        )}
      </section>
    </div>
  );
}
