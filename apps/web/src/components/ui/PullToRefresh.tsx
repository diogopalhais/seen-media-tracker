import { ArrowDown } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn.js';
import { PULL_THRESHOLD, pullOffset, queriesOn } from '../../lib/pull.js';
import { toast } from '../../lib/toast.js';
import { Spinner } from './Button.js';

/** Where the page rests while it reloads. */
const REST = 56;
/** A reload shorter than this would only flash the spinner. */
const MIN_VISIBLE_MS = 500;

type Phase = 'idle' | 'pulling' | 'ready' | 'refreshing';

/**
 * Pull down at the top of a screen to reload what it shows. The installed app has no browser reload
 * button, so this is the way to ask for fresh data by hand. Touch only: with a mouse, returning to
 * the window already reloads. The page is moved directly, not through React, to stay with the finger.
 */
export function PullToRefresh({
  paneRef,
  pathname,
}: {
  paneRef: RefObject<HTMLDivElement | null>;
  pathname: string;
}) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>('idle');
  const indicatorRef = useRef<HTMLDivElement>(null);
  const path = useRef(pathname);
  path.current = pathname;

  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    let touch: { id: number; x: number; y: number } | null = null;
    let page: HTMLElement | null = null;
    let offset = 0;
    let busy = false;
    let settle = 0;
    let unmounted = false;

    const move = (to: number, animated: boolean) => {
      offset = to;
      const transition = animated ? 'transform 250ms var(--ease-ios)' : 'none';
      if (page) {
        page.style.transition = transition;
        page.style.transform = `translateY(${to}px)`;
      }
      const indicator = indicatorRef.current;
      if (indicator) {
        indicator.style.transition = `${transition}, opacity 150ms`;
        indicator.style.transform = `translateY(${(to - indicator.offsetHeight) / 2}px)`;
        indicator.style.opacity = String(Math.min(1, to / (PULL_THRESHOLD * 0.75)));
      }
    };
    /** Back to rest. A transform left behind would change how sticky and layered content renders. */
    const release = () => {
      move(0, true);
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        page?.style.removeProperty('transform');
        page?.style.removeProperty('transition');
        page = null;
        if (!unmounted) setPhase('idle');
      }, 250);
    };

    const refresh = async () => {
      if (!navigator.onLine) {
        release();
        toast({ message: 'You’re offline. Try again when you’re back online.', tone: 'error' });
        return;
      }
      busy = true;
      setPhase('refreshing');
      move(REST, true);
      const names = queriesOn(path.current);
      const filters = {
        type: 'active' as const,
        predicate: (q: { queryKey: readonly unknown[] }) => names.includes(String(q.queryKey[0])),
      };
      await Promise.all([
        qc.refetchQueries(filters),
        new Promise((done) => setTimeout(done, MIN_VISIBLE_MS)),
      ]);
      busy = false;
      release();
      if (
        qc
          .getQueryCache()
          .findAll(filters)
          .some((q) => q.state.status === 'error')
      )
        toast({ message: 'Couldn’t refresh. Try again in a moment.', tone: 'error' });
    };

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      touch =
        t && e.touches.length === 1 && !busy && pane.scrollTop <= 0
          ? { id: t.identifier, x: t.clientX, y: t.clientY }
          : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!touch) return;
      const t = Array.from(e.changedTouches).find((c) => c.identifier === touch?.id);
      if (!t) return;
      const down = t.clientY - touch.y;
      if (!page) {
        // The first move decides: sideways belongs to a shelf, upwards to scrolling.
        if (down <= 0 || Math.abs(t.clientX - touch.x) > down || !e.cancelable) {
          touch = null;
          return;
        }
        window.clearTimeout(settle);
        page = pane.firstElementChild as HTMLElement | null;
      }
      if (e.cancelable) e.preventDefault();
      const before = offset;
      move(pullOffset(down, pane.clientHeight), false);
      const ready = offset >= PULL_THRESHOLD;
      if (ready && before < PULL_THRESHOLD) navigator.vibrate?.(10);
      setPhase(ready ? 'ready' : 'pulling');
    };
    const onEnd = (e: TouchEvent) => {
      if (!touch || !Array.from(e.changedTouches).some((c) => c.identifier === touch?.id)) return;
      touch = null;
      if (!page) return;
      if (e.type === 'touchend' && offset >= PULL_THRESHOLD) void refresh();
      else release();
    };

    pane.addEventListener('touchstart', onStart, { passive: true });
    pane.addEventListener('touchmove', onMove, { passive: false });
    pane.addEventListener('touchend', onEnd);
    pane.addEventListener('touchcancel', onEnd);
    return () => {
      unmounted = true;
      window.clearTimeout(settle);
      page?.style.removeProperty('transform');
      page?.style.removeProperty('transition');
      pane.removeEventListener('touchstart', onStart);
      pane.removeEventListener('touchmove', onMove);
      pane.removeEventListener('touchend', onEnd);
      pane.removeEventListener('touchcancel', onEnd);
    };
  }, [paneRef, qc]);

  return (
    <div
      ref={indicatorRef}
      className="pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top,0px)] flex h-8 items-center justify-center text-label-secondary opacity-0"
    >
      {phase === 'refreshing' ? (
        <Spinner />
      ) : (
        phase !== 'idle' && (
          <ArrowDown
            weight="bold"
            className={cn(
              'size-5 transition-transform duration-200',
              phase === 'ready' && 'rotate-180 text-label',
            )}
            aria-hidden="true"
          />
        )
      )}
    </div>
  );
}
