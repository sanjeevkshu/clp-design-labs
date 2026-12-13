import React, { useEffect, useRef } from 'react';
import { Play, Square, Volume2, VolumeX, X } from 'lucide-react';
import { buildDriveDirectStreamUrl } from '../lib/drive';
import { extractEmbedUrl, type MediaItem } from '../types/media';
import { ProtectedMediaFrame } from './ProtectedMediaFrame';

/** Short preview cap (seconds) for video swimlane covers when streaming. */
export const COVER_VIDEO_PREVIEW_MAX_SECONDS = 10;

export function resolveCoverDirectStreamUrl(item?: MediaItem): string | null {
  if (!item) return null;
  if (item.embedProvider === 'google_drive') {
    return buildDriveDirectStreamUrl(item.externalId || item.mediaUrl);
  }
  return item.mediaUrl || null;
}

export function resolveCoverEmbedPreviewUrl(item?: MediaItem): string | null {
  if (!item) return null;
  return extractEmbedUrl(item.mediaUrl, item.embedProvider);
}

interface CoverMediaBackdropProps {
  src: string;
  alt: string;
  title: string;
  watermarkLabel: string;
  watermarkEnabled?: boolean;
  priority?: boolean;
  isActive?: boolean;
  reducedMotion?: boolean;
  videoCover?: MediaItem;
  isVideoPlaying?: boolean;
  isVideoMuted?: boolean;
  videoStreamFailed?: boolean;
  onVideoStreamError?: () => void;
  onVideoPlayingChange?: (playing: boolean) => void;
  audioCover?: MediaItem;
  audioEmbedFallbackOpen?: boolean;
  onCloseAudioEmbedFallback?: () => void;
  onProtectionNotice: (message: string) => void;
}

/**
 * Full-viewport background cover frame with poster-first priority:
 * 1. Always renders the crisp static `poster.*` image first via ProtectedMediaFrame.
 * 2. Streams associated cover video (`poster.webm` / `poster.mp4` / etc.) ONLY when the user
 *    activates Play; stopping or finishing unmounts the stream and restores the poster cleanly.
 * 3. Includes resilient Google Drive `/preview` iframe fallbacks for video and audio streams.
 */
