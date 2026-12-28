import { Lesson } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { Finale, armyOf } from "./finale.ts";
import { homeAt } from "./map.ts";
import type { Fx, Mine, Order, WarRoomState } from "./schema.ts";
import { WarSim } from "./sim.ts";
import { PRACTICE_MAP as MAP, type Content } from "./spec.ts";

// Practice before the last battle: your ship, and right next to it a planet with hardly anybody on it. You send your ships there, and it is yours.
// It runs on the real rules, on a small map of its own. See "Practice" in CONTRIBUTING.md.

/** What somebody does in one step: an order, or nothing. */
export type Command = Order | { k?: undefined };

/** A battle between you and one bot, who waits until you took your first planet. */
export class PracticeSim extends WarSim {
  /** Where you sent ships yourself. */
  readonly aimed = new Set<number>();
  /** The planet right next to you, and your ship. */
  readonly first = 0;
  readonly ship = 6;
  protected override keen = 0;

  override apply(id = "", command: Command = {}): void {
    if (command.k && this.order(id, command) && command.k === "send") this.aimed.add(command.to);
  }
  /** Until you took a planet nobody else builds or sends anything, so the first one stays easy, also for whoever looks around first. */
  override tick(dt: number): void {
    if (!this.keen) for (const n of this.front?.state.nodes ?? []) if (n.owner) n.ready = 0;
    super.tick(dt);
  }
  wake(): void { this.keen = MAP.keen; }
  /** A planet that you sent ships to is yours now. */
  get conquered(): boolean { return [...this.aimed].some((i) => i < this.ship && this.front!.state.nodes[i].owner === 0); }

  /** A small map in the place of the one that everybody will play on. You are the first side, and only one of the others is there. */
  small(me: string): void {
    const war = this.war!.state, mine = war.sides.find((s) => s.people.includes(me))!, other = war.sides.find((s) => s !== mine)!, gone = war.sides.filter((s) => s !== mine && s !== other).flatMap((s) => s.people);
    war.sides = [mine, other]; war.bots = war.bots.filter((id) => !gone.includes(id));
    for (const id of gone) { delete this.people[id]; super.removePlayer(id); }
    war.sides.forEach((s, i) => { s.seat = i; });
    // One planet in front of each ship, and four around the black hole. Your side has a minus, just like your home.
    const { near, middle, aside } = MAP, at = [[0, -near], [-aside, -middle], [aside, -middle], [-aside, middle], [aside, middle], [0, near]], next = [[1, 2], [0, 2, 3], [0, 1, 4], [1, 4, 5], [2, 3, 5], [3, 4]];
    war.planets = at.map(([x, y], i) => ({ ...war.planets[i], x, y, next: next[i], owner: i === this.first || i === 5 ? 1 : -1, building: "" as const, level: 0, find: "" as const }));
    const state = Finale.state(war.planets, war.sides.map((_, i) => ({ ...homeAt(i, 2), next: [i ? 5 : this.first], fleets: 0 })), 1, MAP.act);
    state.nodes.forEach((n, i) => { if (n.owner >= 0) n.armies = { [n.owner]: n.home ? armyOf(MAP.ships) : i === this.first ? armyOf(0, 0, MAP.guard) : armyOf(MAP.others) }; });
    this.front = new Finale(this.rng, state);
    this.pause = 0; this.tick(0); this.show();
  }
}

/** Practice of the battle that `live` is about to be. It never touches that. */
export function lessonOf(live: WarRoomState, content: Content, me: string, show: (f: Fx) => void, tell: (m: Mine) => void = () => {}): Lesson<PracticeSim, Fx> {
  const { name, skin, color } = live.players.get(me)!, copy = structuredClone(content), { mode } = live;
  Object.assign(copy.modes[mode], { countdown: 0, acts: 1, act: MAP.act, fleets: 0, buildings: 0, minigames: false });
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit) {
      const sim = new PracticeSim({ content: copy, rng: rngFrom(42), emit, battle: true, tell: (_, type, data) => { if (type === "mine") tell(data as Mine); } });
      sim.addPlayer(me, name); sim.setProfile(me, { skin, color });
      sim.state.mode = mode; sim.state.level = "alone";
      sim.setBots(2); sim.startMatch(); sim.small(me);
      return sim;
    },
    // Whoever holds everything for a while wins it, and then there is another one.
    over: (sim) => sim.stage !== "finale",
    got(sim) {
      const did = sim.conquered;
      if (did) sim.wake();
      return did;
    },
  }, show);
}
