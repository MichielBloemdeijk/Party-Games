import type { Fighter, Job } from "./arena.ts";
import { changeOf, judge, shareOf, type Played, type Share } from "./stats.ts";

const pct = (v: number, digits = 1) => `${(100 * v).toFixed(digits)}%`;
const cell = (s: Share) => (s.n ? `${pct(s.share, 0)} ±${(100 * s.margin).toFixed(0)}` : "-");

/** Lines up columns. The first one is text, the others are numbers. */
export function grid(rows: string[][]): string {
  const wide = rows[0].map((_, i) => Math.max(...rows.map((r) => (r[i] ?? "").length)));
  return rows.map((r) => "  " + r.map((c, i) => (i ? c.padStart(wide[i]) : c.padEnd(wide[i]))).join("   ").trimEnd()).join("\n");
}

export interface View { traits: Record<string, string[]>; balanced: string[]; levels: string[]; players: number; slack: number }

/** The whole answer for one set of settings. */
export function report(played: Played[], v: View): string {
  const fair = 1 / v.players, out: string[] = [], has = (t: string, x: string) => (f: Fighter) => f[t] === x;
  const open = played.filter((p) => !p.outcome.place.includes(1)).length;
  if (open) out.push(`${open} matches ended without a winner.`);
  for (const t of v.balanced) {
    const list = v.traits[t].map((x) => ({ x, s: shareOf(played, has(t, x)) })).sort((a, b) => b.s.share - a.s.share), stats = Object.keys(list.find(({ s }) => s.n)?.s.stats ?? {});
    out.push(`${t.toUpperCase()}: matches won, where ${pct(fair)} is fair and ${pct(fair * (1 - v.slack))} to ${pct(fair * (1 + v.slack))} is fine`,
      grid([["", "won", "margin", ...stats, "verdict"], ...list.map(({ x, s }) => [x, pct(s.share), `±${(100 * s.margin).toFixed(1)}`, ...stats.map((k) => s.stats[k]?.toFixed(2) ?? "-"), judge(s, fair, v.slack)])]));
    for (const o of Object.keys(v.traits)) if (o !== t) out.push(`${t} by ${o}`, grid([["", ...v.traits[o]], ...list.map(({ x }) => [x, ...v.traits[o].map((y) => cell(shareOf(played, (f) => f[t] === x && f[o] === y)))])]));
    if (v.levels.length > 1) out.push(`${t} by level`, grid([["", ...v.levels], ...list.map(({ x }) => [x, ...v.levels.map((l) => cell(shareOf(played, (f: Fighter, j: Job) => f[t] === x && j.level === l)))])]));
  }
  const rest = Object.keys(v.traits).filter((t) => !v.balanced.includes(t));
  if (rest.length) out.push("The other traits, which do not have to be equal", grid([["", "won"], ...rest.flatMap((t) => v.traits[t].map((x) => [`${t} ${x}`, cell(shareOf(played, has(t, x)))]))]));
  return out.join("\n\n");
}

/** How often the row beats the column. */
export function duelTable(played: Played[], trait: string, list: string[]): string {
  const against = (a: string, b: string) => shareOf(played.filter(({ job }) => job.fighters.some((f) => f[trait] === a) && job.fighters.some((f) => f[trait] === b)), (f) => f[trait] === a);
  return `ONE AGAINST ONE: how often the row beats the column, with the same other traits\n\n${grid([["", ...list], ...list.map((a) => [a, ...list.map((b) => (a === b ? "-" : cell(against(a, b))))])])}`;
}

/** What a change of settings does. Both lists have to be the same matches, in the same order. */
export function compare(before: Played[], after: Played[], v: View): string {
  const fair = 1 / v.players;
  return v.balanced.map((t) => `${t.toUpperCase()}: matches won before and after\n\n${grid([["", "before", "after", "change", "margin", "", "verdict"], ...v.traits[t].map((x) => {
    const has = (f: Fighter) => f[t] === x, [a, b] = [before, after].map((p) => shareOf(p, has)), { by, margin } = changeOf(before, after, has);
    return [x, pct(a.share), pct(b.share), `${by > 0 ? "+" : ""}${(100 * by).toFixed(1)}`, `±${(100 * margin).toFixed(1)}`, Math.abs(by) > margin ? (by > 0 ? "stronger" : "weaker") : "none seen", `${judge(a, fair, v.slack)} -> ${judge(b, fair, v.slack)}`];
  })])}`).join("\n\n");
}
