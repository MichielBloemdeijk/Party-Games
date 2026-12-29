import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { sizeOf } from "../../move.ts";
import { FLYING, LIT, TAPED } from "../../rules/rocket.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";
import { Scorch } from "../../../../core/client/marks.ts";
import { decal } from "./bits.ts";
import { Roof, chimney } from "./roof.ts";

const PARTY = ["#ff5a6a", "#ffd23e", "#5fe0ff", "#b98cff", "#7dff9a"];
const DOWN = new THREE.Vector3(0, -1, 0);
const OFF = { x: 0, y: -99, z: 0, color: "#000000", power: 0 };
/** From this many seconds on the fuse, everybody can see that it is almost over. */
const LAST = 3;

/** Rocket Night: the roof of a tower (roof.ts), and people with a lit rocket on their back, or below them. */
export class RocketStage extends Stage {
  override readonly fixed = true; override readonly closes = true;
  // The floor is cool and purple, so the light on the edge of people is warm.
  override readonly mood: [Mood, StudioOptions] = ["night", { look: { key: "#e6dcff", power: 2.7, sky: "#9c98d2", ground: "#8a5450", fill: 1.2, edge: "#ffb27a", edgePower: 1.6, haze: "#5a3f7c", hazeFrom: 22, hazeTo: 95 } }];
  private roof!: Roof;
  // A burning fuse around each carrier. The bright ember runs down to twelve o'clock.
  private fuses = decal(12, `
    float r = length(p), a = atan(p.x, -p.y) / 6.283185 + .5;
    float trail = line(r - .82, .075), rail = line(r - .82, .12);
    float hot = 1. - smoothstep(.025, .16, length(p - k.yz * .82));
    vec3 wick = mix(vec3(1., .08, .015), vec3(1., .56, .055), k.x);
    vec3 lit = mix(vec3(.35,.008,.015), wick * (1.5 + k.w), step(a, k.x));
    o = vec4(mix(vec3(.08,.007,.035), lit, trail) + hot * vec3(4.,3.,1.), max(.95 * rail, hot));`);
  private fuseCount = 0;
  private matrix = new THREE.Matrix4();
  private bulbs = 0;
  private puff = 0;
  private beep = 0; private show = 0; private dodged = -1;

  build(): void {
    this.roof = new Roof(this.root, this.k.state().r, this.k.mobile, this.k.mode().floorColor, this.k.content().rocket.main);
    this.burnt = new Scorch(this.root); this.root.add(this.fuses.mesh);
    this.bulbs = this.roof.lights.add(OFF);
    for (let i = 1; i < 12; i++) this.roof.lights.add(OFF);
  }

  override thing(t: Thing): THREE.Object3D | null { return t.kind === "chimney" ? chimney(t.n, t.y < 0 ? 0.68 : 1) : t.kind === "lamp" ? this.lamp() : null; }
  /** A searchlight: a beam from the dark, and a bright spot that runs after somebody. */
  private lamp(): THREE.Object3D {
    const g = new THREE.Group(), geo = new THREE.CylinderGeometry(0.12, 1, 1, 30, 1, true).translate(0, -0.5, 0), mt = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float h; void main() { gl_FragColor = vec4(vec3(1., .93, .66) * (.05 + .16 * h), 1.); }" }), beam = new THREE.Mesh(geo, mt), spot = new THREE.Mesh(G.spot, paint("#fff2b8", 0.42, true));
    beam.renderOrder = 6; beam.frustumCulled = false; spot.position.y = 0.03; spot.renderOrder = 2; g.add(beam, spot); g.userData = { beam, spot, free: () => { geo.dispose(); mt.dispose(); } }; return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D): void {
    if (t.kind !== "lamp") return;
    const { beam, spot } = o.userData as Record<string, THREE.Mesh>, late = 1 - Math.min(1, t.v / Math.max(0.1, this.k.content().rocket.main.pause)), size = 1.55 - late * 0.45, side = t.x < 0 ? -1 : 1, up = new THREE.Vector3(side * 6 - t.x * 0.4, 9, -7);
    beam.position.copy(up); beam.quaternion.setFromUnitVectors(DOWN, up.clone().negate().normalize()); beam.scale.set(size, up.length(), size); spot.scale.setScalar(size);
    const close = t.target === this.k.me || late > 0.6; this.k.marks.ring(t.x, t.y, size, late > 0.6 && Math.sin(this.time * 34) > 0 ? "#ff5a3a" : "#ffe27a", { width: 0.12, alpha: close ? 1 : 0.7, urgent: late });
  }

