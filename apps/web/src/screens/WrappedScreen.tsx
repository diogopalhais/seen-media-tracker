import { BlossomCarousel } from '@blossom-carousel/react';
import {
  CalendarBlank,
  CalendarDots,
  Fire,
  type Icon,
  Scales,
  ShareNetwork,
  Sparkle,
} from '@phosphor-icons/react';
import {
  formatPlaytime,
  todayLocalDateString,
  WrappedParamsSchema,
  type WrappedResponse,
  type WrappedTitle,
  wrappedYear,
} from '@seen/shared';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ShareWrappedSheet } from '../components/ShareWrappedSheet.js';
import { Button } from '../components/ui/Button.js';
import { Backdrop, EmptyState, Poster, RatingBadge } from '../components/ui/Media.js';
import { IconCircleButton, Screen } from '../components/ui/NavBar.js';
import { ShelfHeader } from '../components/ui/PosterRow.js';
import { Skeleton } from '../components/ui/Skeleton.js';
import { ApiError } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { formatDayMonth, plural } from '../lib/format.js';
import { MEDIA_KINDS } from '../lib/mediaKinds.js';
import { useBack } from '../lib/nav.js';
import { posterKey } from '../lib/preview.js';
import { useWrappedQuery } from '../lib/queries.js';
import { yearCovers, yearSummary } from '../lib/wrappedImage.js';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** The owner's year in numbers: totals, favourites, months, most watched and habits. */
export function WrappedScreen() {
  const params = WrappedParamsSchema.safeParse(useParams());
  const today = todayLocalDateString();
  const year = params.success ? params.data.year : wrappedYear(today);
  const query = useWrappedQuery(year);
  const back = useBack('/library');
  const navigate = useNavigate();
  const data = query.data;
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <Screen
      title={`${year} wrapped`}
      transparent
      onBack={back}
      backLabel="Library"
      trailing={
        data?.first && (
          <IconCircleButton
            aria-label="Share"
            aria-haspopup="dialog"
            onClick={() => setShareOpen(true)}
          >
            <ShareNetwork weight="bold" className="size-5" aria-hidden="true" />
          </IconCircleButton>
        )
      }
    >
      {!data && query.isError ? (
        <div className="pt-20">
          <EmptyState
            icon={<Sparkle />}
            title={`Couldn’t load ${year}`}
            message={query.error instanceof ApiError ? query.error.message : 'Try again.'}
            action={
              <Button variant="tinted" onClick={() => void query.refetch()}>
                Retry
              </Button>
            }
          />
        </div>
      ) : !data ? (
        <WrappedSkeleton />
      ) : (
        <div key={year} className="fade-enter">
          {data.first === null ? (
            <div className="pt-20">
              <EmptyState
                icon={<Sparkle />}
                title={`Nothing logged in ${year}`}
                message="Your favourites and totals appear here once you log something from this year."
                action={
                  <Button variant="filled" onClick={() => navigate('/search')}>
                    Search
                  </Button>
                }
              />
            </div>
          ) : (
            <YearInNumbers data={data} first={data.first} today={today} />
          )}
          <OtherYears years={data.years} current={year} />
        </div>
      )}
      {data?.first && (
        <ShareWrappedSheet open={shareOpen} onOpenChange={setShareOpen} data={data} />
      )}
    </Screen>
  );
}

function YearInNumbers({
  data,
  first,
  today,
}: {
  data: WrappedResponse;
  first: WrappedTitle;
  today: string;
}) {
  const { totals, year } = data;
  const covers = yearCovers(data);

  return (
    <>
      <Backdrop src={null} ambientSrc={covers[0]?.posterUrl ?? null} layout="hero">
        <div className="flex flex-col items-center pt-12 text-center">
          <CoverFan titles={covers} />
          <p
            className="m-0 mt-6 text-[5.5rem] font-bold leading-none tracking-[-0.05em] tabular-nums"
            aria-hidden="true"
          >
            {year}
          </p>
          <p className="m-0 mt-2 max-w-sm text-balance text-title3 text-label">
            {yearSummary(data, today)}
          </p>
        </div>
      </Backdrop>

      <div className="mx-auto flex max-w-4xl flex-col gap-10 pt-8">
        <div className="safe-x grid grid-cols-2 gap-3 md:grid-cols-4">
          {totals.movies > 0 && (
            <Stat
              icon={MEDIA_KINDS.movie.icon}
              iconClass="text-kind-movie"
              value={totals.movieMinutes > 0 ? formatPlaytime(totals.movieMinutes) : totals.movies}
              label={totals.movieMinutes > 0 ? 'of movies' : 'movies'}
            />
          )}
          {totals.series > 0 && (
            <Stat
              icon={MEDIA_KINDS.tv.icon}
              iconClass="text-kind-tv"
              value={totals.episodes > 0 ? totals.episodes : totals.series}
              label={totals.episodes > 0 ? 'episodes' : 'series'}
            />
          )}
          {totals.games > 0 && (
            <Stat
              icon={MEDIA_KINDS.game.icon}
              iconClass="text-kind-game"
              value={totals.playMinutes > 0 ? formatPlaytime(totals.playMinutes) : totals.games}
              label={totals.playMinutes > 0 ? 'of recorded play' : 'games'}
            />
          )}
          <Stat
            icon={CalendarDots}
            iconClass="text-label-secondary"
            value={totals.days}
            label={totals.days === 1 ? 'active day' : 'active days'}
          />
        </div>

        {data.favourites.length > 0 && <Favourites titles={data.favourites} />}

        <MonthChart months={data.months} />

        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-0">
          {data.topSeries.length > 0 && (
            <TopList
              title="Most watched series"
              titles={data.topSeries}
              value={(t) => plural(t.episodes, 'episode')}
            />
          )}
          {data.topGames.length > 0 && (
            <TopList
              title="Most played games"
              titles={data.topGames}
              value={(t) => formatPlaytime(t.minutes)}
            />
          )}
          {data.genres.length > 0 && <Genres genres={data.genres} />}
          <Moments data={data} first={first} />
        </div>
      </div>
    </>
  );
}

