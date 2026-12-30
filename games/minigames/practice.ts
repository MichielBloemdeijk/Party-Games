import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { BAR } from "./rules/airlock.ts";
import { READY } from "./rules/bitterbal.ts";
import { wayOf } from "./rules/chairs.ts";
import { spout, yard } from "./cheers.ts";
import { LANDED, openingHeight } from "./rules/chute.ts";
import { course, nearest } from "./rules/course.ts";
import { cab } from "./rules/lift.ts";
import { JUMP } from "./rules/photo.ts";
import { TAPED } from "./rules/rocket.ts";
import { shadowLength, shadowOf } from "./rules/shade.ts";
import { CALM } from "./rules/sheep.ts";
import type { Command, Fx, PartyState, Player } from "./schema.ts";
import { PartySim } from "./sim.ts";
import type { Content, MiniId } from "./spec.ts";

// Practice before a round: the same rules, with only you and three easy bots, and the first target within three seconds. See "Practice" in CONTRIBUTING.md.

/** You see how you fell, and then you try again. */
const SHOW = 0.5;

/** What a try remembers about you, next to the rules. `far` is how much you did, `last` when you pressed something, and `was` how you were one step ago. */
interface Try { sim: PartySim; me: string; p: Player; far: number; at: number; last: number; was: { score: number; meter: number; tag: number; a: number } }
type Did = (t: Try, fx: readonly Fx[], cmd: Command) => boolean;
const doing = (fx: readonly Fx[], what: string, id?: string): boolean => fx.some((f) => f.k === "do" && f.what === what && (id === undefined || f.id === id));
const turned = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** The rocket that you hold, in Midnight. */
const held = ({ sim, p }: Try) => (p.hold ? sim.state.things.get(p.hold) : undefined);

/** When you did the one thing that a minigame is about. You must have pressed something just before it, so nobody else can do it for you. */
const GOT: Record<MiniId, Did> = {
  // It was on your back, and now it is not. Or you flew into somebody with it.
  rocket: ({ me, p, was }, fx) => (was.tag === TAPED && p.tag === 0 && p.alive && doing(fx, "pass")) || fx.some((f) => f.k === "out" && f.by === me),
  bitterbal: ({ me }, fx) => doing(fx, "bite", me),
  magnets: ({ me }, fx) => fx.some((f) => f.k === "do" && f.what === "flip" && f.id === me && f.a > 0),
  sheep: ({ me }, fx) => fx.some((f) => f.k === "out" && f.by === me),
  airlock: ({ p, was }, fx) => doing(fx, "close") && p.alive && (p.tag === BAR || was.tag === BAR),
  // Spray to move forward, then let go while still steering along the track.
  chairs: ({ sim, p, was, far }, _fx, cmd) => {
    if (cmd.a || far < 4 || p.score <= was.score || p.meter <= was.meter || p.stun > 0) return false;
    const at = nearest(course(sim.state.r), p.x, p.y), mx = sim.W.mirror ? -cmd.mx : cmd.mx;
    return (at.dx * mx + at.dy * cmd.my) * wayOf(p.tag) > 0.1;
  },
  chute: ({ p }) => p.tag === LANDED && p.score > 0,
  blanket: ({ me }, fx) => fx.some((f) => f.k === "do" && f.what === "heave" && f.id === me && f.n > 1),
  cheers: ({ me }, fx) => doing(fx, "serve", me),
  tiles: (t) => t.p.alive && t.far >= 3,
  behind: ({ me }, fx) => doing(fx, "bank", me),
  // The one in your hands turned away from you, and now it points at somebody.
  midnight: (t) => { const r = held(t); return !!r && t.far > 0.9 && t.sim.up().some(([id, q]) => id !== t.me && turned(Math.atan2(q.y - r.y, q.x - r.x), r.a) < 0.25); },
  // The dog jumped for your sausage, or the game credited you with the fall.
  walkies: ({ me, sim }, fx) => fx.some((f) => {
    if (f.k === "out") return f.by === me;
    if (f.k !== "do" || f.what !== "leap" || f.id === me) return false;
    const things = sim.state.things;
    for (const dog of things.values()) if (dog.kind === "dog" && dog.owner === f.id) return things.get(dog.target)?.owner === me;
    return false;
  }),
  shade: (t) => t.far > 0.8,
  swapshot: ({ me }, fx) => doing(fx, "shot", me) && doing(fx, "swap"),
  photo: ({ p }) => p.score > 0,
  date: ({ me }, fx) => doing(fx, "charm", me),
  // A paid ride or jump. Staying outside when the lift crashes also pays a point.
  lift: ({ p, was }) => (p.tag === 1 || p.tag === 2) && p.score > was.score,
  tooslow: ({ me }, fx) => fx.some((f) => f.k === "greet" && f.kind === "five" && (f.id === me || f.other === me)),
};
/** What `far` counts, per step of the rules. */
const FAR: { [K in MiniId]?: (t: Try, dt: number, fx: readonly Fx[], cmd: Command) => number } = {
  chairs: ({ sim, p, was }, _dt, _fx, cmd) => (cmd.a && p.meter < was.meter ? Math.max(0, p.score - was.score) * course(sim.state.r).long : 0),
  tiles: ({ p, was }) => (p.hold ? 0 : Math.max(0, p.meter - was.meter)),
  // How far you turned the rocket in your hands.
  midnight: (t) => { const r = held(t), a = t.was.a; t.was.a = r?.a ?? NaN; return r && !Number.isNaN(a) ? turned(r.a, a) : 0; },
  shade: ({ p }, dt) => (p.tag === 1 ? dt : 0),
};

