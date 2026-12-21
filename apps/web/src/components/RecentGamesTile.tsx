import type { LibraryItemSummary } from '@seen/shared';
import { MediaTypeGlyph, Poster } from './ui/Media.js';

/** All games as one grid card: the four latest covers, and a tap that shows only games. */
export function RecentGamesTile({
  games,
  onOpen,
}: {
  games: LibraryItemSummary[];
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Recently played. Show all games"
      className="pressable poster-hover flex w-full flex-col gap-2 rounded-card text-left focus-visible:outline-offset-4"
    >
      <span className="relative block w-full">
        <span className="grid aspect-[2/3] w-full grid-cols-2 grid-rows-2 gap-1.5 rounded-card bg-bg-elevated p-1.5 shadow-[var(--shadow-poster)]">
          {games.slice(0, 4).map((game) => (
            <Poster
              key={game.id}
              src={game.posterUrl}
              alt={game.title}
              decorative
              radius="rounded-[calc(var(--radius-card)-0.375rem)]"
              className="!aspect-auto min-h-0"
            />
          ))}
        </span>
        <MediaTypeGlyph mediaType="game" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-subheadline font-semibold text-label">Recently played</span>
        <span className="truncate text-footnote text-label-secondary">
          {games
            .slice(0, 4)
            .map((g) => g.title)
            .join(', ')}
        </span>
      </span>
    </button>
  );
}
