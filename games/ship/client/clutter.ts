import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import { C, H, partOf } from "../parts.ts";
import type { Room } from "../schema.ts";
import { dress } from "./craft.ts";
import { random } from "./kit.ts";

// What hangs in the corners of a ship that people live in: plants, cables with small lights, spoons and mugs, and a paper rocket.
// It is one shape for the whole ship. The graphics card lets it swing, more when you walk past it.

export const SWING = { time: { value: 0 }, foot: { value: new THREE.Vector3(1e4, 0, 0) } };
/** What one piece knows: how far below its hook it is, where that hook is, and when its light blinks. */
type Part = { g: THREE.BufferGeometry; c: THREE.ColorRepresentation; at?: [number, number, number]; turn?: [number, number, number]; size?: [number, number, number]; light?: number };

let shared: THREE.Material | null = null;
function material(): THREE.Material {
  if (shared) return shared;
  const m = new (software ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ vertexColors: true, side: THREE.DoubleSide, ...(software ? {} : { roughness: 0.62 }) });
  dress(m); m.userData.keep = true;
  if (!software) {
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r);
      Object.assign(s.uniforms, { swingTime: SWING.time, swingFoot: SWING.foot });
      s.vertexShader = `attribute vec3 hook; attribute vec2 hang; uniform float swingTime; uniform vec3 swingFoot; varying float vLight;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>
        { float p = dot(hook, vec3(3.1, 0., 5.3)); vec2 to = hook.xz - swingFoot.xz; float d = length(to), near = smoothstep(1.5, .3, d);
          vec2 a = vec2(sin(swingTime * 1.7 + p), cos(swingTime * 1.35 + p * 1.7)) * (.02 + .07 * near) + to / max(d, .2) * near * .2 + vec2(sin(swingTime * 5.1 + p), cos(swingTime * 4.6 + p)) * near * .03;
          transformed.xz += a * hang.x; transformed.y += dot(a, a) * hang.x * .5;
          vLight = hang.y > 0. ? .35 + .65 * smoothstep(-.3, .3, sin(swingTime * 1.8 + hang.y * 2.4)) : 0.; }`);
      s.fragmentShader = `varying float vLight;\n${s.fragmentShader}`.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vLight * 1.8;");
    };
    m.customProgramCacheKey = () => "clutter";
  }
  return (shared = m);
}

const LEAF = ["#4f9a4c", "#66b356", "#3d8450"], BULB = ["#ff6b5e", "#ffd166", "#6fd6a0", "#59c3f0", "#ff9fd0"];
function leafy(r: () => number, n: number, long: number): THREE.BufferGeometry {
  // A vine: leaves in pairs along a line that hangs down.
  const at: number[] = [], stem = (a: number, t: number, L: number): [number, number, number] => { const o = 0.07 + Math.sqrt(t) * 0.15 + Math.sin(t * 5 + a) * 0.018, b = a + Math.sin(t * 3 + a * 2) * 0.22; return [Math.cos(b) * o, 0.05 + Math.sin(Math.min(1, t * 4) * 3.14) * 0.03 - t * t * L, Math.sin(b) * o]; };
  for (let v = 0; v < n; v++) {
    const a = (v / n) * Math.PI * 2 + r(), L = long * (0.55 + r() * 0.6), steps = 7;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, [x, y, z] = stem(a, t, L), w = 0.05 * (1.2 - t * 0.5);
      // A leaf is folded along its middle, and its tip hangs down.
      for (const s of [-1, 1]) {
        const b = a + s * (0.9 + r() * 0.6), dx = Math.cos(b), dz = Math.sin(b), p = (out: number, side: number, up: number) => [x + dx * w * out - dz * w * side, y + w * up, z + dz * w * out + dx * w * side], mid = p(1.1, 0, 0.12), tip = p(2.15, 0, -0.95), l = p(0.5, 0.5, 0.24), q = p(0.5, -0.5, 0.24), l2 = p(1.4, 0.56, 0.12), q2 = p(1.4, -0.56, 0.12);
        at.push(x, y, z, ...l, ...mid, ...l, ...l2, ...mid, ...l2, ...tip, ...mid, x, y, z, ...mid, ...q, ...q, ...mid, ...q2, ...q2, ...mid, ...tip);
      }
    }
    const line = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Vector3(...stem(a, t, L)))), 8, 0.0055, 4).toNonIndexed(), q = line.attributes.position; for (let i = 0; i < q.count; i++) at.push(q.getX(i), q.getY(i), q.getZ(i)); line.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); return g;
}
const cyl = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n), ball = (r: number, n = 10) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), string = (l: number, k = 0.005) => cyl(k, k, l, 4).translate(0, -l / 2, 0);

