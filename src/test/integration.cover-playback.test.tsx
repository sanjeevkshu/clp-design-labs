import fs from 'node:fs';
import path from 'node:path';
import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CoverMediaBackdrop, CoverPlaybackControls } from '../components/CoverMediaStage';
import { HomePortalFlow } from '../components/HomePortalFlow';
import { ThemeProvider } from '../context/ThemeContext';
import { AudioPlayerProvider } from '../context/AudioContext';
import type { MediaItem, StudioSettings } from '../types/media';

const STUDIO_SETTINGS: StudioSettings = {
  studioName: 'CLP Design Labs',
  artistName: 'CLP Design Labs',
  watermarkLabel: '© CLP Design Labs',
  defaultThemeId: 'ocean',
  updatedBy: 'test',
};

const VIDEO_COVER: MediaItem = {
  id: 'drive_1VideoCoverId12345',
  title: 'Cover Poster — Domain · Videos & Live',
  mediaType: 'video',
  mediaUrl: 'https://drive.google.com/file/d/1VideoCoverId12345/preview',
  thumbnailUrl: 'https://drive.google.com/thumbnail?id=1VideoCoverId12345&sz=w1600',
  embedProvider: 'google_drive',
  externalId: '1VideoCoverId12345',
  altText: 'Videos cover preview clip',
  tags: ['cover-poster', 'cover-scope:domain:videos', 'cover-format:mp4'],
  rightsNotice: '© CLP Design Labs',
  watermarkEnabled: true,
  isLiveNow: false,
  status: 'approved',
  authorId: 'clp_drive_sync_bot',
  authorName: 'Unknown',
};

const AUDIO_COVER: MediaItem = {
  id: 'drive_1AudioCoverId12345',
  title: 'Cover Poster — Domain · Audio',
  mediaType: 'audio',
  mediaUrl: 'https://drive.google.com/file/d/1AudioCoverId12345/preview',
  thumbnailUrl: 'https://drive.google.com/thumbnail?id=1AudioCoverId12345&sz=w1600',
  embedProvider: 'google_drive',
  externalId: '1AudioCoverId12345',
  altText: 'Audio cover signature clip',
  tags: ['cover-poster', 'cover-scope:domain:audios', 'cover-format:m4a'],
  rightsNotice: '© CLP Design Labs',
  watermarkEnabled: true,
  isLiveNow: false,
  status: 'approved',
  authorId: 'clp_drive_sync_bot',
  authorName: 'Unknown',
};

function VideoCoverHarness() {
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  return (
    <div className="relative w-full h-[600px]">
      <CoverMediaBackdrop
        src="https://drive.google.com/thumbnail?id=posterImg&sz=w1600"
        alt="Videos poster image"
        title="Videos & Live"
        watermarkLabel="© CLP Design Labs"
        videoCover={VIDEO_COVER}
        isVideoPlaying={playing}
        isVideoMuted={muted}
        onVideoPlayingChange={setPlaying}
        onProtectionNotice={vi.fn()}
      />
      <CoverPlaybackControls
        kind="video"
        label="Videos & Live"
        isPlaying={playing}
        isMuted={muted}
        onTogglePlay={() => setPlaying((p) => !p)}
        onToggleMute={() => setMuted((m) => !m)}
      />
    </div>
  );
}

function AudioCoverHarness() {
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  return (
    <div className="relative w-full h-[600px]">
      <CoverMediaBackdrop
        src="https://drive.google.com/thumbnail?id=audioPosterImg&sz=w1600"
        alt="Audio poster image"
        title="Audio"
        watermarkLabel="© CLP Design Labs"
        audioCover={AUDIO_COVER}
        isAudioPlaying={playing}
        isAudioMuted={muted}
        onAudioPlayingChange={setPlaying}
        onProtectionNotice={vi.fn()}
      />
      <CoverPlaybackControls
        kind="audio"
        label="Audio"
        isPlaying={playing}
        isMuted={muted}
        onTogglePlay={() => setPlaying((p) => !p)}
        onToggleMute={() => setMuted((m) => !m)}
      />
    </div>
  );
}

