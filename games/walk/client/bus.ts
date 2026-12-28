import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import { AIR } from "./air.ts";
import { G, drawn, mat, paint, put, still } from "./shapes.ts";

const B = G.box, S = G.ball, T = G.tube;
const POOL = drawn(256, (g, s) => { for (const y of [0.4, 0.6]) { const r = g.createRadialGradient(s * 0.2, s * y, 0, s * 0.35, s * y, s * 0.6); r.addColorStop(0, "#ffffffcc"); r.addColorStop(0.45, "#ffffff44"); r.addColorStop(1, "#ffffff00"); g.save(); g.translate(0, s * y * 0.55); g.scale(1, 0.45); g.fillStyle = r; g.fillRect(0, 0, s, s * 2); g.restore(); } g.globalCompositeOperation = "destination-in"; const e = g.createLinearGradient(0, 0, s, 0); e.addColorStop(0, "#fff0"); e.addColorStop(0.1, "#fff"); e.addColorStop(0.5, "#fffa"); e.addColorStop(1, "#fff0"); g.fillStyle = e; g.fillRect(0, 0, s, s); const v = g.createLinearGradient(0, 0, 0, s); v.addColorStop(0, "#fff0"); v.addColorStop(0.25, "#fff"); v.addColorStop(0.75, "#fff"); v.addColorStop(1, "#fff0"); g.fillStyle = v; g.fillRect(0, 0, s, s); });
const CONE = new THREE.CylinderGeometry(0.2, 1, 1, 20, 6, true).rotateZ(Math.PI / 2).translate(0.5, 0, 0);
const ease = (v: number, to: number, k: number, dt: number) => v + (to - v) * (1 - Math.exp(-k * dt));

export interface Mood { speed: number; angry: boolean; /** 0..1: how close it is to somebody. */ close: number; rain: number; door: boolean; /** Seconds since the horn. */ horn: number; /** Whom the driver looks at, as seen from the bus. */ at: THREE.Vector3 | null; night: number }

/**
 * The last bus. It has a face: tired eyelids over its lamps, a mouth that opens when it honks, wipers, and a driver who
 * looks at whoever is next. +x is its front, and its front is at 0.
 */