type Kind = (r: () => number) => Part[];
const KINDS: Record<string, Kind> = {
  plant: (r) => [
    ...[0, 1, 2].map((i): Part => ({ g: string(0.3), c: "#d9c9a0", at: [Math.cos(i * 2.09) * 0.055, 0, Math.sin(i * 2.09) * 0.055], turn: [Math.sin(i * 2.09) * -0.18, 0, Math.cos(i * 2.09) * 0.18] })),
    { g: cyl(0.115, 0.08, 0.13, 14), c: ["#c96f45", "#e9e2d0", "#4a6fb5"][Math.floor(r() * 3)], at: [0, -0.35, 0] }, { g: new THREE.TorusGeometry(0.115, 0.014, 6, 16).rotateX(Math.PI / 2), c: "#f3ead2", at: [0, -0.29, 0] }, { g: ball(0.1), c: "#3a2a20", at: [0, -0.32, 0], size: [1, 0.3, 1] },
    { g: leafy(r, 7, 0.42), c: LEAF[Math.floor(r() * 3)], at: [0, -0.28, 0] }, { g: leafy(r, 5, 0.12), c: LEAF[1], at: [0, -0.23, 0] },
  ],
  mugs: (r) => {
    const list: Part[] = [{ g: cyl(0.012, 0.012, 0.62, 8).rotateZ(Math.PI / 2), c: "#d9a441", at: [0, -0.16, 0] }, ...[-0.27, 0.27].map((x): Part => ({ g: string(0.16), c: "#3b4157", at: [x, 0, 0] }))];
    ["#e8574f", "#f3ead2", "#4aa3b8"].forEach((c, i) => { const x = -0.2 + i * 0.13, y = -0.28; list.push({ g: string(0.055, 0.004), c: "#8a8f9c", at: [x, -0.165, 0] }, { g: new THREE.TorusGeometry(0.03, 0.009, 6, 12), c, at: [x, y + 0.025, 0] }, { g: cyl(0.043, 0.038, 0.09, 12).rotateX(0.5 + r() * 0.5), c, at: [x, y - 0.045, 0.02] }); });
    list.push({ g: cyl(0.006, 0.008, 0.2, 6), c: "#c4a06a", at: [0.21, -0.28, 0] }, { g: ball(0.032), c: "#c4a06a", at: [0.21, -0.4, 0], size: [1, 1.4, 0.4] }, { g: string(0.05, 0.004), c: "#8a8f9c", at: [0.21, -0.165, 0] });
    return list;
  },
  rocket: () => [
    { g: string(0.3, 0.003), c: "#f3ead2" }, { g: cyl(0.055, 0.06, 0.18, 12), c: "#f6efe0", at: [0, -0.42, 0] }, { g: new THREE.ConeGeometry(0.055, 0.12, 12), c: "#e8574f", at: [0, -0.27, 0] }, { g: ball(0.026), c: "#59c3f0", at: [0, -0.39, 0.05], size: [1, 1, 0.5] },
    ...[0, 1, 2].map((i): Part => ({ g: new THREE.BoxGeometry(0.075, 0.1, 0.012).translate(0.075, 0, 0).rotateY(i * 2.09), c: "#e8574f", at: [0, -0.49, 0] })), { g: new THREE.ConeGeometry(0.032, 0.11, 8).rotateX(Math.PI), c: "#ffb347", at: [0, -0.565, 0], light: 3 },
  ],
};
/** A cable from corner to corner, with small lights on it. */
function cable(r: () => number, a: THREE.Vector3, b: THREE.Vector3, put: (p: Part, hook: THREE.Vector3, hang: (y: number) => number) => void): void {
  const deep = 0.24 + r() * 0.12, on = (t: number) => a.clone().lerp(b, t).add(new THREE.Vector3(0, -4 * deep * t * (1 - t), 0)), mid = on(0.5).setY(a.y), n = 9;
  const drop = (y: number) => Math.max(0, a.y - y) * 0.9;
  put({ g: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 11 }, (_, i) => on(i / 10))), 22, 0.009, 5), c: "#2a2d3c" }, mid, drop);
  for (let i = 1; i < n; i++) { const p = on(i / n); put({ g: cyl(0.014, 0.017, 0.035, 8), c: "#3b4157", at: [p.x, p.y - 0.02, p.z] }, mid, drop); put({ g: ball(0.026, 8), c: BULB[i % 5], at: [p.x, p.y - 0.056, p.z], size: [1, 1.35, 1], light: 1 + i }, mid, drop); }
}

