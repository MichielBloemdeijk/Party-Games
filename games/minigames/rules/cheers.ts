import { go, type Brain } from "../bots.ts";
import { glide, walk, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// Fill at the edge, bank in the middle. The open taps change without interrupting a trip.
// beat counts finished waves. clock goes negative only for the closing group toast.
// meter = drink left, tag = points from the last delivery, hold = "covered" or "", dashCd = clink cooldown.
// Tap: n = open, v = glasses waiting, owner = who gets the pour. The giant has target "last".
type Rules = Entry<"cheers">;
export const yard = (r: number) => ({ hx: r * 1.24, hy: r * 0.76 });
export const giant = (r: number) => ({ x: 0, y: -yard(r).hy - 1.35, a: Math.PI / 2, r: 1.5 });
export function spout(t: { x: number; y: number; r: number; a: number }) {
  const d = t.r + 0.62;
  return { x: t.x + Math.cos(t.a) * d, y: t.y + Math.sin(t.a) * d, r: 1 };
}
export const toastZone = (s: Pick<Seen, "r">, C: Rules) => ({ x: 0, y: 0, r: s.r * C.bankRadius });
export const toasting = (s: { clock: number }) => s.clock < 0;
export const toastTime = (C: Rules, beat: number) => C.party * (beat >= C.toasts ? 1.5 : 1);
/** Everybody faces the camera for the closing toast. */
export function horseshoe(n: number, of: number): { x: number; y: number; aim: number } {
  const r = 1.2 + Math.min(12, of) * 0.16, most = Math.min(4.4, ((of - 1) * 1) / r), a = -Math.PI / 2 + (of > 1 ? (n / (of - 1) - 0.5) * most : 0), x = Math.cos(a) * r, y = Math.sin(a) * r + r * 0.35;
  return { x, y, aim: Math.atan2(0.9 - y, -x) };
}

type Garden = Ground & { C: Rules; toast: boolean };
const step: Step = (p, cmd, G, dt) => {
  if ((G as Garden).toast && p.alive) {
    p.mx = p.my = 0;
    glide(p, G.world.decay * Math.max(0.15, G.world.grip), dt);
    return;
  }
  if (p.alive && !G.frozen) p.pace = cmd.b ? (G as Garden).C.coverPace : 1;
  walk(p, cmd, G, dt);
};
export const cheersMoves: Moves = {
  step,
  ground: (s, c) => ({ r: s.r, ...yard(s.r), edge: "wall", C: c.cheers.main, toast: toasting(s), solids: [...s.things.values()].filter((t) => t.kind === "table" || t.kind === "tap") }) as Omit<Ground, "world" | "frozen">,
};

/** The top half of a glass is worth more than the bottom half. Even a sip counts. */
export const toastPoints = (C: Rules, meter: number, last: boolean) => meter <= 0 ? 0 : Math.max(1, Math.round(C.full * meter * (1 + meter) / 2)) * (last ? 2 : 1);
export const stealAmount = (C: Rules, mine: number, theirs: number) => Math.min(1 - mine, theirs * C.steal);
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const safe = (s: Seen, p: Player, C: Rules) => Math.hypot(p.x, p.y) <= toastZone(s, C).r;

/** Prefer the fullest exposed glass, then the closer one. A covered rival can block if nobody is exposed. */
export function partner(s: Seen, p: Player, C: Rules): Player | undefined {
  if (p.meter >= 1 || safe(s, p, C)) return;
  let best: Player | undefined;
  for (const q of s.players.values()) {
    if (q === p || !q.inGame || !q.alive || q.shield > 0 || q.meter <= 0 || safe(s, q, C) || distance(p, q) > C.reach) continue;
    if (!best || (best.hold && !q.hold) || (best.hold === q.hold && (q.meter > best.meter || (q.meter === best.meter && distance(p, q) < distance(p, best))))) best = q;
  }
  return best;
}

export class Cheers extends Mini {
  private get C() { return this.sim.content.cheers.main; }
  get limit() {
    const C = this.C;
    return (C.toasts > 1 ? C.first + C.every * (C.toasts - 2) : 0) + C.finale + toastTime(C, C.toasts) + 1;
  }
  private taps: Thing[] = [];
  private protectedUntil = new Map<Player, number>();
  private raised = new Map<string, { target: string; at: number }>();
  private done = false;

  begin(): void {
    // Even on a small floor leave a player's width between the front tap and the scoring ring.
    const S = this.sim, C = this.C, min = (0.97 + C.tapRange + 2 * S.radius) / (0.76 - C.bankRadius);
    const { hx, hy } = yard(this.s.r = Math.max(min, S.fit(C.arena)));
    // Keep the tables flush with the corners. A shove must never wedge a runner between a table and the fence.
    const table = 0.78;
    for (const e of [-1, 1]) S.add("table", { x: e * (hx - table), y: hy - table, r: table, a: e > 0 ? 1 : 0 });
    for (const [x, y, a, r] of [[-hx - 0.5, -hy * 0.12, 0, 0.95], [hx + 0.5, hy * 0.12, Math.PI, 0.95], [-hx * 0.47, -hy - 0.5, Math.PI / 2, 0.95], [hx * 0.47, -hy - 0.5, Math.PI / 2, 0.95], [0, hy + 0.35, -Math.PI / 2, 0.7]]) this.taps.push(S.add("tap", { x, y, a, r }));
    this.open();
    this.s.clock = C.toasts === 1 ? C.finale : C.first;
  }
  override spot(n: number, of: number) { return horseshoe(n, of); }
  override blocks() { return this.taps.filter((t) => t.n).map(spout); }
  override fair(): boolean { return this.s.clock > 1.5; }
  override movable(): boolean { return !toasting(this.s); }
  override apart(a: Player, b: Player): boolean {
    // Nobody can camp on the ring to block deliveries.
    return toasting(this.s) || safe(this.s, a, this.C) || safe(this.s, b, this.C) || super.apart(a, b);
  }

  private open(): void {
    const many = Math.ceil(this.sim.all().length / this.C.perTap);
    const shut = this.taps.filter((t) => !t.n), previous = this.taps.filter((t) => t.n);
    for (const t of this.taps) { t.n = t.v = 0; t.owner = ""; }
    // Always have at least one new destination. Keep the regular barrels in the finale, too.
    for (let i = 0; i < Math.min(many, this.taps.length - 1); i++) {
      const pool = shut.length ? shut : previous, [t] = pool.splice(Math.floor(this.rng() * pool.length), 1);
      t.n = 1; this.sim.do("tap", "", t.x, t.y);
    }
    if (this.s.beat + 1 >= this.C.toasts) {
      const t = this.sim.add("tap", { ...giant(this.s.r), n: 1, target: "last" });
      this.taps.push(t);
      this.sim.do("tap", "", t.x, t.y, 0, 1);
    }
  }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (this.done || toasting(this.s)) return;
    const S = this.sim, C = this.C, covered = cmd.b ? "covered" : "";
    if (covered !== p.hold) { p.hold = covered; S.do(covered ? "cover" : "bare", id, p.x, p.y); }
    if (!pressed.a || covered || p.dashCd > 0 || p.stun > 0 || p.meter >= 1 || safe(this.s, p, C)) return;
    p.dashCd = Math.max(C.cheersPause, C.windup);
    const q = partner(this.s, p, C);
    if (!q) return void S.do("miss", id, p.x, p.y);
    const target = [...this.s.players].find(([, player]) => player === q)![0];
    p.aim = Math.atan2(q.y - p.y, q.x - p.x);
    this.raised.set(id, { target, at: this.s.timer + C.windup });
    S.do("raise", id, q.x, q.y, p.aim);
    S.do("incoming", target, p.x, p.y, p.aim);
  }

  /** Resolve after everyone's input. The intended victim can cover or get away, even on the last frame. */
  private clinks(): void {
    const S = this.sim, C = this.C, s = this.s;
    for (const [id, { target, at }] of this.raised) {
      if (s.timer < at) continue;
      this.raised.delete(id);
      const p = s.players.get(id), q = s.players.get(target);
      if (!p?.alive || !p.inGame) continue;
      if (p.hold || p.meter >= 1 || safe(s, p, C) || !q?.alive || !q.inGame || q.shield > 0 || q.meter <= 0 || safe(s, q, C) || distance(p, q) > C.reach) {
        S.do("miss", id, p.x, p.y);
        continue;
      }
      const dx = q.x - p.x, dy = q.y - p.y, x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      if (q.hold) {
        S.shove(p, -dx, -dy, C.push);
        S.do("blocked", target, x, y, Math.atan2(dy, dx));
        continue;
      }
      const sip = stealAmount(C, p.meter, q.meter), percent = Math.round(sip * 100);
      p.meter += sip; q.meter -= sip; q.shield = C.again;
      S.do("cheers", id, x, y, Math.atan2(dy, dx), 100 + percent);
      S.do("shared", target, q.x, q.y, 0, 100 - percent);
    }
  }

  /** A head-on runner clears the spout sideways. The other player can steer and gets a chance to recover. */
  override touch(ida: string, a: Player, idb: string, b: Player): void {
    const C = this.C;
    for (const t of this.taps) {
      if (!t.n) continue;
      const at = spout(t), da = distance(a, at), db = distance(b, at);
      if (Math.min(da, db) >= C.tapRange || da === db) continue;
      const p = da > db ? a : b, q = da > db ? b : a;
      if (p.hold || p.stun > 0 || p.meter >= 1 || q.hold || q.shield > 0 || (this.protectedUntil.get(q) ?? 0) > this.s.timer) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      if (p.mx * dx + p.my * dy < Math.hypot(dx, dy) * this.sim.W.speed * C.charge) continue;
      const x = Math.cos(t.a), y = Math.sin(t.a), side = Math.sign((q.y - t.y) * x - (q.x - t.x) * y) || Math.sign(dy * x - dx * y) || 1;
      p.vx = p.vy = q.vx = q.vy = 0;
      this.sim.shove(q, -side * y, side * x, C.shoulder);
      this.protectedUntil.set(q, this.s.timer + C.recover);
      this.sim.do("shoulder", q === a ? ida : idb, q.x, q.y, Math.atan2(q.vy, q.vx));
      return;
    }
  }

  private pour(all: [string, Player][], dt: number): void {
    const C = this.C;
    for (const t of this.taps) {
      if (!t.n) continue;
      const at = spout(t);
      let closest = C.tapRange, owner = "", glasses = 0;
      for (const [id, p] of all) {
        if (p.hold || p.meter >= 1 || p.stun > 0) continue;
        const d = distance(p, at);
        if (d < C.tapRange) glasses++;
        if (d < closest) { closest = d; owner = id; }
      }
      t.owner = owner; t.v = glasses;
      const first = this.s.players.get(owner);
      if (first) first.meter = Math.min(1, first.meter + C.fill * dt * (t.target === "last" ? C.giant : 1));
    }
  }

  step(dt: number): void {
    if (this.done) return;
    const s = this.s, C = this.C;
    if (toasting(s)) {
      if ((s.clock += dt) >= 0) { this.done = true; s.clock = 0; }
      return;
    }
    const all = this.sim.up();
    this.clinks();
    this.pour(all, dt);
    for (const [id, p] of all) {
      if (p.meter <= 0 || !safe(s, p, C)) continue;
      const points = toastPoints(C, p.meter, s.beat + 1 >= C.toasts);
      p.tag = points; p.meter = 0;
      this.sim.give(id, points, "");
      this.sim.do("bank", id, p.x, p.y, 0, points);
    }
    if ((s.clock -= dt) > 0) return;
    if (++s.beat < C.toasts) {
      s.clock = s.beat + 1 === C.toasts ? C.finale : C.every;
      this.open(); this.sim.do("run", "", 0, 0);
      return;
    }
    this.toast(all);
  }

  /** Scores are already banked. The closing toast celebrates the winner without paying a second time. */
  private toast(all: [string, Player][]): void {
    const S = this.sim, W = S.W, decay = W.decay * Math.max(0.15, W.grip);
    this.s.clock = -toastTime(this.C, this.s.beat);
    this.raised.clear();
    const most = Math.max(0, ...all.map(([, p]) => p.score)), best = all.filter(([, p]) => p.score === most);
    all.sort((a, b) => a[1].x - b[1].x).forEach(([, p], i) => {
      const at = horseshoe(i, all.length);
      Object.assign(p, { vx: (at.x - p.x) * decay, vy: (at.y - p.y) * decay, mx: 0, my: 0, stun: 0, aim: at.aim, shield: 0, hold: "" });
    });
    for (const t of this.taps) t.owner = "";
    S.do("toast", best.length === 1 ? best[0][0] : "", 0, 0, 0, this.s.beat);
  }
  override over(): boolean { return this.done; }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (this.done || toasting(this.s)) return;
    const C = this.C, S = this.sim, s = this.s;
    const taps = this.taps.filter((t) => t.n).map((t) => {
      const at = spout(t), d = distance(p, at), busy = t.owner && t.owner !== id;
      return { t, at, d, cost: d / (t.target === "last" ? C.giant : 1) + (busy ? C.reach : 0) };
    }).sort((a, b) => a.cost - b.cost);
    const tap = taps[0];
    if (!tap) return;
    const target = partner(s, p, C);
    const pouring = this.taps.some((t) => t.owner === id);
    const left = Math.max(0, Math.hypot(p.x, p.y) - toastZone(s, C).r);
    const hurry = s.beat + 1 >= C.toasts && s.clock < left / (S.W.speed * C.coverPace) + 0.8;
    if (!p.meter) b.goal = "";
    else if (p.meter >= 0.52 + skill * 0.4 || hurry || (!pouring && p.meter > 0.28 && tap.d > C.tapRange)) b.goal = "home";
    if (b.goal === "home") {
      go(b, p, 0, 0);
      const danger = S.up().some(([, q]) => q !== p && !q.hold && q.meter < 1 && distance(q, p) < C.reach + 0.4);
      if (danger && !hurry && p.shield <= 0 && this.rng() < skill) b.b = true;
    } else {
      const rival = this.s.players.get(tap.t.owner);
      const aim = rival && rival !== p && tap.d < C.reach ? rival : tap.at;
      if (distance(p, aim) > 0.3) go(b, p, aim.x, aim.y, tap.d < C.tapRange && !rival ? 0.5 : 1);
    }
    if (!b.b && target && !target.hold && target.meter > 0.15 && p.dashCd <= 0 && this.rng() < skill) b.a = true;
  }
}
