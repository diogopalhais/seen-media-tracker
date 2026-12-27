import { DownloadSimple, ShareNetwork } from '@phosphor-icons/react';
import { todayLocalDateString, type WrappedResponse } from '@seen/shared';
import { useEffect, useState } from 'react';
import { drawWrapped, SHARE_LAYOUTS, type ShareFormat } from '../lib/wrappedImage.js';
import { Button } from './ui/Button.js';
import { SegmentedControl } from './ui/SegmentedControl.js';
import { Sheet } from './ui/Sheet.js';
import { Skeleton } from './ui/Skeleton.js';

const FORMAT_HINT: Record<ShareFormat, string> = {
  story: 'For Instagram stories',
  post: 'For X and Instagram posts',
};

interface Picture {
  format: ShareFormat;
  file: File;
  url: string;
}

/**
 * The year as a picture to post. It is drawn before the button is pressed, because browsers open
 * their share menu only straight after a tap.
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
  const [format, setFormat] = useState<ShareFormat>('story');
  const [picture, setPicture] = useState<Picture | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a retry draws the same picture again
  useEffect(() => {
    if (!open) return;
    let stale = false;
    let url: string | null = null;
    setError(null);
    drawWrapped(data, format, todayLocalDateString()).then(
      (blob) => {
        if (stale) return;
        url = URL.createObjectURL(blob);
        const file = new File([blob], `seen-${data.year}-${format}.jpg`, { type: blob.type });
        setPicture({ format, file, url });
      },
      () => {
        if (!stale) setError('Couldn’t make the picture. Try again.');
      },
    );
    return () => {
      stale = true;
      setPicture(null);
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, data, format, attempt]);

  const ready = picture?.format === format ? picture : null;
  const canShare = Boolean(ready && navigator.canShare?.({ files: [ready.file] }));
  const { width, height } = SHARE_LAYOUTS[format];

  const share = async () => {
    if (!ready) return;
    setError(null);
    try {
      // The picture alone: with a text beside it, some apps drop the picture or do not show up.
      await navigator.share({ files: [ready.file] });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError('Couldn’t open the share menu. Save the picture and post it from the app.');
    }
  };

  const save = () => {
    if (!ready) return;
    const link = document.createElement('a');
    link.href = ready.url;
    link.download = ready.file.name;
    link.click();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Share ${data.year}`} cancelLabel="Done">
      <div className="safe-x flex flex-col items-center gap-4 pb-6 pt-2">
        <SegmentedControl<ShareFormat>
          ariaLabel="Picture shape"
          value={format}
          onChange={setFormat}
          segments={[
            { value: 'story', label: 'Story' },
            { value: 'post', label: 'Post' },
          ]}
        />
        <div className="flex h-[min(48dvh,30rem)] items-center justify-center">
          {ready ? (
            <img
              src={ready.url}
              width={width}
              height={height}
              alt={`Your ${data.year} wrapped, with your totals and favourites`}
              className="fade-enter h-full w-auto rounded-card outline outline-1 -outline-offset-1 outline-(--image-outline)"
            />
          ) : (
            <div className="h-full" style={{ aspectRatio: `${width} / ${height}` }}>
              {!error && <Skeleton className="h-full w-full rounded-card" />}
            </div>
          )}
        </div>
        <p role="status" className="m-0 text-center text-footnote text-label-secondary">
          {error ?? FORMAT_HINT[format]}
        </p>
        <div className="flex w-full max-w-sm flex-col gap-2">
          {error && !ready ? (
            <Button variant="tinted" size="large" block onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          ) : (
            <>
              {(canShare || !ready) && (
                <Button
                  variant="filled"
                  size="large"
                  block
                  loading={!ready}
                  onClick={() => void share()}
                  icon={<ShareNetwork weight="bold" className="size-5" aria-hidden="true" />}
                >
                  Share picture
                </Button>
              )}
              {ready && (
                <Button
                  variant={canShare ? 'plain' : 'filled'}
                  size="large"
                  block
                  onClick={save}
                  icon={<DownloadSimple weight="bold" className="size-5" aria-hidden="true" />}
                >
                  Save picture
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </Sheet>
  );
}
