import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { patch } from "../../../../core/client/shade.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { DEEP, HAND, PULLED, rival } from "../../rules/tooslow.ts";
import type { Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { drawn, G, mat, paint, put, shade, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { CROWD, Fans, noise, type Fan } from "./fans.ts";
import { headOf, outline, wear, type Mood as Look } from "./life.ts";
import { beam, Board, face, type Face } from "./show.ts";

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
/** How high the ring stands above the floor of the hall. */
const RING = 1.15, WHITE = "#ffffff";
/** Where a hand is while it is down, up in the air, and pulled away. */
const REST = [-0.1, 0.85, 0.5], SIDE = [0.42, 1.25, 0.66], UP = [0.95, 1.4, 0.5], GONE = [-0.85, 1.75, 0.6];
/** A slap in steps: how long everything stands still while the hand is on the face, and until the word comes. */
const TOUCH = 0.09, WORD = 0.24;

/** A hand of foam: a thick palm, four fingers and a thumb. It stands on its wrist and shows its palm to +x. */
function glove(): THREE.BufferGeometry {
  const list = [bevel(0.24, 0.56, 0.62, 0.09).clone().translate(0, 0.36, 0)].map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k); return o; });
  const add = (g: THREE.BufferGeometry) => { const o = g.toNonIndexed(); o.deleteAttribute("uv"); list.push(o); };
  for (let i = 0; i < 4; i++) add(new THREE.CapsuleGeometry(0.105, [0.26, 0.36, 0.33, 0.2][i], 4, 12).rotateX((i - 1.5) * 0.13).translate(0, 0.78 + [0, 0.05, 0.04, -0.03][i], (i - 1.5) * 0.175));
  add(new THREE.CapsuleGeometry(0.11, 0.24, 4, 12).rotateX(-0.95).translate(0.03, 0.42, -0.45));
  return mergeGeometries(list)!;
}

/** Darkness on the floor of the ring, with a pool of light below every pair. */
function dusk(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { spots: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, dark: { value: 0 }, mine: { value: new THREE.Color("#ffffff") } },
    vertexShader: "varying vec2 p; void main() { vec4 w = modelMatrix * vec4(position, 1.); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying vec2 p; uniform vec4 spots[6]; uniform float dark; uniform vec3 mine;
      void main() { float a = dark, rim = 0., own = 0.; for (int i = 0; i < 6; i++) { vec4 s = spots[i]; if (s.w <= 0.) continue; float k = min(1., abs(s.w)), d = length(p - s.xy); a *= 1. - k * smoothstep(s.z + .12, s.z - .12, d); float e = smoothstep(.11, .03, abs(d - s.z)) * k; rim = max(rim, e); if (s.w > 1.) own = max(own, e); }
        vec3 c = mix(vec3(.09, .03, .2), mix(vec3(1., .93, .75), mine, own), rim); a = max(a, rim * (.55 + .45 * own)); gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
}
/** Four stars in a circle, for around the head of somebody who fell. */
function halo(): THREE.BufferGeometry {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.075 : 0.17; if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  return mergeGeometries([0, 1, 2, 3].map((i) => new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).translate(0, 0, 0.52).rotateY((i / 4) * Math.PI * 2)))!;
}
/** The print of a hand, for on somebody's cheek. */
function print(): THREE.Texture {
  return drawn(128, (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = g.strokeStyle = "#ff3a4a"; g.lineCap = "round"; g.lineWidth = s * 0.115; g.beginPath(); g.roundRect(s * 0.28, s * 0.46, s * 0.46, s * 0.4, s * 0.12); g.fill(); for (const [x, y, t] of [[0.32, 0.2, 0.26], [0.45, 0.1, 0.42], [0.58, 0.1, 0.55], [0.7, 0.18, 0.7]]) { g.beginPath(); g.moveTo(s * x, s * 0.55); g.lineTo(s * t, s * y); g.stroke(); } g.beginPath(); g.moveTo(s * 0.34, s * 0.72); g.lineTo(s * 0.12, s * 0.5); g.stroke(); });
}

