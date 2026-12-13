import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  Headphones,
  Image as ImageIcon,
  Moon,
  Palette,
  PenTool,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAP_CURATOR_EMAIL,
  googleSignIn,
  signOutUser,
  subscribeAuthState,
} from './lib/firebase';
import {
  ensureUserProfile,
  fetchPublicCollections,
  fetchPublicStudioSettings,
  subscribeApprovedMedia,
  subscribeModerationQueue,
  subscribeMySubmissions,
} from './lib/mediaService';
import {
  DEFAULT_STUDIO_SETTINGS,
  GENERATED_ASSETS,
  STARTER_COLLECTIONS,
  STARTER_MEDIA_ITEMS,
} from './data/curatedShowcase';
import {
  getAdvisedCategories,
  getDomainForMediaType,
  type MediaDomain,
} from './data/journeyCatalog';
import {
  createCoverSessionSeed,
  loadCachedCoverPosters,
  partitionCoverPosters,
  resolveCoverImage,
  saveCachedCoverPosters,
} from './lib/coverResolver';
import { deduplicateDriveMediaItems } from './lib/driveSyncCore';
import { THEME_PACKS } from './data/themes';
import type {
  MediaCollection,
  MediaItem,
  StudioSettings,
  ThemeId,
  UserProfile,
} from './types/media';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AudioPlayerProvider, useAudioPlayer } from './context/AudioContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedMediaFrame } from './components/ProtectedMediaFrame';
import { HomePortalFlow } from './components/HomePortalFlow';
import { DomainAndCategoryView } from './components/DomainAndCategoryView';
import { ArtefactDetailView } from './components/ArtefactDetailView';
import { ThemeCustomizerSheet } from './components/ThemeCustomizerSheet';
import { MiniAudioPlayer } from './components/MiniAudioPlayer';
import { UploadComposerModal } from './components/UploadComposerModal';
import { DriveSyncModal } from './components/DriveSyncModal';
import { StudioWorkspace } from './components/StudioWorkspace';
import { BRAND_NAME, BrandLogo } from './components/BrandLogo';
import { SiteFooter } from './components/SiteFooter';

type JourneyRoute =
  | { level: 'home' }
  | { level: 'domain'; domain: MediaDomain }
  | { level: 'category'; domain: MediaDomain; categoryId: string }
  | { level: 'detail'; domain: MediaDomain; categoryId: string; itemId: string }
  | { level: 'studio' };

