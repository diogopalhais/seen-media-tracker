import * as Dialog from '@radix-ui/react-dialog';
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/cn.js';
import { AlertDialog } from './AlertDialog.js';
import { Button } from './Button.js';

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** When true, dismissing (swipe, Escape, overlay, Cancel) asks for confirmation first. */
  dirty?: boolean;
  trailing?: ReactNode;
  children: ReactNode;
  cancelLabel?: string;
}

/** A slow drag dismisses past this share of the sheet's height, a flick by its release speed. */
const DISMISS_FRACTION = 0.25;
const DISMISS_VELOCITY = 0.11; // px per ms
/** Below this travel a press is a tap, whatever its speed. */
const MIN_FLICK_PX = 10;
/** The release speed is measured over the last moments of the drag, so a pause before release counts. */
const VELOCITY_WINDOW_MS = 100;

/**
 * Bottom sheet built on Radix Dialog: focus trap, Escape and overlay dismissal for free, transform-only
 * enter/exit animations, and a light drag-to-dismiss from the grabber/header. No body scroll lock
 * tricks, which is what made the previous drawer stutter inside our scroll panes.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  dirty = false,
  trailing,
  children,
  cancelLabel = 'Cancel',
}: SheetProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [dragY, setDragY] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);
  // A sheet dismissed by drag keeps its offset for the exit animation; clear it for the next open.
  useEffect(() => {
    if (open) setDragY(0);
  }, [open]);
  const drag = useRef<{
    startY: number;
    pointerId: number;
    active: boolean;
    samples: { y: number; t: number }[];
  }>({ startY: 0, pointerId: -1, active: false, samples: [] });

  const requestClose = () => {
    if (dirty) setConfirmDiscard(true);
    else onOpenChange(false);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current.active || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // Buttons in the header must keep their own click; only the grabber and title start a drag.
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = {
      startY: e.clientY,
      pointerId: e.pointerId,
      active: true,
      samples: [{ y: e.clientY, t: performance.now() }],
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active || e.pointerId !== drag.current.pointerId) return;
    drag.current.samples.push({ y: e.clientY, t: performance.now() });
    setDragY(Math.max(0, e.clientY - drag.current.startY));
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active || e.pointerId !== drag.current.pointerId) return;
    drag.current.active = false;
    const dy = Math.max(0, e.clientY - drag.current.startY);
    const now = performance.now();
    const recent = drag.current.samples.find((s) => now - s.t <= VELOCITY_WINDOW_MS);
    const velocity = recent ? (e.clientY - recent.y) / Math.max(1, now - recent.t) : 0;
    const height = contentRef.current?.offsetHeight || Number.POSITIVE_INFINITY;
    // A cancelled pointer (the system took the gesture) never dismisses.
    const dismiss =
      e.type !== 'pointercancel' &&
      (dy > height * DISMISS_FRACTION || (dy > MIN_FLICK_PX && velocity > DISMISS_VELOCITY));
    // Leaving: exit from where the finger let go. Staying (or asking to discard): settle back up.
    if (!dismiss || dirty) setDragY(0);
    if (dismiss) requestClose();
  };

  return (
    <>
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          if (next) onOpenChange(true);
          else requestClose();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="sheet-overlay absolute inset-0 z-40 bg-overlay" />
          <Dialog.Content
            aria-describedby={undefined}
            ref={contentRef}
            // Move focus into the sheet so it is announced, without focusing a field (which would
            // raise the iOS keyboard over the sheet).
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              contentRef.current?.focus({ preventScroll: true });
            }}
            className={cn(
              'sheet-panel absolute inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92%] w-full max-w-[40rem] flex-col rounded-t-sheet bg-glass-strong text-label outline-none',
              'border border-glass-border shadow-[var(--shadow)] [-webkit-backdrop-filter:saturate(180%)_blur(28px)] [backdrop-filter:saturate(180%)_blur(28px)]',
              'md:bottom-auto md:top-[8dvh] md:max-h-[84dvh] md:rounded-sheet',
            )}
            style={
              dragY
                ? ({
                    transform: `translateY(${dragY}px)`,
                    transition: drag.current.active ? 'none' : undefined,
                    '--drag-y': `${dragY}px`,
                  } as CSSProperties)
                : undefined
            }
          >
            <div
              className="touch-none select-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <div
                className="mx-auto mt-2.5 h-[5px] w-10 rounded-full bg-label-quaternary"
                aria-hidden="true"
              />
              <div className="safe-x grid h-12 grid-cols-[1fr_auto_1fr] items-center">
                <div className="flex justify-start">
                  <Button variant="plain" onClick={requestClose} className="-ml-3">
                    {cancelLabel}
                  </Button>
                </div>
                <Dialog.Title className="m-0 truncate text-headline">{title}</Dialog.Title>
                <div className="flex justify-end">{trailing}</div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain safe-bottom">{children}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <AlertDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard changes?"
        description="Your edits have not been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => {
          setConfirmDiscard(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
