import { HELI_EYE, HELI_TALL, eyeHeight, eyeOf, tallness } from "./move.ts";
import type { Heli, Player } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import type { Entry } from "./spec.ts";
import { viewOf, type Terrain } from "./terrain.ts";

// What a bot notices. This is the only file for bots that may look at enemies, and it only passes on
// what a person in the same place could know from the screen and the speakers.

/** Somebody noticed or remembered. Where they are is what the bot believes. */
export interface Contact {
  x: number; y: number; z: number; vx: number; vy: number; tall: number;
  /** In sight and noticed. */
  seen: boolean;
  /** When they were last in sight, and since when they are. */
  at: number; since: number;
  /** How far a glimpse is from being noticed. 1 = noticed. */
  hunch: number;
  /** Next moment to check. */
  next: number;
  /** Is there a free line to them, noticed or not? And only to their head? */
  line: boolean; onlyHead: boolean;
  hp: number; aim: number; shield: boolean;
  /** 1 = keeps going the same way, 0 = steps back and forth around (midX, midY). */
  steady: number; midX: number; midY: number;
  /** The place where they were last seen turned out to be empty. */
  gone: boolean;
  /** Where they were in the last moments, because nobody reacts at once. */
  trail: { t: number; x: number; y: number; z: number; tall: number }[];
}
export interface Senses {
  contacts: Map<string, Contact>;
  /** Per place: when it was last in view, and how much there is to expect somebody there. */
  viewed: Float32Array; heat: Float32Array;
  nextView: number;
  /** Something hit the bot from this direction. */
  alarm: { a: number; t: number } | null;
  /** The last noise that was handled, and the last look at the UAV. */
  heard: number; pinged: number;
}
export const newSenses = (): Senses => ({ contacts: new Map(), viewed: new Float32Array(0), heat: new Float32Array(0), nextView: 0, alarm: null, heard: -1, pinged: -99 });

/** Where somebody looks from: their own eyes, or a helicopter. */
export type Eyes = Pick<Player, "x" | "y" | "z" | "mx" | "my" | "aim" | "pitch" | "duck" | "zoom" | "lean" | "air" | "a">;
export const aloft = (p: Player, h: Heli): Eyes => ({ x: h.x, y: h.y, z: h.z + HELI_EYE - eyeHeight({ duck: 0 }), mx: h.mx, my: h.my, aim: h.aim, pitch: h.pitch, duck: 0, zoom: 0, lean: 0, air: 0, a: p.a });
/** A helicopter is a contact of its own, next to whoever called it. */
const SKY = "heli ";

/** Half the width of a normal screen. */
const WIDE = Math.tan((56 * Math.PI) / 180);
/** How far a noise reaches, as in client/view.ts. There is no left or right in it, so only the distance is known. */
const LOUD: Record<string, number> = { shot: 32, throw: 14, dash: 14 };
export const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How far somebody is from the middle of the screen: 0 in the middle, 1 at the edge, more is out of view. */
const offCentre = (sim: PaintSim, p: Eyes, x: number, y: number): number => {
  const a = Math.abs(turnTo(p.aim, Math.atan2(y - p.y, x - p.x))), zoom = 1 + ((sim.content.weapons[p.a.weapon]?.zoom ?? 1) - 1) * p.zoom;
  return a > 1.4 ? 9 : (Math.tan(a) * zoom) / WIDE;
};

