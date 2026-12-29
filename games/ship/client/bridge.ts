import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { dressUp, type WornLook } from "./worn.ts";
import type { SkinDef } from "../../../core/shared/common.ts";
import { ball, box, cone, cyl, free as release, fuse, glow, group, halos, melt, mesh, random, ring, sign } from "./kit.ts";
import { board, of, pad, screw, stitches } from "./hull.ts";
import type { Around, Build, Live } from "./pieces.ts";
import { Display } from "./showpiece.ts";
import { Orrery } from "./orrery.ts";
import { eve, stars, wish } from "./evening.ts";
import { calls, spots, war, type Spot } from "./war.ts";

// What stands on the bridge: the round table with the map of the war above it, the big screen, the chair, the mirror and the trophies.

const BRASS = "#d9a441", STEEL = "#cfd5de", NAVY = "#2c3a5e", OAK = "#8a5a33", FONT = `"Bahnschrift SemiCondensed", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif`;
const NOBODY = "#9fb4d8";
type V3 = [number, number, number];
const colorOf = (side: number): string => war.map?.sides[side]?.color ?? NOBODY;

// ---------------------------------------------------------------- the round table

const time = { value: 0 }, alarm = { value: 0 };
const light = (o: { color?: string; vertex: string; fragment: string; add?: boolean; side?: THREE.Side; uniforms?: Record<string, THREE.IUniform> }) => new THREE.ShaderMaterial({ transparent: true, depthWrite: !o.add, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, side: o.side ?? THREE.FrontSide, uniforms: { t: time, alarm, tint: { value: new THREE.Color(o.color ?? "#ffffff") }, ...o.uniforms }, vertexShader: o.vertex, fragmentShader: o.fragment });
/** Balls of light with a bright edge, in the colour of whoever has them. */
const planetInk = () => light({
  vertex: "attribute vec3 tone; attribute float seed; varying vec3 n, e, w, c; varying float s; void main() { w = normalize(position); vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); e = normalize(-m.xyz); c = tone; s = seed; gl_Position = projectionMatrix * m; }",
  fragment: `uniform float t; varying vec3 n, e, w, c; varying float s;
float lump(vec3 p) { return sin(p.x * 3.1 + s * 9. + 1.6 * sin(p.y * 2.7 + s) + .5 * sin(p.z * 9.)) + .7 * sin(p.y * 3.7 - s * 4. + 1.4 * sin(p.z * 3.3 + p.x * 2.)) + .35 * sin(p.x * 11. + p.y * 9.); }
void main() { float a = t * .35 + s; vec3 q = vec3(w.x * cos(a) - w.z * sin(a), w.y, w.x * sin(a) + w.z * cos(a)); float land = smoothstep(-.05, .12, lump(q)), f = 1. - max(0., dot(normalize(n), normalize(e))), l = .55 + .45 * dot(normalize(n), normalize(vec3(.4, .8, .5)));
vec3 k = mix(c * .38, c * 1.05 + .08, land) * l; k += c * smoothstep(.45, 1., f) * 1.6 + vec3(.5, .8, 1.) * pow(f, 4.) * .7; k *= .93 + .07 * sin(gl_FragCoord.y * 1.6); gl_FragColor = vec4(k, .97); #include <colorspace_fragment>
}`.replace("; #include <colorspace_fragment>", ";\n#include <colorspace_fragment>"),
});
const flat = (add: string) => light({ add: true, side: THREE.DoubleSide,
  vertex: "attribute vec3 tone; attribute float seed; varying vec3 c; varying vec2 u; varying float s; void main() { u = uv; c = tone; s = seed; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
  fragment: `uniform float t, alarm; varying vec3 c; varying vec2 u; varying float s; void main() { float a = 1.; vec3 k = c; ${add} gl_FragColor = vec4(k * a, 1.);\n#include <colorspace_fragment>\n}` });
interface Set { m: THREE.InstancedMesh; tone: THREE.InstancedBufferAttribute; seed: THREE.InstancedBufferAttribute }
const many = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number): Set => {
  const tone = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), seed = new THREE.InstancedBufferAttribute(new Float32Array(n), 1), m = new THREE.InstancedMesh(geo, mat, n);
  geo.setAttribute("tone", tone); geo.setAttribute("seed", seed); m.count = 0; m.frustumCulled = false;
  return { m, tone, seed };
};
const o3 = new THREE.Object3D(), col = new THREE.Color();
const place = (s: Set, i: number, p: V3, k: number | V3, color: string, seed = 0, turn?: V3): void => {
  o3.position.set(...p); if (typeof k === "number") o3.scale.setScalar(k); else o3.scale.set(...k); o3.rotation.set(...(turn ?? [0, 0, 0])); o3.updateMatrix();
  s.m.setMatrixAt(i, o3.matrix); col.set(color).toArray(s.tone.array, i * 3); s.seed.array[i] = seed;
};
const done = (s: Set, n: number): void => { s.m.count = n; s.m.instanceMatrix.needsUpdate = s.tone.needsUpdate = s.seed.needsUpdate = true; };
const MOST = 40, REACH = 0.62;
/** How high a planet floats, so that the map is not flat. */
const lift = (i: number): number => Math.sin(i * 2.7 + 1) * 0.07;

