import { Lesson } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { BAR } from "./rules/airlock.ts";
import { READY } from "./rules/bitterbal.ts";
import { spout } from "./rules/cheers.ts";
import { LANDED, openingHeight } from "./rules/chute.ts";
import { cab } from "./rules/lift.ts";
import { TAPED } from "./rules/rocket.ts";
import { CALM } from "./rules/sheep.ts";
import { gateOf, middle } from "./rules/tiles.ts";
import type { Fx, PartyState, Player } from "./schema.ts";
import { PartySim } from "./sim.ts";
import type { Content, MiniId } from "./spec.ts";

// Practice before a round: the same rules, with only you and three easy bots, and the first target within three seconds. See "Practice" in CONTRIBUTING.md.

/** You see how you fell, and then you try again. */
const SHOW = 0.5;

/** What to do, and how in at most nine words. */
const WORDS: Record<MiniId, [goal: string, tip: string]> = {
  rocket: ["Get rid of your rocket!", "Run into somebody to pass it on."],
  bitterbal: ["Eat the ripe snacks!", "Green ring? Hold to eat."],
  magnets: ["Fling them off the edge!", "Turn into their colour, and they fly away."],
  sheep: ["Get a sheep to shoot them!", "Shout Boo! behind one with a green ring."],
  airlock: ["Hang on when the door opens!", "Hold on to a bar until it shuts."],
  chairs: ["Race your chair around!", "Hold to spray. That pushes you forwards."],
  chute: ["Open late, land on the target!", "Open your chute when your ring turns red."],
  blanket: ["Keep the blanket on you!", "Pull when the ring meets your star."],
  cheers: ["Have a full glass at the toast!", "Fill up at a barrel. Uncover it for the toast."],
  tiles: ["Friends see your trap. You don't!", "A face is missing on a tile? Don't step there."],
  behind: ["Bring gold to the chest!", "Walk over a coin. Look back for the ghost."],
  midnight: ["Point the rockets at them!", "Hold next to a rocket to turn it away."],
  walkies: ["Get their dog to pull them in!", "Throw a sausage across the hole."],
  shade: ["Stay out of the sun!", "Stand in the shadow of a parasol."],
  swapshot: ["Shoot to trade places!", "Falling? Shoot, and they fall instead."],
  photo: ["Do what the photographer asks!", "Be ready in the frame at the flash."],
  lift: ["Ride up for points!", "Step in before the bell. Too heavy? It drops!"],
  tooslow: ["Give somebody a high five!", "Hold your hand up and run to theirs."],
};

/** What a try remembers about you, next to the rules. */
interface Try { sim: PartySim; me: string; p: Player; did: boolean; far: number; at: number }
type Did = (t: Try, fx: readonly Fx[]) => boolean;
const doing = (fx: readonly Fx[], what: string, id?: string): boolean => fx.some((f) => f.k === "do" && f.what === what && (id === undefined || f.id === id));

/** When you did the one thing that a minigame is about. */
const GOT: Record<MiniId, Did> = {
  // Somebody else has your rocket, also when you flew into them with it.
  rocket: ({ me }, fx) => fx.some((f) => (f.k === "do" && f.what === "pass" && f.id !== me) || (f.k === "out" && f.by === me)),
  bitterbal: ({ me }, fx) => doing(fx, "bite", me),
  magnets: ({ me }, fx) => doing(fx, "flip", me) && fx.some((f) => f.k === "do" && f.what === "sling" && f.id !== me),
  sheep: ({ me }, fx) => doing(fx, "shot", me),
  airlock: ({ p }, fx) => doing(fx, "close") && p.alive && p.tag === BAR,
  chairs: (t) => t.far > 12,
  chute: ({ p }) => p.tag === LANDED && p.score > 0,
  blanket: ({ me }, fx) => fx.some((f) => f.k === "do" && f.what === "heave" && f.id === me && f.n > 1),
  cheers: ({ p }, fx) => doing(fx, "toast") && p.tag > 0,
  tiles: (t) => t.p.alive && t.far >= 3,
  behind: ({ me }, fx) => doing(fx, "bank", me),
  midnight: (t, fx) => { t.did ||= doing(fx, "nudge", t.me); return t.did && doing(fx, "midnight"); },
  walkies: (t, fx) => { t.did ||= doing(fx, "throw", t.me); return t.did && fx.some((f) => f.k === "do" && (f.what === "leap" || f.what === "fell") && f.id !== t.me); },
  shade: (t) => t.far > 0.8,
  swapshot: ({ me }, fx) => doing(fx, "shot", me) && doing(fx, "swap"),
  photo: ({ p }) => p.score > 0,
  lift: ({ p }) => p.score > 0,
  tooslow: ({ me }, fx) => fx.some((f) => f.k === "greet" && (f.id === me || f.other === me) && f.points > 0),
};
/** What `far` counts, per step of the rules. */
const FAR: { [K in MiniId]?: (t: Try, was: Player, dt: number) => number } = {
  chairs: ({ p }, was) => Math.hypot(p.x - was.x, p.y - was.y),
  tiles: ({ p }, was) => Math.max(0, p.meter - was.meter),
  shade: ({ p }, _was, dt) => (p.tag === 1 ? dt : 0),
};

