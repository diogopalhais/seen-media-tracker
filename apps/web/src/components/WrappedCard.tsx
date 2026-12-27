import { CaretRight } from '@phosphor-icons/react';
import type { WrappedResponse } from '@seen/shared';
import { Link } from 'react-router';
import { yearCovers } from '../lib/wrappedImage.js';
import { Poster } from './ui/Media.js';

/** The way into the yearly summary, on top of the library in December and January. */
export function WrappedCard({ data }: { data: WrappedResponse }) {
  if (data.first === null) return null;
  const covers = yearCovers(data);
  return (
    <div className="safe-x mb-6 md:max-w-2xl">
      <Link
        to={`/library/wrapped/${data.year}`}
        className="card pressable flex items-center gap-4 p-3 no-underline"
      >
        <span className="flex shrink-0 -space-x-6">
          {covers.map((t) => (
            <Poster
              key={t.id}
              src={t.posterUrl}
              alt={t.title}
              decorative
              radius="rounded-lg"
              className="w-12 ring-2 ring-bg-grouped-secondary"
            />
          ))}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-headline text-label">Your {data.year} wrapped</span>
          <span className="text-footnote text-label-secondary">
            Favourites, busiest months and more
          </span>
        </span>
        <CaretRight
          weight="bold"
          className="size-4 shrink-0 text-label-tertiary"
          aria-hidden="true"
        />
      </Link>
    </div>
  );
}
