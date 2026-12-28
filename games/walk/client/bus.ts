import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import { AIR } from "./air.ts";
import { G, drawn, mat, put, still } from "./shapes.ts";

const B = G.box, S = G.ball, T = G.tube;
const POOL = drawn(256, (g, s) => { for (const y of [0.4, 0.6]) { const r = g.createRadialGradient(s * 0.2, s * y, 0, s * 0.35, s * y, s * 0.6); r.addColorStop(0, "#ffffffcc"); r.addColorStop(0.45, "#ffffff44"); r.addColorStop(1, "#ffffff00"); g.save(); g.translate(0, s * y * 0.55); g.scale(1, 0.45); g.fillStyle = r; g.fillRect(0, 0, s, s * 2); g.restore(); } g.globalCompositeOperation = "destination-in"; const e = g.createLinearGradient(0, 0, s, 0); e.addColorStop(0, "#fff0"); e.addColorStop(0.1, "#fff"); e.addColorStop(0.5, "#fffa"); e.addColorStop(1, "#fff0"); g.fillStyle = e; g.fillRect(0, 0, s, s); const v = g.createLinearGradient(0, 0, 0, s); v.addColorStop(0, "#fff0"); v.addColorStop(0.25, "#fff"); v.addColorStop(0.75, "#fff"); v.addColorStop(1, "#fff0"); g.fillStyle = v; g.fillRect(0, 0, s, s); });
const CONE = new THREE.CylinderGeometry(0.2, 1, 1, 20, 6, true).rotateZ(Math.PI / 2).translate(0.5, 0, 0);
const ease = (v: number, to: number, k: number, dt: number) => v + (to - v) * (1 - Math.exp(-k * dt));

export interface Mood { speed: number; angry: boolean; /** 0..1: how close it is to somebody. */ close: number; rain: number; door: boolean; /** Seconds since the horn. */ horn: number; /** Full beam, right before and during a chase. */ hunt: boolean; /** How much the road turns, for leaning over. */ bend: number; /** Whom the driver looks at, as seen from the bus. */ at: THREE.Vector3 | null; night: number }

/** A stick from one place to another. */
function rod(to: THREE.Object3D, m: THREE.Material, a: [number, number, number], b: [number, number, number], r: number, shadow = false): THREE.Mesh {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), o = put(to, T, m, 0, 0, 0, [r, d.length(), r], shadow); o.position.copy(p).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o;
}
/** Shapes in one, each with its own colour. For things that there are many of. */
function painted(list: [THREE.BufferGeometry, string, THREE.Matrix4][]): THREE.BufferGeometry {
  return mergeGeometries(list.map(([g, color, m]) => { const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m), n = q.getAttribute("position").count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal") q.deleteAttribute(k); q.setAttribute("color", new THREE.BufferAttribute(a, 3)); return q; }))!;
}
const place = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z);
/** The glass: what is in the sky slides over it, and at an angle you see less of what is behind it. */
const GLASS = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { night: AIR.night, slide: { value: 0 } },
  vertexShader: "varying vec3 n, v, at; void main() { at = position; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
  fragmentShader: "varying vec3 n, v, at; uniform float night, slide; void main() { float f = pow(1. - abs(dot(normalize(n), normalize(v))), 3.), s = fract((at.x + at.z * .8 + at.y * .55) * .36 + slide), streak = smoothstep(.0, .02, s) * smoothstep(.16, .13, s) + .6 * smoothstep(.2, .22, s) * smoothstep(.27, .25, s); vec3 sky = mix(vec3(1., .74, .6), vec3(.3, .38, .8), night); float a = .07 + f * .5 + streak * .13; gl_FragColor = vec4(sky * (.75 + streak * .6), a);\n#include <colorspace_fragment>\n}" });
const WALL = 1.3, SILL = 1.72, TOP = 3.02, ROWS = 6, SEAT = 1.17, FIRST = -2.35;

/**
 * The last bus. It has a face: tired eyelids over its lamps, a mouth that opens when it honks, wipers, and a driver who
 * looks at whoever is next. Whoever is inside presses their nose against the window. +x is its front, and its front is at 0.
 */