/** Everything that hangs in these rooms, or null. A room with a dome or a bridge has no beams to hang it on. */
export function clutter(rooms: readonly Pick<Room, "part" | "x" | "y" | "theme">[]): THREE.Mesh | null {
  const list: THREE.BufferGeometry[] = [], c = new THREE.Color(), one = new THREE.Vector3(1, 1, 1);
  const put = (p: Part, hook: THREE.Vector3, hang: (y: number) => number) => {
    const g = p.g.index ? p.g.toNonIndexed() : p.g, m = new THREE.Matrix4().compose(new THREE.Vector3(...(p.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.turn ?? [0, 0, 0]))), p.size ? new THREE.Vector3(...p.size) : one), n = g.attributes.position.count;
    g.applyMatrix4(m); g.deleteAttribute("uv"); c.set(p.c);
    const col = new Float32Array(n * 3), hk = new Float32Array(n * 3), hg = new Float32Array(n * 2), y = g.attributes.position;
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); hk.set([hook.x, hook.y, hook.z], i * 3); hg.set([hang(y.getY(i)), p.light ?? 0], i * 2); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("hook", new THREE.BufferAttribute(hk, 3)); g.setAttribute("hang", new THREE.BufferAttribute(hg, 2));
    list.push(g);
  };
  for (const q of rooms) {
    if (q.part === "bridge" || partOf(q.part).dome) continue;
    const r = random(Math.abs(q.x * 71 + q.y * 37 + q.part.length * 13) + 5), x = q.x * C, z = q.y * C, theme = q.theme ?? 0, top = H - 0.09;
    for (let i = 0; i < 4; i++) r();
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].sort(() => r() - 0.5), kinds = theme === 5 ? ["plant", "plant", "plant"] : theme === 3 ? [] : theme === 2 ? ["mugs"] : theme === 4 ? ["rocket"] : ["plant", r() < 0.5 ? "mugs" : "rocket"];
    kinds.forEach((k, i) => { const [a, b] = corners[i], h = new THREE.Vector3(x + a * 0.78, top, z + b * (0.92 + r() * 0.12)), turn = Math.round(r()) * 0.4 - 0.2; for (const p of KINDS[k](r)) { p.g = p.g.index ? p.g.toNonIndexed() : p.g; const at = new THREE.Vector3(...(p.at ?? [0, 0, 0])).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(h); put({ ...p, at: at.toArray(), turn: [p.turn?.[0] ?? 0, turn, p.turn?.[2] ?? 0] }, h, (y) => Math.max(0, h.y - y)); } });
    if (theme === 0 || theme === 1 || theme === 2 || theme === 4) { const [a, b] = corners[3], s = r() < 0.5 ? [1, -1] : [-1, 1]; cable(r, new THREE.Vector3(x + a * 1.38, top + 0.02, z + b * 1.3), new THREE.Vector3(x + a * 1.38 * s[0], top + 0.02, z + b * 1.3 * s[1]), put); }
  }
  if (!list.length) return null;
  const m = new THREE.Mesh(mergeGeometries(list)!, material()); for (const g of list) g.dispose();
  m.castShadow = false; m.receiveShadow = true; m.raycast = () => {}; m.frustumCulled = false;
  return m;
}