/** The map, made of light. */
class Hologram {
  readonly obj = new THREE.Group();
  private lean = new THREE.Group();
  private balls = many(new THREE.SphereGeometry(1, software ? 10 : 20, software ? 7 : 14), planetInk(), MOST);
  private feet = many(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), flat("float d = length(u - .5) * 2.; a = smoothstep(.09, .0, abs(d - .82)) * .55 + smoothstep(1., .0, d) * .1 + (s > .5 ? smoothstep(.05, .0, abs(d - fract(t * .7))) * (1. - fract(t * .7)) * .9 : 0.);"), MOST);
  private lanes = many(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), flat("float hot = step(s, 0.), side = abs(u.y - .5) * 2., q = fract(u.x * abs(s) * .5 - t * .9 + side * .32); a = mix(smoothstep(1., .2, side) * .11, smoothstep(1., .75, side) * (.1 + smoothstep(.3, .36, q) * smoothstep(.72, .6, q) * .95) * smoothstep(0., .16, u.x) * smoothstep(1., .84, u.x), hot);"), 80);
  private ships = many(craft(), planetInk(), 40);
  private galaxy: THREE.Points;
  private model?: Orrery;
  private labels: THREE.InstancedMesh;
  private words: THREE.CanvasTexture;
  private sheet: HTMLCanvasElement;
  private fleets: { at: Spot; i: number; of: number; mine: boolean }[] = [];
  private list: Spot[] = [];
  private stamp = -1;
  private turn = 0;
  private show = 0;
  /** How far the light sank into the table, because you look at the mirror behind it. */
  private fold = 0; private folds = false; private stares = 0; private air: THREE.Mesh;
  /** The planet that you look at or tapped, how big it is now, and until when a tap counts. */
  private pick = -1; private grown = 0; private kept = 0; private was = -1;
  private card = new Card();
  private from = new THREE.Vector3(); private ray = new THREE.Vector3(); private spot = new THREE.Vector3();
  constructor() {
    // A spiral of stars for when nothing is going on, and dust between the planets.
    const n = software ? 500 : 2600, r = random(5), pos = new Float32Array(n * 3), c = new Float32Array(n * 3), cols = ["#ffd9a0", "#8fd0ff", "#c9a0ff", "#ffffff", "#ff9ad0"].map((q) => new THREE.Color(q));
    for (let i = 0; i < n; i++) {
      const d = Math.pow(r(), 0.7), arm = Math.floor(r() * 3) * 2.094, a = arm + d * 4.6 + (r() - 0.5) * (0.9 - d * 0.35), z = (r() + r() - 1) * 0.09 * (1.25 - d), core = i % 5 === 0, q = core ? d * 0.24 : d;
      pos.set([Math.cos(a) * q * 0.64, core ? z * 0.9 : z, Math.sin(a) * q * 0.64], i * 3);
      cols[core ? 0 : Math.floor(r() * 5)].toArray(c, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    this.galaxy = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: time, k: { value: 0.22 } },
      vertexShader: "attribute vec3 color; uniform float t; varying vec3 c; varying float w; void main() { w = smoothstep(-.04, .3, length(position.xz)) * .85 + .15; float h = fract(sin(dot(position.xz, vec2(91.7, 37.1))) * 4375.5); c = color * (.55 + .6 * pow(.5 + .5 * sin(t * (1. + h * 3.) + h * 40.), 3.)); vec4 m = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp((h > .93 ? 26. : 11.) / -m.z, 1.5, 34.); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform float k; varying vec3 c; varying float w; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * pow(max(0., 1. - d), 1.8) * 1.25 * w * k, 1.); }" }));
    this.galaxy.frustumCulled = false;
    this.sheet = document.createElement("canvas"); this.sheet.width = 512; this.sheet.height = 1024;
    this.words = new THREE.CanvasTexture(this.sheet); this.words.colorSpace = THREE.SRGBColorSpace; this.words.anisotropy = 4;
    const lg = new THREE.PlaneGeometry(0.3, 0.0375); lg.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(24), 1));
    this.labels = new THREE.InstancedMesh(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: this.words } },
      vertexShader: "attribute float cell; varying vec2 u; void main() { u = vec2(uv.x, 1. - (cell + 1. - uv.y) / 24.); vec4 m = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * (.55 + .45 * -m.z); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec2 u; void main() { gl_FragColor = texture2D(map, u);\n#include <colorspace_fragment>\n}" }), 24);
    this.labels.count = 0; this.labels.frustumCulled = false; this.labels.renderOrder = 6;
    const sweep = new THREE.Mesh(new THREE.CircleGeometry(REACH * 1.08, 48).rotateX(-Math.PI / 2), light({ add: true, side: THREE.DoubleSide, color: "#4cc9f0",
      vertex: "varying vec2 p; void main() { p = position.xz / .67; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragment: "uniform float t, alarm; uniform vec3 tint; varying vec2 p; void main() { float d = length(p), a = atan(p.y, p.x), rings = smoothstep(.012, .0, abs(fract(d * 4.) - .5) * .25), rays = smoothstep(.02, .0, abs(fract(a / .5236) - .5)) * step(.12, d), w = pow(fract(a / 6.2832 + t * .08), 6.); vec3 c = mix(tint, vec3(1., .72, .25), alarm); gl_FragColor = vec4(c * ((rings * .12 + rays * .05) + w * .1 + smoothstep(.02, .0, abs(d - .98)) * .5 + .015) * smoothstep(1.02, .96, d), 1.);\n#include <colorspace_fragment>\n}" }));
    sweep.position.y = -0.1;
    this.balls.m.renderOrder = 4; this.ships.m.renderOrder = 4; for (const s of [sweep, this.lanes.m, this.feet.m, this.galaxy]) s.renderOrder = 3;
    this.lean.add(sweep, this.galaxy, this.lanes.m, this.feet.m, this.balls.m, this.ships.m, this.labels, this.card.obj);
    this.lean.rotation.order = "YXZ"; this.lean.position.y = 1.2;
    // The light that carries it.
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.24, 0.42, 40, 1, true), light({ add: true, side: THREE.DoubleSide, color: "#4cc9f0", vertex: "varying vec2 u; varying vec3 n, e; void main() { u = uv; vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }",
      fragment: "uniform float t, alarm; uniform vec3 tint; varying vec2 u; varying vec3 n, e; void main() { float f = abs(dot(normalize(n), normalize(e))); vec3 c = mix(tint, vec3(1., .72, .25), alarm); gl_FragColor = vec4(c * pow(1. - u.y, 1.6) * f * (.07 + .015 * sin(u.y * 60. - t * 5.) + .07 * alarm), 1.);\n#include <colorspace_fragment>\n}" }));
    beam.position.y = 1.02; beam.renderOrder = 3;
    // Dark air behind it, so that thin lines stay clear in front of a bright window.
    const air = new THREE.Mesh(new THREE.SphereGeometry(0.84, 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide,
      vertexShader: "varying vec3 n, e; varying float k; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -m.xyz; k = smoothstep(.85, 1.25, length(modelViewMatrix[3].xyz)); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, e; varying float k; void main() { float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(.008, .016, .05, smoothstep(.0, .85, f) * .68 * k); }" }));
    air.position.y = 1.24; air.scale.y = 0.66; air.renderOrder = 2; this.air = air;
    this.obj.add(air, this.lean, beam);
  }
  private lay(): void {
    const m = war.map;
    this.stamp = war.stamp;
    if (!m) { for (const s of [this.balls, this.feet, this.lanes, this.ships]) done(s, 0); this.labels.count = 0; this.fleets = []; this.list = []; return; }
    const { list, at } = spots(m), y = (i: number) => (list[i]?.home ? 0.03 : lift(i));
    this.list = list.slice(0, MOST);
    this.list.forEach((p, i) => {
      place(this.balls, i, [p.x * REACH, y(i), p.y * REACH], p.home ? 0.066 : 0.046, p.dark ? "#5a6078" : colorOf(p.side), i * 1.7 + 0.3);
      place(this.feet, i, [p.x * REACH, -0.09, p.y * REACH], p.home ? 0.12 : 0.08, p.dark ? "#444a60" : colorOf(p.side), p.side === m.you && m.busy ? 1 : 0);
    });
    done(this.balls, this.list.length); done(this.feet, this.list.length);
    let n = 0;
    // Only the ways that your own waiting fleets can go light up, as arrows. All others stay a thin thread.
    const waits = new Set(m.busy ? m.sides[m.you]?.fleets ?? [] : []);
    for (let [a, b] of m.lanes.slice(0, 80)) {
      const hot = waits.has(a) !== waits.has(b); if (hot && waits.has(b)) [a, b] = [b, a];
      const p = at(a), q = at(b); if (!p || !q) continue;
      const i = list.indexOf(p), j = list.indexOf(q), dx = (q.x - p.x) * REACH, dz = (q.y - p.y) * REACH, dy = y(j) - y(i), l = Math.hypot(dx, dz), same = p.side === q.side && p.side >= 0;
      place(this.lanes, n++, [(p.x + q.x) / 2 * REACH, (y(i) + y(j)) / 2, (p.y + q.y) / 2 * REACH], [Math.hypot(l, dy), 1, hot ? 0.05 : 0.008], hot ? "#ffd98a" : same ? colorOf(p.side) : "#7f9ad0", (hot ? -1 : 1) * Math.max(2, Math.round(l * 12)), [0, -Math.atan2(dz, dx), Math.atan2(dy, l)]);
    }
    done(this.lanes, n);
    this.fleets = m.sides.flatMap((s, side) => s.fleets.map((f) => ({ f, side }))).slice(0, 40).flatMap(({ f, side }, i, all) => { const p = at(f); return p ? [{ at: p, i: all.slice(0, i).filter((q) => q.f === f).length, of: all.filter((q) => q.f === f).length, mine: side === m.you, side }] : []; });
    this.fleets.forEach((f, i) => { col.set(colorOf((f as unknown as { side: number }).side)).lerp(new THREE.Color("#ffffff"), 0.25).toArray(this.ships.tone.array, i * 3); this.ships.seed.array[i] = i; });
    done(this.ships, this.fleets.length);
    // The names, all on one sheet.
    const c = this.sheet.getContext("2d")!, cell = this.labels.geometry.attributes.cell as THREE.InstancedBufferAttribute, h = 1024 / 24;
    c.clearRect(0, 0, 512, 1024); Object.assign(c, { textAlign: "center", textBaseline: "middle", lineJoin: "round", lineWidth: 7, strokeStyle: "#071022" });
    this.list.slice(0, 24).forEach((p, i) => {
      c.font = `${p.home ? 800 : 700} ${p.home ? 36 : 31}px ${FONT}`; c.fillStyle = p.side >= 0 ? `#${col.set(colorOf(p.side)).lerp(new THREE.Color("#fff"), 0.45).getHexString()}` : "#dfe8ff";
      c.strokeText(p.name, 256, (i + 0.5) * h, 480); c.fillText(p.name, 256, (i + 0.5) * h, 480);
      o3.position.set(p.x * REACH, y(i) + (p.home ? 0.1 : 0.072), p.y * REACH); o3.rotation.set(0, 0, 0); o3.scale.setScalar(1); o3.updateMatrix(); this.labels.setMatrixAt(i, o3.matrix); cell.array[i] = i;
    });
    this.labels.count = Math.min(24, this.list.length); this.labels.instanceMatrix.needsUpdate = cell.needsUpdate = this.words.needsUpdate = true;
  }
  update(dt: number, a: Around): void {
    if (this.stamp !== war.stamp) this.lay();
    time.value = a.t; alarm.value += ((calls() ? 0.55 + 0.45 * Math.sin(a.t * 3.4) : 0) - alarm.value) * Math.min(1, dt * 6);
    // Nobody can look in the mirror through a map of light, so it makes room.
    const seen = this.ray.copy(GLASS).sub(GAZE.from), off = seen.angleTo(this.from.copy(GAZE.to).sub(GAZE.from)); this.stares = seen.length() < 3 && off < (this.folds ? 0.36 : 0.2) ? this.stares + dt : 0; this.folds = this.stares > 0.35;
    this.fold += ((this.folds || HELM.review > 0 ? 1 : 0) - this.fold) * Math.min(1, dt * 7); const open = 1 - this.fold; this.lean.visible = this.air.visible = open > 0.03; this.air.scale.set(open, 0.66 * open, open); this.air.position.y = 0.95 + 0.29 * open;
    // The map leans towards whoever looks at it, with its top away from them.
    const me = a.me(), far = me ? Math.hypot(me.x, me.z) : 9, near = me && far < 6 && me.y < 3, y = near ? Math.atan2(me.x, me.z) : Math.sin(a.t * 0.2) * 0.4;
    this.turn += Math.atan2(Math.sin(y - this.turn), Math.cos(y - this.turn)) * Math.min(1, dt * 3);
    this.show += ((near ? 1 : 0) - this.show) * Math.min(1, dt * 3);
    this.lean.rotation.set(0.28 + this.show * 0.24, this.turn, 0);
    this.lean.position.y = 0.92 + ((war.map ? 1.16 : 1.1) - 0.92) * open + Math.sin(a.t * 0.8) * 0.012;
    // Keep the edge planets inside the window of an upright phone.
    this.lean.scale.setScalar(war.map ? Math.max(0.68, Math.min(0.84, innerWidth / innerHeight * 1.4)) * open : open);
    if (!war.map && war.home) {
      if (!this.model) { this.model = new Orrery(); this.obj.add(this.model.obj); }
      this.model.obj.visible = open > 0.03; this.model.obj.scale.setScalar(open); this.model.obj.position.y = 0.92 * this.fold;
      this.model.update(war.home, war.color, a.t);
      this.model.obj.rotation.y = this.turn;
    } else if (this.model) this.model.obj.visible = false;
    this.galaxy.rotation.y = a.t * 0.06;
    const k = (this.galaxy.material as THREE.ShaderMaterial).uniforms.k, want = war.map ? 0.035 : war.home ? 0.22 : 1; k.value += (want - k.value) * Math.min(1, dt * 2);
    /* Names and stars keep their size, so they go before the map gets small. */ this.labels.visible = far < 3.4 && open > 0.8; this.galaxy.visible = open > 0.5;
    this.gaze(dt, a, !!near && far < 2.6 && open > 0.8);
    this.fleets.forEach((f, i) => {
      const q = a.t * 0.7 + i * 1.3 + (f.i / f.of) * 6.283, r = f.at.home ? 0.13 : 0.1, hop = f.mine && war.map!.busy ? Math.abs(Math.sin(a.t * 3 + i)) * 0.035 : 0;
      o3.position.set(f.at.x * REACH + Math.cos(q) * r, lift(this.list.indexOf(f.at)) * (f.at.home ? 0 : 1) + 0.045 + hop + Math.sin(q * 2) * 0.01, f.at.y * REACH + Math.sin(q) * r);
      o3.rotation.set(0, -q - Math.PI, 0); o3.scale.setScalar(f.mine ? 0.05 : 0.04); o3.updateMatrix(); this.ships.m.setMatrixAt(i, o3.matrix);
    });
    this.ships.m.instanceMatrix.needsUpdate = true;
  }
  /** What you look at swells up, and says what it is. A tap does the same, and stays for a while. */
  private gaze(dt: number, a: Around, near: boolean): void {
    const tapped = GAZE.tap > 0; this.kept -= dt;
    let best = -1, most = tapped ? 0.11 : 0.075;
    if (near && this.list.length && (tapped || this.kept <= 0)) {
      this.lean.updateWorldMatrix(true, false);
      this.lean.worldToLocal(this.from.copy(GAZE.from)); this.lean.worldToLocal(this.ray.copy(tapped ? GAZE.touch : GAZE.to)); this.ray.sub(this.from).normalize();
      this.list.forEach((p, i) => { this.spot.set(p.x * REACH, p.home ? 0.03 : lift(i), p.y * REACH).sub(this.from); const along = this.spot.dot(this.ray), off = along > 0.2 ? Math.sqrt(Math.max(0, this.spot.lengthSq() - along * along)) / along : 9; if (off < most) { most = off; best = i; } });
      if (tapped) this.kept = best < 0 ? 0 : 5;
      this.pick = best;
    } else if (!near) this.pick = -1;
    GAZE.tap = 0;
    if (this.pick >= this.list.length) this.pick = -1;
    if (this.pick !== this.was) { if (this.was >= 0 && this.list[this.was]) this.size(this.was, 1); this.was = this.pick; this.grown = 0; if (this.pick >= 0) { this.card.write(this.list[this.pick]); a.note(this.list[this.pick].home ? 620 : 780, 0.05, "sine", 940); } }
    this.card.obj.visible = this.pick >= 0;
    if (this.pick < 0) return;
    // It jumps out a little too far, and settles.
    this.grown = Math.min(1, this.grown + dt * 4); const k = this.grown, up = 1 + 1.1 * (1 - Math.cos(k * 9) * Math.exp(-k * 5)), p = this.list[this.pick];
    this.size(this.pick, up);
    this.card.obj.position.set(p.x * REACH, (p.home ? 0.03 : lift(this.pick)) + 0.12, p.y * REACH); this.card.k.value = Math.min(1, k * 1.6);
  }
  private size(i: number, k: number): void { const p = this.list[i]; o3.position.set(p.x * REACH, p.home ? 0.03 : lift(i), p.y * REACH); o3.rotation.set(0, 0, 0); o3.scale.setScalar((p.home ? 0.066 : 0.046) * k); o3.updateMatrix(); this.balls.m.setMatrixAt(i, o3.matrix); this.balls.m.instanceMatrix.needsUpdate = true; }
}
/** The middle of the mirror on this bridge. */
const GLASS = new THREE.Vector3(0, -99, 0);
/** Where you look, in the world: from your eyes to a point in front of them. `tap` is 1 when `touch` is where a finger just was. */
export const GAZE = { from: new THREE.Vector3(), to: new THREE.Vector3(0, 0, 1), touch: new THREE.Vector3(), tap: 0 };
/** A small card above a planet: its name, whose it is and what grows there. */
class Card {
  readonly obj: THREE.Mesh; readonly k = { value: 0 };
  private canvas = document.createElement("canvas"); private map: THREE.CanvasTexture;
  constructor() {
    this.canvas.width = 512; this.canvas.height = 216; this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace;
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.194).translate(0, 0.1, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { map: { value: this.map }, k: this.k },
      vertexShader: "uniform float k; varying vec2 u; void main() { u = uv; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * (.4 + .5 * -m.z) * k; gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec2 u; void main() { gl_FragColor = texture2D(map, u);\n#include <colorspace_fragment>\n}" }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 8; this.obj.visible = false; this.obj.raycast = () => {};
  }
  write(p: Spot): void {
    const g = this.canvas.getContext("2d")!, side = war.map?.sides[p.side], mine = p.side >= 0 && p.side === war.map?.you, what = { energy: "Energy", minerals: "Minerals", science: "Science" }[p.kind] ?? "";
    g.clearRect(0, 0, 512, 216); Object.assign(g, { textAlign: "center", textBaseline: "middle", lineJoin: "round" });
    g.fillStyle = "#0b1030"; g.beginPath(); g.roundRect(8, 8, 496, 180, 30); g.moveTo(230, 184); g.lineTo(256, 214); g.lineTo(282, 184); g.fill();
    g.fillStyle = "#fff6e2"; g.beginPath(); g.roundRect(16, 16, 480, 164, 23); g.fill(); g.fillStyle = side?.color ?? "#9aa8cc"; g.beginPath(); g.roundRect(16, 16, 480, 164, 23); g.save(); g.clip(); g.fillRect(16, 118, 480, 64); g.restore();
    g.fillStyle = "#1b2550"; g.font = `800 62px ${FONT}`; g.fillText(p.name, 256, 70, 440);
    g.font = `800 38px ${FONT}`; g.lineWidth = 8; g.strokeStyle = "#0b1030"; g.fillStyle = "#fff"; const say = [p.home ? (mine ? "Your home" : "Home") : p.dark ? "Nobody knows" : mine ? "Yours" : side ? side.name : "Free", p.dark ? "" : what].filter(Boolean).join("  +  "); g.strokeText(say, 256, 149, 440); g.fillText(say, 256, 149, 440);
    this.map.needsUpdate = true;
  }
}
/** A small rocket, looking to +z. */
function craft(): THREE.BufferGeometry {
  const g = group(mesh(cone(0.42, 1.3, 8), "#ffffff", [0, 0, 0.6], [Math.PI / 2, 0, 0]), mesh(cyl(0.42, 0.3, 0.8, 8), "#ffffff", [0, 0, -0.4], [Math.PI / 2, 0, 0]), mesh(box(1.7, 0.1, 0.5), "#ffffff", [0, 0, -0.55]), mesh(box(0.1, 0.8, 0.5), "#ffffff", [0, 0.35, -0.6])), [m] = melt(g);
  for (const n of ["craft", "color"]) m.geo.deleteAttribute(n);
  return m.geo;
}

