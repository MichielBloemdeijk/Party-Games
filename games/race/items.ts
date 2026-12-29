import { hitCar, lapAt, speedOf } from "./drive.ts";
import { Thing, type Player } from "./schema.ts";
import type { RaceSim } from "./sim.ts";
import { ahead, along, heightAt, lapOf, spot } from "./track.ts";

// What is in the boxes. Whoever is behind gets the strong ones more often. Every hit costs about a second.

export const ITEMS = {
  juice: { name: "Juice Can", short: "Juice", about: "Fills your battery", help: "a big gulp for your battery, and a push.", first: 4, last: 6 },
  cone: { name: "Traffic Cone", short: "Cone", about: "Drops behind you", help: "lies on the road behind you. It also stops a Toy Car.", first: 2, last: 0.3 },
  toy: { name: "Toy Car", short: "Toy Car", about: "Chases who is in front", help: "chases whoever is in front of you. Boost and it can hardly keep up.", first: 1.2, last: 3.5 },
  bag: { name: "Airbag", short: "Airbag", about: "Takes the next hit", help: "takes the next hit for you, for a few seconds.", first: 2, last: 1 },
  safety: { name: "Safety Car", short: "Safety", about: "Slows the leader", help: "the leader has to wait behind it, and fills the battery meanwhile.", first: 0, last: 2.2 },
  tow: { name: "Tow Drone", short: "Drone", about: "Pulls you to the next car", help: "lifts you up and flies you to the next car. Only for whoever is far behind.", first: 0, last: 7 },
} as const;
export type Item = keyof typeof ITEMS;
export const ITEM_LIST = Object.keys(ITEMS) as Item[];
/** Nobody gets the Safety Car in the first seconds, or two of them right after each other. */
const SAFETY_FROM = 20, SAFETY_AGAIN = 14;
/** A Tow Drone is only for the back half, and when the next car is this many metres away. It lets go this far behind it. */
const TOW_PART = 0.5, TOW_GAP = 28, TOW_END = 13;

interface Toy { s: number; far: number; lat: number; life: number; age: number; path: number }

export class Items {
  private away: number[] = []; private cellAway: number[] = [];
  private lives = new Map<string, number>(); private toys = new Map<string, Toy>();
  private next = 1; private quiet = SAFETY_FROM;
  private sim: RaceSim;
  constructor(sim: RaceSim) { this.sim = sim; }
  private get rules() { return this.sim.content.items.main; }
  get on(): boolean { return this.rules.on && this.sim.mode.items; }
  /** Every item twice, and boxes that come back sooner. */
  private get twice(): boolean { return this.sim.mode.double; }

  reset(): void {
    const s = this.sim.state;
    this.away = this.sim.track.boxes.map(() => 0); this.lives.clear(); this.toys.clear(); s.things.clear(); this.quiet = SAFETY_FROM;
    this.cellAway = this.sim.track.cells.map(() => 0); s.cells = "0".repeat(this.cellAway.length);
    s.taken = this.on ? "0".repeat(this.away.length) : "1".repeat(this.away.length); s.safety = 0; s.safetyFor = "";
  }
  /** Somebody left: nothing drives after them any more. */
  forget(id: string): void {
    const s = this.sim.state;
    if (s.safetyFor === id) { s.safety = 0; s.safetyFor = ""; }
    for (const [k, o] of [...s.things]) if (o.kind === "toy" && o.target === id) this.remove(k);
  }
  /** Metres to whoever is in front of this one, or 0 for the first. */
  private lonely(id: string): number { const { list, runs } = this.sim.ranks, n = list.indexOf(id), a = runs.get(list[n - 1]), b = runs.get(id); return n > 0 && a && b ? a.far - b.far : 0; }
  /** From 0 for the first one to 1 for the last one. With everything twice, the front gets good things too. */
  private part(p: Player): number { const n = (p.place - 1) / Math.max(1, this.sim.ranks.list.length - 1); return this.twice ? 0.35 + 0.65 * n : n; }
  /** What somebody at this place gets, 0 = first and 1 = last. `lonely`: metres to the next car. */
  draw(part: number, lonely = 0): Item {
    const k = part ** 0.8, weigh = ITEM_LIST.map((i) => ((i === "juice" && part === 0 && this.sim.state.final) || (i === "safety" && this.quiet > 0) || (i === "tow" && (part < TOW_PART || lonely < TOW_GAP)) ? 0 : ITEMS[i].first + (ITEMS[i].last - ITEMS[i].first) * k));
    let luck = this.sim.rng() * weigh.reduce((a, b) => a + b, 0);
    for (const [n, w] of weigh.entries()) if ((luck -= w) < 0) return ITEM_LIST[n];
    return "juice";
  }