/** A wrestling ring full of people with enormous hands, and noses that tell the truth. */
export class TooSlowStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["party", { look: { key: "#fff0d8", power: 2.35, from: [-0.35, 1, 0.42], sky: "#8f7de0", ground: "#c0603c", fill: 0.95, haze: "#2a1748", hazeFrom: 22, hazeTo: 62, edgePower: 1.5 } }];
  private board!: Board;
  private fans!: Fans; private lamps!: Lamps; private beams: { o: THREE.Mesh; at: number }[] = [];
  private palm = glove();
  private ropes: { hit: THREE.Vector2; amount: { value: number }; speed: number; side: number }[] = [];
  private ring = new THREE.Group(); private target = sprite(0.75);
  private dusk = dusk(); private halo = halo(); private halos = mat("#ffd84a", { glow: 0.9 }); private print!: THREE.MeshBasicMaterial; private lines: (() => void) | null = null; private lined: unknown = null;
  /** The slap that everybody is looking at. */
  private smack: { a: string; b: string; t: number; x: number; y: number; dir: number } | null = null; private kick = 0; private last = new Map<string, number>();
  private stars: { o: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; size: number }[] = [];
  private star!: THREE.BufferGeometry;
  private words: { o: THREE.Sprite; t: number; size: number }[] = [];
  private tv!: THREE.CanvasTexture; private pen!: CanvasRenderingContext2D; private show = { until: 0, next: 0 }; private frame = 0;
  private bulbs!: THREE.InstancedMesh; private trash: { dispose(): void }[] = [];

  build(): void {
    this.board = new Board("wait", "30%", true); this.print = new THREE.MeshBasicMaterial({ map: print(), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const root = this.root, R = this.k.state().r, D = R * DEEP, light = this.k.mobile || software, rnd = dice(8), g = new THREE.Group();
    // ---- the ring
    const mode = this.k.mode(), map = drawn(1024, (c, s) => {
      c.fillStyle = mode.floorColor; c.fillRect(0, 0, s, s); const ky = R / D; c.save(); c.translate(s / 2, s / 2); c.scale(1, ky);
      c.fillStyle = shade(mode.floorColor, -0.05); for (let i = 0; i < 24; i += 2) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, s, (i / 24) * 6.2832, ((i + 1) / 24) * 6.2832); c.fill(); }
      c.fillStyle = "#c93f4e"; c.beginPath(); c.arc(0, 0, s * 0.285, 0, 7); c.fill(); c.fillStyle = "#ffcf5a"; c.beginPath(); c.arc(0, 0, s * 0.262, 0, 7); c.fill(); c.fillStyle = "#35498f"; c.beginPath(); c.arc(0, 0, s * 0.245, 0, 7); c.fill();
      // A big hand in the middle
      c.fillStyle = c.strokeStyle = shade(mode.floorColor, 0.05); c.lineCap = "round"; c.lineWidth = s * 0.043; c.beginPath(); c.roundRect(-0.08 * s, -0.03 * s, 0.16 * s, 0.15 * s, 0.05 * s); c.fill();
      for (const [x, y] of [[-0.058, -0.115], [-0.02, -0.155], [0.02, -0.15], [0.058, -0.11]]) { c.beginPath(); c.moveTo(x * 0.98 * s, 0); c.lineTo(x * 1.25 * s, y * s); c.stroke(); } c.beginPath(); c.moveTo(-0.05 * s, 0.07 * s); c.lineTo(-0.135 * s, 0.01 * s); c.stroke();
      c.restore(); c.strokeStyle = "#c93f4e"; c.lineWidth = s * 0.03; c.strokeRect(s * 0.03, s * 0.035, s * 0.94, s * 0.93); c.strokeStyle = "#35498f"; c.lineWidth = s * 0.008; c.strokeRect(s * 0.058, s * 0.067, s * 0.884, s * 0.866);
      // Many matches happened here.
      const r = dice(4); for (let i = 0; i < 60; i++) { c.globalAlpha = 0.05 + r() * 0.05; c.strokeStyle = "#4a2a3a"; c.lineWidth = 3 + r() * 9; const x = r() * s, y = r() * s, a = r() * 6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * s * 0.05, y + Math.sin(a) * s * 0.05); c.stroke(); } c.globalAlpha = 1;
    });
    const canvasM = solid({ map, roughness: 0.82 }), canvas = new THREE.Mesh(G.plane, canvasM); canvas.scale.set(R * 2 + 0.9, 1, D * 2 + 0.9); canvas.receiveShadow = true; root.add(canvas); this.trash.push(map, canvasM);
    const dark = new THREE.Mesh(G.plane, this.dusk); dark.scale.set(R * 2 + 0.9, 1, D * 2 + 0.9); dark.position.y = 0.012; root.add(dark); this.trash.push(this.dusk, this.halo, this.print, this.print.map!);
    const skirt = drawn(1024, (c, s) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#2c3f86" : "#26367a"; c.fillRect((i * s) / 8, 0, s / 8, s); } c.fillStyle = "#ffcf5a"; c.fillRect(0, 0, s, s * 0.012); c.fillRect(0, s * 0.108, s, s * 0.012); c.font = `900 ${s * 0.082}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = WHITE; c.fillText("TOO SLOW!", s * 0.27, s * 0.063); c.fillText("TOO SLOW!", s * 0.77, s * 0.063); c.fillStyle = "#ff5f6d"; for (const x of [0.02, 0.52, 0.98]) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 - 1.57, r = s * (i % 2 ? 0.014 : 0.032); c.lineTo(x * s + Math.cos(a) * r, s * 0.063 + Math.sin(a) * r); } c.fill(); } });
    skirt.repeat.set(1, 0.12); skirt.offset.set(0, 0.88); const skirtM = solid({ map: skirt, roughness: 0.75 }), front = new THREE.PlaneGeometry(R * 2 + 1.5, RING - 0.14); this.trash.push(skirt, skirtM, front);
    const cloth = new THREE.Mesh(front, skirtM); cloth.position.set(0, -RING / 2 - 0.07, D + 0.76); root.add(cloth);
    put(g, G.box, mat("#26367a"), 0, -RING / 2 - 0.07, 0, [R * 2 + 1.48, RING - 0.14, D * 2 + 1.48], false);
    for (const s of [-1, 1]) { put(g, bevel(R * 2 + 1.6, 0.16, 0.62, 0.05), surface("fabric", { color: "#c93f4e" }), 0, -0.07, s * (D + 0.5)); put(g, bevel(0.62, 0.16, D * 2 + 1.6, 0.05), surface("fabric", { color: "#c93f4e" }), s * (R + 0.5), -0.07, 0); }
    // Posts with a cushion, and three ropes that give way.
    const hx = R + 0.12, hy = D + 0.12;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = sx * sz > 0 ? "#e2404f" : "#3f6be0"; put(g, puck(0.13, 1.75, 0.03, 16), surface("metal", { color: "#c9cfe6" }), sx * (hx + 0.16), 0.85, sz * (hy + 0.16)); put(g, G.ball, mat("#ffcf5a", { metal: 0.3 }), sx * (hx + 0.16), 1.8, sz * (hy + 0.16), 0.17);
      const pad = put(g, bevel(0.42, 1.15, 0.42, 0.12), surface("fabric", { color: c }), sx * (hx - 0.02), 0.82, sz * (hy - 0.02)); pad.rotation.y = Math.PI / 4;
    }
    const lines = [["#e2404f", 0.46], ["#f5efe2", 0.82], ["#3f6be0", 1.18]] as const;
    for (const [x, z, turn, half] of [[0, -hy, 0, hx], [0, hy, 0, hx], [-hx, 0, Math.PI / 2, hy], [hx, 0, Math.PI / 2, hy]] as const) {
      const hit = new THREE.Vector2(0, 1), amount = { value: 0 }, list = lines.map(([c, y]) => { const t = new THREE.CylinderGeometry(0.055, 0.055, half * 2, 7, 36).rotateZ(Math.PI / 2).translate(0, y, 0), col = new THREE.Color(c), n = t.getAttribute("position").count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); t.setAttribute("color", new THREE.BufferAttribute(a, 3)); return t; });
      const rg = mergeGeometries(list)!; list.forEach((t) => t.dispose()); const m = patch(solid({ vertexColors: true, roughness: 0.5 }) as THREE.MeshStandardMaterial, { key: `rope${half.toFixed(2)}`, uniforms: { hit: { value: hit }, amount }, head: "uniform vec2 hit; uniform float amount;", move: `float e = 1. - pow(abs(transformed.x) / ${half.toFixed(3)}, 2.), d = transformed.x - hit.x, k = amount * e * exp(-d * d * .22); transformed.z += k; transformed.y -= abs(k) * .12 + .05 * e;` });
      const o = new THREE.Mesh(rg, m); o.position.set(x, 0, z); o.rotation.y = turn; o.castShadow = true; o.frustumCulled = false; root.add(o); this.trash.push(rg, m); this.ropes.push({ hit, amount, speed: 0, side: 0 });
    }
    // Steps at the corner, and a bell on a table.
    for (let i = 0; i < 3; i++) put(g, bevel(1.2, 0.3, 0.42, 0.04), surface("metal", { color: "#59639a" }), -R - 1.45, -RING + 0.15 + i * 0.3, -D + 0.9 - i * 0.0 + (2 - i) * 0.42, 1);
    put(g, bevel(1.5, 0.1, 1, 0.03), surface("wood", { color: "#8a5a3c" }), R + 2.1, -0.35, D * 0.35); put(g, bevel(1.4, 0.7, 0.9, 0.03), surface("fabric", { color: "#35498f" }), R + 2.1, -0.76, D * 0.35); put(g, G.half, mat("#ffcf5a", { metal: 0.5, rough: 0.3 }), R + 2.1, -0.3, D * 0.35, [0.32, 0.26, 0.32]);

    // ---- the hall
    const floor = put(g, G.plane, surface("tar", { color: "#3a2a5e" }), 0, -RING, 0, [80, 1, 80], false); floor.receiveShadow = true;
    const spots: Fan[] = [], fan = (x: number, y: number, z: number, turn: number, foam = 0.3) => { spots.push({ x: x + (rnd() - 0.5) * 0.24, y, z: z + (rnd() - 0.5) * 0.14, turn: turn + (rnd() - 0.5) * 0.4, size: 1.05 + rnd() * 0.25, color: CROWD[Math.floor(rnd() * CROWD.length)], ...(rnd() < foam ? { foam: ["#ffcf5a", "#ff7f9f", "#7fd6ff", "#8fe88f"][Math.floor(rnd() * 4)] } : {}) }); };
    const wide = 5.6, rows = light ? 4 : 6, step = 1.15, fence = surface("metal", { color: "#59639a" });
    for (let r = 0; r < rows; r++) {
      const y = -RING + 0.35 + r * 0.62, z = -D - 3.6 - r * step;
      for (const s of [-1, 1]) {
        // Behind the ring, left and right of the big screen.
        const long = 13, x0 = s * (wide + long / 2); put(g, bevel(long, 0.62 * (r + 1), step, 0.04), surface("paint", { color: r % 2 ? "#4a3a80" : "#433474" }), x0, -RING + 0.31 * (r + 1) - 0.27, z, 1, false);
        for (let i = 0; i < 12; i++) fan(s * (wide + 0.7 + i * 1.02), y, z, s * -0.25);
        // Next to the ring.
        const x = s * (R + 4.2 + r * step), deep = D * 2 + 5; put(g, bevel(step, 0.62 * (r + 1), deep, 0.04), surface("paint", { color: r % 2 ? "#4a3a80" : "#433474" }), x, -RING + 0.31 * (r + 1) - 0.27, 0.6, 1, false);
        for (let i = 0; i < Math.floor(deep / 1.08); i++) fan(x, y, 0.6 - deep / 2 + 0.6 + i * 1.08, (-s * Math.PI) / 2);
      }
    }
    // The people in front: you look past their heads.
    for (let i = 0; i < 15; i++) if (Math.abs(i - 7) > 0) fan((i - 7) * 1.25, -RING - 0.45, D + 3.15 + (i % 2) * 0.3, Math.PI, 0.4);
    for (const [x, z, w, d] of [[0, -D - 2.6, R * 2 + 8, 0.12], [-R - 3.3, 0, 0.12, D * 2 + 5], [R + 3.3, 0, 0.12, D * 2 + 5]]) { put(g, bevel(w, 0.12, d, 0.03), fence, x, -RING + 1.0, z); put(g, bevel(w, 0.6, d * 0.6, 0.02), surface("paint", { color: "#d8404f" }), x, -RING + 0.5, z); }
    this.fans = new Fans(spots); root.add(this.fans.obj);

    // ---- the big screen, with a stage in front of it
    const sz = -D - 5.2, SW = wide * 2 - 1, SH = 4.1, sy = 2.2;
    put(g, bevel(wide * 2, RING - 0.1, 3.4, 0.06), surface("paint", { color: "#35285e" }), 0, -RING / 2, sz + 1.5); put(g, bevel(SW + 0.7, SH + 0.7, 0.5, 0.1), surface("metal", { color: "#3a3468" }), 0, sy, sz - 0.3);
    this.pen = (() => { const c = document.createElement("canvas"); c.width = light ? 640 : 1024; c.height = Math.round((c.width * SH) / SW); return c.getContext("2d")!; })();
    this.tv = new THREE.CanvasTexture(this.pen.canvas); this.tv.colorSpace = THREE.SRGBColorSpace; const tvM = new THREE.MeshBasicMaterial({ map: this.tv, color: new THREE.Color(1.15, 1.15, 1.15) }), tvG = new THREE.PlaneGeometry(SW, SH), tv = new THREE.Mesh(tvG, tvM); tv.position.set(0, sy, sz); root.add(tv); this.trash.push(this.tv, tvM, tvG);
    // Bulbs all around it, that run when everything counts double.
    const at: [number, number][] = []; for (let i = 0; i < 26; i++) for (const s of [-1, 1]) at.push([((i - 12.5) / 12.5) * (SW / 2 + 0.17), sy + s * (SH / 2 + 0.17)]); for (let i = 1; i < 10; i++) for (const s of [-1, 1]) at.push([s * (SW / 2 + 0.17), sy + (i / 10 - 0.5) * (SH + 0.34)]);
    const bm = new THREE.MeshBasicMaterial({ color: "#ffffff" }); this.bulbs = new THREE.InstancedMesh(G.low, bm, at.length); const o = new THREE.Object3D(); at.forEach(([x, y], i) => { o.position.set(x, y, sz + 0.05); o.scale.setScalar(0.085); o.updateMatrix(); this.bulbs.setMatrixAt(i, o.matrix); this.bulbs.setColorAt(i, new THREE.Color("#ffcf7a")); }); root.add(this.bulbs); this.trash.push(bm, this.bulbs);
    // Light: a truss with lamps, and beams that look around.
    this.lamps = new Lamps(40); root.add(this.lamps.obj);
    for (const s of [-1, 1]) { put(g, bevel(0.3, 7.5, 0.3, 0.04), fence, s * (wide + 0.1), 2.4, sz + 0.3); for (let i = 0; i < 4; i++) this.lamps.add({ x: s * (wide + 0.1), y: 0.6 + i * 1.25, z: sz + 0.55, color: i % 2 ? "#ff5f9f" : "#5fa8ff", size: 1.5, pool: 0, power: 0.9 }); }
    this.lamps.add({ x: 0, y: 12, z: 0, color: "#ffe2b0", size: 0.1, pool: R * 1.3, power: 0.1 });
    for (const [x, z, c] of [[-R, -D, "#ff6f9f"], [R, -D, "#6fa8ff"], [-R, D, "#6fa8ff"], [R, D, "#ff6f9f"]] as const) this.lamps.add({ x, y: 1.8, z, color: c, size: 1.1, pool: 3.4, power: 0.35 });
    if (!software) for (let i = 0; i < 4; i++) { const b = beam(22, 3.4, i % 2 ? "#ffd9a0" : "#ff9fd0", 0.2); b.position.set((i < 2 ? -1 : 1) * (wide + 3 + (i % 2) * 5), 9.5, -D - 6 + (i % 2) * 2); root.add(b); this.beams.push({ o: b, at: i }); }
    root.add(still(g));

    // ---- marks
    put(this.ring, G.ring, mat("#412039"), 0, 0, 0, [0.96, 0.4, 0.96], false); put(this.ring, G.ring, mat("#ffda37", { glow: 0.8 }), 0, 0.04, 0, [0.83, 0.5, 0.83], false); this.target.material = sign("▼", "#ffda37"); this.target.position.y = 3; this.ring.add(this.target); root.add(this.ring);
    const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.5 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } this.star = new THREE.ShapeGeometry(s);
    this.trash.push(this.star, this.palm);
  }
  override dispose(): void { this.board.dispose(); this.lines?.(); for (const t of this.trash) t.dispose(); for (const q of this.stars) q.o.material.dispose(); }

  // ---------------------------------------------------------------- the big screen

  /** Shows two people and what happened between them, for everybody to see. */
  private tell(title: string, color: string, left?: [id: string, how: Face, nose: number], right?: [id: string, how: Face, nose: number]): void {
    const g = this.pen, W = g.canvas.width, H = g.canvas.height, S = this.k.state();
    const k = g.createLinearGradient(0, 0, W, H); k.addColorStop(0, shade(color, -0.24)); k.addColorStop(1, shade(color, -0.36)); g.fillStyle = k; g.fillRect(0, 0, W, H);
    g.save(); g.translate(W / 2, H * 0.45); g.fillStyle = color; g.globalAlpha = 0.45; for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, W, (i / 14) * 6.2832 + this.time * 0.2, ((i + 0.5) / 14) * 6.2832 + this.time * 0.2); g.fill(); } g.restore();
    const who = (e: [string, Face, number] | undefined, x: number, way: number) => { const p = e && S.players.get(e[0]); if (!e || !p) return; face(g, x, H * 0.36, H * 0.23, this.k.color(e[0]), e[1], e[2], way); g.font = `900 ${H * 0.095}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineWidth = H * 0.03; g.strokeStyle = "#0b1030"; const name = p.name.slice(0, 12); g.strokeText(name, x, H * 0.715); g.fillStyle = WHITE; g.fillText(name, x, H * 0.715); };
    who(left, right ? W * 0.27 : W * 0.5, 1); who(right, W * 0.73, -1);
    let px = H * 0.25; g.textAlign = "center"; g.textBaseline = "middle"; do g.font = `900 ${px}px system-ui, sans-serif`; while (g.measureText(title).width > W * 0.92 && (px -= 6) > 20);
    g.save(); g.translate(W / 2, H * 0.855); g.rotate(-0.035); g.lineJoin = "round"; g.lineWidth = px * 0.24; g.strokeStyle = "#0b1030"; g.strokeText(title, 0, 0); g.fillStyle = "#ffdf6a"; g.fillText(title, 0, 0); g.restore();
    this.tv.needsUpdate = true;
  }
  /** When nothing happens: who is ahead, and what this is about. */
  private idle(): void {
    const S = this.k.state(), all = [...S.players].filter(([, p]) => p.inGame).sort((a, b) => b[1].score - a[1].score), n = this.frame++ % 3, best = all[0], liar = [...all].sort((a, b) => b[1].meter - a[1].meter)[0];
    if (S.phase !== "playing" || !best || (n !== 1 && best[1].score < 1)) this.tell(this.frame % 2 ? "HIGH FIVE!" : "TOO SLOW!", this.frame % 2 ? "#3fa86a" : "#c93f6e", all[0] && [all[(this.frame * 2) % all.length][0], "smile", 0], all[1] && [all[(this.frame * 2 + 1) % all.length][0], this.frame % 2 ? "smile" : "laugh", this.frame % 2 ? 0 : 0.9]);
    else if (n === 1 && liar?.[1].meter > 0.2) this.tell("DO NOT TRUST", "#8f3fae", [liar[0], "smile", liar[1].meter * 1.7]);
    else this.tell(S.beat ? "ALL DOUBLE!" : "IN THE LEAD", S.beat ? "#d8662f" : "#3f6fd0", [best[0], "smile", 0]);
  }

  // ---------------------------------------------------------------- every frame

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, T = this.k.content().tooslow.main, red = p.meter >= T.red;
    if (!own.hand) {
      const h = (own.hand = new THREE.Group()), color = this.k.color(a.id), foam = mat(color, { rough: 0.95 }); put(h, this.palm, foam); put(h, bevel(0.02, 0.34, 0.4, 0.008), mat("#fff4dc"), 0.125, 0.36, 0); put(h, puck(0.21, 0.2, 0.05, 20), mat("#fff4dc"), 0, 0.02, 0);
      a.hero.gear.add(h); own.arm = put(a.hero.gear, puck(0.1, 1, 0.02, 12), mat(color), 0, 0.9, 0.3); own.at = [...REST]; own.v = [0, 0, 0];
      const n = (own.nose = new THREE.Group()); own.wood = put(n, new THREE.CylinderGeometry(0.075, 0.105, 1, 12).rotateZ(-Math.PI / 2).translate(0.5, 0, 0), surface("wood", { color: "#f0b080", own: true, size: 0.3 }));
      own.tip = put(n, G.ball, solid({ color: "#ff7a5e", emissive: "#ff2010", emissiveIntensity: 0, roughness: 0.35 }), 1, 0, 0, 0.13); own.leaf = put(n, G.ball, mat("#6fce5e"), 0.6, 0.17, 0, [0.15, 0.03, 0.08]); own.leaf.rotation.z = 0.6; n.position.set(0.36, 1.13, 0); a.hero.gear.add(n); own.long = 0; own.tick = 0; own.size = 0;
      own.free = own.wood.geometry; this.trash.push(own.wood.geometry, own.tip.material);
      own.mark = sprite(1.15); own.mark.material = sign("SLAP!", "#ff5a4a"); this.root.add(own.mark);
      own.halo = new THREE.Mesh(this.halo, this.halos); own.halo.visible = false; this.root.add(own.halo);
      const head = headOf(a); own.prints = []; if (head) for (const s of [-1, 1]) { const o = new THREE.Mesh(this.cheek, this.print); o.position.set(s * 0.53, 0.42, 0.12); o.rotation.y = s * Math.PI / 2 - s * 0.3; o.scale.setScalar(0.6); o.visible = false; head.add(o); own.prints.push(o); }
    }
    const mine = a.id === this.k.me, st = this.k.state(), foe = rival(st, a.id), duel = !!foe, over = st.phase === "results"; own.duel = duel;
    if (mine && this.lined !== a.hero) { this.lines?.(); this.lined = a.hero; this.lines = outline(a, this.k.color(a.id)); }
    // The hand swings like something heavy: it goes too far, and comes back.
    own.slap = Math.max(0, (own.slap ?? 0) - dt * 3.4); own.swing = Math.max(0, (own.swing ?? 0) - dt * 3.2);
    const to = own.swing > 0 ? [1.15, 1.25, 0.42 - Math.sin((1 - own.swing) * Math.PI) * 1.5] : p.tag === HAND ? (duel ? UP : SIDE) : p.tag === PULLED ? GONE : REST, at = own.at as number[], v = own.v as number[], stiff = p.tag === HAND ? 190 : 260;
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01) { const h = Math.min(0.01, left); for (let i = 0; i < 3; i++) { v[i] += ((to[i] - at[i]) * stiff - v[i] * 17) * h; at[i] += v[i] * h; } }
    const touch = this.smack && this.smack.a === a.id && this.smack.t < TOUCH; if (touch) { at[0] = 0.82; at[1] = 1.42; at[2] = 0.06; v[0] = v[1] = 0; v[2] = -14; own.size = 1.45; }
    const want = own.swing > 0 ? 1.45 : p.tag ? (duel ? 0.8 + p.barrierCd * 0.55 : mine ? 0.62 + p.barrierCd * 0.35 : 0.5 + p.barrierCd * 0.12) : 0; own.size += (want - own.size) * Math.min(1, dt * (want ? 13 : 9));
    const full = duel && p.tag === HAND && p.barrierCd >= 1 ? 1 : 0, size = own.size * (1 + own.slap * 0.45 + full * 0.05 * Math.sin(this.time * 26 + a.x)), shown = own.size > 0.12;
    own.hand.visible = own.arm.visible = shown && this.k.state().phase !== "results";
    if (shown) {
      own.hand.position.set(at[0], at[1] - 0.2, at[2]); own.hand.scale.setScalar(size); let side = Math.atan2(Math.sin(Math.PI / 2 - a.aim), Math.cos(Math.PI / 2 - a.aim)); if (Math.abs(side) > Math.PI / 2) side -= Math.sign(side) * Math.PI;
      own.hand.rotation.set(0, own.swing > 0 ? 0.9 : -Math.max(-0.75, Math.min(0.75, side)), p.tag === PULLED ? 0.9 : -0.1 - v[0] * 0.03 + Math.sin(this.time * 8 + a.y) * 0.05);
      const dx = at[0] - 0.05, dy = at[1] - 0.2 - 0.78, dz = at[2] - 0.32, l = Math.hypot(dx, dy, dz); own.arm.position.set(0.05 + dx / 2, 0.78 + dy / 2, 0.32 + dz / 2); own.arm.scale.set(1, l, 1); own.arm.quaternion.setFromUnitVectors(UPWARD, this.v.set(dx / l, dy / l, dz / l));
    }
    // The nose creaks out a bit further with every lie.
    own.long += (p.meter - own.long) * Math.min(1, dt * 5); own.wob = Math.max(0, (own.wob ?? 0) - dt * 1.6);
    const long = own.long * 2 * (1 + Math.sin(own.wob * 22) * own.wob * 0.16), n = own.nose as THREE.Group; n.visible = own.long > 0.03; own.wood.scale.set(long, 1 + own.long * 0.3, 1 + own.long * 0.3); own.tip.position.x = long; own.tip.scale.setScalar(0.12 + own.long * 0.1 + (red ? 0.05 + 0.035 * Math.sin(this.time * 13) : 0)); own.tip.material.emissiveIntensity = red ? 1.7 + Math.sin(this.time * 13) * 0.7 : 0; own.leaf.visible = own.long > 0.42; own.leaf.position.x = long * 0.62; n.rotation.z = 0.1 + Math.sin(own.wob * 30) * own.wob * 0.12;
    own.mark.visible = red && a.id !== this.k.me && p.tag !== HAND && p.stun <= 0; if (own.mark.visible) { own.mark.position.set(a.x, 2.6 + Math.abs(Math.sin(this.time * 6)) * 0.22, a.y); own.mark.scale.setScalar(1.25 + 0.12 * Math.sin(this.time * 12)); }
    own.vx = p.vx; own.vy = p.vy;

    if (p.tag === HAND) pose.arms = "hold";
    if (p.tag === PULLED) { pose.lean = -0.38; pose.arms = "up"; }
    let look: Look | null = null;
    if (own.laugh > 0) { own.laugh -= dt; pose.body = "cheer"; pose.lean = -0.18; look = "laugh"; }
    else if (own.glad > 0) { own.glad -= dt; look = "happy"; }
    else if (duel && p.tag === PULLED) look = "cool"; else if (red && !p.tag) look = "panic"; else if (own.sore > 3.2) look = "sad";
    own.sore = Math.max(0, (own.sore ?? 0) - dt); for (const o of own.prints as THREE.Object3D[]) o.visible = own.sore > 0;
    if (p.stun > 0.05) {
      own.down = (own.down ?? 0) + dt; pose.body = "fall"; look = own.flown ? "shock" : "dizzy";
      if (own.flown) { const t = Math.max(0, own.down - TOUCH); if (t > 0.75) look = "dizzy"; pose.spin = t * 15 * Math.max(0.2, 1 - t); pose.lean = Math.min(1.3, t * 7); a.hero.lift(Math.max(0, Math.sin(Math.min(1, t * 1.9) * Math.PI)) * 1.7 + Math.min(0.35, t * 3)); }
      else { const t = Math.min(1, own.down * 3.2); pose.lean = 1.45 * t; pose.spin = (1 - t) * -5; a.hero.lift(0.25 + Math.sin(t * Math.PI) * 0.5); }
    } else { own.down = 0; own.flown = false; a.hero.lift(0); }
    // While the hand is on the face nobody moves. Then they catch up with where the rules have them.
    const k = this.smack, still_ = k && k.t < TOUCH && (k.a === a.id || k.b === a.id); if (still_) { own.off = [k.b === a.id ? k.x - a.x : own.sx - a.x, k.b === a.id ? k.y - a.y : own.sy - a.y]; pose.dt = Math.min(pose.dt, 0.002); } else { own.sx = a.x; own.sy = a.y; }
    if (own.off) { a.hero.obj.position.x += own.off[0]; a.hero.obj.position.z += own.off[1]; if (!still_) { const f = Math.exp(-dt * 16); own.off[0] *= f; own.off[1] *= f; if (Math.abs(own.off[0]) + Math.abs(own.off[1]) < 0.02) own.off = null; } }
    wear(a, p, this.k.content(), over ? (p.place === 1 ? "happy" : p.place > st.players.size / 2 ? "sad" : null) : look);
    const h = own.halo as THREE.Mesh; h.visible = !over && p.stun > 0.05 && own.down > (own.flown ? 0.8 : 0.3); if (h.visible) { h.position.set(a.hero.obj.position.x + Math.cos(-a.aim) * 0.3, 1.15 + Math.sin(this.time * 5) * 0.08, a.hero.obj.position.z); h.rotation.set(0.25, this.time * 5, 0); }
    // Only names that you need: close by, or worth a slap.
    const eye = this.k.actor(this.k.me); a.own.head = mine || over || !eye?.alive || own.mark.visible || foe === this.k.me || (Math.hypot(a.x - eye.x, a.y - eye.y) < 4.5 && p.stun <= 0) ? undefined : [-999, 0];
  }
  private cheek = new THREE.PlaneGeometry(1, 1);
  override away(a: Actor): void { if (a.own.mark) a.own.mark.visible = a.own.halo.visible = false; }
  private v = new THREE.Vector3();
  override update(dt: number): void {
    super.update(dt); this.step = dt; this.board.update(dt); this.fans.update(dt);
    const s = this.k.state(), T = this.k.content().tooslow.main, me = s.players.get(this.k.me), on = s.beat > 0 && s.phase === "playing", R = s.r, D = R * DEEP;
    // Words and the clock
    const live = s.phase === "playing", limit = this.k.mode().timeLimit, left = Math.max(0, (limit > 0 ? Math.min(T.time, limit) : T.time) - s.timer), whole = Math.ceil(left);
    this.board.clock(live ? `${whole}` : null, whole, left <= 10); this.board.say(live && me?.inGame ? this.hint(me) : "");
    // A slap squashes the head against the hand.
    if (this.smack) { const k = this.smack; k.t += dt; const head = this.k.actor(k.b) && headOf(this.k.actor(k.b)!); if (head) { const t = k.t < TOUCH ? 1 : Math.max(0, 1 - (k.t - TOUCH) * 7), w = k.t < TOUCH ? 1 : 1 + Math.sin((k.t - TOUCH) * 40) * 0.25; head.scale.set(1 - 0.34 * t * w, 1 + 0.2 * t, 1 + 0.12 * t); } if (k.t > 0.4) { head?.scale.set(1, 1, 1); this.smack = null; } }
    this.kick = Math.max(0, this.kick - dt * 2.6);
    // Light on every pair, and brighter on yours.
    let n = 0, some = false; const spots = this.dusk.uniforms.spots.value as THREE.Vector4[]; for (const [id, p] of s.players) { const o = live && n < 6 ? rival(s, id) : ""; if (!o || o < id) continue; const a = this.k.actor(id), b = this.k.actor(o); if (!a || !b) continue; some = true; const own = id === this.k.me || o === this.k.me, t = Math.min(1, (this.last.get(id + o) ?? 0) + dt * 6); this.last.set(id + o, t); spots[n++].set((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(1.35, Math.hypot(a.x - b.x, a.y - b.y) / 2 + 0.85), t + (own ? 1 : 0)); }
    if (!some) this.last.clear(); for (; n < 6; n++) spots[n].w = 0; const dark = this.dusk.uniforms.dark; dark.value += ((some ? 0.5 : 0) - dark.value) * Math.min(1, dt * (some ? 5 : 1.2)); (this.dusk.uniforms.mine.value as THREE.Color).set(this.k.color(this.k.me));
    const offer = live && me && !rival(s, this.k.me) ? this.k.actor(me.hold) : undefined; this.ring.visible = !!offer?.alive; if (offer?.alive) { this.ring.position.set(offer.x, 0.06, offer.y); this.target.position.y = 2.9 + Math.sin(this.time * 9) * 0.14; }
    // Ropes: somebody hangs in them, or was just thrown back.
    for (const r of this.ropes) r.side = 0;
    for (const p of s.players.values()) {
      if (!p.alive || !p.inGame) continue;
      const at = [[-D - p.y, p.x], [p.y - D, p.x], [-R - p.x, -p.y], [p.x - R, -p.y]] as const, push = [-p.vy - p.my, p.vy + p.my, -p.vx - p.mx, p.vx + p.mx];
      at.forEach(([d, along], i) => { const r = this.ropes[i], k = 0.62 + d; if (k > 0 && k > r.side) { r.side = k; r.hit.x += (along - r.hit.x) * 0.5; if (push[i] > 5) r.speed = Math.max(r.speed, push[i] * 0.75); } });
    }
    this.ropes.forEach((r, i) => { const out = [-1, 1, -1, 1][i]; let v = Math.abs(r.amount.value) * Math.sign(r.amount.value * out || 1); r.speed += ((r.side * 0.7 - v) * 230 - r.speed * 5.5) * Math.min(dt, 0.03); v += r.speed * Math.min(dt, 0.03); r.amount.value = Math.max(-0.7, Math.min(1.3, v)) * out; });
    // The big screen, the bulbs, the beams
    if (this.time > this.show.until && this.time > this.show.next) { this.show.next = this.time + 1.7; this.idle(); }
    if (!software) { const c = this.c, k = Math.floor(this.time * (on ? 12 : 3)); if (k !== this.tick) { this.tick = k; for (let i = 0; i < this.bulbs.count; i++) this.bulbs.setColorAt(i, c.set((i + k) % 3 ? "#7a4a2a" : on ? "#ff7fc0" : "#ffcf7a").multiplyScalar((i + k) % 3 ? 0.7 : 2.4)); this.bulbs.instanceColor!.needsUpdate = true; } }
    for (const { o, at } of this.beams) o.rotation.set(Math.PI - 0.85 + Math.sin(this.time * (0.35 + at * 0.05) + at * 1.3) * 0.2, 0, (at < 2 ? 1 : -1) * 0.75 + Math.sin(this.time * (0.5 + at * 0.04) + at * 2.1) * (0.2 + this.fans.joy * 0.3), "ZXY");
    this.stars = this.stars.filter((q) => { q.t += dt; const k = q.t / 0.26; q.o.scale.setScalar((0.4 + Math.sqrt(k) * 1.4) * q.size); q.o.material.opacity = Math.min(1, (1 - k) * 1.6); q.o.lookAt(q.o.position.x, 40, q.o.position.z + 34); q.o.rotateZ(q.t * 3); if (k < 1) return true; q.o.removeFromParent(); q.o.material.dispose(); return false; });
    this.words = this.words.filter((q) => { q.t += dt; const k = q.t / 1.15, pop = Math.min(1, q.t * 9); const z = q.t < 0 ? 0.001 : (pop < 1 ? pop * 1.35 : 1 + 0.35 * Math.exp(-(q.t - 0.11) * 14)) * (k > 0.85 ? (1 - k) / 0.15 : 1) * q.size; q.o.scale.set(4.2 * z, 1.4 * z, 1); q.o.position.y += dt * 0.7; if (k < 1) return true; q.o.removeFromParent(); return false; });
  }
  private c = new THREE.Color(); private tick = -1;
  /** What you should do right now, and only until you have seen it once. */
  private hint(p: Player): string {
    const s = this.k.state(), T = this.k.content().tooslow.main, up = p.tag === HAND, foe = rival(s, this.k.me); let text = "";
    if (s.timer < 1) this.seen.clear();
    const say = (key: string, line: string) => { if (!text && (this.seen.get(key) ?? 0) < 4) text = key + "|" + line; };
    if (p.stun > 0 || s.timer < 3.6) return "";
    if (p.meter >= T.red) say("red", "Your nose is red! Run, or hold up your hand");
    else if ([...s.players].some(([id, q]) => id !== this.k.me && q.alive && q.meter >= T.red && q.tag !== HAND)) say("slap", "A red nose! Slap it with your hand");
    if (foe) say("duel", "Run into them. Or let go just before!"); else if (up) say("look", "Look at somebody with a hand up"); else say("hand", "Hold your hand up");
    if (!text) return "";
    const [key, line] = text.split("|"); this.seen.set(key, (this.seen.get(key) ?? 0) + this.step); return line;
  }
  private seen = new Map<string, number>(); private step = 0;

  override camera(at: Place, _self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), R = s.r, k = (R + 0.3) / 7.2, up = innerHeight > innerWidth;
    if (overview) return { from: [Math.sin(this.time * 0.1) * 2, 8.5 * k, 15.5 * k], to: [0, 0.4, -1.5] };
    if (s.phase === "results") return { x: 0, y: 0, height: 15 * k };
    // A slap goes through the camera as well.
    const hit = this.smack, z = Math.sin(Math.min(1, this.kick) * Math.PI * 0.5) * 0.24, near = (v: [number, number, number], to: number, x: number, y: number): [number, number, number] => [v[0] + (x - v[0]) * to, v[1] + (1 - v[1]) * to, v[2] + (y - v[2]) * to], x0 = hit?.x ?? at.x, y0 = hit?.y ?? at.y;
    // Upright the whole ring is there, with everybody in it.
    if (up) { const d = (R * 2 + 0.7) / (2 * Math.tan((23 * Math.PI) / 180) * (innerWidth / innerHeight)), x = at.x * 0.1; return { from: near([x, d * 0.76, d * 0.65 + at.y * 0.12], z, x0, y0), to: [x, 0, -0.4 + at.y * 0.12] }; }
    return { from: near([at.x * 0.3, 8.5 * k, 11.7 * k + at.y * 0.16], z, x0, y0), to: [at.x * 0.28, 0.55, -1.2 * k + at.y * 0.14] };
  }
  /** A word in the ring, where everybody can see who it is about. */
  private word(text: string, color: string, x: number, y: number, size = 0.8, late = 0): void { for (const q of this.words) if (Math.hypot(q.o.position.x - x, q.o.position.z - y) < 3) q.t = Math.max(q.t, 1); const o = sprite(0.01); o.material = shout(text, color); o.renderOrder = 8; const R = this.k.state().r - (innerHeight > innerWidth ? 2.6 : 1.8); o.position.set(Math.max(-R, Math.min(R, x)), 1.05, y + 1.5); this.root.add(o); this.words.push({ o, t: -late, size }); }
  override event(f: Fx): boolean {
    if (f.k !== "do" && f.k !== "greet") return false;
    const F = this.k.fx, me = this.k.me, mine = f.id === me, near = this.k.near(f.x, f.y), S = this.k.state(), a = this.k.actor(f.id);
    const poor = f.k === "greet" ? "" : [...S.players].find(([id, p]) => id !== f.id && p.alive && Math.hypot(p.x - f.x, p.y - f.y) < 0.9)?.[0] ?? "";
    const clap = (size: number, color: string, z = 0) => { const o = new THREE.Mesh(this.star, paint(color, 1)); o.position.set(f.x, 1.35, f.y + z); this.root.add(o); this.stars.push({ o, t: 0, size }); };
    if (f.k === "do") {
      if (f.what === "hand") { noise("swing", mine ? 0.6 : near * 0.15, 0.8); if (mine) sound("zip", 0.25, 0.8); }
      if (f.what === "pull") noise("swing", mine ? 0.8 : near * 0.2, 1.3);
      if (f.what === "duel") { const o = rival(S, f.id); if (mine || o === me) { sound("ding", 0.35, 1.5); navigator.vibrate?.(15); } }
      if (f.what === "miss" && mine) { this.word(f.n ? `AWKWARD ${signed(-f.n)}` : "AWKWARD", "#c6cfee", f.x, f.y, 0.7); sound("plop", 0.7); noise("ooh", 0.2); }
      if (f.what === "double") { noise("bell", 1); setTimeout(() => noise("bell", 1), 220); setTimeout(() => noise("roar", 0.8), 300); this.fans.cheer(1); this.board.call("Double!", "Everything counts twice", "#ff8f4d", 1.4, "star"); this.show.until = this.time + 2; this.tell("ALL DOUBLE!", "#d8662f"); }
      if (f.what === "slapped" && a) { a.own.flown = true; a.own.down = 0; a.own.sore = 5; if (mine) navigator.vibrate?.([80, 40, 160]); }
      if (f.what === "slap") {
        // The hand is on the face and everything stands still. Then the head goes, and the rest of the body after it.
        if (a) { a.own.swing = 1; a.own.glad = 1.6; a.hero.act("throw"); } this.smack = { a: f.id, b: poor, t: 0, x: f.x, y: f.y, dir: f.a };
        const own = mine || poor === me, best = Math.max(...[...S.players.values()].map((p) => p.score)), leader = (S.players.get(poor)?.score ?? 0) >= best - 3;
        noise("smack", own ? 1.3 : 0.5 + near * 0.4); noise("ooh", 0.8); setTimeout(() => noise("roar", 0.7), 350); this.fans.cheer(1);
        setTimeout(() => { this.kick = own ? 1 : leader ? 0.6 : 0.25; F.ring(f.x, f.y, 2.6, "#fff4d8", 0.3, 0.25); F.shake(own ? 0.4 : 0.12); F.smoke(f.x, 0.9, f.y, 4, "#fff4e4", { a: f.a, cone: 0.8, speed: 6, up: 1.4, size: 0.34, life: 0.45, alpha: 0.7 }); }, TOUCH * 1000);
        this.word(own ? `SLAP! ${signed(mine ? f.n : -this.k.content().tooslow.main.ouch)}` : "SLAP!", mine ? "#ffcf4d" : "#ff6a5a", f.x - Math.cos(f.a) * 0.6, f.y + 0.3, own ? 0.8 : 0.65, WORD); if (mine) navigator.vibrate?.(90);
        this.show.until = this.time + 2.6; this.tell("SLAPPED!", "#d83f4e", [f.id, "laugh", 0], poor ? [poor, "sad", 0.3] : undefined);
      }
      return true;
    }
    const involved = mine || f.other === me, volume = involved ? 1 : near * 0.24, points = Math.max(f.points, f.otherPoints) / (S.beat ? 2 : 1), big = Math.min(1, (points - 1) / 2);
    if (f.kind === "five") {
      sound("slap", volume, 1.1 - big * 0.3); if (big > 0.6) noise("smack", volume * 0.5, 1.2);
      clap(0.45 + big * 0.5, "#fff6c8", -0.3); if (big > 0.6) F.ring(f.x, f.y, 2, "#fff0b0", 0.3, 0.9); F.sparks(f.x, 1.35, f.y, 5 + Math.round(big * 7), "#ffe9a8", { speed: 4 + big * 3, up: 3, life: 0.35, size: 0.05 });
      for (const id of [f.id, f.other]) { const q = this.k.actor(id); if (q) { q.own.slap = 1; q.own.glad = 1.2; } }
      if (involved) { F.shake(0.1 + big * 0.15); navigator.vibrate?.(35); this.word(`${big > 0.6 ? "HUGE FIVE" : "HIGH FIVE"} ${signed(mine ? f.points : f.otherPoints)}`, "#8dff9f", f.x, f.y, 0.85); }
    } else {
      if (a) { a.own.laugh = 1.1; a.own.wob = 1; } this.fans.cheer(0.75); sound("haha", involved ? 0.9 : 0.25 + near * 0.3); noise("grow", mine ? 0.7 : volume * 0.5); noise("ooh", involved ? 0.5 : 0.2);
      if (involved) this.word(mine ? `FOOLED THEM ${signed(f.points)}` : `TOO SLOW! ${f.otherPoints ? signed(f.otherPoints) : ""}`, mine ? "#ff9ad8" : "#ff6a5a", f.x, f.y, 0.95); else if (!this.words.some((q) => q.t < 0.9)) this.word("TOO SLOW!", "#ffcf4d", f.x, f.y, 0.75);
      const at = [f.x + Math.cos(f.a) * 0.8, f.y + Math.sin(f.a) * 0.8]; setTimeout(() => { play("smash", volume * 0.7); F.dust(at[0], at[1], 8, { color: "#fff4dc", speed: 3.4, size: 0.5 }); }, 280);
      if (this.time > this.show.until - 1.4) { this.show.until = this.time + 2.3; this.tell("TOO SLOW!", "#a83fb0", [f.id, "laugh", 0.3 + (S.players.get(f.id)?.meter ?? 0) * 1.3], [f.other, "shock", 0]); }
      if (f.other === me) { F.shake(0.3); navigator.vibrate?.(140); }
    }
    return true;
  }
  override buttons(p: Player): [string, string] { return [p.tag === HAND ? "Let go?" : "Hand up", ""]; }
  override how(): [string, string] { return ["Hold for a high five. Let go to trick", ""]; }
  override ready(p: Player): number { const t = this.k.content().tooslow.main; return 1 - Math.max(p.dashCd / t.pause, p.stun / Math.max(t.fall, 0.01)); }
  override score(p: Player): string { return String(Math.round(p.score)); }
}
const shouts = new Map<string, THREE.SpriteMaterial>();
/** A word as wide as it needs to be, with a thick dark line around it. */
function shout(text: string, color: string): THREE.SpriteMaterial {
  let m = shouts.get(text); if (m) return m;
  const c = document.createElement("canvas"); c.width = 768; c.height = 256; const g = c.getContext("2d")!; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; let px = 210; do g.font = `900 italic ${px}px system-ui, sans-serif`; while (g.measureText(text).width > 690 && (px -= 6) > 20);
  g.translate(384, 128); g.rotate(-0.06); g.lineWidth = px * 0.26; g.strokeStyle = "#0b1030"; g.strokeText(text, 0, 0); g.fillStyle = color; g.fillText(text, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; shouts.set(text, (m = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }))); return m;
}
const UPWARD = new THREE.Vector3(0, 1, 0);