describe('Integration — Strict In-Place Cover Video & Audio Playback', () => {
  it('plays cover video strictly in-place (zero modals/iframes) and restores poster on completion and on Stop', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(<VideoCoverHarness />);

    // Poster-first default: no <video>, no <iframe>
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();

    // Start video in-place
    fireEvent.click(screen.getByRole('button', { name: /play videos & live video/i }));
    const videoEl = container.querySelector('video');
    expect(videoEl).not.toBeNull();
    expect(videoEl?.getAttribute('src')).toBe('/api/drive-media/1VideoCoverId12345?ext=mp4');
    expect(container.querySelector('iframe')).toBeNull();

    // Video completion restores poster immediately
    fireEvent.ended(videoEl!);
    expect(container.querySelector('video')).toBeNull();
    expect(screen.getByRole('button', { name: /play videos & live video/i })).toBeInTheDocument();

    // Play again then click Stop — immediately restores poster
    fireEvent.click(screen.getByRole('button', { name: /play videos & live video/i }));
    expect(container.querySelector('video')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /stop videos & live video/i }));
    expect(container.querySelector('video')).toBeNull();

    playSpy.mockRestore();
  });

  it('plays cover audio strictly in-place via hidden <audio> (zero floating containers/iframes) and resets on completion or Stop', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(<AudioCoverHarness />);

    expect(container.querySelector('audio')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /play audio audio/i }));
    const audioEl = container.querySelector('audio');
    expect(audioEl).not.toBeNull();
    expect(audioEl?.getAttribute('src')).toBe('/api/drive-media/1AudioCoverId12345?ext=m4a');
    expect(container.querySelector('iframe')).toBeNull();

    // Completion flips back to Play cleanly
    fireEvent.ended(audioEl!);
    expect(container.querySelector('audio')).toBeNull();

    // Play again then Stop cleanly unmounts <audio>
    fireEvent.click(screen.getByRole('button', { name: /play audio audio/i }));
    expect(container.querySelector('audio')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /stop audio audio/i }));
    expect(container.querySelector('audio')).toBeNull();

    playSpy.mockRestore();
  });

  it('activates in-place playback immediately when clicking Play on Home Videos and Audio domain cards even before IntersectionObserver updates activeSlide', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(
      <ThemeProvider>
        <AudioPlayerProvider>
          <HomePortalFlow
            items={[]}
            coverPosters={[VIDEO_COVER, AUDIO_COVER]}
            collections={[]}
            studioSettings={STUDIO_SETTINGS}
            isSignedIn={false}
            onEnterDomain={vi.fn()}
            onEnterCategory={vi.fn()}
            onEnterDetail={vi.fn()}
            onEnterCollaborate={vi.fn()}
            onProtectionNotice={vi.fn()}
          />
        </AudioPlayerProvider>
      </ThemeProvider>
    );

    // activeSlide starts at 0 (Home opening); clicking Play on Videos (slide 3) must immediately mount <video>
    fireEvent.click(screen.getByRole('button', { name: /play videos & live video/i }));
    const videoEl = container.querySelector('video');
    expect(videoEl).not.toBeNull();
    expect(videoEl?.getAttribute('src')).toBe('/api/drive-media/1VideoCoverId12345?ext=mp4');

    // Clicking Play on Audio (slide 4) stops Videos and immediately mounts <audio>
    fireEvent.click(screen.getByRole('button', { name: /play audio audio/i }));
    expect(container.querySelector('video')).toBeNull();
    const audioEl = container.querySelector('audio');
    expect(audioEl).not.toBeNull();
    expect(audioEl?.getAttribute('src')).toBe('/api/drive-media/1AudioCoverId12345?ext=m4a');

    playSpy.mockRestore();
  });

  it('ships Vercel serverless media streaming route and fixed-width desktop header theme selector', () => {
    const root = process.cwd();
    const vercelConfig = fs.readFileSync(path.join(root, 'vercel.json'), 'utf8');
    const apiHandler = fs.readFileSync(
      path.join(root, 'api', 'drive-media', '[fileId].ts'),
      'utf8'
    );
    const appSource = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');

    expect(vercelConfig).toContain('/((?!api/).*)');
    expect(apiHandler).toContain('DRIVE_FILE_ID_PATTERN');
    expect(apiHandler).toContain('isAllowedGoogleMediaHost');
    expect(apiHandler).toContain('Accept-Ranges');
    expect(appSource).toContain('w-[40px] lg:w-[168px]');
  });
});
