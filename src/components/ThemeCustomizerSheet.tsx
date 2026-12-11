import React, { useEffect } from 'react';
import { Check, Moon, Sun, X } from 'lucide-react';
import { THEME_PACKS } from '../data/themes';
import { useTheme } from '../context/ThemeContext';

interface ThemeCustomizerSheetProps {
  open: boolean;
  onClose: () => void;
}

export function ThemeCustomizerSheet({ open, onClose }: ThemeCustomizerSheetProps) {
  const {
    themeId,
    setThemeId,
    isDark,
    setIsDark,
    reducedMotion,
    setReducedMotion,
    largePoetryText,
    setLargePoetryText,
  } = useTheme();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full sm:w-[420px] sm:h-full max-h-[88dvh] sm:max-h-none flex flex-col border-t sm:border-t-0 sm:border-l overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
          borderTopLeftRadius: 'var(--radius-sheet)',
          borderTopRightRadius: 'var(--radius-sheet)',
        }}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <div
            className="w-10 h-1.5 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2
              id="theme-sheet-title"
              className="clp-h2 !text-xl"
              style={{ color: 'var(--clp-ink)' }}
            >
              Design Language &amp; Accessibility
            </h2>
            <p className="clp-muted !text-xs mt-0.5" style={{ color: 'var(--clp-muted)' }}>
              Customize palette tokens, typography, and reading comfort
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close appearance settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer transition-colors hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Light / Dark Mode Switch */}
          <section aria-labelledby="mode-heading">
            <h3 id="mode-heading" className="clp-eyebrow mb-3">
              Color Mode
            </h3>
            <div
              className="grid grid-cols-2 gap-2 p-1 border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <button
                type="button"
                onClick={() => setIsDark(false)}
                aria-pressed={!isDark}
                className="min-h-[44px] flex items-center justify-center gap-2 text-sm font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: !isDark ? 'var(--bg-elevated)' : 'transparent',
                  color: !isDark ? 'var(--text-primary)' : 'var(--text-muted)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <Sun className="w-4 h-4" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setIsDark(true)}
                aria-pressed={isDark}
                className="min-h-[44px] flex items-center justify-center gap-2 text-sm font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: isDark ? 'var(--bg-elevated)' : 'transparent',
                  color: isDark ? 'var(--text-primary)' : 'var(--text-muted)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <Moon className="w-4 h-4" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          {/* Unified Theme Packs */}
          <section aria-labelledby="theme-packs-heading">
            <h3 id="theme-packs-heading" className="clp-eyebrow mb-3">
              Theme Packs &amp; Token Languages
            </h3>
            <div className="space-y-3">
              {THEME_PACKS.map((pack) => {
                const selected = pack.id === themeId;
                const swatches = isDark ? pack.darkSwatches : pack.lightSwatches;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setThemeId(pack.id)}
                    aria-pressed={selected}
                    className="w-full text-left p-4 border cursor-pointer transition-colors min-h-[44px]"
                    style={{
                      backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                      color: 'var(--clp-ink)',
                      borderRadius: 'var(--radius-card)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="clp-h3 !text-base"
                            style={{ color: 'var(--clp-ink)' }}
                          >
                            {pack.name}
                          </span>
                          {selected && (
                            <Check className="w-4 h-4" style={{ color: 'var(--clp-text-accent)' }} aria-hidden="true" />
                          )}
                        </div>
                        <p className="clp-muted !text-xs mt-1" style={{ color: 'var(--clp-muted)' }}>
                          {pack.subtitle}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 pt-0.5" aria-hidden="true">
                        {swatches.map((hex, idx) => (
                          <span
                            key={`${pack.id}-${idx}`}
                            className="w-4 h-4 rounded-full border"
                            style={{
                              backgroundColor: hex,
                              borderColor: 'var(--border-strong)',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <div
                      className="mt-2.5 pt-2.5 border-t clp-mono !text-[11px] flex flex-wrap gap-x-2 gap-y-0.5"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--clp-muted)' }}
                    >
                      <span>{pack.typographyNote}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pack.radiusNote}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accessibility Controls */}
          <section aria-labelledby="a11y-heading" className="space-y-3">
            <h3 id="a11y-heading" className="clp-eyebrow">
              Reading &amp; Motion Accessibility (WCAG AA)
            </h3>

            <label
              className="flex items-center justify-between gap-4 p-3.5 border cursor-pointer min-h-[52px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <div>
                <div className="text-sm font-medium">Larger Poetry Typography</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Increases verse size and line spacing in the reading drawer
                </div>
              </div>
              <input
                type="checkbox"
                checked={largePoetryText}
                onChange={(e) => setLargePoetryText(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent)] cursor-pointer shrink-0"
              />
            </label>

            <label
              className="flex items-center justify-between gap-4 p-3.5 border cursor-pointer min-h-[52px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              <div>
                <div className="text-sm font-medium">Reduce Motion</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Disables slide and scale transitions across views
                </div>
              </div>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent)] cursor-pointer shrink-0"
              />
            </label>
          </section>
        </div>

        <div
          className="px-6 py-4 border-t pb-safe"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] text-sm font-medium cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
