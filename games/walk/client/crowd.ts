import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { solid } from "../../../core/client/device.ts";
import { luck, type Path } from "./path.ts";
import { uploadPeople } from "./shapes.ts";

const MANY = 60, GOWNS = ["#7f9fe8", "#f2a6b8", "#f6e3a8", "#a8d8b0", "#d8b0f0", "#fff4e6", "#ff9f7a"], CAPS = ["#e8506a", "#4a78d8", "#f2b33c", "#5fb07a", "#c2527e"], SKINS = ["#f0b48c", "#d99a72", "#a86f4c", "#f6c8a6", "#7c5038"];
type V3 = [number, number, number];
const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, s: V3 = [1, 1, 1], tilt = 0, color = "#ffffff") => {
  // Every part starts as a fresh indexed shape. Keep its shared vertices when merging the crowd.
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.scale(...s);
  if (tilt) g.rotateX(tilt);
  return g.translate(x, y, z);
};
const ball = (r: number, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b), tube = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
/** Wave, clap, bang on a pan, or hold out some water. */
const WAVE = 0, CLAP = 1, PAN = 2, CUP = 3;
interface Folk { x: number; y: number; s: number; t: number; a: number; what: number; gown: THREE.Color; skin: THREE.Color; cap: THREE.Color }

