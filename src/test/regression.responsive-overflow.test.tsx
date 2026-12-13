import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import { AudioPlayerProvider } from '../context/AudioContext';
import { HomePortalFlow } from '../components/HomePortalFlow';
import { DomainAndCategoryView } from '../components/DomainAndCategoryView';
import { SiteFooter } from '../components/SiteFooter';
import {
  DEFAULT_STUDIO_SETTINGS,
  STARTER_COLLECTIONS,
  STARTER_MEDIA_ITEMS,
} from '../data/curatedShowcase';

const ROOT = path.resolve(__dirname, '../..');
const SRC_DIR = path.join(ROOT, 'src');

const VIEWPORTS = [
  { name: 'small-mobile', width: 320, height: 568 },
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet-sm', width: 640, height: 900 },
  { name: 'tablet-md', width: 768, height: 1024 },
  { name: 'desktop-lg', width: 1024, height: 768 },
  { name: 'desktop-xl', width: 1280, height: 800 },
  { name: 'desktop-wide', width: 1440, height: 900 },
] as const;

function mockViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    writable: true,
    value: height,
  });

  window.matchMedia = vi.fn().mockImplementation((query: string) => {
    let matches = false;
    const maxMatch = query.match(/max-width:\s*(\d+)px/);
    const minMatch = query.match(/min-width:\s*(\d+)px/);
    if (maxMatch) {
      matches = width <= Number(maxMatch[1]);
    } else if (minMatch) {
      matches = width >= Number(minMatch[1]);
    }
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
  });
}

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test') continue;
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

afterEach(() => {
  cleanup();
});

describe('Regression — Cross-Viewport Zero Horizontal Overflow', () => {
  const cssContent = fs.readFileSync(path.join(SRC_DIR, 'index.css'), 'utf8');
  const appCode = fs.readFileSync(path.join(SRC_DIR, 'App.tsx'), 'utf8');
  const homeCode = fs.readFileSync(path.join(SRC_DIR, 'components/HomePortalFlow.tsx'), 'utf8');
  const domainCode = fs.readFileSync(
    path.join(SRC_DIR, 'components/DomainAndCategoryView.tsx'),
    'utf8'
  );
  const footerCode = fs.readFileSync(path.join(SRC_DIR, 'components/SiteFooter.tsx'), 'utf8');
  const brandLogoCode = fs.readFileSync(path.join(SRC_DIR, 'components/BrandLogo.tsx'), 'utf8');

  it('locks horizontal overflow on html, body, #root, shell, and avoids 100vw / w-screen scrollbar traps', () => {
    expect(cssContent).toMatch(/html\s*\{[\s\S]*?overflow-x:\s*clip;/);
    expect(cssContent).toMatch(/body\s*\{[\s\S]*?overflow-x:\s*clip;/);
    expect(cssContent).toMatch(/#root\s*\{[\s\S]*?overflow-x:\s*clip;/);
    expect(appCode).toContain('overflow-x-clip');

    // Never use raw 100vw / w-screen on layout elements (100vw ignores vertical scrollbar width)
    for (const file of collectSourceFiles(SRC_DIR)) {
      const code = fs.readFileSync(file, 'utf8');
      expect(code, `Avoid w-screen in ${path.relative(ROOT, file)}`).not.toMatch(/\bw-screen\b/);
    }
  });

  it('pairs overflow-x-hidden with every full-viewport vertical snap scroller so CSS never promotes overflow-x to auto', () => {
    expect(homeCode).toContain('overflow-y-auto overflow-x-hidden snap-y');
    expect(domainCode).toContain('overflow-y-auto overflow-x-hidden snap-y');
  });

  it('prevents SiteFooter grid columns and BrandLogo from pushing past container bounds', () => {
    expect(footerCode).toContain('overflow-x-clip');
    expect(footerCode).not.toContain('whitespace-nowrap');
    expect(brandLogoCode).not.toMatch(/-ml-\d/);
    expect(brandLogoCode).toContain('max-w-full');
  });

  it('renders Home, Domain, Category Gallery, and Footer cleanly across all canonical viewports (320px to 1440px)', () => {
    for (const vp of VIEWPORTS) {
      mockViewport(vp.width, vp.height);

      const footer = (
        <SiteFooter
          items={STARTER_MEDIA_ITEMS}
          collections={STARTER_COLLECTIONS}
          studioSettings={DEFAULT_STUDIO_SETTINGS}
          isSignedIn={false}
          onGoHome={vi.fn()}
          onEnterDomain={vi.fn()}
          onEnterCategory={vi.fn()}
          onEnterCollaborate={vi.fn()}
          onOpenContribute={vi.fn()}
        />
      );

      // 1. Home Portal Flow + Embedded Footer
      const homeView = render(
        <ThemeProvider>
          <AudioPlayerProvider>
            <HomePortalFlow
              items={STARTER_MEDIA_ITEMS}
              collections={STARTER_COLLECTIONS}
              studioSettings={DEFAULT_STUDIO_SETTINGS}
              isSignedIn={false}
              footer={footer}
              onEnterDomain={vi.fn()}
              onEnterCategory={vi.fn()}
              onEnterDetail={vi.fn()}
              onEnterCollaborate={vi.fn()}
              onProtectionNotice={vi.fn()}
            />
          </AudioPlayerProvider>
        </ThemeProvider>
      );

      const homeScroller = homeView.container.querySelector('.snap-y');
      expect(homeScroller?.className, `Home scroller at ${vp.name}`).toContain('overflow-x-hidden');
      const homeFooter = homeView.container.querySelector('footer');
      expect(homeFooter?.className, `Footer clip at ${vp.name}`).toContain('overflow-x-clip');
      // Footer SVG lockup switches to compact icon below 640px
      const footerLogoSvg = homeFooter?.querySelector('svg');
      if (vp.width < 640) {
        expect(footerLogoSvg?.getAttribute('viewBox'), `Compact footer icon at ${vp.name}`).toBe(
          '0 0 120 120'
        );
      } else {
        expect(footerLogoSvg?.getAttribute('viewBox'), `Full footer lockup at ${vp.name}`).toBe(
          '0 0 460 120'
        );
      }
      homeView.unmount();

      // 2. Category Gallery View (filter tablist + search input + responsive card grid)
      const catView = render(
        <ThemeProvider>
          <AudioPlayerProvider>
            <DomainAndCategoryView
              mode="category"
              domain="imagery"
              categoryId="original-creations"
              allItems={STARTER_MEDIA_ITEMS}
              collections={STARTER_COLLECTIONS}
              studioSettings={DEFAULT_STUDIO_SETTINGS}
              onGoHome={vi.fn()}
              onSelectDomain={vi.fn()}
              onSelectCategory={vi.fn()}
              onSelectDetail={vi.fn()}
              onEnterCollaborate={vi.fn()}
              onProtectionNotice={vi.fn()}
            />
          </AudioPlayerProvider>
        </ThemeProvider>
      );

      const tablist = catView.container.querySelector('[role="tablist"]');
      expect(tablist?.className, `Category tablist at ${vp.name}`).toContain('min-w-0');
      expect(tablist?.className, `Category tablist scroll at ${vp.name}`).toContain(
        'overflow-x-auto'
      );
      catView.unmount();
    }
  });
});
