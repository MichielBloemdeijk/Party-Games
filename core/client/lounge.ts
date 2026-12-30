import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";
import { Actor, EMOTES, STYLES, type Emote } from "./actor.ts";
import { software } from "./device.ts";
import { Dressing, type Coat, type Tab, type Touched } from "./dressing.ts";
import { menuSounds, tune, wake } from "./menu-sounds.ts";
import { loadModels } from "./models.ts";
import { PartyPlanet, type Place } from "./party-planet.ts";
import { RISER, SHOTS, furnish, parts } from "./places.ts";
import { Puffs, note } from "./puffs.ts";
import type { Lounge as Said } from "./session.ts";
import { handheld } from "./title-scene.ts";

/** Somebody in the lobby, as the menu knows them. */
export interface Someone { id: string; name: string; host: boolean; color: string; skin: SkinDef; team: number; bot: boolean; me: boolean; ready: boolean }
interface Body extends Someone { a: Actor; key: string; /** Somebody said where they are. */ told: boolean; mood: number; gone: number; bumped: number; plate: Plate; /** The order and team that their spot belongs to. */ place: string; /** Its name is over the head until then. */ loud: number; high: number }
const PLACES: Place[] = ["lobby", "mirror"], FLOOR = 0.27, EDGE = 4.1;
/** How high the floor is: there is a step at the back. */
const level = (x: number, z: number): number => (z < 0 && Math.hypot(x, z) > RISER.from ? FLOOR + RISER.high : FLOOR);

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
  private room!: Dressing; private worn = "";
  /** Somebody touched a pot of paint, or themselves in front of the mirror. */ onTouch: (t: Touched) => void = () => {};
  private ray = new THREE.Raycaster(); private keys = new Set<string>(); private sent = 0; private v = new THREE.Vector3();
  private notes = new Puffs(note()); private spots: { beam: THREE.Mesh; b: Body; age: number }[] = []; allReady = false;
  private teams = 0; private free: (() => void) | null = null;

  constructor() {
    this.canvas.className = "lounge";
    this.world = new PartyPlanet(this.canvas, PLACES, "lobby"); furnish(this.world, PLACES); this.room = new Dressing(this.world); this.world.scene.add(this.notes.obj); this.aim(); this.world.cut();
    void loadModels().then(() => { this.loaded = true; });
    addEventListener("resize", () => { this.aim(); this.world.cut(); });
    let from: number | null = null;
    this.canvas.addEventListener("pointerdown", (e) => { wake(); from = e.clientX; this.tap(e.clientX, e.clientY); });
    addEventListener("pointermove", (e) => { if (from === null) return; this.room.spin += (e.clientX - from) * 0.013; from = e.clientX; });
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => { from = null; });
    addEventListener("keydown", (e) => {
      if (!this.shown || this.dressing || e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
      wake(); if (/^Key[WASD]$/.test(e.code)) this.keys.add(e.code); const n = /^Digit([1-5])$/.exec(e.code); if (n) this.emote(EMOTES[+n[1] - 1]);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code)); addEventListener("blur", () => this.keys.clear());
  }
  shown = false;
  private until = 0; private off = -1e6;
  /** Everybody took off, but the lobby is still there. */ onStay: () => void = () => {};
  /** The host pressed start: everybody sees it at once, also before the game has begun to load. False when nobody would see it. */
  start(): boolean { if (this.dressing || !this.shown) return false; menuSounds.launch(); this.say({ act: "launch" }); this.launch(); return true; }
  /** The match has started, and the floor fades away over it. */
  get leaving(): boolean { return performance.now() < this.until; }
  private asleep = false;
  /** Nobody sees it any more: a picture as large as the screen would lie over the whole match, and take its memory. */
  sleep(): void { if (this.asleep || this.shown) return; this.asleep = true; this.canvas.style.visibility = "hidden"; this.world.shrink(); }
  /** Shows the planet instead of the game, which then hardly has to draw. */
  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on; if (on) { this.asleep = false; this.canvas.style.visibility = ""; } this.canvas.classList.toggle("bye", !on); this.canvas.style.pointerEvents = on ? "" : "none"; this.keys.clear();
    if (on) this.free = rest(document.getElementById("game") as HTMLCanvasElement | null); else { this.free?.(); this.free = null; if (!this.dressing) this.launch(); this.until = performance.now() + Math.max(500, 1150 - (performance.now() - this.off)); }
  }
  /** The match begins: everybody goes down, and shoots off like a rocket. */
  private launch(): void {
    if (performance.now() - this.off < 4000) return; this.off = performance.now();
    // When there is no match after all, they come down again.
    setTimeout(() => { if (this.shown) for (const b of this.all.values()) { b.a.do(""); b.a.fall(5 + Math.random() * 3); } this.onStay(); }, 2600);
    parts.blast?.(); this.world.effects.shake(0.25);
    for (const b of this.all.values()) { b.a.goal = null; b.a.do("launch"); b.plate.obj.visible = false; setTimeout(() => { const at = b.a.obj.position; this.world.puffs.add(at.x, at.y, at.z, 6, 1.3, "#ffd9a0"); this.world.effects.ring(at.x, at.z, 1.3, b.color, 0.45, at.y + 0.05); }, 300); }
    const s = this.world.shot; this.world.ease = 1.6; setTimeout(() => { this.world.shot = { ...s, to: [s.to[0], s.to[1] + 4.5, s.to[2]] }; }, 320); setTimeout(() => { this.world.ease = 2.2; this.aim(); this.world.cut(); }, 1300);
  }
  private aim(): void {
    if (this.dressing) { this.world.shot = this.room.shot(); return; }
    const s = SHOTS.lobby, n = this.all.size, tall = innerHeight > innerWidth; this.world.shot = tall ? s.tall : s.wide;
    // A few people are seen from close by, and a crowd from higher up.
    if (!tall && n <= 5 && !this.teams) this.world.shot = { from: [0, 3.9, 11.6], to: [0.25, 1.15, -0.4], fov: 34 };
    // Leave room above the back row for the roster and below the front row for the controls.
    if (n > (tall ? 4 : this.teams ? 2 : 6)) {
      if (tall) {
        // Three pairs stand abreast. Keep the outside players in view on a narrow phone.
        const distance = this.teams > 3 ? Math.max(20, 11.5 * innerHeight / innerWidth) : 20;
        this.world.shot = { from: [0, 7.5 + (distance - 20) * 0.3, distance], to: [0, this.teams > 2 ? 2.7 : 2.2, -0.4], fov: 39 };
      } else if (innerHeight <= 520) this.world.shot = this.teams ? { from: [0, 5.2, 14.8], to: [0, 1.15, -0.9], fov: 34 } : { from: [0, 4.7, 14.3], to: [0, 1.8, -0.9], fov: 34 };
      else {
        // The two cards share this width with the front row.
        const floor = innerWidth >= 900 ? innerWidth - 2 * (236 + 24) : innerWidth;
        const distance = Math.max(13.4, 13.5 * innerHeight / floor);
        this.world.shot = { from: [0, 5.4 + (distance - 13.4) * 0.3, distance], to: [0, this.teams ? 0.75 : 1.05, -0.9], fov: 34 };
      }
    }
  }

  // ---------------------------------------------------------------- who is there
  private order = "";
  sync(people: Someone[], teams: number): void {
    if (!this.loaded) return;
    this.teams = teams;
    const seen = new Set<string>(), first = !this.all.size, order = (innerHeight > innerWidth ? "tall" : "wide") + people.map((p) => p.id + p.team).join(); let fresh = false;
    people.forEach((p, i) => {
      seen.add(p.id);
      let b = this.all.get(p.id);
      if (!b) {
        const a = new Actor(p.color, p.skin); b = { ...p, a, key: "", told: false, mood: 1 + Math.random() * 5, gone: 0, bumped: 0, plate: new Plate(), place: "", loud: performance.now() + (first ? 0 : 6500), high: FLOOR }; this.all.set(p.id, b); this.world.scene.add(a.obj, b.plate.obj); fresh = true; a.style = (this.all.size * 2) % STYLES;
        const [x, z] = this.slot(p, people); b.high = level(x, z); a.obj.position.set(x, b.high, z); a.face = -x * 0.05; a.fall((first ? 5 : 9) + i * (first ? 1.1 : 0));
        a.onLand = (hard) => { menuSounds.land(hard); this.world.puffs.add(a.obj.position.x, a.obj.position.y, a.obj.position.z, 8, 0.8 + hard * 0.6); this.world.effects.ring(a.obj.position.x, a.obj.position.z, 1.2, a.color, 0.4, a.obj.position.y + 0.05); this.push(b!, 1.5); setTimeout(() => { if (!a.doing) a.do("wave"); }, 350 + Math.random() * 300); };
      } else if (b.team !== p.team && teams) { b.told = false; }
      if (b.a.wear(p.color, p.skin) && b.key) b.a.poke(6); b.key = "worn";
      b.a.shades(p.ready); b.plate.write(p.name, p.color, p.host, p.ready, p.me, p.bot);
      if (p.ready && !b.ready) { b.a.do("ready"); b.loud = performance.now() + 2500; this.world.effects.confetti(b.a.obj.position.x, 1.7, b.a.obj.position.z, 16, { colors: [p.color, "#8dffb0", "#ffffff"], speed: 3, up: 4 }); menuSounds.ready(); b.mood = 1; }
      Object.assign(b, p);
      const place = order + p.team; if (!b.told && b.place !== place && !b.a.falling) { b.place = place; const [x, z] = this.slot(p, people); if (Math.hypot(x - b.a.obj.position.x, z - b.a.obj.position.z) > 0.3) b.a.goal = { x, z }; }
    });
    if (order !== this.order) { this.order = order; this.aim(); }
    const guests = people.filter((p) => !p.bot && !p.host); this.allReady = guests.length > 0 && guests.every((p) => p.ready);
    for (const [id, b] of this.all) if (!seen.has(id)) { const at = b.a.obj.position; this.world.puffs.add(at.x, 0.9, at.z, 12, 1.2, b.color); this.world.effects.star(at.x, 1.1, at.z, 1.3); menuSounds.unready(); b.a.dispose(); b.plate.dispose(); this.all.delete(id); }
    // Somebody new does not know where the others went.
    if (fresh) { const m = this.me; if (m?.told) this.say({ x: m.a.obj.position.x, z: m.a.obj.position.z, now: true }); }
  }
  private get me(): Body | undefined { for (const b of this.all.values()) if (b.me) return b; }
  /** Where somebody stands who has not walked anywhere: people in front, the others on the step behind them, teams next to each other. */
  private slot(p: Someone, people: Someone[]): [number, number] {
    const group = this.teams ? people.filter((q) => q.team === p.team) : people, sorted = [...group].sort((a, b) => Number(a.bot) - Number(b.bot)), i = sorted.findIndex((q) => q.id === p.id), n = sorted.length, tall = innerHeight > innerWidth;
    // From the middle to the sides, so that whoever comes first is in the middle.
    const spread = (k: number, many: number) => (k % 2 ? -1 : 1) * Math.ceil(k / 2) + (many % 2 ? 0 : 0.5);
    // Up to six pairs fit on the floor in two rows. A single line puts the outer pairs on top of each other at the edge.
    if (this.teams > 3 && n <= 3) {
      const row = +(p.team > 3), teams = row ? this.teams - 3 : 3;
      const x = (p.team - 1 - row * 3 - (teams - 1) / 2) * 2.45 + spread(i, n) * 1.05;
      return [x, row ? -1.7 : 1.25];
    }
    if (this.teams) {
      const cols = tall || this.teams > 2 ? 2 : 3, row = Math.floor(i / cols), many = Math.min(cols, n - row * cols), middle = (p.team - 1 - (this.teams - 1) / 2) * (this.teams > 2 ? 2.3 : tall ? 2.5 : 4.2), x = middle + spread(i % cols, many) * (tall ? 1.05 : 1.2), z = [1.3, -0.5, -2.9][Math.min(2, row)] + (row > 2 ? -0.6 : 0);
      const reach = Math.sqrt(EDGE * EDGE - z * z); return [Math.max(-reach, Math.min(reach, x)), z];
    }
    const front = n <= (tall ? 3 : 5) ? n : tall ? 3 : Math.min(5, Math.max(4, n - 7)), gap = tall ? 1.5 : n <= 4 ? 1.8 : 1.65;
    if (i < front) { const k = spread(i, front); return [k * gap, 1.35 - Math.abs(k) * (tall ? 0.1 : 0.22)]; }
    const back = n - front, wide = tall ? 4 : 7, k = i - front;
    if (k < Math.min(wide, back)) { const m = Math.min(wide, back), a = spread(k, m) * (tall ? 0.36 : Math.min(0.46, 2.5 / m)); return [Math.sin(a) * 3.5, -Math.cos(a) * 3.5]; }
    const m = back - wide, q = spread(k - wide, m); return [q * (tall ? 1.35 : 1.5), -1.05];
  }
  /** What somebody else did. */
  heard(id: string, m: Said): void {
    const b = this.all.get(id); if (!b) return;
    if (m.x !== undefined && m.z !== undefined) { const d = Math.hypot(m.x, m.z), k = d > EDGE ? EDGE / d : 1, to = { x: m.x * k, z: m.z * k }; b.told = true; b.a.goal = to; }
    if (m.act === "launch" && b.host) { menuSounds.launch(); this.launch(); return; }
    if ((EMOTES as readonly string[]).includes(m.act ?? "")) this.act(b, m.act as Emote);
  }
  emote(e: Emote): void { const b = this.me; if (!b || this.dressing) return; this.act(b, e); this.say({ act: e }); }
  private act(b: Body, e: Emote): void {
    b.a.do(e); b.mood = 6 + Math.random() * 4; b.loud = performance.now() + 3000; if (e === "jump" || e === "spin") menuSounds.boing(); else menuSounds.hover(EMOTES.indexOf(e));
    const at = b.a.obj.position; if (e === "cheer") this.world.effects.confetti(at.x, 1.8, at.z, 26, { colors: [b.color, "#ffd23f", "#ffffff"], speed: 4, up: 5 });
    if (e !== "dance") return;
    // Whoever dances gets a lamp of their own, and the people next to them join in.
    if (!software && !this.spots.some((s) => s.b === b)) { const beam = this.world.beam("#ffffff", 5.2, 0.95, 0.42); this.world.scene.add(beam); this.spots.push({ beam, b, age: 0 }); if (this.spots.length > 3) this.dim(this.spots.shift()!); }
    for (const o of this.all.values()) if (o !== b && !o.me && !o.a.goal && ["", "groove"].includes(o.a.doing) && Math.hypot(o.a.obj.position.x - at.x, o.a.obj.position.z - at.z) < 2.4) setTimeout(() => { if (["", "groove"].includes(o.a.doing)) { o.a.do("dance"); o.mood = 7 + Math.random() * 5; } }, 500 + Math.random() * 600);
  }
  private dim(s: { beam: THREE.Mesh }): void { s.beam.removeFromParent(); s.beam.geometry.dispose(); (s.beam.material as THREE.Material).dispose(); }
  /** Lamps on dancers, notes over their heads, and the names on the floor. */
  private extras(dt: number, all: Body[], beat: number): void {
    const now = Math.floor(beat), tick = now !== this.count; this.count = now;
    for (const s of [...this.spots]) {
      s.age += dt; const p = s.b.a.obj.position, over = s.b.a.doing !== "dance" || !this.all.has(s.b.id); if (over && s.age > 0.3) { this.spots.splice(this.spots.indexOf(s), 1); this.dim(s); continue; }
      s.beam.visible = !this.dressing; s.beam.position.set(p.x * 0.8, p.y + 5.1, p.z); s.beam.rotation.z = p.x * -0.04; ((s.beam.material as THREE.ShaderMaterial).uniforms.c.value as THREE.Color).set(s.b.color).lerp(WHITE, 0.5);
    }
    for (const b of all) {
      const p = b.a.obj.position; if (tick && b.a.doing === "dance" && !this.dressing) this.notes.rise(p.x + (now % 2 ? 0.35 : -0.35), p.y + b.a.top + 0.1, p.z, now % 2 ? b.color : "#fff3d8");
      b.plate.obj.visible = b.a.obj.visible && !b.a.falling && !this.world.moving && b.a.doing !== "launch" && !this.dressing; b.plate.follow(p.x, p.y, p.z, !!b.a.goal, dt);
    }
    this.notes.update(dt);
  }
  private count = 0;
  /** Whether the name of somebody has to be over the head now, and not only on the floor. */
  loud(id: string): boolean { const b = this.all.get(id); return !!b && (b.loud > performance.now() || (b.me && !!b.a.goal)); }
  private tap(x: number, y: number): void {
    const b = this.me; if (!b) return;
    this.ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.world.camera);
    if (this.dressing) { if (!this.world.moving) this.onTouch(this.room.touch(this.ray.ray)); return; }
    for (const o of this.all.values()) { this.v.copy(o.a.obj.position); this.v.y += 0.8; if (this.ray.ray.distanceToPoint(this.v) < 0.5) { if (o === b) { this.emote("jump"); return; } break; } }
    const r = this.ray.ray, on = (h: number) => { const k = (h - r.origin.y) / r.direction.y; return k > 0 ? { x: r.origin.x + r.direction.x * k, z: r.origin.z + r.direction.z * k } : null; };
    let to = on(FLOOR + RISER.high); if (!to || level(to.x, to.z) === FLOOR) to = on(FLOOR); if (!to) return;
    this.walk(b, to.x, to.z); const g = b.a.goal!; this.world.effects.ring(g.x, g.z, 0.6, b.color, 0.35, level(g.x, g.z) + 0.04);
  }
  private walk(b: Body, x: number, z: number): void {
    const d = Math.hypot(x, z), k = d > EDGE ? EDGE / d : 1; b.a.goal = { x: x * k, z: z * k }; b.told = true; if (b.a.doing) b.a.do("");
    const now = performance.now(); if (now - this.sent > 180) { this.sent = now; this.say(b.a.goal); }
  }
  /** Everybody around this one gets a push. */
  private push(b: Body, power: number): void { for (const o of this.all.values()) if (o !== b) { const dx = o.a.obj.position.x - b.a.obj.position.x, dz = o.a.obj.position.z - b.a.obj.position.z, d = Math.hypot(dx, dz) || 1; if (d < 1.5) o.a.poke(power * 3); } }

  // ---------------------------------------------------------------- the dressing room
  dress(on: boolean): void { if (on === this.dressing) return; this.dressing = on; this.room.spin = 0; this.world.go(on ? "mirror" : "lobby"); this.aim(); menuSounds.roll(); }
  /** Whoever stands in front of the mirror. */
  private mirrored(dt: number, beat: number): void {
    const b = this.me; if (!b || (!this.dressing && this.world.site("lobby").root.visible && !this.world.moving)) return;
    if (!this.room.hero) this.room.enter(b.color, b.skin); const key = b.color + JSON.stringify(b.skin);
    if (key !== this.worn) { this.room.wear(b.color, b.skin, !!this.worn && this.dressing); this.worn = key; }
    this.room.update(dt, beat);
  }
  /** What you are choosing in the dressing room. */
  choose(tab: Tab, coat: Coat): void { this.room.choose(tab, coat); if (this.dressing) this.aim(); }

  // ---------------------------------------------------------------- every frame
  draw(): void {
    const now = performance.now() / 1000, past = this.last ? now - this.last : 0.016, dt = Math.min(0.05, past), w = this.world; this.last = now;
    const beat = tune.beat() ?? w.beat, me = this.me, all = [...this.all.values()];
    if (me && this.keys.size && !me.a.falling) {
      const x = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0), z = (this.keys.has("KeyS") ? 1 : 0) - (this.keys.has("KeyW") ? 1 : 0), d = Math.hypot(x, z); if (d) this.walk(me, me.a.obj.position.x + x / d, me.a.obj.position.z + z / d);
    }
    // One spontaneous gesture at a time. Buttons and gestures from friends always go through.
    let quiet = all.every(({ a }) => !a.doing || a.doing === "groove");
    for (const b of all) {
      b.a.obj.visible = !this.dressing || w.moving; b.bumped = Math.max(0, b.bumped - dt);
      if ((!b.a.doing || b.a.doing === "groove") && !b.a.falling && !b.a.goal) {
        b.mood -= dt;
        if (quiet && b.mood < 0) {
          quiet = false; b.mood = 5 + Math.random() * 11;
          const moves = b.ready ? ["dance", "cheer", "look", "spin"] as const : b.bot ? ["dance", "wave", "look", "scratch"] as const : ["wave", "look", "scratch", "dance"] as const;
          b.a.do(moves[Math.floor(Math.random() * moves.length)]);
        } else if (!b.a.doing) b.a.do("groove");
      }
      // A slow computer shows fewer pictures of a fall, and not a slower fall.
      for (let left = Math.min(0.4, past); left > 1e-4; left -= 0.05) b.a.update(Math.min(0.05, left), beat);
      const p = b.a.obj.position, d = Math.hypot(p.x, p.z); if (d > EDGE + 0.15) { p.x *= (EDGE + 0.15) / d; p.z *= (EDGE + 0.15) / d; }
      // While the planet rolls, the floor takes them along.
      const high = level(p.x, p.z); b.high += (high - b.high) * (1 - Math.exp(-dt * 14)); p.y = b.high; const a = w.turn - PartyPlanet.angle("lobby"); if (Math.abs(a) > 1e-3) { b.a.obj.rotation.z = a; } else b.a.obj.rotation.z = 0;
    }
    this.floorTurn(w.turn - PartyPlanet.angle("lobby"));
    // ---- nobody stands inside somebody else, and whoever runs into you gives you a push
    for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
      const a = all[i], b = all[k], p = a.a.obj.position, q = b.a.obj.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 0.82 || a.a.falling || b.a.falling) continue;
      const nx = d ? dx / d : 1, nz = d ? dz / d : 0, over = (0.82 - d) / 2, go = !!a.a.goal !== !!b.a.goal, hit = a.a.goal ? b : a, sign = hit === b ? 1 : -1; p.x -= nx * over; p.z -= nz * over; q.x += nx * over; q.z += nz * over;
      if (go && !hit.bumped) { hit.bumped = 0.6; hit.a.shove(nx * sign * 4.2, nz * sign * 4.2); menuSounds.bump(); w.effects.star(p.x + dx / 2, 1.0, p.z + dz / 2, 0.42); }
    }
    parts.tiles?.(all.filter((b) => !b.a.falling).map((b) => ({ x: b.a.obj.position.x, z: b.a.obj.position.z, color: b.color, ready: b.ready })), this.allReady); this.extras(dt, all, beat);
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