/** The whole village got out of bed for the last street: nightgowns, nightcaps, slippers, and something to make noise with. They look at whoever comes by. */
export class Crowd {
  readonly obj = new THREE.Group();
  private gown: THREE.InstancedMesh; private skin: THREE.InstancedMesh; private cap: THREE.InstancedMesh; private face: THREE.InstancedMesh; private sleeve: THREE.InstancedMesh; private hand: THREE.InstancedMesh; private pan: THREE.InstancedMesh; private cup: THREE.InstancedMesh;
  private who: Folk[] = []; private key = ""; private o = new THREE.Object3D(); private v = new THREE.Vector3(); private arm = new THREE.Object3D(); private m = new THREE.Matrix4();
  /** Each person's colours are fixed. Only repaint a slot when someone else takes it. */
  private shown: Folk[] = [];
  constructor(scene: THREE.Object3D) {
    // Everybody looks along +x.
    const gown = mergeGeometries([part(new THREE.LatheGeometry([[0, 0.1], [0.36, 0.1], [0.4, 0.13], [0.34, 0.4], [0.27, 0.72], [0.21, 1.0], [0.17, 1.12], [0, 1.18]].map(([x, y]) => new THREE.Vector2(x, y)), 14), 0, 0, 0), part(new THREE.TorusGeometry(0.36, 0.05, 6, 18).rotateX(Math.PI / 2), 0, 0.16, 0, [1, 1, 1], 0, "#d8d8e0"), part(new THREE.TorusGeometry(0.16, 0.05, 6, 14).rotateX(Math.PI / 2), 0, 1.13, 0, [1, 1, 1], 0, "#d8d8e0"), ...[0.62, 0.8, 0.98].map((y) => part(ball(0.028, 6, 5), 0.3 - (y - 0.62) * 0.22, y, 0, [1, 1, 1], 0, "#8a7a8a")), ...[-1, 1].flatMap((s) => [part(ball(0.12, 10, 7), 0.16, 0.06, s * 0.15, [1.5, 0.6, 0.85], 0, "#c8a0b8"), part(ball(0.05, 7, 5), 0.3, 0.12, s * 0.15, [1, 1, 1], 0, "#ffffff")])]);
    const skin = mergeGeometries([part(ball(0.29, 18, 14), 0, 1.46, 0, [1, 1, 0.98]), part(ball(0.07, 8, 6), 0.3, 1.43, 0, [1, 0.9, 1], 0, "#ffd8c8"), ...[-1, 1].flatMap((s) => [part(ball(0.07, 8, 6), 0, 1.46, s * 0.29, [0.7, 1, 0.6]), part(ball(0.055, 8, 6), 0.245, 1.37, s * 0.15, [0.4, 0.7, 1], 0, "#ff9a90")])]);
    const cap = mergeGeometries([part(new THREE.TorusGeometry(0.265, 0.06, 7, 18).rotateX(Math.PI / 2), -0.02, 1.61, 0, [1, 1, 1], 0, "#ffffff"), part(new THREE.SphereGeometry(0.27, 14, 7, 0, 6.3, 0, 1.57), -0.02, 1.62, 0), part(new THREE.ConeGeometry(0.17, 0.42, 10), -0.05, 1.96, 0.05, [1, 1, 1], 0.5), part(new THREE.ConeGeometry(0.1, 0.34, 8), -0.05, 2.03, 0.24, [1, 1, 1], 1.7), part(ball(0.08, 8, 6), -0.05, 1.97, 0.42, [1, 1, 1], 0, "#ffffff")]);
    const face = mergeGeometries([...[-1, 1].flatMap((s) => [part(ball(0.056, 9, 7), 0.246, 1.51, s * 0.105, [0.5, 1.15, 1], 0, "#ffffff"), part(ball(0.03, 7, 5), 0.272, 1.51, s * 0.1, [0.5, 1.2, 1], 0, "#1c1420"), part(new THREE.BoxGeometry(0.03, 0.028, 0.11), 0.262, 1.6, s * 0.11, [1, 1, 1], s * -0.18, "#4a3040")]), part(ball(0.075, 10, 7), 0.25, 1.33, 0, [0.35, 0.85, 1.1], 0, "#6a1a2a"), part(ball(0.045, 8, 5), 0.268, 1.3, 0, [0.35, 0.5, 1.1], 0, "#ff8a8a")]);
    // An arm starts at the shoulder and points along +y.
    const sleeve = mergeGeometries([part(tube(0.085, 0.075, 0.4, 9), 0, 0.2, 0), part(new THREE.TorusGeometry(0.08, 0.03, 5, 10).rotateX(Math.PI / 2), 0, 0.4, 0, [1, 1, 1], 0, "#d8d8e0")]), hand = part(ball(0.09, 9, 7), 0, 0.48, 0);
    const pan = mergeGeometries([part(tube(0.24, 0.2, 0.08, 16), 0, 0.72, 0, [1, 1, 1], Math.PI / 2, "#5a6070"), part(tube(0.2, 0.2, 0.02, 16), 0, 0.72, 0.045, [1, 1, 1], Math.PI / 2, "#8a92a6"), part(tube(0.025, 0.025, 0.3, 6), 0, 0.46, 0, [1, 1, 1], 0, "#2f3340")]), cup = mergeGeometries([part(tube(0.085, 0.06, 0.2, 10), 0, 0.6, 0, [1, 1, 1], 0, "#eaf6ff"), part(tube(0.075, 0.075, 0.02, 10), 0, 0.695, 0, [1, 1, 1], 0, "#6fc8ff")]);
    const make = (g: THREE.BufferGeometry, n: number, flat = false) => { const i = new THREE.InstancedMesh(g, flat ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#ffffff", emissiveIntensity: 0.05 }) : solid({ color: "#ffffff", vertexColors: true, roughness: 0.75 }), n); i.frustumCulled = false; i.receiveShadow = !flat; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.obj.add(i); return i; };
    this.gown = make(gown, MANY); this.skin = make(skin, MANY); this.cap = make(cap, MANY); this.face = make(face, MANY, true); this.sleeve = make(sleeve, MANY * 2); this.hand = make(hand, MANY * 2); this.pan = make(pan, MANY); this.cup = make(cup, MANY);
    // Every part that moves together shares one set of poses. Colours stay separate.
    this.skin.instanceMatrix = this.cap.instanceMatrix = this.face.instanceMatrix = this.gown.instanceMatrix;
    this.hand.instanceMatrix = this.sleeve.instanceMatrix;
    scene.add(this.obj);
  }
  private place(P: Path, start: number, end: number, edge: number, half: number): void {
    const key = [P.seed, start, end, edge].join(); if (key === this.key) return; this.key = key; this.who = [];
    // A few of them at the start of the street, and shoulder to shoulder at the end.
    for (const right of [-1, 1]) for (let x = start + 9, i = right > 0 ? 500 : 0; x < end + 2; i++) {
      const k = (x - start) / (end - start), pick = <T,>(l: T[], n: number) => l[Math.floor(luck(i, n) * l.length)], w = luck(i, 505);
      this.who.push({ x: x + luck(i, 501) * 0.6, y: right * (half + 0.95 + luck(i, 502) ** 1.6 * (edge - half + 0.5)), s: 0.8 + luck(i, 503) * 0.3, t: luck(i, 504) * 6, a: w, what: w < 0.4 ? WAVE : w < 0.68 ? CLAP : w < 0.85 ? PAN : CUP, gown: new THREE.Color(pick(GOWNS, 507)), skin: new THREE.Color(pick(SKINS, 506)), cap: new THREE.Color(pick(CAPS, 508)) });
      x += 5.2 - 4.1 * Math.min(1, k * 1.15) + luck(i, 509) * 1.6;
    }
    this.who.sort((a, b) => a.x - b.x);
  }
  /** `at` is you: whoever you walk past gets louder. */
  update(P: Path, start: number, end: number, edge: number, half: number, at: number, party: boolean, now: number, eye: THREE.Vector3, light: boolean): void {
    this.obj.visible = at > start - 60; if (!this.obj.visible) return;
    this.place(P, start, end, edge, half);
    const { o, v, arm, m } = this; let n = 0, pans = 0, cups = 0, repaint = false;
    for (const w of this.who) {
      if (n >= MANY || w.x > at + (light ? 40 : 72)) break;
      if (w.x < at - 13) continue;
      P.at(w.x, w.y, P.land(w.x, w.y), v); if ((v.x - eye.x) ** 2 + (v.z - eye.z) ** 2 < 3.4) continue;
      const wild = party ? 1 : Math.max(0.15, 1 - Math.abs(w.x - at - 3) / 24), beat = now * (6 + w.a * 2.2) + w.t, hop = Math.max(0, Math.sin(beat)) * 0.26 * wild * (w.what === CUP ? 0.2 : 1), near = Math.max(-1.1, Math.min(1.1, Math.atan2(at + 1.5 - w.x, Math.abs(w.y))));
      o.position.set(v.x, v.y + 0.1 + hop, v.z); o.rotation.set(0, -P.turn(w.x) + (w.y > 0 ? Math.PI / 2 : -Math.PI / 2) - near * (w.y > 0 ? 1 : -1), Math.sin(beat * 0.5) * 0.1 * wild, "YXZ");
      const sq = Math.min(0, Math.sin(beat)) * 0.08 * wild; o.scale.set(w.s * (1 - sq), w.s * (1 + sq), w.s * (1 - sq)); o.updateMatrix();
      this.gown.setMatrixAt(n, o.matrix);
      const changed = this.shown[n] !== w;
      if (changed) {
        this.shown[n] = w; repaint = true;
        this.gown.setColorAt(n, w.gown); this.skin.setColorAt(n, w.skin); this.cap.setColorAt(n, w.cap);
      }
      for (const s of [-1, 1]) {
        // From the shoulder: x is how far forward, z how far out.
        const i = n * 2 + (s + 1) / 2, swing = Math.sin(beat + (w.what === WAVE ? s : 0)); let fore = 0.2, out = 0.5, long = 1;
        if (w.what === WAVE) { fore = 0.25; out = 0.35 + swing * 0.35 * (0.4 + wild); } else if (w.what === CLAP) { fore = 1.15; out = -0.28 + Math.abs(Math.sin(beat)) * 0.4 * (0.4 + wild); }
        else if (w.what === PAN) { fore = 1.05 - (s > 0 ? Math.max(0, swing) * 0.7 : 0); out = s < 0 ? -0.1 : -0.42 + Math.max(0, swing) * 0.5; long = s < 0 ? 0.9 : 1; } else { fore = s > 0 ? 1.4 : 2.9; out = s > 0 ? 0 : 0.25; long = s > 0 ? 1.15 : 1; }
        arm.position.set(0.02, 1.03, s * 0.17); arm.rotation.set(s * out, 0, -fore, "ZXY"); arm.scale.set(1, long, 1); arm.updateMatrix(); m.multiplyMatrices(o.matrix, arm.matrix);
        this.sleeve.setMatrixAt(i, m);
        if (changed) { this.sleeve.setColorAt(i, w.gown); this.hand.setColorAt(i, w.skin); }
        if (w.what === PAN && s < 0) this.pan.setMatrixAt(pans++, m); if (w.what === CUP && s > 0) this.cup.setMatrixAt(cups++, m);
      }
      n++;
    }
    this.shown.length = n;
    for (const q of [this.gown, this.skin, this.cap, this.face]) q.count = n; this.sleeve.count = this.hand.count = n * 2; this.pan.count = pans; this.cup.count = cups;
    for (const q of [this.gown, this.sleeve, this.pan, this.cup]) uploadPeople(q.instanceMatrix, q.count);
    for (const q of [this.gown, this.skin, this.cap, this.face, this.sleeve, this.hand, this.pan, this.cup]) {
      q.visible = q.count > 0;
      if (repaint) uploadPeople(q.instanceColor, q.count);
    }
  }
}