export function holo({ still, live, c }: Build): Live {
  const wood = of(OAK, "wood"), steel = of(STEEL, "metal"), brass = of(BRASS, "metal"), navy = of(NAVY, "painted"), own = of(c, "painted");
  // A turned foot, a drum with panels, and a wide rim to lean on.
  still.add(mesh(new THREE.LatheGeometry([[0, 0], [0.5, 0], [0.52, 0.03], [0.5, 0.07], [0.36, 0.1], [0.27, 0.18], [0.24, 0.3], [0.27, 0.42], [0.42, 0.52], [0.6, 0.57], [0.62, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 36), navy));
  still.add(mesh(cyl(0.64, 0.6, 0.13, 36), own, [0, 0.645, 0]), mesh(ring(0.51, 0.02, 36), brass, [0, 0.045, 0], [Math.PI / 2, 0, 0]), mesh(ring(0.62, 0.022, 40), brass, [0, 0.585, 0], [Math.PI / 2, 0, 0]));
  still.add(mesh(new THREE.TorusGeometry(0.62, 0.075, 10, 48), wood, [0, 0.735, 0], [Math.PI / 2, 0, 0], [1, 1, 0.75]), mesh(ring(0.545, 0.018, 48), brass, [0, 0.775, 0], [Math.PI / 2, 0, 0]));
  still.add(mesh(cyl(0.54, 0.54, 0.02, 40), of("#080f24", "rubber"), [0, 0.755, 0]));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), w = group(mesh(board(0.22, 0.075, 0.02, 0.008, 0.02), i % 3 ? steel : of("#fff4d6", "painted")), ...screw(-0.09, 0, 0.022, 0.55), ...screw(0.09, 0, 0.022, 0.55));
    w.position.set(x * 0.625, 0.645, z * 0.625); w.rotation.y = a; still.add(w);
    if (i % 3 === 0) { const l = mesh(ball(0.02, 8), glow(["#ff6b6b", "#ffd166", "#80ed99", "#4cc9f0"][i / 3], 1.5), [x * 0.655, 0.645, z * 0.655]); still.add(l); }
  }
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, leg = group(mesh(box(0.1, 0.4, 0.05, 0.02), wood, [0, 0.24, 0.36], [-0.42, 0, 0]), ...screw(0, 0.33, 0.36, 0.9)); leg.rotation.y = a; still.add(leg); }
  // The lens that throws the light.
  still.add(mesh(cyl(0.13, 0.17, 0.05, 24), brass, [0, 0.785, 0]), mesh(ball(0.11, 16), glow("#3f93bd", 0.7), [0, 0.79, 0], [0, 0, 0], [1, 0.3, 1]));
  // Cables that run away under the floor.
  for (const [a, r] of [[0.9, 0.95], [2.6, 0.9], [4.3, 1]]) still.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.3, 0.05], [0.55, 0.035], [0.75, 0.03], [r, 0.02]].map(([d, h], i) => new THREE.Vector3(Math.cos(a + i * 0.12) * d, h, Math.sin(a + i * 0.12) * d))), 12, 0.022, 6), of("#262b3d", "rubber")));
  const map = new Hologram(), wall = screen(still, c);
  live.add(map.obj, wall.obj);
  return { tick: (dt, a) => { map.update(dt, a); wall.update(a.t); }, react: (_n, _v, a) => { a.note(660, 0.12, "triangle", 990); a.spray([0, 1.2, 0], 30, "#7fe0ff", { speed: 1.4, size: 0.05, life: 0.7, up: 1, gravity: -1 }); } };
}

