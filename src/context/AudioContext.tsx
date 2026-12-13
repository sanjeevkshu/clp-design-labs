import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types/media';
import { buildDriveDirectStreamUrl } from '../lib/drive';

interface AudioContextValue {
  activeTrack: MediaItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  isMuted: boolean;
  isSynthesized: boolean;
  hasPlaybackError: boolean;
  playTrack: (item: MediaItem) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  setRate: (rate: number) => void;
  toggleMute: () => void;
  closePlayer: () => void;
}

const AudioPlayerContext = createContext<AudioContextValue | null>(null);

const SYNTH_DURATION_SECONDS = 160; // 2:40 ambient poetic nocturne

export function AudioPlayerProvider({ children }: { children: React.ReactNode }) {
  const [activeTrack, setActiveTrack] = useState<MediaItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [hasPlaybackError, setHasPlaybackError] = useState(false);

  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const synthGainRef = useRef<GainNode | null>(null);
  const synthNodesRef = useRef<AudioNode[]>([]);
  const synthTimerRef = useRef<number | null>(null);

  const isSynthesized = Boolean(activeTrack?.mediaUrl.startsWith('studio-soundscape://'));

  const stopSynth = useCallback(() => {
    if (synthTimerRef.current !== null) {
      window.clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    for (const node of synthNodesRef.current) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore cleanup race
      }
    }
    synthNodesRef.current = [];
    if (synthCtxRef.current && synthCtxRef.current.state !== 'closed') {
      void synthCtxRef.current.close();
      synthCtxRef.current = null;
    }
    synthGainRef.current = null;
  }, []);

  const startSynth = useCallback(
    (muted: boolean) => {
      stopSynth();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.08;
      masterGain.connect(ctx.destination);

      // Warm minor-ninth ambient chord pad + soft rain filter noise
      const freqs = [146.83, 220.0, 261.63, 329.63]; // D3, A3, C4, E4
      const nodes: AudioNode[] = [masterGain];

      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        oscGain.gain.value = 0.2 / (i + 1);
        osc.connect(oscGain);
        oscGain.connect(masterGain);
        osc.start();
        nodes.push(osc, oscGain);
      });

      // Gentle filtered rain texture
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.07;

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(masterGain);
      whiteNoise.start();
      nodes.push(whiteNoise, filter, noiseGain);

      synthCtxRef.current = ctx;
      synthGainRef.current = masterGain;
      synthNodesRef.current = nodes;

      synthTimerRef.current = window.setInterval(() => {
        setCurrentTime((prev) => {
          const next = prev + 0.5;
          if (next >= SYNTH_DURATION_SECONDS) {
            return 0;
          }
          return next;
        });
      }, 500);
    },
    [stopSynth]
  );

  useEffect(() => {
    if (synthGainRef.current) {
      synthGainRef.current.gain.value = isMuted ? 0 : 0.08;
    }
    if (htmlAudioRef.current) {
      htmlAudioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    if (htmlAudioRef.current) {
      htmlAudioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    return () => {
      stopSynth();
    };
  }, [stopSynth]);

  const playTrack = useCallback(
    (item: MediaItem) => {
      stopSynth();
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
      }
      setActiveTrack(item);
      setCurrentTime(0);
      setHasPlaybackError(false);

      if (item.mediaUrl.startsWith('studio-soundscape://')) {
        setDuration(SYNTH_DURATION_SECONDS);
        setIsPlaying(true);
        startSynth(isMuted);
      } else {
        setDuration(0);
        setIsPlaying(true);
        const playableSrc =
          item.embedProvider === 'google_drive'
            ? buildDriveDirectStreamUrl(item.externalId || item.mediaUrl) || item.mediaUrl
            : item.mediaUrl;
        const el = htmlAudioRef.current;
        if (el) {
          el.src = playableSrc;
          el.playbackRate = playbackRate;
          el.muted = isMuted;
          el.load();
          void el.play().catch((err) => {
            setIsPlaying(false);
            if (err && typeof err === 'object' && 'name' in err && err.name === 'NotSupportedError') {
              setHasPlaybackError(true);
            }
          });
        }
      }
    },
    [isMuted, playbackRate, startSynth, stopSynth]
  );

  const togglePlay = useCallback(() => {
    if (!activeTrack) return;
    if (isSynthesized) {
      if (isPlaying) {
        stopSynth();
        setIsPlaying(false);
      } else {
        startSynth(isMuted);
        setIsPlaying(true);
      }
      return;
    }
    const audio = htmlAudioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      void audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  }, [activeTrack, isMuted, isPlaying, isSynthesized, startSynth, stopSynth]);

  const seek = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(seconds, duration || seconds));
      setCurrentTime(clamped);
      if (!isSynthesized && htmlAudioRef.current) {
        htmlAudioRef.current.currentTime = clamped;
      }
    },
    [duration, isSynthesized]
  );

  const setRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const closePlayer = useCallback(() => {
    stopSynth();
    if (htmlAudioRef.current) {
      htmlAudioRef.current.pause();
      htmlAudioRef.current.removeAttribute('src');
    }
    setActiveTrack(null);
    setIsPlaying(false);
    setHasPlaybackError(false);
    setCurrentTime(0);
    setDuration(0);
  }, [stopSynth]);

  return (
    <AudioPlayerContext.Provider
      value={{
        activeTrack,
        isPlaying,
        currentTime,
        duration,
        playbackRate,
        isMuted,
        isSynthesized,
        hasPlaybackError,
        playTrack,
        togglePlay,
        seek,
        setRate,
        toggleMute,
        closePlayer,
      }}
    >
      {children}
      <audio
        ref={htmlAudioRef}
        controlsList="nodownload"
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setHasPlaybackError(true);
        }}
        className="hidden"
      />
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer(): AudioContextValue {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) throw new Error('useAudioPlayer must be used within AudioPlayerProvider');
  return ctx;
}
