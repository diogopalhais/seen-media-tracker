import type { WrappedResponse, WrappedSign as WrappedSignId } from '@seen/shared';
import { useEffect, useRef, useState } from 'react';
import { type Constellation as Shape, SIGNS, signReason } from '../lib/wrappedStory.js';

/** The stars of a sign. The lines draw themselves once, when the drawing first comes into view. */
function Constellation({ stars, lines }: Shape) {
  const ref = useRef<SVGSVGElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setDrawn(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <svg
      ref={ref}
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-drawn={drawn}
      className="constellation w-full max-w-64 overflow-visible"
    >
      {lines.map(([a, b], i) => {
        const from = stars[a];
        const to = stars[b];
        if (!from || !to) return null;
        return (
          <line
            key={`${a}-${b}`}
            x1={from[0]}
            y1={from[1]}
            x2={to[0]}
            y2={to[1]}
            pathLength={1}
            style={{ transitionDelay: `${Math.min(i, 12) * 40}ms` }}
          />
        );
      })}
      {stars.map(([x, y], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.2} />
      ))}
    </svg>
  );
}

/** The year's sign on its own patch of night sky, dark in both themes. */
export function WrappedSign({ data, id }: { data: WrappedResponse; id: WrappedSignId }) {
  const sign = SIGNS[id];
  return (
    <section aria-label="Your sign" className="safe-x">
      <div
        className="flex flex-col items-center gap-6 rounded-list px-6 py-8 text-center text-white md:flex-row md:gap-12 md:px-12 md:text-left"
        style={{
          backgroundImage: `linear-gradient(hsl(${sign.hue} 45% 9%), hsl(${sign.hue} 48% 19%))`,
        }}
      >
        <Constellation stars={sign.stars} lines={sign.lines} />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="m-0 text-subheadline text-white/75">Your sign for {data.year}</p>
          <h2 className="display m-0 text-large-title">{sign.name}</h2>
          <p className="m-0 text-balance text-body">{sign.line}</p>
          <p className="m-0 text-footnote text-white/75">{signReason(data)}</p>
        </div>
      </div>
    </section>
  );
}
