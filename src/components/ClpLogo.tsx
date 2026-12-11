import React from 'react';

export type ClpLogoVariant = 'lockup' | 'icon';

export interface ClpLogoProps {
  /**
   * - `lockup`: Full Horizontal Lockup (`viewBox="0 0 460 120"`) with emblem + wordmark
   * - `icon`: Standalone Icon Mark (`viewBox="0 0 120 120"`) with emblem only
   */
  variant?: ClpLogoVariant;
  className?: string;
}

const LOGO_FONT_FAMILY =
  "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif";

/**
 * Theme-Adaptive CLP Design Labs SVG Logo
 * Preserves the exact unaltered paths, #clp-leaf-grad linearGradient, and
 * transparent #clp-nib-mask pen-nib cutout across both variants, inheriting
 * --clp-primary, --clp-accent, --clp-splash, --clp-ink, and --clp-muted live
 * from :root / [data-theme] / .dark in src/index.css.
 */
export function ClpLogo({ variant = 'lockup', className }: ClpLogoProps) {
  if (variant === 'icon') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 120 120"
        role="img"
        aria-label="CLP Design Labs — Rooted in Nature. Crafted for Humans."
        className={className ?? 'h-10 w-10'}
        style={{ fontFamily: LOGO_FONT_FAMILY }}
      >
        <defs>
          <linearGradient id="clp-leaf-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--clp-accent)" />
            <stop offset="100%" stopColor="var(--clp-splash)" />
          </linearGradient>
          <mask id="clp-nib-mask">
            <rect x="0" y="0" width="120" height="120" fill="#ffffff" />
            <path
              d="M 54 86 Q 66 62, 78 40"
              stroke="#000000"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="67" cy="60" r="3.4" fill="#000000" />
          </mask>
        </defs>
        {/* Emblem */}
        <circle cx="68" cy="54" r="40" fill="var(--clp-splash)" opacity="0.14" />
        <path
          d="M 78 24 C 46 14, 18 36, 22 68 C 26 96, 56 106, 84 94"
          stroke="var(--clp-primary)"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 54 86 C 42 64, 54 40, 84 32 C 82 62, 70 80, 54 86 Z"
          fill="url(#clp-leaf-grad)"
          mask="url(#clp-nib-mask)"
        />
        <circle cx="46" cy="44" r="6.5" fill="var(--clp-splash)" />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 460 120"
      role="img"
      aria-label="CLP Design Labs — Rooted in Nature. Crafted for Humans."
      className={className ?? 'h-10 w-auto'}
      style={{ fontFamily: LOGO_FONT_FAMILY }}
    >
      <defs>
        <linearGradient id="clp-leaf-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--clp-accent)" />
          <stop offset="100%" stopColor="var(--clp-splash)" />
        </linearGradient>
        <mask id="clp-nib-mask">
          <rect x="0" y="0" width="120" height="120" fill="#ffffff" />
          <path
            d="M 54 86 Q 66 62, 78 40"
            stroke="#000000"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="67" cy="60" r="3.4" fill="#000000" />
        </mask>
      </defs>
      {/* Emblem */}
      <circle cx="68" cy="54" r="40" fill="var(--clp-splash)" opacity="0.14" />
      <path
        d="M 78 24 C 46 14, 18 36, 22 68 C 26 96, 56 106, 84 94"
        stroke="var(--clp-primary)"
        strokeWidth="6.5"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M 54 86 C 42 64, 54 40, 84 32 C 82 62, 70 80, 54 86 Z"
        fill="url(#clp-leaf-grad)"
        mask="url(#clp-nib-mask)"
      />
      <circle cx="46" cy="44" r="6.5" fill="var(--clp-splash)" />
      {/* Wordmark */}
      <text
        x="122"
        y="64"
        fontSize="44"
        fontWeight="700"
        letterSpacing="2"
        fill="var(--clp-ink)"
      >
        CLP<tspan fill="var(--clp-splash)">.</tspan>
      </text>
      <text
        x="124"
        y="88"
        fontSize="14"
        fontWeight="600"
        letterSpacing="5.5"
        fill="var(--clp-muted)"
      >
        DESIGN LABS
      </text>
    </svg>
  );
}

export function ClpIconMark({ className = 'h-10 w-10' }: { className?: string }) {
  return <ClpLogo variant="icon" className={className} />;
}
