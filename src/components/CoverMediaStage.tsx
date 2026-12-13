import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Volume2, VolumeX } from 'lucide-react';
import { buildDriveDirectStreamUrls } from '../lib/drive';
import { getCoverPosterMeta } from '../lib/coverResolver';
import type { MediaItem } from '../types/media';
import { ProtectedMediaFrame } from './ProtectedMediaFrame';

export function resolveCoverDirectStreamUrls(item?: MediaItem): string[] {
  if (!item) return [];
  if (item.embedProvider === 'google_drive') {
    const formatHint = getCoverPosterMeta(item).format;
    return buildDriveDirectStreamUrls(item.externalId || item.mediaUrl, formatHint);
  }
  return item.mediaUrl ? [item.mediaUrl] : [];
}

export function resolveCoverDirectStreamUrl(item?: MediaItem): string | null {
  return resolveCoverDirectStreamUrls(item)[0] || null;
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
  onVideoPlayingChange?: (playing: boolean) => void;
  audioCover?: MediaItem;
  isAudioPlaying?: boolean;
  isAudioMuted?: boolean;
  onAudioPlayingChange?: (playing: boolean) => void;
  onProtectionNotice: (message: string) => void;
}

/**
 * Full-viewport background cover frame with strict in-place, poster-first playback:
 * 1. Always renders the crisp static `poster.*` image first via ProtectedMediaFrame.
 * 2. Video plays strictly in-place (edge-to-edge `<video>` directly in the poster slot,
 *    zero modal/container) and immediately restores the poster image on completion or Stop.
 * 3. Audio plays strictly in-place via a self-contained hidden `<audio>` element (zero
 *    modal, floating card, or mini-player popup) while keeping the poster untouched, and
 *    automatically resets to Play on completion or Stop.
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
  onVideoPlayingChange,
  audioCover,
  isAudioPlaying = false,
  isAudioMuted = false,
  onAudioPlayingChange,
  onProtectionNotice,
}: CoverMediaBackdropProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const videoUrls = useMemo(() => resolveCoverDirectStreamUrls(videoCover), [videoCover]);
  const audioUrls = useMemo(() => resolveCoverDirectStreamUrls(audioCover), [audioCover]);

  const [videoAttemptIdx, setVideoAttemptIdx] = useState(0);
  const [audioAttemptIdx, setAudioAttemptIdx] = useState(0);

  const activeVideoUrl = videoUrls[videoAttemptIdx] || null;
  const activeAudioUrl = audioUrls[audioAttemptIdx] || null;

  const showInPlaceVideo = Boolean(videoCover && activeVideoUrl && isActive && isVideoPlaying);
  const playInPlaceAudio = Boolean(audioCover && activeAudioUrl && isActive && isAudioPlaying);

  // Reset attempt cursor whenever a new playback session starts or cover asset changes
  useEffect(() => {
    if (!isVideoPlaying) {
      setVideoAttemptIdx(0);
    }
  }, [isVideoPlaying, videoCover?.id]);

  useEffect(() => {
    if (!isAudioPlaying) {
      setAudioAttemptIdx(0);
    }
  }, [isAudioPlaying, audioCover?.id]);

  // Keep mute property synced without re-triggering play()
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isVideoMuted;
    }
  }, [isVideoMuted, showInPlaceVideo]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isAudioMuted;
    }
  }, [isAudioMuted, playInPlaceAudio]);

  // Start / sync in-place HTML5 video playback
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !showInPlaceVideo) return;

    el.muted = isVideoMuted;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
        if (errName === 'AbortError') return;
        if (errName === 'NotSupportedError') {
          if (videoAttemptIdx + 1 < videoUrls.length) {
            setVideoAttemptIdx((i) => (i === videoAttemptIdx ? i + 1 : i));
          } else {
            onVideoPlayingChange?.(false);
          }
          return;
        }
        // Fallback to muted playback if browser autoplay policy requires muted first
        el.muted = true;
        el.play().catch((mutedErr) => {
          const mutedErrName =
            mutedErr && typeof mutedErr === 'object' && 'name' in mutedErr
              ? String(mutedErr.name)
              : '';
          if (mutedErrName === 'AbortError') return;
          if (mutedErrName === 'NotSupportedError' && videoAttemptIdx + 1 < videoUrls.length) {
            setVideoAttemptIdx((i) => (i === videoAttemptIdx ? i + 1 : i));
            return;
          }
          onVideoPlayingChange?.(false);
        });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoUrl, onVideoPlayingChange, showInPlaceVideo, videoAttemptIdx, videoUrls.length]);

  // Start / sync in-place HTML5 audio playback (zero floating container)
  useEffect(() => {
    const el = audioRef.current;
    if (!el || !playInPlaceAudio) return;

    el.muted = isAudioMuted;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        const errName = err && typeof err === 'object' && 'name' in err ? String(err.name) : '';
        if (errName === 'AbortError') return;
        if (errName === 'NotSupportedError') {
          if (audioAttemptIdx + 1 < audioUrls.length) {
            setAudioAttemptIdx((i) => (i === audioAttemptIdx ? i + 1 : i));
            return;
          }
        }
        onAudioPlayingChange?.(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeAudioUrl,
    audioAttemptIdx,
    audioUrls.length,
    onAudioPlayingChange,
    playInPlaceAudio,
  ]);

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
        motion={showInPlaceVideo ? 'static' : 'ambient'}
        priority={priority}
        onProtectionNotice={onProtectionNotice}
        className="w-full h-full"
      />

      {/* In-place edge-to-edge HTML5 cover video — unmounts on completion or Stop to restore poster */}
      {showInPlaceVideo && activeVideoUrl && videoCover && (
        <video
          key={`${videoCover.id}-${videoAttemptIdx}`}
          ref={videoRef}
          src={activeVideoUrl}
          poster={src || undefined}
          autoPlay
          playsInline
          muted={isVideoMuted}
          preload="auto"
          controlsList="nodownload"
          aria-label={videoCover.altText || `${title} preview video`}
          onEnded={() => {
            onVideoPlayingChange?.(false);
          }}
          onError={() => {
            if (videoAttemptIdx + 1 < videoUrls.length) {
              setVideoAttemptIdx((i) => (i === videoAttemptIdx ? i + 1 : i));
            } else {
              onVideoPlayingChange?.(false);
              onProtectionNotice(
                'Video stream unavailable — ensure the Google Drive poster video is shared as "Anyone with the link".'
              );
            }
          }}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* In-place hidden HTML5 cover audio — zero modal/container; resets to Play on completion or Stop */}
      {playInPlaceAudio && activeAudioUrl && audioCover && (
        <audio
          key={`${audioCover.id}-${audioAttemptIdx}`}
          ref={audioRef}
          src={activeAudioUrl}
          autoPlay
          muted={isAudioMuted}
          preload="auto"
          controlsList="nodownload"
          aria-label={audioCover.altText || `${title} audio stream`}
          onEnded={() => {
            onAudioPlayingChange?.(false);
          }}
          onError={() => {
            if (audioAttemptIdx + 1 < audioUrls.length) {
              setAudioAttemptIdx((i) => (i === audioAttemptIdx ? i + 1 : i));
            } else {
              onAudioPlayingChange?.(false);
              onProtectionNotice(
                'Audio stream unavailable — ensure the Google Drive poster audio is shared as "Anyone with the link".'
              );
            }
          }}
          className="hidden"
        />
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