// ---------------------------------------------------------------- the big screen above the window

const W = 1280, HI = 560, /** Left of this is the map, and right of it what is going on. The two small screens at the chair show one half each. */ CUT = 800;
/** What is on the screen. It is painted once, and hangs above the table and at the chair. */
const picture = { canvas: null as HTMLCanvasElement | null, map: null as THREE.CanvasTexture | null, stamp: "" };
function shown(): THREE.CanvasTexture {
  if (picture.map) return picture.map;
  const c = (picture.canvas = document.createElement("canvas")), k = matchMedia("(pointer: coarse)").matches || software ? 0.75 : 1; c.width = W * k; c.height = HI * k;
  const map = (picture.map = new THREE.CanvasTexture(c)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
}
function repaint(t: number): void {
  const map = shown(), key = `${war.stamp}|${war.owner}|${war.home?.unread}|${war.color}|${war.map ? 0 : war.folkKey}|${eve.stamp}|${eve.left > 0 ? Math.floor(t * 2.1) : 0}`; if (key === picture.stamp) return;
  picture.stamp = key; const c = picture.canvas!, g = c.getContext("2d")!, k = c.width / W; g.setTransform(k, 0, 0, k, 0, 0); if (eve.left > 0) feast(g, Math.floor(t * 2.1)); else paint(g); map.needsUpdate = true;
}
/** Glass with light behind it. `from` and `to` say which part of the picture you see. */
const lit = (from: number, to: number, back = false) => new THREE.ShaderMaterial({ side: back ? THREE.BackSide : THREE.FrontSide, uniforms: { map: { value: shown() }, t: time, alarm, cut: { value: new THREE.Vector2(from / W, to / W) }, flip: { value: back ? 1 : 0 } },
  vertexShader: "uniform float flip; varying vec2 u; void main() { u = vec2(mix(uv.x, 1. - uv.x, flip), uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: "uniform sampler2D map; uniform vec2 cut; uniform float t, alarm; varying vec2 u; void main() { vec2 q = abs(u - .5); vec3 c = texture2D(map, vec2(mix(cut.x, cut.y, u.x), u.y)).rgb * 1.2; float edge = smoothstep(.5, .47, q.x) * smoothstep(.5, .45, q.y); c *= .7 + .3 * edge; c += vec3(.004, .012, .024) * smoothstep(.06, .0, abs(fract(u.y + t * .11) - .5)); c += vec3(.5, .33, .08) * alarm * (1. - edge) * 1.1; float g = u.x + u.y * .35; c += smoothstep(.62, .8, g) * smoothstep(.96, .8, g) * .03; gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}" });
function screen(still: THREE.Group, c: string): { obj: THREE.Object3D; update(t: number): void } {
  // Low enough to see all of it from the door, right above the window, and nodding towards whoever stands at the table.
  const wide = 2.2, high = wide * HI / W, R = 3.4, at = [0, 2.6, 1.06] as V3, tilt = 0.3, arc = wide / R;
  const bent = (w: number, h: number, r: number) => new THREE.CylinderGeometry(r, r, h, 24, 1, true, -w / r / 2, w / r);
  const back = new THREE.Group(), frame = of("#2b2f45", "painted"), brass = of(BRASS, "metal"), own = of(c, "painted");
  const curve = (h: number, w = wide + 0.05) => new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * w / R; return new THREE.Vector3(Math.sin(a) * (R - 0.02), h, Math.cos(a) * R - R); }));
  for (const s of [-1, 1]) {
    back.add(mesh(new THREE.TubeGeometry(curve(s * (high / 2 + 0.03)), 24, 0.055, 10), own), mesh(new THREE.TubeGeometry(curve(s * (high / 2 - 0.018)), 24, 0.016, 6), brass));
    const x = Math.sin(arc / 2) * R + 0.03, z = Math.cos(arc / 2) * R - R; back.add(mesh(cyl(0.055, 0.055, high + 0.06, 12), own, [s * x, 0, z]), ...[-1, 1].map((k) => mesh(ball(0.075, 14), brass, [s * x, k * (high / 2 + 0.03), z])));
    // A loudspeaker on both sides, under it.
    back.add(mesh(cyl(0.085, 0.095, 0.06, 18), of("#e8574f", "painted"), [s * 0.62, -high / 2 - 0.13, 0.02], [Math.PI / 2, 0, 0]), mesh(cyl(0.058, 0.058, 0.065, 14), of("#1d2132", "rubber"), [s * 0.62, -high / 2 - 0.13, 0.015], [Math.PI / 2, 0, 0]));
  }
  back.add(mesh(bent(wide + 0.06, high + 0.06, R + 0.02), frame, [0, 0, 0.02 - R]));
  back.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.type === "CylinderGeometry" && (m.geometry as THREE.CylinderGeometry).parameters.openEnded) { const k = (m.material as THREE.Material).clone(); k.side = THREE.DoubleSide; k.userData = { ...(m.material as THREE.Material).userData }; m.material = k; } });
  back.position.set(...at); back.rotation.x = tilt; still.add(back);
  const glass = new THREE.Mesh(bent(wide, high, R - 0.03), lit(0, W, true)); glass.position.z = -R;
  const obj = group(glass); obj.position.set(...at); obj.rotation.x = tilt;
  return { obj, update: repaint };
}
/** The same picture for the captain, in two halves on arms next to the window. */
function pair(still: THREE.Group, c: string): THREE.Object3D {
  const obj = new THREE.Group(), own = of(c, "painted"), brass = of(BRASS, "metal"), dark = of("#2b2f45", "painted");
  for (const [s, w, from, to] of [[1, 0.45, 0, CUT], [-1, 0.29, CUT, W]]) {
    const h = w * HI / (to - from), at = new THREE.Vector3(s * (s > 0 ? 0.65 : 0.6), 1.15, 0.66), eye = new THREE.Vector3(0, 1.12, 0);
    const set = new THREE.Group(); set.add(mesh(board(w + 0.07, h + 0.07, 0.05, 0.02, 0.05), own, [0, 0, -0.04]), mesh(board(w + 0.026, h + 0.026, 0.03, 0.01, 0.03), dark, [0, 0, -0.016]), mesh(ball(0.035, 12), brass, [0, 0, -0.08]));
    const pane = group(new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(from, to))); pane.children[0].position.z = 0.02;
    for (const o of [set, pane]) { o.position.copy(at); o.lookAt(eye); }
    still.add(set, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[s * 0.8, 0.42, 0.98], [s * 0.86, 0.8, 0.98], [s * 0.78, 1.02, 0.88], [s * 0.68, 1.15, 0.73]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 16, 0.022, 8), brass), mesh(ball(0.05, 12), own, [s * 0.86, 0.82, 0.98]));
    obj.add(pane);
  }
  // On an upright phone both are out of sight, so there the map hangs from the window, next to the wheel.
  const w = 0.42, h = w * HI / CUT, hang = group(mesh(board(w + 0.06, h + 0.06, 0.05, 0.02, 0.05), own, [0, 0, -0.04]), mesh(board(w + 0.024, h + 0.024, 0.03, 0.01, 0.03), dark, [0, 0, -0.016]), mesh(cyl(0.018, 0.018, 0.5, 8), brass, [0, h / 2 + 0.24, -0.05]), mesh(ball(0.035, 12), brass, [0, h / 2 + 0.03, -0.05])), glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(0, CUT));
  glass.position.z = 0.02; fuse(hang); hang.add(glass); hang.position.set(0.212, 1.535, 0.98); hang.lookAt(0, 1.12, 0); obj.add(hang); obj.userData.hang = hang;
  return obj;
}
const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
function sky(g: CanvasRenderingContext2D, a = "#0c1838", b = "#050916"): void {
  const f = g.createRadialGradient(W * 0.45, HI * 0.5, 30, W * 0.45, HI * 0.5, W * 0.62); f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = f; g.fillRect(0, 0, W, HI);
  const r = random(3); for (let i = 0; i < 240; i++) { g.globalAlpha = 0.15 + r() * 0.6; g.fillStyle = r() > 0.8 ? "#ffe0b0" : "#cfe0ff"; const s = r() * r() * 2.6 + 0.6; g.fillRect(r() * W, r() * HI, s, s); } g.globalAlpha = 1;
}
/** A planet with a light side, a dark side and bands. */
function globe(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, seed: number): void {
  const halo = g.createRadialGradient(x, y, r * 0.8, x, y, r * 2); halo.addColorStop(0, `${color}88`); halo.addColorStop(1, `${color}00`); g.fillStyle = halo; g.beginPath(); g.arc(x, y, r * 2, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.fillStyle = color; g.fillRect(x - r, y - r, r * 2, r * 2);
  const q = random(seed + 2); g.fillStyle = mix(color, "#0a1024", 0.35); for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(x + (q() - 0.5) * r * 2, y + (q() - 0.5) * r * 1.7, r * (0.25 + q() * 0.45), r * (0.1 + q() * 0.22), 0.3, 0, 7); g.fill(); }
  const s = g.createRadialGradient(x - r * 0.45, y - r * 0.5, r * 0.1, x, y, r * 1.15); s.addColorStop(0, "#ffffff66"); s.addColorStop(0.5, "#00000000"); s.addColorStop(1, "#030614d0"); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
/** A soft cloud of colour behind the planets. */
const cloud = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, k: string): void => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, c + k); f.addColorStop(1, `${c}00`); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
const put = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, most: number, edge = 7): void => { g.font = `800 ${size}px ${FONT}`; if (edge) { g.lineWidth = edge; g.strokeStyle = "#050916"; g.strokeText(text, x, y, most); } g.fillStyle = color; g.fillText(text, x, y, most); };
function paint(g: CanvasRenderingContext2D): void {
  const m = war.map; Object.assign(g, { textBaseline: "alphabetic", textAlign: "left", lineJoin: "round" }); g.setLineDash([]); sky(g, m ? "#101d48" : "#1c2a63");
  const left = CUT + 34, wide = W - left - 40; if (!m) { quiet(g, left, wide); return; }
  const { list, at } = spots(m), X = (p: Spot) => 410 + p.x * 336, Y = (p: Spot) => 268 + p.y * 208, me = m.sides[m.you];
  // Whose part of space it is, so that you see from far away how it goes.
  g.globalCompositeOperation = "lighter"; for (const p of list) if (p.side >= 0 && !p.dark) cloud(g, X(p), Y(p), p.home ? 150 : 120, colorOf(p.side), "70"); g.globalCompositeOperation = "source-over";
  for (const [a, b] of m.lanes) { const p = at(a), q = at(b); if (!p || !q) continue; const same = p.side >= 0 && p.side === q.side; g.lineWidth = same ? 7 : 4; g.strokeStyle = same ? `${mix(colorOf(p.side), "#ffffff", 0.25)}dd` : "#9db2e677"; g.setLineDash(same ? [] : [4, 11]); g.beginPath(); g.moveTo(X(p), Y(p)); g.lineTo(X(q), Y(q)); g.stroke(); }
  g.setLineDash([]);
  list.forEach((p, i) => { const r = p.home ? 36 : 22, c = p.dark ? "#59607a" : colorOf(p.side); if (p.home) { g.strokeStyle = mix(c, "#ffffff", 0.3); g.lineWidth = 6; g.beginPath(); g.ellipse(X(p), Y(p), r * 1.65, r * 0.56, -0.35, 0, 7); g.stroke(); } globe(g, X(p), Y(p), r, c, i); });
  // Fleets are small arrows above where they are.
  const used = new Map<Spot, number>();
  m.sides.forEach((s, i) => { for (const f of s.fleets) { const p = at(f); if (!p) continue; const n = used.get(p) ?? 0; used.set(p, n + 1); const x = X(p) - 14 + n * 32, y = Y(p) - (p.home ? 50 : 36); g.fillStyle = "#050916"; for (const k of [1.9, 1.35]) { if (k < 1.5) g.fillStyle = i === m.you ? mix(s.color, "#ffffff", 0.5) : s.color; g.beginPath(); g.moveTo(x, y - 14 * k); g.lineTo(x + 11 * k, y + 8 * k); g.lineTo(x, y + 3 * k); g.lineTo(x - 11 * k, y + 8 * k); g.fill(); } } });
  g.textAlign = "center"; for (const p of list) put(g, p.name, X(p), Y(p) + (p.home ? 72 : 49), p.home ? 36 : 27, p.side >= 0 ? mix(colorOf(p.side), "#ffffff", 0.6) : "#d6e0fa", 190, 8);
  // What is going on, on the right.
  g.textAlign = "left"; g.fillStyle = "#070d24e6"; g.fillRect(CUT, 0, W - CUT, HI); g.fillStyle = me?.color ?? "#ffc94d"; g.fillRect(CUT, 0, 10, HI);
  put(g, `CHAPTER ${m.chapter} OF ${m.chapters}`, left, 58, 32, "#9fb8ee", wide, 0); put(g, m.title, left, 122, 66, "#ffffff", wide, 0);
  const n = Math.min(12, m.turns), step = Math.min(46, wide / n); for (let i = 0; i < n; i++) { const now = i === m.turn - 1; g.beginPath(); g.arc(left + 15 + i * step, 160, now ? 16 : 11, 0, 7); g.fillStyle = i < m.turn - 1 ? "#7f97d8" : now ? "#ffc94d" : "#2b3a6b"; g.fill(); }
  // The best four, and you.
  const all = m.sides.map((s, i) => ({ ...s, i })).sort((a, b) => b.stars - a.stars), top = all.slice(0, 4); if (me && !top.some((s) => s.i === m.you)) top[3] = all.find((s) => s.i === m.you)!;
  const most = Math.max(1, ...top.map((s) => s.stars)), h = 58;
  top.forEach((s, k) => { const y = 192 + k * h; g.fillStyle = "#1c2850"; g.beginPath(); g.roundRect(left, y, wide, h - 10, 14); g.fill(); g.fillStyle = s.color; g.beginPath(); g.roundRect(left, y, 70 + ((wide - 70) * s.stars) / most, h - 10, 14); g.fill(); if (s.i === m.you) { g.strokeStyle = "#ffffff"; g.lineWidth = 5; g.stroke(); } put(g, s.i === m.you ? `${s.name} (you)` : s.name, left + 16, y + 36, 34, "#ffffff", wide - 90, 8); g.textAlign = "right"; put(g, String(s.stars), left + wide - 16, y + 37, 38, "#ffffff", 80, 8); g.textAlign = "left"; });
  const y = 192 + 4 * h + 4, tall = HI - 26 - y; g.fillStyle = m.busy ? "#ffc94d" : "#22305c"; g.beginPath(); g.roundRect(left, y, wide, tall, 18); g.fill();
  if (m.busy) { put(g, "YOUR TURN", left + 18, y + 50, 52, "#241603", wide - 36, 0); put(g, m.line.replace(/^your turn[.:!] */i, ""), left + 18, y + 86, 29, "#4a2c04", wide - 36, 0); } else put(g, m.line, left + 18, y + tall * 0.6, 32, "#e6eeff", wide - 36, 0);
  if (eve.of) stars(g, 26, 22, 34);
}
/** Without a war: where everybody is, and what you do together. */
function quiet(g: CanvasRenderingContext2D, left: number, wide: number): void {
  cloud(g, 250, 200, 330, "#6a3fb0", "88"); cloud(g, 610, 380, 330, "#1f7f9a", "77"); cloud(g, 520, 120, 240, "#b0467f", "55");
  // Everybody as a planet, with a rocket on its way round for who plays now. Up to five in a row, on a road of dots.
  const all = [...war.folk].sort((a, b) => Number(b.you) - Number(a.you) || Number(b.here) - Number(a.here)).slice(0, 10), rows = all.length > 5 ? 2 : 1, first = rows > 1 ? Math.ceil(all.length / 2) : all.length;
  const at = (i: number): [number, number, number] => { const row = i < first ? 0 : 1, n = row ? all.length - first : first, k = row ? i - first : i; return [CUT * (k + 0.5 + (rows > 1 && n === all.length - n ? (row ? 0.12 : -0.12) : 0)) / n, (rows > 1 ? 152 + row * 252 : 260) + (k % 2 ? 26 : -22), Math.min(rows > 1 ? 50 : 66, (CUT / n) * 0.27)]; };
  g.strokeStyle = "#a9bdf066"; g.lineWidth = 5; g.setLineDash([4, 14]); for (let i = 1; i < all.length; i++) { if (i === first) continue; const [x, y] = at(i - 1), [q, w] = at(i); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo((x + q) / 2, y, (x + q) / 2, w, q, w); g.stroke(); } g.setLineDash([]);
  g.textAlign = "center"; for (const [i, p] of all.entries()) {
    const [x, y, r] = at(i); g.globalAlpha = p.here || p.you ? 1 : 0.55; globe(g, x, y, p.here ? r : r * 0.72, p.color, i); g.globalAlpha = 1;
    if (p.here) { g.strokeStyle = "#fff4d6"; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.5, -0.35, -0.5, Math.PI + 0.4); g.stroke(); g.save(); g.translate(x + r * 1.36, y - r * 0.72); g.rotate(0.5); g.fillStyle = "#050916"; for (const k of [1.9, 1.35]) { if (k < 1.5) g.fillStyle = "#fff4d6"; g.beginPath(); g.moveTo(0, -16 * k); g.lineTo(11 * k, 9 * k); g.lineTo(0, 4 * k); g.lineTo(-11 * k, 9 * k); g.fill(); } g.restore(); }
    put(g, p.you ? "You" : p.name, x, y + r + 46, p.here ? 40 : 29, p.here ? "#ffffff" : "#c3d0f2", CUT / 5 + 10, 9);
  }
  g.textAlign = "left"; g.fillStyle = "#070d24e6"; g.fillRect(CUT, 0, W - CUT, HI); g.fillStyle = war.color; g.fillRect(CUT, 0, 10, HI);
  const here = war.folk.filter((p) => p.here).length;
  put(g, war.owner ? `THE SHIP OF ${war.owner.toUpperCase()}` : "YOUR SHIP", left, 62, 32, "#9fb8ee", wide, 0); put(g, war.home?.unread ? "You have mail!" : here > 1 ? `${here} here tonight` : "All is quiet", left, 128, 62, "#ffffff", wide, 0);
  if (!eve.of) return;
  const s = Math.min(84, wide / (eve.of * 1.16 + 0.35)); put(g, "TOGETHER", left, 238, 36, "#ffc94d", wide, 0); stars(g, left - 6, 262, s); const [a, b] = wish(); put(g, a, left, 262 + s + 66, 46, "#ffffff", wide, 0); put(g, b, left, 262 + s + 112, 34, "#c9d8f8", wide, 0);
}
/** While there is a party: rays that turn, a big word, and what to do. */
function feast(g: CanvasRenderingContext2D, n: number): void {
  const cols = ["#ff5fa2", "#4cc9f0", "#ffd166", "#80ed99", "#c77dff"], x = W / 2, y = HI * 0.5; Object.assign(g, { textBaseline: "alphabetic", textAlign: "center", lineJoin: "round" }); g.setLineDash([]);
  g.fillStyle = "#1a1440"; g.fillRect(0, 0, W, HI); for (let i = 0; i < 20; i++) { g.fillStyle = `${cols[(i + n) % 5]}${i % 2 ? "66" : "b0"}`; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 900, (i / 20) * 6.2832 + n * 0.05, ((i + 1) / 20) * 6.2832 + n * 0.05); g.fill(); }
  g.save(); g.translate(x, y - 6); g.rotate(n % 2 ? 0.03 : -0.03); g.scale(n % 2 ? 1.04 : 1, n % 2 ? 1.04 : 1); g.font = `800 230px ${FONT}`; g.lineWidth = 40; g.strokeStyle = "#241046"; g.strokeText("PARTY!", 0, 50, 1050); g.fillStyle = "#fff6e2"; g.fillText("PARTY!", 0, 50, 1050); g.restore();
  g.font = `800 48px ${FONT}`; g.lineWidth = 16; g.strokeStyle = "#241046"; const line = "First a photo of everybody, then a present"; g.strokeText(line, x, HI - 62, 1100); g.fillStyle = "#ffd166"; g.fillText(line, x, HI - 62, 1100);
}

