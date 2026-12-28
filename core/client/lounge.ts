import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";
import { Actor, EMOTES, type Emote } from "./actor.ts";
import { software } from "./device.ts";
import { menuSounds, tune, wake } from "./menu-sounds.ts";
import { loadModels } from "./models.ts";
import { PartyPlanet, type Place } from "./party-planet.ts";
import { SHOTS, furnish, parts } from "./places.ts";
import type { Lounge as Said } from "./session.ts";
import { handheld } from "./title-scene.ts";

/** Somebody in the lobby, as the menu knows them. */
export interface Someone { id: string; color: string; skin: SkinDef; team: number; bot: boolean; me: boolean; ready: boolean }
interface Body extends Someone { a: Actor; key: string; /** Somebody said where they are. */ told: boolean; mood: number; gone: number; bumped: number }
const PLACES: Place[] = ["lobby", "mirror"], FLOOR = 0.27, EDGE = 4.35;

/**
 * Everybody who waits for the match, on the dance floor of the planet. People drop in, dance, and walk to where they tap.
 * Where somebody stands has no meaning for the game. The menu passes it on to the others with `say`.
 */
export class Lounge {
  readonly canvas = document.createElement("canvas");
  /** Tells the others what you do. */
  say: (m: Said) => void = () => {};
  private world: PartyPlanet;
  private all = new Map<string, Body>();
  private last = 0; private loaded = false; private dressing = false;
  private double: { hero: Actor; twin: Actor } | null = null; private worn = ""; private spin = 0;
  private ray = new THREE.Raycaster(); private keys = new Set<string>(); private sent = 0; private v = new THREE.Vector3();
  private teams = 0; private free: (() => void) | null = null;