  tick(dt: number): void {
    const { sim } = this, s = sim.state, R = this.rules, t = sim.track;
    this.quiet -= dt;
    if (this.on) {
      let changed = false;
      this.away.forEach((v, i) => { if (v > 0 && (this.away[i] = v - dt) <= 0) changed = true; });
      for (const [id, p] of s.players) {
        if (!p.inGame || p.time || p.back > 0) continue;
        for (const [i, b] of t.boxes.entries()) if (this.away[i] <= 0 && Math.abs(b.x - p.x) < 2 && Math.abs(b.y - p.y) < 2 && Math.abs(b.z - p.z) < 2.2) {
          this.away[i] = (R.back * (this.twice ? 0.5 : 1) * (s.final ? sim.rules.lastBack : 1)) / (1 + 0.12 * Math.max(0, sim.ranks.list.length - 4)); changed = true; sim.emit({ k: "box", id, i });
          if (!p.item && !p.roll) { p.item = this.draw(this.part(p), this.lonely(id)); p.roll = R.roll; }
        }
      }
      if (changed) s.taken = this.away.map((v) => (v > 0 ? 1 : 0)).join("");
    }
    this.cells(dt);
    for (const [id, p] of s.players) {
      if (p.roll > 0 && (p.roll = Math.max(0, p.roll - dt)) === 0 && p.item) sim.emit({ k: "item", id, item: p.item });
      if (p.bag > 0) p.bag = Math.max(0, p.bag - dt);
      // The drone lets go behind the next car, a little faster than that.
      if (p.tow > 0) { const front = s.players.get(sim.ranks.list[p.place - 2]); if (!front || front.time || this.lonely(id) < TOW_END || p.time) { const v = Math.max(20, Math.min(speedOf(p), (front ? speedOf(front) : 40) + 5)), k = v / Math.max(1, speedOf(p)); p.vx *= k; p.vy *= k; p.tow = 0; p.ghost = 0.4; } }
    }
    for (const [k, left] of this.lives) if (left <= dt) this.remove(k); else this.lives.set(k, left - dt);
    for (const [k, toy] of this.toys) this.roll(k, toy, dt);
    // A Toy Car does not look where it goes: a cone stops it, whoever put it there.
    for (const k of [...this.toys.keys()]) { const o = s.things.get(k)!, c = [...s.things].find(([, q]) => q.kind === "cone" && Math.hypot(q.x - o.x, q.y - o.y) < 2.3 && Math.abs(q.z - o.z) < 2); if (c) { this.remove(k); this.remove(c[0]); sim.emit({ k: "stopped", id: o.target, x: o.x, y: o.y, z: o.z }); } }
    for (const [k, o] of s.things) {
      const age = this.toys.get(k)?.age ?? 9;
      for (const [id, p] of s.players) {
        if (!p.inGame || p.time || (id === o.owner && age < 1.2) || p.back > 0 || p.ghost > 0 || Math.abs(o.x - p.x) > 2.1 || Math.abs(o.y - p.y) > 2.1 || Math.abs(o.z - p.z) > 1.4) continue;
        this.hit(id, o.owner, o.kind); this.remove(k);
        break;
      }
    }
    this.waiting(dt);
  }
  /** Small batteries on the straights: everybody picks up a bit by steering for it. */
  private cells(dt: number): void {
    const { sim } = this, s = sim.state, all = sim.track.cells; let changed = false;
    this.cellAway.forEach((v, i) => { if (v > 0 && (this.cellAway[i] = v - dt) <= 0) changed = true; });
    for (const [id, p] of s.players) {
      if (!p.inGame || p.time || p.back > 0 || p.path || p.tow > 0) continue;
      const at = p.s, lat = p.lat, z = p.z;
      for (let i = 0; i < all.length; i++) { const c = all[i]; if (Math.abs(c.s - at) >= 1.9 || this.cellAway[i] > 0 || Math.abs(c.lat - lat) >= 1.7 || Math.abs(c.z - z) >= 2) continue; this.cellAway[i] = sim.rules.cellBack; changed = true; p.power = Math.min(100, p.power + sim.rules.cell); sim.emit({ k: "cell", id, i }); }
    }
    if (changed) s.cells = this.cellAway.map((v) => (v > 0 ? 1 : 0)).join("");
  }
  private remove(k: string): void { this.lives.delete(k); this.toys.delete(k); this.sim.state.things.delete(k); }

