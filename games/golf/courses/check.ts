import { rngFrom } from "../../../core/shared/random.ts";
import { holeFrom } from "../course.ts";
import { defaultContent } from "../library.ts";
import { STAGE } from "../schema.ts";
import { GolfSim } from "../sim.ts";

/** What a hole has to be like, measured with bots. The tests check it for every hole, and look.ts shows it. */
export const LIMITS = {
  /** This part of the bots gets in before the time is up. */ in: 0.85,
  /** Seconds until the first one is in. */ first: [2, 22],
  /** Seconds until half of them are in. */ half: [4, 35],
  /** Shots of whoever is in the middle. */ shots: [1, 7],
} as const;
export interface Report { errors: string[]; in: number; first: number; half: number; shots: number; splashes: number; ace: number; size: string }

const middleOf = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? Infinity;
/** Bots play one hole `times` times, eight at once and with the full time for everybody. */
export function check(id: string, times = 6): Report {
  const content = defaultContent(), hole = holeFrom(content.holes[id].map), level = Object.values(content.levels)[0];
  content.levels = { one: { ...level, holes: id } }; Object.assign(content.modes.rush, { lastCall: 120, countdown: 0 });
  const firsts: number[] = [], came: number[] = [], shots: number[] = []; let splashes = 0, ace = 0, all = 0;
  for (let n = 0; n < times; n++) {
    let start = 0, first = 0;
    const sim = new GolfSim({ content, rng: rngFrom(n + 1), emit: (f) => {
      if (f.k === "splash") splashes++;
      if (f.k !== "sunk") return;
      const t = sim.state.clock - start; first ||= t; came.push(t); shots.push(f.shots); if (f.shots === 1) ace++;
    } });
    sim.setBots(8); sim.toLobby(); sim.startMatch(); all += 8;
    while (sim.state.stage !== STAGE.play) sim.tick(1 / 60);
    start = sim.state.clock;
    while (sim.state.stage === STAGE.play) sim.tick(1 / 60);
    firsts.push(first || Infinity);
  }
  return { errors: hole.errors, in: came.length / all, first: middleOf(firsts), half: middleOf([...came, ...Array(all - came.length).fill(Infinity)]), shots: middleOf(shots), splashes: splashes / all, ace: ace / all, size: `${hole.cols}x${hole.rows}` };
}
/** What is wrong with it, in words. */
export function complaints(r: Report): string[] {
  const out = [...r.errors], range = (what: string, v: number, [a, b]: readonly [number, number]) => { if (v < a || v > b) out.push(`${what} is ${v.toFixed(1)}, and should be between ${a} and ${b}`); };
  if (r.in < LIMITS.in) out.push(`only ${Math.round(r.in * 100)}% of the bots get in`);
  range("the first one in", r.first, LIMITS.first); range("half of them in", r.half, LIMITS.half); range("the number of shots", r.shots, LIMITS.shots);
  return out;
}
