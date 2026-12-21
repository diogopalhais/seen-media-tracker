import type { LibraryItemSummary } from '@seen/shared';

export type GridEntry =
  | { kind: 'item'; item: LibraryItemSummary }
  | { kind: 'games'; games: LibraryItemSummary[] };

/**
 * Grid entries with all games as one tile. Steam adds play time every hour, so single games would
 * fill the top of a list sorted by date. The tile sits where the latest game belongs by date; while
 * that place is on a page that has not loaded (`more`), it is left out. One game stays a normal card.
 */
export function groupGames(
  items: LibraryItemSummary[],
  games: LibraryItemSummary[],
  more: boolean,
): GridEntry[] {
  // An older API ignores the filter and still sends games.
  const entries: GridEntry[] = items
    .filter((item) => item.mediaType !== 'game')
    .map((item) => ({ kind: 'item', item }));
  const latest = games[0];
  if (!latest) return entries;
  const older = entries.findIndex(
    (e) => e.kind === 'item' && e.item.lastWatchedOn <= latest.lastWatchedOn,
  );
  if (older === -1 && more) return entries;
  entries.splice(
    older === -1 ? entries.length : older,
    0,
    games.length === 1 ? { kind: 'item', item: latest } : { kind: 'games', games },
  );
  return entries;
}