/** Keep the first target in place and the gates open while the player reads.
 * Only this local try waits. The room keeps counting down. */
const WAIT_FOR_INPUT = new Set<MiniId>(["magnets", "sheep", "chairs", "walkies", "lift", "cheers"]);
class MiniLesson extends Lesson<PartySim, Fx> {
  private started = -1;
  override step(cmd: Command, dt: number): void {
    const id = this.sim.id;
    if (this.started !== this.tries && WAIT_FOR_INPUT.has(id)) {
      if (!cmd.mx && !cmd.my && !cmd.a && !((id === "sheep" || id === "walkies") && cmd.b)) return;
      this.started = this.tries;
    }
    super.step(cmd, dt);
  }
}

/** Practice of the round that `live` is about to be. It never touches that. */
export function lessonOf(live: PartyState, content: Content, me: string, show: (f: Fx) => void): Lesson<PartySim, Fx> {
  const { mode, level } = live, { name, skin, color, cls } = live.players.get(me)!, copy = structuredClone(content), id = copy.modes[mode].game;
  copy.modes[mode].countdown = 0;
  // Start in free fall, with time to steer before the red warning ring.
  if (id === "chute") { const C = copy.chute.main; C.wait = C.clear = 0; C.high = Math.min(C.high, openingHeight(C, 0) + C.fall * (3.5 + C.openWarn)); }
  if (id === "behind") copy.behind.main.quiet = 7;
  // A first-timer can hold Pour until they move without overshooting a single beer.
  if (id === "cheers") copy.cheers.main.maxMugs = 1;
  // The door shuts sooner, so that you know sooner whether you did it.
  if (id === "airlock") copy.airlock.main.open = Math.min(copy.airlock.main.open, 2.6);
  let rng = rngFrom(42), t: Try | null = null, time = 0;
  const count = FAR[id];
  return new MiniLesson(me, {
    start(emit, used) {
      rng = rngFrom(42);
      const sim = used ?? new PartySim({ content: copy, rng: () => rng(), emit });
      if (!used) {
        sim.toLobby();
        sim.addPlayer(me, name);
        sim.setProfile(me, { skin, color, cls });
        sim.setBots(3);
        sim.setBotLevel("easy");
        sim.state.mode = mode; sim.state.level = level;
        // Four players trigger the small-party multiplier. A custom floor can
        // otherwise end inside the starting spots, knocking everyone out at once.
        if (id === "magnets") {
          // The player stands at least half a radius from the middle. Leave room for the core too.
          const M = copy.magnets.main, room = Math.max(1, M.coreSize) + sim.radius;
          M.few = Math.max(M.few, 2 * room / sim.fit(M.arena));
        }
      }
      sim.startMatch();
      // Refresh the ground after leaving the lobby, before the first button press.
      sim.tick(1 / 60);
      setUp(sim, me);
      const p = sim.state.players.get(me)!;
      t = { sim, me, p, far: 0, at: 0, last: -9, was: { score: p.score, meter: p.meter, tag: p.tag, a: NaN } }; time = sim.time;
      return sim;
    },
    over(sim) {
      const p = t!.p;
      if (sim.state.phase !== "playing") return true;
      // A parachute is one jump, and after that you want another one.
      if (p.alive && !(id === "chute" && p.tag >= LANDED)) t!.at = sim.time;
      return sim.time - t!.at > (p.alive ? 1.2 : SHOW);
    },
    got(sim, fx, cmd: Command) {
      const t1 = t!, { p, was } = t1;
      if (Math.hypot(cmd.mx, cmd.my) > 0.3 || cmd.a || cmd.b) t1.last = sim.time;
      if (count) t1.far += count(t1, sim.time - time, fx, cmd);
      const did = sim.time - t1.last < 8 && GOT[id](t1, fx, cmd);
      was.score = p.score; was.meter = p.meter; was.tag = p.tag; time = sim.time;
      return did;
    },
  }, show);
}

