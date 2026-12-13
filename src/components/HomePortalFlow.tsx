import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  BookOpen,
  Compass,
  Film,
  Headphones,
  Image as ImageIcon,
  PenTool,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  DOMAIN_CONFIGS,
  getDomainForMediaType,
  getItemsForDomain,
  type MediaDomain,
} from '../data/journeyCatalog';
import { GENERATED_ASSETS } from '../data/curatedShowcase';
import { resolveCoverImage } from '../lib/coverResolver';
import type { MediaCollection, MediaItem, StudioSettings } from '../types/media';
import { CoverMediaBackdrop, CoverPlaybackControls } from './CoverMediaStage';
import { useTheme } from '../context/ThemeContext';
import { useAudioPlayer } from '../context/AudioContext';
import { BRAND_NAME, BRAND_TAGLINE } from './BrandLogo';

interface HomePortalFlowProps {
  items: MediaItem[];
  coverPosters?: MediaItem[];
  coverSessionSeed?: number;
  isCatalogLoading?: boolean;
  collections: MediaCollection[];
  studioSettings: StudioSettings;
  isSignedIn: boolean;
  scrollToTopSignal?: number;
  footer?: React.ReactNode;
  onEnterDomain: (domain: MediaDomain) => void;
  onEnterCategory: (domain: MediaDomain, categoryId: string) => void;
  onEnterDetail: (domain: MediaDomain, categoryId: string, itemId: string) => void;
  onEnterCollaborate: () => void;
  onProtectionNotice: (message: string) => void;
}

interface HomeSlide {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  coverAlt: string;
  videoCover?: MediaItem;
  audioCover?: MediaItem;
  icon: React.ReactNode;
  actionLabel: string;
  onPrimaryAction: () => void;
  nextLabel?: string;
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

/**
 * Level 1 — Full-Viewport Snap-Pause Home Journey:
 * Each section occupies the full viewport with an unobstructed background artwork.
 * Cover images prioritize dedicated IA cover posters (`poster` > `hero-banner`),
 * support short-loop video & audio swimlane previews, and avoid initial-load flicker
 * while Firestore connects.
 */
export function HomePortalFlow({
  items,
  coverPosters = [],
  coverSessionSeed = 1,
  isCatalogLoading = false,
  studioSettings,
  scrollToTopSignal = 0,
  footer,
  onEnterDomain,
  onEnterDetail,
  onEnterCollaborate,
  onProtectionNotice,
}: HomePortalFlowProps) {
  const { reducedMotion } = useTheme();
  const audio = useAudioPlayer();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isFooterVisible, setIsFooterVisible] = useState(false);

  // Swimlane Video & Audio Preview State (Poster renders first; explicit Play/Stop streams media)
  const [videoPlayingBySlide, setVideoPlayingBySlide] = useState<Record<string, boolean>>({});
  const [videoMuted, setVideoMuted] = useState(false);
  const [failedVideoStreams, setFailedVideoStreams] = useState<Record<string, boolean>>({});
  const [audioEmbedSlideId, setAudioEmbedSlideId] = useState<string | null>(null);

  const homeCover = resolveCoverImage({
    scope: 'home',
    coverPosters,
    fallbackGroupItems: items,
    defaultSrc: GENERATED_ASSETS.heroMural,
    defaultAlt: 'CLP Design Labs featured archival illustration',
    sessionSeed: coverSessionSeed,
    deferFallback: isCatalogLoading,
  });

  const homeLeadWork = homeCover.source === 'random-group' ? homeCover.item : undefined;

  const collaborateCover = resolveCoverImage({
    scope: 'collaborate',
    coverPosters,
    fallbackGroupItems: [],
    defaultSrc: GENERATED_ASSETS.videoStudio,
    defaultAlt:
      'Sunlit artist studio table with pigments, brass fountain pens, and open linen sketchbook',
    sessionSeed: coverSessionSeed,
    deferFallback: isCatalogLoading,
  });

