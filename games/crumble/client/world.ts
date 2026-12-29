import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import { LOOKS, Lamps, type Look } from "../../../core/client/light.ts";
import { dice, trees, type TreeSpot } from "../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../core/client/shade.ts";
import { bevel, puck, surface } from "../../../core/client/surface.ts";
import { block } from "./arena.ts";
import type { Air, Theme } from "./themes.ts";

const QUAD = new THREE.PlaneGeometry(2, 2);
const OUT = "#include <tonemapping_fragment>\n#include <colorspace_fragment>";

/** Things that drift through the air around the camera: petals, snow, embers. One draw call, and they never run out. */
class Drift {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), n = software ? 40 : 190, rnd = dice(9); g.index = QUAD.index; g.setAttribute("position", QUAD.getAttribute("position"));
    g.setAttribute("at", new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, rnd), 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { time: clock, focus: { value: new THREE.Vector3() }, move: { value: new THREE.Vector4() }, color: { value: new THREE.Color() }, look: { value: new THREE.Vector4() } },
      vertexShader: `attribute vec4 at; uniform float time; uniform vec3 focus; uniform vec4 move, look; varying vec2 p; varying float a;
        void main() { p = position.xy; vec3 box = vec3(34., 15., 30.), q = at.xyz * box + move.xyz * time * (.6 + .8 * at.w) + vec3(sin(time * .9 + at.w * 40.), 0., cos(time * .7 + at.w * 60.)) * move.w;
          q = mod(q - focus + box * .5, box) - box * .5; a = smoothstep(.5, .38, abs(q.x) / box.x) * smoothstep(.5, .38, abs(q.z) / box.z) * smoothstep(.5, .3, abs(q.y) / box.y); q += focus; float s = look.x * (.5 + at.w); vec3 o;
          if (look.y > .5) { float u = time * (1. + at.w * 2.) + at.x * 40., v = time * 1.3 + at.z * 30.; o = vec3(p.x * cos(u), p.x * sin(u) * .7 + p.y * sin(v) * .5, p.y * cos(v) * .62) * s; gl_Position = projectionMatrix * viewMatrix * vec4(q + o, 1.); }
          else { vec4 m = viewMatrix * vec4(q, 1.); m.xy += p * s * (look.z > 0. ? .6 + .4 * sin(time * 6. + at.w * 80.) : 1.); gl_Position = projectionMatrix * m; } }`,
      fragmentShader: `uniform vec3 color; uniform vec4 look; varying vec2 p; varying float a; void main() { float r = length(p), k = look.y > .5 ? step(length(p * vec2(1., 1. + .5 * p.x)), .9) : pow(max(0., 1. - r), look.w); gl_FragColor = vec4(color * k * a, k * a * (1. - look.z));\n${OUT}\n}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  set(kind: Air, color: string): void {
    // Which way, how much it sways, its size, whether it is a leaf, whether it gives light, and how soft it is.
    const all: Record<Air, [number[], number[], number]> = { pollen: [[0.25, 0.12, 0.2, 0.6], [0.09, 0, 0.7, 1.6], 1], petals: [[1.3, -1, 0.7, 0.7], [0.12, 1, 0, 1], 1], snow: [[0.5, -1.5, 0.3, 0.5], [0.07, 0, 0, 0.7], 1], embers: [[0.4, 1.5, -0.3, 0.6], [0.09, 0, 1, 1.4], 3.4], sand: [[4.5, -0.1, 0.8, 0.3], [0.05, 0, 0.4, 1], 0.7], none: [[0, 0, 0, 0], [0, 0, 0, 1], 0] };
    const [move, look, power] = all[kind], u = this.mesh.material.uniforms;
    this.mesh.visible = kind !== "none"; u.move.value.fromArray(move); u.look.value.fromArray(look); u.color.value.set(color).multiplyScalar(power);
  }
}

/** Big soft clouds between the island and what is below it. They give depth when the view moves. */
function clouds(color: string, shade: string, r: number, n: number, y0: number, y1: number, seed = 5): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), rnd = dice(seed), at = new Float32Array(n * 4); g.index = QUAD.index; g.setAttribute("position", QUAD.getAttribute("position"));
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 * 2.618, d = r * (0.25 + 1.6 * Math.sqrt((i + 0.5) / n)); at.set([Math.cos(a) * d, y1 + (y0 - y1) * rnd() * Math.min(1, d / r), Math.sin(a) * d * 0.9, 4 + rnd() * 5.5], i * 4); }
  g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { time: clock, noise: noiseUniform, color: { value: new THREE.Color(color) }, shade: { value: new THREE.Color(shade) } },
    vertexShader: "attribute vec4 at; uniform float time; varying vec2 p; varying float s; void main() { p = position.xy; s = at.x * .13 + at.z * .07; vec3 q = at.xyz; q.x += sin(time * .05 + s) * 4.; vec4 m = viewMatrix * vec4(q, 1.); m.xy += p * vec2(1.6, .85) * at.w; gl_Position = projectionMatrix * m; m.z += at.w * .5; vec4 f = projectionMatrix * m; gl_Position.z = f.z / f.w * gl_Position.w; }",
    fragmentShader: `uniform sampler2D noise; uniform vec3 color, shade; uniform float time; varying vec2 p; varying float s; void main() { vec2 q = p * .13 + s + time * .002; float n = texture2D(noise, q).r * .6 + texture2D(noise, q * 2.7 + .4).g * .4, r = dot(p, p), body = 1. - r + (n - .5) * 1.3, a = smoothstep(.12, .8, body) * .82; float h = p.y * .55 + (n - .5) * 1.1; vec3 c = mix(shade, color, smoothstep(-.45, .5, h)); gl_FragColor = vec4(c * a, a);\n${OUT}\n}`,
  }));
  m.frustumCulled = false; m.renderOrder = -5;
  return m;
}

/** A sea of fire: dark crust that drifts, with bright cracks between. */
function fire(y: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(170, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { time: clock, noise: noiseUniform },
    vertexShader: "varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }",
    fragmentShader: `uniform sampler2D noise; uniform float time; varying vec3 w; vec4 nz(vec2 p) { return texture2D(noise, p); }
      void main() { vec2 q = w.xz + (nz(w.xz * .012 + time * .002).rg - .5) * 14.; q += vec2(time * .35, time * .2); float cell = nz(q * .022).a, two = nz(q * .06 + .3).a, n = nz(q * .08).b, big = nz(w.xz * .008 + time * .003).r;
        float far = smoothstep(26., 95., length(w.xz)), crack = smoothstep(.6, .9, cell + (n - .5) * .2) + smoothstep(.68, .95, two + (n - .5) * .3) * .4; crack *= .4 + .9 * big; float beat = .85 + .15 * sin(time * 1.2 + big * 20.);
        // Dark and deep red below the fight. The bright rivers are only far away, so that nothing here is brighter than somebody who falls.
        vec3 crust = mix(vec3(.022, .008, .014), vec3(.085, .016, .018), n) + vec3(.15, .014, .006) * smoothstep(.35, .75, cell); vec3 hot = mix(vec3(.42, .035, .01), vec3(.95, .2, .03), smoothstep(.35, 1.2, crack)) * (1. + 1.7 * far * far);
        vec3 c = mix(crust, hot * beat, clamp(crack, 0., 1.)); c = mix(c, vec3(.36, .055, .03), smoothstep(45., 135., length(w.xz)) * .8); gl_FragColor = vec4(c, 0.);\n${OUT}\n}` }));
  m.position.y = y; m.renderOrder = -8; return m;
}

/** Towers all around with lit windows, that come up from the street far below. */
function towers(r: number): THREE.InstancedMesh {
  const rnd = dice(31), spots: number[][] = [];
  for (let ring = 0; ring < 4; ring++) { const n = 9 + ring * 5, d = r + 9 + ring * 13; for (let i = 0; i < n; i++) { const a = ((i + rnd() * 0.5) / n) * 6.283 + ring; spots.push([Math.cos(a) * (d + rnd() * 5) * 1.15, -7 - rnd() * 14 - (Math.sin(a) > 0.2 ? 12 : 0) + ring * 1.5, Math.sin(a) * (d + rnd() * 5), 5 + rnd() * 5, 5 + rnd() * 5, rnd()]); } }
  const g = new THREE.BoxGeometry(1, 60, 1).translate(0, -30, 0), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { time: clock, noise: noiseUniform, haze: { value: new THREE.Color("#241848") } },
    vertexShader: "varying vec3 w, n; flat varying float s; void main() { vec4 p = instanceMatrix * vec4(position, 1.); w = p.xyz; n = normal; s = instanceMatrix[3].x + instanceMatrix[3].z; w.xz -= instanceMatrix[3].xz; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: `varying vec3 w, n; flat varying float s; uniform vec3 haze; uniform sampler2D noise; uniform float time; float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main() { vec3 c = mix(vec3(.075, .085, .2), vec3(.15, .1, .28), hash(vec2(s))); float top = -w.y;
        if (n.y > .5) { vec4 k = texture2D(noise, w.xz * .1 + s); c = c * (1. + .8 * k.r); vec2 f = abs(fract(w.xz * .5 + .5) - .5); c += vec3(.07) * step(.42, max(f.x, f.y)); c += vec3(1.1, .1, .1) * smoothstep(.35, .1, length(w.xz)) * (.4 + .6 * step(.5, fract(time * .5 + hash(vec2(s))))); }
        else { vec2 q = vec2(abs(n.x) > .5 ? w.z : w.x, w.y) / vec2(.8, 1.15), i = floor(q), f = fract(q); float on = step(.16, f.x) * step(f.x, .84) * step(.22, f.y) * step(f.y, .76), lit = step(.52, hash(i + floor(s))); c *= .8; c = mix(c, vec3(.03, .04, .1), on); c += mix(mix(vec3(1.2, .72, .3), vec3(.45, .85, 1.25), step(.7, hash(i + 5.))), vec3(1.3, .35, .95), step(.92, hash(i + 8.))) * on * lit * (.08 + .34 * hash(i + 2.)); }
        c = mix(c, haze, smoothstep(8., 46., top) * .85); gl_FragColor = vec4(c, 0.);\n${OUT}\n}` }), spots.length), o = new THREE.Object3D();
  spots.forEach(([x, y, z, w, d], i) => { o.position.set(x, y, z); o.scale.set(w, 1, d); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.frustumCulled = false; m.renderOrder = -7; return m;
}

/** Everything around the arena. */
export class World {
  readonly obj = new THREE.Group();
  readonly drift = new Drift();
  private place: THREE.Group | null = null; private free: (() => void)[] = []; private spin: THREE.Object3D[] = [];
  private mist: THREE.Object3D[] = [];
  constructor(scene: THREE.Scene) { this.obj.add(this.drift.mesh); scene.add(this.obj); }

  /** `r` is how far the arena reaches. */
  set(t: Theme, r: number): void {
    if (this.place) { this.obj.remove(this.place); this.place.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); }); for (const f of this.free) f(); }
    this.free = []; this.spin = []; this.mist = []; const g = (this.place = new THREE.Group()), look: Look = { ...LOOKS[t.mood], ...t.look };
    this.obj.add(g); this.drift.set(t.air, t.airColor);
    const own = (m: THREE.Mesh) => { g.add(m); this.free.push(() => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); return m; };
    if (t.id === "city") { own(towers(r)); this.city(g, r); return; }
    if (t.id === "lava") own(fire(t.sea));
    if (!software && t.id !== "lava") for (const [n, y0, y1, seed] of [[30, -24, -13, 5], [12, -13, -7.5, 8]] as const) this.mist.push(own(clouds(t.id === "ice" ? "#a8dcf4" : t.puff, t.id === "ice" ? "#2c6a9c" : look.low, r + 8, n, y0, y1, seed)));
    this.islets(g, t, r);
    ({ meadow: () => this.mill(g, r), blossom: () => this.gate(g, r), ice: () => this.spires(g, r), lava: () => this.volcano(g, r), ruins: () => this.temple(g, r) } as Record<string, () => void>)[t.id]?.();
  }

  /** Pieces of the same land that float around the arena, each with something on it. */
  private islets(g: THREE.Group, t: Theme, r: number): void {
    const rnd = dice(17), n = software ? 6 : 15, parts: THREE.BufferGeometry[] = [], spots: { x: number; y: number; z: number; r: number }[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.35, near = i % 2, d = r + (near ? 6.5 : 14) + rnd() * 5, size = near ? 1.6 + rnd() * 1.4 : 3 + rnd() * 2.6; spots.push({ x: Math.cos(a) * d * 1.18, y: t.id === "lava" ? t.sea + 2.5 + rnd() * 4 : -3.5 - rnd() * 7 - (near ? 0 : 3), z: Math.sin(a) * d, r: size }); }
    const all = this.stones(spots, t, parts); g.add(all);
    const on = (n2: number, size: number): TreeSpot[] => spots.flatMap((s) => Array.from({ length: Math.round(n2 * s.r * s.r * 0.22) }, () => { const a = rnd() * 6.283, d = s.r * 0.6 * Math.sqrt(rnd()); return { x: s.x + Math.cos(a) * d, y: s.y - 0.05, z: s.z + Math.sin(a) * d, size: size * (0.6 + rnd() * 0.5), turn: rnd() * 6.283 }; }));
    const add = (m: THREE.Object3D) => { m.traverse((o) => (o.castShadow = false)); g.add(m); this.free.push(() => m.userData.free?.()); };
    if (software) return;
    if (t.id === "meadow") { add(trees("round", on(1.1, 0.62), { dark: "#2f7a3a", light: "#8fd14f" }, 0.26, 3)); add(trees("bush", on(1, 0.7), { dark: "#35803c", light: "#9fdc5a", dots: "#ffd1e0" }, 0.26, 5)); }
    if (t.id === "blossom") add(trees("round", on(1.6, 0.66), { dark: "#d85f94", light: "#ffc2da", bark: "#5a3238", dots: "#ffffff" }, 0.26, 4));
    if (t.id === "ice") { add(trees("pine", on(1.2, 0.62), { dark: "#2a6a86", light: "#e6f6ff", bark: "#3b3550" }, 0.26, 6)); this.crystals(g, spots.map((s) => ({ x: s.x + s.r * 0.3, y: s.y, z: s.z, s: 0.7 + s.r * 0.22 }))); }
    if (t.id === "ruins") this.columns(g, spots);
  }
  private stones(spots: { x: number; y: number; z: number; r: number }[], t: Theme, parts: THREE.BufferGeometry[]): THREE.Mesh {
    const at: number[] = [], up: number[] = [], rgb: number[] = [], top = new THREE.Color(t.id === "meadow" ? "#6fae45" : t.id === "blossom" ? "#86b35a" : t.id === "ice" ? "#e8f6ff" : t.id === "lava" ? "#473a42" : "#dcb878"), c = new THREE.Color(), haze = new THREE.Color(t.look.haze ?? "#fff");
    spots.forEach((s, k) => {
      const b = block("hex", t, s.r, 13, 40 + k), p = b.attributes.position, q = b.attributes.normal, col = b.attributes.color, part = b.attributes.part, sink = 0.14;
      for (let i = 0; i < p.count; i++) { at.push(p.getX(i) + s.x, p.getY(i) * (p.getY(i) < -0.5 ? 0.62 : 1) + s.y, p.getZ(i) + s.z); up.push(q.getX(i), q.getY(i), q.getZ(i)); if (part.getX(i) > 0.5) c.copy(top); else c.fromBufferAttribute(col, i); c.lerp(haze, sink + Math.min(0.55, Math.max(0, -p.getY(i) * 0.045))); c.toArray(rgb, rgb.length); }
      parts.push(b); b.dispose();
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(at.length / 3), 1));
    const m = new THREE.Mesh(g, surface(t.id === "ice" ? "snow" : "dirt", { color: "#ffffff", second: "#d8d4d8", vertexColors: true, relief: 1.5 })); m.receiveShadow = true; m.frustumCulled = false; this.free.push(() => g.dispose());
    return m;
  }

  /** Builds something out of parts and joins them. */
  private build(g: THREE.Group, make: (add: (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn?: number, lean?: number) => THREE.Mesh) => void, at: [number, number, number], turn = 0, size = 1): THREE.Group {
    const o = new THREE.Group(); make((geo, m, x, y, z, a = 0, b = 0) => { const v = new THREE.Mesh(geo, m); v.position.set(x, y, z); v.rotation.set(0, a, b); o.add(v); return v; });
    this.free.push(fuse(o, () => true)); o.position.set(...at); o.rotation.y = turn; o.scale.setScalar(size); g.add(o); return o;
  }
  private crystals(g: THREE.Group, spots: { x: number; y: number; z: number; s: number }[]): void {
    const geo = new THREE.CylinderGeometry(0.0, 0.42, 1.2, 6).translate(0, 3.1, 0), body = new THREE.CylinderGeometry(0.42, 0.3, 2.5, 6).translate(0, 1.25, 0), mat = patch(new THREE.MeshStandardMaterial({ color: "#4f93bd", roughness: 0.12, metalness: 0.1, emissive: "#1f7fb8", emissiveIntensity: 0.42, flatShading: true }), { key: "crumble-crystal", head: "varying float vH_;", vertex: "vH_ = position.y;", light: "totalEmissiveRadiance *= .5 + vH_ * .45;" }), o = new THREE.Object3D();
    for (const shape of [geo, body]) { const m = new THREE.InstancedMesh(shape, mat, spots.length * 5), r2 = dice(3); let n = 0; for (const s of spots) for (let i = 0; i < 5; i++) { const a = i * 1.35 + r2(), k = i ? 0.35 + r2() * 0.45 : 1; o.position.set(s.x + (i ? Math.cos(a) * 0.55 * s.s : 0), s.y - 0.1, s.z + (i ? Math.sin(a) * 0.55 * s.s : 0)); o.rotation.set(i ? Math.sin(a) * 0.4 : 0, a, i ? -Math.cos(a) * 0.4 : 0.05); o.scale.setScalar(k * s.s); o.updateMatrix(); m.setMatrixAt(n++, o.matrix); } m.frustumCulled = false; g.add(m); }
    this.free.push(() => { geo.dispose(); body.dispose(); mat.dispose(); });
  }
  private columns(g: THREE.Group, spots: { x: number; y: number; z: number; r: number }[]): void {
    const stone = surface("plaster", { color: "#e9cf9c", second: "#c99a64", wear: 1 }), rnd = dice(12);
    this.build(g, (add) => { for (const s of spots) for (let i = 0; i < Math.round(s.r * 0.8); i++) { const a = i * 2.2 + rnd(), d = s.r * 0.45, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, h = 1 + rnd() * 2.6; add(bevel(1.1, 0.25, 1.1, 0.05), stone, x, s.y + 0.12, z); add(puck(0.4, h, 0.05, 12, 0.46), stone, x, s.y + 0.25 + h / 2, z); if (rnd() < 0.5) add(bevel(1.05, 0.25, 1.05, 0.06), stone, x, s.y + 0.37 + h, z); else add(puck(0.4, 0.9, 0.05, 12), stone, x + 0.9, s.y + 0.35, z + 0.4, rnd() * 3, 1.57); } }, [0, 0, 0]);
  }

  // ---- one thing for each place that you recognise it by

  private mill(g: THREE.Group, r: number): void {
    const wall = surface("plaster", { color: "#fff3dc", second: "#e2cfae" }), roof = surface("wood", { color: "#c9503f", second: "#a83a34", size: 0.3 }), wood = surface("wood", { color: "#8a5a38" }), at: [number, number, number] = [r * 0.42, -6.2, -r - 7.5];
    this.build(g, (add) => { add(block("hex", { rock: ["#6fb544", "#8a5a38", "#a58a70", "#6f6680"], id: "meadow" } as Theme, 4.6, 15, 77, "#6aa83f"), surface("dirt", { color: "#ffffff", vertexColors: true }), 0, 0, 0); add(puck(1.35, 4.6, 0.1, 10, 2), wall, 0, 2.3, 0); add(new THREE.ConeGeometry(1.75, 1.9, 10), roof, 0, 5.5, 0); add(bevel(0.8, 1.3, 0.2), wood, 0, 0.65, 1.95); for (const [x, y] of [[0.4, 2.6], [-0.5, 3.4]]) add(bevel(0.5, 0.6, 0.2), wood, x, y, 1.62); }, at, -0.15);
    const blades = new THREE.Group(), sail = surface("fabric", { color: "#fff8ea", own: true, side: THREE.DoubleSide, size: 0.2 });
    for (let i = 0; i < 4; i++) { const arm = new THREE.Group(), a = new THREE.Mesh(bevel(0.14, 3.6, 0.12), wood), b = new THREE.Mesh(bevel(0.85, 2.7, 0.04), sail); a.position.y = 1.8; b.position.set(0.48, 2.05, 0); arm.add(a, b); arm.rotation.z = (i / 4) * Math.PI * 2; blades.add(arm); }
    this.free.push(fuse(blades, () => true)); blades.position.set(at[0] - 0.3, at[1] + 4.7, at[2] + 2); blades.rotation.y = -0.15; g.add(blades); this.spin.push(blades);
  }
  private gate(g: THREE.Group, r: number): void {
    const red = surface("paint", { color: "#e23b35", second: "#a82228", wear: 0.8 }), dark = surface("paint", { color: "#3a2430" }), stone = surface("plaster", { color: "#cdbfc0" });
    this.build(g, (add) => { add(block("hex", { rock: ["#86b35a", "#7d4a3a", "#8f7c88", "#6a5a80"], id: "blossom" } as Theme, 5.4, 15, 78, "#7fa84e"), surface("dirt", { color: "#ffffff", vertexColors: true }), 0, 0, 0); for (const s of [-1, 1]) { add(puck(0.75, 0.6, 0.08, 16), stone, s * 2.6, 0.3, 0); add(puck(0.36, 6.4, 0.05, 16, 0.44), red, s * 2.6, 3.4, 0, 0, s * 0.03); } add(bevel(6.6, 0.42, 0.5, 0.06), red, 0, 5.1, 0); add(bevel(7.8, 0.5, 0.75, 0.08), red, 0, 6.55, 0); add(bevel(8.6, 0.3, 1, 0.08), dark, 0, 6.95, 0); add(bevel(0.6, 1, 0.4), dark, 0, 5.85, 0); for (const s of [-1, 1]) add(bevel(0.9, 0.3, 1, 0.08), dark, s * 4.5, 7.12, 0, 0, s * 0.4); }, [-r * 0.32, -6.4, -r - 7], 0.12);
    const lamps = new Lamps(8); for (const s of [-1, 1]) for (const k of [0, 1]) lamps.add({ x: -r * 0.32 + s * (1.3 + k * 1.3), y: -2.2, z: -r - 6.4, color: "#ffb060", size: 1.6, pool: 0, power: 1.1, flicker: 0.2 }); g.add(lamps.obj); this.free.push(() => lamps.dispose());
  }
  private spires(g: THREE.Group, r: number): void {
    const around = Array.from({ length: 6 }, (_, i) => { const a = -2.6 + i * 0.44; return { x: Math.cos(a) * (r + 10), y: -13 + (i % 3) * 2, z: Math.sin(a) * (r + 8), s: 3 + ((i * 7) % 3) * 0.9 }; }); this.crystals(g, around);
    const lamps = new Lamps(8); for (const s of around) lamps.add({ x: s.x, y: s.y + 4, z: s.z, color: "#58d8ff", size: 7, pool: 0, power: 0.55, flicker: 0.05 }); g.add(lamps.obj); this.free.push(() => lamps.dispose());
  }
  private volcano(g: THREE.Group, r: number): void {
    const rock = surface("dirt", { color: "#4a3a44", second: "#2e222c", relief: 2 }), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff7a22").multiplyScalar(1.7) }), rnd = dice(8);
    // Three streams run down from the rim: each finds its own way, gets wider and thinner, and cools on the way down.
    const slope = patch(new THREE.MeshStandardMaterial({ color: "#3c2e39", roughness: 0.95, flatShading: true }), { key: "crumble-slope", uniforms: { noise: noiseUniform, time: clock }, head: "varying vec3 vS_; uniform sampler2D noise; uniform float time;", vertex: "vS_ = position;",
      color: "vec4 sk = texture2D(noise, vS_.xz * .09); diffuseColor.rgb *= .6 + .8 * sk.g;",
      light: `{ float a = atan(vS_.z, vS_.x), down = clamp((11. - vS_.y) / 11., 0., 1.), r = length(vS_.xz), g = 0.; vec4 n = texture2D(noise, vec2(vS_.y * .05, .3)), m = texture2D(noise, vS_.xz * .16 + vec2(0., vS_.y * .1 + time * .012));
        vec3 at = vec3(.95, 1.62, 2.5), wide = vec3(.3, .62, .2), len = vec3(.72, 1.1, .5);
        for (int i = 0; i < 3; i++) { float k = float(i), bend = (texture2D(noise, vec2(vS_.y * .06 + k * .37, k * .21)).r - .5) * 1.5 * down, d = abs(a - at[i] - bend) * r, w = wide[i] * (.5 + 1.3 * m.g) * (.75 + .9 * down); g += smoothstep(w, w * .25, d) * smoothstep(len[i], len[i] - .35, down); }
        totalEmissiveRadiance += mix(vec3(.75, .05, .01), vec3(2.1, .75, .14), g * g * (1.15 - down * .75)) * min(1., g) * (.55 + .7 * m.r); }` }); this.free.push(() => { hot.dispose(); slope.dispose(); });
    this.build(g, (add) => { const c = new THREE.CylinderGeometry(3, 12, 11, 22, 5, true), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 7) * 0.06 + (rnd() - 0.5) * 0.05); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } c.computeVertexNormals(); add(c, slope, 0, 5.5, 0); add(new THREE.CircleGeometry(2.9, 20).rotateX(-Math.PI / 2), hot, 0, 10.4, 0); }, [-r * 0.5, -16, -r - 17], 0);
    // Pillars of black stone that stand in the fire.
    this.build(g, (add) => { for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, d = r + 4 + (i % 4) * 4.5 + rnd() * 2, n = 3 + (i % 3); for (let k = 0; k < n; k++) { const h = 3 + rnd() * 7; add(puck(0.75, h, 0.08, 6), rock, Math.cos(a) * d * 1.15 + (k % 2) * 1.3, -15 + h / 2, Math.sin(a) * d + Math.floor(k / 2) * 1.15); } } }, [0, 0, 0]);
    const lamps = new Lamps(6); lamps.add({ x: -r * 0.5, y: -4.5, z: -r - 16, color: "#ff7a2a", size: 13, pool: 0, power: 1.1, flicker: 0.25 }); g.add(lamps.obj); this.free.push(() => lamps.dispose());
  }
  private temple(g: THREE.Group, r: number): void {
    const stone = surface("bricks", { color: "#e9cf9c", second: "#cda26a", size: 0.9, wear: 1 }), gold = surface("paint", { color: "#2fa8a0", second: "#1f6f78", wear: 1 });
    this.build(g, (add) => { add(block("hex", { rock: ["#e2bd7e", "#c98a58", "#b06a4a", "#7e4a56"], id: "ruins" } as Theme, 6.4, 15, 79, "#d6ae6c"), surface("dirt", { color: "#ffffff", vertexColors: true }), 0, 0, 0); for (let i = 0; i < 5; i++) add(bevel(8 - i * 1.5, 1.05, 6.4 - i * 1.2, 0.07), stone, 0, 0.5 + i * 1.05, 0); add(bevel(2, 1.7, 1.6), stone, 0, 6.1, 0); add(bevel(2.5, 0.4, 2), gold, 0, 7.1, 0); add(bevel(1.5, 4.2, 0.6), gold, 0, 2.6, 2.7, 0, 0).rotation.x = -0.68; for (const s of [-1, 1]) add(puck(0.4, 3.2, 0.06, 12, 0.5), stone, s * 4.4, 1.6, 2.6); }, [r * 0.3, -7.5, -r - 8.5], -0.1);
  }
  private city(g: THREE.Group, r: number): void {
    // Signs on the towers around, in colours that light up the haze.
    const lamps = new Lamps(24), rnd = dice(5), frame = surface("metal", { color: "#262c4e" }), colors = ["#ff4fb0", "#3df0e0", "#ffb03a", "#8a6cff"];
    colors.forEach((c, k) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.7) }); this.free.push(() => m.dispose());
      this.build(g, (add) => { for (let i = 0; i < 3; i++) { const a = -2.9 + ((i * 4 + k) / 12) * 5.9, d = r + 7 + rnd() * 3, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d, y = -7 - rnd() * 4, w = 2.4 + rnd() * 2, h = 1.4 + rnd() * 1.6; add(bevel(w + 0.4, h + 0.4, 0.4), frame, x, y, z); for (let j = 0; j < 3; j++) add(bevel(w * (0.4 + rnd() * 0.5), 0.16, 0.12, 0.03), m, x - w * 0.1, y + h * 0.34 - j * h * 0.32, z + 0.24); for (const s of [-1, 1]) { add(bevel(0.1, h + 0.2, 0.1, 0.02), m, x + s * (w / 2 + 0.1), y, z + 0.24); add(bevel(w + 0.3, 0.1, 0.1, 0.02), m, x, y + s * (h / 2 + 0.05), z + 0.24); add(bevel(0.2, 5, 0.2), frame, x + s * w * 0.3, y - h / 2 - 2.4, z - 0.1); } lamps.add({ x, y, z: z + 0.6, color: c, size: 5, pool: 0, power: 0.7, flicker: 0.12 }); } }, [0, 0, 0]); });
    g.add(lamps.obj); this.free.push(() => lamps.dispose());
  }

  update(dt: number, x: number, z: number): void {
    this.drift.mesh.material.uniforms.focus.value.set(x, 4, z);
    for (const s of this.spin) s.rotation.z -= dt * 0.6;
  }
  /** Less in the air and in the sky, for slower devices. */
  fine(q: number): void { this.drift.mesh.geometry.instanceCount = q > 1 ? 60 : software ? 40 : 190; for (const m of this.mist.slice(1)) m.visible = q < 2; }
}
