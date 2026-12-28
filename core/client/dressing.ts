import * as THREE from "three";
import type { SkinDef } from "../shared/common.ts";
import { Actor } from "./actor.ts";
import { COLORS, DYES } from "./character.ts";
import { Clay, ball, lathe } from "./clay.ts";
import { menuSounds } from "./menu-sounds.ts";
import type { PartyPlanet, Shot } from "./party-planet.ts";
import { parts } from "./places.ts";
import { puck } from "./surface.ts";

/** What you are choosing, and what the pots of paint are for. */
export type Tab = "ready" | "hat" | "shape" | "face" | "suit" | "paint";
export type Coat = "body" | "hat";
/** What somebody touched in the room. */
export type Touched = { pot: number } | { coat: Coat } | null;
const SPOT: [number, number, number] = [0, 0.43, 0.35], N = 12, BLOBS = 26, M = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), HIGH = 0.52;
/** Pots of paint in half a circle around you, on two steps. */
const POTS = Array.from({ length: N }, (_, i) => { const side = i < N / 2 ? -1 : 1, k = i < N / 2 ? N / 2 - 1 - i : i - N / 2, a = side * (0.62 + Math.floor(k / 2) * 0.36), r = k % 2 ? 2.15 : 1.62; return { x: Math.sin(a) * r, y: 0.26 + (k % 2 ? 0.34 : 0), z: 0.35 + Math.cos(a) * r * 0.62 - 0.55 }; });

/**
 * The room with the mirror, for the main menu and for the lobby: you on a plate that turns, yourself in the mirror, and the pots of paint.
 * The camera goes to whatever you are choosing, and paint flies out of the pot before it is on you.
 */
export class Dressing {
  spin = 0; hero: Actor | null = null; twin: Actor | null = null;
  private tab: Tab = "ready"; private coat: Coat = "body";
  private paint: THREE.InstancedMesh; private blobs: THREE.InstancedMesh; private fly: { from: THREE.Vector3; to: THREE.Vector3; age: number; late: number; size: number }[] = [];
  private look: { color: string; skin: SkinDef } | null = null; private later = 0; private c = new THREE.Color();

