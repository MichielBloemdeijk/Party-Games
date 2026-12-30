import type { Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { DATES } from "./dates.ts";
import { Mini, shuffled, type Moves, type Seen } from "./mini.ts";

// Three strips of velvet. The centre of a player, not the direction they're facing, picks a reply.
export const WIDTH = 3.4;
export const lane = (x: number) => x < -WIDTH / 2 ? 0 : x > WIDTH / 2 ? 2 : 1;
export const dateMoves: Moves = {
  ground: (s) => ({ r: s.r, hx: WIDTH * 1.5, hy: 1.975, edge: "wall", still: s.clock < 0 }),
  step(p, cmd, g, dt) {
    if (p.alive && (p.tag || g.still)) return;
    p.y -= 1.575;
    walk(p, cmd, g, dt);
    p.y += 1.575;
  },
};

type Settings = Entry<"date">;
export const nights = (c: Settings) => Math.min(DATES.length, Math.max(1, Math.round(c.guests)));
export const guestOf = (s: Seen) => [...s.things.values()].find((t) => t.kind === "guest");
export const question = (g: Thing, beat: number) => DATES[g.n].scenes[g.v][beat % 2];

// guest.n and v are the guest and the scene. The three digits in owner put the replies
// in lane order. a holds the index of the rarer fitting reply at the reveal, or -1.
// tag locks a lane (1..3), hold remembers the single rose, meter holds the first impression.
export function hearts(c: Settings, g: Thing, choice: number, again = false, rose = false): number {
  const reply = Number(g.owner[choice]);
  if (reply !== 0 && reply !== 1) return 0;
  const base = (reply === 0 ? c.love : c.like) + (g.a === reply ? c.rare : 0);
  return Math.round(base * (rose ? 2 : 1) + (again ? c.second : 0));
}

export class SecondDate extends Mini {
  private get c() { return this.sim.content.date.main; }
  private get turns() { return nights(this.c) * 2; }
  get limit() { return this.turns * (this.c.think + this.c.reveal) + 1; }
  private guests: number[] = [];
  private guest!: Thing;
  private done = false;

  begin(): void {
    this.s.r = WIDTH * 1.5;
    this.guests = shuffled(DATES.keys(), this.rng);
    this.guest = this.sim.add("guest");
    this.ask();
  }

  override spot(n: number, of: number) {
    const cols = of > 6 ? Math.ceil(of / 2) : of, back = n >= cols;
    const count = back ? of - cols : cols;
    return { x: ((n % cols) - (count - 1) / 2) * Math.min(3.9, 9.6 / count), y: of <= 6 ? 1.6 : back ? 0.6 : 2.55, aim: Math.PI / 2 };
  }

  // Friends can stand on the same reply. A bump must never change somebody's answer.
  override apart() { return true; }
  override haunt() {}
  override get push() { return 0; }

  private ask() {
    const g = this.guest;
    if (this.s.beat % 2 === 0) {
      g.n = this.guests[this.s.beat / 2];
      g.v = Math.floor(this.rng() * DATES[g.n].scenes.length);
    }
    g.owner = shuffled([0, 1, 2], this.rng).join("");
    g.a = -1;
    this.s.clock = this.c.think;
    for (const [, p] of this.sim.up()) {
      if (p.hold === "rose") p.hold = "spent";
      if (this.s.beat % 2 === 0) p.meter = 0;
      p.tag = 0;
    }
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    const rose = pressed.b && !p.hold;
    if ((!pressed.a && !rose) || p.tag || this.s.clock <= 0) return;
    p.tag = lane(p.x) + 1;
    if (rose) p.hold = "rose";
    p.mx = p.my = p.vx = p.vy = 0;
    p.aim = Math.atan2(-2.8 - p.y, -p.x);
    this.sim.do(rose ? "rose" : "offer", id, p.x, p.y, 0, p.tag);
  }

  private reveal(people: [string, Player][]) {
    const g = this.guest, votes = [0, 0, 0];
    for (const [, p] of people) if (p.tag) votes[Number(g.owner[p.tag - 1])]++;
    g.a = votes[0] === votes[1] || !votes[0] || !votes[1] ? -1 : votes[0] < votes[1] ? 0 : 1;
    // Give each friend a place on their strip for the reaction, even in a twelve-way match.
    for (let tag = 1; tag <= 3; tag++) {
      const row = people.filter(([, p]) => p.tag === tag).sort((a, b) => a[1].y - b[1].y);
      if (!row.length) continue;
      const cols = Math.min(row.length, 3), rows = Math.ceil(row.length / cols);
      row.forEach(([, p], i) => {
        const col = i % cols, line = Math.floor(i / cols), count = Math.min(cols, row.length - line * cols);
        p.x = (tag - 2) * WIDTH + (col - (count - 1) / 2) * 1.06;
        p.y = 1.55 + (line - (rows - 1) / 2) * (rows > 3 ? 0.9 : 1.13);
      });
    }
    const follow = this.s.beat % 2 === 1;
    for (const [id, p] of people) {
      const points = hearts(this.c, g, p.tag - 1, follow && p.meter > 0, p.hold === "rose");
      if (!follow) p.meter = points;
      if (!points) continue;
      this.sim.give(id, points, "");
      this.sim.do("charm", id, p.x, p.y, 0, points);
    }
    this.s.clock = -this.c.reveal;
  }

  step(dt: number): void {
    const s = this.s;
    if (s.clock > 0) {
      const cap = this.sim.mode.timeLimit, people = this.sim.up();
      if (s.clock <= dt || (cap > 0 && s.timer + dt >= cap) || people.every(([, p]) => p.tag)) this.reveal(people);
      else s.clock -= dt;
    } else if (s.clock < -dt) s.clock += dt;
    else if (s.beat + 1 >= this.turns) this.done = true;
    else { s.beat++; this.ask(); }
  }
  override over() { return this.done; }
  override again() { return false; }
  override rank(_id: string, p: Player) { return [p.score]; }

  bot(_id: string, p: Player, b: Brain, skill: number): void {
    if (p.tag || this.s.clock <= 0) return;
    const key = String(this.s.beat), g = this.guest;
    if (b.goal !== key) {
      b.goal = key;
      b.wait = this.c.think * (0.44 + 0.42 * this.rng());
      b.mood = -1;
    }
    if (this.s.clock > b.wait) return;
    if (b.mood < 0) {
      // Read the guest, sometimes misread them. A late chooser can spot a crowd.
      const votes = [0, 0, 0];
      for (const [, q] of this.sim.up()) if (q.tag) votes[Number(g.owner[q.tag - 1])]++;
      const crowded = votes[0] > votes[1] + 1 && this.rng() < skill;
      const fit = this.rng() < skill ? Number(crowded || this.rng() < 0.2 * (1 - skill * 0.6)) : 1 + Number(this.rng() > 0.5);
      b.mood = g.owner.indexOf(String(fit));
      b.gx = (b.mood - 1) * WIDTH + (this.rng() - 0.5) * 1.7;
      b.gy = this.rng() < 1 / (this.turns - this.s.beat) ? 1 : 0;
    }
    const dx = b.gx - p.x;
    if (lane(p.x) === b.mood && (Math.abs(dx) < 1 || this.s.clock < 1)) {
      b.b = !!b.gy && !p.hold;
      b.a = !b.b;
    } else b.mx = Math.max(-1, Math.min(1, dx * 0.55));
  }
}