// ---------------------------------------------------------------- the chair of the captain

export function captain({ still, live, c }: Build): Live {
  const soft = of("#a8483a", "felt"), dark = of("#823629", "felt"), brass = of(BRASS, "metal"), wood = of(OAK, "wood"), own = of(c, "felt");
  const cushion = (w: number, h: number, d: number, m: THREE.Material, p: V3, t: V3 = [0, 0, 0]) => { const g = group(mesh(box(w, h, d, Math.min(w, h, d) * 0.46), m)); g.position.set(...p); g.rotation.set(...t); return g; };
  still.add(mesh(new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.35, 0.03], [0.3, 0.06], [0.1, 0.1], [0.075, 0.18], [0.075, 0.3], [0, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 28), brass), mesh(cyl(0.16, 0.11, 0.06, 20), of("#2b2f45", "metal"), [0, 0.32, 0]));
  const top = new THREE.Group();
  top.add(cushion(0.56, 0.17, 0.54, soft, [0, 0.43, 0.02]), mesh(box(0.58, 0.05, 0.54, 0.022), wood, [0, 0.35, 0]));
  // The back: a tall shell of wood with buttoned cloth in it, and ears.
  const shape = new THREE.Shape(); shape.moveTo(-0.25, 0).lineTo(0.25, 0).lineTo(0.33, 0.55).quadraticCurveTo(0.33, 0.95, 0, 0.98).quadraticCurveTo(-0.33, 0.95, -0.33, 0.55).closePath();
  const back = group(mesh(pad(shape, 0.07, 0.03, 3, 14), wood, [0, 0, -0.09]), mesh(pad(shape, 0.13, 0.055, 4, 14), soft, [0, 0.02, -0.03], [0, 0, 0], [0.88, 0.94, 1]));
  for (const [x, y] of [[0, 0.75], [-0.13, 0.6], [0.13, 0.6], [0, 0.45], [-0.13, 0.3], [0.13, 0.3]]) back.add(mesh(ball(0.02, 8), brass, [x, y, 0.1], [0, 0, 0], [1, 1, 0.6]));
  back.add(stitches((t) => { const p = shape.getPoint(t % 1); return [p.x * 0.78, 0.05 + p.y * 0.86]; }, 2.2, 0.098, "#f3d9a8", "#a8483a", "felt", 0.006));
  for (const s of [-1, 1]) back.add(cushion(0.09, 0.34, 0.2, dark, [s * 0.31, 0.66, 0.07], [0, s * -0.35, s * -0.06]));
  back.add(cushion(0.3, 0.13, 0.1, own, [0, 0.82, 0.1]));
  back.position.set(0, 0.46, -0.24); back.rotation.x = -0.14; top.add(back);
  for (const s of [-1, 1]) {
    top.add(cushion(0.12, 0.09, 0.46, dark, [s * 0.33, 0.68, 0.02]), mesh(box(0.05, 0.28, 0.06, 0.02), wood, [s * 0.33, 0.52, 0.14]), mesh(box(0.05, 0.28, 0.06, 0.02), wood, [s * 0.33, 0.52, -0.16]), mesh(cyl(0.055, 0.055, 0.03, 16), brass, [s * 0.33, 0.73, 0.16]));
  }
  for (const [i, k] of ["#ff6b6b", "#80ed99", "#4cc9f0"].entries()) top.add(mesh(ball(0.017, 8), glow(k, 1.3), [0.33 + Math.cos(i * 2.1) * 0.028, 0.75, 0.16 + Math.sin(i * 2.1) * 0.028]));
  top.add(mesh(cyl(0.01, 0.01, 0.09, 6), brass, [-0.33, 0.78, 0.16]), mesh(ball(0.026, 10), of("#e2433f", "china"), [-0.33, 0.83, 0.16]));
  // It turns, so it can not melt into the ship.
  fuse(top); live.add(top);
  const seat = new Display("chair", live);
  const helm = wheel(still, wood, brass, own); const two = pair(still, c); live.add(helm.obj, two);
  let v = 0, y = 0, swivel = 0;
  return { tick: (dt, a) => {
    v += (-y * 26 - v * 3.2) * dt; y += v * dt;
    // Turn the chosen chair to the door for a moment, with the globe folded down.
    HELM.review = HELM.sits ? 0 : Math.max(0, HELM.review - dt);
    swivel += ((HELM.review ? Math.PI : 0) - swivel) * Math.min(1, dt * 7);
    top.visible = !seat.tick(war.home, a.t);
    top.rotation.y = y; seat.obj.rotation.y = y + swivel;
    helm.tick(dt, a.t);
    const me = a.me();
    (two.userData.hang as THREE.Object3D).visible = innerHeight > innerWidth && !!me && Math.hypot(me.x, me.z) < 0.5;
  }, react: (_n, _v, a) => { v += 5.5; a.note(190, 0.2, "triangle", 260); a.note(90, 0.14, "square", 60); } };
}

