import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { G, drawn, mat, put, still } from "../shapes.ts";

/** Old houses in the snow around a square, for the last night of the year. Everything is loose: put it in a group and call `still` on that. */
const SNOW = () => surface("snow", { color: "#dfe7fb", second: "#a9b9e4" }), OAK = () => surface("wood", { color: "#5a3b34", size: 0.2 }), STONE = () => surface("bricks", { color: "#7d7590", second: "#6a6484", size: 0.62 });
const GLOW = ["#ffb04a", "#ffc46a", "#ff9a3c"];
const mesh = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; };
const wedges = new Map<string, THREE.BufferGeometry>();
/** The triangle below a roof. */
function gable(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = [w, h, d].map((v) => v.toFixed(2)).join();
  let g = wedges.get(key);
  if (!g) { const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]); g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); wedges.set(key, g); }
  return g;
}

/** A window with light in it. */
function pane(to: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, color: string | null): void {
  const wood = mat("#efe3d6");
  mesh(to, bevel(w + 0.2, h + 0.2, 0.1, 0.03), wood, x, y, z); mesh(to, bevel(w, h, 0.12, 0.01), color ? mat(color, { glow: 1.35 }) : mat("#2a3052", { rough: 0.2 }), x, y, z + 0.012, false);
  mesh(to, bevel(0.05, h, 0.15, 0.01), wood, x, y, z + 0.015, false); mesh(to, bevel(w, 0.05, 0.15, 0.01), wood, x, y + h * 0.1, z + 0.015, false);
  mesh(to, bevel(w + 0.34, 0.12, 0.26, 0.04), SNOW(), x, y - h / 2 - 0.1, z + 0.07);
  // Shutters
  for (const s of [-1, 1]) mesh(to, bevel(w * 0.46, h + 0.1, 0.07, 0.02), mat("#4b7a78"), x + s * (w * 0.76 + 0.09), y, z - 0.01);
}

