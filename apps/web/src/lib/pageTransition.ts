import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Location } from 'react-router';

/**
 * Animates moves between a list, a title and a season with the View Transitions API: the poster
 * travels between the card and the page, and the rest of the page follows the direction of travel.
 * Browsers without the API change the page at once. Tab switches never animate.
 */

/** The card a poster was opened from, by poster key: its position among cards of the same title. */
const origins = new Map<string, number>();
let clicked: HTMLElement | null = null;
/** The browser already animated this Back or Forward (a swipe): a second animation would repeat it. */
let animatedByBrowser = false;

const pane = () => document.querySelector<HTMLElement>('[data-pane]:not([inert])');
const heroPoster = () => pane()?.querySelector<HTMLElement>('[data-poster][data-hero]') ?? null;
const cardPosters = (key: string) =>
  Array.from(
    pane()?.querySelectorAll<HTMLElement>(`[data-poster="${CSS.escape(key)}"]:not([data-hero])`) ??
      [],
  );

function onScreen(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  return x > 0 && x < window.innerWidth && y > 0 && y < window.innerHeight;
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    animatedByBrowser =
      (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition ?? false;
  });
  window.addEventListener(
    'click',
    (e) => {
      clicked =
        (e.target as Element | null)?.closest?.('a')?.querySelector<HTMLElement>('[data-poster]') ??
        null;
    },
    { capture: true },
  );
}

const depth = (path: string) => path.split('/').filter(Boolean).length;
const tab = (path: string) => path.split('/')[1];
const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** A page further down the tree, or later in history at the same level, is forward. */
export function directionOf(
  from: { path: string; index: number },
  to: { path: string; index: number },
): 'forward' | 'back' | null {
  if (from.path === to.path || tab(from.path) !== tab(to.path)) return null;
  const deeper = depth(to.path) - depth(from.path);
  return (deeper || to.index - from.index) < 0 ? 'back' : 'forward';
}

/** The location to render: follows the router's, with the change wrapped in a page transition. */
export function usePageTransition(location: Location): Location {
  const [shown, setShown] = useState(location);
  const latest = useRef(location);
  const at = useRef({ path: location.pathname, index: historyIndex() });

  useLayoutEffect(() => {
    if (latest.current === location) return;
    latest.current = location;
    const to = { path: location.pathname, index: historyIndex() };
    const direction = directionOf(at.current, to);
    at.current = to;
    const card = clicked;
    clicked = null;
    const skip = animatedByBrowser;
    animatedByBrowser = false;
    if (!direction || skip || !document.startViewTransition) {
      setShown(location);
      return;
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = document.documentElement;
    const source = direction === 'forward' && card?.isConnected ? card : heroPoster();
    const key = source?.dataset.poster;
    if (source === card && card && key) origins.set(key, cardPosters(key).indexOf(card));
    const named: HTMLElement[] = [];
    const name = (el: HTMLElement) => {
      el.style.viewTransitionName = 'poster';
      named.push(el);
    };
    const moves = !still && source && key && onScreen(source);
    if (moves) name(source);
    root.dataset.nav = direction;

    const transition = document.startViewTransition(() => {
      flushSync(() => setShown(latest.current));
      for (const el of named.splice(0)) el.style.viewTransitionName = '';
      if (!moves) return;
      const cards = cardPosters(key);
      const hero = heroPoster();
      const target =
        hero?.dataset.poster === key ? hero : (cards[origins.get(key) ?? 0] ?? cards[0]);
      if (target && onScreen(target)) name(target);
    });
    // A newer navigation skips this one, which rejects `ready`. The page itself has still changed.
    transition.ready.catch(() => {});
    const current = String(to.index) + to.path;
    root.dataset.navId = current;
    const done = () => {
      for (const el of named) el.style.viewTransitionName = '';
      if (root.dataset.navId !== current) return;
      delete root.dataset.nav;
      delete root.dataset.navId;
    };
    transition.finished.then(done, done);
  }, [location]);

  return shown;
}
