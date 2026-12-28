import { rngFrom } from "../../../core/shared/random.ts";
import { READY } from "../rules/bitterbal.ts";
import { spout } from "../rules/cheers.ts";
import { LANDED, openingHeight } from "../rules/chute.ts";
import { cab } from "../rules/lift.ts";
import { TAPED } from "../rules/rocket.ts";
import { CALM } from "../rules/sheep.ts";
import { gateOf, middle } from "../rules/tiles.ts";
import type { Command, Fx, PartyState } from "../schema.ts";
import { PartySim } from "../sim.ts";
import type { Content } from "../spec.ts";

/** One player's throwaway round. Only the caller's fixed steps advance it. */
export class PracticeSim {
  private readonly me: string;
  private readonly start: () => PartySim;
  private sim: PartySim;
  private landed = 0;
  private waitForInput = false;

  constructor(live: PartyState, content: Content, me: string, emit: (fx: Fx) => void) {
    this.me = me;
    const { mode, level, botLevel } = live;
    const { name, skin, color, cls } = live.players.get(me)!;
    const copy = structuredClone(content);
    copy.modes[mode].countdown = 0;
    // Start in free fall with time to steer before the red warning ring.
    if (copy.modes[mode].game === "chute") {
      const C = copy.chute.main;
      C.wait = 0;
      C.high = Math.min(C.high, openingHeight(C, 0) + C.fall * (3.5 + C.openWarn));
    }
    if (copy.modes[mode].game === "behind") copy.behind.main.quiet = 2;

    this.start = () => {
      let ready = false;
      const sim = new PartySim({ content: copy, rng: rngFrom(42), emit: (fx) => { if (ready) emit(fx); } });
      sim.toLobby();
      sim.addPlayer(me, name);
      sim.setProfile(me, { skin, color, cls });
      sim.setBots(copy.modes[mode].game === "magnets" ? 1 : 3);
      sim.setBotLevel(botLevel);
      sim.state.mode = mode;
      sim.state.level = level;
      // Practise one flip without bumpers or pads. Leave room even on a custom floor.
      if (sim.id === "magnets") {
        const M = copy.magnets.main;
        this.waitForInput = true;
        M.rings = 1;
        M.few = Math.max(M.few, (Math.max(2, M.coreSize) + sim.radius * 2) / sim.fit(M.arena));
      }
      sim.startMatch();
      // Refresh the ground after leaving the lobby, before the first button press.
      sim.tick(1 / 60);
      setUp(sim, me);
      ready = true;
      return sim;
    };
    this.sim = this.start();
  }

  get state(): PartyState { return this.sim.state; }
  get content(): Content { return this.sim.content; }

  step(command: Command, dt: number): void {
    if (this.waitForInput) {
      if (!command.a && !command.mx && !command.my) return;
      this.waitForInput = false;
    }
    this.sim.apply(this.me, command, dt);
    this.sim.tick(dt);
    const p = this.state.players.get(this.me)!;
    if (this.sim.id === "chute" && p.tag >= LANDED) this.landed += dt;
    if (!p.alive || this.state.phase !== "playing" || this.landed > 0.6) {
      this.landed = 0;
      this.sim = this.start();
    }
  }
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
      Object.assign(p, { x: x + Math.cos(tap.a) * 1.4, y: y + Math.sin(tap.a) * 1.4, aim: tap.a + Math.PI });
      Object.assign(bot, { x, y, meter: 0.5 });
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
    case "magnets": {
      // A clear path to the right for the first fling.
      const x = Math.min(1, c.magnets.main.kickRange / 2), y = s.r * 0.5;
      Object.assign(p, { x: -x, y, aim: 0, vx: 0, vy: 0 });
      Object.assign(bot, { x, y, aim: Math.PI, vx: 0, vy: 0 });
      break;
    }
    case "shade":
      Object.assign(bot, { x: p.x + Math.cos(p.aim) * 1.4, y: p.y + Math.sin(p.aim) * 1.4 });
      break;
  }
}
