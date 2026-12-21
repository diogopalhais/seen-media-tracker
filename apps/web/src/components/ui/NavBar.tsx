import { CaretLeft } from '@phosphor-icons/react';
import {
  type ButtonHTMLAttributes,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useNavigationType } from 'react-router';
import { cn } from '../../lib/cn.js';

export interface ScreenProps {
  title: string;
  /** Large title that collapses into the bar on scroll (root screens). */
  large?: boolean;
  onBack?: (() => void) | undefined;
  backLabel?: string;
  trailing?: ReactNode;
  /** Rendered under the title inside the bar area (e.g. a search field). */
  accessory?: ReactNode;
  /** Let the content run under a transparent bar (hero screens). The bar turns to glass once scrolled. */
  transparent?: boolean;
  children: ReactNode;
  className?: string;
  animate?: boolean;
}

/** Whether the tab pane holding a screen is the visible one. Screens outside a pane count as active. */
export const PaneActiveContext = createContext(true);

/** The first screen after launch keeps focus where the browser put it; later navigations move it. */
let launched = false;

/** Circular glass icon button for navigation bars. */
export function IconCircleButton({
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'glass pressable hit-target flex size-11 items-center justify-center rounded-full shadow-none [--press-scale:0.92] hover:bg-glass-strong',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Screen = navigation bar + content. The bar is sticky and translucent; on root screens the
 * large title sits in the content and the compact title fades in once it scrolls under the bar.
 */
export function Screen({
  title,
  large = false,
  onBack,
  backLabel = 'Back',
  trailing,
  accessory,
  transparent = false,
  children,
  className,
  animate,
}: ScreenProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(!large && !transparent);
  const active = useContext(PaneActiveContext);
  // Back (POP) restores a screen that was already there: no slide in from the right.
  const pushed = useNavigationType() !== 'POP';

  // Name the page after the visible screen, so tabs, history and screen readers say where you are.
  useEffect(() => {
    if (active) document.title = title ? `${title} · Seen` : 'Seen';
  }, [active, title]);

  // After a navigation, start reading and tabbing from the new screen's heading, not the page top.
  // Mount only: switching back to a tab restores its screen and leaves focus on the tab bar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per screen mount by design
  useEffect(() => {
    if (launched && active) headingRef.current?.focus({ preventScroll: true });
    launched = true;
  }, []);

  useEffect(() => {
    if (!large && !transparent) return;
    const el = sentinelRef.current;
    if (!el) return;
    const pane = el.closest<HTMLElement>('[data-pane]');
    const target: HTMLElement | Window = pane ?? window;
    const BAR = 52;
    // Collapse once the large title has scrolled under the bar (root screens), or after a short scroll (hero screens).
    const read = () => {
      const y = pane ? pane.scrollTop : window.scrollY;
      const threshold = large ? Math.max(8, el.offsetTop + el.offsetHeight - BAR) : 72;
      setCollapsed(y > threshold);
    };
    read();
    target.addEventListener('scroll', read, { passive: true });
    return () => target.removeEventListener('scroll', read);
  }, [large, transparent]);

  const showTitle = collapsed || (!large && !transparent);

  return (
    <div className={cn('flex min-h-full flex-col', animate && pushed && 'screen-enter', className)}>
      <header
        className={cn(
          'sticky top-0 z-30 safe-top transition-[box-shadow,background-color] duration-200',
          // Root and hero screens: the bar overlays the content (no reserved row) and only shows once collapsed.
          (large || transparent) &&
            'h-[calc(3.25rem+env(safe-area-inset-top,0px))] -mb-[calc(3.25rem+env(safe-area-inset-top,0px))]',
          collapsed
            ? 'bar-material hairline-b'
            : large || transparent
              ? 'pointer-events-none bg-transparent'
              : 'bg-bg-grouped',
        )}
      >
        <div className="safe-x grid h-[3.25rem] grid-cols-[1fr_auto_1fr] items-center">
          {/* The bar itself is pointer-events-none on hero screens; its controls must stay tappable. */}
          <div className="pointer-events-auto flex justify-start">
            {onBack && (
              <IconCircleButton onClick={onBack} aria-label={`Back to ${backLabel}`}>
                <CaretLeft weight="bold" className="size-5" aria-hidden="true" />
              </IconCircleButton>
            )}
          </div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className={cn(
              'm-0 truncate text-center text-headline outline-none transition-opacity duration-200',
              showTitle ? 'opacity-100' : 'opacity-0',
            )}
          >
            {title}
          </h1>
          <div className="pointer-events-auto flex justify-end gap-2">
            {large && !collapsed ? null : trailing}
          </div>
        </div>
        {accessory && !large && <div className="safe-x pb-2">{accessory}</div>}
      </header>

      {large && (
        <div
          ref={sentinelRef}
          className="safe-x safe-top flex items-center justify-between gap-3 pb-3 [padding-top:calc(env(safe-area-inset-top,0px)+0.75rem)]"
        >
          <p className="display m-0 min-w-0 truncate text-large-title" aria-hidden="true">
            {title}
          </p>
          {trailing && (
            <div
              inert={collapsed}
              className={cn(
                'flex shrink-0 items-center gap-2 transition-opacity duration-150',
                collapsed && 'pointer-events-none opacity-0',
              )}
            >
              {trailing}
            </div>
          )}
        </div>
      )}
      {transparent && !large && (
        <div ref={sentinelRef} className="-mt-[3.25rem] h-[3.25rem]" aria-hidden="true" />
      )}
      {accessory && large && (
        <div
          className={cn(
            'sticky z-20 safe-x pb-3 pt-1 transition-[background-color] duration-200',
            collapsed ? 'bar-material hairline-b' : 'bg-bg-grouped',
          )}
          style={{ top: 'calc(3.25rem + env(safe-area-inset-top, 0px))' }}
        >
          {accessory}
        </div>
      )}

      <div
        className={
          'flex-1 pb-[calc(var(--tab-bar-offset)+3.75rem+1.5rem+var(--banner-space,0px))] lg:pb-[calc(1.5rem+var(--banner-space,0px))]'
        }
      >
        {children}
      </div>
    </div>
  );
}
