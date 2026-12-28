/**
 * The block letters of the shared pictures. Every letter fills a grid of thick strokes and thin
 * gaps, so a word can be stretched to any box and still look cut from one sheet.
 *
 * In the grids, `#` is a full cell, `a b c d` are cells with a round corner (top left, top right,
 * bottom right, bottom left), `o` is a dot in the accent colour and `.` is empty. Rows and columns
 * are strokes and gaps in turn, starting with a stroke.
 */
const GLYPHS: Record<string, string> = {
  '0': 'a#b #.# #o# #.# d#c',
  '1': '##. .#. .#. .#. ###',
  '2': '##b ..# a#c #.. ###',
  '3': '##b ..# o## ..# ##c',
  '4': '#.# #.# d## ..# ..#',
  '5': '### #.. ##b ..# ##c',
  '6': 'a## #.. ##b #o# d#c',
  '7': '##b ..# ..# ..# ..#',
  '8': 'a#b #.# ### #.# d#c',
  '9': 'a#b #o# d## ..# ##c',
  A: 'a#b #o# ### #.# #.#',
  B: '##b #o# ### #o# ##c',
  C: 'a## #.. #.. #.. d##',
  D: '##b #.# #o# #.# ##c',
  E: '### #.. ##o #.. ###',
  F: '### #.. ##o #.. #..',
  G: 'a## #.. #.# #.# d##',
  H: '#.# #.# ### #.# #.#',
  I: 'o . # # #',
  J: '..# ..# ..# #.# d#c',
  K: '#.# ##c ##. ##b #.#',
  L: '#.. #.. #.. #.. d##',
  M: 'a###b #.#.# #.#.# #.#.# #.#.#',
  N: 'a#b #.# #.# #.# #.#',
  O: 'a#b #.# #o# #.# d#c',
  P: '##b #o# ##c #.. #..',
  Q: 'a#b #.# #o# #.# d##',
  R: '##b #o# ##c ##b #.#',
  S: 'a## #.. d#b ..# ##c',
  T: '### .#. .#. .#. .#.',
  U: '#.# #.# #.# #.# d#c',
  V: '#.# #.# #.# #.# ##c',
  W: '#.#.# #.#.# #.#.# #.#.# d###c',
  X: '#.# d#c .#. a#b #.#',
  Y: '#.# #.# d#c .#. .#.',
  Z: '##b ..# a#c #.. ###',
  '&': '... .#. ### .#. ...',
  '-': '.. .. ## .. ..',
  '.': '. . . . o',
  ',': '. . . . o',
  '/': '.# .# ## #. #.',
  ' ': '',
};
const GAP = 0.55;
const SPACE = 0.7;
const HEIGHT = 3 + GAP * 2;
/** Strokes in the middle: their gaps are at the sides. */
const CENTERED: Record<string, number[]> = {
  '1': [0.6, 1, 0.6],
  T: [0.75, 1, 0.75],
  X: [1, 0.75, 1],
  Y: [0.85, 0.9, 0.85],
  '&': [0.75, 1, 0.75],
  '-': [0.5, 0.5],
  '/': [0.8, 0.8],
};

const DOT_MIN = 16;

/** Whether a cell is a hole, with strokes on both sides. */
const enclosed = (rows: string[], r: number, c: number) =>
  [c - 1, c + 1].every((n) => '#abcd'.includes(rows[r]?.[n] ?? '.'));

const upper = (value: string) => value.toUpperCase();

/** Whether every character of a text has a block letter. */
export const hasBlocks = (value: string) => [...upper(value)].every((c) => c in GLYPHS);

function columnsOf(char: string): number[] {
  const count = GLYPHS[char]?.split(' ')[0]?.length ?? 0;
  if (count === 0) return [SPACE];
  return CENTERED[char] ?? Array.from({ length: count }, (_, i) => (i % 2 === 0 ? 1 : GAP));
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** The width of a text at its natural proportions. */
export function blocksWidth(value: string, height: number): number {
  const chars = [...upper(value)];
  return (height / HEIGHT) * sum(chars.flatMap(columnsOf)) + cut(height) * (chars.length - 1);
}

/** The thin line between two letters. */
const cut = (height: number) => Math.max(2, Math.round(height * 0.045));

export interface BlockStyle {
  fill: string | ((index: number) => string);
  /** The dots. */
  dot: string;
}

/** Draws a text in block letters that fill the box exactly. */
export function drawBlocks(
  ctx: CanvasRenderingContext2D,
  value: string,
  box: { x: number; y: number; w: number; h: number },
  { fill, dot }: BlockStyle,
) {
  const chars = [...upper(value)];
  const gap = cut(box.h);
  const unit = (box.w - gap * (chars.length - 1)) / sum(chars.flatMap(columnsOf));
  const row = box.h / HEIGHT;
  // Whole pixels, so that no line shows between two cells.
  const tops = [0, 1, 1 + GAP, 2 + GAP, 2 + GAP * 2, HEIGHT].map((n) =>
    Math.round(box.y + n * row),
  );
  let x = box.x;
  chars.forEach((char, index) => {
    const widths = columnsOf(char);
    const lefts = [x];
    for (const w of widths) lefts.push((lefts.at(-1) ?? 0) + w * unit);
    x = (lefts.at(-1) ?? x) + gap;
    const colour = typeof fill === 'string' ? fill : fill(index);
    drawGlyph(ctx, GLYPHS[char]?.split(' ') ?? [], lefts.map(Math.round), tops, colour, dot);
  });
}

function drawGlyph(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  lefts: number[],
  tops: number[],
  fill: string,
  dot: string,
) {
  const solid = (r: number, c: number) => '#abcd'.includes(rows[r]?.[c] ?? '.');
  rows.forEach((cells, r) => {
    [...cells].forEach((cell, c) => {
      const x = lefts[c] ?? 0;
      const y = tops[r] ?? 0;
      const w = (lefts[c + 1] ?? x) - x;
      const h = (tops[r + 1] ?? y) - y;
      const small = Math.min(w, h);
      ctx.fillStyle = fill;
      if (solid(r, c)) {
        const corner = 'abcd'.indexOf(cell);
        ctx.beginPath();
        ctx.roundRect(
          x,
          y,
          w,
          h,
          [0, 1, 2, 3].map((i) => (i === corner ? small : 0)),
        );
        ctx.fill();
        return;
      }
      // Round the inside of a bend, where two strokes meet around an empty cell.
      const radius = small / 2;
      for (const [dy, dx] of [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ] as const) {
        if (!solid(r + dy, c) || !solid(r, c + dx) || !solid(r + dy, c + dx)) continue;
        const cx = dx < 0 ? x : x + w;
        const cy = dy < 0 ? y : y + h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - dx * radius, cy);
        ctx.quadraticCurveTo(
          cx - dx * radius * 0.15,
          cy - dy * radius * 0.15,
          cx,
          cy - dy * radius,
        );
        ctx.fill();
      }
      // In small letters a dot would close the hole it sits in.
      if (cell === 'o' && (small >= DOT_MIN || !enclosed(rows, r, c))) {
        ctx.fillStyle = dot;
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, small / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  });
}