  const slides: HomeSlide[] = [
    {
      id: 'home-opening',
      title: BRAND_NAME,
      description: `${BRAND_TAGLINE} Original illustrations, illustrated story books, studio films, and spoken verse.`,
      coverImage: homeCover.src,
      coverAlt: homeCover.alt,
      videoCover: homeCover.videoCover,
      audioCover: homeCover.audioCover,
      icon: <Compass className="w-5 h-5" aria-hidden="true" />,
      actionLabel: homeLeadWork ? `Inspect ${homeLeadWork.title}` : 'Open Imagery',
      onPrimaryAction: () =>
        homeLeadWork
          ? onEnterDetail(
              getDomainForMediaType(homeLeadWork.mediaType),
              'all-works',
              homeLeadWork.id
            )
          : onEnterDomain('imagery'),
      nextLabel: 'Imagery',
    },
    ...DOMAIN_CONFIGS.map((domain, idx) => {
      const domainItems = getItemsForDomain(domain.id, items);
      const domainCover = resolveCoverImage({
        scope: `domain:${domain.id}`,
        coverPosters,
        fallbackGroupItems: domainItems,
        defaultSrc: domain.coverImage,
        defaultAlt: domain.coverAlt,
        sessionSeed: coverSessionSeed,
        deferFallback: isCatalogLoading,
      });
      const nextDomain = DOMAIN_CONFIGS[idx + 1];

      return {
        id: `portal-${domain.id}`,
        title: domain.label,
        description: domain.headline,
        coverImage: domainCover.src,
        coverAlt: domainCover.alt,
        videoCover: domainCover.videoCover,
        audioCover: domainCover.audioCover,
        icon: getDomainIcon(domain.id),
        actionLabel: `Open ${domain.label}`,
        onPrimaryAction: () => onEnterDomain(domain.id),
        nextLabel: nextDomain ? nextDomain.label : 'Collaborate',
      };
    }),
    {
      id: 'portal-collaborate',
      title: 'Collaborate',
      description: 'Contribute artwork, sync Google Drive albums, attach poetry, or review submissions.',
      coverImage: collaborateCover.src,
      coverAlt: collaborateCover.alt,
      videoCover: collaborateCover.videoCover,
      audioCover: collaborateCover.audioCover,
      icon: <PenTool className="w-5 h-5" aria-hidden="true" />,
      actionLabel: 'Open Collaborate Studio',
      onPrimaryAction: onEnterCollaborate,
    },
  ];

  // Stop any streaming cover video when navigating away to another slide so poster is restored
  useEffect(() => {
    setVideoPlayingBySlide({});
  }, [activeSlide]);

  // If native <audio> hits a Drive stream error on an active cover audio, open the Drive audio fallback player
  useEffect(() => {
    if (!audio.hasPlaybackError || !audio.activeTrack) return;
    const matched = slides.find((s) => s.audioCover?.id === audio.activeTrack?.id);
    if (matched) {
      setAudioEmbedSlideId(matched.id);
    }
  }, [audio.activeTrack, audio.hasPlaybackError, slides]);

