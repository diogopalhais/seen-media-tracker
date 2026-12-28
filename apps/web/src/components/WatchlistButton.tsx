import { BookmarkSimple } from '@phosphor-icons/react';
import type { TitleDetails } from '@seen/shared';
import { ApiError } from '../lib/api.js';
import { useSetWatchlistMutation } from '../lib/queries.js';
import { Button } from './ui/Button.js';

/** Saves a title that has not been started, or takes it off the watchlist again. */
export function WatchlistButton({
  title,
}: {
  title: Pick<TitleDetails, 'mediaType' | 'tmdbId' | 'inWatchlist'>;
}) {
  const save = useSetWatchlistMutation(title);
  const saved = title.inWatchlist;
  return (
    <>
      <Button
        variant="glass"
        size="large"
        shape="pill"
        className="w-full max-w-md"
        icon={
          <BookmarkSimple weight={saved ? 'fill' : 'bold'} className="size-5" aria-hidden="true" />
        }
        onClick={() => save.mutate(!saved)}
      >
        {saved ? 'Remove from Watchlist' : 'Add to Watchlist'}
      </Button>
      {save.error && (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {save.error instanceof ApiError
            ? save.error.message
            : 'Couldn’t save. Try again in a moment.'}
        </p>
      )}
    </>
  );
}
