import { rngFrom } from "../../../core/shared/random.ts";
import { think } from "../bots.ts";
import { copyDraft } from "../drafts.ts";
import { planAhead } from "../foresight.ts";
import { defaultContent } from "../library.ts";
import type { Mood } from "../minds.ts";
import type { Order, World } from "../rules.ts";
import type { Content } from "../spec.ts";
import { FlareSim } from "../sim.ts";
import { antiyoy } from "./antiyoy.ts";
import { first } from "./first.ts";

/** Somebody who can play: one of the rivals, or a mind, perhaps with mistakes. */
export interface Fighter { name: string; cls?: string; mind?: Mood; plans?: number; /** Plays bolder against a single enemy, like the bots in the game. */ bold?: boolean; blunder?: number; laziness?: number }
export interface Job { fighters: Fighter[]; level: string; seed: number; mode?: string; /** Other settings than the built-in ones. This match may change them. */ content?: Content }
export interface Result { winner: number; /** Per fighter, 0 when the match never ended. */ place: number[]; share: number[]; rounds: number; capped: boolean; broke: number[]; built: Record<string, number>[] }

const RIVALS: Record<string, (w: World, me: number, energy: number, rng: () => number, danger: number) => Order | null> = { first, antiyoy };

/** Plays a whole match without waiting, with the real rules. */
export function play({ fighters, level, seed, mode = "conquest", content = defaultContent() }: Job): Result {
  const rng = rngFrom(seed), dice = rngFrom(seed + 77), broke = fighters.map(() => 0), built: Record<string, number>[] = fighters.map(() => ({}));
  Object.assign(content.modes[mode], { turnTime: 0, countdown: 0, winsNeeded: 1 });
  let capped = false;
  const sim = new FlareSim({ content, rng, emit: (f) => { if (f.k === "end") capped = true; if (f.k === "broke") broke[Number(f.id)]++; } }), s = sim.state;
  sim.setBots(0);
  fighters.forEach((_, n) => sim.addPlayer(String(n), String(n)));
  fighters.forEach((f, n) => { if (f.cls) sim.setClass(String(n), f.cls); });
  let places = new Map<string, number>();
  sim.onResult = (r) => { places = new Map(r.players.map((p) => [p.id, p.place])); };
  sim.setMode(mode); sim.setLevel(level); sim.startMatch(); sim.tick(0.001);
  const share = fighters.map(() => 0);
  let rounds = 0;
  while (s.phase === "playing" && rounds++ < 400) {
    const seats = [...s.seats], danger = s.flareIn === 1 ? s.flareDir : -1;
    const began = seats.map((id) => sim.draftOf(id)).find((d) => d), copy = began && copyDraft(began);
    seats.forEach((id, n) => {
      const f = fighters[Number(id)], d = sim.draftOf(id);
      if (!d || !s.players.get(id)?.alive) return;
      if (f.mind && f.plans! > 1) {
        const start = copyDraft(copy!);
        for (const o of planAhead({ world: (x) => sim.worldOf(x), start, energyOf: (x) => s.players.get(seats[x - 1])!.energy, danger, rng: dice }, d, n + 1, f.bold ? sim.mood(n + 1, f.mind) : f.mind, f.plans!)) if (sim.order(id, o) && o.k === "build") built[Number(id)][o.what] = (built[Number(id)][o.what] ?? 0) + 1;
        return;
      }
      for (let k = 0; k < 70; k++) {
        if (f.laziness && dice() < f.laziness) break;
        const w = sim.worldOf(d), o = f.mind ? think(w, n + 1, d.energy, f.mind, dice, danger, f.blunder) : RIVALS[f.name](w, n + 1, d.energy, dice, danger);
        if (!o || !sim.order(id, o)) break;
        if (o.k === "build") built[Number(id)][o.what] = (built[Number(id)][o.what] ?? 0) + 1;
      }
    });
    sim.finish();
    sim.tick(0.001);
    fighters.forEach((_, n) => { share[n] += s.players.get(String(n))!.kos / 100; });
  }
  const place = fighters.map((_, n) => places.get(String(n)) ?? 0), first = place.filter((p) => p === 1).length;
  return { place, winner: first === 1 ? place.indexOf(1) : -1, share: share.map((v) => v / rounds), rounds, capped, broke, built };
}
