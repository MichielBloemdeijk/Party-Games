import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { BAR, CLOSED, DEEP, DUCK, FOLDING, OPEN, RISING, SHUT, SOMEBODY, WARNING, chain, gripFor, lastDoor } from "../../rules/airlock.ts";
import { sizeOf } from "../../move.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { model } from "../models.ts";
import { G, drawn, mat, paint, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Crowd, Many, PLATES, Falls, bake, decal } from "./bits.ts";
import { Limbs } from "./grips.ts";
import { Signs } from "./signs.ts";

/** How high the hands are. */
const GRIP = 1.22;
const CREAM = "#efe4d0", ORANGE = "#f0762b", SLATE = "#52688a", TEAL = "#2f8f94", DARK = "#2b3550", STEEL = "#aebbd0", YELLOW = "#ffc531";
/** How high the door is, and the walls at the sides. */
const HIGH = 4.5, WALL = 2.7;

/** What the light in the room does: x = red alarm 0..1, y = how far the door is open, z = the last bar. */
const air = { value: new THREE.Vector4() }, room = { value: new THREE.Vector2(7.4, 5.8) };
/** Red light that turns around when the alarm goes, and the light of the planet when the door is open. */
const lit = <M extends THREE.Material>(m: M): M => patch(m, { key: "airlock-light", uniforms: { air, room, airTime: clock },
  head: "uniform vec4 air; uniform vec2 room; uniform float airTime; varying vec3 vAir;", vertex: "vAir = (modelMatrix * vec4(transformed, 1.)).xyz;",
  color: "diffuseColor.rgb *= (1. - .5 * air.x * (1. - .6 * air.z)) * (1. - air.z * (.82 - .72 * smoothstep(3.4, .6, length(vAir.xz - vec2(0., room.y * .3)))));",
  light: `float beam = 0.; for (int i = 0; i < 2; i++) { vec2 d = vAir.xz - vec2((float(i) * 2. - 1.) * room.x, -room.y); float a = atan(d.y, d.x) + (float(i) * 2. - 1.) * airTime * 4.2; beam += pow(.5 + .5 * cos(a), 9.) / (1. + length(d) * .09); }
    totalEmissiveRadiance += (vec3(1., .05, .03) * (.16 + beam * 1.5) * air.x + vec3(.16, .5, 1.) * air.y * exp(-(vAir.z + room.y) * .3) * .75) * (diffuseColor.rgb * .8 + .2);` });

