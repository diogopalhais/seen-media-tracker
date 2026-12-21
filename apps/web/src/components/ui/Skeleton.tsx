import { cn } from '../../lib/cn.js';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton', className)} />;
}

export function PosterGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="poster-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder list
        <div key={i} className="flex flex-col gap-1">
          <Skeleton className="aspect-[2/3] w-full rounded-card" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-2/5" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 p-margin" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder list
        <div key={i} className="flex items-center gap-2">
          <Skeleton className="h-[4.5rem] w-12 rounded-control" />
          <div className="flex flex-1 flex-col gap-1">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Shaped like TitleHero (backdrop, centred poster, title, meta, action), so nothing moves when it loads. */
export function HeroSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="aspect-[4/3] max-h-80 w-full sm:aspect-[16/9]" />
      <div className="safe-x relative -mt-44 flex flex-col items-center">
        <Skeleton className="aspect-[2/3] w-36 rounded-card sm:w-40" />
        <Skeleton className="mt-5 h-8 w-48" />
        <Skeleton className="mt-2 h-4 w-40" />
        <Skeleton className="mt-6 h-12 w-full max-w-md rounded-full" />
      </div>
    </div>
  );
}
