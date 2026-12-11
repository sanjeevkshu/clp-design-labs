import React from 'react';
import { ArrowUpRight, BookOpen, Film, Headphones, Pause, Play, Radio } from 'lucide-react';
import { MEDIA_TYPE_LABELS, type MediaItem } from '../types/media';
import { isExternalArtistItem } from '../data/journeyCatalog';
import { normalizeDisplayAuthorName } from '../lib/driveSyncCore';
import { ProtectedMediaFrame } from './ProtectedMediaFrame';
import { useAudioPlayer } from '../context/AudioContext';

interface TransparentOverlayCardProps {
  item: MediaItem;
  watermarkLabel: string;
  featured?: boolean;
  aspectClassOverride?: string;
  onOpen: (item: MediaItem) => void;
  onProtectionNotice: (message: string) => void;
}

/**
 * Curated Gallery Card with full-width flush-bottom 90%-transparent theme overlay
 * (zero outline) so the active theme's design language applies across gallery cards.
 */
export function TransparentOverlayCard({
  item,
  watermarkLabel,
  featured = false,
  aspectClassOverride,
  onOpen,
  onProtectionNotice,
}: TransparentOverlayCardProps) {
  const audio = useAudioPlayer();
  const isAudioPlaying =
    item.mediaType === 'audio' && audio.activeTrack?.id === item.id && audio.isPlaying;

  const previewImage = item.thumbnailUrl || item.mediaUrl;
  const pageCount = item.storybookPages?.length || 0;
  const isExternal = isExternalArtistItem(item);

  const aspectClass =
    aspectClassOverride ||
    (featured
      ? 'aspect-[16/10]'
      : item.mediaType === 'audio'
        ? 'aspect-square'
        : item.mediaType === 'video' || item.mediaType === 'livestream'
          ? 'aspect-[16/10]'
          : item.mediaType === 'storybook'
            ? 'aspect-[4/3]'
            : 'aspect-[4/5]');

  const displayAuthor = normalizeDisplayAuthorName(item.authorName);
  const eyebrowParts = [isExternal ? 'Guest Artist' : 'Original', item.yearCreated?.trim()].filter(
    Boolean
  );

  return (
    <article
      className="group relative h-full overflow-hidden border transition-colors"
      style={{
        borderColor: 'var(--border-hairline)',
        borderRadius: 'var(--radius-card)',
        backgroundColor: 'var(--stage-bg)',
      }}
    >
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="block w-full h-full text-left cursor-pointer relative focus-visible:outline-offset-[-3px]"
        aria-label={
          displayAuthor && displayAuthor !== 'Unknown'
            ? `Open ${item.title} by ${displayAuthor}`
            : `Open ${item.title}`
        }
      >
        <ProtectedMediaFrame
          src={previewImage}
          alt={item.altText}
          title={item.title}
          watermarkLabel={watermarkLabel}
          watermarkEnabled={item.watermarkEnabled}
          motion="interactive"
          onProtectionNotice={onProtectionNotice}
          showCornerMark={false}
          className={`w-full h-full ${aspectClass}`}
        />

        {/* Top subtle theme-tinted format indicator (no outline) */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 theme-section-overlay clp-mono !text-[11px] font-medium"
            style={{
              borderRadius: 'var(--radius-control)',
            }}
          >
            {item.mediaType === 'storybook' && <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />}
            {item.mediaType === 'video' && <Film className="w-3.5 h-3.5" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />}
            {item.mediaType === 'audio' && <Headphones className="w-3.5 h-3.5" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />}
            {item.mediaType === 'livestream' && <Radio className="w-3.5 h-3.5" style={{ color: 'var(--overlay-icon-color)' }} aria-hidden="true" />}
            <span>
              {item.mediaType === 'storybook' && pageCount > 0
                ? `${pageCount} Plates`
                : MEDIA_TYPE_LABELS[item.mediaType]}
            </span>
          </span>

          {item.isLiveNow && (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 clp-mono !text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              Live
            </span>
          )}
        </div>

        {/* Full-Width Flush-Bottom 20%-Tinted Theme Overlay (No Outline) */}
        <div className="absolute inset-x-0 bottom-0 w-full px-4 py-3.5 sm:px-5 sm:py-4 theme-section-overlay">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-0.5">
              {eyebrowParts.length > 0 && (
                <div
                  className="clp-eyebrow !text-[11px] truncate"
                  style={{
                    color: 'var(--overlay-eyebrow)',
                  }}
                >
                  {eyebrowParts.join(' · ')}
                </div>
              )}
              <h3
                className="clp-h3 truncate"
                style={{
                  color: 'var(--overlay-text)',
                }}
              >
                {item.title}
              </h3>
              {displayAuthor && (
                <p
                  className="clp-muted !text-[13px] truncate"
                  style={{
                    color: 'var(--overlay-description-themed)',
                  }}
                >
                  {displayAuthor}
                </p>
              )}
            </div>

            <span
              aria-hidden="true"
              className="w-9 h-9 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              style={{
                backgroundColor: 'var(--overlay-icon-bg)',
                color: 'var(--overlay-icon-color)',
                borderRadius: 'var(--radius-icon)',
              }}
            >
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
        </div>
      </button>

      {/* Quick Audio Play Overlay Button */}
      {item.mediaType === 'audio' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (audio.activeTrack?.id === item.id) {
              audio.togglePlay();
            } else {
              audio.playTrack(item);
            }
          }}
          aria-label={isAudioPlaying ? `Pause ${item.title}` : `Play ${item.title}`}
          className="absolute top-3 right-3 z-10 min-w-[44px] min-h-[44px] flex items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
            borderRadius: 'var(--radius-icon)',
          }}
        >
          {isAudioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>
      )}
    </article>
  );
}