export function sense(sim: PaintSim, id: string, p: Player, s: Senses, B: Entry<"bots">, t: Terrain, me: number, dt: number, from: Eyes = p): void {
  const now = sim.time, eye = eyeOf(from);
  if (s.viewed.length !== t.n) { s.viewed = new Float32Array(t.n).fill(-30); s.heat = new Float32Array(t.n); s.contacts.clear(); }

  /** `who` is only there when it is about somebody themselves, not about their helicopter. */
  const notice = (oid: string, o: Player | Heli, who: Player | null): void => {
    let c = s.contacts.get(oid);
    if (!c) s.contacts.set(oid, (c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, tall: 1.6, seen: false, at: -99, since: -99, hunch: 0, next: now + sim.rng() * 0.1, line: false, onlyHead: false, hp: 1, aim: 0, shield: false, steady: 1, midX: 0, midY: 0, gone: true, trail: [] }));
    if (now >= c.next) {
      const step = 0.1, tall = who ? tallness(who) : HELI_TALL, top = who ? eyeOf(who) : o, off = offCentre(sim, from, o.x, o.y), d = Math.hypot(o.x - from.x, o.y - from.y);
      c.next = now + step;
      // Behind a face full of paint you see nothing, and a barrel that stands still is a barrel, unless you just saw who climbed in.
      const fooled = p.blind > 0 || (!!who && who.barrel > 0 && !c.seen && Math.hypot(who.mx, who.my) < 0.5 && d > 2.5 && now - c.at > 1);
      const body = !fooled && off < 1 && sim.clear(eye.x, eye.y, eye.z, o.x, o.y, o.z + tall * 0.5), head = !fooled && off < 1 && (body || sim.clear(eye.x, eye.y, eye.z, top.x, top.y, o.z + tall * 0.88));
      c.line = head;
      c.onlyHead = head && !body;
      if (head) {
        // The edge of the screen, distance and hiding make people hard to notice. Moving and shooting give them away.
        const fresh = now - c.at < 3, moving = Math.hypot(o.mx, o.my) > 2;
        const need = B.reaction * (1 + 1.5 * off * off) * (0.75 + d / 40) * (c.onlyHead ? 1.5 : 1) * (moving ? 0.9 : 1.3) * (fresh ? 0.6 : 1);
        c.hunch = Math.min(1, c.hunch + step / Math.max(0.05, need));
        if (c.hunch >= 1 && !c.seen) { c.seen = true; c.since = now; c.trail.length = 0; }
      } else {
        c.hunch = Math.max(0, c.hunch - step / 1.5);
        c.seen = false;
      }
    }
    if (!c.seen) return;
    c.trail.push({ t: now, x: o.x, y: o.y, z: o.z, tall: who ? tallness(who) : HELI_TALL });
    if (c.trail.length > 45) c.trail.shift();
    // Everything known about them is a moment old.
    let k = c.trail.length - 1;
    while (k > 0 && c.trail[k].t > now - B.tracking) k--;
    const a = c.trail[k], b = c.trail[Math.max(0, k - 6)], span = a.t - b.t;
    c.x = a.x; c.y = a.y; c.z = a.z; c.tall = a.tall;
    c.vx = span > 0 ? (a.x - b.x) / span : 0;
    c.vy = span > 0 ? (a.y - b.y) / span : 0;
    if (c.next === now + 0.1 && k > 12) {
      // Somebody who steps back and forth is not worth aiming ahead of.
      let path = 0, mx = 0, my = 0;
      const from = Math.max(0, k - 36);
      for (let i = from; i <= k; i++) { const u = c.trail[i]; mx += u.x; my += u.y; if (i > from) path += Math.hypot(u.x - c.trail[i - 1].x, u.y - c.trail[i - 1].y); }
      c.midX = mx / (k - from + 1); c.midY = my / (k - from + 1);
      c.steady = path < 0.3 ? 1 : Math.hypot(a.x - c.trail[from].x, a.y - c.trail[from].y) / path;
    } else if (k <= 12) c.steady = 1;
    c.at = now;
    c.gone = false;
    c.hp = o.hp; c.aim = o.aim; c.shield = !!who && who.shield > 0;
  };
  for (const [oid, o] of sim.state.players) if (oid !== id && !sim.sameTeam(p, o)) { if (o.alive && o.inGame) notice(oid, o, o); else s.contacts.delete(oid); }
  for (const [oid, h] of sim.state.helis) { const o = sim.state.players.get(oid); if (o && oid !== id && !sim.sameTeam(p, o)) notice(SKY + oid, h, null); }
  for (const key of s.contacts.keys()) if (key.startsWith(SKY) && !sim.state.helis.has(key.slice(SKY.length))) s.contacts.delete(key);

  // A UAV shows everybody now and then, to the whole team.
  if (now - s.pinged >= sim.content.streaks.main.uavEvery && [...sim.state.players.values()].some((q) => q.uav > 0 && sim.sameTeam(p, q))) {
    s.pinged = now;
    for (const [oid, c] of s.contacts) {
      const o = sim.state.players.get(oid);
      // Gone home in the meantime.
      if (o && !c.seen) Object.assign(c, { x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, tall: 1.6, at: now, gone: false });
    }
  }
  for (const n of sim.noises) if (n.n > s.heard) { s.heard = n.n; hear(sim, id, p, s, t, n, from); }

  // Remember which places were in view, and forget slowly what was going on there.
  if (now < s.nextView) return;
  s.nextView = now + 0.2;
  const view = viewOf(t, me), look = Math.cos(Math.atan(WIDE / (1 + ((sim.content.weapons[from.a.weapon]?.zoom ?? 1) - 1) * from.zoom))), ax = Math.cos(from.aim), ay = Math.sin(from.aim);
  for (let i = 0; i < t.n; i++) {
    s.heat[i] *= 0.985;
    if (!view[i]) continue;
    const dx = t.x[i] - from.x, dy = t.y[i] - from.y, d = Math.hypot(dx, dy);
    if (d < 2.5 || dx * ax + dy * ay > look * d) { s.viewed[i] = now; s.heat[i] = 0; }
  }
  for (const c of s.contacts.values()) {
    if (c.seen || c.gone || c.line || now - c.at < 0.3) continue;
    // Looking at an empty place.
    if (offCentre(sim, from, c.x, c.y) > 0.8 || !sim.clear(eye.x, eye.y, eye.z, c.x, c.y, c.z + 1.3)) continue;
    c.gone = true;
    warm(s, t, now, 1.5, (x, y) => Math.hypot(x - c.x, y - c.y) < 4 + 6 * Math.min(3, now - c.at));
  }
}