  const scrollToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, slides.length - 1));
      const target = slideRefs.current[clamped];
      if (target) {
        target.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    },
    [reducedMotion, slides.length]
  );

  const scrollToFooter = useCallback(() => {
    footerRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [reducedMotion]);

  useEffect(() => {
    if (scrollToTopSignal > 0) {
      scrollToSlide(0);
    }
  }, [scrollToSlide, scrollToTopSignal]);

  useEffect(() => {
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
  }, [footer, slides.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        if (activeSlide < slides.length - 1) {
          e.preventDefault();
          scrollToSlide(activeSlide + 1);
        } else if (footer && footerRef.current && !isFooterVisible) {
          e.preventDefault();
          scrollToFooter();
        }
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        if (isFooterVisible) {
          e.preventDefault();
          scrollToSlide(slides.length - 1);
        } else if (activeSlide > 0) {
          e.preventDefault();
          scrollToSlide(activeSlide - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSlide, footer, isFooterVisible, scrollToFooter, scrollToSlide, slides.length]);

  const handleToggleSlideVideo = (slideId: string) => {
    setVideoPlayingBySlide((prev) => ({
      ...prev,
      [slideId]: !prev[slideId],
    }));
  };

  const handleToggleSlideAudio = (slide: HomeSlide) => {
    if (!slide.audioCover) return;
    if (audioEmbedSlideId === slide.id) {
      setAudioEmbedSlideId(null);
      audio.closePlayer();
      return;
    }
    if (audio.activeTrack?.id === slide.audioCover.id && audio.isPlaying) {
      audio.closePlayer();
      return;
    }
    if (audio.activeTrack?.id === slide.audioCover.id && audio.hasPlaybackError) {
      setAudioEmbedSlideId(slide.id);
      return;
    }
    audio.playTrack(slide.audioCover);
  };

  return (
    <div
      className="relative w-full h-[calc(100dvh-110px)] sm:h-[calc(100dvh-64px)] overflow-hidden"
      style={{ backgroundColor: 'var(--stage-bg)' }}
    >
      {/* Unobtrusive Right-Edge Chapter Navigation Rail (Theme Accent Active Indicator) */}
      <nav
        aria-label="Home sections"
        className={`hidden sm:flex absolute right-5 lg:right-7 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-3 transition-opacity duration-200 ${
          isFooterVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {slides.map((slide, idx) => {
          const isCurrent = idx === activeSlide;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-label={`Jump to ${slide.title}`}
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
                {slide.title}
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

      {/* Smooth Snap-Pause Vertical Viewport Scroller */}
      <div
        ref={scrollerRef}
        className="w-full h-full overflow-y-auto overflow-x-hidden snap-y snap-mandatory scroll-smooth no-scrollbar"
      >
        {slides.map((slide, idx) => {
          const isCurrent = idx === activeSlide;
          const isVideoPlaying = Boolean(videoPlayingBySlide[slide.id]) && isCurrent;
          const isSlideAudioPlaying = Boolean(
            slide.audioCover &&
              ((audio.activeTrack?.id === slide.audioCover.id && audio.isPlaying) ||
                audioEmbedSlideId === slide.id)
          );

          return (
            <section
              key={slide.id}
              ref={(el) => {
                slideRefs.current[idx] = el;
              }}
              data-slide-index={idx}
              aria-labelledby={`${slide.id}-title`}
              className="relative w-full h-full snap-start snap-always flex flex-col justify-end overflow-hidden"
            >
              {/* Full-Viewport Contextual Cover (Static Poster + Optional 10s Video / Audio Fallback) */}
              <CoverMediaBackdrop
                src={slide.coverImage}
                alt={slide.coverAlt}
                title={slide.title}
                watermarkLabel={studioSettings.watermarkLabel}
                watermarkEnabled={idx < slides.length - 1}
                priority={idx <= 1}
                isActive={isCurrent}
                reducedMotion={reducedMotion}
                videoCover={slide.videoCover}
                isVideoPlaying={isVideoPlaying}
                isVideoMuted={videoMuted}
                videoStreamFailed={Boolean(failedVideoStreams[slide.id])}
                onVideoStreamError={() => {
                  setFailedVideoStreams((prev) => ({ ...prev, [slide.id]: true }));
                }}
                onVideoPlayingChange={(playing) =>
                  setVideoPlayingBySlide((prev) => ({ ...prev, [slide.id]: playing }))
                }
                audioCover={slide.audioCover}
                audioEmbedFallbackOpen={audioEmbedSlideId === slide.id}
                onCloseAudioEmbedFallback={() => setAudioEmbedSlideId(null)}
                onProtectionNotice={onProtectionNotice}
              />

              {/* Full-Width Flush-Bottom 90% Transparent Overlay (No Outline, Theme-Adaptive) */}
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
                    onClick={slide.onPrimaryAction}
                    aria-label={slide.actionLabel}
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
                      {slide.icon}
                    </span>

                    <span className="block flex-1 min-w-0 space-y-1">
                      {idx === 0 ? (
                        <>
                          <h1
                            id={`${slide.id}-title`}
                            className="clp-display truncate"
                            style={{
                              color: 'var(--overlay-text)',
                            }}
                          >
                            {slide.title}
                          </h1>
                          <p
                            className="clp-lead line-clamp-2 sm:line-clamp-1"
                            style={{
                              color: 'var(--overlay-text-muted)',
                            }}
                          >
                            {slide.description}
                          </p>
                        </>
                      ) : (
                        <>
                          <h2
                            id={`${slide.id}-title`}
                            className="clp-h2 truncate"
                            style={{
                              color: 'var(--overlay-text)',
                            }}
                          >
                            {slide.title}
                          </h2>
                          <p
                            className="clp-body line-clamp-2 sm:line-clamp-1"
                            style={{
                              color: 'var(--overlay-text-muted)',
                            }}
                          >
                            {slide.description}
                          </p>
                        </>
                      )}
                    </span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {slide.videoCover && (
                      <CoverPlaybackControls
                        kind="video"
                        label={slide.title}
                        isPlaying={isVideoPlaying}
                        isMuted={videoMuted}
                        showMuteToggle={!failedVideoStreams[slide.id]}
                        onTogglePlay={() => handleToggleSlideVideo(slide.id)}
                        onToggleMute={() => setVideoMuted((m) => !m)}
                      />
                    )}
                    {!slide.videoCover && slide.audioCover && (
                      <CoverPlaybackControls
                        kind="audio"
                        label={slide.title}
                        isPlaying={isSlideAudioPlaying}
                        isMuted={audio.isMuted}
                        showMuteToggle={audioEmbedSlideId !== slide.id}
                        onTogglePlay={() => handleToggleSlideAudio(slide)}
                        onToggleMute={audio.toggleMute}
                      />
                    )}

                    {idx < slides.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => scrollToSlide(idx + 1)}
                        aria-label={`Next section: ${slide.nextLabel}`}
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

        {/* Snap-Aligned Multi-Column Editorial Footer */}
        {footer && (
          <div ref={footerRef} className="w-full min-w-0 snap-end shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