/** The cargo room of a space station, with a very big door and a planet behind it. */
export class AirlockStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["space", { below: "stars", look: { key: "#fff0dc", power: 3.2, from: [-0.42, 1, 0.34], sky: "#bccaff", ground: "#7a6a88", fill: 1.2, edge: "#8fd0ff", edgePower: 1.6, aurora: 0, top: "#04061a", mid: "#0c1238", horizon: "#171b48", low: "#05071a" }, grade: { bloom: 0.42, glowFrom: 1.2, vignette: 0.28 } }];
  private doors: THREE.Group[] = []; private wheel!: THREE.Group;
  private strip = lit(new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#bfe6ff", emissiveIntensity: 1.5 }));
  private beacon = lit(new THREE.MeshStandardMaterial({ color: "#ff4a36", emissive: "#ff2a18", emissiveIntensity: 0.3, roughness: 0.3 }));
  private open = 0; private alarm = 0; private wind = 0; private turn = 0;
  private screens: { ctx: CanvasRenderingContext2D; map: THREE.CanvasTexture; said: string }[] = [];
  private streaks!: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private paper!: Many; private bits: { x: number; y: number; z: number; v: number; s: number }[] = [];
  private crew!: Crowd; private crewAt: [number, number, number][] = [];
  private grips = decal(16, `float r = length(p), a = atan(p.x, -p.y) / 6.2832 + .5, edge = smoothstep(.99, .95, r); float ring = line(r - .84, .1), on = step(a, k.x); vec3 g = mix(vec3(1., .16, .1), mix(vec3(1., .75, .15), vec3(.3, 1., .55), smoothstep(.45, .75, k.x)), smoothstep(.15, .4, k.x));
    float low = k.x < .3 ? .6 + .4 * sin(time * 11.) : 1.; o = vec4(mix(vec3(.05, .07, .13), g * (1.1 + low * .5), on), ring * edge * mix(.55, 1., on) * c.a);`);
  private shown = 0;
  private m = new THREE.Matrix4();
  private spot!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private signs = new Signs(); private dark = 0; private lastFor = 0;
  /** How far something that got stuck keeps the door open. */
  private wedge = 0; private last = false; private dt = 0.016;
  private planet!: THREE.Group; private ship!: THREE.Object3D;
  private cam = new THREE.Vector2(); private far = 20; private seen = false;
  private count = -1; private hush = 0; private shut = false;
  /** Is there wind? When the round is over the door shuts at once, so that whoever won stays inside. */
  private get windy(): boolean { const s = this.k.state(); return s.beat === OPEN && s.phase === "playing"; }

  build(): void {
    const root = this.root, X = this.k.state().r, Y = X * DEEP, free: (() => void)[] = [], own = <T extends { dispose(): void }>(g: T) => { free.push(() => g.dispose()); return g; };
    own(this.strip); own(this.beacon);
    air.value.set(0, 0, 0, 0); room.value.set(X, Y);
    const cream = lit(surface("paint", { color: CREAM, second: "#cdbb9d", wear: 0.7, rough: 0.5 })), orange = lit(surface("paint", { color: ORANGE, second: "#b9531a", wear: 0.8, rough: 0.45 })), slate = lit(surface("paint", { color: SLATE, second: "#3d4f70", wear: 0.9, rough: 0.4 })), teal = lit(surface("paint", { color: TEAL, second: "#1f6a72", wear: 0.7 })), dark = lit(surface("paint", { color: DARK, second: "#1d2540", rough: 0.6 })), steel = mat(STEEL, { metal: 0.55, rough: 0.3 });
    const map = drawn(this.k.mobile ? 1024 : 2048, (g, s) => floorArt(g, s, Y / X)), ground = lit(own(solid({ map, roughness: 0.42, metalness: 0.25 })));
    patch(ground, { key: "airlock-floor", uniforms: { grime: noiseUniform }, head: `uniform sampler2D grime; ${PLATES}`, color: "plateRough = .46; plates(vAir.xz + vec2(room.x + .45, room.y), (room.x * 2. + .9) / 9., diffuseColor.rgb, plateRough);", rough: "roughnessFactor = plateRough;",
      // The lamps along the walls shine back from the floor, and that light walks with you.
      light: "vec3 see = reflect(normalize(vAir - cameraPosition), normalize(vec3((texture2D(grime, vAir.xz * .9).rg - .5) * .09, 1.).xzy)); float side = see.x < 0. ? -1. : 1., far = (side * (room.x + .3) - vAir.x) / (side * max(.02, abs(see.x))), high = see.y * far; totalEmissiveRadiance += mix(vec3(.5, .78, 1.), vec3(1., .08, .04), air.x) * exp(-(high - 2.56) * (high - 2.56) * 3.3) * exp(-clamp(far, 0., 60.) * .16) * (1. - plateRough) * .8;" });
    free.push(() => map.dispose());
    const floor = new THREE.Mesh(G.plane, ground); floor.scale.set(X * 2 + 0.9, 1, Y * 2 + 1.2); floor.receiveShadow = true; root.add(floor);

    const hull = new THREE.Group(), W = X + 0.45, back = Y + 0.6, front = -Y - 0.6, long = back - front;
    // Below the floor, and the step at the front of the picture.
    put(hull, bevel(X * 2 + 13, 1.6, long, 0.12), dark, 0, -0.86, 0, 1, false);
    put(hull, bevel(X * 2 + 1.6, 0.42, 0.5, 0.08), orange, 0, 0.12, back + 0.2); put(hull, bevel(X * 2 + 13, 1.7, 0.7, 0.1), slate, 0, -0.95, back + 0.5);
    for (let i = -6; i <= 6; i++) put(hull, bevel(0.5, 1.5, 0.35, 0.06), i % 2 ? steel : dark, i * X * 0.27, -1, back + 0.95);
    // The walls at the sides: panels with windows, vents, lockers and pipes, and a gallery behind them.
    const n = Math.round(long / 2.1), wide = long / n, glass = mat("#7fd8ff", { glow: 0.5, rough: 0.15 }), port = own(new THREE.TorusGeometry(0.62, 0.13, 10, 28)), slat = bevel(0.12, 0.1, wide - 0.9, 0.03);
    for (const s of [-1, 1]) {
      const wall = new THREE.Group(); wall.position.x = s * W; wall.rotation.y = s < 0 ? 0 : Math.PI; hull.add(wall);
      const side = (z: number) => (s < 0 ? z : -z), p = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => put(wall, geo, m, x, y, side(z), 1, shadow);
      p(bevel(0.9, WALL, long, 0.08), dark, -0.5, WALL / 2, 0); p(bevel(0.34, 0.5, long, 0.1), orange, 0.05, 0.25, 0); p(bevel(1.5, 0.26, long + 0.1, 0.1), cream, -0.55, WALL + 0.1, 0); p(bevel(0.5, 0.14, long + 0.12, 0.05), orange, 0.02, WALL + 0.27, 0);
      p(bevel(0.1, 0.12, long - 0.5, 0.03), this.strip, 0.06, WALL - 0.14, 0, false);
      for (let i = 0; i < n; i++) {
        const z = front + (i + 0.5) * wide, kind = (i + (s > 0 ? 1 : 0)) % 4;
        p(bevel(0.18, 1.72, wide - 0.1, 0.08), kind === 2 ? teal : cream, 0, 1.4, z);
        if (kind === 0 || kind === 3) { const r = p(port, steel, 0.12, 1.45, z); r.rotation.y = Math.PI / 2; const d = p(G.disc, glass, 0.08, 1.45, z, false); d.rotation.z = Math.PI / 2; d.scale.set(0.58, 0.06, 0.58); }
        if (kind === 1) for (let k = 0; k < 6; k++) p(slat, dark, 0.1, 0.95 + k * 0.17, z);
        if (kind === 2) for (const k of [-1, 0, 1]) { p(bevel(0.12, 1.3, wide / 3 - 0.12, 0.05), cream, 0.08, 1.4, z + k * (wide / 3 - 0.03)); p(bevel(0.1, 0.24, 0.07, 0.02), orange, 0.17, 1.45, z + k * (wide / 3 - 0.03) + 0.12); }
      }
      for (const [x, y, r, m] of [[-0.95, WALL + 0.34, 0.13, steel], [-1.25, WALL + 0.32, 0.11, orange]] as const) { const t = p(G.tube, m, x, y, 0); t.rotation.x = Math.PI / 2; t.scale.set(r, long, r); }
      // The gallery, where people watch what goes out.
      p(bevel(4.6, 0.3, long, 0.05), slate, -3.4, WALL - 0.55, 0); p(bevel(0.12, 0.7, long - 0.3, 0.03), mat("#8fe6ff", { glow: 0.25, clear: 0.24 }), -1.35, WALL + 0.5, 0, false);
      for (let i = 0; i < 4; i++) { const z = front + (i + 0.55) * (long / 4); p(bevel(0.75, 0.8, 1.9, 0.08), cream, -2.05, WALL - 0.05, z); const c = p(bevel(0.6, 0.08, 1.7, 0.03), dark, -2.05, WALL + 0.42, z); c.rotation.z = -0.35; for (let k = -1; k <= 1; k++) { const d = p(bevel(0.36, 0.05, 0.42, 0.02), mat([["#5ef0c0", "#ffb03b", "#6fc8ff"], ["#ff6b6b", "#5ef0c0", "#ffd84a"]][i % 2][k + 1], { glow: 1.3 }), -2.02, WALL + 0.47, z + k * 0.54, false); d.rotation.z = -0.35; } this.crewAt.push([s * (W + 3.05 + (i % 2) * 0.35), WALL - 0.4, z + (i % 2 ? 0.45 : -0.35)]); if (i % 2) this.crewAt.push([s * (W + 3.5), WALL - 0.4, z - 0.6]); }
      p(bevel(0.6, 3.6, long, 0.1), cream, -5.4, WALL + 0.6, 0); for (let i = 0; i < n; i++) p(bevel(0.12, 1.5, wide - 0.5, 0.06), i % 3 === 1 ? teal : dark, -5.08, WALL + 0.7, front + (i + 0.5) * wide);
    }
    // The wall with the door.
    const edge = front - 0.75;
    for (const s of [-1, 1]) {
      put(hull, bevel(5.8, HIGH + 1.5, 1.5, 0.16), cream, s * (W + 2.75), (HIGH + 1.5) / 2 - 0.3, edge); put(hull, bevel(0.75, HIGH + 1.2, 1.9, 0.16), orange, s * (W + 0.18), (HIGH + 1.2) / 2 - 0.2, edge);
      put(hull, puck(0.42, 0.3, 0.06, 24), steel, s * (W + 0.18), HIGH + 1.15, edge + 0.2); put(hull, puck(0.34, 0.42, 0.12, 20), this.beacon, s * (W + 0.18), HIGH + 1.45, edge + 0.2, 1, false);
      for (let i = 0; i < 6; i++) put(hull, puck(0.1, 0.1, 0.03, 8), steel, s * (W + 0.18), 0.5 + i * 0.86, edge + 0.96).rotation.x = Math.PI / 2;
    }
    put(hull, bevel(X * 2 + 1.6, 1.15, 1.7, 0.16), orange, 0, HIGH + 0.72, edge); put(hull, bevel(X * 2 + 0.4, 0.62, 0.2, 0.08), cream, 0, HIGH + 0.76, edge + 0.84); put(hull, bevel(X * 2 + 1.1, 0.3, 1.9, 0.06), mat(DARK), 0, HIGH + 0.1, edge);
    for (let i = -4; i <= 4; i++) if (Math.abs(i) !== 2) put(hull, bevel(0.5, 0.2, 0.12, 0.04), this.strip, i * X * 0.21, HIGH + 0.76, edge + 0.96, 1, false);
    // The ledge outside, with lights, and arms with panels on them.
    const hazard = own(solid({ color: "#ffffff", roughness: 0.5, metalness: 0.2 })); lit(patch(hazard, { key: "airlock-hazard", head: "varying vec3 vLocal;", vertex: "vLocal = position;", color: "float w = step(.5, fract((vLocal.x + vLocal.y + vLocal.z) * .85)); diffuseColor.rgb = mix(vec3(.055, .06, .1), vec3(1., .52, .035), w);" }));
    put(hull, bevel(X * 2 + 0.8, 0.24, 0.9, 0.06), hazard, 0, -0.1, front - 0.75); put(hull, bevel(X * 2 + 3, 0.7, 2.6, 0.12), dark, 0, -0.5, front - 2.6); for (let i = -3; i <= 3; i++) put(hull, puck(0.13, 0.12, 0.03, 12), mat(i % 2 ? "#ff5a3a" : "#7fe0ff", { glow: 2 }), i * X * 0.3, -0.1, front - 3.6, 1, false);
    const solar = mat("#2a4fb8", { metal: 0.5, rough: 0.25 });
    for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * (X * 1.1 + 5), -6.4, front - 19); g.rotation.set(0.35, s * -0.35, s * 0.12); hull.add(g); put(g, G.tube, steel, 0, 0, 0, [0.22, 15, 0.22], false).rotation.z = Math.PI / 2; for (const k of [-1, 1]) for (let i = 0; i < 3; i++) put(g, bevel(2.1, 0.08, 4.4, 0.03), solar, s * (i * 2.25 - 1), 0, k * 2.6, 1, false); }
    root.add(bake(hull));

    // The two halves of the door.
    const lock = this.wheel = new THREE.Group();
    for (const s of [-1, 1]) {
      const d = new THREE.Group(), z = front - 0.62, w = X + 0.1, c = (s * w) / 2, ribs = 5;
      put(d, bevel(w, HIGH + 0.1, 0.42, 0.1), slate, c, HIGH / 2, z); for (let i = 0; i < 3; i++) put(d, bevel(w - 0.9, 1.12, 0.2, 0.12), cream, c + s * 0.3, 0.82 + i * 1.42, z + 0.24); put(d, bevel(w - 1.6, 0.34, 0.12, 0.06), teal, c + s * 0.4, 2.24, z + 0.36);
      for (let i = 0; i < ribs; i++) put(d, bevel(0.14, HIGH - 0.3, 0.26, 0.05), dark, s * (1 + ((w - 1.4) * i) / (ribs - 1)), HIGH / 2, z + 0.22);
      put(d, bevel(0.56, HIGH + 0.1, 0.62, 0.1), hazard, s * 0.29, HIGH / 2, z);
      // The timer travels with the door, where the gallery and side walls cannot hide it.
      const panel = Math.min(3, w * 0.55), x = c + s * 0.4;
      put(d, bevel(panel + 0.36, panel * 0.5 + 0.34, 0.18, 0.1), steel, x, HIGH / 2, z + 0.52);
      put(d, bevel(panel + 0.2, panel * 0.5 + 0.2, 0.12, 0.08), dark, x, HIGH / 2, z + 0.64);
      bake(d); this.doors.push(d); root.add(d);
      const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 128;
      const t = own(new THREE.CanvasTexture(canvas)); t.colorSpace = THREE.SRGBColorSpace;
      const face = new THREE.Mesh(own(new THREE.PlaneGeometry(panel, panel * 0.5)), own(new THREE.MeshBasicMaterial({ map: t })));
      face.position.set(x, HIGH / 2, z + 0.72); d.add(face);
      this.screens.push({ ctx: canvas.getContext("2d")!, map: t, said: "" });
    }
    put(lock, puck(1.02, 0.24, 0.08, 40), mat(DARK, { metal: 0.3 }), 0, 0, 0).rotation.x = Math.PI / 2; const ring = own(new THREE.TorusGeometry(0.8, 0.15, 12, 40)); put(lock, ring, orange, 0, 0, 0.22); for (let i = 0; i < 3; i++) { const o = put(lock, bevel(1.5, 0.19, 0.18, 0.06), orange, 0, 0, 0.2); o.rotation.z = (i * Math.PI) / 3; } put(lock, puck(0.3, 0.36, 0.08, 24), steel, 0, 0, 0.24).rotation.x = Math.PI / 2;
    bake(lock); lock.position.set(0, HIGH / 2, front - 0.12); root.add(lock);
    // Space.
    this.planet = new THREE.Group(); const sphere = own(new THREE.SphereGeometry(1, 96, 64)), sun = { value: new THREE.Vector3(-0.62, 0.7, 0.36).normalize() };
    const vert = "varying vec3 n, w, q; void main() { q = position; n = normalize(mat3(modelMatrix) * position); vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; gl_Position = projectionMatrix * viewMatrix * a; }";
    const ball = new THREE.Mesh(sphere, own(new THREE.ShaderMaterial({ uniforms: { noise: noiseUniform, time: clock, sun }, vertexShader: vert, fragmentShader: `varying vec3 n, w, q; uniform sampler2D noise; uniform float time; uniform vec3 sun;
      vec4 tri(vec3 p, vec3 k) { return texture2D(noise, p.yz) * k.x + texture2D(noise, p.zx) * k.y + texture2D(noise, p.xy) * k.z; }
      void main() { vec3 N = normalize(n), V = normalize(cameraPosition - w), k = pow(abs(q), vec3(4.)); k /= k.x + k.y + k.z; float c = cos(time * .006), s = sin(time * .006); vec3 p = vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
        vec4 a = tri(p * 1.1, k), b = tri(p * 3.7 + .3, k), d = tri(p * 11., k); float land = a.r * .62 + b.g * .28 + d.r * .1, h = smoothstep(.5, .54, land);
        vec3 sea = mix(vec3(.01, .1, .3), vec3(.02, .42, .55), smoothstep(.36, .5, land)), soil = mix(vec3(.05, .32, .1), mix(vec3(.62, .34, .1), vec3(.8, .7, .55), smoothstep(.62, .75, land)), smoothstep(.53, .64, land + (d.g - .5) * .12)); vec3 col = mix(sea, soil, h);
        vec3 u = p * 1.6 + vec3(time * .0018, 0., b.r * .16); float cl = tri(u, k).b * .6 + tri(u * 2.9, k).r * .3 + d.b * .12, cloud = smoothstep(.54, .7, cl), shade = tri(u + sun * .03, k).b * .6 + .4 * .5; col = mix(col, vec3(.95, .93, 1.) * (.62 + (cl - shade) * 1.6), cloud * .8);
        float day = dot(N, sun), li = smoothstep(-.12, .4, day); vec3 H = normalize(sun + V); float gl = pow(max(0., dot(N, H)), 60.) * (1. - h) * (1. - cloud); col = col * (li * .95 + .02) + vec3(1., .8, .5) * gl * .35;
        float e = 1. - max(0., dot(N, V)); col += vec3(.18, .55, 1.) * pow(e, 3.2) * 1.5 * smoothstep(-.3, .3, day); col += vec3(1., .72, .3) * step(.76, d.a) * h * (1. - li) * .5; gl_FragColor = vec4(col, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })));
    const halo = new THREE.Mesh(sphere, own(new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { sun }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: vert, fragmentShader: "varying vec3 n, w, q; uniform vec3 sun; void main() { vec3 V = normalize(cameraPosition - w); float e = max(0., dot(-normalize(n), V)); float k = pow(smoothstep(0., .42, e), 2.4); gl_FragColor = vec4(vec3(.2, .55, 1.) * k * 1.3 * smoothstep(-.4, .5, dot(normalize(n), sun)), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }))); halo.scale.setScalar(1.075);
    this.planet.add(ball, halo); root.add(this.planet);
    const boat = this.ship = new THREE.Group(); put(boat, G.ball, mat("#f4efe2"), 0, 0, 0, [1.6, 0.4, 0.5], false); put(boat, G.box, mat(ORANGE), -0.7, 0.1, 0, [0.8, 0.12, 2.2], false); put(boat, G.ball, mat("#7fe6ff", { glow: 3 }), -1.7, 0, 0, 0.32, false); bake(boat, false); root.add(boat);

    // Air that you can see.
    const count = this.k.mobile ? 70 : 150, sg = new THREE.InstancedBufferGeometry(), at = new Float32Array(count * 4); for (let i = 0; i < count; i++) for (let c = 0; c < 4; c++) at[i * 4 + c] = Math.abs(Math.sin(i * 12.9898 + c * 78.233) * 43758.5453) % 1;
    const strip: number[] = [], order: number[] = []; for (let i = 0; i <= 8; i++) { strip.push(-1, 0, i / 8, 1, 0, i / 8); if (i < 8) { const o = i * 2; order.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } sg.setAttribute("position", new THREE.Float32BufferAttribute(strip, 3)); sg.setIndex(order); sg.setAttribute("seed", new THREE.InstancedBufferAttribute(at, 4)); sg.instanceCount = count;
    this.streaks = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, power: { value: 0 }, room }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 seed; uniform float t, power; uniform vec2 room; varying vec2 u; varying float a; vec3 at(float k) { float z = mix(room.y + 1.5, -room.y - 16., k), o = max(0., -z - room.y) * .06; return vec3((seed.x * 2. - 1.) * (room.x * mix(.98, .72, smoothstep(room.y, -room.y, z)) + o * 7.) + sin(z * .55 + seed.w * 20. + t * 2.) * .5, .15 + seed.y * 3.1 + sin(z * .6 + seed.z * 20. + t * 3.) * .35 + (seed.y - .4) * o * 5., z); }
        void main() { float k = fract(seed.z + t * (.7 + seed.w * .6)), k2 = k * k * .55 + k * .45, l = (.07 + .2 * seed.w * seed.w) * (.5 + k); u = position.xz; a = power * smoothstep(0., .12, k) * smoothstep(1., .7, k) * (.75 - .4 * seed.w); vec4 A = viewMatrix * vec4(at(k2 + l * position.z), 1.), B = viewMatrix * vec4(at(k2 + l * position.z + .02), 1.); vec2 d = normalize(B.xy - A.xy + .0001); vec4 m = A; m.xy += vec2(-d.y, d.x) * position.x * (.014 + .05 * seed.w * seed.w * seed.y); gl_Position = projectionMatrix * m; }`,
      fragmentShader: "varying vec2 u; varying float a; void main() { float k = (1. - u.x * u.x) * smoothstep(0., .75, u.y) * smoothstep(1., .85, u.y) * a; gl_FragColor = vec4(vec3(.82, .94, 1.) * k * .95, k * .5);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    this.streaks.frustumCulled = false; this.streaks.renderOrder = 7; free.push(() => { sg.dispose(); this.streaks.material.dispose(); }); root.add(this.streaks);
    // Papers, cups and screws.
    const sheet = own(new THREE.BoxGeometry(0.34, 0.015, 0.26)); this.paper = new Many(sheet, own(solid({ color: "#ffffff", roughness: 0.7 })), this.k.mobile ? 16 : 34); this.paper.mesh.receiveShadow = false; const tones = ["#fff6e0", "#fff6e0", "#ffd27a", "#8fd8ff", "#ff9a7a"].map((c) => new THREE.Color(c)); for (let i = 0; i < this.paper.mesh.count; i++) { this.paper.mesh.setColorAt(i, tones[i % 5]); this.bits.push({ x: 0, y: 0, z: 0, v: 0, s: i }); this.lay(this.bits[i], i); } root.add(this.paper.mesh);
    // The crew behind the glass.
    this.crew = new Crowd(this.crewAt.map(([x, y, z], i) => ({ x, y, z, color: [ORANGE, "#f4efe2", TEAL, "#ffc93c"][i % 4] })), "crew", 1.35); root.add(this.crew.obj);
    // Light on the last bar.
    const beam = own(new THREE.CylinderGeometry(0.25, 1.5, 7, 40, 1, true)); this.spot = new THREE.Mesh(beam, own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { power: { value: 0 }, time: clock, noise: noiseUniform }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "varying vec3 n, v, q; varying float up; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -m.xyz; q = position; up = uv.y; gl_Position = projectionMatrix * m; }",
      // Soft at the sides, thinner towards the floor, with dust that sinks through it.
      fragmentShader: `varying vec3 n, v, q; varying float up; uniform float power, time; uniform sampler2D noise; void main() { float e = pow(abs(dot(normalize(n), normalize(v))), 2.2), fall = smoothstep(0., .45, up) * (.35 + .65 * up) * smoothstep(1., .9, up); vec2 w = vec2(atan(q.x, q.z) * .32, q.y * .16);
        float haze = .55 + .9 * texture2D(noise, w * .8 + vec2(time * .012, time * .03)).r, mote = smoothstep(.8, .86, texture2D(noise, w * 2.6 + vec2(time * .02, time * .05)).g) * smoothstep(.05, .3, up); gl_FragColor = vec4(vec3(1., .86, .56) * (e * fall * haze * .13 + e * mote * .16) * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))); this.spot.position.y = 3.5; this.spot.visible = false; root.add(this.spot);
    const lamps = new Lamps(24); lamps.obj.userData.free = () => lamps.dispose(); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) lamps.add({ x: s * (X - 0.4), y: WALL, z: (i - 1) * Y * 0.75, color: "#a8dcff", size: 0, pool: 3.4, power: 0.16 }); for (let i = 0; i < 4; i++) lamps.add({ x: s * (W + 2), y: WALL + 0.6, z: front + (i + 0.55) * (long / 4), color: i % 2 ? "#ffb25a" : "#5ee6d0", size: 1.6, pool: 2.2, floor: WALL - 0.4, power: 0.4 }); } root.add(lamps.obj);
    root.add(this.grips.mesh);
    root.userData.free = () => free.forEach((f) => f());
    floor.userData.free = () => free.splice(0).forEach((f) => f());
  }
  private lay(j: AirlockStage["bits"][number], i: number): void { const X = this.k.state().r, h = (k: number) => Math.abs(Math.sin(i * 57.3 + k * 91.7 + Math.floor(this.time) * 3.3) * 43758.5) % 1; j.x = (h(1) * 2 - 1) * X * 0.96; j.z = (h(2) * 2 - 1) * X * DEEP * 0.95; j.y = 0.03; j.v = 0; }

  override thing(t: Thing): THREE.Object3D {
    if (t.kind === "junk") return this.junk(t);
    // A post with a wide grip on top, that turns to whoever hangs on it.
    const g = new THREE.Group(), turn = new THREE.Group(), pole = new THREE.Group(), post = new THREE.Group(), light = new THREE.MeshStandardMaterial({ color: "#7dffb0", emissive: "#3dff8a", emissiveIntensity: 1.6, roughness: 0.4 }), steel = mat(STEEL, { metal: 0.6, rough: 0.25 });
    put(post, puck(0.5, 0.14, 0.05, 28), mat(DARK, { metal: 0.3 }), 0, 0.07, 0); put(post, puck(0.36, 0.2, 0.06, 24), steel, 0, 0.16, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; put(post, puck(0.06, 0.08, 0.02, 6), steel, Math.cos(a) * 0.42, 0.17, Math.sin(a) * 0.42); } bake(post);
    for (let i = 0; i < 4; i++) put(pole, puck(0.12, 0.25, 0.025, 18), mat(i % 2 ? "#f8efdd" : ORANGE, { rough: 0.4 }), 0, 0.33 + i * 0.24, 0);
    put(pole, puck(0.17, 0.12, 0.04, 18), steel, 0, GRIP - 0.1, 0); const cross = put(pole, puck(0.075, 1.02, 0.03, 14), steel, 0, GRIP, 0); cross.rotation.z = Math.PI / 2; for (const k of [-1, 1]) { put(pole, G.ball, steel, k * 0.52, GRIP, 0, 0.105); }
    bake(pole); for (const k of [-1, 1]) { const o = put(pole, puck(0.1, 0.27, 0.04, 16), light, k * 0.32, GRIP, 0, 1, false); o.rotation.z = Math.PI / 2; } const ring = new THREE.Mesh(G.flat, paint("#7dffb0", 0.8)); ring.position.y = 0.05; ring.scale.setScalar(0.85);
    const ends = [-1, 1].map((k) => { const o = new THREE.Object3D(); o.position.set(k * 0.32, GRIP, 0); pole.add(o); return o; });
    turn.add(pole); g.add(post, turn, ring); Object.assign(g.userData, { ring, turn, pole, light, ends, free: () => { light.dispose(); ring.material.dispose(); this.grab.delete(this.keyOf(t)); } }); this.grab.set(this.keyOf(t), ends);
    return g;
  }
  /** The two ends of each grip, by the name of its bar. */
  private grab = new Map<string, THREE.Object3D[]>();
  private keyOf(t: Thing): string { for (const [k, v] of this.k.state().things) if (v === t) return k; return ""; }
  private junk(t: Thing): THREE.Group {
    const g = new THREE.Group(), o = new THREE.Group(), k = t.r / 0.5, steel = mat(STEEL, { metal: 0.5, rough: 0.35 });
    if (t.n === DUCK) { if (!model(o, "duck", [], 0, -0.9, 0, t.r * 4.2)) { put(o, G.ball, mat("#ffd23a"), 0, 0, 0, t.r); put(o, G.ball, mat("#ffd23a"), 0.6, 1, 0, t.r * 0.6); } }
    else if (t.n === 0) { if (!model(o, "parcel", [], 0, -0.4, 0, 1.9 * k)) put(o, bevel(0.85, 0.7, 0.7), mat("#c99b62")); }
    else if (t.n === 1) { put(o, puck(0.3, 0.85, 0.09, 20), mat("#ef4a3c", { rough: 0.35 })); put(o, puck(0.15, 0.25, 0.04, 14), mat(DARK), 0, 0.52, 0); put(o, bevel(0.5, 0.1, 0.12, 0.03), mat(DARK), 0.14, 0.66, 0); put(o, puck(0.31, 0.2, 0.02, 20), mat("#fff2dc"), 0, 0.05, 0); }
    else if (t.n === 2) { put(o, bevel(0.9, 0.5, 0.5, 0.07), mat("#3f8fe0", { rough: 0.4 })); put(o, bevel(0.94, 0.12, 0.54, 0.04), steel, 0, 0.1, 0); put(o, bevel(0.5, 0.09, 0.1, 0.03), mat(DARK), 0, 0.42, 0); for (const s of [-1, 1]) put(o, bevel(0.09, 0.2, 0.1, 0.03), mat(DARK), s * 0.22, 0.33, 0); }
    else if (t.n === 3) { put(o, puck(0.42, 0.14, 0.06, 24), mat(TEAL), 0, 0, 0); put(o, bevel(0.7, 0.75, 0.13, 0.06), mat(TEAL), 0, 0.5, -0.36); put(o, G.tube, steel, 0, -0.3, 0, [0.06, 0.5, 0.06]); for (let i = 0; i < 5; i++) { const a = i * 1.257; put(o, bevel(0.42, 0.07, 0.09, 0.02), mat(DARK), Math.cos(a) * 0.2, -0.55, Math.sin(a) * 0.2).rotation.y = -a; } }
    else if (t.n === 4) { put(o, G.ball, mat("#fff6e6", { rough: 0.3 }), 0, 0, 0, 0.46); put(o, G.ball, mat("#2a6fd8", { metal: 0.4, rough: 0.12 }), 0.13, 0.02, 0, [0.38, 0.3, 0.36]); put(o, G.ring, mat(ORANGE), 0, -0.36, 0, [0.33, 0.6, 0.33]); }
    else if (!model(o, "can", [], 0, -0.4, 0, 3.2 * k)) put(o, puck(0.3, 0.8, 0.05), mat("#ff6b5a"));
    if (t.n !== DUCK && t.n !== 0 && t.n !== 5) o.scale.setScalar(k);
    g.add(o);
    // Where it is going to come: arrows on the floor.
    const s = this.k.state(), len = s.r * DEEP * 2 + 1.4, lane = new THREE.Mesh(G.plane, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, on: { value: 0 }, size: { value: new THREE.Vector2(t.r * 2.1, len) } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: `varying vec2 u; uniform float time, on; uniform vec2 size; void main() { vec2 q = (u - vec2(.5, 0.)) * size; float a = fract((q.y + abs(q.x) * .9) * .62 - time * 2.6), v = smoothstep(.42, .48, a) * smoothstep(1., .94, a), e = smoothstep(size.x * .5, size.x * .5 - .08, abs(q.x)), side = smoothstep(size.x * .5 - .14, size.x * .5 - .08, abs(q.x)); float k = e * max(v * .85, side) * on * smoothstep(0., .12, u.y) + e * .16 * on; gl_FragColor = vec4(mix(vec3(1., .1, .06), vec3(1., .6, .1), v * .5) * 1.7, k * .85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    lane.scale.set(t.r * 2.1, 1, len); lane.position.set(t.x, 0.045, 0); lane.renderOrder = 1; this.root.add(lane);
    g.userData = { o, lane, free: () => { (lane.material as THREE.Material).dispose(); lane.removeFromParent(); }, spin: t.n * 1.7 + 1, age: 0 };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const s = this.k.state(), u = o.userData;
    if (t.kind === "junk" && (t.owner === SHUT || s.phase === "results")) { this.settle(t, o, dt); return; }
    if (t.kind === "junk") {
      u.age += dt; const fly = t.v <= 0, on = (u.lane as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms.on, big = t.n === DUCK;
      on.value += ((s.phase === "playing" && t.y > -s.r * DEEP * 0.4 ? 1 : 0) - on.value) * Math.min(1, dt * 14); o.visible = fly;
      const i = u.o as THREE.Object3D, w = u.age * (big ? 2.2 : 7); i.position.y = big ? 1 + Math.sin(u.age * 6) * 0.15 : 0.35 + Math.sin(u.age * 9 + u.spin) * 0.15; i.rotation.set(w * Math.sin(u.spin), w * (big ? 0.6 : 0.4), w * Math.cos(u.spin) * (big ? 0.35 : 1));
      if (fly) this.crew.duck(t.x || 1, t.y, 1.7);
      if (fly && Math.random() < dt * 40) this.k.fx.burst(t.x + (Math.random() - 0.5) * t.r * 2, 0.2 + Math.random() * t.r * 1.6, t.y + t.r, 1, "#e8f6ff", { a: Math.PI / 2, cone: 0.2, speed: 1, up: 0, size: 0.1, life: 0.3, gravity: 0 });
      return;
    }
    // Bars that nobody needs any more sink into the floor. The last one comes up through it.
    u.age = (u.age ?? 0) + dt; const long = this.k.content().airlock.main.lastRise; u.sunk = t.n === FOLDING ? Math.min(1, (u.sunk ?? 0) + dt / 0.6) : t.n === RISING ? 1 - Math.min(1, Math.max(0, (u.age - long * 0.45) / (long * 0.55))) : Math.max(0, (u.sunk ?? 0) - dt * 12);
    o.position.y = -1.75 * u.sunk * u.sunk * (t.n === FOLDING ? 1 : 0.6 + 0.4 * u.sunk); o.visible = u.sunk < 0.99; if (u.sunk > 0.05 && u.sunk < 0.95 && Math.random() < dt * 26) this.k.fx.smoke(t.x + (Math.random() - 0.5) * 0.7, 0.1, t.y + (Math.random() - 0.5) * 0.7, 1, "#e6f0ff", { speed: 1.4, up: 1, size: 0.4, life: 0.5, alpha: 0.5 });
    const free = !t.owner && !t.n, light = u.light as THREE.MeshStandardMaterial, ring = u.ring as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, blink = (s.beat === WARNING || (s.beat === OPEN && lastDoor(s))) && free, k = blink ? 0.5 + 0.5 * Math.sin(this.time * 11) : 1;
    light.color.set(free ? "#7dffb0" : this.k.color(t.owner)); light.emissive.copy(light.color); light.emissiveIntensity = free ? 1 + k * 1.6 : 0.5;
    ring.visible = free; ring.material.opacity = blink ? 0.4 + 0.6 * k : 0.45; ring.scale.setScalar(blink ? 0.85 + (1 - k) * 0.35 : 0.85);
    const pull = this.wind * (free ? 0.04 : 0.2) + (this.wind ? Math.sin(this.time * 41 + t.x * 3) * 0.02 : 0);
    const a = t.owner ? this.k.actor(t.owner) : undefined, turn = u.turn as THREE.Object3D, to = a ? Math.PI / 2 - Math.atan2(a.y - t.y, a.x - t.x) - Math.PI : 0; turn.rotation.y += Math.atan2(Math.sin(to - turn.rotation.y), Math.cos(to - turn.rotation.y)) * Math.min(1, dt * 12); (u.pole as THREE.Object3D).rotation.x = -pull;
  }

  /**
   * The door shuts while something still flies. Past the middle it just makes it. The rest falls, bounces and lies still.
   * Only the big one is too late and gets stuck between the doors, until it pops out.
   */
  private settle(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData, i = u.o as THREE.Object3D, X = this.k.state().r, Y = X * DEEP, big = t.n === DUCK, F = this.k.fx; (u.lane as THREE.Object3D).visible = false;
    if (!u.loose) { if (t.v > 0 && t.owner !== SHUT) { o.visible = false; return; } if (u.age < 0.02 || !o.visible) { o.visible = false; u.loose = { gone: true }; return; } u.loose = { x: o.position.x, y: i.position.y, z: o.position.z, vy: 2, vx: (Math.random() - 0.5) * 3, vz: -(t.a || 6) * 0.45, t: 0, out: o.position.z < (big ? Y * 0.45 : 0), spin: big ? 2 : 7, honked: 0 }; }
    const f = u.loose; if (f.gone) { o.visible = false; return; } f.t += dt;
    if (f.out && !big) { f.z -= 27 * dt; if (f.z < -Y - 26) f.gone = true; i.rotation.x += dt * 9; }
    else if (f.out) {
      const at = -Y - 1.15, near = 1 - Math.exp(-13 * dt);
      if (f.t < 1.15) {
        // Stuck: flat between the doors, with its head to us, and wriggling.
        f.x += (0 - f.x) * near; f.z += (at + 0.35 - f.z) * near; f.y += (1.35 - f.y) * near; const k = Math.min(1, Math.max(0, (f.t - 0.16) * 6)), w = Math.sin(f.t * 34) * 0.1 * k; this.wedge = 0.075 + 0.02 * Math.sin(f.t * 34) * k;
        i.rotation.set(-0.15 + w, w * 1.5, w); i.scale.set(1 - 0.52 * k, 1 + 0.3 * k, 1 + 0.12 * k);
        if (!f.honked && f.t > 0.18) { f.honked = 1; sound("honk", 1, 1.7); play("wall", 1, 0.7); F.shake(0.3); F.burst(0, 1.6, at + 1, 14, "#ffd23a", { speed: 5, up: 5, size: 0.2, life: 0.9 }); }
      } else {
        if (f.honked < 2) { f.honked = 2; this.wedge = 0; sound("plop", 1, 0.7); sound("honk", 0.8, 2.2); play("boom", 0.8, 1.2); F.shake(0.4); F.burst(0, 1.5, at + 0.6, 18, "#ffd23a", { a: Math.PI / 2, cone: 1.3, speed: 6, up: 4, size: 0.2, life: 1 }); for (let n = 0; n < 5; n++) F.smoke((n - 2) * 0.4, 1, at + 0.6, 1, "#eef6ff", { speed: 3, up: 2, size: 0.8, life: 0.6 }); }
        f.z -= 30 * dt; i.scale.setScalar(1); i.rotation.x += dt * 8; if (f.t > 1.25) f.gone = true;
      }
    } else {
      const low = big ? t.r * 0.62 : t.r * 0.72; f.vy -= 21 * dt; f.y += f.vy * dt; f.x = Math.max(t.r - X, Math.min(X - t.r, f.x + f.vx * dt)); f.z = Math.max(-Y + t.r, f.z + f.vz * dt);
      if (f.y < low) { f.y = low; if (f.vy < -2) { play("wall", Math.min(0.5, -f.vy * 0.05), 1.3); if (big) sound("honk", 0.4, 1.8); F.dust(f.x, f.z, 2, { speed: 2, size: 0.4 }); } f.vy = f.vy < -1.6 ? -f.vy * 0.42 : 0; f.vx *= 0.6; f.vz *= 0.6; f.spin *= 0.5; }
      if (f.vy === 0 && f.y <= low) { f.vx *= Math.exp(-5 * dt); f.vz *= Math.exp(-5 * dt); f.spin *= Math.exp(-6 * dt); if (big) { i.rotation.x *= Math.exp(-6 * dt); i.rotation.z *= Math.exp(-6 * dt); } }
      i.rotation.x += f.spin * dt; i.rotation.y += f.spin * 0.4 * dt; if (t.owner === SHUT && t.v < 0.25) o.scale.setScalar(Math.max(0.01, t.v * 4));
    }
    o.visible = !f.gone; o.position.set(f.x, 0, f.z); i.position.y = f.y;
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const windy = this.windy, own = a.own, loose = windy && !p.tag && !p.shield && this.wind > 0.4;
    // How fast the wind takes somebody along: past a point nobody walks any more.
    own.vy = (own.vy ?? 0) + (Math.max(-20, Math.min(20, (a.y - (own.wasY ?? a.y)) / Math.max(dt, 1e-3))) - (own.vy ?? 0)) * Math.min(1, dt * 12); own.wasY = a.y;
    own.air = (own.air ?? 0) + ((windy && p.tag ? 1 : 0) - (own.air ?? 0)) * Math.min(1, dt * 8); own.kick = Math.max(0, (own.kick ?? 0) - dt * 3.4); own.held = (own.held ?? 0) + ((p.tag ? 1 : 0) - (own.held ?? 0)) * Math.min(1, dt * 14);
    own.slide = (own.slide ?? 0) + ((loose && own.vy < -2.2 ? 1 : 0) - (own.slide ?? 0)) * Math.min(1, dt * 9); own.weak = (own.weak ?? 0) + ((p.tag && windy && p.meter < 0.3 ? 1 : 0) - (own.weak ?? 0)) * Math.min(1, dt * 7);
    own.tag = p.tag; own.hold = p.hold; own.done = 0; own.head = undefined;
    const flap = own.flap = Math.sin(this.time * 11 + a.x * 3) * 0.05 + Math.sin(this.time * 23 + a.x * 2) * 0.03 + own.weak * Math.sin(this.time * 47) * 0.05;
    if (p.tag && windy) {
      // Flat in the wind. update() puts the hands on what they hold.
      pose.body = "stand"; pose.speed = 0; pose.arms = "hold"; pose.lean = own.air * 1.78 + flap; pose.spin = flap * 0.8 + own.weak * 0.16 * (a.id.charCodeAt(a.id.length - 1) % 2 ? 1 : -1);
      if (p.meter < 0.3) { pose.flash = Math.max(pose.flash, 0.16 + 0.16 * Math.sin(this.time * 12)); if (Math.random() < dt * 12 && own.face) this.k.fx.burst(own.face.x, own.face.y + 0.2, own.face.z, 1, "#9fe6ff", { a: -Math.PI / 2, cone: 0.7, speed: 6, up: 2.5, size: 0.13, life: 0.45 }); }
    } else if (p.tag) { pose.arms = "hold"; pose.lean = 0.1 + own.air * 1.3; pose.speed = 0; }
    else if (own.slide > 0.03) {
      // On the belly, with the nails in the floor.
      pose.aim = Math.PI / 2 + Math.sin(this.time * 9 + a.x) * 0.2; pose.body = "stand"; pose.speed = 0; pose.arms = "hold"; pose.lean = own.slide * 1.5;
      if (Math.random() < dt * 30) for (const k of [-0.3, 0.3]) this.k.fx.sparks(a.x + k, 0.06, a.y + 1.15, 1, "#ffd98a", { a: Math.PI / 2, cone: 0.5, speed: 3, up: 1.5 });
    } else if (loose) { pose.lean = -0.55 * Math.sin(-a.aim) * this.wind; pose.speed = Math.max(pose.speed, 6); if (Math.random() < dt * 14) this.k.fx.dust(a.x, a.y, 1, { a: -Math.PI / 2, cone: 0.4, speed: 6 }); }
    if (own.kick > 0 && !(p.tag && windy)) { pose.lean = (pose.lean ?? 0) - Math.sin(own.kick * Math.PI) * 0.8; pose.body = "fall"; }
    const i = this.shown; if (i < 16 && (p.tag || p.meter < 0.985)) { this.shown++; this.grips.mesh.setMatrixAt(i, this.m.makeScale(0.82, 1, 0.82).setPosition(a.x, 0.05, a.y)); this.grips.look.setXYZW(i, p.meter, 0, 0, 0); this.grips.tint.setXYZW(i, 1, 1, 1, 1); }
  }
  override away(a: Actor): void { const own = a.own; own.air = own.slide = own.held = own.tag = 0; own.head = undefined; (own.limbs as Limbs | undefined)?.rest(); }

  /** Everybody holds what they hold: first who has a bar, then who hangs on to them, and so on. */
  private hang(): void {
    const s = this.k.state(); let more = true;
    for (const [id] of s.players) { const a = this.k.actor(id); if (a && !a.alive) a.own.done = 2; }
    for (let round = 0; more && round < 14; round++) {
      more = false;
      for (const [id, p] of s.players) {
        const a = this.k.actor(id), own = a?.own; if (!a || !p.alive || own!.done) continue;
        const from = own!.tag === SOMEBODY ? this.k.actor(own!.hold) : undefined;
        if (from && from.alive && !from.own.done && round < 13) { more = true; continue; }
        own!.done = 1; this.stretch(a, from);
      }
    }
  }
  private stretch(a: Actor, from: Actor | undefined): void {
    const own = a.own, size = this.k.content().world.main.size, obj = a.hero.obj, limbs = (own.limbs ??= new Limbs(a.hero)) as Limbs, air = own.air as number, slide = own.slide as number, weak = own.weak as number, odd = a.id.charCodeAt(a.id.length - 1) % 2;
    limbs.rest();
    const ends = own.tag === BAR ? this.grab.get(own.hold) : undefined;
    if (!ends && !from) {
      if (slide > 0.05) {
        obj.position.y = 0.3 * slide; limbs.nod(-0.9 * slide); const t = this.time * 14; for (const k of [0, 1]) { limbs.kick(k, 0.3 + Math.sin(t + k * 3) * 0.5, 0.4); limbs.hand(k, L.set(a.x + (k ? -0.42 : 0.42), 0.1 + Math.max(0, Math.sin(t * 1.3 + k * 3)) * 0.25, a.y + 1.5 + Math.sin(t * 1.3 + k * 3) * 0.18), O.set(k ? -1 : 1, 0.3, 0), 1.6); }
        own.head = [0.9, 0.9];
      }
      return;
    }
    // Both ends of what I hold, left and right of me.
    if (ends) { ends[0].getWorldPosition(L); ends[1].getWorldPosition(N); }
    else {
      const o = from!.own.limbs as Limbs | undefined, w = 0.2 * size, x = -Math.sin(a.aim), z = Math.cos(a.aim); L.set(from!.x + x * -w - Math.cos(a.aim) * 0.24, 0.72 * size, from!.y + z * -w - Math.sin(a.aim) * 0.24); N.set(from!.x + x * w - Math.cos(a.aim) * 0.24, 0.72 * size, from!.y + z * w - Math.sin(a.aim) * 0.24);
      const k = from!.own.air as number; if (o && k > 0.02) { o.foot(0, O); L.lerp(O, k); o.foot(1, O); N.lerp(O, k); }
    }
    const cx = (L.x + N.x) / 2, cy = (L.y + N.y) / 2, cz = (L.z + N.z) / 2; let ux = a.x - cx, uz = a.y - cz; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
    // The left hand takes the end on the left. Somebody who looks along -u has their left at (-uz, ux).
    if ((L.x - cx) * -uz + (L.z - cz) * ux < 0) { H.copy(L); L.copy(N); N.copy(H); }
    if (air > 0.01) {
      // The shoulders are an arm away from the hands and a bit lower, and the feet are where the wind blows them.
      const lean = air * 1.78 + own.flap, tall = 0.89 * size, arm = (ends ? 0.78 : 0.86) * size, back = arm + tall * Math.sin(lean), low = Math.max(0.12, cy - 0.12 - Math.cos(lean) * tall + own.flap * 1.6);
      obj.position.x += (cx + ux * back - obj.position.x) * air; obj.position.z += (cz + uz * back - obj.position.z) * air; obj.position.y += (low - obj.position.y) * air;
      const t = this.time * 13 + a.x * 2; limbs.bend(-0.1 * air + Math.sin(t) * 0.07 * air, Math.sin(t * 0.6) * 0.05 * air); for (const k of [0, 1]) limbs.kick(k, (0.12 + Math.sin(t - 1.1 + k * 1.4) * 0.26) * air, (0.22 + Math.sin(t - 2.2 + k * 1.4) * 0.3) * air + own.kick * (k ? 1.4 : 0));
      if (own.kick > 0) limbs.kick(1, -1.5 * Math.sin(own.kick * Math.PI), 0);
      limbs.nod(-1.15 * air, Math.sin(this.time * 7 + a.x) * 0.12 * air + weak * (odd ? 0.3 : -0.3));
    }
    obj.updateWorldMatrix(true, true); const face = (own.face ??= new THREE.Vector3()) as THREE.Vector3; limbs.head.getWorldPosition(face); if (air > 0.3) own.head = [(face.y - obj.position.y) / size + 0.62, face.z - obj.position.z];
    // One hand slips when there is not much grip left, and grabs around in the air.
    for (const k of [0, 1]) {
      const at = k ? N : L; O.set(-uz * (k ? -1 : 1), 0.25, ux * (k ? -1 : 1));
      if (weak > 0.02 && k === odd) { limbs.shoulder(k, H); const w = this.time * 19; H.x += O.x * 0.55 + ux * (0.1 + Math.sin(w) * 0.25); H.y += 0.3 + Math.cos(w) * 0.22; H.z += O.z * 0.55 + uz * (0.1 + Math.sin(w) * 0.25); at.lerp(H, weak); }
      limbs.hand(k, at, O, 2);
    }
  }

  private write(text: string, color: string, seconds: number): void {
    // One segment goes out each second. It changes colour when it is time to grab.
    const bars = Math.min(8, seconds), key = text + color + bars;
    for (const s of this.screens) {
      if (s.said === key) continue;
      s.said = key;
      const g = s.ctx;
      g.fillStyle = "#0a1020"; g.fillRect(0, 0, 256, 128); g.fillStyle = color;
      g.globalAlpha = 0.14; for (let y = 0; y < 128; y += 8) g.fillRect(0, y, 256, 4);
      g.globalAlpha = 1; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "900 74px system-ui, sans-serif";
      g.shadowColor = color; g.shadowBlur = 14; g.fillText(text, 128, 57, 234); g.shadowBlur = 0;
      for (let i = 0; i < 8; i++) { g.globalAlpha = i < bars ? 1 : 0.2; g.fillRect(12 + i * 30, 104, 22, 12); }
      g.globalAlpha = 1; s.map.needsUpdate = true;
    }
  }

  private guide: ReturnType<typeof gripFor>;
  private loose = false;
  private handhold(): void {
    const s = this.k.state(), p = s.players.get(this.k.me), a = this.k.actor(this.k.me);
    this.guide = undefined; this.loose = false;
    if (!a || !p?.alive || s.phase !== "playing") return;
    this.loose = p.tag === SOMEBODY && chain(s, this.k.me) !== "bar";
    if (p.tag && !this.loose) return;
    const c = this.k.content(), g = gripFor(s, this.k.me, c.airlock.main.reach, sizeOf(c.world.main));
    this.guide = g;
    if (this.loose) this.k.marks.ring(a.x, a.y, 0.96, "#ff653c", { urgent: 0.8 });
    if (!g || this.loose && !g.secure) return;
    const active = s.beat !== CLOSED, ready = g.near && p.stun <= 0, color = !g.secure ? "#ffac48" : ready ? "#66ffb4" : "#91eaff";
    this.k.marks.ring(g.x, g.y, g.tag === BAR ? 0.76 : 0.94, color, { width: ready ? 0.19 : 0.1, urgent: active ? 0.65 : 0 });
    if (g.tag === BAR && active) {
      const z = 1.47 + Math.sin(this.time * 8) * 0.11;
      this.k.marks.ring(g.x, g.y, 0.59, color, { y: z, width: 0.12 });
    }
    if (!g.near) this.k.marks.line(a.x, a.y, g.x, g.y, color, { width: 0.21, alpha: active ? 1 : 0.75 });
  }

  private leaving = new Falls();
  override update(dt: number): void {
    super.update(dt); this.dt = dt; this.signs.update(this.k, this.last ? "Last bar!" : "", dt, "Hold it, or hold whoever does!"); this.lastFor = this.last ? this.lastFor + dt : 0; this.leaving.update(this.k, dt); this.hang(); this.handhold();
    const s = this.k.state(), X = s.r, Y = X * DEEP, windy = this.windy, warn = s.beat === WARNING, F = this.k.fx, go = Math.min(1, dt * (windy ? 7 : 8)), playing = s.phase === "playing";
    this.open += ((windy ? 1 : this.wedge) - this.open) * (this.wedge ? Math.min(1, dt * 12) : go); if (windy) this.wedge = 0; this.wind += ((windy ? 1 : 0) - this.wind) * Math.min(1, dt * 5); this.alarm += ((s.beat === CLOSED ? 0 : warn ? 1 : 0.42) - this.alarm) * Math.min(1, dt * 7);
    const crack = warn && s.clock < 0.35 ? 0.05 + Math.sin(this.time * 50) * 0.012 : 0;
    this.doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (this.open * (X + 0.4) + crack * 2); d.visible = this.open < 0.985; }); this.wheel.position.x = this.open * (X + 2) + crack * 2; this.wheel.visible = this.open < 0.8;
    this.turn += dt * (warn ? 9 * Math.min(1, (this.k.content().airlock.main.warning - s.clock) * 1.4) : 0); this.wheel.rotation.z = -this.turn;
    const rise = this.k.content().airlock.main.lastRise; this.dark += ((this.last ? (this.lastFor < rise ? 1 : 0.62) : 0) - this.dark) * Math.min(1, dt * (this.last && this.lastFor < 0.4 ? 14 : 3)); air.value.set(this.alarm, this.open, this.dark, 0);
    this.strip.emissive.set("#bfe6ff").lerp(RED, this.alarm); this.strip.emissiveIntensity = (1.4 + this.alarm * (0.8 + 0.7 * Math.sin(this.time * 12))) * (1 - 0.8 * this.dark); this.beacon.emissiveIntensity = 0.25 + this.alarm * 3.2 * (0.5 + 0.5 * Math.sin(this.time * 8.4));
    const u = this.streaks.material.uniforms; u.t.value += dt * 1.55 * this.wind; u.power.value = this.wind * 0.9; this.streaks.visible = this.wind > 0.02;
    if (s.phase === "results" && !this.shut) { play("boom", 0.8, 1.2); sound("doors", 1, 0.6); F.shake(0.4); } this.shut = s.phase === "results";
    // Somebody counts out loud.
    const left = Math.ceil(s.clock);
    if (playing) { if (warn && left !== this.count) { sound("tick", 1, 0.8 + (3 - left) * 0.15); play("wall", 0.4, 1.3); } this.count = left; }
    this.write(!playing ? "SAFE" : windy ? "OPEN" : warn ? "HOLD" : "REST", windy || warn ? "#ff5038" : "#5ef0c0", playing ? left : 0);
    // Mist where the cold comes in.
    if (windy) { if (Math.random() < dt * 26) F.smoke((Math.random() * 2 - 1) * X, 0.2 + Math.random() * 2.5, -Y * (0.2 + Math.random() * 0.8), 1, "#dff2ff", { a: -Math.PI / 2, cone: 0.2, speed: 15, up: 0.3, size: 0.8, life: 0.5, alpha: 0.2 }); }
    if (warn && Math.random() < dt * 30) for (const k of [-1, 1]) F.smoke(k * (X - 0.1), 0.2, -Y + 0.2, 1, "#eef6ff", { a: k > 0 ? Math.PI * 0.85 : Math.PI * 0.15, cone: 0.5, speed: 5, up: 1.5, size: 0.7, life: 0.7, alpha: 0.5 });
    this.bits.forEach((b, i) => {
      const o = this.paper.o, last = s.beat === CLOSED && b.z < -Y - 20; if (last) this.lay(b, i);
      if (this.wind > 0.1) { b.v += dt * this.wind * (12 + (i % 7) * 2.6); b.z -= b.v * dt; b.y += (0.4 + (i % 5) * 0.55 - b.y) * Math.min(1, dt * 2.5); b.s += dt * 9; } else if (b.z > -Y) { b.v *= Math.exp(-4 * dt); b.z -= b.v * dt; b.y = Math.max(0.03, b.y - dt * 1.6); if (b.y > 0.05) b.s += dt * 3; } else b.z -= b.v * dt;
      o.position.set(b.x, b.y, b.z); o.rotation.set(b.y > 0.05 ? b.s : 0, b.s * 0.6 + i, b.y > 0.05 ? b.s * 0.7 : 0); o.scale.setScalar(b.z < -Y - 24 ? 0 : 1); this.paper.set(i);
    }); this.paper.show();
    if (this.hush > 0) this.crew.cheer(0.9); this.crew.worry(playing ? (this.last && this.lastFor < rise + 0.3 ? 1 : warn ? 1 : this.wind * 0.75) : 0); this.crew.update(dt, this.time); this.hush = Math.max(0, this.hush - dt);
    this.grips.mesh.count = this.shown; this.shown = 0; this.grips.mesh.instanceMatrix.needsUpdate = this.grips.look.needsUpdate = this.grips.tint.needsUpdate = true;
    const bars = [...s.things.values()].filter((t) => t.kind === "bar" && t.n !== FOLDING); this.last = playing && bars.length === 1; this.spot.visible = this.last; if (this.spot.visible) { this.spot.position.set(bars[0].x, 3.5, bars[0].y); const p = this.spot.material.uniforms.power; p.value += ((this.lastFor > 0.35 ? 1 : 0) - p.value) * Math.min(1, dt * 9); } else this.spot.material.uniforms.power.value = 0;
    const t = this.time * 0.02; this.ship.position.set(((t * 40) % 90) - 45, -13 - Math.sin(t) * 2, -Y - 46); this.ship.scale.setScalar(1.3);
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    if (overview) { this.seen = false; this.place(0, 11, 14); return null; }
    const s = this.k.state(), X = s.r, Y = X * DEEP, aspect = innerWidth / Math.max(1, innerHeight), tall = aspect < 1.05, half = 0.4245;
    // Upright, everybody and every free bar is in the picture. On a wide screen the whole room is, until the last bar.
    let a = 99, b = -99, near = 99, deep = -99; const see = (x: number, y: number) => { a = Math.min(a, x); b = Math.max(b, x); near = Math.min(near, y); deep = Math.max(deep, y); };
    for (const [, p] of s.players) if (p.alive) see(p.x, p.y); for (const [, t] of s.things) if (t.kind === "bar" && t.n !== FOLDING) see(t.x, t.y); if (a > b) see(0, 0);
    const wide = tall ? Math.max(this.last ? 3.1 : 4, Math.min(X + 0.4, (b - a) / 2 + 1)) : this.last ? Math.max(5.2, Math.min(X + 1.3, Math.max(Math.abs(a), b) + 3)) : X + 1.3, cx = tall ? Math.max(wide - X - 0.6, Math.min(X + 0.6 - wide, (a + b) / 2)) : (self ? at.x : 0) * 0.13, up = tall ? 0.8 : 0.62, back = Math.sqrt(1 - up * up);
    const far = Math.max(wide / (half * aspect), tall ? (deep - near + 5) / (half * 1.1) : Y * (this.last ? 2.2 : 2.85)), cz = tall ? Math.max(-Y * 0.45, Math.min(Y * 0.3, (near + deep) / 2 - 0.6)) + far * half * 0.12 : -Y * 0.2, k = this.seen ? 1 - Math.exp(-this.dt * 3.2) : 1; this.seen = true;
    this.cam.x += (cx - this.cam.x) * k; this.cam.y += (cz - this.cam.y) * k; this.far += (far - this.far) * k; const x = this.cam.x, tz = this.cam.y, from: [number, number, number] = [x * (tall ? 1 : 0.6), 0.5 + this.far * up, tz + this.far * back];
    this.place(from[0], from[1], from[2]);
    return { from, to: [x, 0.5, tz] };
  }
  /** The edge of the planet goes right through the open door, wherever you look from. */
  private place(x: number, y: number, z: number): void {
    const door = -room.value.y - 1, down = Math.atan2(y - HIGH * 0.74, z - door), R = 95, D = 150, a = down + Math.asin(R / D); this.planet.position.set(x + 24, y - Math.sin(a) * D, z - Math.cos(a) * D); this.planet.scale.setScalar(R);
  }

  override event(f: Fx): boolean {
    if (f.k === "out") { const own = f.id === this.k.me; this.leaving.out(this.k, f, { vz: -15, vx: Math.cos(f.a) * 6, g: 1.6, spin: 7 }); play("fall", own ? 1 : 0.4); if (f.by === this.k.me) play("ko"); this.hush = 1.4; const c = this.k.color(f.id); for (let i = 0; i < 3; i++) setTimeout(() => this.k.fx.burst(f.x, 1, f.y - 2 - i * 4, 3, c, { speed: 3, up: 1, size: 0.2, gravity: 0, life: 0.8 }), i * 130); sound("whistle", own ? 1 : 0.4, 1.3); return true; }
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : 0.2 + this.k.near(f.x, f.y) * 0.4, X = this.k.state().r, Y = X * DEEP;
    if (f.what === "warn") { sound("doors", 1, 0.7); play("wall", 0.8, 0.8); }
    if (f.what === "open") { play("dash", 1, 2.6); play("fall", 0.7); sound("whoom", 1, 1.2); F.shake(0.6); for (let i = 0; i < 16; i++) F.smoke((i / 7.5 - 1) * X, 0.3 + (i % 4) * 0.8, -Y + 0.5, 1, "#eef8ff", { a: -Math.PI / 2, cone: 0.9, speed: 13, up: 1, size: 0.9, life: 0.6, alpha: 0.4 }); }
    if (f.what === "close") { play("boom", 0.8, 1.2); sound("doors", 1, 0.6); F.shake(0.45); this.crew.duck(-1, -Y, 4); this.crew.duck(1, -Y, 4); for (let i = 0; i < 8; i++) F.dust((i / 3.5 - 1) * X * 0.8, -Y + 0.2, 2, { a: Math.PI / 2, cone: 1, speed: 4, size: 0.7 }); }
    if (f.what === "grab") { play("chip", near, 1.3); sound("slap", near * 0.6, 1.3); F.star(f.x, 1, f.y, 0.6, "#ffffff"); }
    if (f.what === "heir") { play("chip", near, 1); sound("slap", near, 1); F.star(f.x, 1.2, f.y + 0.6, 0.7, "#ffe27a"); }
    if (f.what === "climb") { sound("leap", near, 1); play("throw", near); F.ring(f.x, f.y, 1.3, "#ffffff", 0.3); if (mine) F.shake(0.2); }
    if (f.what === "slip") { sound("creak", near); sound("plop", near); }
    if (f.what === "loose" && f.a !== undefined) { sound(f.n ? "honk" : "tick", f.n ? 1 : 0.5, f.n ? 0.6 : 1.8); }
    if (f.what === "bonk") { play("smash", near); if (f.n === DUCK) sound("honk", 1, 1.4); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832; F.smoke(f.x + Math.cos(a) * 0.35, 1 + Math.sin(a) * 0.35, f.y + 0.2, 1, "#f2f8ff", { a: Math.cos(a) > 0 ? 0 : Math.PI, cone: 0.6, speed: 3.4, up: Math.sin(a) * 3, size: 0.34, life: 0.32, alpha: 0.75 }); } F.ring(f.x, f.y, 1.2, "#e8f6ff", 0.22); if (mine) { F.shake(0.5); buzz(120); } }
    if (f.what === "clank") { play("wall", 0.35, f.n === DUCK ? 0.7 : 1.5); if (f.n === DUCK) sound("honk", 0.4, 1.9); F.sparks(f.x, 1, f.y, 9, "#ffe2a0", { a: f.a, cone: 1, speed: 6, up: 2, life: 0.3, size: 0.045 }); F.smoke(f.x, 0.9, f.y, 2, "#f2f8ff", { speed: 1.5, up: 0.6, size: 0.35, life: 0.35, alpha: 0.6 }); }
    if (f.what === "offduck") { sound("leap", near, 1.2); F.dust(f.x, f.y, 4, { speed: 3, size: 0.5 }); }
    if (f.what === "clang") { play("wall", 1, 0.6); play("boom", 0.6, 1.5); sound("ding", 0.9, 0.7); F.shake(0.35); F.ring(f.x, f.y, 2.2, "#ffe9a8", 0.45); F.sparks(f.x, 0.3, f.y, 16, "#ffe2a0", { speed: 5, up: 5, life: 0.5, size: 0.055 }); for (let i = 0; i < 8; i++) F.smoke(f.x + Math.cos(i * 0.785) * 0.5, 0.15, f.y + Math.sin(i * 0.785) * 0.5, 1, "#e6f0ff", { a: i * 0.785, cone: 0.3, speed: 4, up: 0.8, size: 0.5, life: 0.6, alpha: 0.6 }); }
    if (f.what === "kick") { play(f.n ? "hit" : "throw", near, 1.5); const a = this.k.actor(f.id); if (a) a.own.kick = 1; if (f.n) F.burst(f.x + Math.cos(f.a) * 0.8, 0.8, f.y + Math.sin(f.a) * 0.8, 8, "#ffe27a", { a: f.a, cone: 1, speed: 6 }); }
    if (f.what === "snap") { play("break", 0.7); F.burst(f.x, 0.8, f.y, 14, ORANGE, { speed: 6, up: 6, size: 0.24 }); F.burst(f.x, 0.4, f.y, 8, "#f8efdd", { speed: 5, up: 4, size: 0.22 }); F.sparks(f.x, 0.4, f.y, 10, "#ffd98a", { speed: 6, up: 4 }); }
    if (f.what === "last") { sound("doors", 0.9, 0.5); sound("whoom", 0.9, 0.5); sound("creak", 0.7, 0.8); this.crew.cheer(0); }
    return true;
  }
  override dispose(): void { this.signs.dispose(); air.value.set(0, 0, 0, 0); this.strip.dispose(); this.beacon.dispose(); }
  override buttons(p: Player): [string, string] { return [p.tag ? "Holding" : "Hold", p.tag && p.tag !== BAR ? "Climb" : "Kick"]; }
  override how(): [string, string] { return ["Hold to grip a bar. Steer to swing", "Kick somebody, or climb over them"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / this.k.content().airlock.main.kickPause : 0.02 + p.meter * 0.98; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive || s.phase !== "playing") return "";
    if (this.loose) return "Loose! Swing to a bar!";
    if (s.beat !== CLOSED && !p.tag && this.guide?.near && p.stun <= 0) {
      return !this.guide.secure ? "Loose! Find a bar!" : this.guide.tag === BAR ? "Hold the bar!" : "Hold their feet!";
    }
    if (s.beat === WARNING) return p.tag ? "Keep holding!" : this.last ? "One bar left!" : "Find a bar!";
    if (s.beat === OPEN) return p.tag ? ([...s.things.values()].some((t) => t.kind === "junk" && t.owner !== SHUT && t.y > p.y && Math.abs(t.x - p.x) < t.r + 0.8) ? "Swing!" : "") : "Hold on!";
    if (p.tag && s.clock > 0.8 && p.meter < 0.85) return "Let go, rest!";
    if (this.last) return "Last bar. Last heart!";
    return s.timer < 5 && !p.tag ? "Grab on when the lights turn red" : "";
  }
}
const RED = new THREE.Color("#ff2a18"), L = new THREE.Vector3(), N = new THREE.Vector3(), H = new THREE.Vector3(), O = new THREE.Vector3();

/** Plates, lines, a way out that nobody should take, and stripes at the door. */
function floorArt(g: CanvasRenderingContext2D, s: number, k: number): void {
  // Drawn as if a metre is as wide as it is deep.
  g.scale(s, s / k); const h = k, box = (x: number, y: number, w: number, d: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, d, r); g.fill(); };
  g.fillStyle = "#3d4d6b"; g.fillRect(0, 0, 1, h);
  const n = 9, w = 1 / n; for (let y = 0; y * w < h; y++) for (let x = 0; x < n; x++) { const t = Math.abs(Math.sin(x * 12.9 + y * 78.2)) % 1; box(x * w + 0.0022, y * w + 0.0022, w - 0.0044, w - 0.0044, 0.006, ["#5b7194", "#566b8e", "#61789c"][Math.floor(t * 3)]); if (t > 0.8) for (let i = 0; i < 5; i++) box(x * w + 0.02, y * w + 0.02 + i * 0.016, w - 0.04, 0.007, 0.003, "#3a4966"); g.fillStyle = "#8296b6"; for (const [a, b] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) { g.beginPath(); g.arc((x + a) * w, (y + b) * w, 0.0024, 0, 7); g.fill(); } }
  // A cream road to the door, with an arrow.
  g.globalAlpha = 0.92; g.strokeStyle = "#e9dcc2"; g.lineWidth = 0.008; g.beginPath(); g.roundRect(0.05, 0.12, 0.9, h - 0.17, 0.04); g.stroke(); g.lineWidth = 0.004; g.strokeStyle = "#ef8a45"; g.beginPath(); g.roundRect(0.063, 0.133, 0.874, h - 0.196, 0.034); g.stroke();
  g.fillStyle = "#e9dcc2"; g.beginPath(); for (const [x, y] of [[0.5, 0.15], [0.585, 0.235], [0.535, 0.235], [0.535, 0.31], [0.465, 0.31], [0.465, 0.235], [0.415, 0.235]]) g.lineTo(x, y); g.fill();
  g.font = "900 0.135px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#e9dcc2"; g.save(); g.translate(0.5, h * 0.52); g.fillText("EXIT", 0, 0); g.restore();
  g.lineWidth = 0.005; g.strokeStyle = "#e9dcc2"; for (const x of [0.2, 0.8]) { g.beginPath(); g.arc(x, h * 0.52, 0.07, 0, 7); g.stroke(); g.beginPath(); g.arc(x, h * 0.52, 0.058, 0, 7); g.stroke(); }
  g.globalAlpha = 1; g.save(); g.beginPath(); g.rect(0, 0, 1, 0.072); g.clip(); for (let i = -2; i < 30; i++) { g.fillStyle = i % 2 ? YELLOW : "#232a3f"; g.beginPath(); g.moveTo(i * 0.04, 0); g.lineTo(i * 0.04 + 0.04, 0); g.lineTo(i * 0.04 + 0.112, 0.072); g.lineTo(i * 0.04 + 0.072, 0.072); g.fill(); } g.restore();
}
