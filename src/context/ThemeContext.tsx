import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ThemeId } from '../types/media';

interface ThemeContextValue {
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
  isDark: boolean;
  setIsDark: (val: boolean) => void;
  toggleDark: () => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
  largePoetryText: boolean;
  setLargePoetryText: (val: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY_THEME = 'atelier_folio_theme_v1';
const STORAGE_KEY_DARK = 'atelier_folio_dark_v1';
const STORAGE_KEY_REDUCED = 'atelier_folio_reduced_motion_v1';
const STORAGE_KEY_POETRY_SCALE = 'atelier_folio_large_poetry_v1';

const VALID_THEMES: ThemeId[] = [
  'ocean',
  'forest',
  'terracotta',
  'dusk',
  'mono',
  'modern-gallery',
  'ember-hearth',
];

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  'aquatic-drift': 'ocean',
  'botanical-sketchbook': 'forest',
  'warm-atelier': 'terracotta',
  'midnight-studio': 'mono',
};

export function normalizeThemeId(raw: string | null | undefined): ThemeId {
  if (!raw) return 'ocean';
  if (VALID_THEMES.includes(raw as ThemeId)) return raw as ThemeId;
  if (raw in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[raw];
  return 'ocean';
}

function applyRootThemeAttributes(themeId: ThemeId, isDark: boolean, reducedMotion: boolean) {
  const root = document.documentElement;
  root.setAttribute('data-theme', themeId);
  root.setAttribute('data-mode', isDark ? 'dark' : 'light');
  root.classList.toggle('dark', isDark);
  root.classList.toggle('reduced-motion', reducedMotion);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    return normalizeThemeId(saved);
  });

  const [isDark, setIsDarkState] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_DARK);
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_KEY_REDUCED);
    if (saved !== null) return saved === 'true';
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  const [largePoetryText, setLargePoetryTextState] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEY_POETRY_SCALE) === 'true';
  });

  useEffect(() => {
    applyRootThemeAttributes(themeId, isDark, reducedMotion);
    localStorage.setItem(STORAGE_KEY_THEME, themeId);
    localStorage.setItem(STORAGE_KEY_DARK, String(isDark));
    localStorage.setItem(STORAGE_KEY_REDUCED, String(reducedMotion));
    localStorage.setItem(STORAGE_KEY_POETRY_SCALE, String(largePoetryText));
  }, [themeId, isDark, reducedMotion, largePoetryText]);

  const setThemeId = (id: ThemeId) => {
    const normalized = normalizeThemeId(id);
    document.documentElement.setAttribute('data-theme', normalized);
    setThemeIdState(normalized);
  };

  const setIsDark = (val: boolean) => {
    document.documentElement.classList.toggle('dark', val);
    document.documentElement.setAttribute('data-mode', val ? 'dark' : 'light');
    setIsDarkState(val);
  };

  const toggleDark = () => {
    setIsDarkState((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      document.documentElement.setAttribute('data-mode', next ? 'dark' : 'light');
      return next;
    });
  };

  const setReducedMotion = (val: boolean) => setReducedMotionState(val);
  const setLargePoetryText = (val: boolean) => setLargePoetryTextState(val);

  return (
    <ThemeContext.Provider
      value={{
        themeId,
        setThemeId,
        isDark,
        setIsDark,
        toggleDark,
        reducedMotion,
        setReducedMotion,
        largePoetryText,
        setLargePoetryText,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