/** Puts the first target a few steps away, in the middle of the picture, and keeps the others away from you. */
function setUp(sim: PartySim, me: string): void {
  const s = sim.state, c = sim.content, r = s.r, p = s.players.get(me)!, bots = sim.all().filter(([id]) => id !== me).map(([, q]) => q), [bot] = bots;
  const things = (kind: string) => [...s.things.values()].filter((t) => t.kind === kind);
  const put = (q: Player, x: number, y: number, to: { x: number; y: number }) => Object.assign(q, { x, y, aim: Math.atan2(to.y - y, to.x - x), mx: 0, my: 0, vx: 0, vy: 0 });
  const mid = { x: 0, y: 0 };
  // Everybody waits until you had a look.
  sim.rest(LOOK);
  switch (sim.id) {
    case "date":
      put(p, 0, 2.5, mid);
      bots.forEach((q, i) => put(q, i === 1 ? 3.5 : -3.5, i + 0.3, mid));
      break;
    case "rocket": {
      const R = c.rocket.main, fuse = Math.min(R.fuseMax, LOOK + 4.5);
      put(p, 0, r * 0.3, { x: 0, y: -r }); put(bot, 0, -r * 0.42, p); put(bots[1], -r * 0.7, -r * 0.1, p); put(bots[2], r * 0.7, -r * 0.1, p);
      sim.add("rocket", { x: p.x, y: p.y, owner: me, v: fuse, a: fuse, r: 0 });
      p.tag = TAPED;
      p.pace = R.carrierSpeed;
      break;
    }
    case "bitterbal": {
      const B = c.bitterbal.main;
      sim.mini.step(0.25);
      sim.mini.step(B.fly);
      sim.mini.step(B.hot * 1.8);
      const snack = things("ball").find((t) => t.n === READY);
      if (snack) { put(p, snack.x, snack.y + 3.2, snack); put(bots[2], r * 0.72, r * 0.5, mid); }
      break;
    }
    case "magnets": {
      // A clear line between two bumpers, with the other colour already in reach.
      const x = r * 0.82, y = -r * 0.29, gap = Math.min(r * 0.3, Math.max(2 * sim.radius, c.magnets.main.kickRange * 0.8));
      put(p, x - gap, y + gap * 0.3, { x, y }); put(bot, x, y, p);
      put(bots[1], -r * 0.33, -r * 0.34, mid); put(bots[2], -r * 0.36, r * 0.27, mid);
      break;
    }
    case "sheep": {
      s.timer = c.sheep.main.calm + 0.1;
      // Across the middle, away from the bales that would block you and the shot.
      const sheep = things("sheep")[0];
      Object.assign(sheep, { x: -r * 0.06, y: -r * 0.07, a: 0, n: CALM });
      const gap = Math.min(r * 0.35, Math.max(sheep.r + sim.radius, c.sheep.main.shout * 0.85));
      put(p, sheep.x - gap, sheep.y, sheep); put(bot, r * 0.55, sheep.y, p);
      break;
    }
    case "airlock": {
      const bar = things("bar").sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
      put(p, bar.x, bar.y + 3, bar);
      // Nobody else on yours.
      bots.forEach((q, i) => put(q, bar.x + (i === 1 ? -4 : 4), bar.y + (i === 2 ? -2.6 : 0), mid));
      s.clock = LOOK + 0.5;
      break;
    }
    case "chute":
      for (const [, q] of sim.up()) { q.vz = c.chute.main.fall; q.dashCd = 0; }
      break;
    case "blanket":
      s.clock = Math.max(s.clock, LOOK + 5);
      p.dashCd = 0;
      break;
    case "cheers": {
      // Pour first, then walk straight down the aisle. Let the player finish one trip before the crowd arrives.
      const table = things("table").find((t) => t.n === 1)!;
      const [tap, ...others] = things("tap").sort((a, b) => Math.abs(a.x - table.x) - Math.abs(b.x - table.x));
      const { x, y } = spout(tap), { hx } = yard(r);
      put(p, x, y, tap); p.tag = 0; p.tray = 0; p.meter = 0; p.hold = "";
      bots.forEach((q, i) => put(q, others[i].x, y, others[i]));
      things("patron").forEach((guest) => {
        // Keep the crossing clear until the first beer is served.
        const vertical = Math.abs(Math.sin(guest.a)) > 0.5;
        if (!vertical && guest.y < table.y) { guest.x = hx * 0.04; guest.a = 0; }
        guest.v = 0.65;
      });
      sim.rest(LOOK + 5);
      break;
    }
    case "behind": {
      put(p, r * 0.35, r * 0.42, { x: r * 0.35, y: -r });
      Object.assign(things("gold")[0], { x: r * 0.35, y: -r * 0.05 });
      p.barrierCd = 0;
      break;
    }
    case "midnight": {
      // Your rocket points at you, and has somebody behind it.
      const t = things("rocket").find((t) => t.owner === me)!;
      Object.assign(t, { x: 0, y: r * 0.05, a: Math.PI / 2 });
      put(p, 0, r * 0.5, t); put(bot, 0, -r * 0.6, p); put(bots[1], -r * 0.7, 0, p); put(bots[2], r * 0.7, 0, p);
      for (const o of things("rocket")) if (o !== t && Math.hypot(o.x, o.y) < 3.4) Object.assign(o, { x: -r * 0.55, y: r * 0.45 });
      s.clock = LOOK + 4;
      break;
    }
    case "walkies": {
      // Your sausage lands on this side of the hole, and their dog is on the other side.
      const h = things("hole")[0], near = h.r + 0.9 + c.walkies.main.far;
      Object.assign(h, { x: 0, y: -r * 0.15 });
      put(p, 0, Math.min(r * 0.8, h.y + near), h); put(bot, 0, h.y - h.r - 3.2, h);
      put(bots[1], -r * 0.7, -r * 0.1, mid); put(bots[2], r * 0.7, -r * 0.1, mid);
      // Keep the side dogs further from the landing spot, even on a small island.
      for (const d of things("dog")) {
        const q = s.players.get(d.owner);
        if (q) Object.assign(d, { x: q.x + (q === bot ? 0 : q.x < 0 ? -1 : 1), y: q.y + (q === bot ? 1.2 : 0.4), a: Math.PI / 2 });
      }
      break;
    }
    case "shade": {
      // Out in the sun, with a parasol a few steps away and nobody on it.
      const t = things("parasol").sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0], at = shadowOf(t, s.clock, shadowLength(s, c.shade.main));
      put(p, at.x - 3.6, at.y + 1.6, at); p.meter = 0;
      put(bot, r * 0.7, r * 0.45, mid); put(bots[1], r * 0.75, -r * 0.35, mid); put(bots[2], -r * 0.8, -r * 0.3, mid);
      break;
    }
    case "swapshot":
      put(p, -r * 0.36, r * 0.12, { x: r, y: r * 0.12 }); put(bot, r * 0.42, r * 0.12, p);
      break;
    case "photo":
      // The easiest wish: walk in and jump at the flash.
      things("frame")[0].v = JUMP;
      s.clock = LOOK + 3.5;
      break;
    case "lift": {
      const lift = things("lift")[0];
      // There is room for you, also when somebody else gets in.
      lift.n = Math.max(lift.n, 3);
      put(p, lift.x, lift.y + cab(lift).hy + 2.8, lift);
      bots.forEach((q, i) => put(q, lift.x + (i === 1 ? -1 : 1) * r * (i ? 0.62 : 0.78), lift.y + r * (i === 2 ? 0.75 : 0.4), lift));
      s.clock = LOOK + 3;
      break;
    }
    case "tooslow":
      put(p, -r * 0.5, r * 0.08, { x: r, y: r * 0.08 }); put(bot, r * 0.45, r * 0.08, p);
      put(bots[1], -r * 0.4, -r * 0.65, mid); put(bots[2], r * 0.3, -r * 0.7, mid);
      break;
  }
}
