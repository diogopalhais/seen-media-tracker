/**
 * The light in the shared pictures. Each picture is a dark room lit by one title: the colours come
 * from its poster, and a function of the position says how bright every point is. The brightness runs
 * through a ramp of those colours, which gives the glowing edges.
 */

export interface Palette {
  /** Hues of the poster in oklch degrees: the strongest one, and one that stands apart from it. */
  main: number;
  accent: number;
  /** For words on the dark: the main hue, very light. */
  tint: string;
  soft: string;
}

export type Light = (x: number, y: number) => number;

type Rgb = [number, number, number];

function oklch(l: number, c: number, hue: number): Rgb {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = (v: number) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, s)) * 255);
  };
  return [
    channel(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    channel(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    channel(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  ];
}

/** Chroma and hue of a colour. */
function chromaHue(r: number, g: number, b: number): [number, number] {
  const [R, G, B] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
}

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;

const BINS = 24;
const BIN = 360 / BINS;
/** Below this chroma a colour looks grey, and its hue means nothing. */
const GREY = 0.045;
const MIN_APART = 60;

const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The two hues that fill most of a picture, from its pixels. A grey picture gets `fallback`. */
export function huesOf(pixels: Uint8ClampedArray, fallback: number): [number, number] {
  const bins = new Array<number>(BINS).fill(0);
  for (let i = 0; i < pixels.length; i += 4) {
    const [chroma, hue] = chromaHue(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0);
    if (chroma > GREY) {
      const bin = Math.floor(hue / BIN) % BINS;
      // Squared, so a small vivid shape counts for more than skin, wood and shadow.
      bins[bin] = (bins[bin] ?? 0) + chroma ** 2;
    }
  }
  const strongest = Math.max(...bins);
  if (strongest < (pixels.length / 4) * 0.0002) return [fallback, (fallback + 80) % 360];
  const main = (bins.indexOf(strongest) + 0.5) * BIN;
  let accent = (main + 75) % 360;
  let weight = strongest * 0.12;
  bins.forEach((w, i) => {
    const hue = (i + 0.5) * BIN;
    if (w > weight && apart(hue, main) >= MIN_APART) {
      weight = w;
      accent = hue;
    }
  });
  return [main, accent];
}

export function paletteOf(image: ImageBitmap | null, fallback: number): Palette {
  let [main, accent] = [fallback, (fallback + 80) % 360];
  if (image) {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 36;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(image, 0, 0, 24, 36);
      [main, accent] = huesOf(ctx.getImageData(0, 0, 24, 36).data, fallback);
    }
  }
  return {
    main,
    accent,
    tint: css(oklch(0.92, 0.1, main)),
    soft: css(oklch(0.83, 0.045, main)),
  };
}

/** Dark, then the main hue, then the accent. Muted, so the light stays behind the words and covers. */
function ramp({ main, accent }: Palette): Uint8ClampedArray {
  const stops: [number, Rgb][] = [
    [0, oklch(0.15, 0.018, main)],
    [0.22, oklch(0.24, 0.055, main)],
    [0.45, oklch(0.4, 0.105, main)],
    [0.62, oklch(0.48, 0.095, accent)],
    [0.82, oklch(0.55, 0.075, accent)],
    [1, oklch(0.61, 0.06, accent)],
  ];
  const out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const next = Math.max(
      1,
      stops.findIndex(([at]) => at >= t),
    );
    const [from, a] = stops[next - 1] as [number, Rgb];
    const [to, b] = stops[next] as [number, Rgb];
    const f = (t - from) / (to - from);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = (a[c] ?? 0) + ((b[c] ?? 0) - (a[c] ?? 0)) * f;
  }
  return out;
}

/** Paints a light on a canvas of one pixel per `cell`, to be scaled up. */
export function paintLight(
  palette: Palette,
  light: Light,
  area: { width: number; height: number; top: number; cell: number },
): HTMLCanvasElement {
  const { width, height, top, cell } = area;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width / cell);
  canvas.height = Math.ceil(height / cell);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  const image = ctx.createImageData(canvas.width, canvas.height);
  const colours = ramp(palette);
  let at = 0;
  for (let row = 0; row < canvas.height; row++)
    for (let column = 0; column < canvas.width; column++) {
      const v = light((column + 0.5) * cell, top + (row + 0.5) * cell);
      const i = Math.round(Math.min(1, Math.max(0, v)) * 255) * 3;
      image.data[at++] = colours[i] ?? 0;
      image.data[at++] = colours[i + 1] ?? 0;
      image.data[at++] = colours[i + 2] ?? 0;
      image.data[at++] = 255;
    }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

function lattice(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483629);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Soft hills between 0 and 1, about `size` apart. The same seed gives the same hills. */
export function hills(x: number, y: number, size: number, seed: number): number {
  const fx = x / size;
  const fy = y / size;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = smooth(0, 1, fx - ix);
  const ty = smooth(0, 1, fy - iy);
  const upper = lattice(ix, iy, seed) * (1 - tx) + lattice(ix + 1, iy, seed) * tx;
  const lower = lattice(ix, iy + 1, seed) * (1 - tx) + lattice(ix + 1, iy + 1, seed) * tx;
  return upper * (1 - ty) + lower * ty;
}

/** Turns a distance into glowing lines `period` apart, like the heights on a map. */
export const contours = (distance: number, period: number) =>
  (0.5 + 0.5 * Math.cos((distance / period) * Math.PI * 2)) ** 1.6;

/** Distance to the edge of a rounded box; negative inside it. */
export function boxDistance(
  x: number,
  y: number,
  box: { x: number; y: number; w: number; h: number },
  radius = 0,
): number {
  const dx = Math.abs(x - box.x - box.w / 2) - box.w / 2 + radius;
  const dy = Math.abs(y - box.y - box.h / 2) - box.h / 2 + radius;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
}
