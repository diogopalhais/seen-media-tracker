import { BookmarkSimple, Compass, FilmStrip, Gear, MagnifyingGlass } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { type Location, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { Banner } from '../components/ui/Banner.js';
import { PaneActiveContext } from '../components/ui/NavBar.js';
import { PullToRefresh } from '../components/ui/PullToRefresh.js';
import { TabBar, type TabDefinition } from '../components/ui/TabBar.js';
import { Toaster } from '../components/ui/Toaster.js';
import { useIsAuthenticated } from '../lib/auth.js';
import { recordVisit } from '../lib/history-log.js';
import { useOnline } from '../lib/online.js';
import { usePageTransition } from '../lib/pageTransition.js';
import { prefetchPage } from '../lib/preview.js';
import { syncPushSubscription } from '../lib/push.js';
import { DiscoverScreen } from '../screens/DiscoverScreen.js';
import { LibraryItemScreen } from '../screens/LibraryItemScreen.js';
import { LibraryScreen } from '../screens/LibraryScreen.js';
import { NotFoundScreen } from '../screens/NotFoundScreen.js';
import { SearchScreen } from '../screens/SearchScreen.js';
import { SeasonScreen } from '../screens/SeasonScreen.js';
import { SettingsScreen } from '../screens/SettingsScreen.js';
import { TitleScreen } from '../screens/TitleScreen.js';
import { WatchlistScreen } from '../screens/WatchlistScreen.js';
import { WrappedScreen } from '../screens/WrappedScreen.js';

const TABS: TabDefinition[] = [
  { id: 'library', label: 'Library', icon: FilmStrip, rootPath: '/library' },
  { id: 'watchlist', label: 'Watchlist', icon: BookmarkSimple, rootPath: '/watchlist' },
  { id: 'discover', label: 'Discover', icon: Compass, rootPath: '/discover' },
  { id: 'search', label: 'Search', icon: MagnifyingGlass, rootPath: '/search' },
  { id: 'settings', label: 'Settings', icon: Gear, rootPath: '/settings' },
];

function tabFor(pathname: string): TabDefinition | undefined {
  return TABS.find((t) => pathname === t.rootPath || pathname.startsWith(`${t.rootPath}/`));
}

const TAB_ROUTES: Record<string, ReactNode> = {
  library: (
    <>
      <Route path="/library" element={<LibraryScreen />} />
      <Route path="/library/wrapped/:year" element={<WrappedScreen />} />
      <Route path="/library/:itemId" element={<LibraryItemScreen />} />
      <Route path="/library/:itemId/season/:seasonNumber" element={<SeasonScreen />} />
    </>
  ),
  watchlist: (
    <>
      <Route path="/watchlist" element={<WatchlistScreen />} />
      <Route path="/watchlist/:mediaType/:tmdbId" element={<TitleScreen />} />
      <Route path="/watchlist/tv/:tmdbId/season/:seasonNumber" element={<SeasonScreen />} />
    </>
  ),
  discover: (
    <>
      <Route path="/discover" element={<DiscoverScreen />} />
      <Route path="/discover/:mediaType/:tmdbId" element={<TitleScreen />} />
      <Route path="/discover/tv/:tmdbId/season/:seasonNumber" element={<SeasonScreen />} />
    </>
  ),
  search: (
    <>
      <Route path="/search" element={<SearchScreen />} />
      <Route path="/search/:mediaType/:tmdbId" element={<TitleScreen />} />
      <Route path="/search/tv/:tmdbId/season/:seasonNumber" element={<SeasonScreen />} />
    </>
  ),
  settings: <Route path="/settings" element={<SettingsScreen />} />,
};

export function RequireAuth({ children }: { children: ReactNode }) {
  const authenticated = useIsAuthenticated();
  const location = useLocation();
  if (!authenticated)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

interface ScrollState {
  top: number;
  /** Sideways position of each shelf, by its label. */
  shelves: Map<string, number>;
}

/**
 * Every tab keeps its own route tree mounted at the last location it showed, so switching tabs and
 * back restores the screen and its scroll position. Inactive panes are hidden with visibility (not
 * display:none, which would reset scroll) and made inert for keyboard and assistive tech.
 */
function TabPane({
  tab,
  active,
  location,
}: {
  tab: TabDefinition;
  active: boolean;
  location: Location | { pathname: string };
}) {
  const paneRef = useRef<HTMLDivElement>(null);
  const positions = useRef(new Map<string, ScrollState>());
  const lastKey = useRef<string>('');
  const lastPath = useRef<string>('');
  const key = 'key' in location ? location.key : location.pathname;
  const path = location.pathname + ('search' in location ? location.search : '');

  // Record positions while scrolling: once the next screen has rendered, a shorter page has already
  // cut the old position off, and the shelves of the old screen are gone.
  useEffect(() => {
    const el = paneRef.current;
    if (!el) return;
    const read = (e: Event) => {
      const target = e.target as HTMLElement;
      const state = positions.current.get(lastKey.current) ?? { top: 0, shelves: new Map() };
      if (target === el) state.top = el.scrollTop;
      else {
        const shelf = target.closest?.('section')?.getAttribute('aria-label');
        if (shelf) state.shelves.set(shelf, target.scrollLeft);
      }
      positions.current.set(lastKey.current, state);
    };
    el.addEventListener('scroll', read, { passive: true, capture: true });
    return () => el.removeEventListener('scroll', read, { capture: true });
  }, []);

  useLayoutEffect(() => {
    const el = paneRef.current;
    if (!el || lastKey.current === key) return;
    if (lastPath.current === path) {
      // Returning to a tab navigates to the address it already shows, under a new key: stay put.
      const kept = positions.current.get(lastKey.current);
      if (kept) positions.current.set(key, kept);
    } else {
      const saved = positions.current.get(key);
      for (const [label, left] of saved?.shelves ?? []) {
        const shelf = el.querySelector(`section[aria-label="${CSS.escape(label)}"] > ul`);
        if (shelf) shelf.scrollLeft = left;
      }
      el.scrollTop = saved?.top ?? 0;
    }
    lastKey.current = key;
    lastPath.current = path;
  }, [key, path]);

  return (
    <div
      ref={paneRef}
      data-pane={tab.id}
      role="tabpanel"
      aria-label={tab.label}
      aria-hidden={!active}
      inert={!active}
      className="absolute inset-0 overflow-y-auto overscroll-contain no-scrollbar bg-bg-grouped scroll-pt-[calc(3.25rem+env(safe-area-inset-top,0px))]"
      style={active ? undefined : { visibility: 'hidden', pointerEvents: 'none' }}
    >
      <PaneActiveContext.Provider value={active}>
        <Routes location={location}>{TAB_ROUTES[tab.id]}</Routes>
      </PaneActiveContext.Provider>
      <PullToRefresh paneRef={paneRef} pathname={location.pathname} />
    </div>
  );
}

export function RootLayout() {
  const target = useLocation();
  const location = usePageTransition(target);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const online = useOnline();
  const activeTab = tabFor(location.pathname);
  const [lastLocations, setLastLocations] = useState<Record<string, Location>>({});

  // Re-register this device's push subscription once per launch (idempotent on the server).
  useEffect(() => {
    void syncPushSubscription();
  }, []);

  useEffect(() => {
    recordVisit(location.pathname + location.search);
    if (activeTab)
      setLastLocations((prev) =>
        prev[activeTab.id] === location ? prev : { ...prev, [activeTab.id]: location },
      );
  }, [activeTab, location]);

  const onSelect = (tab: TabDefinition, reselect: boolean) => {
    if (reselect) {
      if (location.pathname !== tab.rootPath) navigate(tab.rootPath);
      return;
    }
    const remembered = lastLocations[tab.id];
    navigate(remembered ? remembered.pathname + remembered.search : tab.rootPath);
  };

  if (!activeTab) {
    return (
      <div className="relative flex h-full lg:flex-row">
        <TabBar tabs={TABS} activeId="" onSelect={onSelect} />
        <main className="relative min-w-0 flex-1 overflow-y-auto">
          <NotFoundScreen />
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex h-full lg:flex-row">
      <TabBar tabs={TABS} activeId={activeTab.id} onSelect={onSelect} />
      {/* Offline: the banner floats above the tab bar, where it covers only scrollable content, and
          --banner-space adds its height to each screen's bottom padding so nothing stays behind it. */}
      <main
        className="relative min-w-0 flex-1"
        onPointerDown={(e) => {
          const link = (e.target as Element).closest('a');
          if (link?.origin === window.location.origin) prefetchPage(qc, link.pathname);
        }}
        style={online ? undefined : ({ '--banner-space': '3.5rem' } as CSSProperties)}
      >
        {!online && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--tab-bar-offset)+3.75rem+0.5rem)] z-30 flex justify-center lg:bottom-4">
            <Banner tone="offline" className="pointer-events-auto max-w-md flex-1">
              You’re offline. Showing what was saved on this device.
            </Banner>
          </div>
        )}
        {TABS.map((tab) => (
          <TabPane
            key={tab.id}
            tab={tab}
            active={tab.id === activeTab.id}
            location={
              tab.id === activeTab.id
                ? location
                : (lastLocations[tab.id] ?? { pathname: tab.rootPath })
            }
          />
        ))}
        <Toaster />
      </main>
    </div>
  );
}
