import { Link } from 'react-router';
import { cn } from '../lib/cn.js';
import type { Stamp } from '../lib/wrappedStory.js';
import { ShelfHeader } from './ui/PosterRow.js';

const INKS = ['text-destructive', 'text-kind-tv', 'text-kind-movie', 'text-kind-game'];
const TURNS = ['-rotate-1', 'rotate-1', '-rotate-[0.5deg]', 'rotate-[1.5deg]', '-rotate-[1.5deg]'];

/** The habits of the year as ink stamps, a little crooked. Those about a title link to it. */
export function WrappedStamps({ stamps }: { stamps: Stamp[] }) {
  if (stamps.length === 0) return null;
  return (
    <section aria-label="Your habits">
      <ShelfHeader title="Your habits" subtitle="Stamps you earned this year" />
      <ul className="safe-x m-0 grid list-none grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stamps.map((stamp, i) => {
          const shape = cn(
            'flex h-full min-h-24 flex-col justify-center gap-1 rounded-card border-[3px] border-current px-4 py-3 text-center no-underline outline outline-1 -outline-offset-[7px] outline-current/60',
            INKS[i % INKS.length],
            TURNS[i % TURNS.length],
          );
          const content = (
            <>
              <span className="text-headline font-bold caps">{stamp.name}</span>
              <span className="text-pretty text-footnote text-label">{stamp.line}</span>
            </>
          );
          return (
            <li key={stamp.id}>
              {stamp.title ? (
                <Link to={`/library/${stamp.title.id}`} className={cn(shape, 'pressable')}>
                  {content}
                </Link>
              ) : (
                <div className={shape}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