/** Up to three covers held like cards, the favourite in front. */
function CoverFan({ titles }: { titles: WrappedTitle[] }) {
  const places = [
    'relative z-10',
    'absolute inset-0 -translate-x-[55%] -rotate-8 scale-85',
    'absolute inset-0 translate-x-[55%] rotate-8 scale-85',
  ];
  return (
    <div className="relative w-32 sm:w-36" aria-hidden="true">
      {titles.map((t, i) => (
        <div key={t.id} className={places[i]}>
          <Poster
            src={t.posterUrl}
            alt={t.title}
            decorative
            className="shadow-[var(--shadow-poster)]"
          />
        </div>
      ))}
    </div>
  );
}

function Stat({
  icon: Icon,
  iconClass,
  value,
  label,
}: {
  icon: Icon;
  iconClass: string;
  value: ReactNode;
  label: string;
}) {
  return (
    <div className="card flex flex-col p-4">
      <Icon weight="fill" className={cn('size-5', iconClass)} aria-hidden="true" />
      <span className="display mt-4 text-title1 tabular-nums">{value}</span>
      <span className="text-footnote text-label-secondary">{label}</span>
    </div>
  );
}

function Favourites({ titles }: { titles: WrappedTitle[] }) {
  return (
    <section aria-label="Your favourites">
      <ShelfHeader title="Your favourites" subtitle="Highest rated by you" />
      <BlossomCarousel
        as="ul"
        className="no-scrollbar -my-2 mx-0 flex snap-x list-none gap-3 overflow-x-auto px-margin py-2 [scroll-padding-inline:var(--spacing-margin)] md:px-[var(--spacing-margin-wide)] md:[scroll-padding-inline:var(--spacing-margin-wide)]"
      >
        {titles.map((t) => (
          <li key={t.id} className="w-36 shrink-0 snap-start">
            <Link
              to={`/library/${t.id}`}
              className="pressable poster-hover flex flex-col gap-1.5 rounded-card no-underline"
            >
              <Poster src={t.posterUrl} shared={posterKey(t)} alt={t.title} decorative />
              <span className="flex flex-col">
                <span className="truncate text-footnote font-semibold text-label" title={t.title}>
                  {t.title}
                </span>
                <span className="flex items-center justify-between gap-2 text-footnote tabular-nums text-label-secondary">
                  {t.releaseYear ?? MEDIA_KINDS[t.mediaType].label}
                  <RatingBadge rating={t.rating} showLabel={false} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </BlossomCarousel>
    </section>
  );
}

/** One column per month, each with its value on top; the busiest month carries the accent. */
function MonthChart({ months }: { months: number[] }) {
  const max = Math.max(...months);
  const busiest = months.indexOf(max);
  return (
    <section aria-label="Month by month">
      <ShelfHeader
        title={`${MONTHS[busiest]} was your busiest month`}
        subtitle="Titles watched or played each month"
      />
      <div className="safe-x">
        <ul className="card m-0 flex list-none gap-1 p-4 sm:gap-2">
          {months.map((n, i) => (
            <li key={MONTHS[i]} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="visually-hidden">{`${MONTHS[i]}: ${plural(n, 'title')}`}</span>
              <span
                className="flex h-36 w-full flex-col items-center justify-end gap-1"
                aria-hidden="true"
              >
                {n > 0 && (
                  <>
                    <span
                      className={cn(
                        'text-caption1 tabular-nums',
                        i === busiest ? 'font-semibold text-label' : 'text-label-secondary',
                      )}
                    >
                      {n}
                    </span>
                    <span
                      className={cn(
                        'w-full max-w-6 rounded-t-[4px]',
                        i === busiest ? 'bg-tint' : 'bg-label-tertiary',
                      )}
                      style={{ height: `${(n / max) * 82}%` }}
                    />
                  </>
                )}
              </span>
              <span className="text-caption1 text-label-secondary" aria-hidden="true">
                {MONTHS[i]?.[0]}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A row in a card: the poster, what it is about, and a link to the title. */
function TitleRow({
  title,
  detail,
  lead,
  note,
}: {
  title: WrappedTitle;
  detail: ReactNode;
  lead?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <li className="not-first:border-t not-first:border-separator">
      <Link
        to={`/library/${title.id}`}
        className="pressable focus-inset flex min-h-[4.5rem] items-center gap-3 px-4 py-2 no-underline hover:bg-fill-secondary"
      >
        {lead}
        <Poster
          src={title.posterUrl}
          shared={posterKey(title)}
          alt={title.title}
          decorative
          radius="rounded-md"
          className="w-9 shrink-0"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          {note && <span className="text-footnote text-label-secondary">{note}</span>}
          <span className="truncate text-subheadline font-semibold text-label" title={title.title}>
            {title.title}
          </span>
          <span className="text-footnote tabular-nums text-label-secondary">{detail}</span>
        </span>
      </Link>
    </li>
  );
}

function TopList({
  title,
  titles,
  value,
}: {
  title: string;
  titles: WrappedTitle[];
  value: (t: WrappedTitle) => string;
}) {
  return (
    <section aria-label={title} className="md:mb-10">
      <ShelfHeader title={title} />
      <div className="safe-x">
        <ol className="card m-0 list-none overflow-hidden p-0">
          {titles.map((t, i) => (
            <TitleRow
              key={t.id}
              title={t}
              detail={value(t)}
              lead={
                <span className="w-4 shrink-0 text-center text-subheadline tabular-nums text-label-secondary">
                  {i + 1}
                </span>
              }
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

function Genres({ genres }: { genres: WrappedResponse['genres'] }) {
  const max = genres[0]?.titles ?? 1;
  return (
    <section aria-label="Top genres" className="md:mb-10">
      <ShelfHeader title="Top genres" />
      <div className="safe-x">
        <ul className="card m-0 flex list-none flex-col gap-4 p-4">
          {genres.map((g, i) => (
            <li key={g.name} className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3 text-subheadline">
                <span className="min-w-0 truncate" title={g.name}>
                  {g.name}
                </span>
                <span className="shrink-0 text-footnote tabular-nums text-label-secondary">
                  {plural(g.titles, 'title')}
                </span>
              </span>
              <span
                className={cn('h-2 rounded-r-[4px]', i === 0 ? 'bg-tint' : 'bg-label-tertiary')}
                style={{ width: `${(g.titles / max) * 100}%` }}
                aria-hidden="true"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Moments({ data, first }: { data: WrappedResponse; first: WrappedTitle }) {
  const { streak, disagreement } = data;
  const icon = (I: Icon) => (
    <I weight="fill" className="size-5 shrink-0 text-label-secondary" aria-hidden="true" />
  );
  return (
    <section aria-label="Moments" className="md:mb-10">
      <ShelfHeader title="Moments" />
      <div className="safe-x">
        <ul className="card m-0 list-none overflow-hidden p-0">
          <TitleRow
            title={first}
            lead={icon(CalendarBlank)}
            note="First of the year"
            detail={formatDayMonth(first.firstOn)}
          />
          {disagreement && (
            <TitleRow
              title={disagreement}
              lead={icon(Scales)}
              note="Where you disagreed most"
              detail={`You ${disagreement.rating}, people ${disagreement.tmdbRating.average?.toFixed(1)}`}
            />
          )}
          {streak && (
            <li className="border-t border-separator flex min-h-[4.5rem] items-center gap-3 px-4 py-2">
              {icon(Fire)}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-footnote text-label-secondary">Longest streak</span>
                <span className="text-subheadline font-semibold">
                  {plural(streak.days, 'day')} in a row
                </span>
                <span className="text-footnote text-label-secondary">
                  {formatDayMonth(streak.from)} – {formatDayMonth(streak.to)}
                </span>
              </span>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function OtherYears({ years, current }: { years: number[]; current: number }) {
  if (!years.some((y) => y !== current)) return null;
  return (
    <nav aria-label="Other years" className="mx-auto mt-10 max-w-4xl md:mt-0">
      <ShelfHeader title="Other years" />
      <ul className="safe-x m-0 flex list-none flex-wrap gap-2">
        {years
          .filter((y) => y !== current)
          .map((y) => (
            <li key={y}>
              <Link
                to={`/library/wrapped/${y}`}
                replace
                className="pressable hit-target flex items-center justify-center rounded-full bg-fill px-4 text-subheadline tabular-nums text-label no-underline hover:bg-label-quaternary"
              >
                {y}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}

/** Shaped like the covers, the year and the totals, so nothing moves when they load. */
function WrappedSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="flex flex-col items-center pt-[4.5rem]">
        <Skeleton className="aspect-[2/3] w-32 rounded-card sm:w-36" />
        <Skeleton className="mt-6 h-[5.5rem] w-52" />
        <Skeleton className="mt-2 h-6 w-64" />
      </div>
      <div className="safe-x mx-auto grid max-w-4xl grid-cols-2 gap-3 pt-8 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-list" />
        ))}
      </div>
    </div>
  );
}
