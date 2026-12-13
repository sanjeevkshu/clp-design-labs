import React from 'react';
import { Maximize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useAudioPlayer } from '../context/AudioContext';
import { isCoverPosterItem } from '../lib/coverResolver';

interface MiniAudioPlayerProps {
  onExpandTrack: (trackId: string) => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MiniAudioPlayer({ onExpandTrack }: MiniAudioPlayerProps) {
  const {
    activeTrack,
    isPlaying,
    currentTime,
    duration,
    isMuted,
    togglePlay,
    toggleMute,
    closePlayer,
  } = useAudioPlayer();

  if (!activeTrack || isCoverPosterItem(activeTrack)) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      role="region"
      aria-label="Audio playback controls"
      className="fixed left-3 right-3 bottom-[74px] sm:left-auto sm:right-6 sm:bottom-6 sm:w-[360px] z-40 border shadow-lg overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
        borderRadius: 'var(--radius-card)',
      }}
    >
      {/* Progress hairline */}
      <div className="h-0.5 w-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
        <div
          className="h-full transition-all duration-200"
          style={{ width: `${progress}%`, backgroundColor: 'var(--accent)' }}
        />
      </div>

      <div className="px-3.5 py-2.5 flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause audio clip' : 'Play audio clip'}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
            borderRadius: 'var(--radius-icon)',
          }}
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold truncate" style={{ color: 'var(--clp-ink)' }}>
            {activeTrack.title}
          </div>
          <div className="clp-mono !text-[11px]" style={{ color: 'var(--clp-muted)' }}>
            {formatClock(currentTime)} / {formatClock(duration || 160)}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer hover:opacity-75"
            style={{ color: 'var(--text-secondary)', borderRadius: 'var(--radius-control)' }}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => onExpandTrack(activeTrack.id)}
            aria-label="Open full audio player and poetry drawer"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer hover:opacity-75"
            style={{ color: 'var(--text-secondary)', borderRadius: 'var(--radius-control)' }}
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={closePlayer}
            aria-label="Close audio player"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer hover:opacity-75"
            style={{ color: 'var(--text-muted)', borderRadius: 'var(--radius-control)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
