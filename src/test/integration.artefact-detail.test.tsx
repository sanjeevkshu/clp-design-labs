import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('motion/react', () => {
  const cache = new Map<string, React.ForwardRefExoticComponent<any>>();
  const getMotionComponent = (tag: string) => {
    let Comp = cache.get(tag);
    if (!Comp) {
      Comp = React.forwardRef(
        ({ children, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: any, ref) =>
          React.createElement(tag, { ...rest, ref }, children)
      );
      cache.set(tag, Comp);
    }
    return Comp;
  };
  return {
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => getMotionComponent(prop),
      }
    ),
  };
});

import {
  ArtefactDetailView,
  OVERLAY_AUTO_CLOSE_MS,
} from '../components/ArtefactDetailView';
import { ThemeProvider } from '../context/ThemeContext';
import { AudioPlayerProvider } from '../context/AudioContext';
import { STARTER_COLLECTIONS, STARTER_MEDIA_ITEMS } from '../data/curatedShowcase';

function mockMediaMatch(desktopHover: boolean, reducedMotion = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion')
        ? reducedMotion
        : desktopHover &&
          (query.includes('hover: hover') || query.includes('min-width: 1024px')),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function renderDetailView(overrides?: {
  onSelectSibling?: (id: string) => void;
  onBackToCategory?: () => void;
}) {
  const imageItems = STARTER_MEDIA_ITEMS.filter((i) => i.mediaType === 'image');
  const activeItem = imageItems[0];
  const onSelectSibling = overrides?.onSelectSibling ?? vi.fn();
  const onBackToCategory = overrides?.onBackToCategory ?? vi.fn();

  const view = render(
    <ThemeProvider>
      <AudioPlayerProvider>
        <ArtefactDetailView
          item={activeItem}
          siblingItems={imageItems}
          domain="imagery"
          categoryTitle="Originals"
          collections={STARTER_COLLECTIONS}
          watermarkLabel="© CLP Design Labs"
          onGoHome={vi.fn()}
          onGoDomain={vi.fn()}
          onBackToCategory={onBackToCategory}
          onSelectSibling={onSelectSibling}
          onNotify={vi.fn()}
        />
      </AudioPlayerProvider>
    </ThemeProvider>
  );

  return { ...view, activeItem, imageItems, onSelectSibling, onBackToCategory };
}

describe('Integration — ArtefactDetailView Full-Viewport & Slide-Out Overlays', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders full-viewport artefact canvas unobstructed initially with floating Prev/Next overlay controls', () => {
    mockMediaMatch(true, true);
    const onSelectSibling = vi.fn();
    const { imageItems } = renderDetailView({ onSelectSibling });

    const viewport = screen.getByTestId('artefact-detail-viewport');
    expect(viewport.className).toContain('100dvh');

    // No info overlay blocks the artwork on initial load
    expect(screen.queryByTestId('detail-info-slideout')).not.toBeInTheDocument();

    // Floating Prev / Next overlay controls exist and navigate siblings
    const nextBtn = screen.getByTestId('detail-next-overlay');
    const prevBtn = screen.getByTestId('detail-prev-overlay');
    expect(nextBtn).toBeInTheDocument();
    expect(prevBtn).toBeInTheDocument();

    fireEvent.click(nextBtn);
    expect(onSelectSibling).toHaveBeenCalledWith(imageItems[1].id);
  });

  it('opens slide-out info overlays on mouse over on large displays, pauses while reading, and auto-closes after mouse leave', () => {
    vi.useFakeTimers();
    mockMediaMatch(true, true);
    renderDetailView();

    const verseButton = screen.getByRole('button', { name: /Poetic Verse/i });
    fireEvent.mouseEnter(verseButton);

    const panel = screen.getByTestId('detail-info-slideout');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('data-category', 'poetry');

    // Moving pointer into the slide-out panel pauses auto-close while user reads
    fireEvent.mouseEnter(panel);
    act(() => {
      vi.advanceTimersByTime(OVERLAY_AUTO_CLOSE_MS + 2000);
    });
    expect(screen.getByTestId('detail-info-slideout')).toBeInTheDocument();

    // Leaving panel + dock starts the auto-close timer
    const toolbar = screen.getByRole('toolbar', { name: /Artefact information overlays/i });
    fireEvent.mouseLeave(toolbar);
    fireEvent.mouseLeave(panel);

    act(() => {
      vi.advanceTimersByTime(OVERLAY_AUTO_CLOSE_MS + 500);
    });
    expect(screen.queryByTestId('detail-info-slideout')).not.toBeInTheDocument();
  });

  it('supports explicit close via close button and switching between all 4 overlay categories', async () => {
    mockMediaMatch(true, true);
    renderDetailView();

    fireEvent.mouseEnter(screen.getByRole('button', { name: /Process & Notes/i }));
    expect(screen.getByTestId('detail-info-slideout')).toHaveAttribute('data-category', 'process');

    fireEvent.mouseEnter(screen.getByRole('button', { name: /Accession/i }));
    await waitFor(() => {
      expect(screen.getByTestId('detail-info-slideout')).toHaveAttribute('data-category', 'accession');
    });

    fireEvent.mouseEnter(screen.getByRole('button', { name: /Digital Rights/i }));
    await waitFor(() => {
      expect(screen.getByTestId('detail-info-slideout')).toHaveAttribute('data-category', 'rights');
    });

    // Explicit close via Close button
    fireEvent.click(screen.getByRole('button', { name: /Close info panel/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('detail-info-slideout')).not.toBeInTheDocument();
    });
  });

  it('provides tap-to-open slide-up sheet with inline tabs and no unexpected auto-close on mobile/tablet touch screens', () => {
    vi.useFakeTimers();
    mockMediaMatch(false, true);
    renderDetailView();

    const verseButton = screen.getByRole('button', { name: /Poetic Verse|Verse/i });

    // Hover does not spuriously open on touch devices
    fireEvent.mouseEnter(verseButton);
    expect(screen.queryByTestId('detail-info-slideout')).not.toBeInTheDocument();

    // Tap opens sheet and keeps it open for touch reading without auto-closing
    fireEvent.click(verseButton);
    expect(screen.getByTestId('detail-info-slideout')).toHaveAttribute('data-category', 'poetry');

    act(() => {
      vi.advanceTimersByTime(OVERLAY_AUTO_CLOSE_MS + 5000);
    });
    expect(screen.getByTestId('detail-info-slideout')).toBeInTheDocument();

    // Explicit close dismisses it
    fireEvent.click(screen.getByRole('button', { name: /Close info panel/i }));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.queryByTestId('detail-info-slideout')).not.toBeInTheDocument();
  });

  it('intelligently hides Poetic Verse and Process & Notes overlays when backing data is absent', () => {
    mockMediaMatch(true, true);
    const minimalItem = {
      ...STARTER_MEDIA_ITEMS[0],
      id: 'drive_filename_only',
      title: 'Monsoon Courtyard Ink',
      poemTitle: '',
      poemBody: '',
      artistNotes: '',
      collectionId: '',
      dimensionsOrDuration: '',
      tags: ['google-drive', 'image'],
    };

    render(
      <ThemeProvider>
        <AudioPlayerProvider>
          <ArtefactDetailView
            item={minimalItem}
            siblingItems={[minimalItem]}
            domain="imagery"
            categoryTitle="Originals"
            collections={STARTER_COLLECTIONS}
            watermarkLabel="© CLP Design Labs"
            onGoHome={vi.fn()}
            onGoDomain={vi.fn()}
            onBackToCategory={vi.fn()}
            onSelectSibling={vi.fn()}
            onNotify={vi.fn()}
          />
        </AudioPlayerProvider>
      </ThemeProvider>
    );

    // Unavailable sections must be hidden instead of showing empty placeholders
    expect(screen.queryByRole('button', { name: /Poetic Verse|Verse/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Process & Notes|Notes/i })).not.toBeInTheDocument();

    // Available sections remain visible
    const accessionBtn = screen.getByRole('button', { name: /Accession|Details/i });
    expect(accessionBtn).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Digital Rights|Rights/i })).toBeInTheDocument();

    // Pressing 'p' shortcut does not open an empty poetry overlay
    fireEvent.keyDown(window, { key: 'p' });
    expect(screen.queryByTestId('detail-info-slideout')).not.toBeInTheDocument();

    // Opening Accession hides empty Collection & Scale/Duration rows
    fireEvent.click(accessionBtn);
    const panel = screen.getByTestId('detail-info-slideout');
    expect(panel).toBeInTheDocument();
    expect(panel).not.toHaveTextContent('Selected Archive');
    expect(panel).not.toHaveTextContent('Scale / Duration');
  });

  it('renders category gallery cards symmetrically with uniform aspect ratio and zero col-span-2 skew', async () => {
    mockMediaMatch(true, true);
    const { DomainAndCategoryView } = await import('../components/DomainAndCategoryView');
    const fourOriginals = Array.from({ length: 4 }).map((_, idx) => ({
      ...STARTER_MEDIA_ITEMS[0],
      id: `orig_${idx}`,
      title: `Original Study ${idx + 1}`,
      mediaType: 'image' as const,
      tags: ['original'],
    }));

    render(
      <ThemeProvider>
        <AudioPlayerProvider>
          <DomainAndCategoryView
            mode="category"
            domain="imagery"
            categoryId="original-creations"
            allItems={fourOriginals}
            collections={STARTER_COLLECTIONS}
            studioSettings={{
              studioName: 'CLP Design Labs',
              artistName: 'Studio Artist',
              watermarkLabel: '© CLP Design Labs',
              defaultThemeId: 'modern-gallery',
              updatedBy: 'curator',
            }}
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

    const grid = screen.getByTestId('category-gallery-grid');
    expect(grid.className).toContain('lg:grid-cols-3');
    expect(grid.className).toContain('items-stretch');

    // Ensure no card wrapper breaks symmetry with sm:col-span-2
    const children = Array.from(grid.children);
    expect(children).toHaveLength(4);
    for (const child of children) {
      expect(child.className).not.toContain('col-span-2');
      expect(child.className).toContain('h-full');
    }
  });
});