  /** Something bad happens to somebody, unless they are safe. */
  hit(id: string, by: string, item: string): boolean {
    const p = this.sim.state.players.get(id);
    if (!p || p.safe > 0 || p.ghost > 0 || p.time) return false;
    if (p.bag > 0) { p.bag = 0; p.safe = 0.8; this.sim.emit({ k: "saved", id, by, item }); return false; }
    hitCar(p, this.sim.content.drive.main);
    this.sim.emit({ k: "hit", id, by, item });
    return true;
  }

  use(id: string, p: Player): void {
    if (!p.item || p.roll > 0 || p.back > 0 || p.spin > 0 || p.tow > 0) return;
    const { sim } = this, s = sim.state, R = this.rules, t = sim.track, item = p.item as Item, last = (p.place - 1) / Math.max(1, sim.ranks.list.length - 1), times = this.twice ? 2 : 1;
    p.item = "";
    sim.emit({ k: "use", id, item });
    if (item === "juice") { p.power = Math.min(100, p.power + times * R.juice * (1 + 0.6 * last)); p.kick = Math.max(p.kick, times * R.juiceKick * (1 + 0.8 * last)); }
    else if (item === "tow") p.tow = R.towTime * (times > 1 ? 1.4 : 1);
    else if (item === "bag") p.bag = R.bagTime * times;
    else if (item === "cone") for (let n = 0; n < times; n++) {
      // Two of them stand next to each other, with room for one car.
      const k = `c${this.next++}`, q = t.paths[p.path], s0 = p.s - 4.5 - n * 3, half = along(q, q.half, s0) - 1, lat = Math.max(-half, Math.min(half, p.lat + (times > 1 ? (n ? 2.6 : -2.6) : 0))), w = spot(q, s0), o = new Thing();
      Object.assign(o, { kind: "cone", x: w.x - Math.sin(w.a) * lat, y: w.y + Math.cos(w.a) * lat, z: heightAt(q, s0, lat), a: p.aim, owner: id });
      s.things.set(k, o); this.lives.set(k, R.coneLife);
    } else if (item === "toy") {
      const at = sim.ranks.list.indexOf(id), front = sim.ranks.list.slice(0, Math.max(0, at)).reverse().filter((q) => !(s.players.get(q)?.time ?? 1));
      for (let n = 0; n < times; n++) {
        const k = `t${this.next++}`, o = new Thing(), away = times > 1 ? (n ? 1.4 : -1.4) : 0;
        Object.assign(o, { kind: "toy", x: p.x + Math.cos(p.aim) * 3 - Math.sin(p.aim) * away, y: p.y + Math.sin(p.aim) * 3 + Math.cos(p.aim) * away, z: p.z, a: p.aim, owner: id, target: front[n] ?? front[0] ?? "" });
        s.things.set(k, o); this.toys.set(k, { s: lapAt(t, p) + 3, far: sim.ranks.run(id).far + 3, lat: p.lat + away, life: R.toyLife, age: 0, path: p.path });
      }
    } else {
      const to = sim.ranks.list.find((q) => q !== id && !(s.players.get(q)?.time ?? 1));
      if (!to) return;
      s.safety = R.safetyTime * (times > 1 ? 1.4 : 1); s.safetyFor = to; this.quiet = SAFETY_AGAIN + R.safetyTime; sim.emit({ k: "safety", id: to, by: id });
    }
  }

