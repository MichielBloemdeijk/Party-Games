import * as THREE from "three";
import type { Path } from "./path.ts";
import { G, drawn, mat, put, still } from "./shapes.ts";

/** Seconds after somebody won: how far before the line the last run begins and how fast that is, until when it is slow, when they reach the counter, when both hands come down, when the chips are there, and when everybody looks at you. */
export const RUN = 3.1, PACE = 1.4, HIT = (RUN - 0.34) / PACE, SLOW = 3, CUT = 3.25, COUNTER = 4.45, SLAM = 4.6, CHIPS = 5.1, TURN = 5.65, DONE = 7.4;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const PARTS = 28;
/** Where somebody stands at the end, seen from the road. */
export interface Role { x: number; y: number; aim: number; speed: number; cheer: boolean }

/** The end of the walk: a ribbon that breaks across somebody's chest, and then the counter, with everybody around it. */
export class Finale {
  readonly obj = new THREE.Group();
  private map!: THREE.CanvasTexture; private ribbon: THREE.Mesh; private posts = new THREE.Group(); readonly chips = new THREE.Group(); private cook = new THREE.Group(); private cookHead = new THREE.Group(); private cookArms: THREE.Group[] = []; private v = new THREE.Vector3(); private side = new THREE.Vector3();
  constructor(scene: THREE.Object3D) {
    const n = PARTS + 1, g = new THREE.BufferGeometry(), uv = new Float32Array(n * 4 * 2), idx: number[] = [];
    for (let h = 0; h < 2; h++) for (let i = 0; i < n; i++) { const a = (h * n + i) * 2; const u = (h ? -1 : 1) * i / PARTS * 2.2; uv.set([u, 0, u, 1], a * 2); if (i) idx.push(a - 2, a, a - 1, a - 1, a, a + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const map = drawn(256, (c, s) => { c.fillStyle = "#e8402f"; c.fillRect(0, 0, s, s); c.fillStyle = "#fff6e0"; c.fillRect(0, s * 0.08, s, s * 0.07); c.fillRect(0, s * 0.85, s, s * 0.07); c.save(); c.scale(1, 3.6); c.font = "900 46px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("HOME", s / 2, s / 7.2); c.restore(); }); map.wrapS = THREE.RepeatWrapping; this.map = map;
    this.ribbon = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.25 })); this.ribbon.frustumCulled = false; this.ribbon.castShadow = true;
    for (const s of [-1, 1]) { put(this.posts, G.tube, mat("#f6f0e2"), 0, 0.75, s, [0.07, 1.5, 0.07]); put(this.posts, G.ball, mat("#ffcf4a", { glow: 0.4 }), 0, 1.56, s, 0.13); put(this.posts, G.coin, mat("#3a3044"), 0, 0.06, s, [0.4, 0.12, 0.4]); }
    // A paper cone full of chips, and it steams.
    put(this.chips, G.cone, mat("#f6f0e2"), 0, 0, 0, [0.17, 0.42, 0.17]).rotation.x = Math.PI; put(this.chips, G.cone, mat("#e8402f"), 0, 0.03, 0, [0.145, 0.24, 0.145]).rotation.x = Math.PI;
    for (let i = 0; i < 11; i++) { const c = put(this.chips, G.soft, mat("#ffcf4a", { glow: 0.3 }), Math.cos(i * 2.4) * 0.09 * (i % 3) * 0.6, 0.25 + (i % 4) * 0.02, Math.sin(i * 2.4) * 0.09, [0.035, 0.2, 0.035]); c.rotation.set(Math.sin(i * 5) * 0.4, 0, Math.cos(i * 3) * 0.4); }
    put(this.chips, G.ball, mat("#fff3c4"), 0.02, 0.29, 0.02, [0.08, 0.04, 0.08]); still(this.chips); this.chips.visible = false;
    // The one behind the counter, who has seen it all. +x is where the guests are.
    const white = mat("#fbf6ee"), skin = mat("#e8a87e"), dark = mat("#2a1c26"), red = mat("#d8443c"), b = new THREE.Group(), h = new THREE.Group();
    put(b, G.plush, white, 0, 0.95, 0, [0.62, 1.15, 0.86]); put(b, G.plush, red, 0.2, 0.8, 0, [0.3, 0.8, 0.66]); put(b, G.box, red, 0.3, 1.32, 0.2, [0.03, 0.4, 0.07]); put(b, G.box, red, 0.3, 1.32, -0.2, [0.03, 0.4, 0.07]); still(b);
    put(h, G.ball, skin, 0, 0, 0, [0.34, 0.36, 0.34]); put(h, G.ball, mat("#ff9f86"), 0.34, -0.03, 0, [0.12, 0.1, 0.11]); for (const s of [-1, 1]) { put(h, G.ball, skin, 0, 0, s * 0.33, [0.08, 0.1, 0.06]); put(h, G.ball, mat("#ffffff"), 0.27, 0.07, s * 0.12, [0.06, 0.085, 0.08]); put(h, G.ball, dark, 0.32, 0.07, s * 0.11, [0.03, 0.045, 0.042]); put(h, G.plush, dark, 0.3, 0.18, s * 0.13, [0.05, 0.05, 0.17]); put(h, G.plush, dark, 0.33, -0.13, s * 0.12, [0.1, 0.1, 0.26]).rotation.x = s * 0.4; }
    put(h, G.plush, white, -0.03, 0.34, 0, [0.6, 0.26, 0.62]); put(h, G.ball, white, -0.03, 0.56, 0, [0.38, 0.24, 0.38]); still(h); this.cookHead.add(h); this.cookHead.position.y = 1.86;
    for (const s of [-1, 1]) { const a = new THREE.Group(); put(a, G.tube, white, 0, -0.2, 0, [0.1, 0.42, 0.1]); put(a, G.ball, skin, 0, -0.46, 0, 0.1); if (s > 0) { put(a, G.tube, mat("#d8dce8"), 0, -0.6, 0, [0.06, 0.2, 0.06]); put(a, G.tube, mat("#8a92a6"), 0, -0.71, 0, [0.065, 0.04, 0.065]); } still(a); a.position.set(0.08, 1.4, s * 0.44); this.cookArms.push(a); this.cook.add(a); }
    this.cook.add(b, this.cookHead);
    this.obj.add(this.ribbon, this.posts, this.chips, this.cook); scene.add(this.obj);
  }
  /** `hit` is who runs through it, and `t` how long ago, or -1. */
  update(P: Path, end: number, half: number, at: number, hit: { x: number; y: number } | null, t: number, now: number, eye: number): void {
    // Everybody reads it from their own side.
    this.map.repeat.x = eye < end ? -1 : 1;
    const near = Math.abs(end - at) < 130 && t < CUT; this.ribbon.visible = near; this.posts.visible = Math.abs(end - at) < 130; if (!this.posts.visible) return;
    P.at(end, 0, 0, this.posts.position); this.posts.rotation.y = -P.turn(end); this.posts.children.forEach((o) => { o.position.z = Math.sign(o.position.z) * (half + 0.28); });
    // He salts the chips. When somebody hits the counter he jumps, and then he hands them over.
    const jump = t > SLAM && t < SLAM + 0.5 ? Math.sin((t - SLAM) / 0.5 * Math.PI) * 0.22 : 0, give = smooth((t - CHIPS + 0.3) / 0.25) * (1 - smooth((t - CHIPS - 0.35) / 0.4)); P.at(end + 5.75, 1.4, jump + Math.sin(now * 2.3) * 0.015, this.cook.position); this.cook.rotation.y = -P.turn(end) + Math.PI;
    this.cookHead.rotation.set(0, Math.sin(now * 0.7) * 0.25 * (t > CUT ? 0 : 1), t > CUT ? -0.12 : -0.3 + Math.sin(now * 2.3) * 0.05); this.cookArms.forEach((a, i) => { a.rotation.set(0, 0, 1.25 + (i ? Math.sin(now * 17) * 0.12 * (t > SLAM ? 0 : 1) : 0) + give * 0.35); a.rotation.x = i ? 0.28 : -0.28; });
    if (!near) return;
    const pos = this.ribbon.geometry.attributes.position as THREE.BufferAttribute, n = PARTS + 1, wide = half + 0.28, mid = hit ? Math.max(-wide + 0.6, Math.min(wide - 0.6, hit.y)) : 0, go = hit ? Math.max(0, (t - HIT) * 0.55) : 0;
    for (let h = 0; h < 2; h++) for (let i = 0; i < n; i++) {
      // From a post to the middle. After the break the loose end flies along with the chest and then falls.
      const s = h ? -1 : 1, u = i / PARTS, k = u * u, fly = smooth(go / 0.5), pull = hit && go > 0 ? Math.max(0, hit.x - end + 0.34) : 0, fall = Math.max(0, go - 0.35), y = (s * wide) + (mid - s * wide) * u * (1 - 0.32 * smooth((go - 0.1) / 0.9)) + (go ? s * k * 0.16 * fly : 0);
      const x = pull * k * (1 - 0.5 * smooth(fall)) + (go ? Math.sin(u * 7 - go * 13) * 0.16 * u * fly : Math.sin(now * 2.2 + u * 5 + h) * 0.05 * Math.sin(u * Math.PI)), z = 0.98 - Math.sin(u * Math.PI / 2) * 0.05 + (go ? Math.sin(u * 5 + go * 9) * 0.13 * u * fly + k * 0.06 * smooth(go / 0.35) - fall * fall * 0.9 * u : 0);
      for (const [q, up] of [[0, -0.11], [1, 0.11]] as const) { P.at(end + x, y, Math.max(0.05, z + up), this.v); pos.setXYZ((h * n + i) * 2 + q, this.v.x, this.v.y, this.v.z); }
    }
    pos.needsUpdate = true; this.ribbon.geometry.computeVertexNormals(); void this.side;
  }
  /** Where the winner is: through the ribbon, at the counter, and around with the chips. */
  winner(t: number, x: number, y: number, end: number, home: boolean): Role {
    if (t < CUT && home) return { x: end - RUN + Math.min(t, SLOW) * PACE, y: y * 0.6, aim: 0, speed: 3.6, cheer: t > HIT - 0.12 };
    if (!home) return { x: x + Math.min(t, SLOW) * 0.75, y, aim: 0, speed: t < SLOW ? 2.2 : 0, cheer: t > 0.35 };
    if (t < TURN) { const k = Math.min(1, (t - CUT) / (COUNTER - CUT)); return { x: end - 0.2 + 3.76 * smooth(k), y: 1.4, aim: 0, speed: k < 1 ? 3 : 0, cheer: false }; }
    const k = smooth((t - TURN) / 0.4); return { x: end + 3.52 - k * 0.9, y: 1.4, aim: Math.PI * k, speed: 0, cheer: t > TURN + 0.35 };
  }
  /** Everybody else, who was on the bus and gets off for this: around the winner, never in front, and in a bow around the camera. */
  friend(i: number, n: number, t: number, x: number, y: number, end: number, home: boolean): Role {
    const s = i % 2 ? 1 : -1, r = Math.floor(i / 2), late = smooth((t - (home ? SLAM + 0.35 : CUT) - i * 0.05) / 1.15); void n;
    if (home) return { x: end + 3.3 - (r % 2) * 0.75 - (1 - late) * 7, y: 1.4 + s * (1.5 + r * 1.02) - (s < 0 ? 2.6 * smooth((1 - late) * 3.4) : 0), aim: late < 1 ? 0 : Math.PI - s * 0.35, speed: late > 0 && late < 1 ? 3.4 : 0, cheer: late >= 1 };
    return { x: x - 1.1 - (r % 2) * 0.8 - (1 - late) * 3, y: y + s * (1.35 + r * 0.95), aim: s * -0.3, speed: late > 0 && late < 1 ? 2.4 : 0, cheer: late >= 1 };
  }
}
