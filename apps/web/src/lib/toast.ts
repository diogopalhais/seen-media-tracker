import { useSyncExternalStore } from 'react';

export interface ToastInput {
  message: string;
  tone?: 'success' | 'error';
  /** One follow-up, usually Undo. The toast closes when it is used. */
  action?: { label: string; onPress: () => void };
}

export interface Toast extends ToastInput {
  id: number;
}

const listeners = new Set<() => void>();
let current: Toast | null = null;
let lastId = 0;

function set(next: Toast | null) {
  current = next;
  for (const l of listeners) l();
}

/** Shows one short confirmation above the tab bar. A new toast replaces the one on screen. */
export function toast(input: ToastInput): void {
  lastId += 1;
  set({ ...input, id: lastId });
}

/** Closes the toast, unless a newer one has already replaced it. */
export function dismissToast(id: number): void {
  if (current?.id === id) set(null);
}

export function useCurrentToast(): Toast | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
