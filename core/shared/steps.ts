import type { NumField } from "./fields.ts";

/** Each is about a quarter more than the one before. With less, hardly anybody notices the difference. */
const ROUND = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
/** More than this many times what is in the game is no fun. */
const MOST = 5;
/** With so few whole numbers, such as teams or rings, every one of them matters. */
const FEW = 12;
const tidy = (v: number) => Number(v.toPrecision(10));

/** All round numbers between these two. */
function rounds(from: number, to: number): number[] {
  const out: number[] = [];
  for (let ten = Math.floor(Math.log10(from)); 10 ** ten <= to; ten++) for (const n of ROUND) out.push(tidy(n * 10 ** ten));
  return out.filter((v) => v >= from && v <= to);
}

/**
 * The few values of a number that are worth choosing: round ones, far enough apart to notice.
 * `normal` is what this entry has when nobody changed it, if it is built in. `all` is what the built-in entries have.
 */
export function stepsOf(f: NumField, normal: number | undefined, all: readonly number[]): number[] {
  const known = [f.def, ...all].map(Math.abs).filter((v) => v > 0).sort((a, b) => a - b), most = known.at(-1) ?? 0;
  const whole = !f.fine && !f.step && f.max - f.min > 1 && [f.min, f.max, f.def, ...all].every(Number.isInteger);
  // What this normally is. For something that is normally 0, what others have, or else a part of what is possible.
  const usual = Math.abs(normal ?? 0) || known[known.length >> 1] || Math.max(f.max, -f.min) / MOST;
  // A share of something can always be all of it.
  const far = (end: number) => (f.step || !most || Math.abs(end) <= 1 ? end : Math.sign(end) * Math.min(Math.abs(end), tidy(rounds(most, most * MOST * 1.001).at(-1) ?? most)));
  const max = far(f.max), min = f.min < 0 ? far(f.min) : f.min;
  const keep = [...new Set([min, max, ...(normal === undefined ? [] : [normal]), ...(min <= 0 && max >= 0 ? [0] : [])])];

  const up = (end: number): number[] => {
    if (end <= 0) return [];
    if (f.step || (whole && max - min <= FEW)) { const by = f.step ?? 1; return Array.from({ length: Math.floor(end / by + 1e-6) }, (_, i) => tidy((i + 1) * by)); }
    const from = usual / 4;
    return from > end ? [] : rounds(from, end).filter((v) => !whole || Number.isInteger(v));
  };
  // Something round that is almost the same as one of those only makes people wonder.
  const near = (v: number) => keep.some((k) => k === v || (!whole || max - min > FEW ? Math.abs(k - v) < (f.step ? f.step * 0.4 : Math.abs(v) * 0.12) : false));
  const round = [...up(-min).map((v) => -v), ...up(max)].filter((v) => v > min && v < max && !near(v));
  return [...keep, ...round].sort((a, b) => a - b);
}

/** Which of these is closest, as a place in the list. */
export function nearest(steps: readonly number[], v: number): number {
  let best = 0;
  for (let i = 1; i < steps.length; i++) if (Math.abs(steps[i] - v) < Math.abs(steps[best] - v)) best = i;
  return best;
}