  constructor() {
    this.canvas.className = "lounge";
    this.world = new PartyPlanet(this.canvas, PLACES, "lobby"); furnish(this.world, PLACES); this.aim(); this.world.cut();
    void loadModels().then(() => { this.loaded = true; });
    addEventListener("resize", () => { this.aim(); this.world.cut(); });
    let from: number | null = null;
    this.canvas.addEventListener("pointerdown", (e) => { wake(); from = e.clientX; if (!this.dressing) this.tap(e.clientX, e.clientY); });
    addEventListener("pointermove", (e) => { if (from === null) return; this.spin += (e.clientX - from) * 0.013; from = e.clientX; });
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => { from = null; });
    addEventListener("keydown", (e) => {
      if (!this.shown || this.dressing || e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
      wake(); if (/^Key[WASD]$/.test(e.code)) this.keys.add(e.code); const n = /^Digit([1-5])$/.exec(e.code); if (n) this.emote(EMOTES[+n[1] - 1]);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code)); addEventListener("blur", () => this.keys.clear());
  }
  shown = false;
  private until = 0;
  /** The match has started, and the floor fades away over it. */
  get leaving(): boolean { return performance.now() < this.until; }
  /** Shows the planet instead of the game, which then hardly has to draw. */
  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on; this.canvas.classList.toggle("bye", !on); this.canvas.style.pointerEvents = on ? "" : "none"; this.keys.clear();
    if (on) this.free = rest(document.getElementById("game") as HTMLCanvasElement | null); else { this.free?.(); this.free = null; this.until = performance.now() + 700; for (const b of this.all.values()) b.a.do("jump"); }
  }
  private aim(): void { const s = SHOTS[this.dressing ? "mirror" : "lobby"]; this.world.shot = innerHeight > innerWidth ? s.tall : s.wide;
    // On an upright phone the names of a full lobby stand above the heads.
    if (innerHeight > innerWidth && !this.dressing && this.all.size > 5) this.world.shot = { ...s.tall, to: [s.tall.to[0], s.tall.to[1] + (this.all.size > 8 ? 1.1 : 0.6), s.tall.to[2]] };
  }

  // ---------------------------------------------------------------- who is there
  private order = ""; 
  sync(people: Someone[], teams: number): void {
    if (!this.loaded) return;
    this.teams = teams;
    const seen = new Set<string>(), first = !this.all.size, order = people.map((p) => p.id + p.team).join(); let fresh = false;
    people.forEach((p, i) => {
      seen.add(p.id);
      let b = this.all.get(p.id);
      if (!b) {
        const a = new Actor(p.color, p.skin); b = { ...p, a, key: "", told: false, mood: 1 + Math.random() * 5, gone: 0, bumped: 0 }; this.all.set(p.id, b); this.world.scene.add(a.obj); fresh = true;
        const [x, z] = this.slot(p, people); a.obj.position.set(x, FLOOR, z); a.face = -x * 0.05; a.fall((first ? 5 : 9) + i * (first ? 1.1 : 0));
        a.onLand = (hard) => { menuSounds.land(hard); this.world.effects.dust(a.obj.position.x, a.obj.position.z, software ? 3 : 8, { y: FLOOR, color: software ? "#a58fd0" : "#ffe9ff" }); this.world.effects.ring(a.obj.position.x, a.obj.position.z, 1.2, a.color, 0.4, FLOOR + 0.05); this.push(b!, 1.5); setTimeout(() => { if (!a.doing) a.do("wave"); }, 350 + Math.random() * 300); };
      } else if (b.team !== p.team && teams) { b.told = false; }
      if (b.a.wear(p.color, p.skin) && b.key) b.a.poke(6); b.key = "worn";
      if (p.ready && !b.ready) { b.a.do("jump"); this.world.effects.confetti(b.a.obj.position.x, 1.7, b.a.obj.position.z, 16, { colors: [p.color, "#8dffb0", "#ffffff"], speed: 3, up: 4 }); menuSounds.ready(); b.mood = 1; }
      const was = b.team; Object.assign(b, p);
      if (!b.told && (order !== this.order || was !== p.team) && !b.a.falling) { const [x, z] = this.slot(p, people); if (Math.hypot(x - b.a.obj.position.x, z - b.a.obj.position.z) > 0.3) b.a.goal = { x, z }; }
    });
    if (order !== this.order) { this.order = order; this.aim(); }
    for (const [id, b] of this.all) if (!seen.has(id)) { const at = b.a.obj.position; this.world.effects.smoke(at.x, 0.9, at.z, 8, "#ffffff", { speed: 1.5, size: 0.7 }); this.world.effects.star(at.x, 1.1, at.z, 1.3); menuSounds.unready(); b.a.dispose(); this.all.delete(id); }
    // Somebody new does not know where the others went.
    if (fresh) { const m = this.me; if (m?.told) this.say({ x: m.a.obj.position.x, z: m.a.obj.position.z, now: true }); }
  }
  private get me(): Body | undefined { for (const b of this.all.values()) if (b.me) return b; }
  /** Where somebody stands who has not walked anywhere: people in front, bots behind them, teams next to each other. */
  private slot(p: Someone, people: Someone[]): [number, number] {
    const group = this.teams ? people.filter((q) => q.team === p.team) : people, sorted = [...group].sort((a, b) => Number(a.bot) - Number(b.bot)), i = sorted.findIndex((q) => q.id === p.id), n = sorted.length;
    const tall = innerHeight > innerWidth, cols = tall ? (this.teams ? 2 : n === 4 ? 2 : Math.min(3, n)) : this.teams ? (this.teams > 2 ? 2 : 3) : n <= 5 ? n : Math.ceil(n / Math.ceil(n / 5)), row = Math.floor(i / cols), many = Math.min(cols, n - row * cols), k = i % cols, gap = tall ? (this.teams ? 1.05 : 1.55) : this.teams ? 1.25 : n <= 4 ? 1.75 : 1.5, from = Math.min(1.7, 0.4 + Math.ceil(n / cols) * 0.55);
    // From the middle to the sides, so that whoever comes first is in the middle.
    const at = (k % 2 ? -1 : 1) * Math.ceil(k / 2), mid = many % 2 ? 0 : 0.5, x = (at + mid * (1)) * gap + (row % 2 && many === cols ? gap * 0.5 * (many % 2 ? 1 : 0) : 0), centre = this.teams ? (p.team - 1 - (this.teams - 1) / 2) * (this.teams > 2 ? 2.5 : tall ? 2.6 : 4.4) : 0;
    const z = from - row * 1.5, reach = Math.sqrt(Math.max(1, EDGE * EDGE - z * z)); return [Math.max(-reach, Math.min(reach, centre + x)), z];
  }
  /** What somebody else did. */
  heard(id: string, m: Said): void {
    const b = this.all.get(id); if (!b) return;
    if (m.x !== undefined && m.z !== undefined) { const d = Math.hypot(m.x, m.z), k = d > EDGE ? EDGE / d : 1, to = { x: m.x * k, z: m.z * k }; b.told = true; b.a.goal = to; }
    if ((EMOTES as readonly string[]).includes(m.act ?? "")) this.act(b, m.act as Emote);
  }
  emote(e: Emote): void { const b = this.me; if (!b || this.dressing) return; this.act(b, e); this.say({ act: e }); }
  private act(b: Body, e: Emote): void {
    b.a.do(e); b.mood = 3 + Math.random() * 4; if (e === "jump" || e === "spin") menuSounds.boing(); else menuSounds.hover(EMOTES.indexOf(e));
    const at = b.a.obj.position; if (e === "cheer") this.world.effects.confetti(at.x, 1.8, at.z, 26, { colors: [b.color, "#ffd23f", "#ffffff"], speed: 4, up: 5 });
  }
  private tap(x: number, y: number): void {
    const b = this.me; if (!b) return;
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.world.camera);
    for (const o of this.all.values()) { this.v.copy(o.a.obj.position); this.v.y += 0.8; if (this.ray.ray.distanceToPoint(this.v) < 0.5) { if (o === b) { this.emote("jump"); return; } break; } }
    const r = this.ray.ray, k = (FLOOR - r.origin.y) / r.direction.y; if (k <= 0) return;
    this.walk(b, r.origin.x + r.direction.x * k, r.origin.z + r.direction.z * k); this.world.effects.ring(b.a.goal!.x, b.a.goal!.z, 0.6, b.color, 0.35, FLOOR + 0.04);
  }
  private walk(b: Body, x: number, z: number): void {
    const d = Math.hypot(x, z), k = d > EDGE ? EDGE / d : 1; b.a.goal = { x: x * k, z: z * k }; b.told = true; if (b.a.doing) b.a.do("");
    const now = performance.now(); if (now - this.sent > 180) { this.sent = now; this.say(b.a.goal); }
  }
  /** Everybody around this one gets a push. */
  private push(b: Body, power: number): void { for (const o of this.all.values()) if (o !== b) { const dx = o.a.obj.position.x - b.a.obj.position.x, dz = o.a.obj.position.z - b.a.obj.position.z, d = Math.hypot(dx, dz) || 1; if (d < 1.5) o.a.poke(power * 3); } }

  // ---------------------------------------------------------------- the dressing room
  dress(on: boolean): void { if (on === this.dressing) return; this.dressing = on; this.spin = 0; this.world.go(on ? "mirror" : "lobby"); this.aim(); menuSounds.roll(); }
  /** Whoever stands in front of the mirror. */
  private mirrored(dt: number, beat: number): void {
    const b = this.me; if (!b || (!this.dressing && this.world.site("lobby").root.visible && !this.world.moving)) return;
    if (!this.double) {
      const hero = new Actor(b.color, b.skin), twin = new Actor(b.color, b.skin); hero.obj.position.set(0, 0.43, 0.35); this.world.site("mirror").root.add(hero.obj);
      twin.obj.scale.set(0.8, 0.8, -0.28); twin.obj.position.set(-0.28, 0.64, -0.6); parts.mirror!.glass.add(twin.obj); this.double = { hero, twin };
    }
    const { hero, twin } = this.double, key = b.color + JSON.stringify(b.skin);
    if (key !== this.worn) { hero.wear(b.color, b.skin); twin.wear(b.color, b.skin); if (this.worn && this.dressing) { hero.do((["spin", "cheer", "jump", "wave"] as const)[Math.floor(Math.random() * 4)]); this.spin = 0; this.world.effects.confetti(0, 1.2, 0.6, 14, { colors: [b.color, b.skin.accent, "#ffffff"], speed: 3.2, up: 3 }); } this.worn = key; }
    hero.face = twin.face = this.spin; parts.mirror!.plate.rotation.y = this.spin; hero.update(dt, beat); if (twin.doing !== hero.doing) twin.do(hero.doing); twin.update(dt, beat);
  }

  // ---------------------------------------------------------------- every frame
  draw(): void {
    const now = performance.now() / 1000, past = this.last ? now - this.last : 0.016, dt = Math.min(0.05, past), w = this.world; this.last = now;
    const beat = tune.beat() ?? w.beat, me = this.me, all = [...this.all.values()];
    if (me && this.keys.size && !me.a.falling) {
      const x = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0), z = (this.keys.has("KeyS") ? 1 : 0) - (this.keys.has("KeyW") ? 1 : 0), d = Math.hypot(x, z); if (d) this.walk(me, me.a.obj.position.x + x / d, me.a.obj.position.z + z / d);
    }
    for (const b of all) {
      b.a.obj.visible = !this.dressing || w.moving; b.bumped = Math.max(0, b.bumped - dt);
      if (!b.a.doing && !b.a.falling && !b.a.goal) {
        b.mood -= dt;
        if (b.mood < 0) { b.mood = 3 + Math.random() * 7; b.a.do((b.ready ? ["dance", "cheer", "dance", "spin"] : b.bot ? ["dance", "wave", "look", "jump"] : ["wave", "look", "dance"])[Math.floor(Math.random() * (b.ready || b.bot ? 4 : 3))] as Emote); } else b.a.do("groove");
      }
      // A slow computer shows fewer pictures of a fall, and not a slower fall.
      for (let left = Math.min(0.4, past); left > 1e-4; left -= 0.05) b.a.update(Math.min(0.05, left), beat);
      const p = b.a.obj.position, d = Math.hypot(p.x, p.z); if (d > EDGE + 0.15) { p.x *= (EDGE + 0.15) / d; p.z *= (EDGE + 0.15) / d; }
      // While the planet rolls, the floor takes them along.
      p.y = FLOOR; const a = w.turn - PartyPlanet.angle("lobby"); if (Math.abs(a) > 1e-3) { b.a.obj.rotation.z = a; } else b.a.obj.rotation.z = 0;
    }
    this.floorTurn(w.turn - PartyPlanet.angle("lobby"));
    // ---- nobody stands inside somebody else, and whoever runs into you gives you a push
    for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
      const a = all[i], b = all[k], p = a.a.obj.position, q = b.a.obj.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 0.82 || a.a.falling || b.a.falling) continue;
      const nx = d ? dx / d : 1, nz = d ? dz / d : 0, over = (0.82 - d) / 2, go = !!a.a.goal !== !!b.a.goal, hit = a.a.goal ? b : a, sign = hit === b ? 1 : -1; p.x -= nx * over; p.z -= nz * over; q.x += nx * over; q.z += nz * over;
      if (go && !hit.bumped) { hit.bumped = 0.6; hit.a.shove(nx * sign * 4.2, nz * sign * 4.2); menuSounds.bump(); w.effects.star(p.x + dx / 2, 1.0, p.z + dz / 2, 0.42); }
    }
    parts.tiles?.(all.filter((b) => !b.a.falling).map((b) => ({ x: b.a.obj.position.x, z: b.a.obj.position.z, color: b.color })));
    this.mirrored(dt, beat);
    w.draw(dt, handheld());
  }
  private holder = 0;
  private floorTurn(a: number): void {
    if (a === this.holder) return; this.holder = a;
    // The people stand in the world and not on the planet, so they have to go round with it.
    const s = Math.sin(a), c = Math.cos(a); for (const b of this.all.values()) { const o = b.a.obj; o.matrixAutoUpdate = Math.abs(a) < 1e-3; if (o.matrixAutoUpdate) continue; o.updateMatrix(); this.m.makeTranslation(-16 * -s * 0, 0, 0); this.m.set(c, -s, 0, -16 * s, s, c, 0, 16 * c - 16, 0, 0, 1, 0, 0, 0, 0, 1); o.rotation.z = 0; o.updateMatrix(); o.matrix.premultiply(this.m); }
  }
  private m = new THREE.Matrix4();
  /** Where the name of somebody goes on the screen, in pixels, or null when they are not in the picture. */
  above(id: string): { x: number; y: number; far: number } | null {
    const b = this.all.get(id); if (!b || this.dressing || this.world.moving) return null;
    this.v.copy(b.a.obj.position); this.v.y += Math.min(b.a.top, 3.4); this.v.project(this.world.camera);
    return { x: (this.v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - this.v.y * 0.5) * innerHeight, far: this.v.z };
  }
}

/**
 * The game below is covered, but it does not know. This lets its big pictures go by without drawing them, except one now and then,
 * so that everything is warm when the match starts. What it prepares in smaller sizes still works. Returns the way back.
 */
function rest(canvas: HTMLCanvasElement | null): () => void {
  const gl = canvas?.getContext("webgl2"); if (!canvas || !gl) return () => {};
  let big = false, n = 0; const own = ["viewport", "drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"] as const;
  gl.viewport = (x, y, w, h) => { const was = big; big = w >= canvas.width * 0.95 && h >= canvas.height * 0.95; if (big && !was) n++; WebGL2RenderingContext.prototype.viewport.call(gl, x, y, w, h); };
  for (const k of own.slice(1)) { const real = WebGL2RenderingContext.prototype[k] as (...a: number[]) => void; (gl as unknown as Record<string, unknown>)[k] = (...a: number[]) => { if (!big || n % 90 < 3) real.apply(gl, a); }; }
  return () => { for (const k of own) delete (gl as unknown as Record<string, unknown>)[k]; };
}
