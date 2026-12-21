import {
  type EpisodePointer,
  type EpisodeWatch,
  formatEpisode,
  todayLocalDateString,
} from '@seen/shared';
import { ApiError } from './api.js';
import { useSetEpisodesWatchedMutation } from './queries.js';
import { toast } from './toast.js';

/** Season screen address that opens at one episode. `basePath` is the series screen. */
export function episodePath(basePath: string, p: EpisodePointer): string {
  return `${basePath}/season/${p.seasonNumber}?episode=${p.episodeNumber}`;
}

function failureMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Couldn’t save that. Try again in a moment.';
}

/**
 * Ticks and unticks episodes with feedback: a toast that says what happened and offers Undo, and an
 * error toast when the server refuses. Every place that tracks episodes goes through here.
 */
export function useTrackEpisodes(tmdbId: number | undefined, itemId: string | undefined) {
  const mutation = useSetEpisodesWatchedMutation(tmdbId ?? 0, itemId);

  const send = async (body: Parameters<typeof mutation.mutateAsync>[0]): Promise<boolean> => {
    try {
      await mutation.mutateAsync(body);
      return true;
    } catch (err) {
      toast({ message: failureMessage(err), tone: 'error' });
      return false;
    }
  };

  /** Pass only episodes that are not ticked yet: Undo unticks exactly these. Resolves to success. */
  const mark = (episodes: EpisodePointer[], message?: string): Promise<boolean> => {
    if (episodes.length === 0) return Promise.resolve(true);
    // A short tap where the platform supports it (Android); iOS ignores it.
    navigator.vibrate?.(10);
    toast({
      message: message ?? `${formatEpisode(episodes[0] as EpisodePointer)} watched`,
      action: { label: 'Undo', onPress: () => void send({ episodes, watched: false }) },
    });
    return send({ episodes, watched: true, watchedOn: todayLocalDateString() });
  };

  /** Undo restores the original watch dates, one request per date. */
  const unmark = (watches: EpisodeWatch[], message: string): Promise<boolean> => {
    if (watches.length === 0) return Promise.resolve(true);
    const pointer = ({ seasonNumber, episodeNumber }: EpisodeWatch) => ({
      seasonNumber,
      episodeNumber,
    });
    toast({
      message,
      action: {
        label: 'Undo',
        onPress: () => {
          for (const watchedOn of new Set(watches.map((w) => w.watchedOn)))
            void send({
              episodes: watches.filter((w) => w.watchedOn === watchedOn).map(pointer),
              watched: true,
              watchedOn,
            });
        },
      },
    });
    return send({ episodes: watches.map(pointer), watched: false });
  };

  return { mark, unmark, mutation };
}