/** The wheel in front of the chair, with your hands on it once you sit. */
export const HELM = { review: 0, /** Do you sit here? */ sits: false, /** 0 to 1 while you leave through the window. */ go: 0 };
function wheel(still: THREE.Group, wood: THREE.Material, brass: THREE.Material, own: THREE.Material): { obj: THREE.Object3D; tick(dt: number, t: number): void } {
  const at: V3 = [0, 0.95, 0.44], lean = -0.7, R = 0.2;
  still.add(mesh(new THREE.LatheGeometry([[0, 0], [0.15, 0], [0.15, 0.03], [0.07, 0.08], [0.045, 0.2], [0.05, 0.6], [0.075, 0.82], [0.06, 0.9], [0, 0.92]].map(([a, b]) => new THREE.Vector2(a, b)), 20), of("#2c3a5e", "painted"), [0, 0, 0.46]), mesh(ring(0.07, 0.014, 20), brass, [0, 0.8, 0.46], [Math.PI / 2, 0, 0]));
  const turn = new THREE.Group(), rim = new THREE.TorusGeometry(R, 0.024, 10, 40);
  turn.add(mesh(rim, wood), mesh(new THREE.TorusGeometry(R, 0.008, 6, 40), brass, [0, 0, 0.022]), mesh(cyl(0.05, 0.05, 0.05, 20), brass, [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(ball(0.03, 12), own, [0, 0, 0.03]));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, d = (r: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, 0]; turn.add(mesh(cyl(0.011, 0.014, R, 8), wood, d(R / 2), [0, 0, a - Math.PI / 2]), mesh(cyl(0.019, 0.012, 0.075, 10), wood, d(R + 0.055), [0, 0, a - Math.PI / 2]), mesh(ball(0.02, 10), wood, d(R + 0.095))); }
  fuse(turn);
  const obj = new THREE.Group(), hands = new THREE.Group(), felt = of("#4cc9f0", "felt").clone(); felt.userData = {};
  // Two mittens, that hold on to the rim.
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 - s * 0.95, g = group(mesh(ball(0.066, 16), felt, [0, 0.004, 0.014], [0, 0, 0], [0.95, 1.15, 0.8]), mesh(ball(0.03, 12), felt, [-s * 0.05, -0.02, 0.034], [0, 0, s * 0.6], [0.9, 1.7, 0.9]), ...[-1, 0, 1].map((i) => mesh(cyl(0.004, 0.004, 0.05, 6), of("#23315c", "cloth"), [i * 0.022, 0.03, 0.064 - Math.abs(i) * 0.005], [-0.35, 0, 0]))), arm = group(mesh(cyl(0.054, 0.058, 0.045, 18), of("#fff4d6", "felt"), [s * 0.008, -0.075, 0.03], [-0.3, 0, s * 0.12]), mesh(ball(0.055, 14), felt, [s * 0.02, -0.16, 0.055], [-0.3, 0, s * 0.12], [0.9, 2, 0.9]));
    g.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); g.rotation.z = (a - Math.PI / 2) * 0.6; arm.position.copy(g.position); hands.add(g, arm);
  }
  obj.add(turn, hands); obj.position.set(...at); obj.rotation.set(lean, Math.PI, 0, "YXZ"); hands.visible = false;
  let y = 0, v = 0, color = "";
  return { obj, tick: (dt, t) => {
    const want = HELM.sits ? Math.sin(t * 0.9) * 0.07 + (HELM.go > 0 ? Math.sin(HELM.go * 9) * 0.5 : 0) : 0;
    v += ((want - y) * 60 - v * 7) * dt; y += v * dt; turn.rotation.z = y; hands.rotation.z = y * 0.8; hands.visible = HELM.sits;
    if (HELM.go > 0) obj.position.set(at[0] + Math.sin(t * 70) * 0.003 * HELM.go, at[1] + Math.sin(t * 57) * 0.003 * HELM.go, at[2]);
    if (color !== war.you.color) { color = war.you.color; (felt as THREE.MeshStandardMaterial).color.set(color); }
  } };
}

