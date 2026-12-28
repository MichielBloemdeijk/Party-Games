import { Lesson } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { AROUND, LAND, SIZE, isOpen } from "./map.ts";
import { TILES, tileAt } from "../../core/shared/hex.ts";
import { BUILD, type Order } from "./rules.ts";
import type { FlareState, Fx, Plan } from "./schema.ts";
import { FlareSim } from "./sim.ts";
import { PRACTICE as P, type Content } from "./spec.ts";

// Practice before a match: a tiny galaxy, with one strong fleet of yours next to a star with hardly anybody on it. You send it there, press Done, and
// see it happen. It runs on the real rules, without suns that burst, cards or a last round. See "Practice" in CONTRIBUTING.md.

/** What somebody does in one step: an order, or nothing. */
export type Command = Order | { k?: undefined };
/** The tile in this direction, in degrees. 90 is towards the camera, so that is where you are. */
const at = (ring: number, degrees: number): number => { const a = (degrees * Math.PI) / 180, d = ring * 2 * (degrees % 60 ? Math.cos(Math.PI / 6) : 1); return tileAt(Math.cos(a) * d, Math.sin(a) * d); };

export class PracticeSim extends FlareSim {
  /** Your fleet, and the star next to it. */
  readonly fleet = at(1, 60);
  readonly target = at(1, 0);
  /** All stars, for the camera. */
  readonly around = TILES.flatMap((t, i) => (t.ring === 1 || t.ring === 2 ? [i] : []));
  private me = "";
  /** Where you sent a fleet, or put one, in the round that is played now. */
  private aimed: number[] = [];
  /** The first star that you took. */
  won: number | null = null;
  /** Seconds until everybody has seen the last round. */
  private showing = 0;
  private awake = false;

  begin(me: string): void { this.me = me; this.startMatch(); this.tick(0); }
  /** You and one other, on both sides of a black hole. */
  protected override layout(): void {
    super.layout();
    const s = this.state, you = this.me, other = [...s.players.keys()].find((id) => id !== you)!;
    s.seats.splice(0, s.seats.length); s.seats.push(you, other);
    this.land = TILES.map((t) => (t.ring > 2 ? LAND.VOID : !t.ring ? LAND.HOLE : LAND.SUN));
    this.land[this.target] = this.land[at(1, 180)] = LAND.GIANT;
    this.lanes = this.land.map((v, i) => AROUND[i].reduce((n, j, k) => (isOpen(v) && j >= 0 && isOpen(this.land[j]) ? n | (1 << k) : n), 0));
    for (let i = 0; i < SIZE; i++) { s.land[i] = this.land[i]; s.lanes[i] = this.lanes[i]; s.owners[i] = s.ships[i] = s.builds[i] = s.wrecks[i] = 0; }
    for (const [o, side] of [[1, 90], [2, 270]]) {
      const home = at(2, side);
      for (const j of [home, ...AROUND[home]]) if (j >= 0 && isOpen(this.land[j])) s.owners[j] = o;
      s.builds[home] = BUILD.CORE;
    }
    s.ships[this.fleet] = P.fleet;
    s.owners[this.target] = 2; s.ships[this.target] = P.guard; s.ships[at(1, 240)] = P.other;
    for (const p of s.players.values()) p.energy = P.energy;
    this.tally(); this.beginPlanning();
  }

  override apply(id = "", command: Command = {}): void {
    if (!command.k || !this.order(id, command)) return;
    if (command.k === "undo") this.aimed.pop();
    else if (command.k === "move") this.aimed.push(command.to);
    else if (command.k === "build") this.aimed.push(command.at);
  }
  /** Until you took your first star the other one only waits, so it stays easy for whoever looks around first. */
  override tick(dt: number): void {
    if (!this.awake) for (const id of this.state.seats) if (this.state.players.get(id)?.bot && !this.draftOf(id)?.locked) this.order(id, { k: "end" });
    this.showing = Math.max(0, this.showing - dt);
    super.tick(dt);
  }
  override finish(): void {
    const s = this.state, fresh = this.aimed.filter((i) => s.owners[i] !== 1);
    this.aimed = [];
    super.finish();
    this.showing = this.film;
    this.won ??= fresh.find((i) => s.owners[i] === 1) ?? null;
  }
  wake(): void { this.awake = true; }
  /** A star that you sent a fleet to is yours, and you saw how that went. */
  get conquered(): boolean { return this.won !== null && !this.showing; }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: FlareState, content: Content, me: string, show: (f: Fx) => void, tell: (p: Plan) => void = () => {}): Lesson<PracticeSim, Fx> {
  const { name, skin, color } = live.players.get(me)!, copy = structuredClone(content), { mode } = live;
  // The other modes have more to buy, but fleets fly the same way in all of them.
  Object.assign(copy.modes[mode], { countdown: 0, suns: true, finalRound: 0, turnTime: 0, flareEvery: 0, timeLimit: 0, winBy: "last", dominion: 0 });
  Object.assign(copy.nova.main, { firstSun: 1e6, firstCard: 1e6 }); Object.assign(copy.film.main, P.film);
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit) {
      const sim = new PracticeSim({ content: copy, rng: rngFrom(7), emit, tell: (id, type, data) => { if (id === me && type === "plan") tell(data as Plan); } });
      sim.addPlayer(me, name); sim.setProfile(me, { skin, color });
      sim.state.mode = mode; sim.state.level = live.level; sim.setBotLevel("easy");
      sim.setBots(1); sim.contentChanged(); sim.begin(me);
      return sim;
    },
    over: (sim) => sim.state.phase !== "playing",
    got(sim) {
      const did = sim.conquered;
      if (did) sim.wake();
      return did;
    },
  }, show);
}