  /** A Toy Car drives along the road and turns towards its target when that is close. */
  private roll(k: string, y: Toy, dt: number): void {
    const { sim } = this, s = sim.state, t = sim.track, o = s.things.get(k)!, R = this.rules, target = s.players.get(o.target), run = sim.ranks.runs.get(o.target);
    y.age += dt; y.life -= dt;
    if (y.life <= 0 || (target && target.time)) return this.remove(k);
    const gap = run ? run.far - y.far : 60, v = gap < 14 && target ? Math.max(R.toyNear * 0.7, Math.min(R.toyNear, speedOf(target) + 9)) : R.toySpeed;
    y.far += v * dt; y.s += v * dt;
    if (y.s >= t.length) y.s -= t.length;
    // It takes the same shortcut as its target.
    let path = 0, at = y.s;
    if (target?.path) { const c = t.cuts[target.path - 1], long = (((c.to - c.from) % t.length) + t.length) % t.length, d = ahead(t, c.from, y.s); if (d > 0 && d < long) { path = target.path; at = (d / long) * t.paths[path].length; } }
    const q = t.paths[path], half = along(q, q.half, at) - 0.8, want = gap < 45 && gap > -4 && target ? target.lat : path === y.path ? y.lat * (1 - dt * 0.4) : 0;
    y.path = path; y.lat += Math.max(-13 * dt, Math.min(13 * dt, Math.max(-half, Math.min(half, want)) - y.lat));
    const w = spot(q, at), x = w.x - Math.sin(w.a) * y.lat, z = w.y + Math.cos(w.a) * y.lat;
    o.a = Math.atan2(z - o.y, x - o.x); o.x = x; o.y = z; o.z = heightAt(q, at, y.lat);
    if (target && gap < -14) this.remove(k);
  }

  /** The Safety Car stays in front of the leader. Whoever is close behind has to wait too. */
  private waiting(dt: number): void {
    const s = this.sim.state, R = this.rules, lead = this.sim.ranks.runs.get(s.safetyFor);
    if (s.safety > 0) {
      s.safety = Math.max(0, s.safety - dt);
      if (!lead || (s.players.get(s.safetyFor)?.time ?? 1)) s.safety = 0;
      else s.safetyS = lapOf(this.sim.track, 0, (((lead.far + 15) % this.sim.track.length) + this.sim.track.length) % this.sim.track.length);
    }
    for (const [id, p] of s.players) {
      const r = this.sim.ranks.runs.get(id), d = lead && r ? lead.far - r.far : 1e9, on = s.safety > 0 && d >= -20 && d < R.safetyLong && !p.time, to = on ? R.safetyTop + (1 - R.safetyTop) * Math.max(0, d / R.safetyLong) ** 2 : 1;
      // Waiting is a good time to fill the battery: that is what the leader gets for it.
      if (on) p.power = Math.min(100, p.power + (1 - p.slow) * R.safetyCharge * dt);
      if (p.slow !== to) p.slow += Math.max(-dt * 1.6, Math.min(dt * 1.2, to - p.slow));
    }
  }
}