function AtelierShell() {
  const { themeId, setThemeId, isDark, setIsDark, toggleDark, reducedMotion } = useTheme();
  const audio = useAudioPlayer();

  // Unfolding 3-Tier Navigation Route inside the Unified Adaptive Shell
  const [route, setRoute] = useState<JourneyRoute>({ level: 'home' });
  const [homeResetSignal, setHomeResetSignal] = useState(0);
  const [coverSessionSeed] = useState<number>(() => createCoverSessionSeed());

  // Auth & RBAC State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Cloud Exhibition State (cloudCatalogReady prevents cold-load fallback flicker)
  const [cloudCatalogReady, setCloudCatalogReady] = useState(false);
  const [cloudApprovedItems, setCloudApprovedItems] = useState<MediaItem[]>([]);
  const [cachedCoverPosters, setCachedCoverPosters] = useState<MediaItem[]>(() =>
    loadCachedCoverPosters()
  );
  const [cloudCollections, setCloudCollections] = useState<MediaCollection[]>([]);
  const [mySubmissions, setMySubmissions] = useState<MediaItem[]>([]);
  const [moderationQueue, setModerationQueue] = useState<MediaItem[]>([]);
  const [studioSettings, setStudioSettings] = useState<StudioSettings>(DEFAULT_STUDIO_SETTINGS);

  // Adaptive Overlays & Modals
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const [themeSheetOpen, setThemeSheetOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [driveSyncOpen, setDriveSyncOpen] = useState(false);

  const activeThemePack = useMemo(
    () => THEME_PACKS.find((pack) => pack.id === themeId) ?? THEME_PACKS[0],
    [themeId]
  );

  const handleHeaderThemeSelect = useCallback(
    (nextTheme: ThemeId) => {
      document.documentElement.setAttribute('data-theme', nextTheme);
      setThemeId(nextTheme);
    },
    [setThemeId]
  );

  useEffect(() => {
    if (!themeMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [themeMenuOpen]);

  // Accessible Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const navigate = useCallback(
    (next: JourneyRoute) => {
      if (next.level === 'home' && route.level === 'home') {
        setHomeResetSignal((n) => n + 1);
      }
      setRoute(next);
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    },
    [reducedMotion, route.level]
  );

  const isCurator = Boolean(
    user &&
      (profile?.role === 'curator' ||
        (user.email === BOOTSTRAP_CURATOR_EMAIL && user.emailVerified))
  );

  // 1. Auth Subscription & Profile Sync
  useEffect(() => {
    const unsub = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void ensureUserProfile(nextUser)
          .then(setProfile)
          .catch(() => {
            // Non-blocking fallback
          });
      } else {
        setProfile(null);
        setMySubmissions([]);
        setModerationQueue([]);
      }
    });
    return unsub;
  }, []);

  // 2. Public Studio Settings & Collections
  const refreshPublicMeta = useCallback(async () => {
    try {
      const [settings, cols] = await Promise.all([
        fetchPublicStudioSettings(),
        fetchPublicCollections().catch(() => []),
      ]);
      if (settings) {
        setStudioSettings(settings);
        if (!localStorage.getItem('atelier_folio_theme_v1')) {
          setThemeId(settings.defaultThemeId);
        }
      }
      setCloudCollections(cols);
    } catch {
      // Graceful defaults
    }
  }, [setThemeId]);

  useEffect(() => {
    void refreshPublicMeta();
  }, [refreshPublicMeta]);

  // 3. Public Approved Exhibition Live Subscription (with anti-flicker readiness gate)
  useEffect(() => {
    const safetyTimer = window.setTimeout(() => {
      setCloudCatalogReady(true);
    }, 1800);

    const unsub = subscribeApprovedMedia(
      (items) => {
        window.clearTimeout(safetyTimer);
        setCloudApprovedItems(items);
        setCloudCatalogReady(true);
      },
      () => {
        window.clearTimeout(safetyTimer);
        setCloudCatalogReady(true);
      }
    );

    return () => {
      window.clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  // 4. Authenticated Contributor Submissions
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = subscribeMySubmissions(uid, setMySubmissions, () => {});
    return unsub;
  }, [authReady, uid]);

  // 5. Curator Moderation Queue
  useEffect(() => {
    if (!authReady || !uid || !isCurator) return;
    const unsub = subscribeModerationQueue(setModerationQueue, () => {});
    return unsub;
  }, [authReady, uid, isCurator]);

  const hasLiveCloudItems = cloudApprovedItems.length > 0;
  const rawPublicItems = useMemo(() => {
    if (!cloudCatalogReady) return [];
    return hasLiveCloudItems
      ? deduplicateDriveMediaItems(cloudApprovedItems)
      : STARTER_MEDIA_ITEMS;
  }, [cloudApprovedItems, cloudCatalogReady, hasLiveCloudItems]);

  const partitionedPublic = useMemo(
    () => partitionCoverPosters(rawPublicItems),
    [rawPublicItems]
  );

  // Persist public cover posters so repeat visits paint exact Drive posters on Frame 0
  useEffect(() => {
    if (!cloudCatalogReady || !hasLiveCloudItems) return;
    saveCachedCoverPosters(partitionedPublic.coverPosters);
    setCachedCoverPosters(partitionedPublic.coverPosters);
  }, [cloudCatalogReady, hasLiveCloudItems, partitionedPublic.coverPosters]);

  const publicItems = partitionedPublic.contentItems;
  const coverPosters = cloudCatalogReady ? partitionedPublic.coverPosters : cachedCoverPosters;
  const isCatalogLoading = !cloudCatalogReady;
  const collections = cloudCollections.length > 0 ? cloudCollections : STARTER_COLLECTIONS;

  const studioCover = useMemo(
    () =>
      resolveCoverImage({
        scope: 'collaborate',
        coverPosters,
        fallbackGroupItems: [],
        defaultSrc: GENERATED_ASSETS.videoStudio,
        defaultAlt:
          'Sunlit artist drafting desk with pigments, fountain pens, and open linen sketchbook',
        sessionSeed: coverSessionSeed,
        deferFallback: isCatalogLoading,
      }),
    [coverPosters, coverSessionSeed, isCatalogLoading]
  );

  // Lookup across both public & studio items when inspecting a submission
  const allAccessibleItems = useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const item of [...publicItems, ...mySubmissions, ...moderationQueue]) {
      map.set(item.id, item);
    }
    return Array.from(map.values());
  }, [publicItems, mySubmissions, moderationQueue]);

  // Resolve active Detail View item + siblings
  const detailContext = useMemo(() => {
    if (route.level !== 'detail') return null;
    const cats = getAdvisedCategories(route.domain, publicItems, collections, {
      coverPosters,
      sessionSeed: coverSessionSeed,
    });
    const matchedCat = cats.find((c) => c.id === route.categoryId) || cats[0];
    const targetItem =
      allAccessibleItems.find((i) => i.id === route.itemId) || matchedCat?.items[0] || null;
    if (!targetItem) return null;
    const siblings =
      matchedCat && matchedCat.items.some((i) => i.id === targetItem.id)
        ? matchedCat.items
        : [targetItem];
    return {
      item: targetItem,
      siblings,
      categoryTitle: matchedCat?.title || 'Selected Archive',
    };
  }, [allAccessibleItems, collections, coverPosters, coverSessionSeed, publicItems, route]);

  const handlePrimaryAction = async () => {
    if (user) {
      setEditingItem(null);
      setComposerOpen(true);
      return;
    }
    try {
      await googleSignIn(false);
      notify('Signed in — welcome to the Studio.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-in was canceled.');
    }
  };

  const handleSignIn = async () => {
    try {
      await googleSignIn(false);
      notify('Signed in with Google.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-in was canceled.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    notify('Signed out. Viewing public rights-protected exhibition.');
  };

  const handleExpandMiniAudio = (trackId: string) => {
    const found = allAccessibleItems.find((i) => i.id === trackId) || audio.activeTrack;
    if (found) {
      navigate({
        level: 'detail',
        domain: getDomainForMediaType(found.mediaType),
        categoryId: 'all-works',
        itemId: found.id,
      });
    }
  };

  const isNavActive = (key: 'home' | MediaDomain | 'studio'): boolean => {
    if (key === 'home') return route.level === 'home';
    if (key === 'studio') return route.level === 'studio';
    return (
      (route.level === 'domain' || route.level === 'category' || route.level === 'detail') &&
      route.domain === key
    );
  };

  const desktopLinks: { id: MediaDomain | 'studio'; label: string }[] = [
    { id: 'imagery', label: 'Imagery' },
    { id: 'storybooks', label: 'Story Books' },
    { id: 'videos', label: 'Videos & Live' },
    { id: 'audios', label: 'Audio' },
    { id: 'studio', label: 'Collaborate' },
  ];

  const mobileTabs: {
    id: 'home' | MediaDomain | 'studio';
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Compass className="w-5 h-5" />,
      onClick: () => navigate({ level: 'home' }),
    },
    {
      id: 'imagery',
      label: 'Imagery',
      icon: <ImageIcon className="w-5 h-5" />,
      onClick: () => navigate({ level: 'domain', domain: 'imagery' }),
    },
    {
      id: 'storybooks',
      label: 'Books',
      icon: <BookOpen className="w-5 h-5" />,
      onClick: () => navigate({ level: 'domain', domain: 'storybooks' }),
    },
    {
      id: 'audios',
      label: 'Audio',
      icon: <Headphones className="w-5 h-5" />,
      onClick: () => navigate({ level: 'domain', domain: 'audios' }),
    },
    {
      id: 'studio',
      label: 'Studio',
      icon: <PenTool className="w-5 h-5" />,
      onClick: () => navigate({ level: 'studio' }),
    },
  ];

  return (
    <div
      className="min-h-dvh w-full max-w-full overflow-x-clip flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* WCAG Skip Link */}
      <a
        href="#main-exhibition"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:rounded-lg"
        style={{
          backgroundColor: 'var(--accent)',
          color: 'var(--accent-contrast)',
        }}
      >
        Skip to main content
      </a>

      {/* ====================================================================
          UNIFIED ADAPTIVE TOP BAR (Strict 3-Zone Contract: Brand — 5 Links — 1 CTA)
          Compact 52px on Mobile (<640px) honoring <=15% aggregate sticky budget
          ==================================================================== */}
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 90%, transparent)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="max-w-[1360px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 h-[52px] sm:h-16 flex items-center justify-between gap-2 sm:gap-3 md:gap-5 lg:gap-8">
          {/* Zone 1: Theme-Adaptive Standalone Icon Mark */}
          <button
            type="button"
            onClick={() => navigate({ level: 'home' })}
            aria-label={`${BRAND_NAME} — Return to Home`}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer rounded-lg"
            style={{ color: 'var(--text-primary)' }}
          >
            <BrandLogo variant="short" />
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links (Tablet & Desktop — Theme-Synced Primary Color) */}
          <nav
            aria-label="Primary navigation"
            className="hidden sm:flex items-center gap-3 md:gap-5 lg:gap-7 text-xs md:text-sm font-medium min-w-0"
          >
            {desktopLinks.map((nav) => {
              const active = isNavActive(nav.id);
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() =>
                    nav.id === 'studio'
                      ? navigate({ level: 'studio' })
                      : navigate({ level: 'domain', domain: nav.id })
                  }
                  aria-current={active ? 'page' : undefined}
                  className="clp-theme-nav-label py-1.5 whitespace-nowrap shrink-0 cursor-pointer border-b-2"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'transparent',
                  }}
                >
                  {nav.label}
                  {nav.id === 'studio' && isCurator && moderationQueue.length > 0 && (
                    <span
                      className="ml-1.5 clp-mono !text-xs font-medium"
                      style={{ color: 'var(--clp-text-accent)' }}
                    >
                      ({moderationQueue.length})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Switcher (Light/Dark + Theme Packs) & Primary Action */}
          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleDark}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center border cursor-pointer transition-colors hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Live Header Theme Switcher (Updates data-theme, data-mode & ClpLogo live) */}
            <div ref={themeMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((prev) => !prev)}
                aria-expanded={themeMenuOpen}
                aria-haspopup="menu"
                aria-label={`Switch theme (current: ${activeThemePack.name})`}
                title={`Theme: ${activeThemePack.name}`}
                className="min-w-[40px] min-h-[40px] lg:px-3 flex items-center justify-center gap-1.5 border cursor-pointer transition-colors hover:opacity-85 whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: themeMenuOpen ? 'var(--accent)' : 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-control)',
                }}
              >
                <Palette className="w-4 h-4 shrink-0" style={{ color: 'var(--clp-text-accent)' }} aria-hidden="true" />
                <span className="hidden lg:inline text-xs font-medium">{activeThemePack.name}</span>
                <ChevronDown
                  className={`hidden lg:inline w-3.5 h-3.5 shrink-0 transition-transform ${
                    themeMenuOpen ? 'rotate-180' : ''
                  }`}
                  style={{ color: 'var(--text-muted)' }}
                  aria-hidden="true"
                />
              </button>

              {themeMenuOpen && (
                <div
                  role="menu"
                  aria-label="Select visual theme"
                  className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] border shadow-xl z-50 overflow-hidden"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-card)',
                  }}
                >
                  <div
                    className="px-3 py-2.5 border-b flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <span className="clp-eyebrow">
                      Themes
                    </span>
                    <div
                      className="inline-flex items-center p-0.5 border"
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
                        className="px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor: !isDark ? 'var(--bg-elevated)' : 'transparent',
                          color: !isDark ? 'var(--text-primary)' : 'var(--text-muted)',
                          borderRadius: 'calc(var(--radius-control) - 2px)',
                        }}
                      >
                        Light
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsDark(true)}
                        aria-pressed={isDark}
                        className="px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor: isDark ? 'var(--bg-elevated)' : 'transparent',
                          color: isDark ? 'var(--text-primary)' : 'var(--text-muted)',
                          borderRadius: 'calc(var(--radius-control) - 2px)',
                        }}
                      >
                        Dark
                      </button>
                    </div>
                  </div>

                  <div className="p-1.5 space-y-0.5 max-h-[60dvh] overflow-y-auto">
                    {THEME_PACKS.map((pack) => {
                      const selected = themeId === pack.id;
                      const swatches = isDark ? pack.darkSwatches : pack.lightSwatches;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          onClick={() => handleHeaderThemeSelect(pack.id)}
                          className="w-full min-h-[40px] px-2.5 py-2 flex items-center justify-between gap-2.5 text-left cursor-pointer transition-colors"
                          style={{
                            backgroundColor: selected ? 'var(--accent-soft)' : 'transparent',
                            color: 'var(--text-primary)',
                            borderRadius: 'var(--radius-control)',
                          }}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="flex items-center -space-x-1 shrink-0" aria-hidden="true">
                              {swatches.map((hex, idx) => (
                                <span
                                  key={`${pack.id}-${idx}`}
                                  className="w-3.5 h-3.5 rounded-full border"
                                  style={{
                                    backgroundColor: hex,
                                    borderColor: 'var(--bg-elevated)',
                                  }}
                                />
                              ))}
                            </span>
                            <span className="text-sm font-medium truncate">{pack.name}</span>
                          </span>
                          {selected && (
                            <Check
                              className="w-4 h-4 shrink-0"
                              style={{ color: 'var(--clp-text-accent)' }}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="p-1.5 border-t"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setThemeMenuOpen(false);
                        setThemeSheetOpen(true);
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 flex items-center gap-2 text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
                      style={{
                        color: 'var(--clp-text-accent)',
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Reading &amp; Motion Settings</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handlePrimaryAction()}
              className="min-h-[40px] px-2.5 sm:px-3 md:px-4 text-xs md:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
                borderRadius: 'var(--radius-control)',
              }}
            >
              {user ? 'Contribute' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MAIN FULL-BLEED ADAPTIVE STAGE (Each View Begins with Full-Viewport Cover)
          ==================================================================== */}
      <main id="main-exhibition" className="flex-1 w-full min-w-0 overflow-x-clip">
        {/* LEVEL 1: HOME CONTINUOUS PORTAL FLOW */}
        {route.level === 'home' && (
          <HomePortalFlow
            items={publicItems}
            coverPosters={coverPosters}
            coverSessionSeed={coverSessionSeed}
            isCatalogLoading={isCatalogLoading}
            collections={collections}
            studioSettings={studioSettings}
            isSignedIn={Boolean(user)}
            scrollToTopSignal={homeResetSignal}
            footer={
              <SiteFooter
                items={publicItems}
                collections={collections}
                studioSettings={studioSettings}
                isSignedIn={Boolean(user)}
                onGoHome={() => navigate({ level: 'home' })}
                onEnterDomain={(domain) => navigate({ level: 'domain', domain })}
                onEnterCategory={(domain, categoryId) =>
                  navigate({ level: 'category', domain, categoryId })
                }
                onEnterCollaborate={() => navigate({ level: 'studio' })}
                onOpenContribute={() => void handlePrimaryAction()}
              />
            }
            onEnterDomain={(domain) => navigate({ level: 'domain', domain })}
            onEnterCategory={(domain, categoryId) =>
              navigate({ level: 'category', domain, categoryId })
            }
            onEnterDetail={(domain, categoryId, itemId) =>
              navigate({ level: 'detail', domain, categoryId, itemId })
            }
            onEnterCollaborate={() => navigate({ level: 'studio' })}
            onProtectionNotice={notify}
          />
        )}

        {/* LEVEL 2A & 2B: DOMAIN LANDING → CATEGORY GALLERY VIEW */}
        {(route.level === 'domain' || route.level === 'category') && (
          <DomainAndCategoryView
            mode={route.level}
            domain={route.domain}
            categoryId={route.level === 'category' ? route.categoryId : undefined}
            allItems={publicItems}
            coverPosters={coverPosters}
            coverSessionSeed={coverSessionSeed}
            isCatalogLoading={isCatalogLoading}
            collections={collections}
            studioSettings={studioSettings}
            footer={
              route.level === 'domain' ? (
                <SiteFooter
                  items={publicItems}
                  collections={collections}
                  studioSettings={studioSettings}
                  isSignedIn={Boolean(user)}
                  onGoHome={() => navigate({ level: 'home' })}
                  onEnterDomain={(domain) => navigate({ level: 'domain', domain })}
                  onEnterCategory={(domain, categoryId) =>
                    navigate({ level: 'category', domain, categoryId })
                  }
                  onEnterCollaborate={() => navigate({ level: 'studio' })}
                  onOpenContribute={() => void handlePrimaryAction()}
                />
              ) : undefined
            }
            onGoHome={() => navigate({ level: 'home' })}
            onSelectDomain={(domain) => navigate({ level: 'domain', domain })}
            onSelectCategory={(domain, categoryId) =>
              navigate({ level: 'category', domain, categoryId })
            }
            onSelectDetail={(domain, categoryId, itemId) =>
              navigate({ level: 'detail', domain, categoryId, itemId })
            }
            onEnterCollaborate={() => navigate({ level: 'studio' })}
            onProtectionNotice={notify}
          />
        )}

        {/* LEVEL 3: DEEPEST LEAF FULL-VIEWPORT ARTEFACT DETAIL + ROLL-IN TRANSPARENT BOXES */}
        {route.level === 'detail' && detailContext && (
          <ArtefactDetailView
            item={detailContext.item}
            siblingItems={detailContext.siblings}
            domain={route.domain}
            categoryTitle={detailContext.categoryTitle}
            collections={collections}
            watermarkLabel={studioSettings.watermarkLabel}
            onGoHome={() => navigate({ level: 'home' })}
            onGoDomain={(domain) => navigate({ level: 'domain', domain })}
            onBackToCategory={() =>
              navigate({
                level: 'category',
                domain: route.domain,
                categoryId: route.categoryId,
              })
            }
            onSelectSibling={(itemId) =>
              navigate({
                level: 'detail',
                domain: route.domain,
                categoryId: route.categoryId,
                itemId,
              })
            }
            onNotify={notify}
          />
        )}

        {/* COLLABORATE STUDIO (Opens with Full-Viewport 90%-Transparent Flush-Bottom Theme Overlay) */}
        {route.level === 'studio' && (
          <div className="w-full">
            <section
              aria-labelledby="studio-cover-title"
              className="relative w-full h-[calc(100dvh-110px)] sm:h-[calc(100dvh-64px)] flex flex-col justify-end overflow-hidden"
              style={{ backgroundColor: 'var(--stage-bg)' }}
            >
              <div className="absolute inset-0 overflow-hidden">
                <ProtectedMediaFrame
                  src={studioCover.src}
                  alt={studioCover.alt}
                  title="Collaborate"
                  watermarkEnabled={false}
                  showCornerMark={false}
                  motion="ambient"
                  priority={true}
                  className="w-full h-full"
                />
              </div>

              <div className="relative z-20 w-full theme-section-overlay">
                <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-8 lg:px-12 py-4 sm:py-5 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById('studio-workspace-desk')
                        ?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
                    }
                    aria-label="Scroll to studio workspace"
                    className="group text-left flex-1 min-w-0 flex items-center gap-4 cursor-pointer"
                  >
                    <span
                      className="w-11 h-11 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                      style={{
                        backgroundColor: 'var(--overlay-icon-bg)',
                        color: 'var(--overlay-icon-color)',
                        borderRadius: 'var(--radius-icon)',
                      }}
                    >
                      <PenTool className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="block flex-1 min-w-0 space-y-1">
                      <span
                        className="block clp-eyebrow truncate"
                        style={{ color: 'var(--overlay-eyebrow)' }}
                      >
                        Studio Desk · Rights-Protected Contributions
                      </span>
                      <h1
                        id="studio-cover-title"
                        className="clp-h2 truncate"
                        style={{
                          fontSize: 'clamp(1.75rem, 3vw, 2.5rem)',
                          color: 'var(--overlay-text)',
                        }}
                      >
                        Collaborate
                      </h1>
                      <p
                        className="clp-body line-clamp-2 sm:line-clamp-1"
                        style={{
                          color: 'var(--overlay-description-themed)',
                        }}
                      >
                        Contribute artwork, sync Google Drive albums, attach poetry, or review submissions.
                      </p>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById('studio-workspace-desk')
                        ?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
                    }
                    aria-label="Scroll to studio desk"
                    className="w-10 h-10 flex items-center justify-center cursor-pointer transition-transform hover:translate-y-0.5 shrink-0"
                    style={{
                      backgroundColor: 'var(--overlay-icon-bg)',
                      color: 'var(--overlay-icon-color)',
                      borderRadius: 'var(--radius-icon)',
                    }}
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </section>

            <div
              id="studio-workspace-desk"
              className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-28 sm:pb-16"
            >
              <StudioWorkspace
                user={user}
                profile={profile}
                isCurator={isCurator}
                mySubmissions={mySubmissions}
                moderationQueue={moderationQueue}
                collections={collections}
                studioSettings={studioSettings}
                hasLiveCloudItems={hasLiveCloudItems}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onOpenComposer={(item) => {
                  setEditingItem(item || null);
                  setComposerOpen(true);
                }}
                onOpenDriveSync={() => setDriveSyncOpen(true)}
                onInspectItem={(item) =>
                  navigate({
                    level: 'detail',
                    domain: getDomainForMediaType(item.mediaType),
                    categoryId: 'all-works',
                    itemId: item.id,
                  })
                }
                onRefreshCollections={refreshPublicMeta}
                onSettingsUpdated={setStudioSettings}
                onNotify={notify}
              />
            </div>
          </div>
        )}
      </main>

      {/* Multi-Column Editorial Footer on scrollable Category Gallery & Studio Desk */}
      {(route.level === 'category' || route.level === 'studio') && (
        <SiteFooter
          items={publicItems}
          collections={collections}
          studioSettings={studioSettings}
          isSignedIn={Boolean(user)}
          onGoHome={() => navigate({ level: 'home' })}
          onEnterDomain={(domain) => navigate({ level: 'domain', domain })}
          onEnterCategory={(domain, categoryId) =>
            navigate({ level: 'category', domain, categoryId })
          }
          onEnterCollaborate={() => navigate({ level: 'studio' })}
          onOpenContribute={() => void handlePrimaryAction()}
        />
      )}

      {/* ====================================================================
          MOBILE ERGONOMIC BOTTOM TAB BAR (<640px)
          Natural thumb zone, >=48px targets, pb-safe, aggregate sticky <=15%
          ==================================================================== */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md pb-safe"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 94%, transparent)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="grid grid-cols-5 h-[58px]">
          {mobileTabs.map((tab) => {
            const active = isNavActive(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={tab.onClick}
                aria-current={active ? 'page' : undefined}
                className="clp-theme-nav-label flex flex-col items-center justify-center gap-0.5 min-h-[48px] cursor-pointer relative"
              >
                {tab.icon}
                <span className="text-[10px] font-medium leading-none">{tab.label}</span>
                {tab.id === 'studio' && isCurator && moderationQueue.length > 0 && (
                  <span
                    className="absolute top-1.5 right-2.5 clp-mono !text-[10px] font-medium"
                    style={{ color: 'var(--clp-text-accent)' }}
                  >
                    {moderationQueue.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Persistent Docked Audio Mini-Player */}
      <MiniAudioPlayer onExpandTrack={handleExpandMiniAudio} />

      {/* Customizable Theme & Accessibility Sheet */}
      <ThemeCustomizerSheet open={themeSheetOpen} onClose={() => setThemeSheetOpen(false)} />

      {/* Upload & Poetic Metadata Composer (Authenticated Only) */}
      {user && (
        <UploadComposerModal
          open={composerOpen}
          user={user}
          isCurator={isCurator}
          collections={collections}
          editingItem={editingItem}
          onClose={() => {
            setComposerOpen(false);
            setEditingItem(null);
          }}
          onSuccess={notify}
        />
      )}

      {/* Google Drive Sync Browser (Authenticated Only) */}
      {user && (
        <DriveSyncModal
          open={driveSyncOpen}
          user={user}
          isCurator={isCurator}
          collections={collections}
          onClose={() => setDriveSyncOpen(false)}
          onImported={(msg) => {
            notify(msg);
            void refreshPublicMeta();
          }}
        />
      )}

      {/* Accessible Live Toast */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-16 sm:top-20 right-4 left-4 sm:left-auto sm:max-w-md z-[60] pointer-events-none flex justify-end"
      >
        {toastMessage && (
          <div
            className="pointer-events-auto px-4 py-3 text-xs sm:text-sm border shadow-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent)',
              color: 'var(--text-primary)',
              borderRadius: 'var(--radius-control)',
            }}
          >
            {toastMessage}
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AudioPlayerProvider>
          <AtelierShell />
        </AudioPlayerProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
