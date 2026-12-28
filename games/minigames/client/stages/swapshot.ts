import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { puck, surface } from "../../../../core/client/surface.ts";
import { TILES, tileAt } from "../../../../core/shared/hex.ts";
import { CRACKED, FALLING, LONGEST, TRADE, inFloor, numberOf, targetOf } from "../../rules/swapshot.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, put, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Arcs, Bolts, Eye, Many, decal } from "./bits.ts";

const PINK = "#ff4fb8", pink = new THREE.Color(PINK), white = new THREE.Color("#ffffff"), cyan = new THREE.Color("#7ff4ff");
/** Colours of the pairs that are about to change places. */
const PAIRS = ["#ff5fc4", "#ffd23e", "#5ff0ff", "#9dff6b", "#ff8a4b", "#b58bff"].map((c) => new THREE.Color(c));
const STONES = ["#ffdcae", "#f6c795", "#ffe9c6", "#f3b98e"];
/** How fast stones fall, and where the clouds begin. */
const FALL = 15, CLOUDS = -17;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; rz: number; sx: number; sz: number; ry: number; wait: number; on: boolean }
const bit = (): Bit => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, sx: 0, sz: 0, ry: 0, wait: 0, on: false });

/** The floor of a temple in the sky that falls apart, above a sea of clouds where mushrooms grow and a whale swims. */
export class SwapShotStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["dusk", { below: "none", look: { key: "#ffe0b0", power: 3.7, from: [-0.62, 0.8, 0.2], sky: "#9fb4ff", ground: "#b06a9a", fill: 1.25, edge: "#8ff0ff", edgePower: 1.5, top: "#2a3fa8", mid: "#5fa8f0", horizon: "#ffb0d0", low: "#4a3fa8", clouds: 0.5, stars: 0.5, haze: "#6a62cc", hazeFrom: 21, hazeTo: 62 }, grade: { bloom: 0.38, glowFrom: 1.2, vignette: 0.24 } }];
  private floor!: Many; private state!: THREE.InstancedBufferAttribute; private at: number[] = []; private spotOf = new Map<number, number>();
  private wear: Float32Array = new Float32Array(0); private gone: Uint8Array = new Uint8Array(0); private broken = new Map<number, Thing>();
  private wedges!: Many; private rocks!: Many; private bits: Bit[] = []; private stones: Bit[] = []; private nextBit = 0; private nextStone = 0;
  private arcs = new Arcs(26); private bolts = new Bolts(20, 9);
  private rings = decal(26, `float r = length(p), a = atan(p.x, -p.y) / 6.2832 + .5; vec3 g = c.rgb;
    if (k.z < .5) { float o1 = line(r - .8, .1), back = line(r - .8, .16), on = step(a, k.x); o = vec4(vec3(.1, .03, .16), max(back * .75, smoothstep(.98, .9, r) * .3) * c.a); o = mix(o, vec4(g * (.5 + on * 1.1), c.a), o1 * mix(.35, 1., on)); }
    else { float t = time * 1.4, s = fract((atan(p.y, p.x) / 6.2832) * 4. + t), arc = step(s, .62), o1 = line(r - .8 + .05 * sin(time * 9.), .06) * arc, back = line(r - .8 + .05 * sin(time * 9.), .12) * step(s, .66); o = mix(vec4(vec3(.1, .02, .14), back * .7 * c.a), vec4(g * 1.4, c.a), o1); }`);
  private ringN = 0; private flights = new Map<string, { ax: number; ay: number; t: number; side: number }>();
  private shots: { ax: number; ay: number; bx: number; by: number; t: number; hit: boolean }[] = []; private lastShot: Fx | null = null;
  private help!: THREE.Sprite; private beat = 0; private eye = new Eye(); private lastDt = 0.016; private count = 0;
  private whale!: THREE.Mesh; private whaleAt = { value: 0 }; private islands: { o: THREE.Object3D; y: number; p: number }[] = []; private crystals: { o: THREE.Object3D; m: THREE.MeshStandardMaterial }[] = [];
  private m = new THREE.Matrix4(); private c = new THREE.Color(); private flash = 0;

  build(): void {
    const root = this.root, r = this.k.state().r, light = this.k.mobile, free: (() => void)[] = [], own = <T extends { dispose(): void }>(g: T) => { free.push(() => g.dispose()); return g; };
    this.at = TILES.map((_, i) => i).filter((i) => inFloor(i, r)); this.at.forEach((i, k) => this.spotOf.set(i, k)); const n = this.at.length;
    this.wear = new Float32Array(n); this.gone = new Uint8Array(n);
    const cracks = drawn(512, crackArt); free.push(() => cracks.dispose()); cracks.colorSpace = THREE.NoColorSpace; cracks.wrapS = cracks.wrapT = THREE.ClampToEdgeWrapping;
    const stone = own(solid({ color: "#ffffff", roughness: 0.62, vertexColors: true })), geo = own(tileShape()); this.state = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); geo.setAttribute("state", this.state);
    // Some stones have a sign in them: two arrows around each other, or a ring with dots.
    const GLYPH = `float sign_ = 0.; { float m = fract(vState.y * 7.31), r = length(vStone.xz), a = atan(vStone.z, vStone.x); if (m > .74 && vStone.y > -.02) { if (m > .87) { float s = fract(a / 3.1416 + .1); sign_ = smoothstep(.055, .035, abs(r - .36)) * step(s, .7); float h = fract(a / 3.1416 + .1) - .72; sign_ = max(sign_, step(abs(r - .36), .13 - h * .9) * step(0., h) * step(h, .14)); } else { sign_ = smoothstep(.045, .025, abs(r - .2)); vec2 d = vec2(cos(a * 3.), 0.); sign_ = max(sign_, smoothstep(.05, .03, abs(r - .43)) * step(.72, d.x)); } } }`;
    patch(stone, { key: "swap-tile", uniforms: { cracks: { value: cracks }, swapTime: clock }, attributes: "attribute vec4 state;", head: "uniform sampler2D cracks; uniform float swapTime; varying vec4 vState; varying vec3 vStone;", move: "vState = state; vStone = position;",
      color: `${GLYPH} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.1, .5, .55), sign_ * .8); float a = vState.y * 6.28; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vStone.xz * .43 + .5; vec4 k = texture2D(cracks, q); float on = smoothstep(0., .1, vState.x * 1.15 - k.r) * step(.01, vState.x), side = 1. - smoothstep(-.1, -.02, vStone.y); diffuseColor.rgb *= .9 + .2 * k.b; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.4, .13, .12), smoothstep(.45, .62, vState.x) * (1. - side * .4)); diffuseColor.rgb *= 1. - k.g * on * .8 * (1. - side);`,
      light: `float a = vState.y * 6.28; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vStone.xz * .43 + .5; vec4 k = texture2D(cracks, q); float on = smoothstep(0., .1, vState.x * 1.15 - k.r) * step(-.04, vStone.y), hot = smoothstep(.5, .8, vState.x); totalEmissiveRadiance += vec3(1., .24, .02) * pow(k.g, 1.4) * on * hot * (1.15 + .45 * sin(swapTime * 26. + vState.y * 40.)); totalEmissiveRadiance += vec3(1., .12, .02) * hot * hot * .26 * (.6 + .4 * sin(swapTime * 22. + vState.y * 30.)); ${GLYPH} totalEmissiveRadiance += vec3(.1, .8, .85) * sign_ * (.35 + .25 * sin(swapTime * 1.5 + vState.y * 90.)) * (1. - smoothstep(.45, .6, vState.x)); totalEmissiveRadiance += vec3(1., .35, .75) * vState.z;` });
    this.floor = new Many(geo, stone, n); this.at.forEach((i, k) => { this.floor.mesh.setColorAt(k, this.c.set(STONES[(((TILES[i].ring * 2 + TILES[i].q) % 4) + 4) % 4])); this.state.setXYZW(k, 0, this.seed(i), 0, 0); this.place(k, i, 0); }); this.floor.show(); root.add(this.floor.mesh);
    const nb = light ? 48 : 132; this.wedges = new Many(own(wedge()), own(solid({ color: "#ffffff", roughness: 0.65, vertexColors: true })), nb); this.rocks = new Many(own(rock(3)), own(solid({ color: "#b0799a", roughness: 0.85, flatShading: true })), nb / 6);
    this.bits = Array.from({ length: nb }, bit); this.stones = Array.from({ length: nb / 6 }, bit); for (let i = 0; i < nb; i++) this.wedges.mesh.setColorAt(i, white); root.add(this.wedges.mesh, this.rocks.mesh);

    // What is far below and around.
    const far = new THREE.Group(), spots = mat("#f0cfae", { glow: 0.35 }), dot = own(new THREE.SphereGeometry(1, 14, 3, 0, Math.PI * 2, 0, Math.PI / 2)), cap = own(capShape()), stem = own(stemShape()), gill = own(new THREE.RingGeometry(0.3, 0.94, 28).rotateX(Math.PI / 2)), caps = ["#d8457c", "#6a44c4", "#128e98", "#d86a4a"].map((c) => surface("paint", { color: c, second: "#ffffff", wear: 0.25, rough: 0.4 })), pale = surface("paint", { color: "#ffe3dc", second: "#d9a6d0", wear: 0.8 });
    const shroom = (x: number, y: number, z: number, s: number, k: number, lean: number) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(lean * 0.5, k * 1.3, lean); g.scale.setScalar(s); far.add(g); put(g, cap, caps[k % 4], 0, 0, 0, 1, false); put(g, stem, pale, 0, -0.05, 0, [1, 4.2, 1], false); put(g, gill, mat("#ffd9a0", { glow: 0.9 }), 0, -0.03, 0, 1, false);
      for (let i = 0; i < 11; i++) { const a = i * 2.4, h = 0.18 + ((i * 0.37) % 1) * 0.75, q = Math.sqrt(Math.max(0, 1 - h * h)), d = put(g, dot, spots, Math.cos(a) * q * 0.985, h * 0.66, Math.sin(a) * q * 0.985, [0.1 + (i % 3) * 0.035, 0.035, 0.1 + (i % 3) * 0.035], false); d.quaternion.setFromUnitVectors(UP, V.set(Math.cos(a) * q * 0.62, h, Math.sin(a) * q * 0.62).normalize()); } };
    for (const [x, y, z, s, k, l] of [[-1.75, -7, -1.05, 5.6, 0, 0.12], [1.8, -8.5, -0.75, 6.4, 1, -0.1], [-1.55, -11, 0.75, 4.8, 2, 0.06], [1.62, -10, 0.9, 4.4, 3, -0.12], [-0.55, -12, -2.5, 6.2, 3, 0.05], [0.85, -10.5, -2.75, 5.2, 0, -0.05], [-2.9, -9, -2.2, 7, 1, 0.1], [3, -9.5, -2.3, 6.5, 2, -0.08], [0.1, -14, 0.2, 4.6, 1, 0.1], [-3.3, -13, 0.3, 6, 0, 0.1], [3.2, -13, 0.4, 5.5, 3, -0.1], [2.1, -6.6, -1.9, 2.4, 2, -0.15], [-2.2, -6, -2.05, 2.6, 3, 0.18]]) shroom(x * r, y, z * r, s, k, l);
    // Nothing below them needs their shadow.
    root.add(still(far)); far.traverse((o) => { o.castShadow = false; });
    // Puffy clouds at the feet of the mushrooms.
    const puffs = new THREE.InstancedMesh(own(new THREE.IcosahedronGeometry(1, software ? 1 : 2)), own(patch(solid({ color: "#ab98ea", roughness: 1, emissive: "#6a5ad0", emissiveIntensity: 0.25 }), { key: "swap-cloud", uniforms: { swapTime: clock }, head: "uniform float swapTime; varying float vPuff;", color: "diffuseColor.rgb *= mix(vec3(.3, .26, .62), vec3(1.08), smoothstep(.1, .95, vPuff));", move: "vPuff = normal.y; vec3 w = instanceMatrix[3].xyz; transformed += normal * (.12 * sin(position.x * 5. + w.x + swapTime * .5) * sin(position.y * 6. + w.z) + .1 * sin(position.z * 7. + swapTime * .4)); transformed.x += sin(swapTime * .12 + w.z) * .4;" })), light ? 70 : 170); puffs.frustumCulled = false; free.push(() => puffs.dispose());
    const o = new THREE.Object3D(), rnd = (i: number, k: number) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5) % 1; for (let i = 0; i < puffs.count; i++) { const a = rnd(i, 1) * 6.283, d = r * (0.2 + rnd(i, 2) * (i % 3 ? 3.4 : 6.5)), s = 1.8 + rnd(i, 3) * 3.6; o.position.set(Math.cos(a) * d, CLOUDS - 0.8 + rnd(i, 4) * 2.4, Math.sin(a) * d - r * 0.6); o.scale.set(s * 1.5, s * 0.72, s * 1.15); o.rotation.y = a; o.updateMatrix(); puffs.setMatrixAt(i, o.matrix); } root.add(puffs);
    // Islands with what is left of the temple. The two at the back carry the crystals.
    const sand = mat("#f2c795"), sun = mat("#ffe3b5"), leaf = surface("grass", { color: "#58c08a", second: "#2f9f8a" }), under = own(rock(4)), brick = solid({ color: "#a8749c", roughness: 0.9, flatShading: true }); own(brick);
    const island = (x: number, y: number, z: number, s: number, kind: number, p: number) => {
      const g = new THREE.Group(); g.position.set(x, y, z); put(g, under, brick, 0, -s * 0.75, 0, [s, s * 1.15, s], false).rotation.y = p; put(g, puck(s * 0.98, 0.34, 0.12, 14), leaf, 0, 0, 0);
      const column = (cx: number, cz: number, h: number) => { put(g, puck(0.42, 0.2, 0.05, 16), sun, cx, 0.25, cz); for (let i = 0; i < h; i++) put(g, puck(0.29, 0.52, 0.05, 12), i % 2 ? sand : sun, cx, 0.6 + i * 0.52, cz); if (h > 3) put(g, puck(0.42, 0.2, 0.05, 16), sun, cx, 0.45 + h * 0.52, cz); };
      if (kind === 0) { put(g, puck(1.05, 0.4, 0.08, 6), sun, 0, 0.32, 0); put(g, puck(0.74, 0.42, 0.08, 6), sand, 0, 0.7, 0); const m = new THREE.MeshStandardMaterial({ color: "#ff9fe0", emissive: PINK, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.1, flatShading: true }), k = own(new THREE.OctahedronGeometry(1, 0)), c = new THREE.Group(); own(m); c.position.y = 2.5; put(c, k, m, 0, 0, 0, [0.62, 1.25, 0.62]); for (let i = 0; i < 3; i++) put(c, k, m, Math.cos(i * 2.1) * 0.85, -0.2 + i * 0.2, Math.sin(i * 2.1) * 0.85, [0.16, 0.34, 0.16]); g.add(c); this.crystals.push({ o: c, m }); }
      if (kind === 1) { column(-s * 0.45, 0, 6); column(s * 0.4, -s * 0.2, 3); column(s * 0.1, s * 0.5, 1); } if (kind === 2) { column(-s * 0.42, 0, 6); column(s * 0.42, 0, 6); put(g, puck(0.01 + s * 0.75, 0.3, 0.06, 4), sun, 0, 3.95, 0, [1, 1, 0.45]); }
      if (kind === 3) for (let i = 0; i < 4; i++) { const a = i * 1.7; put(g, puck(0.1, 1.1, 0.03, 8), mat("#c98a5e"), Math.cos(a) * s * 0.5, 0.6, Math.sin(a) * s * 0.5); put(g, G.low, mat(["#ff7fae", "#ff9fc0", "#ffb27f"][i % 3], { rough: 0.9 }), Math.cos(a) * s * 0.5, 1.6, Math.sin(a) * s * 0.5, [0.85, 0.75, 0.85]); }
      const c = kind === 0 ? this.crystals[this.crystals.length - 1].o : null; if (c) g.remove(c); still(g); if (c) g.add(c); root.add(g); this.islands.push({ o: g, y, p });
    };
    for (const [x, y, z, s, k] of [[-0.98, -0.7, -0.88, 1.5, 0], [0.98, -0.7, -0.88, 1.5, 0], [-1.52, -2.2, -0.35, 1.9, 1], [1.55, -1.8, -0.2, 2, 3], [-1.42, -3.6, 0.55, 1.8, 3], [1.46, -3.2, 0.62, 1.9, 1], [0.15, -2.6, -1.75, 2.6, 2], [-2.2, -1, -1.5, 2.4, 2], [2.3, -0.5, -1.55, 2.2, 1]]) island(x * r + Math.sign(x) * 1.4, y, z * r - 0.6, s, k, x * 5 + z);
    // The whale.
    const skin = own(solid({ color: "#ffffff", roughness: 0.45, vertexColors: true })); patch(skin, { key: "swap-whale", uniforms: { swim: this.whaleAt }, head: "uniform float swim; varying vec3 vWhale;", move: "vWhale = position; float b = max(0., 1.2 - position.x) * .32; transformed.y += sin(swim * 2.2 + position.x * .8) * b * b * .8; if (abs(position.z) > 1.15 && position.x > -.6) transformed.y += sin(swim * 1.4) * (abs(position.z) - 1.1) * .45;", light: "vec2 q = fract(vWhale.xz * 2.4) - .5; float d = smoothstep(.16, .06, length(q)) * step(.1, vWhale.y) * step(abs(vWhale.z), .8); totalEmissiveRadiance += vec3(.3, 1., .95) * d * .9;" });
    this.whale = new THREE.Mesh(own(whaleShape()), skin); this.whale.scale.setScalar(2.5); root.add(this.whale);
    // Jellyfish, and lights that float up.
    const jn = light ? 7 : 14, jelly = new THREE.InstancedMesh(own(jellyShape()), own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: clock }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "attribute float leg; uniform float time; varying vec3 n, v, c; varying float l; void main() { float s = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z, b = sin(time * 1.9 + s); vec3 p = position; if (leg > 0.) { p.x += sin(time * 1.9 + s - leg * 3.) * .22 * leg; p.z += cos(time * 1.5 + s - leg * 2.6) * .16 * leg; p.y *= 1. - .12 * b; } else { p.xz *= 1. + .13 * b * (1. - p.y); p.y *= 1. - .1 * b; } vec4 w = instanceMatrix * vec4(p, 1.); w.y += sin(time * .5 + s) * 1.2 + b * .12; w.x += sin(time * .17 + s * 2.) * 2.; vec4 m = viewMatrix * w; n = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); v = normalize(-m.xyz); l = leg; c = mix(vec3(.35, .95, 1.), vec3(1., .5, .85), step(.5, fract(s * .37))); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec3 n, v, c; varying float l; void main() { float e = 1. - abs(dot(normalize(n), normalize(v))), k = l > 0. ? .35 * (1. - l) : .28 + pow(e, 2.) * .9; gl_FragColor = vec4(c * k * 1.15 + pow(e, 5.) * .4 * (1. - step(.001, l)), k * .45);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" })), jn);
    jelly.frustumCulled = false; free.push(() => jelly.dispose()); for (let i = 0; i < jn; i++) { const a = i * 2.4 + 0.6, d = r * (1.35 + rnd(i, 7) * 1.4); o.position.set(Math.cos(a) * d, -2.5 - rnd(i, 8) * 7, Math.sin(a) * d - r * 0.4); o.scale.setScalar(0.7 + rnd(i, 9) * 0.9); o.rotation.set(0, a, 0); o.updateMatrix(); jelly.setMatrixAt(i, o.matrix); } root.add(jelly);
    const mn = light ? 60 : 160, mg = own(new THREE.BufferGeometry()), mp = new Float32Array(mn * 3); for (let i = 0; i < mn; i++) { mp[i * 3] = (rnd(i, 11) - 0.5) * r * 5; mp[i * 3 + 1] = rnd(i, 12); mp[i * 3 + 2] = (rnd(i, 13) - 0.62) * r * 4.4; } mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
    const motes = new THREE.Points(mg, own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, size: { value: innerHeight * Math.min(2, devicePixelRatio) } }, blending: THREE.AdditiveBlending, vertexShader: "uniform float time, size; varying float a; void main() { float h = fract(position.y + time * .03); vec3 p = vec3(position.x + sin(time * .4 + position.z) * .8, mix(-15., 5., h), position.z); a = smoothstep(0., .2, h) * smoothstep(1., .7, h) * (.6 + .4 * sin(time * 3. + position.x)); vec4 m = viewMatrix * vec4(p, 1.); gl_PointSize = size * .16 / -m.z; gl_Position = projectionMatrix * m; }", fragmentShader: "varying float a; void main() { float r = length(gl_PointCoord - .5) * 2.; float k = pow(max(0., 1. - r), 2.) * a; gl_FragColor = vec4(vec3(1., .88, .6) * k, k); }" }))); motes.frustumCulled = false; root.add(motes);
    const lamps = new Lamps(6); lamps.obj.userData.free = () => lamps.dispose(); for (const s of [-1, 1]) lamps.add({ x: s * (0.98 * r + 1.4), y: 2.2, z: -0.88 * r - 0.6, color: PINK, size: 3, pool: 2.4, floor: -0.55, power: 0.6, flicker: 0.2 }); root.add(lamps.obj);
    this.help = sprite(2.3); this.help.material = sign("SHOOT!", "#ff7a6b"); this.help.visible = false;
    root.add(this.help, this.arcs.obj, this.bolts.obj, this.rings.mesh); this.k.fx.floor = -1e3;
    motes.userData.free = () => free.splice(0).forEach((f) => f());
  }
  private seed(i: number): number { return Math.abs(Math.sin(i * 57.31) * 43758.5) % 1; }
  /** Moves a tile. `k` is its place in the list, `down` how far it hangs lower. */
  private place(k: number, i: number, down: number, sx = 0, sz = 0): void { const o = this.floor.o; o.position.set(TILES[i].x + sx, down - (this.seed(i) - 0.5) * 0.05, TILES[i].y + sz); o.rotation.set(sz * 0.4, Math.floor(this.seed(i) * 6) * (Math.PI / 3), -sx * 0.4); o.scale.setScalar(1); this.floor.set(k); }
  private shatter(i: number, k: number): void {
    const t = TILES[i], turn = Math.floor(this.seed(i) * 6) * (Math.PI / 3); this.floor.mesh.getColorAt(k, this.c); this.c.multiply(HOT);
    for (let j = 0; j < 6; j++) { const n = this.nextBit++ % this.bits.length, b = this.bits[n], a = turn + (j * Math.PI) / 3 + Math.PI / 6, q = Math.random(); Object.assign(b, { x: t.x, y: 0, z: t.y, vx: Math.sin(a) * (0.5 + q), vz: Math.cos(a) * (0.5 + q), vy: 0.9 * q, ry: turn + (j * Math.PI) / 3, rx: 0, rz: 0, sx: (Math.random() - 0.5) * 3.4, sz: (Math.random() - 0.5) * 3.4, wait: Math.random() * 0.16, on: true }); this.wedges.mesh.setColorAt(n, this.c); }
    const s = this.stones[this.nextStone++ % this.stones.length]; Object.assign(s, { x: t.x, y: -1, z: t.y, vx: 0, vz: 0, vy: 0, rx: 0, rz: 0, ry: turn, sx: (Math.random() - 0.5) * 1.4, sz: (Math.random() - 0.5) * 1.4, wait: 0, on: true });
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, obj = a.hero.obj, s = this.k.state();
    if (!own.gun) {
      // A toy gun with a coil and a glowing ball.
      const g = (own.gun = new THREE.Group()), c = this.k.color(a.id), shell = mat("#fff4e2", { rough: 0.35 }), dark = mat("#3a2f5e"), glow = mat(PINK, { glow: 1.1 }), b = new THREE.Group(), lay = (x: number, r: number, l: number, m: THREE.Material, r2 = r) => { put(b, puck(r, l, 0.03, 18, r2), m, x, 0, 0).rotation.z = -Math.PI / 2; };
      lay(0.05, 0.2, 0.34, mat(c, { rough: 0.35 })); lay(0.36, 0.13, 0.36, shell); for (let i = 0; i < 3; i++) lay(0.28 + i * 0.12, 0.17, 0.05, glow); lay(0.62, 0.22, 0.16, shell, 0.13); put(b, G.ball, glow, 0.72, 0, 0, 0.16); put(b, G.box, dark, 0.02, -0.24, 0, [0.13, 0.32, 0.11]); put(b, G.box, dark, -0.16, 0.02, 0, [0.12, 0.2, 0.12]); still(b); g.add(b);
      g.position.set(0.45, 0.82, 0.16); a.hero.gear.add(g);
    }
    own.kick = Math.max(0, (own.kick ?? 0) - dt * 5); own.gun.position.x = 0.45 - own.kick * 0.28; own.gun.rotation.z = own.kick * 0.5; own.gun.scale.setScalar(1 + own.kick * 0.35);
    pose.arms = "hold";
    const fly = this.flights.get(a.id);
    if (p.tag === FALLING) {
      // First you hang there, running, and only then you really fall.
      const left = p.meter / LONGEST, wild = 1 - left; pose.body = left > 0.62 ? "stand" : "fall"; pose.speed = 17; pose.spin = Math.sin(this.time * 24) * (0.12 + wild * 0.3); pose.lean = Math.sin(this.time * 17) * 0.22 * wild;
      obj.position.y = a.z + Math.sin(this.time * 21) * 0.05; if (Math.random() < dt * 14) this.k.fx.burst(a.x, a.z + 1.5, a.y, 1, "#bff4ff", { speed: 3, up: 5, size: 0.14 });
      this.ring(a.x, a.z + 0.1, a.y, 0.95, HOT_RING, left, 0, 0.9); own.fell = 1;
    } else if (own.fell) { own.fell = 0; a.hero.act("land"); }
    if (fly) {
      // Everybody sees who goes where.
      fly.t += dt / 0.2; const t = Math.min(1, fly.t), e = 1 - (1 - t) ** 3, dx = a.x - fly.ax, dy = a.y - fly.ay, l = Math.hypot(dx, dy) || 1, out = Math.sin(Math.PI * e) * 0.9 * fly.side; obj.position.set(fly.ax + dx * e + (-dy / l) * out, obj.position.y + Math.sin(Math.PI * e) * 0.9, fly.ay + dy * e + (dx / l) * out); pose.spin = e * Math.PI * 2; pose.flash = 1 - t; obj.scale.setScalar(1 - 0.35 * Math.sin(Math.PI * t));
      if (Math.random() < dt * 90) this.k.fx.sparks(obj.position.x, obj.position.y + 0.8, obj.position.z, 1, PINK, { speed: 1, up: 0, life: 0.4, size: 0.07 });
      if (t >= 1) { this.flights.delete(a.id); obj.scale.setScalar(1); if (p.tag !== FALLING) this.k.fx.dust(a.x, a.y, 5, { speed: 3 }); }
    } else obj.scale.setScalar(1);
    if (s.beat === TRADE && p.hold) { const o = s.players.get(p.hold), W = this.k.content().swapshot.main, q = this.k.actor(p.hold); if (o && q) { const first = a.id < p.hold, tone = this.pair(first ? a.id : p.hold), left = Math.max(0, s.clock / W.tradeWarn), mine = a.id === this.k.me || p.hold === this.k.me; this.ring(a.x, 0.07, a.y, 1 + 0.08 * Math.sin(this.time * 10), tone, 1 - left, 0, mine ? 1 : 0.65); if (first) this.arcs.add(a.x, 1.3, a.y, q.x, 1.3, q.y, tone, { rise: 1.4 + Math.hypot(a.x - q.x, a.y - q.y) * 0.16, width: (mine ? 0.24 : 0.13) * (1 + 0.5 * (1 - left)), flow: 2.2 + (1 - left) * 3, power: mine ? 1 : 0.55 }); } }
  }
  private pair(id: string): THREE.Color { let n = 0; for (const [k, p] of this.k.state().players) { if (k === id) break; if (p.hold && k < p.hold) n++; } return PAIRS[n % PAIRS.length]; }
  private ring(x: number, y: number, z: number, size: number, c: THREE.Color, full: number, kind: number, power: number): void { const i = this.ringN; if (i >= 26) return; this.ringN++; this.rings.mesh.setMatrixAt(i, this.m.makeScale(size, 1, size).setPosition(x, y, z)); this.rings.look.setXYZW(i, full, 0, kind, 0); this.rings.tint.setXYZW(i, c.r, c.g, c.b, power); }

  override update(dt: number): void {
    super.update(dt); this.lastDt = dt;
    const s = this.k.state(), W = this.k.content().swapshot.main, playing = s.phase === "playing", broken = this.broken; broken.clear();
    for (const t of s.things.values()) if (t.kind === "tile") broken.set(numberOf(t), t);
    // Who stands where, so that a tile shows how tired it is.
    if (playing) for (const p of s.players.values()) if (p.alive && p.inGame && p.tag !== FALLING) { const k = this.spotOf.get(tileAt(p.x, p.y)); if (k !== undefined && !broken.has(this.at[k])) this.wear[k] = Math.min(0.55, this.wear[k] + (dt / (W.stand * (1 - Math.min(1, s.timer / W.time) * 0.55))) * 0.55); }
    this.flash = Math.max(0, this.flash - dt * 2.4); const trade = s.beat === TRADE ? 1 - Math.max(0, s.clock / W.tradeWarn) : 0; let moved = false;
    for (let k = 0; k < this.at.length; k++) {
      const i = this.at[k], t = broken.get(i);
      if (!t) { if (this.gone[k]) { this.gone[k] = 0; this.wear[k] = 0; moved = true; } if (!playing && s.phase !== "results") this.wear[k] = 0; if (this.gone[k] === 0 && this.state.getW(k) !== 1) { this.place(k, i, 0); this.state.setW(k, 1); moved = true; } }
      else if (t.a === CRACKED) { this.wear[k] = Math.min(1, Math.max(0.55, this.wear[k]) + (dt / W.crack) * 0.45); const j = 0.012 + this.wear[k] * 0.045; this.place(k, i, -0.05 - this.wear[k] * 0.09, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j); this.state.setW(k, 0); moved = true; }
      else if (!this.gone[k]) { this.gone[k] = 1; this.shatter(i, k); this.floor.o.position.set(0, -900, 0); this.floor.o.scale.setScalar(0); this.floor.set(k); this.state.setW(k, 0); moved = true; }
      const wave = this.flash > 0 ? Math.max(0, 1 - Math.abs((1 - this.flash) * s.r * 1.5 - Math.hypot(TILES[i].x, TILES[i].y)) / 1.8) * this.flash * 0.9 : 0; this.state.setX(k, this.wear[k]); this.state.setZ(k, wave);
    }
    if (moved) this.floor.show(); this.state.needsUpdate = true;
    this.drop(this.wedges, this.bits, dt, 1); this.drop(this.rocks, this.stones, dt, 0.8);

    // Where your own shot goes.
    const self = s.players.get(this.k.me), a = this.k.actor(this.k.me), live = !!self?.alive && !!a && (s.phase === "playing" || s.phase === "countdown");
    const hit = live ? targetOf(this.k.me, { x: a.x, y: a.y, aim: a.aim }, s.players, W.range, W.help, 0.5 * this.k.content().world.main.size) : undefined, q = hit && this.k.actor(hit[0]), ready = !!self && self.dashCd <= 0.05, falling = live && self!.tag === FALLING;
    if (live && !this.flights.has(this.k.me)) {
      const way = q ? Math.atan2(q.y - a.y, q.x - a.x) : a.aim, far = q ? Math.hypot(q.x - a.x, q.y - a.y) - 0.8 : 4.6, c = Math.cos(way), z = Math.sin(way), h = falling ? 0.7 : 0.14;
      if (far > 1) this.arcs.add(a.x + c * 0.85, h, a.y + z * 0.85, a.x + c * far, h * 0.5 + 0.08, a.y + z * far, q ? pink : white, { width: q ? 0.2 : 0.13, flow: 2.4, power: (ready ? 0.95 : 0.22) * (q ? 1 : 0.55) });
      if (q) this.ring(q.x, 0.08, q.y, 1.05, pink, 1, 1, ready ? 1 : 0.35);
    }
    this.help.visible = falling; if (falling) { this.help.position.set(a!.x, 2.9 + a!.z, a!.y); this.help.scale.setScalar(1.9 + Math.sin(this.time * 24) * 0.22); if ((this.beat -= dt) <= 0) { this.beat = 0.17; sound("tick", 0.8, 1 + (1 - self!.meter / LONGEST) * 0.9); } }
    for (const b of this.shots) { b.t += dt / 0.34; const k = 1 - b.t, w = 0.34 * k * k; this.arcs.add(b.ax, 0.95, b.ay, b.bx, 0.95, b.by, pink, { width: w, power: k, soft: false }); if (b.hit) { this.arcs.add(b.ax, 0.95, b.ay, b.bx, 0.95, b.by, cyan, { rise: 1.1 * b.t, width: w * 0.5, power: k }); this.arcs.add(b.ax, 0.95, b.ay, b.bx, 0.95, b.by, white, { rise: -0.5 * b.t, width: w * 0.35, power: k * 0.8 }); } }
    this.shots = this.shots.filter((b) => b.t < 1);
    // The crystals fill up before everybody changes places.
    if (trade > 0 && playing) { const n = Math.ceil(s.clock); if (n !== this.count) { this.count = n; sound("tick", 1, 1.5 - n * 0.2); } } else this.count = 0;
    this.crystals.forEach((c, i) => { c.o.rotation.y = this.time * (0.7 + trade * 7); c.o.position.y = 2.5 + Math.sin(this.time * 1.4 + i) * 0.14 + trade * 0.3; c.m.emissiveIntensity = 0.55 + 0.15 * Math.sin(this.time * 2) + trade * 2 + this.flash * 2; c.o.scale.setScalar(1 + this.flash * 0.35 + trade * 0.12); const p = this.islands[i].o.position; if (trade > 0.25 || this.flash > 0.3) for (let k = 0; k < 2; k++) { const u = this.time * 3 + k * 3 + i; this.bolts.add(p.x, p.y + 2.6, p.z, p.x + Math.cos(u) * 1.5, p.y + 2.6 + Math.sin(u * 1.3) * 1.2, p.z + Math.sin(u) * 1.5, pink, 0.07 + trade * 0.05, 0.4, Math.max(trade, this.flash)); } });
    if (this.crystals.length > 1 && trade > 0.5) { const p = this.islands[0].o.position, r = this.islands[1].o.position; this.bolts.add(p.x, p.y + 2.8, p.z, r.x, r.y + 2.8, r.z, pink, 0.13, 1.2, trade); }
    this.islands.forEach((v) => { v.o.position.y = v.y + Math.sin(this.time * 0.6 + v.p) * 0.22; v.o.rotation.z = Math.sin(this.time * 0.4 + v.p * 2) * 0.02; });
    // The whale goes around, and comes up now and then.
    this.whaleAt.value = this.time; const w = this.time * 0.085 + 2.2, wr = s.r * 1.75 + 4, wx = Math.cos(w) * wr, wz = Math.sin(w) * wr * 0.8 - 3; this.whale.position.set(wx, -10.5 + Math.sin(this.time * 0.33) * 2.4, wz); this.whale.rotation.set(0, -w - Math.PI / 2, Math.cos(this.time * 0.33) * 0.16, "YXZ");
    this.arcs.end(); this.arcs.begin(); this.bolts.end(); this.bolts.begin();
    this.rings.mesh.count = this.ringN; this.ringN = 0; this.rings.mesh.instanceMatrix.needsUpdate = this.rings.look.needsUpdate = this.rings.tint.needsUpdate = true;
  }
  private drop(to: Many, list: Bit[], dt: number, size: number): void {
    let any = false; const o = to.o;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (!b.on) { if (to.mesh.count) { o.position.set(0, -900, 0); o.scale.setScalar(0); to.set(i); } continue; } any = true;
      if ((b.wait -= dt) > 0) { o.position.set(b.x, b.y - 0.1, b.z); } else { b.vy -= FALL * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sx * dt; b.rz += b.sz * dt; if (b.y < CLOUDS + 1.5) { b.on = false; if (Math.random() < 0.5) this.k.fx.smoke(b.x, CLOUDS + 2.4, b.z, 1, "#fff0f6", { speed: 1.2, up: 3, size: 1.7, life: 1, alpha: 0.75 }); } o.position.set(b.x, b.y, b.z); }
      o.rotation.set(b.rx, b.ry, b.rz, "XZY"); o.scale.setScalar(size); to.set(i);
    }
    to.show(any ? list.length : 0);
  }

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    if (overview) return this.eye.rest(); const fall = !!self?.alive && self.tag === FALLING;
    return this.eye.at(this.k.state().r, at, this.lastDt, { up: 0.74, tight: fall ? 0.75 : 0, top: 0.8, low: 0.95, wide: 0.9 });
  }

  override event(f: Fx): boolean {
    const F = this.k.fx;
    if (f.k === "out") { const x = f.x + Math.cos(f.a) * 3, y = f.y + Math.sin(f.a) * 3, c = this.k.color(f.id); sound("whistle", f.id === this.k.me ? 1 : 0.35, 1.2); setTimeout(() => { F.smoke(x, CLOUDS + 3, y, 7, "#fff0f6", { speed: 4, up: 6, size: 2, life: 1.2, alpha: 0.9 }); F.burst(x, CLOUDS + 3, y, 8, c, { speed: 4, up: 12, size: 0.3 }); sound("plop", 0.7, 0.7); }, 1050); return false; }
    if (f.k !== "do") return false;
    const mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.45;
    if (f.what === "shot") { this.lastShot = f; const bx = f.x + Math.cos(f.a) * f.n, by = f.y + Math.sin(f.a) * f.n; this.shots.push({ ax: f.x + Math.cos(f.a) * 0.7, ay: f.y + Math.sin(f.a) * 0.7, bx, by, t: 0, hit: false }); const a = this.k.actor(f.id); if (a) { a.own.kick = 1; } F.glow(f.x + Math.cos(f.a), 0.95, f.y + Math.sin(f.a), 1.5, PINK, 0.16, 2.2); play("throw", near); sound("zip", near * 0.5, 1.7); }
    if (f.what === "swap") {
      const l = this.lastShot; if (l && l.k === "do") { const last = this.shots.at(-1); if (last) last.hit = true; this.flights.set(l.id, { ax: l.x, ay: l.y, t: 0, side: 1 }); this.flights.set(f.id, { ax: f.x, ay: f.y, t: 0, side: 1 }); for (const [x, y] of [[f.x, f.y], [l.x, l.y]]) { F.flash(x, y, 1.6, PINK, 0.3, 0.8); F.ring(x, y, 1.7, PINK, 0.35, 0.1, 2); F.sparks(x, 0.9, y, 12, "#ffb8e6", { speed: 7, up: 5, life: 0.5, size: 0.07 }); } }
      const me = mine || l?.k === "do" && l.id === this.k.me; sound("zip", me ? 1 : near); play("dash", me ? 0.8 : near * 0.5, 1.6); if (mine) { F.shake(f.n ? 0.55 : 0.3); navigator.vibrate?.(f.n ? 160 : 60); if (f.n) sound("haha", 0.9); } else if (me && f.n) { F.star(f.x, 1.4, f.y, 1.8, "#a8ffcf"); sound("leap", 1, 1.2); }
    }
    if (f.what === "crack") { play("chip", 0.25); F.dust(f.x, f.y, 2, { size: 0.3 }); }
    if (f.what === "drop") { play("break", 0.12 + this.k.near(f.x, f.y) * 0.3); F.dust(f.x, f.y, 4, { color: "#f6d3b0", speed: 2.4, size: 0.6 }); F.burst(f.x, -0.2, f.y, 5, "#ffb36b", { speed: 3, up: 2, size: 0.2, gravity: 14 }); }
    if (f.what === "fall") { if (mine) { sound("whoom", 1, 1.1); play("boo", 0.5); F.shake(0.2); navigator.vibrate?.(80); } else play("boo", near * 0.4); }
    if (f.what === "deal") { sound("doors", 0.8, 1.3); sound("creak", 0.4, 1.6); }
    if (f.what === "trade") { const last = this.traded; if (last && last.t === this.time) { this.flights.set(f.id, { ax: last.x, ay: last.y, t: 0, side: 1 }); this.flights.set(last.id, { ax: f.x, ay: f.y, t: 0, side: 1 }); this.shots.push({ ax: last.x, ay: last.y, bx: f.x, by: f.y, t: 0, hit: true }); this.traded = null; } else this.traded = { id: f.id, x: f.x, y: f.y, t: this.time }; F.flash(f.x, f.y, 1.8, PINK, 0.35, 0.8); if (mine) { F.shake(0.4); navigator.vibrate?.(90); } }
    if (f.what === "traded") { this.flash = 1; this.traded = null; sound("zip", 1, 0.7); sound("whoom", 0.9, 1.5); play("boom", 0.5, 1); F.shake(0.3); }
    return true;
  }
  private traded: { id: string; x: number; y: number; t: number } | null = null;
  override haunt(): [string, string] { return ["Crack", "Crack the tile below you"]; }
  override buttons(): [string, string] { return ["Swap", ""]; }
  override how(): [string, string] { return ["Swap places with whoever you aim at", ""]; }
  override ready(p: Player): number { const W = this.k.content().swapshot.main; return 1 - p.dashCd / (p.tag === FALLING ? W.pauseAir : W.pause); }
  override plate(p: Player): string { return p.tag === FALLING ? "!!!" : ""; }
  override status(p?: Player): string {
    const s = this.k.state(); if (!p?.alive || s.phase !== "playing") return "";
    if (p.tag === FALLING) return "Shoot somebody!";
    if (s.beat === TRADE && p.hold) return "You trade places. Stand somewhere bad!";
    return s.timer < 7 ? "Keep moving, the stones break" : "";
  }
}
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), HOT = new THREE.Color("#ffb48a"), HOT_RING = new THREE.Color("#ff5a3a");

