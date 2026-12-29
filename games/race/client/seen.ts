import { PREDICTED, type Player } from "../schema.ts";
import { heightAt, locate, along, type Track } from "../track.ts";

// Where every car is on the screen at this moment. Everything that draws uses this, and never the positions of the server.
//
// Your own car is calculated in advance (see main.ts). The others arrive a moment late, and at 50 metres per second that is a whole car length.
// So they are moved on along the curve they were driving, up to the same moment as your own car. That way you see the gap that the server sees too.

export interface Seen {
  id: string; p: Player; mine: boolean;
  /** The ground, and z up, like in the rules. */
  x: number; y: number; z: number; aim: number;
  vx: number; vy: number; speed: number;
  /** How the road leans below the car, in radians: nose up, and right side down. */
  pitch: number; roll: number;
  /** Metres that the wheels are above the road. */
  up: number;
}
/** Never further ahead than this, in seconds: after a hiccup it would be a wild guess. */
const MOST = 0.25;
/** How soon a wrong guess is gone, in 1/seconds: to the side, and along the road. There it is mostly news that came one step early or late, and that averages out. */
const SOFT = 6, LONG = 1.8;
interface Other { seen: Seen; bx: number; by: number; bz: number; at: number }

export class Everybody {
  readonly list: Seen[] = [];
  private others = new Map<string, Other>();
  private out = { s: 0, lat: 0 };

  /** `lead` is how many seconds your own car is ahead of the last news from the server. `own` gives the values of your own car. */
  update(players: Iterable<[string, Player]>, me: string, track: Track, now: number, dt: number, lead: number, own: ((k: (typeof PREDICTED)[number]) => number) | null): Seen[] {
    this.list.length = 0;
    const ids = new Set<string>();
    for (const [id, p] of players) {
      if (!p.inGame) continue;
      ids.add(id);
      let o = this.others.get(id);
      if (!o) this.others.set(id, (o = { seen: { id, p, mine: id === me, x: p.x, y: p.y, z: p.z, aim: p.aim, vx: p.vx, vy: p.vy, speed: 0, pitch: 0, roll: 0, up: 0 }, bx: p.x, by: p.y, bz: p.z, at: now }));
      const q = o.seen; q.p = p; q.mine = id === me;
      if (q.mine && own) { q.x = own("x"); q.y = own("y"); q.z = own("z"); q.aim = own("aim"); q.vx = own("vx"); q.vy = own("vy"); o.bx = NaN; }
      else {
        const fresh = p.x !== o.bx || p.y !== o.by || p.z !== o.bz;
        if (fresh) { o.bx = p.x; o.by = p.y; o.bz = p.z; o.at = now; }
        // The commands that the server has not used yet already say how old the news is.
        const t = Math.min(MOST, own ? lead : (now - o.at) / 1000), w = p.back > 0 ? 0 : p.yaw, v = Math.hypot(p.vx, p.vy);
        // Along an arc: the direction turns as fast as the nose does.
        const a = Math.atan2(p.vy, p.vx), far = v * t, half = (w * t) / 2, k = Math.abs(half) > 1e-3 ? Math.sin(half) / half : 1;
        const x = p.x + Math.cos(a + half) * far * k, y = p.y + Math.sin(a + half) * far * k, aim = p.aim + w * t; let z = p.z;
        if (p.air > 0.03 || p.back > 0) z += p.vz * t - 13 * t * t;
        else { const path = track.paths[p.path] ?? track.paths[0]; locate(path, x, y, p.s + far, this.out); z = heightAt(path, this.out.s, this.out.lat); }
        // The car goes on with its own speed, and slides softly to where it should be. News comes in bumps, and this hides them.
        const cos = Math.cos(w * dt), sin = Math.sin(w * dt), dx = p.vx * dt, dy = p.vy * dt;
        let ex = q.x + dx * cos - dy * sin - x, ey = q.y + dx * sin + dy * cos - y, ez = q.z + (p.air > 0.03 ? p.vz * dt : 0) - z, ea = q.aim + w * dt - aim;
        if (Math.hypot(ex, ey) > 9) ex = ey = ez = ea = 0;
        const s = Math.exp(-SOFT * dt), cx = v > 5 ? p.vx / v : 1, cy = v > 5 ? p.vy / v : 0, f = (ex * cx + ey * cy) * Math.exp(-(v > 5 && p.spin <= 0 ? LONG : SOFT) * dt), l = (ey * cx - ex * cy) * s;
        q.x = x + cx * f - cy * l; q.y = y + cy * f + cx * l; q.z = z + ez * Math.exp(-3 * SOFT * dt); q.aim = aim + ea * s; q.vx = p.vx; q.vy = p.vy;
      }
      q.speed = Math.hypot(q.vx, q.vy);
      this.lean(q, p, track, dt);
      this.list.push(q);
    }
    for (const id of this.others.keys()) if (!ids.has(id)) this.others.delete(id);
    return this.list;
  }
  get(id: string): Seen | undefined { return this.others.get(id)?.seen; }

  private lean(q: Seen, p: Player, t: Track, dt: number): void {
    const path = t.paths[p.path] ?? t.paths[0]; locate(path, q.x, q.y, p.s, this.out);
    const { s, lat } = this.out, i = Math.min(path.n - 1, Math.max(0, Math.round(s / path.step))), rel = q.aim - path.a[i % path.n], slope = path.hole[i % path.n] ? 0 : (heightAt(path, s + 1.6, lat) - heightAt(path, s - 1.6, lat)) / 3.2, tilt = along(path, path.tilt, s);
    // Below zero is only for whoever falls off: far below the road.
    const up = q.z - heightAt(path, s, lat); q.up = up < -0.6 ? up : Math.max(0, up);
    const free = q.up > 0.15, pitch = free ? Math.max(-0.5, Math.min(0.4, p.vz / Math.max(20, q.speed))) : Math.atan(slope * Math.cos(rel) + tilt * Math.sin(rel)), roll = free ? 0 : Math.atan(tilt * Math.cos(rel) - slope * Math.sin(rel)), k = 1 - Math.exp(-dt * (free ? 5 : 16));
    q.pitch += (pitch - q.pitch) * k; q.roll += (roll - q.roll) * k;
  }
}