export function CoverMediaBackdrop({
  src,
  alt,
  title,
  watermarkLabel,
  watermarkEnabled = true,
  priority = false,
  isActive = true,
  reducedMotion = false,
  videoCover,
  isVideoPlaying = false,
  isVideoMuted = false,
  videoStreamFailed = false,
  onVideoStreamError,
  onVideoPlayingChange,
  audioCover,
  audioEmbedFallbackOpen = false,
  onCloseAudioEmbedFallback,
  onProtectionNotice,
}: CoverMediaBackdropProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const directVideoUrl = resolveCoverDirectStreamUrl(videoCover);
  const videoEmbedUrl = resolveCoverEmbedPreviewUrl(videoCover);
  const audioEmbedUrl = resolveCoverEmbedPreviewUrl(audioCover);
  const showNativeVideo = Boolean(
    videoCover && directVideoUrl && !videoStreamFailed && isActive && isVideoPlaying
  );

  // Start native HTML5 video playback when mounted via Play; sync mute live
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showNativeVideo) return;

    el.muted = isVideoMuted;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback to muted playback if browser autoplay policy requires muted first
        el.muted = true;
        el.play().catch(() => {
          onVideoPlayingChange?.(false);
        });
      });
    }
  }, [isVideoMuted, onVideoPlayingChange, showNativeVideo]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* Base crisp static poster frame — always rendered in primary priority */}
      <ProtectedMediaFrame
        src={src}
        alt={alt}
        title={title}
        watermarkLabel={watermarkLabel}
        watermarkEnabled={watermarkEnabled}
        showCornerMark={false}
        motion={showNativeVideo ? 'static' : 'ambient'}
        priority={priority}
        onProtectionNotice={onProtectionNotice}
        className="w-full h-full"
      />

      {/* Native HTML5 cover video stream — mounted only while playing; Stop restores poster immediately */}
      {showNativeVideo && directVideoUrl && videoCover && (
        <video
          ref={videoRef}
          src={directVideoUrl}
          poster={src || undefined}
          autoPlay
          playsInline
          muted={isVideoMuted}
          preload="auto"
          controlsList="nodownload"
          aria-label={videoCover.altText || `${title} preview video`}
          onTimeUpdate={(e) => {
            if (e.currentTarget.currentTime >= COVER_VIDEO_PREVIEW_MAX_SECONDS) {
              e.currentTarget.pause();
              onVideoPlayingChange?.(false);
            }
          }}
          onEnded={() => {
            onVideoPlayingChange?.(false);
          }}
          onError={() => {
            onVideoStreamError?.();
          }}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Resilient Google Drive iframe fallback if user plays after a native stream error; Stop restores poster */}
      {videoCover && videoStreamFailed && isActive && isVideoPlaying && videoEmbedUrl && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center px-4 sm:px-12 pt-16 pb-28"
          style={{ backgroundColor: 'color-mix(in srgb, var(--stage-bg) 88%, transparent)' }}
        >
          <div
            className="w-full max-w-5xl aspect-video max-h-[68dvh] overflow-hidden border shadow-2xl"
            style={{
              backgroundColor: 'var(--stage-bg)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <iframe
              src={videoEmbedUrl}
              title={videoCover.title || `${title} preview video`}
              className="w-full h-full border-0"
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Resilient Google Drive audio fallback player if direct HTML5 <audio> streaming is blocked */}
      {audioCover && audioEmbedFallbackOpen && audioEmbedUrl && (
        <div className="absolute inset-x-4 sm:inset-x-auto sm:right-8 bottom-28 sm:bottom-24 z-30 sm:w-[380px]">
          <div
            className="border shadow-2xl overflow-hidden backdrop-blur-xl"
            style={{
              backgroundColor: 'var(--detail-drawer-bg)',
              borderColor: 'var(--border-hairline)',
              borderRadius: 'var(--radius-card)',
            }}
          >
            <div
              className="px-3.5 py-2 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span className="clp-eyebrow truncate">{title} · Audio Stream</span>
              <button
                type="button"
                onClick={onCloseAudioEmbedFallback}
                aria-label="Stop and close audio stream"
                className="min-w-[32px] min-h-[32px] flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <iframe
              src={audioEmbedUrl}
              title={audioCover.title || `${title} audio stream`}
              className="w-full h-[84px] border-0"
              allow="autoplay"
            />
          </div>
        </div>
      )}

      {reducedMotion && <span className="sr-only">Reduced motion enabled</span>}
    </div>
  );
}

interface CoverPlaybackControlsProps {
  kind: 'video' | 'audio';
  label: string;
  isPlaying: boolean;
  isMuted: boolean;
  showMuteToggle?: boolean;
  onTogglePlay: () => void;
  onToggleMute?: () => void;
}

/**
 * Compact, theme-adapted Play / Stop CTA positioned inside the flush-bottom horizontal overlay bar
 * right beside the scroll-down navigation arrow. Only mounted when a cover video or audio file exists.
 */
export function CoverPlaybackControls({
  kind,
  label,
  isPlaying,
  isMuted,
  showMuteToggle = true,
  onTogglePlay,
  onToggleMute,
}: CoverPlaybackControlsProps) {
  const actionText = isPlaying ? 'Stop' : 'Play';

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onTogglePlay();
        }}
        aria-label={
          kind === 'video'
            ? isPlaying
              ? `Stop ${label} video and restore poster`
              : `Play ${label} video`
            : isPlaying
              ? `Stop ${label} audio`
              : `Play ${label} audio`
        }
        aria-pressed={isPlaying}
        className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
        style={{
          backgroundColor: isPlaying ? 'var(--accent)' : 'var(--overlay-icon-bg)',
          color: isPlaying ? 'var(--accent-contrast)' : 'var(--overlay-text)',
          borderRadius: 'var(--radius-control)',
        }}
      >
        <span
          style={{
            color: isPlaying ? 'var(--accent-contrast)' : 'var(--overlay-icon-color)',
          }}
        >
          {isPlaying ? (
            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5 fill-current" aria-hidden="true" />
          )}
        </span>
        <span className="hidden sm:inline">{actionText}</span>
      </button>

      {showMuteToggle && isPlaying && onToggleMute && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={isMuted ? `Unmute ${label}` : `Mute ${label}`}
          aria-pressed={!isMuted}
          className="w-10 h-10 flex items-center justify-center cursor-pointer transition-opacity hover:opacity-85 shrink-0"
          style={{
            backgroundColor: 'var(--overlay-icon-bg)',
            color: 'var(--overlay-icon-color)',
            borderRadius: 'var(--radius-icon)',
          }}
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Volume2 className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}