export interface HouseSpec { x: number; z: number; w: number; h: number; d: number; turn: number; color: string; seed: number; door?: boolean }
/** Its front looks along +z before it is turned. Returns where the smoke comes from. */
export function snowhouse(to: THREE.Object3D, o: HouseSpec): [number, number, number] {
  const g = new THREE.Group(), { w, h, d } = o, rnd = dice(o.seed), wall = surface("plaster", { color: "#ffffff", second: "#d8cfe0", wear: 0.5, vertexColors: true }), up = w * (0.62 + rnd() * 0.18), Z = d / 2, snow = SNOW(), oak = OAK();
  g.position.set(o.x, -0.1, o.z); g.rotation.y = o.turn;
  mesh(g, bevel(w, h, d, 0.04), wall, 0, h / 2, 0).userData.dye = o.color; mesh(g, bevel(w + 0.14, 0.8, d + 0.14, 0.06), STONE(), 0, 0.35, 0);
  mesh(g, gable(w, up, d), wall, 0, h, 0).userData.dye = o.color;
  // Beams on the front
  const beam = (x: number, y: number, long: number, turn = 0, thick = 0.17) => { const b = mesh(g, bevel(long, thick, 0.1, 0.02), oak, x, y, Z + 0.03); b.rotation.z = turn; };
  const floors = h > 3.6 ? 2 : 1, each = (h - 0.7) / floors;
  for (let f = 0; f <= floors; f++) beam(0, 0.78 + f * each - (f === floors ? 0.06 : 0), w + 0.08);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) beam(x, h / 2 + 0.4, h - 0.7, Math.PI / 2);
  beam(0, h + up * 0.44, w * 0.52); beam(0, h + up * 0.28, up * 0.5, Math.PI / 2);
  for (const s of [-1, 1]) if (floors > 1) beam(s * w * 0.36, 0.78 + each * 1.5, each * 1.02, s * 0.95, 0.13);
  const n = w > 4.4 ? 3 : 2;
  for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n) * 0.94;
    if (f === 0 && i === (o.seed % n) && o.door !== false) {
      mesh(g, bevel(0.98, 1.72, 0.14, 0.04), mat("#efe3d6"), x, 0.92, Z + 0.05); mesh(g, bevel(0.76, 1.56, 0.16, 0.03), surface("wood", { color: ["#a8413c", "#3d6f8a", "#4c7a4a"][o.seed % 3], size: 0.2 }), x, 0.88, Z + 0.07); mesh(g, bevel(1.5, 0.2, 0.7, 0.05), snow, x, 0.12, Z + 0.4);
      const wreath = mesh(g, new THREE.TorusGeometry(0.2, 0.07, 7, 14), mat("#3f8a55"), x, 1.2, Z + 0.17); wreath.userData.once = true; mesh(g, G.ball, mat("#e8413c"), x, 1.02, Z + 0.23).scale.setScalar(0.07);
      mesh(g, bevel(1.3, 0.12, 0.6, 0.04), oak, x, 1.92, Z + 0.28); mesh(g, bevel(1.4, 0.16, 0.7, 0.06), snow, x, 2.04, Z + 0.28);
      continue;
    }
    pane(g, x, 0.8 + f * each + each * 0.52, Z + 0.02, 0.62, Math.min(0.95, each * 0.5), rnd() < 0.72 ? GLOW[Math.floor(rnd() * 3)] : null);
  }
  pane(g, 0, h + up * 0.22 + 0.1, Z + 0.02, 0.44, 0.5, rnd() < 0.6 ? GLOW[1] : null);
  // A thick roof of snow on top of the tiles, with icicles
  const len = Math.hypot(w / 2, up) + 0.45, slope = Math.atan2(up, w / 2);
  for (const s of [-1, 1]) {
    const roof = new THREE.Group(); roof.position.set(s * w / 4, h + up / 2, 0); roof.rotation.z = -s * slope; g.add(roof);
    mesh(roof, bevel(len, 0.14, d + 0.7, 0.03), mat("#6b4452"), s * 0.18, 0.09, 0); mesh(roof, bevel(len + 0.06, 0.27, d + 0.8, 0.12), snow, s * 0.16, 0.26, 0);
    for (let i = 0; i < 6; i++) { const k = 0.18 + rnd() * 0.3, ice = put(g, G.cone, mat("#cfe2ff", { rough: 0.15 }), s * (w / 2 + 0.3 * Math.cos(slope)), h - 0.34 - k / 2, (i / 5 - 0.5) * d, [0.045, k, 0.045], false); ice.rotation.x = Math.PI; }
  }
  const cx = w * 0.24, cy = h + up * 0.72;
  mesh(g, bevel(0.6, 1.5, 0.6, 0.04), STONE(), cx, cy, -d * 0.18); mesh(g, bevel(0.76, 0.24, 0.76, 0.09), snow, cx, cy + 0.82, -d * 0.18);
  // Snow against the walls
  for (let i = 0; i < 5; i++) put(g, G.ball, snow, (i / 4 - 0.5) * (w + 0.4), 0, Z + 0.05, [0.6 + rnd() * 0.5, 0.22 + rnd() * 0.25, 0.45], false);
  to.add(g); g.updateMatrixWorld();
  const p = new THREE.Vector3(cx, cy + 1, -d * 0.18).applyMatrix4(g.matrixWorld);
  return [p.x, p.y, p.z];
}

