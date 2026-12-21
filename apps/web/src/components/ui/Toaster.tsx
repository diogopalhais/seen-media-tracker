import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { dismissToast, type Toast, useCurrentToast } from '../../lib/toast.js';
import { Button } from './Button.js';

const VISIBLE_MS = 5000;
const EXIT_MS = 150;

/**
 * The one place toasts appear: above the tab bar, and above the offline banner when it shows. The
 * timer waits while the pointer or focus is on the toast and while the app is in the background.
 */
export function Toaster() {
  const current = useCurrentToast();
  // The last toast stays mounted for its exit animation.
  const [shown, setShown] = useState<Toast | null>(current);
  const [held, setHeld] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);

  useEffect(() => {
    if (current) {
      setShown(current);
      return;
    }
    setHeld(false);
    const t = setTimeout(() => setShown(null), EXIT_MS);
    return () => clearTimeout(t);
  }, [current]);

  useEffect(() => {
    const read = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, []);

  useEffect(() => {
    if (!current || held || hidden) return;
    const t = setTimeout(() => dismissToast(current.id), VISIBLE_MS);
    return () => clearTimeout(t);
  }, [current, held, hidden]);

  const view = current ?? shown;
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--tab-bar-offset)+3.75rem+0.5rem+var(--banner-space,0px))] z-40 flex justify-center px-margin lg:bottom-[calc(1rem+var(--banner-space,0px))]"
    >
      {view && (
        // biome-ignore lint/a11y/noStaticElementInteractions: hover and focus only pause the timer
        <div
          data-state={current ? 'open' : 'closed'}
          className="toast glass pointer-events-auto flex min-h-12 w-full max-w-md items-center gap-2 rounded-2xl bg-glass-strong py-0.5 pl-3 pr-1 text-subheadline"
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          {view.tone === 'error' ? (
            <WarningCircle
              weight="fill"
              className="size-5 shrink-0 text-destructive"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle
              key={view.id}
              weight="fill"
              className="check-pop size-5 shrink-0 text-success"
              aria-hidden="true"
            />
          )}
          <span className="my-2 line-clamp-2 min-w-0 flex-1 font-medium">{view.message}</span>
          {view.action && (
            <Button
              className="font-semibold"
              disabled={!current}
              onClick={() => {
                dismissToast(view.id);
                view.action?.onPress();
              }}
            >
              {view.action.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
