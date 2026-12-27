import { DownloadSimple, ShareNetwork } from '@phosphor-icons/react';
import * as RadioGroup from '@radix-ui/react-radio-group';
import { todayLocalDateString, type WrappedResponse } from '@seen/shared';
import { useEffect, useMemo, useState } from 'react';
import { posterLoader, SHARE_LAYOUTS, type ShareFormat } from '../lib/wrappedImage.js';
import { drawSlide, type SlideId, slidesFor } from '../lib/wrappedSlides.js';
import { Button } from './ui/Button.js';
import { SegmentedControl } from './ui/SegmentedControl.js';
import { Sheet } from './ui/Sheet.js';
import { Skeleton } from './ui/Skeleton.js';

const FORMAT_HINT: Record<ShareFormat, string> = {
  story: 'For Instagram stories',
  post: 'For X, up to 4 in one post, and Instagram, up to 20',
};

interface Picture {
  file: File;
  url: string;
}

function download({ file, url }: Picture) {
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
}

const canShareFiles = (files: File[]) =>
  files.length > 0 && Boolean(navigator.canShare?.({ files }));

/**
 * The year as a set of pictures to post, one at a time or all together. They are drawn before a
 * button is pressed, because browsers open their share menu only straight after a tap.
 */
export function ShareWrappedSheet({
  open,
  onOpenChange,
  data,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: WrappedResponse;
}) {
  const slides = useMemo(() => slidesFor(data), [data]);
  const [format, setFormat] = useState<ShareFormat>('story');
  const [selected, setSelected] = useState<SlideId>('summary');
  const [pictures, setPictures] = useState<Partial<Record<SlideId, Picture>>>({});
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a retry draws the same pictures again
  useEffect(() => {
    if (!open) return;
    let stale = false;
    const urls: string[] = [];
    const load = posterLoader();
    const today = todayLocalDateString();
    setError(null);
    const drawAll = async () => {
      // One after another, so the sheet stays responsive and the first ones appear early.
      for (const [i, { id }] of slides.entries()) {
        const blob = await drawSlide(id, data, format, today, load);
        if (stale) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const number = String(i + 1).padStart(2, '0');
        const file = new File([blob], `seen-${data.year}-${number}-${id}-${format}.jpg`, {
          type: blob.type,
        });
        setPictures((prev) => ({ ...prev, [id]: { file, url } }));
      }
    };
    drawAll().catch(() => {
      if (!stale) setError('Couldn’t make the pictures. Try again.');
    });
    return () => {
      stale = true;
      setPictures({});
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [open, data, slides, format, attempt]);

  const slide = slides.find((s) => s.id === selected) ?? slides[0];
  const current = slide && pictures[slide.id];
  const all = slides.flatMap((s) => pictures[s.id] ?? []);
  const complete = all.length === slides.length;
  const { width, height } = SHARE_LAYOUTS[format];
  const shareOne = current !== undefined && canShareFiles([current.file]);
  const shareAll = complete && canShareFiles(all.map((p) => p.file));

  const share = async (chosen: Picture[]) => {
    setError(null);
    try {
      // The pictures alone: with a text beside them, some apps drop them or do not show up.
      await navigator.share({ files: chosen.map((p) => p.file) });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Couldn’t open the share menu. Save the picture and post it from the app.');
    }
  };

  const saveAll = async () => {
    for (const picture of all) {
      download(picture);
      // Browsers drop downloads that start in the same instant.
      await new Promise((done) => setTimeout(done, 250));
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Share ${data.year}`} cancelLabel="Done">
      <div className="flex flex-col gap-4 pb-6 pt-2">
        <div className="safe-x">
          <SegmentedControl<ShareFormat>
            ariaLabel="Picture shape"
            value={format}
            onChange={setFormat}
            segments={[
              { value: 'story', label: 'Story' },
              { value: 'post', label: 'Post' },
            ]}
          />
        </div>
        <div className="flex h-[min(40dvh,26rem)] items-center justify-center">
          {current ? (
            <img
              key={current.url}
              src={current.url}
              width={width}
              height={height}
              alt={`${slide.label} of your ${data.year} wrapped`}
              className="fade-enter h-full w-auto rounded-card outline outline-1 -outline-offset-1 outline-(--image-outline)"
            />
          ) : (
            <div className="h-full" style={{ aspectRatio: `${width} / ${height}` }}>
              {!error && <Skeleton className="h-full w-full rounded-card" />}
            </div>
          )}
        </div>
        <RadioGroup.Root
          value={slide?.id ?? 'summary'}
          onValueChange={(v) => setSelected(v as SlideId)}
          aria-label="Design"
          orientation="horizontal"
          className="no-scrollbar flex gap-2 overflow-x-auto px-margin py-1 md:px-[var(--spacing-margin-wide)]"
        >
          {slides.map((s) => (
            <RadioGroup.Item
              key={s.id}
              value={s.id}
              className="group flex w-16 shrink-0 flex-col items-center gap-1 rounded-control text-caption1 text-label-secondary data-[state=checked]:font-semibold data-[state=checked]:text-label"
            >
              <span className="block h-20 w-16 overflow-hidden rounded-lg bg-fill ring-tint group-data-[state=checked]:ring-2">
                {pictures[s.id] && (
                  <img
                    src={pictures[s.id]?.url}
                    alt=""
                    className="h-full w-full object-cover object-[50%_40%]"
                  />
                )}
              </span>
              {s.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
        <p role="status" className="safe-x m-0 text-center text-footnote text-label-secondary">
          {error ?? FORMAT_HINT[format]}
        </p>
        <div className="safe-x mx-auto flex w-full max-w-md flex-col gap-2">
          {error && !current ? (
            <Button variant="tinted" size="large" block onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          ) : (
            <>
              <Button
                variant="filled"
                size="large"
                block
                loading={!current}
                onClick={() => {
                  if (current && shareOne) void share([current]);
                  else if (current) download(current);
                }}
                icon={
                  shareOne || !current ? (
                    <ShareNetwork weight="bold" className="size-5" aria-hidden="true" />
                  ) : (
                    <DownloadSimple weight="bold" className="size-5" aria-hidden="true" />
                  )
                }
              >
                {shareOne || !current ? 'Share picture' : 'Save picture'}
              </Button>
              <div className="flex justify-center gap-2">
                {shareAll && (
                  <Button onClick={() => void share(all)}>Share all {slides.length}</Button>
                )}
                {shareOne && <Button onClick={() => download(current)}>Save picture</Button>}
                {!shareAll && (
                  <Button disabled={!complete} onClick={() => void saveAll()}>
                    Save all {slides.length}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