/** The church with a clock that everybody looks at. `hands` turn around z. */
export function church(to: THREE.Object3D, x: number, z: number, face: THREE.Object3D): { hour: THREE.Group; minute: THREE.Group; y: number; z: number } {
  const g = new THREE.Group(), stone = surface("bricks", { color: "#8d84a4", second: "#736c92", size: 0.8 }), trim = surface("paint", { color: "#b9b0cc" }), snow = SNOW(), W = 3.5, H = 7.3;
  g.position.set(x, 0, z);
  mesh(g, bevel(W, H, W, 0.06), stone, 0, H / 2, 0); for (const y of [0.5, H - 0.1]) mesh(g, bevel(W + 0.4, 0.3, W + 0.4, 0.08), trim, 0, y, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mesh(g, bevel(0.6, H, 0.6, 0.06), trim, sx * W / 2, H / 2, sz * W / 2); put(g, G.cone, snow, sx * W / 2, H + 0.65, sz * W / 2, [0.42, 1.1, 0.42]); }
  const spire = put(g, new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4), surface("paint", { color: "#4d5f92" }), 0, H + 2.7, 0, [2.35, 5.2, 2.35]); spire.userData.once = true;
  const cap = put(g, new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4), snow, 0, H + 3.75, 0, [1.52, 3.5, 1.52]); cap.userData.once = true;
  put(g, G.tube, mat("#ffd45e", { metal: 0.4 }), 0, H + 5.6, 0, [0.06, 0.8, 0.06]); put(g, G.ball, mat("#ffd45e", { glow: 1 }), 0, H + 6.05, 0, 0.2);
  // The door and the bell window
  mesh(g, bevel(1.4, 2.3, 0.2, 0.06), trim, 0, 1.3, W / 2); mesh(g, bevel(1.1, 2.05, 0.24, 0.05), surface("wood", { color: "#7a4a3a", size: 0.22 }), 0, 1.15, W / 2);
  for (const s of [-0.62, 0.62]) { mesh(g, bevel(0.62, 1.1, 0.14, 0.05), trim, s, 3.05, W / 2); mesh(g, bevel(0.42, 0.88, 0.18, 0.03), mat("#ffb04a", { glow: 1.3 }), s, 3.05, W / 2); }
  // The long house behind the tower
  const L = 8, nx = -L / 2 - W / 2 + 0.3; mesh(g, bevel(L, 4.6, 4.4, 0.06), stone, nx, 2.3, -0.7); const roof = mesh(g, gable(4.7, 3.2, L + 0.3), snow, nx, 4.6, -0.7); roof.rotation.y = Math.PI / 2;
  for (let i = 0; i < 4; i++) { const X = nx - 3 + i * 1.95; mesh(g, bevel(0.86, 2.5, 0.12, 0.08), trim, X, 2.6, 1.5); const colors = ["#ff7a5a", "#ffc24a", "#5ac8ff", "#c48aff"]; for (let k = 0; k < 4; k++) mesh(g, bevel(0.3, 0.52, 0.16, 0.02), mat(colors[(i + k) % 4], { glow: 1.1 }), X + (k % 2 ? 0.17 : -0.17), 2.05 + Math.floor(k / 2) * 0.62 + (k % 2) * 0.05, 1.51); mesh(g, bevel(0.5, 4.2, 0.6, 0.05), trim, X + 0.97, 2.1, 1.6); }
  to.add(g);
  // The clock
  const R = 1.3, y = 5.12, front = z + W / 2 + 0.12, map = drawn(512, (c, s) => {
    const m = s / 2; c.fillStyle = "#fff3cf"; c.fillRect(0, 0, s, s); const gr = c.createRadialGradient(m, m, 0, m, m, m); gr.addColorStop(0, "#fff8e0"); gr.addColorStop(1, "#ffd98c"); c.fillStyle = gr; c.fillRect(0, 0, s, s);
    c.strokeStyle = "#2d2748"; c.lineWidth = 12; c.beginPath(); c.arc(m, m, m * 0.9, 0, 7); c.stroke(); c.lineWidth = 5; c.beginPath(); c.arc(m, m, m * 0.6, 0, 7); c.stroke();
    c.fillStyle = "#2d2748"; for (let i = 0; i < 60; i++) { c.save(); c.translate(m, m); c.rotate((i / 60) * Math.PI * 2); if (i % 5) c.fillRect(-2, -m * 0.88, 4, 16); else c.fillRect(i ? -9 : -14, -m * 0.88, i ? 18 : 28, i ? 58 : 70); c.restore(); }
  });
  const dial = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.25, 1.2, 1.1) })); dial.position.set(x, y, front); dial.userData.free = () => { map.dispose(); dial.geometry.dispose(); dial.material.dispose(); };
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.06, 0.16, 10, 48), surface("paint", { color: "#e3b64a", metal: 0.4, rough: 0.35, own: true })); ring.position.set(x, y, front); ring.userData.free = () => ring.geometry.dispose();
  face.add(dial, ring);
  const hand = (long: number, wide: number) => { const h = new THREE.Group(); put(h, G.box, mat("#2d2748"), 0, long / 2 - 0.12, 0, [wide, long, 0.05], false); put(h, G.box, mat("#2d2748"), 0, long * 0.72, 0, [wide * 2, wide * 2, 0.05], false).rotation.z = Math.PI / 4; h.position.set(x, y, front + 0.07); face.add(h); return h; };
  const hour = hand(0.72, 0.13), minute = hand(1.12, 0.09); put(face, G.ball, mat("#e3b64a"), x, y, front + 0.1, 0.13, false);
  return { hour, minute, y, z: front };
}