export class Bus {
  readonly obj = new THREE.Group();
  readonly light = new THREE.SpotLight("#ffe0a4", 0, 60, 0.62, 0.75, 1.15);
  private body = new THREE.Group(); private wheels: THREE.Object3D[] = []; private lids: THREE.Group[] = []; private eyes: THREE.Mesh[] = []; private beams: THREE.Mesh[] = []; private wipers: THREE.Group[] = []; private leaves: THREE.Group[] = []; private mouth = new THREE.Group();
  private driver = new THREE.Group(); private head = new THREE.Group(); private pupils: THREE.Mesh[] = []; private brows: THREE.Mesh[] = []; private wheel = new THREE.Group();
  private folk = new THREE.InstancedMesh(new THREE.SphereGeometry(0.31, 14, 10), new THREE.MeshLambertMaterial({ color: "#ffffff" }), 12); private looks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: "#17121f" }), 24);
  private who = ""; private colors: string[] = []; private o = new THREE.Object3D(); private shut = 0; private open = 0; private slant = 0; private wipe = 0; private jaw = 0;
  constructor() {
    const f = new THREE.Group(), red = mat("#cf3f36", { rough: 0.32 }), deep = mat("#8f2830", { rough: 0.4 }), cream = mat("#f6e8c8", { rough: 0.4 }), dark = mat("#221f2e", { rough: 0.5 }), chrome = mat("#d3d6e2", { metal: 0.8, rough: 0.22 }), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.02, 0.52) }), inside = mat("#b98a5a");
    this.obj.add(this.body); this.body.add(f);
    // The box: round shoulders, a cream belt, and a roof like a loaf of bread.
    put(f, bevel(9.1, 1.42, 2.62, 0.22), red, -4.55, 1.06, 0); put(f, bevel(9.16, 0.16, 2.68, 0.05), cream, -4.58, 1.74, 0); put(f, bevel(9.12, 0.62, 2.62, 0.28), cream, -4.56, 3.12, 0); put(f, bevel(8.2, 0.34, 2.05, 0.15), cream, -4.6, 3.42, 0); put(f, bevel(8.9, 0.22, 2.5, 0.05), deep, -4.6, 0.38, 0);
    put(f, B, dark, -5.5, 2.3, 0, [7.1, 1.1, 2.3]); put(f, bevel(0.5, 1.2, 2.6, 0.12), red, -8.86, 2.28, 0);
    for (const z of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -8.02 + i * 1.27; put(f, bevel(1.08, 0.92, 0.05, 0.1), warm, x, 2.31, z * 1.235, 1, false); put(f, bevel(0.2, 1.2, 0.16, 0.05), red, x - 0.635, 2.29, z * 1.23); if (i > 1 && i < 5) put(f, B, mat("#5a3f3c"), x, 2.02, z * 1.265, [0.5, 0.34, 0.02], false); }
    // The cab: open in front, so that you see who drives.
    put(f, B, inside, -1.72, 2.3, 0, [0.1, 1.12, 2.4]); put(f, B, dark, -0.8, 1.78, 0, [1.7, 0.1, 2.4]); put(f, B, dark, -0.42, 1.9, 0, [0.5, 0.22, 2.3]); for (const z of [-1.2, 1.2]) { put(f, bevel(0.17, 1.2, 0.17, 0.06), red, -0.12, 2.3, z); put(f, bevel(0.17, 1.2, 0.17, 0.06), red, -1.66, 2.3, z); }
    put(f, B, warm, -0.95, 2.86, 0, [0.9, 0.03, 0.5], false);
    // The face
    put(f, bevel(0.2, 0.2, 2.72, 0.08), chrome, 0.1, 0.42, 0); put(f, new THREE.PlaneGeometry(1.75, 0.4).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: SIGN, color: new THREE.Color(1.5, 1.5, 1.5) }), 0.015, 3.12, 0, 1, false); put(f, bevel(0.12, 0.52, 1.95, 0.05), dark, -0.055, 3.12, 0);
    for (const z of [-1, 1]) {
      put(f, puck(0.36, 0.22, 0.08, 28).clone().rotateZ(-Math.PI / 2), chrome, 0.02, 1.08, z * 0.9);
      const e = put(this.body, new THREE.SphereGeometry(0.27, 20, 14), new THREE.MeshBasicMaterial({ color: "#fff1c8" }), 0.05, 1.08, z * 0.9, [0.55, 1, 1], false); this.eyes.push(e);
      const lid = new THREE.Group(), l = put(lid, new THREE.SphereGeometry(0.315, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0, 0, [0.62, 1, 1]); l.castShadow = false; lid.position.set(0.06, 1.08, z * 0.9); this.body.add(lid); this.lids.push(lid);
      put(f, S, mat("#ff9a3c", { glow: 0.5 }), 0.03, 0.72, z * 1.14, [0.06, 0.1, 0.1]);
      put(f, T, dark, 0.2, 2.86, z * 1.36, [0.025, 0.5, 0.025]).rotation.set(z * 0.5, 0, 0.6); put(f, bevel(0.12, 0.52, 0.28, 0.05), dark, 0.34, 2.5, z * 1.52);
      const c = new THREE.Mesh(CONE, BEAM); c.position.set(0.3, 1.06, z * 0.9); c.scale.set(17, 2.5, 2.5); c.rotation.set(0, -z * 0.06, -0.03); c.renderOrder = 4; this.body.add(c); this.beams.push(c);
      const w = new THREE.Group(); put(w, B, dark, 0, 0.44, 0, [0.035, 0.9, 0.035], false); put(w, B, dark, 0.01, 0.68, 0, [0.03, 0.66, 0.06], false); still(w); w.position.set(0.02, 1.8, z * 0.52 - 0.35); this.body.add(w); this.wipers.push(w);
    }
    this.mouth.position.set(0.05, 0.72, 0); put(this.mouth, bevel(0.1, 0.36, 1.05, 0.05), dark, 0, 0, 0, 1, false); for (let i = 0; i < 4; i++) put(this.mouth, B, chrome, 0.055, -0.12 + i * 0.08, 0, [0.03, 0.025, 0.95], false); still(this.mouth); this.body.add(this.mouth);
    put(f, B, chrome, 0.05, 1.32, 0, [0.05, 0.05, 0.9]); put(f, S, chrome, 0.06, 1.42, 0, [0.05, 0.11, 0.11]);
    // Roof lamps like pimples, luggage that nobody came back for, and an exhaust that smokes
    for (const z of [-0.8, 0, 0.8]) put(f, S, mat("#ffb347", { glow: 0.9 }), -0.18, 3.5, z, [0.09, 0.07, 0.09], false); put(f, bevel(1.1, 0.4, 0.8, 0.08), mat("#7a5238"), -5.2, 3.78, -0.3); put(f, bevel(0.8, 0.34, 0.6, 0.06), mat("#4a7a6a"), -6.2, 3.74, 0.35); put(f, T, dark, -8.9, 0.3, 0.8, [0.08, 0.6, 0.08]).rotation.z = Math.PI / 2;
    for (const z of [-0.95, 0.95]) put(f, bevel(0.05, 0.3, 0.2, 0.02), mat("#ff3a30", { glow: 1.2 }), -9.12, 1.1, z, 1, false);
    still(f, true); for (const m of f.children) m.userData.keep = true;
    const glass = put(this.body, B, mat("#bfe0ff", { clear: 0.13, rough: 0.05 }), -0.01, 2.3, 0, [0.03, 1.12, 2.34], false); glass.renderOrder = 5;
    // Doors that fold open
    put(this.body, B, dark, -1.02, 1.5, 1.315, [1.06, 2.3, 0.03], false); for (const s of [-1, 1]) { const d = new THREE.Group(), l = put(d, bevel(0.52, 2.26, 0.06, 0.05), red, s * -0.26, 0, 0); l.castShadow = false; put(d, bevel(0.38, 1.3, 0.03, 0.05), warm, s * -0.26, 0.35, 0.03, 1, false); d.position.set(-1.02 + s * 0.52, 1.5, 1.35); this.body.add(d); this.leaves.push(d); }
    this.makeDriver();
    for (const [x, z] of [[-1.95, 1.12], [-1.95, -1.12], [-7.2, 1.12], [-7.2, -1.12]]) { const w = new THREE.Group(), r = puck(0.52, 0.36, 0.1, 28).clone().rotateX(Math.PI / 2); w.position.set(x, 0.52, z); put(w, r, dark); put(w, T, chrome, 0, 0, Math.sign(z) * 0.17, [0.25, 0.07, 0.25]).rotation.x = Math.PI / 2; for (let i = 0; i < 5; i++) put(w, S, dark, Math.cos(i * 1.257) * 0.15, Math.sin(i * 1.257) * 0.15, Math.sign(z) * 0.21, 0.035, false); still(w); this.obj.add(w); this.wheels.push(w); }
    if (software) { const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: POOL, color: "#ffdf9a", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.set(7.6, 0.1, 0); this.obj.add(pool); } else { this.light.position.set(-1.5, 4.4, 0); this.light.target.position.set(13, 0, 0); this.obj.add(this.light, this.light.target); }
    this.folk.count = this.looks.count = 0; this.folk.frustumCulled = this.looks.frustumCulled = false; this.body.add(this.folk, this.looks);
    this.obj.traverse((o) => { if (!o.userData.keep) o.castShadow = false; });
  }
  private makeDriver(): void {
    const d = this.driver, h = this.head, blue = mat("#2c3f78"), skin = mat("#e6a681"), dark = mat("#2a1f28"), b = new THREE.Group();
    put(b, G.plush, blue, 0, 0.1, 0, [0.5, 0.75, 0.78], false); put(b, G.plush, mat("#f4f1ea"), 0.2, 0.3, 0, [0.16, 0.3, 0.24], false); put(b, B, mat("#cf3f36"), 0.29, 0.22, 0, [0.03, 0.3, 0.09], false); for (const z of [-1, 1]) { put(b, T, blue, 0.3, 0.12, z * 0.36, [0.1, 0.62, 0.1], false).rotation.set(z * 0.2, 0, 1.15); put(b, S, skin, 0.6, -0.02, z * 0.28, 0.11, false); } still(b); d.add(b);
    const f = new THREE.Group(); put(f, S, skin, 0, 0, 0, [0.33, 0.35, 0.33], false); put(f, S, skin, 0.33, -0.04, 0, [0.12, 0.1, 0.11], false); for (const z of [-1, 1]) { put(f, S, skin, 0, -0.02, z * 0.33, [0.08, 0.11, 0.06], false); put(f, S, mat("#ffffff"), 0.265, 0.06, z * 0.125, [0.06, 0.09, 0.085], false); put(f, G.plush, dark, 0.32, -0.15, z * 0.1, [0.1, 0.1, 0.24], false).rotation.x = z * 0.35; }
    put(f, G.coin, blue, -0.02, 0.29, 0, [0.37, 0.17, 0.37], false); put(f, G.coin, blue, -0.03, 0.39, 0, [0.42, 0.09, 0.42], false); put(f, G.coin, dark, 0.27, 0.23, 0, [0.22, 0.04, 0.27], false); put(f, S, mat("#ffd36a", { glow: 0.4 }), 0.36, 0.32, 0, 0.05, false); still(f); h.add(f);
    for (const z of [-1, 1]) { this.pupils.push(put(h, S, dark, 0.322, 0.05, z * 0.125, [0.02, 0.045, 0.042], false)); const w = put(h, B, dark, 0.33, 0.175, z * 0.13, [0.03, 0.04, 0.16], false); this.brows.push(w); }
    h.position.set(0.04, 0.72, 0); d.add(h); d.position.set(-1.1, 1.92, -0.52); d.scale.setScalar(1.04); this.body.add(d);
    put(this.wheel, G.ring, dark, 0, 0, 0, [0.27, 0.5, 0.27], false); put(this.wheel, B, dark, 0, 0, 0, [0.5, 0.03, 0.05], false); still(this.wheel); this.wheel.position.set(-0.52, 2.04, -0.52); this.wheel.rotation.z = -0.95; this.body.add(this.wheel);
  }
  /** The people inside, as heads behind the windows. */
  passengers(colors: string[]): void {
    const key = colors.join(); if (key === this.who) return; this.who = key; this.colors = colors.slice(0, 12); this.folk.count = this.colors.length; this.looks.count = this.colors.length * 2;
    const c = new THREE.Color(); this.colors.forEach((k, i) => this.folk.setColorAt(i, c.set(k))); if (this.folk.instanceColor) this.folk.instanceColor.needsUpdate = true;
  }
  update(m: Mood, dt: number, now: number): void {
    const { speed, angry, close, night } = m, o = this.o;
    for (const w of this.wheels) w.rotation.z -= (speed / 0.52) * dt;
    const idle = Math.sin(now * 31) * 0.008, bump = Math.abs(Math.sin(now * 2.3)) ** 6 * 0.03 * Math.min(1, speed / 3);
    this.body.position.y = idle + bump + (angry ? Math.abs(Math.sin(now * 21)) * 0.06 : 0);
    // It leans back when it goes and dives when it stops.
    this.slant = ease(this.slant, speed < 0.4 ? -0.018 : 0.008, 5, dt); this.body.rotation.z = this.slant + Math.sin(now * 2.1) * 0.005 + (angry ? Math.sin(now * 17) * 0.01 : 0); this.body.rotation.x = Math.sin(now * 1.3) * 0.006;
    // Half asleep, wide awake when somebody is close, and angry when it is angry.
    const blink = Math.sin(now * 0.9) > 0.985 || Math.sin(now * 0.37 + 2) > 0.992 ? 1 : 0, want = blink ? 1.5 : angry ? 0.62 : 0.72 - close * 0.5; this.shut = ease(this.shut, want, blink ? 30 : 9, dt);
    this.lids.forEach((l, i) => { const s = i ? 1 : -1; l.rotation.z = -this.shut + 0.35; l.rotation.x = s * (angry ? -0.42 : 0.2 - close * 0.38); });
    this.jaw = ease(this.jaw, m.horn < 0.7 ? 1 : 0, 16, dt); this.mouth.scale.set(1 + this.jaw * 0.6, 1 + this.jaw * 0.95, 1 - this.jaw * 0.12); this.mouth.position.y = 0.72 - this.jaw * 0.03;
    this.wipe += dt * (m.rain > 0.2 ? 4.6 : angry ? 7 : 0); const w = m.rain > 0.2 || angry ? Math.sin(this.wipe) * 0.72 : 1.32; for (const p of this.wipers) p.rotation.x = ease(p.rotation.x, w, 12, dt);
    this.open = ease(this.open, m.door ? 1 : 0, 7, dt); this.leaves.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * this.open * 1.45; });
    // The one at the wheel
    const yaw = m.at ? Math.max(-0.95, Math.min(0.95, Math.atan2(m.at.z + 0.52, Math.max(1, m.at.x + 1.1)))) : Math.sin(now * 0.4) * 0.3, down = m.at ? Math.min(0.5, 2.4 / Math.max(2.4, m.at.x + 1.1)) : 0.05;
    this.head.rotation.y = ease(this.head.rotation.y, -yaw, 6, dt); this.head.rotation.z = ease(this.head.rotation.z, -down * 0.8 + (angry ? Math.sin(now * 19) * 0.06 : Math.sin(now * 1.7) * 0.03), 8, dt); this.pupils.forEach((p, i) => { p.position.z = (i ? 1 : -1) * 0.125 + yaw * 0.03; p.position.y = 0.05 - down * 0.05; }); this.brows.forEach((b, i) => { b.rotation.x = (i ? 1 : -1) * (angry ? -0.55 : 0.12 - close * 0.4); b.position.y = 0.175 - (angry ? 0.03 : 0); });
    this.driver.position.y = 1.92 + Math.sin(now * 23) * 0.004 + bump; this.wheel.rotation.x = Math.sin(now * 0.8) * 0.3;
    this.colors.forEach((_, i) => { const z = i % 2 ? -1 : 1, x = -8.02 + Math.floor(i / 2) * 1.27 + 0.1, y = 2.2 + Math.abs(Math.sin(now * 5 + i * 2)) * 0.05 * Math.min(1, speed + 0.3); o.position.set(x, y, z * 1.12); o.scale.setScalar(1); o.updateMatrix(); this.folk.setMatrixAt(i, o.matrix); for (const k of [0, 1]) { o.position.set(x + 0.02 + k * 0.17, y + 0.05, z * 1.405); o.updateMatrix(); this.looks.setMatrixAt(i * 2 + k, o.matrix); } });
    this.folk.instanceMatrix.needsUpdate = this.looks.instanceMatrix.needsUpdate = true;
    const flash = angry && Math.sin(now * 14) < 0 ? 0.25 : 1; this.light.intensity = (26 + night * 62 + close * 24) * flash; this.light.color.set(angry ? "#ffb08a" : "#ffe0a4");
    for (const e of this.eyes) (e.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.92, 0.72).multiplyScalar((1.5 + night * 1.6) * (0.35 + 0.65 * flash)); BEAM.uniforms.power.value = (0.05 + AIR.night.value * 0.13 + m.rain * 0.08) * flash;
  }
}
const SIGN = drawn(256, (g, s) => { g.fillStyle = "#17111c"; g.fillRect(0, 0, s, s); g.fillStyle = "#ffb52e"; g.font = "900 50px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.scale(1, 4.3); g.fillText("LAST ONE", s / 2, s / 8.6); });
/** Light in the damp air in front of the lamps. */
const BEAM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { power: { value: 0.1 } },
  vertexShader: "varying float u; varying vec3 n, v; void main() { u = position.x; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
  fragmentShader: "varying float u; varying vec3 n, v; uniform float power; void main() { float e = abs(dot(normalize(n), normalize(v))), k = pow(max(e, 1e-4), 1.8) * pow(max(0., 1. - u), 1.7) * smoothstep(0., .03, u) * smoothstep(1.5, 6., length(v)); gl_FragColor = vec4(vec3(1., .84, .55) * k * power * 4., 1.); }" });
void paint;
