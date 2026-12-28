import { STEP, type Story } from "../story.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";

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

/** Report the actual owner, even when a fleet or a fort changed the outcome. */
export function planetResult({ war, last }: Pick<Seen, "war" | "last">, me: string, side: number, name: (side: number) => string): string {
  const i = last?.choices[me];
  if (!last || i === undefined || side < 0) return "";
  const planet = planetName(i), owner = war.planets[i].owner, change = last.falls.find((f) => f.planet === i);
  if (owner < 0) return "";
  if (!change) return `${name(owner)} kept ${planet}`;
  if (change.from < 0) return `${name(owner)} claimed ${planet}`;
  return `${name(owner)} took ${planet} from ${change.from === side ? "you" : name(change.from)}`;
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

/** One planet that was fought about: whose it is now, whose it was, and who came for it. */
export interface Step { planet: number; to: number; from: number; kept: boolean; mine: boolean; /** Who went there, best first. */ by: { id: string; place: number }[]; /** Two sides came just as far, so a rule decided. */ tie?: boolean; /** Free planets that one person each went to, all at once. */ all?: Step[] }
/** What the camera goes to: at most `most` planets that people fought about, the best ones last. All the others go together, first. */
export function tourOf(steps: Step[], most = 3): Step[] {
  const all = steps.flatMap((s) => s.all ?? []), fought = steps.filter((s) => !s.all), worth = (s: Step) => (s.mine ? 4 : 0) + (s === fought.at(-1) ? 3 : 0) + (s.from >= 0 && !s.kept ? 2 : 0) + Math.min(1.5, s.by.length * 0.3), best = new Set([...fought].sort((a, b) => worth(b) - worth(a)).slice(0, most)), rest = [...all, ...fought.filter((s) => !best.has(s))];
  const tour = fought.filter((s) => best.has(s));
  return rest.length ? [{ ...rest[0], by: [], all: rest }, ...tour] : tour;
}
/** Every planet that changed hands or was defended. Yours comes near the end, and the planet that everybody played for is the last one. */
export function stepsOf({ war, last }: Pick<Seen, "war" | "last">, me: string): Step[] {
  if (!last) return [];
  const by = (i: number) => last.places.filter((p) => last.choices[p.id] === i).sort((a, b) => a.place - b.place).map(({ id, place }) => ({ id, place }));
  const mine = war.sides.findIndex((s) => s.people.includes(me)), weight = (s: Step) => (s.planet === last.host ? 2 : s.mine ? 1 : 0);
  const steps: Step[] = [...last.falls.map((f) => ({ planet: f.planet, to: f.to, from: f.from, kept: false })), ...last.held.map((i) => ({ planet: i, to: war.planets[i].owner, from: war.planets[i].owner, kept: true }))]
    .filter((s) => s.to >= 0).map((s) => ({ ...s, by: by(s.planet), ...(last.level?.includes(s.planet) && { tie: true }), mine: last.choices[me] === s.planet || (mine >= 0 && (s.to === mine || s.from === mine)) }))
    .sort((a, b) => weight(a) - weight(b) || a.planet - b.planet);
  // The start of a war is a land grab: nobody was beaten there, so those flags fall together.
  const easy = steps.filter((s) => s.from < 0 && s.by.length < 2);
  return easy.length < 3 ? steps : [{ ...easy[0], all: easy, by: [] }, ...steps.filter((s) => !easy.includes(s))];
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
