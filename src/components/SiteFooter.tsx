import React, { useMemo } from 'react';
import { ArrowUp } from 'lucide-react';
import {
  DOMAIN_CONFIGS,
  getAdvisedCategories,
  type MediaDomain,
} from '../data/journeyCatalog';
import type { MediaCollection, MediaItem, StudioSettings } from '../types/media';
import { BRAND_NAME, BrandLogo } from './BrandLogo';

interface SiteFooterProps {
  items: MediaItem[];
  collections: MediaCollection[];
  studioSettings: StudioSettings;
  isSignedIn: boolean;
  onGoHome: () => void;
  onEnterDomain: (domain: MediaDomain) => void;
  onEnterCategory: (domain: MediaDomain, categoryId: string) => void;
  onEnterCollaborate: () => void;
  onOpenContribute: () => void;
  className?: string;
}

/**
 * Clean, Uncluttered Multi-Column Editorial Footer for CLP Design Labs:
 * - Redesigned artistic footer logo + human tagline ("Pure Human Craft.")
 * - 5 synced Home journey columns (Imagery, Story Books, Videos & Live, Audio, Collaborate)
 * - Short, intuitive category sub-links with zero noisy counters or redundant controls
 */
export function SiteFooter({
  items,
  collections,
  isSignedIn,
  onGoHome,
  onEnterDomain,
  onEnterCategory,
  onEnterCollaborate,
  onOpenContribute,
  className = '',
}: SiteFooterProps) {
  const journeyColumns = useMemo(
    () =>
      DOMAIN_CONFIGS.map((domain) => {
        const allCats = getAdvisedCategories(domain.id, items, collections);
        // Keep each column balanced and serene: core advised categories + full domain link
        const coreIds = new Set([
          'original-creations',
          'external-artists',
          'poetic-editions',
          'live-salons',
          'all-works',
        ]);
        const primary = allCats.filter((c) => coreIds.has(c.id)).slice(0, 4);
        return { domain, categories: primary };
      }),
    [collections, items]
  );

  return (
    <footer
      aria-label="Site directory"
      className={`w-full max-w-full overflow-x-clip border-t ${className}`}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-24 sm:py-14">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
          {/* Brand Column: Artistic Emblem + SVG Wordmark + Human Craft Tagline */}
          <div className="xl:col-span-4 min-w-0 space-y-3">
            <button
              type="button"
              onClick={onGoHome}
              className="text-left max-w-full cursor-pointer"
              aria-label={`Return to ${BRAND_NAME} Home`}
            >
              <BrandLogo variant="full" />
            </button>
            <p
              className="clp-muted !text-[13px] max-w-[36ch]"
              style={{ color: 'var(--clp-muted)' }}
            >
              Original graphics, story books, studio films, and poetry — preserved with digital rights protection.
            </p>
          </div>

          {/* 5 Synced Home Journey Columns */}
          <nav
            aria-label="Exhibition journeys"
            className="xl:col-span-8 min-w-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 sm:gap-x-6 gap-y-8"
          >
            {journeyColumns.map(({ domain, categories }) => (
              <div key={domain.id} className="space-y-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onEnterDomain(domain.id)}
                  className="clp-interactive-heading text-left text-sm font-semibold tracking-tight leading-snug cursor-pointer hover:underline underline-offset-4 block max-w-full break-words"
                >
                  {domain.label}
                </button>

                <ul className="space-y-1.5">
                  {categories.map((cat) => (
                    <li key={cat.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onEnterCategory(domain.id, cat.id)}
                        className="clp-interactive-text text-left text-xs sm:text-[13px] font-normal leading-snug py-0.5 cursor-pointer hover:underline underline-offset-4 block max-w-full break-words"
                      >
                        {cat.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {/* Collaborate Column */}
            <div className="space-y-3 min-w-0">
              <button
                type="button"
                onClick={onEnterCollaborate}
                className="clp-interactive-heading text-left text-sm font-semibold tracking-tight leading-snug cursor-pointer hover:underline underline-offset-4 block max-w-full break-words"
              >
                Collaborate
              </button>

              <ul className="space-y-1.5">
                <li className="min-w-0">
                  <button
                    type="button"
                    onClick={onEnterCollaborate}
                    className="clp-interactive-text text-left text-xs sm:text-[13px] font-normal leading-snug py-0.5 cursor-pointer hover:underline underline-offset-4 block max-w-full break-words"
                  >
                    Studio Desk
                  </button>
                </li>
                <li className="min-w-0">
                  <button
                    type="button"
                    onClick={onOpenContribute}
                    className="clp-link !text-xs sm:!text-[13px] text-left leading-snug py-0.5 cursor-pointer block max-w-full break-words"
                    style={{ color: 'var(--clp-text-accent)' }}
                  >
                    {isSignedIn ? 'Upload Work' : 'Sign In'}
                  </button>
                </li>
                <li className="min-w-0">
                  <button
                    type="button"
                    onClick={onEnterCollaborate}
                    className="clp-interactive-text text-left text-xs sm:text-[13px] font-normal leading-snug py-0.5 cursor-pointer hover:underline underline-offset-4 block max-w-full break-words"
                  >
                    Drive Sync
                  </button>
                </li>
                <li className="min-w-0">
                  <button
                    type="button"
                    onClick={onGoHome}
                    className="clp-interactive-text text-left text-xs sm:text-[13px] font-normal leading-snug py-0.5 cursor-pointer hover:underline underline-offset-4 block max-w-full break-words"
                  >
                    Home
                  </button>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        {/* Quiet Single-Line Colophon */}
        <div
          className="mt-10 pt-5 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 clp-muted !text-xs"
          style={{
            borderColor: 'var(--border-hairline)',
            color: 'var(--clp-muted)',
          }}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>© {new Date().getFullYear()} {BRAND_NAME}</span>
            <span aria-hidden="true">·</span>
            <span className="clp-mono !text-[11px]" style={{ color: 'var(--clp-muted)' }}>
              Rights Protected
            </span>
          </div>

          <button
            type="button"
            onClick={onGoHome}
            className="clp-link !text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{ color: 'var(--clp-text-accent)' }}
          >
            <span>Top</span>
            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}