/** Practice of the round that `live` is about to be. It never touches that. */
export function lessonOf(live: PartyState, content: Content, me: string, show: (f: Fx) => void): Lesson<PartySim, Fx> {
  const { mode, level } = live, { name, skin, color, cls } = live.players.get(me)!, copy = structuredClone(content), id = copy.modes[mode].game;
  copy.modes[mode].countdown = 0;
  // Start in free fall, with time to steer before the red warning ring.
  if (id === "chute") { const C = copy.chute.main; C.wait = 0; C.high = Math.min(C.high, openingHeight(C, 0) + C.fall * (3.5 + C.openWarn)); }
  if (id === "behind") copy.behind.main.quiet = 2;
  let rng = rngFrom(42), t: Try | null = null, was = { x: 0, y: 0, meter: 0 } as Player, time = 0;
  const [goal, tip] = WORDS[id], count = FAR[id];
  return new Lesson<PartySim, Fx>(me, {
    goal, tip,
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
        if (id === "magnets") { const M = copy.magnets.main; M.few = Math.max(M.few, (Math.max(2, M.coreSize) + sim.radius * 2) / sim.fit(M.arena)); }
      }
      sim.startMatch();
      // Refresh the ground after leaving the lobby, before the first button press.
      sim.tick(1 / 60);
      setUp(sim, me);
      const p = sim.state.players.get(me)!;
      t = { sim, me, p, did: false, far: 0, at: 0 };
      was = { x: p.x, y: p.y, meter: p.meter } as Player; time = sim.time;
      return sim;
    },
    over(sim) {
      const p = t!.p;
      if (sim.state.phase !== "playing") return true;
      // A parachute is one jump, and after that you want another one.
      if (p.alive && !(id === "chute" && p.tag >= LANDED)) t!.at = sim.time;
      return sim.time - t!.at > (p.alive ? 1.2 : SHOW);
    },
    got(sim, fx) {
      const { p } = t!;
      if (count) t!.far += count(t!, was, sim.time - time);
      was.x = p.x; was.y = p.y; was.meter = p.meter; time = sim.time;
      return GOT[id](t!, fx);
    },
  }, show);
}

/** Put a target in reach and bring the first decision into the few seconds before 3, 2, 1. */
function setUp(sim: PartySim, me: string): void {
  const s = sim.state, c = sim.content, p = s.players.get(me)!, bot = sim.all()[1][1];
  const things = (kind: string) => [...s.things.values()].filter((t) => t.kind === kind);
  switch (sim.id) {
    case "rocket": {
      const R = c.rocket.main, fuse = Math.min(R.fuseMax, 4.5);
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
      if (snack) Object.assign(p, { x: snack.x, y: snack.y + snack.r + sim.radius, aim: -Math.PI / 2 });
      break;
    }
    case "sheep": {
      s.timer = c.sheep.main.calm + 0.1;
      const sheep = things("sheep")[0];
      Object.assign(sheep, { x: p.x * 0.8, y: p.y * 0.8, a: p.aim, n: CALM });
      break;
    }
    case "airlock": {
      const bar = things("bar")[0];
      Object.assign(p, { x: bar.x, y: bar.y + sim.radius + bar.r, aim: -Math.PI / 2 });
      s.clock = 0.5;
      break;
    }
    case "chute":
      for (const [, q] of sim.up()) { q.vz = c.chute.main.fall; q.dashCd = 0; }
      break;
    case "blanket":
      s.clock = Math.min(s.clock, 3);
      p.dashCd = 0;
      break;
    case "cheers": {
      const tap = things("tap").find((t) => t.n)!;
      const { x, y } = spout(tap);
      Object.assign(p, { x, y, aim: tap.a });
      Object.assign(bot, { x: x + Math.cos(tap.a) * 1.4, y: y + Math.sin(tap.a) * 1.4, meter: 0.8 });
      s.clock = Math.min(s.clock, 4);
      break;
    }
    case "tiles": {
      // The first stretch is protected. Both buttons work from the first steel row.
      const gate = gateOf(s);
      if (gate) {
        for (const [, q] of sim.up()) { q.y = middle(4, 2).y; q.meter = 4; }
        gate.v = 0.5;
      }
      break;
    }
    case "behind":
      Object.assign(things("gold")[0], { x: p.x, y: p.y - 1.5 });
      p.barrierCd = 0;
      break;
    case "midnight": {
      const t = things("rocket").find((t) => t.owner === me)!;
      Object.assign(p, { x: t.x - Math.sin(t.a), y: t.y + Math.cos(t.a), aim: t.a - Math.PI / 2 });
      s.clock = Math.min(s.clock, 3.5);
      break;
    }
    case "photo":
      s.clock = Math.min(s.clock, 4);
      break;
    case "lift": {
      const lift = things("lift")[0];
      Object.assign(p, { x: lift.x, y: lift.y + cab(lift).hy + sim.radius });
      Object.assign(bot, { x: p.x, y: p.y - c.lift.main.reach * 0.8 });
      s.clock = Math.min(s.clock, 3);
      break;
    }
    case "tooslow":
      Object.assign(p, { x: -1.3, y: 0, aim: 0 });
      Object.assign(bot, { x: 1.3, y: 0, aim: Math.PI });
      break;
    case "magnets":
      // Two pairs, clear of the bumpers, with room to recoil on a flip.
      sim.all().forEach(([, q], i) => {
        Object.assign(q, { x: i % 2 ? -1 : 1, y: (i < 2 ? 1 : -1) * s.r * 0.4,
          aim: i % 2 ? 0 : Math.PI, vx: 0, vy: 0 });
      });
      break;
    case "shade":
      Object.assign(bot, { x: p.x + Math.cos(p.aim) * 1.4, y: p.y + Math.sin(p.aim) * 1.4 });
      break;
  }
}
