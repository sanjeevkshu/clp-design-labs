import React, { useEffect, useState } from 'react';
import { ClpLogo } from './ClpLogo';

export const BRAND_NAME = 'CLP Design Labs';
export const BRAND_TAGLINE = 'Rooted in Nature. Crafted for Humans.';

/**
 * Matches lower/compact viewports (< 640px) via MediaQueryList so we mount only
 * the active SVG variant instead of hiding duplicates with `display: none`
 * (which can break SVG `url(#clp-leaf-grad)` / `url(#clp-nib-mask)` resolution).
 */
function useIsLowerViewport(): boolean {
  const [isCompact, setIsCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 639px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (event: MediaQueryListEvent) => setIsCompact(event.matches);
    setIsCompact(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  return isCompact;
}

interface BrandLogoProps {
  /**
   * - `short` (Header): Always renders the Standalone Icon Mark across all viewports.
   * - `full` (Footer): Renders the Full Horizontal Lockup on standard/wide viewports
   *   and automatically adapts to the Standalone Icon Mark on lower viewports (< 640px).
   */
  variant?: 'short' | 'full';
  className?: string;
}

export function BrandLogo({ variant = 'short', className = '' }: BrandLogoProps) {
  const isLowerViewport = useIsLowerViewport();

  if (variant === 'short') {
    return (
      <span
        className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 select-none ${className}`}
      >
        <ClpLogo
          variant="icon"
          className="h-9 w-9 sm:h-11 sm:w-11 transition-transform duration-200 hover:scale-[1.04]"
        />
      </span>
    );
  }

  return (
    <span className={`inline-flex flex-col items-start text-left max-w-full select-none ${className}`}>
      {isLowerViewport ? (
        <ClpLogo variant="icon" className="h-12 w-12 max-w-full" />
      ) : (
        <ClpLogo variant="lockup" className="h-12 sm:h-14 w-auto max-w-full" />
      )}
      <span
        className="clp-lead !text-sm sm:!text-[15px] mt-1"
        style={{ color: 'var(--clp-muted)' }}
      >
        {BRAND_TAGLINE}
      </span>
    </span>
  );
}