/** A street lamp. Returns where its light is. */
export function lamppost(to: THREE.Object3D, x: number, z: number): [number, number, number] {
  const iron = mat("#2c3350", { metal: 0.3, rough: 0.5 });
  mesh(to, puck(0.2, 0.3, 0.05, 10), iron, x, 0.15, z); mesh(to, puck(0.065, 2.7, 0.01, 8), iron, x, 1.5, z); mesh(to, puck(0.13, 0.12, 0.03, 8), iron, x, 2.75, z);
  mesh(to, puck(0.24, 0.5, 0.04, 6, 0.15), mat("#ffc870", { glow: 2.2 }), x, 3.06, z, false); mesh(to, puck(0.1, 0.24, 0.03, 6, 0.32), iron, x, 3.42, z); put(to, G.half, SNOW(), x, 3.44, z, [0.3, 0.2, 0.3], false);
  // A bow and some green
  put(to, G.ball, mat("#e8413c"), x, 2.2, z + 0.09, [0.12, 0.09, 0.07]); for (const s of [-1, 1]) put(to, G.ball, mat("#e8413c"), x + s * 0.14, 2.24, z + 0.08, [0.13, 0.09, 0.05]).rotation.z = s * 0.5;
  put(to, G.half, SNOW(), x, 0, z, [0.6, 0.18, 0.6], false);
  return [x, 3.1, z];
}

/** A big tree full of lamps. Returns the places of the lamps. */
export function bigtree(to: THREE.Object3D, x: number, z: number, size: number): [number, number, number, string][] {
  const g = new THREE.Group(), out: [number, number, number, string][] = [], snow = SNOW(), colors = ["#ff5a4a", "#ffd04a", "#5ac8ff", "#7dff8a", "#ff8ae0"]; g.position.set(x, 0, z); g.scale.setScalar(size);
  mesh(g, puck(0.22, 0.8, 0.02, 10), OAK(), 0, 0.4, 0); mesh(g, puck(0.55, 0.45, 0.06, 14, 0.42), mat("#b8453f"), 0, 0.22, 0);
  for (let t = 0; t < 6; t++) {
    const r = 1.75 - t * 0.27, h = 1.15 - t * 0.06, y = 0.75 + t * 0.62, n = 14, at: number[] = [], sn: number[] = [];
    // Branches that hang down in points, with snow on the upper side.
    for (let i = 0; i < n * 2; i++) { const p = (k: number, rr: number, yy: number) => { const a = (k / (n * 2)) * Math.PI * 2 + t * 0.4; return [Math.cos(a) * rr, y + yy, Math.sin(a) * rr]; }, e = (k: number) => (k % 2 ? 0.78 : 1), low = (k: number) => (k % 2 ? 0.1 : -0.12); at.push(...p(0, 0, h), ...p(i + 1, r * e(i + 1), low(i + 1)), ...p(i, r * e(i), low(i)), ...p(0, 0, 0.1), ...p(i, r * e(i), low(i)), ...p(i + 1, r * e(i + 1), low(i + 1))); sn.push(...p(0, 0, h + 0.05), ...p(i + 1, r * e(i + 1) * 0.62, h * 0.42 + 0.03 + (i % 2) * 0.06), ...p(i, r * e(i) * 0.62, h * 0.42 + 0.03 + ((i + 1) % 2) * 0.06)); }
    for (const [list, m] of [[at, mat(["#2c6b4c", "#33785a", "#296247"][t % 3], { rough: 0.85 })], [sn, snow]] as const) { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(list, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((list.length / 3) * 2), 2)); geo.computeVertexNormals(); mesh(g, geo, m, 0, 0, 0).userData.once = true; }
    for (let i = 0; i < 9 - t; i++) { const a = (i / (9 - t)) * Math.PI * 2 + t * 1.3, rr = r * 0.93; out.push([x + Math.cos(a) * rr * size, (y + 0.02) * size, z + Math.sin(a) * rr * size, colors[(i + t) % 5]]); }
  }
  const star = put(g, new THREE.OctahedronGeometry(0.34), mat("#ffe27a", { glow: 2.4 }), 0, 5.05, 0, [1, 1.25, 0.5], false); star.userData.once = true;
  to.add(g);
  return out;
}