// ---------------------------------------------------------------- shapes

/** One six-sided shape after the other, from the middle of the top to the tip below. Each with a colour. */
function tileShape(): THREE.BufferGeometry {
  const R = (2 / Math.sqrt(3)) * 0.975, rows: [r: number, y: number, c: string][] = [[0, 0, "#ffffff"], [0.6, 0, "#ffffff"], [0.62, -0.035, "#c98f6a"], [0.66, -0.035, "#c98f6a"], [0.68, 0, "#fff6e4"], [0.9, 0, "#fff6e4"], [0.985, -0.07, "#ffffff"], [1, -0.12, "#fff2da"], [1, -0.4, "#e0b088"], [0.93, -0.45, "#a86f62"], [0.93, -0.62, "#c98a62"], [0.86, -0.7, "#7d5478"], [0.7, -1.1, "#93628a"], [0.42, -1.6, "#7a5080"], [0.1, -2.15, "#5f4070"], [0, -2.2, "#5f4070"]];
  const at: number[] = [], rgb: number[] = [], c = new THREE.Color(), p = (r: number, y: number, k: number, i: number) => { const a = ((k % 6) * Math.PI) / 3, j = i > 10 ? 1 + Math.sin((k % 6) * 2.7 + i * 1.9) * 0.16 : 1, h = i > 11 ? Math.sin((k % 6) * 4.1 + i) * 0.1 : 0; return [Math.sin(a) * r * R * j, y + h, Math.cos(a) * r * R * j]; };
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 6; k++) { const [r0, y0] = rows[i], [r1, y1, col] = rows[i + 1], A = p(r0, y0, k, i), B = p(r0, y0, k + 1, i), C = p(r1, y1, k, i + 1), D = p(r1, y1, k + 1, i + 1); c.set(col); for (const v of [A, C, D, A, D, B]) { at.push(...v); rgb.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.computeVertexNormals(); return g;
}
/** A sixth of a tile, with rock under it. */
function wedge(): THREE.BufferGeometry {
  const R = (2 / Math.sqrt(3)) * 0.95, at: number[] = [], rgb: number[] = [], c = new THREE.Color(), a: [number, number][] = [[0, 0], [0, R], [Math.sin(Math.PI / 3) * R, Math.cos(Math.PI / 3) * R]], low = a.map(([x, z]) => [x * 0.72 + 0.12, z * 0.72 + 0.12]), tri = (p: number[], q: number[], r: number[], col: string) => { c.set(col); at.push(...p, ...q, ...r); for (let i = 0; i < 3; i++) rgb.push(c.r, c.g, c.b); };
  const T = a.map(([x, z]) => [x, 0, z]), M = a.map(([x, z]) => [x, -0.42, z]), L = low.map(([x, z], i) => [x, -0.8 - i * 0.12, z]); tri(T[0], T[1], T[2], "#fff6e4"); tri(L[0], L[2], L[1], "#7d5478");
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; tri(T[i], M[i], M[j], "#ffb27a"); tri(T[i], M[j], T[j], "#ffb27a"); tri(M[i], L[i], L[j], "#93628a"); tri(M[i], L[j], M[j], "#93628a"); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.computeVertexNormals(); return g;
}
/** A lump of stone that gets thinner below. */
function rock(seed: number): THREE.BufferGeometry { const g = new THREE.IcosahedronGeometry(1, 2), p = g.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.2 * Math.sin(x * 4.3 + seed) * Math.sin(z * 5.1 + seed * 2) + 0.12 * Math.sin(y * 7 + x * 5); const w = y < 0 ? 1 - y * y * 0.35 : 1; p.setXYZ(i, x * n * w, (y > 0.2 ? 0.2 + (y - 0.2) * 0.35 : y * 1.1) * n, z * n * w); } g.computeVertexNormals(); return g; }
function capShape(): THREE.BufferGeometry { const p: THREE.Vector2[] = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2); p.push(new THREE.Vector2(Math.cos(a), Math.sin(a) * 0.66)); } p.unshift(new THREE.Vector2(0.9, -0.05), new THREE.Vector2(0.99, -0.07)); return new THREE.LatheGeometry(p, 36); }
function stemShape(): THREE.BufferGeometry { return new THREE.LatheGeometry([[0.34, -1], [0.22, -0.7], [0.17, -0.35], [0.2, -0.1], [0.32, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 18); }
function whaleShape(): THREE.BufferGeometry {
  const at: number[] = [], rgb: number[] = [], index: number[] = [], c = new THREE.Color(), top = new THREE.Color("#2f7fb8"), low = new THREE.Color("#e6f4f0"), N = 26, K = 20;
  for (let i = 0; i <= N; i++) { const t = i / N, x = 3 - t * 6.4, r = t < 0.02 ? 0.02 : 1.12 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.62))), 0.8) * (1 - t * 0.35) + 0.05; for (let k = 0; k <= K; k++) { const a = (k / K) * Math.PI * 2, y = Math.sin(a), z = Math.cos(a); at.push(x, y * r * 0.86, z * r); c.copy(low).lerp(top, THREE.MathUtils.smoothstep(y + Math.sin(x * 3) * 0.06, -0.42, -0.2)); rgb.push(c.r, c.g, c.b); if (i < N && k < K) { const o = i * (K + 1) + k; index.push(o, o + 1, o + K + 1, o + 1, o + K + 2, o + K + 1); } } }
  const fin = (pts: [number, number, number][]) => { for (const s of [-1, 1]) for (const up of [0.05, -0.05]) { const o = at.length / 3; for (const [x, y, z] of pts) { at.push(x, y + up, z * s); c.copy(top).multiplyScalar(0.9); rgb.push(c.r, c.g, c.b); } for (let i = 1; i + 1 < pts.length; i++) if (s * up > 0) index.push(o, o + i, o + i + 1); else index.push(o, o + i + 1, o + i); } };
  fin([[1.2, -0.3, 0.85], [0.5, -0.5, 2.5], [-0.1, -0.5, 2.6], [0.1, -0.3, 0.9]]); fin([[-2.9, 0, 0.05], [-3.5, 0.05, 1.35], [-4.2, 0.1, 1.6], [-3.75, 0.05, 0.6], [-3.5, 0, 0]]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
function jellyShape(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), at = [...dome.getAttribute("position").array], up = [...dome.getAttribute("normal").array], index = [...dome.index!.array], leg = new Array(at.length / 3).fill(0); dome.dispose();
  for (let l = 0; l < 7; l++) { const a = (l / 7) * 6.283, r = l % 2 ? 0.62 : 0.35, x = Math.cos(a) * r, z = Math.sin(a) * r, n = 8, o = at.length / 3, long = 1.7 + (l % 3) * 0.6; for (let i = 0; i <= n; i++) { const t = i / n, w = 0.09 * (1 - t * 0.8); for (const s of [-1, 1]) { at.push(x - Math.sin(a) * w * s, -t * long, z + Math.cos(a) * w * s); up.push(Math.cos(a), 0, Math.sin(a)); leg.push(Math.max(0.01, t)); } if (i < n) { const b = o + i * 2; index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("leg", new THREE.Float32BufferAttribute(leg, 1)); g.setIndex(index); return g;
}
/** Red = when a line shows, from the middle to the edge. Green = the line. Blue = stains in the stone. */
function crackArt(g: CanvasRenderingContext2D, s: number): void {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = "rgb(255,0,128)"; g.fillRect(0, 0, s, s); g.lineCap = "round";
  for (let i = 0; i < 260; i++) { const v = 90 + Math.floor(rnd() * 90); g.fillStyle = `rgba(255,0,${v},0.25)`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 8 + rnd() * 34, 6 + rnd() * 20, rnd() * 3, 0, 7); g.fill(); }
  const walk = (x: number, y: number, a: number, w: number, from: number, steps: number) => { for (let i = 0; i < steps; i++) { const nx = x + Math.cos(a) * s * 0.032, ny = y + Math.sin(a) * s * 0.032, far = Math.min(1, from + (i / steps) * (0.95 - from)); g.strokeStyle = `rgb(${Math.floor(far * 235)},255,60)`; g.lineWidth = Math.max(2, w * (1 - (i / steps) * 0.7)); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (rnd() - 0.5) * 1.05; if (rnd() < 0.24 && w > 4) walk(x, y, a + (rnd() < 0.5 ? 0.9 : -0.9), w * 0.6, far, Math.floor((steps - i) * 0.7)); } };
  for (let i = 0; i < 6; i++) walk(s / 2 + (rnd() - 0.5) * 20, s / 2 + (rnd() - 0.5) * 20, (i / 6) * 6.283 + rnd() * 0.6, 15, 0.02, 14);
}
