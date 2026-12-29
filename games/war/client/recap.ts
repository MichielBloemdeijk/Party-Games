import { STEP, type Story } from "../story.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { fightWords } from "./aim.ts";

/** Nothing waits for you: you picked a planet, or you do not play this time. A returning player with a seat must rejoin the game. */
export function canWaitAboard(s: Seen, me: string): boolean {
  if (!s.here.includes(me) || s.people[me].bot) return false;
  if (s.stage === "choose") return s.chosen.includes(me);
  if (s.stage === "result") return !!s.last && !s.last.places.some((p) => p.id === me);
  if (s.stage === "twist") return !s.war.sides[s.war.chooser]?.people.includes(me);
  return s.stage === "play" && !!s.round?.invited && !s.round.invited.includes(me);
}

/** Settlement moves the campaign clock forward before the result is shown. */
export function finishedTurn({ war, last }: Pick<Seen, "war" | "last">) {
  if (!last?.gains) return { chapter: war.chapter, turn: war.turn - 1 };
  return { chapter: war.phase === "finale" ? war.chapter : war.chapter - 1, turn: war.rules.turns };
}

/** How the planet that you went for ended, in the words of its fight. */
export function planetResult({ war, last }: Pick<Seen, "war" | "last">, me: string, side: number, name: (side: number) => string): string {
  const i = last?.choices[me];
  if (!last || i === undefined || side < 0) return "";
  const fight = (war.fights ?? []).find((f) => f.planet === i);
  // The header says who has the planet now. The card below says what that means for you.
  return fight ? fightWords(fight, -1, name).title.replace(/!$/, "") : war.planets[i].owner === side ? `${name(side)} kept ${planetName(i)}` : "";
}

/** A player who left after voting no longer counts towards the total. */
export const readyCount = (s: Seen): number => s.go.filter((id) => s.here.includes(id) && !s.people[id]?.bot).length;

/** Titles come from the server, including tie breaks. Partners stand together. */
export function champions({ emperor, standing }: Pick<Seen["war"], "emperor" | "standing">, battle: boolean) {
  const stars = { side: emperor, titles: ["stars" as const] }, crowns = { side: standing, titles: ["battle" as const] };
  if (battle) return [crowns];
  return emperor === standing ? [{ side: emperor, titles: [...stars.titles, ...crowns.titles] }] : [stars, crowns];
}

/** Only compare scores we actually recorded. The battle graph samples every ten seconds. */
export function comeback(war: Pick<Seen["war"], "emperor" | "standing">, story: Pick<Story, "stars" | "crowns" | "acts" | "games">, battle: boolean) {
  const turn = story.games.filter((g) => g.turn > 0);
  const last = turn.findIndex((g) => g.chapter === turn.at(-1)?.chapter);
  const act = Math.ceil(((story.acts.at(-1) ?? 0) - 0.001) / STEP);
  const rank = (scores: number[] | undefined, side: number) => {
    if (!scores || scores.filter((v) => v === scores[side]).length !== 1) return 1;
    return scores.filter((v) => v > scores[side]).length + 1;
  };
  const stars = battle || last <= 0 ? 1 : rank(story.stars[last], war.emperor);
  const crowns = act <= 0 || act >= story.crowns.length - 1 ? 1 : rank(story.crowns[act], war.standing);
  if (stars <= 1 && crowns <= 1) return null;
  return stars > crowns ? { side: war.emperor, from: stars, during: "chapter" } : { side: war.standing, from: crowns, during: "act" };
}

/** A planet away from your own fights that got another owner, or that held. `id` is whose flag it is. */
export interface Step { planet: number; to: number; from: number; kept: boolean; id: string }
/** Everything that happened where you were not, for one picture of the whole map. `own` are the planets of your own fights. */
export function elsewhere({ war, last }: Pick<Seen, "war" | "last">, own: number[]): Step[] {
  if (!last) return [];
  const best = (planet: number, side: number) => last.places.filter((p) => last.choices[p.id] === planet && war.sides[side].people.includes(p.id)).sort((a, b) => a.place - b.place)[0]?.id ?? war.sides[side].people[0];
  const changed = new Map(last.falls.map((f) => [f.planet, { ...f, kept: false }])), held = (war.fights ?? []).filter((f) => f.to >= 0 && f.to === f.from && !changed.has(f.planet)).map((f) => ({ planet: f.planet, to: f.to, from: f.from, kept: true }));
  return [...changed.values(), ...held].filter((s) => s.to >= 0 && !own.includes(s.planet)).sort((a, b) => a.planet - b.planet).map((s) => ({ ...s, id: best(s.planet, s.to) }));
}