  constructor(private world: PartyPlanet) {
    const root = world.site("mirror").root, c = new Clay();
    for (const p of POTS) {
      if (p.y > 0.4) { c.add(puck(0.36, p.y - 0.24, 0.04), "#b9743a", p.x, 0.24 + (p.y - 0.24) / 2, p.z, { top: "#ffcf8e" }); }
      c.add(lathe([[0.001, 0], [0.24, 0], [0.29, HIGH - 0.08], [0.31, HIGH - 0.05], [0.31, HIGH], [0.27, HIGH], [0.26, HIGH - 0.08]], 26, false), "#c3c9e2", p.x, p.y, p.z, { top: "#ffffff" });
    }
    root.add(c.bake());
    // The paint, with a drip over the edge.
    const drop = new Clay(); drop.add(puck(0.275, 0.05, 0.02), "#ffffff", 0, HIGH - 0.03, 0); drop.add(ball(14), "#ffffff", 0.06, HIGH - 0.1, 0.285, { size: [0.062, 0.15, 0.04] }); drop.add(ball(12), "#ffffff", -0.08, HIGH - 0.05, 0.28, { size: [0.045, 0.085, 0.036] });
    const geo = (drop.bake().children[0] as THREE.Mesh).geometry; geo.deleteAttribute("color"); const wet = new THREE.MeshStandardMaterial({ roughness: 0.18 });
    this.paint = new THREE.InstancedMesh(geo, wet, N); POTS.forEach((p, i) => { this.paint.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)); this.paint.setColorAt(i, this.c.set(COLORS[i])); }); root.add(this.paint);
    this.blobs = new THREE.InstancedMesh(ball(14), wet, BLOBS); this.blobs.frustumCulled = false; this.blobs.visible = false; for (let i = 0; i < BLOBS; i++) { this.blobs.setMatrixAt(i, NONE); this.blobs.setColorAt(i, this.c); } root.add(this.blobs);
  }
  /** You, and you in the mirror. `own` is somebody who is there already. */
  enter(color: string, skin: SkinDef, own?: Actor): void {
    this.look = { color, skin }; this.twin = new Actor(color, skin); this.twin.obj.scale.set(0.8, 0.8, -0.28); this.twin.obj.position.set(0.52, 0.64, -0.6); parts.mirror!.glass.add(this.twin.obj);
    this.hero = own ?? new Actor(color, skin); if (!own) { this.hero.obj.position.set(...SPOT); this.world.site("mirror").root.add(this.hero.obj); }
  }
  /** Another tab: the camera comes to that part of you. */
  choose(tab: Tab, coat: Coat): void {
    if (coat !== this.coat) { this.coat = coat; for (let i = 0; i < N; i++) this.paint.setColorAt(i, this.c.set((coat === "hat" ? DYES : COLORS)[i])); this.paint.instanceColor!.needsUpdate = true; }
    if (tab === this.tab) return; this.tab = tab; this.spin = 0; if (this.world.place === "mirror" && !this.world.moving) this.hero?.poke(3);
  }
  shot(): Shot {
    const head = ["hat", "shape", "face"].includes(this.tab), tall = innerHeight > innerWidth, low = !tall && innerHeight < 520;
    // Whatever you choose from lies at the bottom, so you stand in the part above it.
    if (tall) return head ? { from: [0.6, 2.3, 4.3], to: [0, 1.42, 0], fov: 36 } : { from: [0.9, 1.9, 6.3], to: [0, this.tab === "paint" ? 0.48 : 0.7, 0], fov: 36 };
    if (low) return head ? { from: [1.0, 2.1, 4.0], to: [-0.35, 1.62, 0], fov: 32 } : { from: [0.9, 1.8, 5.7], to: [-0.15, 0.65, 0], fov: 34 };
    return head ? { from: [0.95, 2.15, 3.85], to: [0, 1.56, 0], fov: 32 } : this.tab === "paint" ? { from: [0.9, 2.3, 5.9], to: [0, 0.92, 0], fov: 32 } : { from: [1.3, 1.8, 5.2], to: [0, 0.98, 0], fov: 32 };
  }
  /** Other clothes at once, and other paint when it has flown over to you. */
  wear(color: string, skin: SkinDef, here: boolean): void {
    const old = this.look; this.look = { color, skin }; if (!this.hero || !old) return;
    const body = color !== old.color, hat = !body && skin.accent !== old.skin.accent && ["hat", "suit", "cape", "face", "shape"].every((k) => skin[k as "hat"] === old.skin[k as "hat"]), pot = body ? COLORS.indexOf(color) : DYES.indexOf(skin.accent.toLowerCase());
    clearTimeout(this.later); if (!here || !(body || hat) || pot < 0) { this.put(here); return; }
    const p = POTS[pot], [x, y, z] = SPOT; this.c.set(body ? color : skin.accent);
    this.fly = Array.from({ length: BLOBS }, (_, i) => { const a = i * 2.4, r = 0.1 + (i % 5) * 0.07; this.blobs.setColorAt(i, this.c); return { from: new THREE.Vector3(p.x, p.y + HIGH, p.z), to: new THREE.Vector3(x + Math.cos(a) * r, y + (hat ? 1.75 : 0.95) + Math.sin(a) * r * (hat ? 0.7 : 1.7), z + 0.25), age: -(i % 7) * 0.018, late: 0, size: 0.04 + (i % 4) * 0.024 }; });
    this.blobs.instanceColor!.needsUpdate = true; this.later = window.setTimeout(() => this.put(here), 330);
  }
  private put(here: boolean): void {
    const l = this.look!; if (!this.hero!.wear(l.color, l.skin)) return; this.twin!.wear(l.color, l.skin); if (!here) return;
    this.hero!.poke(5); this.hero!.do((["spin", "cheer", "jump", "wave"] as const)[Math.floor(Math.random() * 4)]); this.spin = 0;
    this.world.effects.ring(0, 0.35, 1.3, l.color, 0.45, 0.5); this.world.effects.confetti(0, 1.2, 0.6, 14, { colors: [l.color, l.skin.accent, "#ffffff"], speed: 3.2, up: 3 });
  }
  /** What is below a finger: a pot, or you, from the neck up or down. */
  touch(ray: THREE.Ray): Touched {
    const p = new THREE.Vector3(), root = this.world.site("mirror").root, far = POTS.map((q) => ray.distanceToPoint(root.localToWorld(p.set(q.x, q.y + 0.3, q.z)))), i = far.indexOf(Math.min(...far));
    const near = (y: number) => ray.distanceToPoint(root.localToWorld(p.set(SPOT[0], y, SPOT[2]))), head = near(1.95), body = near(1.05);
    if (Math.min(head, body) < 0.5) { this.hero?.poke(8); menuSounds.boing(); return { coat: head < body ? "hat" : "body" }; }
    return far[i] < 0.42 ? { pot: i } : null;
  }
  update(dt: number, beat: number, own = true): void {
    const h = this.hero, t = this.twin; if (!h || !t) return;
    h.face = t.face = this.spin; parts.mirror!.plate.rotation.y = this.spin; if (own) h.update(dt, beat); if (t.doing !== h.doing) t.do(h.doing); t.update(dt, beat);
    if (!this.fly.length) return; let any = false;
    this.fly.forEach((b, i) => { b.age += dt; const k = b.age / 0.32; if (k < 0 || k > 1.25) { this.blobs.setMatrixAt(i, NONE); any ||= k < 0; return; } any = true; const q = Math.min(1, k), s = b.size * (k > 1 ? 1 - (k - 1) * 4 : 1); this.blobs.setMatrixAt(i, M.makeScale(s, s, s).setPosition(b.from.x + (b.to.x - b.from.x) * q, b.from.y + (b.to.y - b.from.y) * q + Math.sin(q * Math.PI) * 0.75, b.from.z + (b.to.z - b.from.z) * q)); });
    this.blobs.visible = any; this.blobs.instanceMatrix.needsUpdate = true; if (!any) this.fly = [];
  }
}