  /** The rocket, with its fuse on the outside, that gets shorter. Its nose points up. */
  private rocket(): THREE.Group {
    const g = new THREE.Group(), r = new THREE.Group(), string = put(r, G.tube, mat("#fff0cf"), -0.27, 0.42, 0, [0.04, 1, 0.04]), end = put(r, G.ball, mat("#ffd070", { glow: 4 }), -0.27, 0, 0, 0.085, false);
    g.add(r);
    if (model(r, "taped", [], 0, 0, 0, 1.08)) model(g, "tape", [], 0, 0.88, 0);
    else { put(r, G.tube, mat("#e8413c"), 0, 0, 0, [0.2, 0.95, 0.2]); for (const y of [0.12, -0.2]) put(r, G.tube, mat("#fff3dc"), 0, y, 0, [0.208, 0.16, 0.208]); put(r, G.cone, mat("#ffd23e"), 0, 0.68, 0, [0.29, 0.42, 0.29]); put(r, G.tube, mat("#c99b62"), 0.05, -0.5, 0.16, [0.035, 1.5, 0.035]); put(g, G.ring, mat("#d8dde6"), 0, 0.92, 0, [0.4, 0.5, 0.36]); }
    g.userData = { r, string, end, tape: g.children[1], ride: 0 };
    return g;
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    // Heads don't go into a chimney: whoever is close to one stands up straight.
    for (const t of this.k.state().things.values()) if (t.kind === "chimney") { const d = Math.hypot(t.x - a.x, t.y - a.y), to = Math.cos(a.aim) * (t.x - a.x) + Math.sin(a.aim) * (t.y - a.y); if (d < 1.7 && to > 0) pose.lean = Math.min(0.02, -0.12 + (d - 1.2) * 0.3); }
    if (p.tag && !own.rocket) { own.rocket = this.rocket(); a.hero.gear.add(own.rocket); }
    if (!own.rocket) return;
    own.rocket.visible = p.tag > 0; own.smoky = p.tag >= LIT;
    if (!p.tag) { own.rocket.userData.ride = 0; return; }
    const t = [...this.k.state().things.values()].find((o) => o.kind === "rocket" && o.owner === a.id), left = t ? t.v / Math.max(0.1, t.a) : 0, sec = t?.v ?? 0, F = this.k.fx, u = own.rocket.userData, r = u.r as THREE.Group;
    const hurry = p.tag === TAPED ? Math.max(0, 1 - sec / LAST) : 1, beat = 0.5 + 0.5 * Math.sin((u.beat = (u.beat ?? 0) + dt * 6.283 * Math.min(3, 1.2 + (1 - left) * 0.8 + hurry)));
    if (p.tag === TAPED && this.fuseCount < 12) {
      const i = this.fuseCount++, angle = (left - 0.5) * Math.PI * 2, size = pose.size * (1.28 + beat * hurry * 0.13);
      this.fuses.mesh.setMatrixAt(i, this.matrix.makeScale(size, 1, size).setPosition(a.x, a.z + 0.04, a.y));
      this.fuses.look.setXYZW(i, left, Math.sin(angle), -Math.cos(angle), beat * hurry);
    } else {
      this.k.marks.ring(a.x, a.y, pose.size * 1.05, "#ff3b30", { width: 0.17, urgent: 0.7 });
      this.direction(a, p);
    }
    // From the back to between the legs, like a broom.
    u.ride += ((p.tag === TAPED ? 0 : 1) - u.ride) * Math.min(1, dt * 13); const k = u.ride, m = (x: number, y: number) => x + (y - x) * k;
    r.position.set(m(-0.7, 0.16), m(0.94, 0.52), 0); r.rotation.z = m(0.3, -1.45); r.scale.setScalar(m(1, 1.22) * (1 + hurry * beat * 0.07)); u.tape.visible = k < 0.5;
    const long = p.tag === TAPED ? 0.08 + left * 0.92 : 0; u.string.visible = u.end.visible = long > 0; u.string.scale.y = long; u.string.position.y = 0.5 - long / 2; u.end.position.y = 0.5 - long; u.end.scale.setScalar(0.07 + beat * 0.05);
    const c = Math.cos(a.aim), s = Math.sin(a.aim), y = a.hero.obj.position.y;
    if (p.tag === FLYING) {
      pose.body = "sit"; pose.arms = "hold"; pose.lean = 0.3 + Math.sin(this.time * 30) * 0.03;
      a.hero.obj.position.y = 0.42 + Math.sin(this.time * 17) * 0.05; a.hero.lift(0.2);
      const bx = a.x - c * 0.75, by = a.y - s * 0.75;
      F.sparks(bx, 0.9, by, 2, "#ffc04a", { a: a.aim + Math.PI, cone: 0.7, speed: 10, up: 1.5, life: 0.35 });
      F.glow(bx - c * 0.2, 0.92, by - s * 0.2, 0.8, "#ff9a3b", 0.07, 1.6); F.smoke(bx, 0.9, by, 1, "#ffab4a", { a: a.aim + Math.PI, cone: 0.4, speed: 5, up: 0.3, size: 0.42, life: 0.2, glow: 1.9 });
      F.smoke(bx - c * 0.5, 0.85, by - s * 0.5, 1, "#d6cde2", { a: a.aim + Math.PI, cone: 0.7, speed: 2.4, up: 0.7, size: 0.62, life: 0.9, alpha: 0.75 });
    } else if (p.tag === LIT) {
      pose.body = "sit"; pose.arms = "hold"; pose.lean = -0.12; pose.spin = Math.sin(this.time * 60) * 0.07; a.hero.obj.position.y = 0.12 + Math.abs(Math.sin(this.time * 47)) * 0.07; a.hero.lift(0.2 * k);
      const bx = a.x - c * 0.7, by = a.y - s * 0.7;
      F.sparks(bx, 0.6, by, 2, "#ffd23e", { a: a.aim + Math.PI, cone: 1.2, speed: 6, up: 3, life: 0.35 });
      if (Math.random() < dt * 40) F.smoke(bx, 0.4, by, 1, "#d8d0e4", { a: a.aim + Math.PI, cone: 1.6, speed: 2.5, up: 0.4, size: 0.5, life: 0.6, alpha: 0.8 });
    } else {
      a.hero.lift(0); pose.arms = "up"; pose.tint = "#ff2a10"; if (hurry) pose.flash = Math.max(pose.flash, beat * 0.32 * hurry);
      const fx = a.x - c * (0.98 - long * 0.12), fz = a.y - s * (0.98 - long * 0.12), fy = y + 1.4 - long * 0.95; if (Math.random() < dt * (14 + hurry * 40)) F.sparks(fx, fy, fz, 1, beat > 0.5 ? "#fff2b0" : "#ffb03b", { speed: 3, up: 3, life: 0.35 });
    }
    // What burns gives light.
    const n = this.shown++; if (n < 12) this.roof.lights.set(this.bulbs + n, { x: a.x - c * 0.7, y: y + (p.tag === FLYING ? 0.6 : 0.5), z: a.y - s * 0.7, color: hurry > 0.3 ? "#ff7a3a" : "#ffa040", size: 0.75 + hurry * 0.4, pool: 2 + hurry * 1.2, power: 0.35 + hurry * 0.3, flicker: 0.4 });
    if (a.id === this.k.me && p.tag === TAPED && this.k.state().phase === "playing" && (this.beep -= dt) < 0) { this.beep = sec < LAST ? 0.09 + (sec / LAST) * 0.2 : 0.3 + left * 0.6; play("chip", 0.5 + hurry * 0.45); }
  }
  /** Straight ahead if nobody steers. Stop the arrow at the first chimney or the roof edge. */
  private direction(a: Actor, p: Player): void {
    const s = this.k.state(), { rocket, world } = this.k.content(), R = rocket.main, radius = sizeOf(world.main);
    const c = Math.cos(a.aim), z = Math.sin(a.aim), along = a.x * c + a.y * z, side = a.x * z - a.y * c;
    let far = Math.min(6, R.flySpeed * (p.tag === LIT ? R.flyTime : p.meter), Math.sqrt(Math.max(0, (s.r - radius) ** 2 - side ** 2)) - along);
    for (const t of s.things.values()) if (t.kind === "chimney") {
      const dx = t.x - a.x, dy = t.y - a.y, d = dx * c + dy * z, gap = (t.r + radius) ** 2 - (dx * z - dy * c) ** 2;
      if (d > 0 && gap > 0) far = Math.min(far, d - Math.sqrt(gap));
    }
    if (far > 1) this.k.marks.line(a.x + c * 0.6, a.y + z * 0.6, a.x + c * far, a.y + z * far, a.id === this.k.me ? "#ffed74" : "#ff4036", { width: 0.28, urgent: p.tag === LIT ? 1 - p.meter / Math.max(0.01, R.windup) : 0.25 });
  }
  override threats(): { x: number; y: number; color: string }[] { return [...this.k.state().players].flatMap(([id, p]) => { const a = p.alive && p.tag && id !== this.k.me ? this.k.actor(id) : null; return a ? [{ x: a.x, y: a.y, color: "#ff3b30" }] : []; }); }
  override away(a: Actor): void { if (a.own.rocket) a.own.rocket.visible = false; a.hero.lift(0); }