/** Everybody in order, the way the scores of the game count it: the winners share the first place. */
export function standings({ sides, emperor, standing }: Pick<Seen["war"], "sides" | "emperor" | "standing">, crowns: number[], battle: boolean): { side: number; place: number; score: number; crowns: number }[] {
  const first = new Set(battle ? [standing] : [emperor, standing]), points = (i: number) => (battle ? crowns[i] ?? 0 : sides[i].stars), rest = sides.map((_, i) => i).filter((i) => !first.has(i));
  const row = (side: number, place: number) => ({ side, place, score: points(side), crowns: crowns[side] ?? 0 });
  return [...[...first].map((i) => row(i, 1)), ...rest.sort((a, b) => points(b) - points(a)).map((i) => row(i, 1 + first.size + rest.filter((j) => points(j) > points(i)).length))];
}

const tenth = (v: number) => Math.round(v * 10) / 10;
/** When the winner of the battle got ahead for good, as something you can say. Only what the graph really shows. */
export function turning(story: Pick<Story, "crowns" | "acts">, side: number): string {
  const rows = story.crowns, ahead = (r: number[]) => r.every((v, i) => i === side || v < r[side]);
  if (rows.length < 4 || !ahead(rows.at(-1)!)) return "";
  const back = rows.findLastIndex((r) => !ahead(r)), at = back * STEP;
  // At the very start everybody has the same.
  if (back <= 1) return "ahead from start to finish";
  if (back >= rows.length - 4) return `took the lead in the last ${(rows.length - 1 - back) * STEP} seconds`;
  const act = story.acts.findLastIndex((a) => a <= at + 0.01) + 1;
  return act > 0 && act === story.acts.length ? "took the lead in the last act" : act > 0 ? `in front since act ${act}` : "";
}

/** One stretch of the story, told as a race: the score of every side at every moment, and what those moments are called. */
export interface Leg { kind: "star" | "crown"; rows: number[][]; parts: { at: number; text: string }[] }
export function legsOf(story: Pick<Story, "stars" | "crowns" | "acts" | "games">, battle: boolean): Leg[] {
  const turns = story.games.filter((g) => g.turn > 0), last = story.acts.length - 1;
  const stars: Leg = { kind: "star", rows: story.stars, parts: turns.flatMap((g, i) => (g.chapter !== turns[i - 1]?.chapter ? [{ at: i, text: `Chapter ${g.chapter}` }] : [])) };
  const crowns: Leg = { kind: "crown", rows: story.crowns, parts: story.acts.map((at, i) => ({ at: at / STEP, text: `${battle ? "" : "Last battle: "}${i && i === last ? "last act" : `act ${i + 1}`}` })) };
  return [...(battle ? [] : [stars]), crowns].filter((l) => l.rows.length > 3);
}
/** The scores somewhere between two moments. */
export const between = (rows: number[][], at: number): number[] => { const i = Math.max(0, Math.min(rows.length - 1, Math.floor(at))), a = rows[i], b = rows[i + 1] ?? a, k = Math.min(1, at - i); return a.map((v, s) => v + (b[s] - v) * k); };

/** How far somebody was behind the next one, or why they lost with the same score. */
export function behindBy(rows: ReturnType<typeof standings>, side: number, battle: boolean, name: (side: number) => string): string {
  const me = rows.find((r) => r.side === side), next = me && rows.findLast((r) => r.place < me.place);
  if (!me || !next || me.place === 1) return "";
  const d = tenth(next.score - me.score), what = battle ? "crown" : "star";
  return d > 0 ? `${d} ${what}${d === 1 ? "" : "s"} behind ${name(next.side)}` : d < 0 ? (battle ? `More crowns than ${name(next.side)}, but no planets` : "") : `As many ${what}s as ${name(next.side)}`;
}
