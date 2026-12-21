import { CheckCircle } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { cn } from '../lib/cn.js';

const CONFIRM_MS = 700;

/**
 * Keeps showing `value` as it was when `hold` was called until the tick has been seen. Without it the
 * card would already name the following episode while the tick for this one is on screen.
 */
export function useConfirmHold<T>(value: T): [T, () => void] {
  const [held, setHeld] = useState<{ value: T } | null>(null);
  useEffect(() => {
    if (!held) return;
    const t = setTimeout(() => setHeld(null), CONFIRM_MS);
    return () => clearTimeout(t);
  }, [held]);
  return [held ? held.value : value, () => setHeld({ value })];
}

/**
 * One-tap check for the next episode. After a tap it shows the tick for a moment and ignores more
 * taps, because the card moves on to the following episode and a double tap would mark that too.
 */
export function MarkWatchedButton({
  label,
  onMark,
  held = false,
  className,
}: {
  /** Names the episode: "Mark S2 E5 watched". */
  label: string;
  onMark: () => void;
  /** Keep the tick on screen while the next episode is still loading. */
  held?: boolean;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), CONFIRM_MS);
    return () => clearTimeout(t);
  }, [confirming]);
  const done = confirming || held;
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={done || undefined}
      onClick={() => {
        if (done) return;
        setConfirming(true);
        onMark();
      }}
      className={cn(
        'hit-target pressable focus-inset flex shrink-0 items-center justify-center rounded-full [--press-scale:0.92]',
        done ? 'text-success' : 'text-label-tertiary hover:text-tint',
        className,
      )}
    >
      {done ? (
        <CheckCircle weight="fill" className="check-pop size-8" aria-hidden="true" />
      ) : (
        <CheckCircle className="size-8" aria-hidden="true" />
      )}
    </button>
  );
}