// ---------------------------------------------------------------- the mirror

export function mirror({ still, live, c }: Build): Live {
  const brass = of(BRASS, "metal"), wood = of(OAK, "wood"), own = of(c, "painted");
  // A tall mirror on a stand, with bulbs around it like in a theatre, and a shelf with hats.
  const lens = new THREE.Shape(); lens.moveTo(-0.34, 0).lineTo(0.34, 0).lineTo(0.34, 1.2).absarc(0, 1.2, 0.34, 0, Math.PI, false).closePath();
  const rim = (k: number, z: number, w: number, m: THREE.Material) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lens.getSpacedPoints(48).slice(0, -1).map((p) => new THREE.Vector3(p.x * k, (p.y - 0.75) * (1 + (k - 1) * 0.5) + 0.75, z)), true), 72, w, 8, true), m);
  const stand = group(mesh(pad(lens, 0.05, 0.02, 2, 16), wood, [0, -0.02, -0.06], [0, 0, 0], [1.16, 1.06, 1]), rim(1.08, 0, 0.055, own), rim(0.985, 0.03, 0.02, brass));
  stand.position.set(0, 0.24, 0); stand.rotation.x = -0.05; still.add(stand);
  for (const s of [-1, 1]) still.add(mesh(box(0.07, 0.3, 0.42, 0.026), wood, [s * 0.36, 0.12, 0]), mesh(box(0.06, 0.07, 0.5, 0.026), wood, [s * 0.36, 0.035, 0]), mesh(ball(0.05, 12), brass, [s * 0.36, 0.29, 0.06]));
  still.add(mesh(box(0.8, 0.05, 0.08, 0.02), wood, [0, 0.13, 0]));
  const pts = lens.getSpacedPoints(26), bulbs: THREE.Mesh[] = [];
  for (const [i, p] of pts.entries()) if (p.y > 0.1 && i % 2) { const b = mesh(ball(0.032, 10), glow("#ffe2b0", 1.4), [p.x * 1.08, p.y + 0.24 + (p.y - 0.75) * 0.05, 0.075 - p.y * 0.05]); bulbs.push(b); still.add(mesh(cyl(0.026, 0.026, 0.03, 8), brass, [b.position.x, b.position.y, b.position.z - 0.028], [Math.PI / 2, 0, 0]), b); }
  live.add(halos(bulbs.map((b) => ({ at: [b.position.x, b.position.y, b.position.z + 0.02], size: 0.34, color: "#ffc987" })), 0.8));
  const garland = new Display("lights", live, [0, 2.26, 0.02], 0.59);
  // You, in another small room behind the glass.
  const w = software ? 96 : 256, target = new THREE.WebGLRenderTarget(w, Math.round(w * 2.26), { samples: software ? 0 : 4 }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1 / 2.26, 0.1, 20);
  scene.background = dressing(); scene.backgroundIntensity = 0.55;
  const key = new THREE.DirectionalLight("#ffdcae", 1.9), fill = new THREE.DirectionalLight("#7fa0ff", 0.7), edge = new THREE.DirectionalLight("#ffb46a", 2.2); key.position.set(2.5, 3.5, 3); fill.position.set(-4, 1, 2); edge.position.set(-2.5, 3, -4);
  scene.add(key, fill, edge, new THREE.HemisphereLight("#cfd8ff", "#7a4a2c", 0.45));
  const pane = new THREE.Mesh(new THREE.ShapeGeometry(lens, 16), new THREE.ShaderMaterial({ uniforms: { map: { value: target.texture }, t: time },
    vertexShader: "varying vec2 u; void main() { u = vec2((position.x + .34) / .68, position.y / 1.54); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "uniform sampler2D map; uniform float t; varying vec2 u; void main() { vec3 c = texture2D(map, vec2(1. - u.x, u.y)).rgb; float s = u.x + u.y * .6; c += .09 * smoothstep(.1, .0, abs(s - .55)) + .05 * smoothstep(.04, .0, abs(s - .75)); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}" }));
  pane.position.set(0, 0.25, 0.022); pane.rotation.x = -0.05; live.add(pane);
  let body: ModernBody | null = null, had = "", wait = 0, cheer = 0, first = true;
  const view = { target, scene, cam, ready: false };
  looks.add(view);
  return {
    tick: (dt, a) => {
      garland.tick(war.home, a.t);
      pane.getWorldPosition(GLASS).y += 0.8;
      if (had !== war.you.key && war.you.skin) { had = war.you.key; if (body) { body.dispose(); body.obj.removeFromParent(); } body = new ModernBody(war.you.color, war.you.skin as SkinDef); scene.add(body.obj); cheer = first ? 0 : 1.2; first = false; if (cheer) a.spray([0, 1.2, 0.3], 26, war.you.color, { speed: 2, size: 0.07, life: 0.6, up: 1 }); }
      const me = a.me(), far = me ? Math.hypot(me.x, me.z) : 99, near = far < 3.4 && me!.z > -0.2; cheer -= dt;
      if (!body || (!near && !first && view.ready && (wait += dt) < 1.5)) return;
      wait = 0; first = false;
      // It stands where you stand, on the other side of the glass.
      const x = near ? THREE.MathUtils.clamp(me!.x * 0.5, -0.5, 0.5) : 0;
      body.obj.position.set(x, 0, 0);
      if (war.you.worn) dressUp(body.obj, war.you.worn as Iterable<WornLook>);
      (body as unknown as { pose(o: object): void }).pose({ dt, vx: 0, vy: 0, aim: Math.PI / 2 - (near ? Math.atan2(me!.x - x, Math.max(0.6, me!.z)) * 0.6 : 0), dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, cheer: cheer > 0, air: false, size: 1 });
      const gun = (body as unknown as { gun: THREE.Object3D | null }).gun; if (gun) gun.visible = false;
      cam.position.set(x * 0.4, 1.15, 3.7); cam.lookAt(x * 0.7, 0.92, 0);
      view.ready = true; fresh.add(view);
    },
    react: (_n, _v, a) => { a.note(880, 0.1, "triangle", 1320); },
  };
}
/** The room behind you in the mirror, painted: felt, boards, a lamp and a round window. */
let room: THREE.Texture | null = null;
function dressing(): THREE.Texture {
  if (room) return room;
  const c = document.createElement("canvas"), W = (c.width = 256), Y = (c.height = 578), g = c.getContext("2d")!, r = random(4);
  const fill = (x0: number, y0: number, r0: number, r1: number, a: string, b: string) => { const f = g.createRadialGradient(x0, y0, r0, x0, y0, r1); f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = f; g.fillRect(0, 0, W, Y); };
  g.fillStyle = "#33508c"; g.fillRect(0, 0, W, 350); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? "#ffffff0c" : "#0000001c"; g.fillRect(r() * W, r() * 350, 2, 1 + r() * 3); }
  // The window, with a planet in it.
  g.save(); g.beginPath(); g.arc(196, 150, 50, 0, 7); g.clip(); g.fillStyle = "#1a1238"; g.fillRect(140, 90, 120, 120); for (let i = 0; i < 40; i++) { g.fillStyle = "#fff"; g.globalAlpha = r(); g.fillRect(146 + r() * 100, 100 + r() * 100, 1.6, 1.6); } g.globalAlpha = 1; g.fillStyle = "#58b98a"; g.beginPath(); g.arc(214, 172, 25, 0, 7); g.fill(); g.fillStyle = "#1a1238a0"; g.beginPath(); g.arc(224, 180, 27, 0, 7); g.fill(); g.restore();
  g.lineWidth = 11; g.strokeStyle = "#b9822e"; g.beginPath(); g.arc(196, 150, 54, 0, 7); g.stroke(); g.lineWidth = 3; g.strokeStyle = "#ffdf96"; g.beginPath(); g.arc(194, 148, 56, 2.6, 5.2); g.stroke();
  for (let i = 0; i < 8; i++) { g.fillStyle = ["#7a4a2a", "#84512f", "#734527"][i % 3]; g.fillRect(i * 32, 350, 31, 130); g.fillStyle = "#3a2010"; g.fillRect(i * 32 + 31, 350, 1.5, 130); }
  g.fillStyle = "#c98a42"; g.fillRect(0, 342, W, 11); g.fillStyle = "#5a3219"; g.fillRect(0, 353, W, 3);
  g.fillStyle = "#a9683a"; g.fillRect(0, 480, W, 98); for (let i = -4; i < 8; i++) { g.strokeStyle = "#5c341c"; g.lineWidth = 2; g.beginPath(); g.moveTo(128 + i * 26, 480); g.lineTo(128 + i * 62, 578); g.stroke(); }
  fill(70, 60, 0, 300, "#ffcf8a90", "#ffcf8a00"); fill(128, 270, 150, 420, "#0a081800", "#0a0818d0");
  room = new THREE.CanvasTexture(c); room.colorSpace = THREE.SRGBColorSpace; return room;
}
interface Look { target: THREE.WebGLRenderTarget; scene: THREE.Scene; cam: THREE.PerspectiveCamera; ready: boolean }
const looks = new Set<Look>(), fresh = new Set<Look>();
/** Draws what is in the mirrors, before the picture itself. */
export function drawMirrors(r: THREE.WebGLRenderer, env: THREE.Texture | null): void {
  for (const l of fresh) { const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate; l.scene.environment = env; l.scene.environmentIntensity = 0.5; r.shadowMap.autoUpdate = false; r.setRenderTarget(l.target); r.render(l.scene, l.cam); r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; }
  fresh.clear();
}

// ---------------------------------------------------------------- the trophies

export function trophies({ still, live, c }: Build): Live {
  const wood = of(OAK, "wood"), dark = of("#5e3b22", "wood"), brass = of(BRASS, "metal"), felt = of("#7a2f3f", "felt"), own = of(c, "painted");
  // It fits in a corner: two backs of felt against the walls, and round shelves in front.
  const plan = (k: number) => { const q = new THREE.Shape(); q.moveTo(0, -0.5 * k).lineTo(0.46 * k, -0.04 * k).quadraticCurveTo(0.4 * k, 0.12 * k, 0, 0.13 * k).quadraticCurveTo(-0.4 * k, 0.12 * k, -0.46 * k, -0.04 * k).closePath(); return q; };
  const slab = (k: number, h: number, y: number, m: THREE.Material) => mesh(pad(plan(k), h, Math.min(0.02, h * 0.4), 2, 10), m, [0, y, 0], [Math.PI / 2, 0, 0]);
  const edge = (k: number, y: number, r: number, m: THREE.Material) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.44, -0.02], [-0.3, 0.085], [0, 0.125], [0.3, 0.085], [0.44, -0.02]].map(([x, z]) => new THREE.Vector3(x * k, y, z * k))), 24, r, 6), m);
  still.add(slab(1.06, 0.1, 0.1, dark), slab(1.08, 0.09, 1.99, wood), slab(0.86, 0.06, 2.05, own), edge(1.09, 1.945, 0.014, brass), edge(1.07, 0.05, 0.014, brass));
  for (const s of [-1, 1]) still.add(mesh(box(0.64, 1.86, 0.03, 0.01), felt, [s * 0.235, 1.0, -0.275], [0, s * Math.PI / 4, 0]), mesh(cyl(0.028, 0.034, 1.86, 14), wood, [s * 0.44, 1.0, -0.04]), mesh(ball(0.045, 12), brass, [s * 0.4, 2.08, -0.03]), ...[0.16, 0.64, 1.86].map((y) => mesh(ring(0.034, 0.009, 14), brass, [s * 0.44, y, -0.04], [Math.PI / 2, 0, 0])));
  for (const y of [0.62, 1.12, 1.58]) still.add(slab(0.97, 0.034, y + 0.017, wood), edge(0.975, y - 0.018, 0.009, glow("#ffdca0", 1.3)));
  still.add(mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 5), brass, [0, 2.12, 0.05], [-0.2, 0, Math.PI / 2]), mesh(ball(0.04, 5), glow("#ffd166", 1.2), [0, 2.12, 0.045], [0, 0, 0], [1, 1, 0.4]));
  for (const s of [-1, 1]) still.add(mesh(board(0.37, 0.42, 0.03, 0.012, 0.02), wood, [s * 0.2, 0.34, 0.045], [0, s * 0.27, 0]), mesh(board(0.26, 0.31, 0.012, 0.005, 0.02), own, [s * 0.205, 0.34, 0.066], [0, s * 0.27, 0]), mesh(ball(0.022, 10), brass, [s * 0.05, 0.36, 0.105]));
  const trophy = new Display("trophy", live, [0, 1.602, 0.025], 0.34);
  const shelf = new THREE.Group(); live.add(shelf);
  let key = "?";
  return {
    tick: (_dt, a) => {
      const featured = trophy.tick(war.home, a.t), next = war.wonKey + "/" + featured;
      if (key !== next) {
        key = next; for (const o of [...shelf.children]) release(o);
        const spot = (i: number): V3 => [((i % 4) - 1.5) * 0.2, [0.638, 1.138, 1.598][Math.floor(i / 4)], i % 4 === 0 || i % 4 === 3 ? -0.08 : 0.02];
        // Two places in the top row make room for the trophy the captain picked.
        const spaces = featured ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 11] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
        war.won.slice(-spaces.length).reverse().forEach((w, i) => { const g = medal(w, i); g.position.set(...spot(spaces[i])); shelf.add(g); });
        // What you do not have yet stands there as a shape of felt, with a card that says how to get it.
        const have = new Set(war.won.map((w) => (KINDS.some((q) => q[0] === w.what) ? w.what : "prize"))), free = [1, 6, 8, 3, 4, 10, 2, 7, 0, 5, 9, 11].filter((i) => spaces.indexOf(i) >= war.won.length);
        KINDS.filter(([what]) => !have.has(what)).forEach(([what, ...words], k) => {
          const i = free[k]; if (i === undefined) return; const g = medal({ what }, 0), p = spot(i); g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = GHOST(); }); g.userData.spin = false; g.position.set(p[0], p[1], p[2] - 0.05);
          const card = sign(0.17, 0.085, words, "#4a3420", "#fff4d6"); card.position.set(p[0], p[1] + 0.068, p[2] + 0.06); card.rotation.x = -0.32; shelf.add(g, card);
        });
      }
      shelf.children.forEach((o, i) => { if (o.userData.spin) o.rotation.y = Math.sin(a.t * 0.8 + i) * 0.5; });
    },
    react: (_n, _v, a) => { for (const [i, hz] of [523, 659, 784, 1047].entries()) setTimeout(() => a.note(hz, 0.16, "triangle"), i * 80); a.spray([0, 1.4, 0.3], 40, "#ffd166", { speed: 2.4, size: 0.07, life: 0.8, up: 2, gravity: 4 }); },
  };
}
/** What can stand there, and how you get it. */
const KINDS: [string, string, string][] = [["cup", "Win", "a war"], ["rocketcup", "Win the", "last battle"], ["colony", "Take", "a planet"], ["sign", "Pass", "a law"], ["prize", "Win a", "prize"]];
let ghost: THREE.Material | null = null; const GHOST = (): THREE.Material => (ghost ??= of("#4c1c28", "felt"));
/** Something small on a shelf for something that you won. */
function medal(w: { what: string }, i: number): THREE.Group {
  const gold = of("#ffc62e", "metal"), silver = of("#dfe5ee", "metal"), wood = of("#5e3b22", "wood"), g = new THREE.Group(), foot = () => mesh(box(0.13, 0.04, 0.13, 0.015), wood, [0, 0.02, 0]);
  if (w.what === "cup") g.add(foot(), mesh(new THREE.LatheGeometry([[0, 0], [0.045, 0], [0.015, 0.04], [0.015, 0.09], [0.06, 0.13], [0.085, 0.25], [0.075, 0.25], [0.05, 0.14], [0, 0.12]].map(([a, b]) => new THREE.Vector2(a, b)), 18), gold, [0, 0.04, 0]), ...[-1, 1].map((s) => mesh(ring(0.045, 0.01, 12), gold, [s * 0.085, 0.22, 0])));
  else if (w.what === "rocketcup") g.add(foot(), mesh(cyl(0.045, 0.045, 0.14, 14), silver, [0, 0.15, 0]), mesh(cone(0.045, 0.1, 14), of("#e2433f", "painted"), [0, 0.27, 0]), ...[0, 1, 2].map((k) => mesh(box(0.012, 0.09, 0.05, 0.004), of("#e2433f", "painted"), [Math.sin(k * 2.09) * 0.055, 0.1, Math.cos(k * 2.09) * 0.055], [0, k * 2.09, 0])));
  else if (w.what === "colony") g.add(foot(), mesh(cyl(0.007, 0.007, 0.1, 6), silver, [0, 0.08, 0]), mesh(ball(0.065, 16), of(["#5fae6a", "#c97a4a", "#5a8fd0", "#a06fc0"][i % 4], "felt"), [0, 0.17, 0]), mesh(ring(0.09, 0.008, 20), gold, [0, 0.17, 0], [1.2, 0.3, 0]));
  else if (w.what === "sign") g.add(foot(), mesh(cyl(0.035, 0.035, 0.17, 12), of("#fff4d6", "card"), [0, 0.12, 0], [0, 0, Math.PI / 2]), mesh(ring(0.037, 0.008, 12), of("#c0392b", "cloth"), [0, 0.12, 0], [0, Math.PI / 2, 0]));
  else g.add(mesh(cyl(0.06, 0.06, 0.012, 20), gold, [0, 0.1, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.044, 0.044, 0.016, 5), of(["#4cc9f0", "#ff5fa2", "#80ed99"][i % 3], "china"), [0, 0.1, 0], [Math.PI / 2, 0, 0]), mesh(box(0.035, 0.1, 0.006), of("#c0392b", "cloth"), [-0.015, 0.19, 0], [0, 0, 0.25]), mesh(box(0.035, 0.1, 0.006), of("#2f5fb0", "cloth"), [0.015, 0.19, 0], [0, 0, -0.25]));
  g.userData.spin = w.what === "cup" || w.what === "colony" || w.what === "rocketcup";
  const spin = g.userData.spin; fuse(g); g.userData.spin = spin;
  return g;
}