export class Bus {
  readonly obj = new THREE.Group();
  readonly light = new THREE.SpotLight("#ffe0a4", 0, 60, 0.62, 0.75, 1.15);
  private body = new THREE.Group(); private wheels: THREE.Object3D[] = []; private lids: THREE.Group[] = []; private eyes: THREE.Mesh[] = []; private beams: THREE.Mesh[] = []; private wipers: THREE.Group[] = []; private leaves: THREE.Group[] = []; private mouth = new THREE.Group();
  private arm = new THREE.Group(); private driver = new THREE.Group(); private head = new THREE.Group(); private pupils: THREE.Mesh[] = []; private brows: THREE.Mesh[] = []; private wheel = new THREE.Group();
  private folk: THREE.InstancedMesh; private faces: THREE.InstancedMesh;
  private who = ""; private colors: string[] = []; private o = new THREE.Object3D(); private shut = 0; private open = 0; private wipe = 0; private jaw = 0; private full = 0;
  /** How far it dives and leans, on springs, and how fast it went. */
  private dive = 0; private diveV = 0; private tip = 0; private tipV = 0; private was = 0;
  constructor() {
    const f = new THREE.Group(), red = mat("#d2413a", { rough: 0.32 }), deep = mat("#8f2830", { rough: 0.4 }), cream = mat("#f6e8c8", { rough: 0.4 }), dark = mat("#221f2e", { rough: 0.5 }), chrome = mat("#d3d6e2", { metal: 0.8, rough: 0.22 }), wood = mat("#a8744a"), wall = mat("#c9a878"), seat = mat("#3f7a6c"), seat2 = mat("#d98a3a"), pole = mat("#f2b83c"), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.12, 0.62) });
    this.obj.add(this.body); this.body.add(f);
    // The lower half, with a cream belt, a dark skirt and arches for the wheels.
    put(f, bevel(9.15, 0.94, 2.66, 0.16), red, -4.6, 1.2, 0); put(f, bevel(9.2, 0.14, 2.72, 0.05), cream, -4.6, 1.7, 0); put(f, bevel(9.18, 0.07, 2.7, 0.03), cream, -4.6, 0.98, 0); put(f, bevel(9.0, 0.34, 2.56, 0.08), deep, -4.6, 0.56, 0);
    for (const x of [-1.95, -7.2]) for (const z of [-1, 1]) { put(f, T, dark, x, 0.56, z * 1.27, [0.68, 0.16, 0.68]).rotation.x = Math.PI / 2; const arch = put(f, new THREE.TorusGeometry(0.68, 0.055, 8, 20, Math.PI), cream, x, 0.56, z * 1.35); arch.rotation.y = z > 0 ? 0 : Math.PI; }
    // The roof: a loaf of bread, with a gutter.
    put(f, bevel(9.1, 0.34, 2.66, 0.12), red, -4.6, TOP + 0.14, 0); put(f, bevel(9.2, 0.07, 2.76, 0.03), cream, -4.6, TOP + 0.02, 0); put(f, bevel(8.95, 0.42, 2.46, 0.2), cream, -4.6, TOP + 0.38, 0); put(f, bevel(8.3, 0.24, 1.8, 0.11), cream, -4.6, TOP + 0.62, 0);
    // Posts between the windows, and the back with a window of its own.
    for (const z of [-1, 1]) { for (let i = 0; i <= ROWS; i++) put(f, bevel(0.13, TOP - SILL + 0.1, 0.12, 0.04), red, -1.72 - i * SEAT - (i === ROWS ? 0.2 : 0), (SILL + TOP) / 2, z * (WALL - 0.05)); put(f, B, chrome, -5.4, SILL + 0.09, z * (WALL + 0.01), [7.2, 0.03, 0.03], false); }
    put(f, bevel(0.16, TOP - SILL + 0.1, 0.62, 0.05), red, -9.08, (SILL + TOP) / 2, -1); put(f, bevel(0.16, TOP - SILL + 0.1, 0.62, 0.05), red, -9.08, (SILL + TOP) / 2, 1); put(f, bevel(0.16, 0.3, 2.5, 0.05), red, -9.08, TOP - 0.05, 0);
    // Inside: a wooden floor, lamps, seats in two colours, and yellow poles.
    put(f, B, wood, -4.7, 1.28, 0, [8.7, 0.06, 2.4], false); put(f, B, wood, -4.85, 1.775, 0, [8.3, 0.02, 2.5], false); put(f, B, wall, -4.7, 1.5, 1.22, [8.7, 0.42, 0.03], false); put(f, B, wall, -4.7, 1.5, -1.22, [8.7, 0.42, 0.03], false); put(f, B, wall, -4.7, TOP - 0.05, 0, [8.7, 0.04, 2.4], false);
    for (const z of [-0.5, 0.5]) put(f, B, warm, -5.1, TOP - 0.085, z, [7.2, 0.025, 0.12], false);
    for (let i = 0; i < ROWS; i++) for (const z of [-0.72, 0.72]) { const x = FIRST - i * SEAT; put(f, bevel(0.13, 0.72, 0.78, 0.06), (i + (z > 0 ? 1 : 0)) % 2 ? seat : seat2, x - 0.32, 1.98, z, 1, false); put(f, bevel(0.44, 0.13, 0.78, 0.05), (i + (z > 0 ? 1 : 0)) % 2 ? seat : seat2, x - 0.08, 1.66, z, 1, false); put(f, B, chrome, x - 0.32, 2.36, z, [0.04, 0.04, 0.6], false); }
    for (const [x, z] of [[-2.0, 0.25], [-4.3, -0.25], [-6.6, 0.25]]) rod(f, pole, [x, 1.3, z], [x, TOP - 0.05, z], 0.025); rod(f, pole, [-1.9, 2.82, 0.28], [-8.6, 2.82, 0.28], 0.02);
    // The cab: a dashboard, a low wall behind the driver, and posts at the corners.
    put(f, B, wall, -1.66, 1.78, -0.7, [0.06, 0.96, 1.05], false); put(f, bevel(0.62, 0.3, 2.42, 0.08), dark, -0.34, 1.74, 0, 1, false); put(f, B, dark, -0.25, 1.92, -0.5, [0.3, 0.12, 0.7], false); for (let i = 0; i < 3; i++) put(f, S, mat(["#8dff9a", "#ffd166", "#ff6a5a"][i], { glow: 1 }), -0.4, 1.95, -0.7 + i * 0.13, 0.025, false);
    for (const z of [-1, 1]) { put(f, bevel(0.15, TOP - SILL + 0.1, 0.15, 0.05), red, -0.1, (SILL + TOP) / 2, z * (WALL - 0.07)); } put(f, B, dark, -0.045, (SILL + TOP) / 2, 0, [0.04, TOP - SILL, 0.05], false); put(f, bevel(0.12, 0.1, 2.5, 0.04), dark, -0.05, SILL + 0.06, 0, 1, false);
    // The face
    put(f, bevel(0.24, 0.24, 2.8, 0.09), chrome, 0.09, 0.42, 0); for (const z of [-0.7, 0.7]) put(f, bevel(0.12, 0.34, 0.14, 0.04), dark, 0.2, 0.45, z); put(f, B, mat("#ffe9a0"), 0.225, 0.42, 0, [0.02, 0.17, 0.5], false);
    put(f, bevel(0.2, 0.5, 2.0, 0.08), dark, -0.05, TOP + 0.28, 0); put(f, new THREE.PlaneGeometry(1.8, 0.38).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: SIGN, color: new THREE.Color(1.5, 1.5, 1.5) }), 0.056, TOP + 0.28, 0, 1, false); put(f, bevel(0.3, 0.06, 2.1, 0.02), red, 0.02, TOP + 0.55, 0);
    for (const z of [-1, 1]) {
      put(f, puck(0.37, 0.24, 0.08, 28).clone().rotateZ(-Math.PI / 2), chrome, 0.02, 1.1, z * 0.9);
      const e = put(this.body, new THREE.SphereGeometry(0.28, 20, 14), new THREE.MeshBasicMaterial({ color: "#fff1c8" }), 0.05, 1.1, z * 0.9, [0.55, 1, 1], false); this.eyes.push(e);
      const lid = new THREE.Group(), l = put(lid, new THREE.SphereGeometry(0.325, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0, 0, [0.62, 1, 1]); l.castShadow = false; lid.position.set(0.06, 1.1, z * 0.9); this.body.add(lid); this.lids.push(lid);
      put(f, S, mat("#ff9a3c", { glow: 0.5 }), 0.0, 0.72, z * 1.16, [0.06, 0.1, 0.1]);
      // Mirrors like ears, on two brackets each.
      const m: [number, number, number] = [0.3, 2.5, z * 1.62]; rod(f, dark, [-0.08, TOP + 0.02, z * 1.26], [m[0], m[1] + 0.32, m[2]], 0.026, true); rod(f, dark, [-0.08, 2.25, z * 1.28], [m[0], m[1] - 0.18, m[2]], 0.022); rod(f, dark, [m[0], m[1] + 0.34, m[2]], [m[0], m[1] - 0.2, m[2]], 0.026);
      put(f, bevel(0.11, 0.54, 0.3, 0.05), red, m[0] + 0.03, m[1], m[2]); put(f, B, chrome, m[0] - 0.032, m[1], m[2], [0.012, 0.46, 0.23], false);
      const c = new THREE.Mesh(CONE, BEAM); c.position.set(0.3, 1.08, z * 0.9); c.scale.set(16, 1.7, 1.9); c.rotation.set(0, -z * 0.06, 0.03); c.renderOrder = 4; this.body.add(c); this.beams.push(c);
      const w = new THREE.Group(); put(w, B, dark, 0, 0.4, 0, [0.03, 0.84, 0.03], false); put(w, B, dark, 0.01, 0.6, 0, [0.03, 0.66, 0.05], false); still(w); w.position.set(0.04, SILL + 0.1, z * 0.56 - 0.3); this.body.add(w); this.wipers.push(w);
      // A name on both sides, a number, and small lamps along the bottom.
      const name = put(f, new THREE.PlaneGeometry(3.7, 0.46), new THREE.MeshStandardMaterial({ map: SIDE, transparent: true, roughness: 0.4, emissive: "#f6e8c8", emissiveMap: SIDE, emissiveIntensity: 0.35 }), -4.55, 1.33, z * 1.336, 1, false); name.rotation.y = z > 0 ? 0 : Math.PI;
      for (let i = 0; i < 4; i++) put(f, S, mat("#ffb347", { glow: 0.8 }), -3 - i * 1.3, 0.8, z * 1.33, [0.06, 0.035, 0.02], false); put(f, bevel(0.05, 0.3, 0.2, 0.02), mat("#ff3a30", { glow: 1.2 }), -9.2, 1.1, z * 0.95, 1, false);
    }
    this.mouth.position.set(0.05, 0.74, 0); put(this.mouth, bevel(0.1, 0.38, 1.05, 0.05), dark, 0, 0, 0, 1, false); for (let i = 0; i < 4; i++) put(this.mouth, B, chrome, 0.055, -0.12 + i * 0.08, 0, [0.03, 0.025, 0.95], false); still(this.mouth); this.body.add(this.mouth);
    put(f, B, chrome, 0.03, 1.36, 0, [0.05, 0.05, 0.9]); put(f, S, chrome, 0.05, 1.46, 0, [0.05, 0.1, 0.1]);
    // Roof lamps like pimples, luggage that nobody came back for, a hatch, and an exhaust that smokes
    for (const z of [-0.8, 0, 0.8]) put(f, S, mat("#ffb347", { glow: 0.9 }), -0.4, TOP + 0.62, z, [0.09, 0.07, 0.09], false); for (const z of [-0.75, 0.75]) rod(f, chrome, [-4.4, TOP + 0.84, z], [-7.4, TOP + 0.84, z], 0.022); put(f, bevel(1.1, 0.42, 0.8, 0.08), mat("#7a5238"), -5.2, TOP + 0.94, -0.3); put(f, bevel(0.8, 0.34, 0.6, 0.06), mat("#4a7a6a"), -6.3, TOP + 0.9, 0.3); put(f, bevel(0.6, 0.3, 0.7, 0.1), mat("#c9556a"), -7, TOP + 0.88, -0.3);
    put(f, T, dark, -8.9, 0.3, 0.8, [0.08, 0.6, 0.08]).rotation.z = Math.PI / 2;
    still(f, true); for (const m of f.children) m.userData.keep = true;
    // All the glass in one: the windscreen, both sides and the back.
    const pane = (w: number, h: number, x: number, y: number, z: number, turn: number) => new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z), mid = (SILL + TOP) / 2, high = TOP - SILL;
    const glass = put(this.body, mergeGeometries([pane(2.44, high, 0, mid, 0, Math.PI / 2), pane(1.3, 0.8, -9.12, mid, 0, -Math.PI / 2), ...[-1, 1].flatMap((z) => [...Array.from({ length: ROWS }, (_, i) => pane(SEAT - 0.1, high, -1.72 - (i + 0.5) * SEAT, mid, z * (WALL + 0.005), z > 0 ? 0 : Math.PI)), ...(z < 0 ? [pane(1.4, high, -0.9, mid, -WALL, Math.PI)] : [])])])!, GLASS, 0, 0, 0, 1, false); glass.renderOrder = 5;
    // Doors that fold open, with glass of their own
    put(this.body, B, dark, -1.02, 1.52, 1.2, [1.06, 2.2, 0.03], false).visible = false;
    for (const s of [-1, 1]) { const d = new THREE.Group(), x = s * -0.26; put(d, bevel(0.52, 0.94, 0.06, 0.03), red, x, -0.62, 0); put(d, bevel(0.52, 0.12, 0.06, 0.03), red, x, 1.1, 0); for (const k of [-1, 1]) put(d, bevel(0.07, 1.4, 0.06, 0.02), red, x + k * 0.225, 0.48, 0); put(d, B, cream, x, -0.62, 0.032, [0.34, 0.6, 0.012], false); rod(d, chrome, [x + s * 0.16, -0.1, 0.07], [x + s * 0.16, 0.5, 0.07], 0.018); still(d); d.position.set(-1.02 + s * 0.52, 1.56, 1.35); this.body.add(d); this.leaves.push(d); }
    this.makeDriver();
    for (const [x, z] of [[-1.95, 1.14], [-1.95, -1.14], [-7.2, 1.14], [-7.2, -1.14]]) { const w = new THREE.Group(), r = puck(0.52, 0.36, 0.1, 28).clone().rotateX(Math.PI / 2); w.position.set(x, 0.52, z); put(w, r, dark); put(w, T, cream, 0, 0, Math.sign(z) * 0.165, [0.31, 0.05, 0.31]).rotation.x = Math.PI / 2; put(w, T, red, 0, 0, Math.sign(z) * 0.18, [0.24, 0.07, 0.24]).rotation.x = Math.PI / 2; for (let i = 0; i < 5; i++) put(w, S, chrome, Math.cos(i * 1.257) * 0.15, Math.sin(i * 1.257) * 0.15, Math.sign(z) * 0.215, 0.035, false); put(w, S, chrome, 0, 0, Math.sign(z) * 0.2, [0.08, 0.08, 0.05], false); still(w); this.obj.add(w); this.wheels.push(w); }
    if (software) { const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: POOL, color: "#ffdf9a", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.set(7.6, 0.1, 0); this.obj.add(pool); } else { this.light.position.set(0.7, 3.5, 0); this.light.target.position.set(15, 0, 0); this.obj.add(this.light, this.light.target); }
    // Whoever is on the bus, against the window: a head and two hands in their own colour, and a face.
    const own = painted([[S, "#ffffff", place(0, 0, 0, 0.33, 0.33, 0.3)], [G.plush, "#c8c8c8", place(0, -0.52, -0.06, 0.5, 0.5, 0.34)], [S, "#8f8f8f", place(-0.36, -0.12, 0.2, 0.085, 0.1, 0.05)], [S, "#8f8f8f", place(0.36, -0.12, 0.2, 0.085, 0.1, 0.05)]]);
    const face = painted([[S, "#0b0e1a", place(0, -0.02, 0.13, 0.27, 0.2, 0.17)], [S, "#ffffff", place(-0.1, 0, 0.29, 0.042, 0.075, 0.02)], [S, "#ffffff", place(0.1, 0, 0.29, 0.042, 0.075, 0.02)], [S, "#ff9aa8", place(0, -0.13, 0.275, 0.05, 0.035, 0.03)]]);
    this.folk = new THREE.InstancedMesh(own, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#ffffff", emissiveIntensity: 0.02 }), 12); this.faces = new THREE.InstancedMesh(face, new THREE.MeshBasicMaterial({ vertexColors: true }), 12);
    this.folk.count = this.faces.count = 0; this.folk.frustumCulled = this.faces.frustumCulled = false; this.body.add(this.folk, this.faces);
    this.obj.traverse((o) => { if (!o.userData.keep) o.castShadow = false; });
  }
  /** Sits low behind the wheel, with both hands on it. A cap, a moustache, and eyes that have seen a lot. */
  private makeDriver(): void {
    const d = this.driver, h = this.head, blue = mat("#2c3f78"), skin = mat("#e6a681"), dark = mat("#2a1f28"), b = new THREE.Group();
    put(b, G.plush, blue, 0, 0.1, 0, [0.5, 0.78, 0.8], false); put(b, G.plush, mat("#f4f1ea"), 0.2, 0.3, 0, [0.16, 0.3, 0.24], false); put(b, B, mat("#cf3f36"), 0.29, 0.2, 0, [0.03, 0.3, 0.09], false); put(b, G.plush, dark, -0.3, 0.1, 0, [0.16, 1.1, 0.7], false); for (const z of [-1, 1]) put(b, S, blue, 0.02, 0.34, z * 0.36, [0.17, 0.15, 0.13], false);
    for (const z of [-1, 1]) { rod(b, blue, [0.02, 0.34, z * 0.4], [0.28, 0.08, z * 0.44], 0.095); rod(b, blue, [0.28, 0.08, z * 0.44], [0.53, 0.26, z * 0.27], 0.085); put(b, S, blue, 0.28, 0.08, z * 0.44, 0.095, false); put(b, S, mat("#f4f1ea"), 0.52, 0.255, z * 0.275, 0.09, false); put(b, S, skin, 0.58, 0.29, z * 0.25, 0.1, false); } still(b); d.add(b);
    // One arm more, straight at the windscreen, with a finger that means you.
    rod(this.arm, blue, [0.02, 0.4, 0.4], [0.5, 0.5, 0.5], 0.1); put(this.arm, S, mat("#f4f1ea"), 0.52, 0.505, 0.5, 0.115, false); put(this.arm, S, skin, 0.62, 0.52, 0.5, [0.13, 0.11, 0.12], false); rod(this.arm, skin, [0.62, 0.54, 0.5], [0.86, 0.6, 0.48], 0.042); put(this.arm, S, skin, 0.86, 0.6, 0.48, 0.043, false); still(this.arm); this.arm.visible = false; d.add(this.arm);
    const f = new THREE.Group(); put(f, S, skin, 0, 0, 0, [0.31, 0.34, 0.31], false); put(f, S, skin, 0.31, -0.04, 0, [0.12, 0.1, 0.11], false); for (const z of [-1, 1]) { put(f, S, skin, 0, -0.02, z * 0.31, [0.08, 0.11, 0.06], false); put(f, S, mat("#ffffff"), 0.24, 0.05, z * 0.115, [0.06, 0.085, 0.08], false); put(f, S, mat("#c98a72"), 0.245, -0.035, z * 0.115, [0.05, 0.02, 0.08], false); put(f, G.plush, dark, 0.3, -0.15, z * 0.1, [0.1, 0.1, 0.24], false).rotation.x = z * 0.35; put(f, G.plush, dark, -0.02, 0.02, z * 0.285, [0.2, 0.2, 0.06], false); }
    put(f, G.coin, blue, -0.02, 0.26, 0, [0.35, 0.15, 0.35], false); put(f, G.coin, blue, -0.03, 0.35, 0, [0.4, 0.08, 0.4], false); put(f, G.coin, dark, 0.25, 0.205, 0, [0.2, 0.04, 0.26], false); put(f, S, mat("#ffd36a", { glow: 0.4 }), 0.33, 0.285, 0, 0.045, false); still(f); h.add(f);
    for (const z of [-1, 1]) { this.pupils.push(put(h, S, dark, 0.292, 0.045, z * 0.115, [0.018, 0.042, 0.04], false)); this.brows.push(put(h, G.plush, dark, 0.27, 0.145, z * 0.115, [0.05, 0.045, 0.15], false)); }
    h.position.set(0.06, 0.7, 0); d.add(h); d.position.set(-1.12, SEAT_Y, -0.52); d.scale.setScalar(0.94); this.body.add(d);
    put(this.wheel, G.ring, dark, 0, 0, 0, [0.29, 0.4, 0.29], false); put(this.wheel, B, dark, 0, 0, 0, [0.52, 0.03, 0.05], false); put(this.wheel, B, dark, 0, 0, 0, [0.05, 0.03, 0.52], false); put(this.wheel, G.coin, mat("#cf3f36"), 0, 0.02, 0, [0.09, 0.05, 0.09], false); still(this.wheel); this.wheel.position.set(-0.54, SEAT_Y + 0.27, -0.52); this.wheel.rotation.z = -0.85; this.body.add(this.wheel);
  }
  /** You. */
  point(on: boolean): void { this.arm.visible = on; }
  /** The people inside, each at a window of their own. */
  passengers(colors: string[]): void {
    const key = colors.join(); if (key === this.who) return; this.who = key; this.colors = colors.slice(0, 12); this.folk.count = this.faces.count = this.colors.length;
    const c = new THREE.Color(); this.colors.forEach((k, i) => this.folk.setColorAt(i, c.set(k))); if (this.folk.instanceColor) this.folk.instanceColor.needsUpdate = true;
  }
  update(m: Mood, dt: number, now: number): void {
    const { speed, angry, close, night } = m, o = this.o, live = angry || m.hunt, h = Math.min(dt, 0.03);
    for (const w of this.wheels) w.rotation.z -= (speed / 0.52) * dt;
    // Soft springs: the nose goes down when it brakes and up when it goes, it leans over in bends, and shakes when it stands.
    const push = Math.max(-9, Math.min(9, (speed - this.was) / Math.max(dt, 0.004))); this.was = speed;
    this.diveV += (push * 0.045 - this.dive * 70 - this.diveV * 6) * h; this.dive += this.diveV * h; this.dive = Math.max(-0.07, Math.min(0.07, this.dive));
    this.tipV += (-m.bend * speed * speed * 2.2 - this.tip * 46 - this.tipV * 5) * h; this.tip += this.tipV * h; this.tip = Math.max(-0.09, Math.min(0.09, this.tip));
    const stand = speed < 0.5 ? 1 : 0, idle = Math.sin(now * 31) * (0.006 + stand * 0.008), bump = Math.abs(Math.sin(now * 2.3)) ** 6 * 0.035 * Math.min(1, speed / 3);
    this.body.position.y = idle + bump + (angry ? Math.abs(Math.sin(now * 21)) * 0.05 : 0) - Math.abs(this.dive) * 0.4;
    this.body.rotation.z = this.dive + Math.sin(now * 2.1) * 0.004 + (angry ? Math.sin(now * 17) * 0.008 : 0); this.body.rotation.x = this.tip + Math.sin(now * 1.3) * 0.006 + stand * Math.sin(now * 27) * 0.003;
    // Half asleep, wide awake when somebody is close, and angry when it chases.
    this.full = ease(this.full, m.hunt ? 1 : 0, 10, dt);
    const blink = !live && (Math.sin(now * 0.9) > 0.985 || Math.sin(now * 0.37 + 2) > 0.992) ? 1 : 0, want = blink ? 1.5 : live ? 0.5 : 0.8 - close * 0.45; this.shut = ease(this.shut, want, blink ? 30 : 9, dt);
    this.lids.forEach((l, i) => { const s = i ? 1 : -1; l.rotation.z = -this.shut + 0.35; l.rotation.x = ease(l.rotation.x, s * (live ? -0.46 : 0.2 - close * 0.3), 9, dt); });
    this.jaw = ease(this.jaw, m.horn < 0.8 ? 1 : m.hunt ? 0.3 : 0, 16, dt); this.mouth.scale.set(1 + this.jaw * 0.6, 1 + this.jaw * 0.8, 1 + this.jaw * 0.1); this.mouth.position.y = 0.74 - this.jaw * 0.03;
    this.wipe += dt * (m.rain > 0.2 ? 4.6 : angry ? 7 : 0); const w = m.rain > 0.2 || angry ? Math.sin(this.wipe) * 0.66 : 1.36; for (const p of this.wipers) p.rotation.x = ease(p.rotation.x, w, 12, dt);
    this.open = ease(this.open, m.door ? 1 : 0, 7, dt); this.leaves.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * this.open * 1.45; });
    // The one at the wheel
    const yaw = m.at ? Math.max(-0.95, Math.min(0.95, Math.atan2(m.at.z + 0.52, Math.max(1, m.at.x + 1.1)))) : Math.sin(now * 0.4) * 0.3, down = m.at ? Math.min(0.42, 2 / Math.max(2.4, m.at.x + 1.1)) : 0.05;
    this.head.rotation.y = ease(this.head.rotation.y, -yaw, 6, dt); this.head.rotation.z = ease(this.head.rotation.z, -down * 0.7 + (live ? Math.sin(now * 19) * 0.04 : Math.sin(now * 1.7) * 0.03), 8, dt); this.pupils.forEach((p, i) => { p.position.z = (i ? 1 : -1) * 0.115 + yaw * 0.03; p.position.y = 0.045 - down * 0.04; }); this.brows.forEach((b, i) => { b.rotation.x = (i ? 1 : -1) * (live ? -0.5 : 0.14 - close * 0.3); b.position.y = 0.15 - (live ? 0.03 : 0); });
    this.driver.position.set(-1.12 + this.full * 0.06, SEAT_Y + Math.sin(now * 23) * 0.004 + bump, -0.52); this.arm.rotation.z = Math.sin(now * 17) * 0.06; this.driver.rotation.z = -this.full * 0.1 - this.dive * 2; this.wheel.rotation.x = Math.sin(now * 0.8) * 0.12;
    this.colors.forEach((_, i) => {
      // Nose against the glass. Now and then somebody knocks, and when it brakes they all lean.
      const z = i % 2 ? -1 : 1, x = FIRST + 0.02 - Math.floor(i / 2) * SEAT, beat = Math.max(0, Math.sin(now * 1.3 + i * 2.4)), knock = beat > 0.7 ? Math.abs(Math.sin(now * 16)) * 0.035 : 0;
      o.position.set(x + this.dive * 3, 2.42 + Math.sin(now * 2.2 + i * 1.7) * 0.03 + bump, z * (0.92 + knock)); o.rotation.set(0, (z > 0 ? 0 : Math.PI) + Math.sin(now * 0.7 + i) * 0.22 * (beat > 0.7 ? 0 : 1), Math.sin(now * 1.1 + i * 3) * 0.1); o.updateMatrix(); this.folk.setMatrixAt(i, o.matrix); this.faces.setMatrixAt(i, o.matrix);
    });
    this.folk.instanceMatrix.needsUpdate = this.faces.instanceMatrix.needsUpdate = true; GLASS.uniforms.slide.value += speed * dt * 0.05;
    // Full beam flickers twice before it stays on.
    const flash = m.hunt && m.horn < 0.55 ? (Math.sin(m.horn * 34) > 0 ? 1.5 : 0.35) : angry && Math.sin(now * 14) < 0 ? 0.35 : 1, high = 1 + this.full * 0.9; this.light.intensity = (30 + night * 66 + close * 4) * flash * high; this.light.color.set(angry ? "#ffb08a" : "#ffe0a4");
    for (const e of this.eyes) (e.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.92, 0.72).multiplyScalar((1.5 + night * 1.6) * (0.35 + 0.65 * flash) * (1 + this.full * 0.5)); BEAM.uniforms.power.value = (0.05 + AIR.night.value * 0.13 + m.rain * 0.08 + this.full * 0.08) * flash;
  }
}
const SEAT_Y = 1.66;
/** Written on both sides. */
const SIDE = drawn(1024, (g, s) => { g.scale(1, 8.04); g.fillStyle = "#f6e8c8"; g.textBaseline = "middle"; g.font = "900 58px system-ui, sans-serif"; g.textAlign = "left"; g.fillText("THE LAST BUS", 20, s / 16.08); g.font = "800 27px system-ui, sans-serif"; g.fillText("Sit down. It is over.", 590, s / 16.08 + 2); });
const SIGN = drawn(256, (g, s) => { g.fillStyle = "#17111c"; g.fillRect(0, 0, s, s); g.fillStyle = "#ffb52e"; g.font = "900 50px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.scale(1, 4.3); g.fillText("LAST ONE", s / 2, s / 8.6); });
/** Light in the damp air in front of the lamps. */
const BEAM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { power: { value: 0.1 } },
  vertexShader: "varying float u; varying vec3 n, v; void main() { u = position.x; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
  fragmentShader: "varying float u; varying vec3 n, v; uniform float power; void main() { float e = abs(dot(normalize(n), normalize(v))), k = pow(max(e, 1e-4), 1.8) * pow(max(0., 1. - u), 1.7) * smoothstep(0., .03, u) * smoothstep(1.5, 6., length(v)); gl_FragColor = vec4(vec3(1., .84, .55) * k * power * 4., 1.); }" });