/** Expects somebody in these places, except where the bot just looked. */
function warm(s: Senses, t: Terrain, now: number, much: number, where: (x: number, y: number) => boolean): void {
  for (let i = 0; i < t.n; i++) if (t.ok[i] && now - s.viewed[i] > 0.7 && where(t.x[i], t.y[i])) s.heat[i] = Math.min(3, s.heat[i] + much);
}

/** Something that made a sound, or hit somebody. */
export interface Noise { n: number; t: number; k: string; by: string; to: string; x: number; y: number; z: number; a: number }

function hear(sim: PaintSim, id: string, p: Player, s: Senses, t: Terrain, n: Noise, eyes: Eyes): void {
  if (n.k === "hit") {
    // The screen shows an arrow to where it came from.
    if (n.to !== id) return;
    const a = n.a + Math.PI + (sim.rng() - 0.5) * 0.3;
    s.alarm = { a, t: n.t };
    warm(s, t, sim.time, 0.8, (x, y) => Math.abs(turnTo(a, Math.atan2(y - eyes.y, x - eyes.x))) < 0.25);
    return;
  }
  const from = sim.state.players.get(n.by), reach = LOUD[n.k] ?? 0, d = Math.hypot(n.x - eyes.x, n.y - eyes.y);
  if (!from || n.by === id || sim.sameTeam(p, from) || d > reach) return;
  const c = s.contacts.get(n.by);
  if (c?.seen) return;
  // Paint flying out of a gun is easy to spot, if it is on the screen.
  if (c?.line) { c.hunch = Math.min(1, c.hunch + 0.4); return; }
  if (sim.rng() < 0.3) warm(s, t, sim.time, 0.25, (x, y) => Math.abs(Math.hypot(x - eyes.x, y - eyes.y) - d) < 2 + d * 0.15);
}