  private shown = 0;
  override update(dt: number): void {
    super.update(dt);
    this.fuses.mesh.count = this.fuseCount; this.fuseCount = 0;
    this.fuses.mesh.instanceMatrix.needsUpdate = this.fuses.look.needsUpdate = true;
    for (let i = this.shown; i < 12; i++) this.roof.lights.set(this.bulbs + i, OFF);
    this.shown = 0;
    this.roof.onBreak ??= (r) => this.burnt.within(r + 0.2);
    this.roof.update(dt);
    // Afterwards all rockets that are left go up behind the winner.
    if (this.k.state().phase === "results" && (this.show -= dt) < 0) {
      this.show = this.k.mobile ? 0.4 : 0.22; const side = Math.random() < 0.5 ? -1 : 1, x = side * (2.5 + Math.random() * 6), z = -3 - Math.random() * 5, y = 2 + Math.random() * 1.7, c = PARTY[Math.floor(Math.random() * PARTY.length)], F = this.k.fx;
      // Big pieces: behind the winner the picture is blurred.
      for (let i = 1; i < 7; i++) F.smoke(x, y * (i / 7), z, 1, "#d6cde2", { speed: 0.3, up: 1, size: 0.4, life: 0.6, alpha: 0.5 });
      F.burst(x, y, z, 30, c, { speed: 6, up: 2, size: 0.5, life: 1, gravity: 4, glow: 1.6 }); F.glow(x, y, z, 2.6, c, 0.28); F.star(x, y, z, 1.6, c, 0.16); play("boom", 0.16, 1.7);
    }
    const s = this.k.state(), F = this.k.fx, on = s.phase === "playing" || s.phase === "results"; this.roof.crack(on ? s.r : this.madeFor, dt, F);
    if (this.roof.next && s.phase === "playing") this.k.marks.ring(0, 0, this.roof.next + 0.2, "#ff5a2a", { width: 0.12, urgent: 1 });
    // Somebody is cooking, everywhere.
    if ((this.puff -= dt) < 0 && this.roof.smoke.length) {
      this.puff = this.k.mobile ? 0.3 : 0.12; const [x, y, z] = this.roof.smoke[Math.floor(Math.random() * this.roof.smoke.length)]; this.k.fx.smoke(x, y, z, 1, "#a89cc0", { speed: 0.3, up: 1.1, size: 1.1, life: 3, alpha: 0.4 });
      const near = [...this.k.state().things.values()].filter((t) => t.kind === "chimney" && t.n % 2 === 0), t = near[Math.floor(Math.random() * near.length)]; if (t) this.k.fx.smoke(t.x, t.y < 0 ? 1.5 : 1.95, t.y, 1, "#cfc4d8", { speed: 0.2, up: 0.9, size: 0.34, life: 1.6, alpha: 0.35 });
    }
  }
  private burnt!: Scorch;
  override event(f: Fx): boolean {
    if (f.k === "boom") this.burnt.add(f.x, f.y, 1.7);
    if (f.k !== "do") return false;
    const near = f.id === this.k.me ? 1 : this.k.near(f.x, f.y) * 0.6;
    if (f.what === "tape") { play("throw", near); this.k.fx.burst(f.x, 1, f.y, 10, "#e6dfd2", { speed: 4, size: 0.18 }); this.k.fx.star(f.x, 1.2, f.y, 0.8, "#ffe27a", 0.15); if (f.id === this.k.me) { this.k.fx.shake(0.2); buzz(60); } }
    if (f.what === "slam") { sound("whoom", near, 1.5); play("smash", near * 0.5, 1.6); this.k.fx.star(f.x, 1.1, f.y, 1.2, "#ff8a4a", 0.15); this.k.fx.ring(f.x, f.y, 1.9, "#ffb04a", 0.35); this.k.fx.dust(f.x, f.y, 8, { color: "#b9a8c4", a: f.a, cone: 1, speed: 8, size: 0.6, life: 0.5 }); this.k.fx.sparks(f.x, 1.1, f.y, 14, "#ffd08a", { a: f.a, cone: 1.2, speed: 10, up: 4, life: 0.35 }); if (near > 0.5) this.k.fx.shake(0.3); }
    if (f.what === "slip") { if (f.id === this.k.me) this.dodged = this.time; sound("whistle", near * 0.7, 1.9); this.k.fx.ring(f.x, f.y, 1.7, "#7fe0ff", 0.35); this.k.fx.star(f.x, 1.1, f.y, 0.9, "#c8f4ff", 0.14); }
    if (f.what === "crack") { sound("whoom", 0.7, 0.6); this.k.fx.shake(0.25); }
    if (f.what === "fall") { play("smash", 0.8); this.k.fx.shake(0.55); buzz(60); }
    if (f.what === "light") play("wall", near);
    if (f.what === "joust") { sound("ding", 1, 0.75); sound("whoom", 0.9, 1.2); this.k.fx.shake(0.25); }
    if (f.what === "search") { sound("whistle", 0.3, 1.4); sound("tick", 0.7, 0.7); }
    if (f.what === "everybody") { sound("ding", 1, 0.6); sound("whoom", 1, 0.8); this.k.fx.shake(0.35); }
    if (f.what === "revenge") { sound("ding", f.id === this.k.me ? 1 : 0.6, 1.4); this.k.fx.ring(f.x, f.y, 2.2, "#fff1a8", 0.6); this.k.fx.burst(f.x, 1, f.y, 14, "#ffe37a", { speed: 4, up: 6, size: 0.22, life: 0.7, glow: 1.5 }); }
    if (f.what === "fly") { play("dash", 1, 2); play("shot", near * 0.5); this.k.fx.dust(f.x, f.y, 6, { color: "#b9a8c4", a: f.a + Math.PI, cone: 1.4, speed: 6, size: 0.6, life: 0.5 }); }
    return true;
  }
  override haunt(): [string, string, number?] { return ["Boo!", "Push somebody just before the bang, and you are back", this.k.content().world.main.ghostRange]; }
  override buttons(p: Player): [string, string] { return !p.alive || p.tag >= LIT ? ["", ""] : ["Dash", p.tag === TAPED ? "Launch" : ""]; }
  override how(): [string, string] { return ["Dash away, or into somebody", "Launch your rocket"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 : super.ready(p, b); }
  override status(p?: Player): string {
    if (!p?.alive) return "";
    // Two left, and both have one.
    const up = [...this.k.state().players.values()].filter((q) => q.inGame && q.alive);
    if (up.length === 2 && up.every((q) => q.tag)) return p.tag === TAPED ? "Duel! Launch and hit first!" : "Steer into them!";
    const s = this.k.state(), c = this.k.content().rocket.main;
    if (p.tag === TAPED && c.time - s.timer < c.finale) return "Everybody has one! Launch and hit!";
    if (!p.tag) {
      let searching = false;
      for (const t of s.things.values()) if (t.kind === "lamp") {
        if (t.target === this.k.me) return "The light wants you! Run!";
        searching = true;
      }
      if (searching) return "Stay out of the light";
    }
    if (p.tag === TAPED) for (const t of s.things.values()) if (t.kind === "rocket" && t.owner === this.k.me) return `${Math.ceil(t.v)}s • Pass or launch!`;
    if (p.tag >= LIT) return "Steer into somebody!";
    if (this.time - this.dodged < 0.75) return "Dodged!";
    for (const q of up) if (q.tag === LIT) return "Dash past the rocket!";
    return "";
  }
}