/** A little shop with a striped roof. */
export function stall(to: THREE.Object3D, x: number, z: number, turn: number, a: string, b: string): [number, number, number] {
  const g = new THREE.Group(), oak = surface("wood", { color: "#8a5a40", size: 0.26 }); g.position.set(x, 0, z); g.rotation.y = turn;
  mesh(g, bevel(2.8, 0.95, 1, 0.04), oak, 0, 0.5, 0.35); mesh(g, bevel(3, 0.1, 1.2, 0.03), surface("wood", { color: "#c08a58" }), 0, 1.02, 0.35);
  for (const s of [-1, 1]) for (const k of [-0.7, 0.7]) mesh(g, bevel(0.12, 2.5, 0.12, 0.02), oak, s * 1.36, 1.25, k);
  mesh(g, bevel(2.7, 1.6, 0.1, 0.02), mat("#6a3a34"), 0, 1.4, -0.7);
  for (let i = 0; i < 8; i++) { const p = mesh(g, bevel(0.375, 0.08, 1.95, 0.02), mat(i % 2 ? a : b), (i - 3.5) * 0.37, 2.55, 0.1); p.rotation.x = 0.3; const v = put(g, G.ball, mat(i % 2 ? a : b), (i - 3.5) * 0.37, 2.22, 1.03, [0.185, 0.17, 0.05]); v.rotation.x = 0.1; }
  const s = mesh(g, bevel(3.1, 0.2, 1.5, 0.09), SNOW(), 0, 2.74, -0.12); s.rotation.x = 0.3;
  const things = ["#ffcf5a", "#e8413c", "#7dc46a", "#ff9a4a", "#5fb8ff"];
  for (let i = 0; i < 9; i++) put(g, i % 3 ? G.ball : G.cone, mat(things[i % 5]), -1.15 + i * 0.29, 1.17 + (i % 3 ? 0 : 0.07), 0.45 + (i % 2) * 0.2, i % 3 ? 0.12 : [0.12, 0.3, 0.12]);
  put(g, G.ball, mat("#ffc870", { glow: 2.2 }), 0, 2.05, 0.4, 0.11, false);
  to.add(g); g.updateMatrixWorld(); const p = new THREE.Vector3(0, 1.9, 0.5).applyMatrix4(g.matrixWorld); return [p.x, p.y, p.z];
}