const WHITE = new THREE.Color("#ffffff");
/** The name of somebody, on a small board that stands at their feet. */
class Plate {
  readonly obj: THREE.Mesh; private canvas = document.createElement("canvas"); private map: THREE.CanvasTexture; private key = ""; private size = 0;
  constructor() {
    this.canvas.width = 512; this.canvas.height = 128; this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    this.obj = new THREE.Mesh(BOARD, new THREE.MeshBasicMaterial({ map: this.map, transparent: true, depthWrite: false })); this.obj.rotation.x = -0.75; this.obj.renderOrder = 2;
  }
  write(name: string, color: string, host: boolean, ready: boolean, me: boolean, bot: boolean): void {
    const key = [name, color, host, ready, me].join(); if (key === this.key) return; this.key = key;
    const c = this.canvas.getContext("2d")!, draw = () => {
      if (this.key !== key) return; c.clearRect(0, 0, 512, 128); c.font = '400 60px "Party", "Arial Black", sans-serif'; const text = me ? "YOU" : name.toUpperCase(), sign = host || ready ? 66 : 0, w = Math.min(500, c.measureText(text).width + 56 + sign), x = 256 - w / 2;
      c.fillStyle = "#1b1240"; c.beginPath(); c.roundRect(x, 14, w, 100, 30); c.fill(); c.fillStyle = me ? "#ffffff" : ready ? "#4fe08a" : color; c.globalAlpha = bot ? 0.75 : 1; c.beginPath(); c.roundRect(x + 8, 22, w - 16, 84, 23); c.fill(); c.globalAlpha = 1;
      c.fillStyle = "#1b1240"; c.textBaseline = "middle"; c.textAlign = "left"; c.fillText(text, x + 28 + sign, 68, w - 56 - sign);
      if (host) { c.beginPath(); c.moveTo(x + 24, 46); c.lineTo(x + 38, 60); c.lineTo(x + 52, 38); c.lineTo(x + 66, 60); c.lineTo(x + 80, 46); c.lineTo(x + 74, 88); c.lineTo(x + 30, 88); c.closePath(); c.fill(); c.fillStyle = "#ffc93d"; c.lineWidth = 5; c.stroke(); c.fill(); }
      else if (ready) { c.lineWidth = 13; c.strokeStyle = "#1b1240"; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.moveTo(x + 30, 66); c.lineTo(x + 45, 82); c.lineTo(x + 74, 46); c.stroke(); }
      this.map.needsUpdate = true;
    };
    draw(); void document.fonts?.load('400 60px "Party"').then(draw, () => {});
  }
  follow(x: number, y: number, z: number, walks: boolean, dt: number): void { this.size += ((walks ? 0 : 1) - this.size) * (1 - Math.exp(-dt * 12)); this.obj.position.set(x, y + 0.17, z + 0.56); this.obj.scale.setScalar(Math.max(0.001, this.size)); }
  dispose(): void { this.obj.removeFromParent(); this.map.dispose(); (this.obj.material as THREE.Material).dispose(); }
}
const BOARD = new THREE.PlaneGeometry(1.5, 0.375);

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