export function snowman(to: THREE.Object3D, x: number, z: number, s: number, turn: number): void {
  const g = new THREE.Group(), snow = SNOW(), coal = mat("#23253a"); g.position.set(x, 0, z); g.rotation.y = turn; g.scale.setScalar(s);
  put(g, G.ball, snow, 0, 0.45, 0, [0.62, 0.55, 0.62]); put(g, G.ball, snow, 0, 1.15, 0, 0.44); put(g, G.ball, snow, 0, 1.75, 0, 0.32);
  const nose = put(g, G.cone, mat("#ff8a3a"), 0, 1.74, 0.42, [0.06, 0.34, 0.06]); nose.rotation.x = Math.PI / 2;
  for (const k of [-1, 1]) { put(g, G.ball, coal, k * 0.11, 1.84, 0.28, 0.045); const arm = put(g, G.tube, OAK(), k * 0.62, 1.32, 0, [0.028, 0.6, 0.028]); arm.rotation.z = -k * 1.05; }
  for (const y of [1, 1.2]) put(g, G.ball, coal, 0, y, 0.42, 0.05);
  put(g, G.ring, mat("#e8413c"), 0, 1.5, 0, [0.3, 0.7, 0.3]); put(g, G.tube, coal, 0, 2.02, 0, [0.36, 0.05, 0.36]); put(g, G.tube, coal, 0, 2.22, 0, [0.23, 0.4, 0.23]); put(g, G.tube, mat("#e8413c"), 0, 2.09, 0, [0.24, 0.08, 0.24]);
  to.add(g);
}
/** People in thick coats who came to watch. They hop, and at midnight they jump with their arms up. */
export class Crowd {
  readonly obj = new THREE.Group();
  private parts: { m: THREE.InstancedMesh; at: [number, number, number]; arm?: number }[] = []; private o = new THREE.Object3D(); private spots: { x: number; z: number; turn: number; s: number; seed: number }[];
  /** 0 is watching, 1 is a party. */
  joy = 0;
  constructor(spots: { x: number; z: number; turn: number }[], seed = 3) {
    const rnd = dice(seed); this.spots = spots.map((p) => ({ ...p, s: 0.85 + rnd() * 0.3, seed: rnd() * 9 }));
    const coat = ["#c8504a", "#3f78a8", "#d89a3c", "#5a8f5f", "#8a5aa8", "#c86a90", "#4a5a8a"], hat = ["#f0d9a8", "#e8413c", "#5fb8ff", "#ffd04a", "#f3eee6", "#7dc46a"], skin = ["#f3c9a5", "#d9a07a", "#a8714f", "#f7d7bd"], c = new THREE.Color();
    const part = (geo: THREE.BufferGeometry, colors: string[], at: [number, number, number], arm?: number) => { const m = new THREE.InstancedMesh(geo, mat("#ffffff", { rough: 0.85 }), spots.length); for (let i = 0; i < spots.length; i++) m.setColorAt(i, c.set(colors[Math.floor(rnd() * colors.length)])); m.frustumCulled = false; m.castShadow = arm === undefined; m.userData.free = () => { geo.dispose(); m.dispose(); }; this.obj.add(m); this.parts.push({ m, at, arm }); };
    part(new THREE.LatheGeometry([[0, 0], [0.36, 0], [0.38, 0.1], [0.3, 0.6], [0.2, 0.95], [0, 1.02]].map(([x, y]) => new THREE.Vector2(x, y)), 12), coat, [0, 0.12, 0]);
    part(new THREE.SphereGeometry(0.25, 14, 10), skin, [0, 1.3, 0]); part(new THREE.LatheGeometry([[0, 0.5], [0.06, 0.5], [0.08, 0.42], [0.05, 0.36], [0.2, 0.26], [0.27, 0.08], [0.29, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 12), hat, [0, 1.36, 0]);
    part(new THREE.TorusGeometry(0.2, 0.075, 6, 14).rotateX(Math.PI / 2), hat, [0, 1.09, 0]);
    for (const s of [-1, 1]) part(new THREE.CapsuleGeometry(0.085, 0.42, 3, 8).translate(0, -0.25, 0), coat, [s * 0.27, 0.95, 0], s);
    this.update(0, 0);
  }
  update(time: number, _dt: number): void {
    const o = this.o; this.spots.forEach((p, i) => {
      const b = time * (2 + this.joy * 5) + p.seed * 3, hop = Math.abs(Math.sin(b)) * (0.03 + this.joy * 0.4), sway = Math.sin(time * 1.3 + p.seed) * 0.06, c = Math.cos(p.turn), s = Math.sin(p.turn);
      for (const { m, at, arm } of this.parts) { o.position.set(p.x + (at[0] * c + at[2] * s) * p.s, (at[1] + hop) * p.s, p.z + (-at[0] * s + at[2] * c) * p.s); o.rotation.set(0, p.turn, arm === undefined ? sway : arm * (0.35 + this.joy * (2.2 + Math.sin(b * 2 + arm) * 0.3)), "YXZ"); o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    });
    for (const { m } of this.parts) m.instanceMatrix.needsUpdate = true;
  }
}
let toned: THREE.Material | null = null, lit: THREE.MeshBasicMaterial | null = null;
/** Gives a shape one colour in its points, so that many colours can share a material. Use it with `vertexColors`. */
export function dye(o: THREE.Mesh, color: THREE.Color): void {
  const n = o.geometry.getAttribute("position").count, g = new THREE.BufferGeometry(), rgb = new Float32Array(n * 3);
  for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setIndex(o.geometry.index);
  for (let i = 0; i < n; i++) color.toArray(rgb, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); o.geometry = g;
}
/** Like `still`, but all plain colours together are one shape, and all lamps are another. It frees shapes that say `userData.once`. */
export function bake(g: THREE.Group): THREE.Group {
  const once: THREE.BufferGeometry[] = [], c = new THREE.Color(); toned ??= solid({ color: "#ffffff", roughness: 0.65, vertexColors: true }); lit ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.userData.once) once.push(o.geometry);
    const m = o.material as THREE.MeshStandardMaterial;
    if (o.userData.dye) dye(o, c.set(o.userData.dye));
    else if (o.material instanceof THREE.MeshBasicMaterial || m.map || m.transparent || m.userData.patches || m.side !== THREE.FrontSide || m.vertexColors) return;
    else if (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex()) { dye(o, c.copy(m.emissive).multiplyScalar(m.emissiveIntensity)); o.material = lit; }
    else { dye(o, m.color); o.material = toned; }
  });
  still(g); for (const o of once) o.dispose();
  g.traverse((o) => { if (o instanceof THREE.Mesh && o.material === lit) o.castShadow = false; });
  return g;
}
/** Little things that hang on a wall or lie in a corner throw no shadow that anybody sees, and every shadow is drawn once more. */
export function calm(g: THREE.Group, size = 1.2): THREE.Group {
  g.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere!.radius < size) o.castShadow = false; } });
  return g;
}
export const snowMat = SNOW;
