import * as THREE from "three";
import { COLORS } from "../../../core/client/character.ts";
import { BASE, CUPBASE, statueOf } from "../../../core/client/prizes.ts";
import { software } from "../../../core/client/device.ts";
import { heightOf, type PlaceDef } from "../places.ts";
import { COLS, ROWS, cellOf } from "./art.ts";
import { ball, box, clear, cone, cyl, flame, free, fuse, glow, group, mat, mesh, ring, rock, sign } from "./kit.ts";
import { prize, toy } from "./models.ts";
import type { Around, Live } from "./pieces.ts";
import { stickerInk } from "./stickers.ts";

// How everything looks that only stands on a home planet, see garden.ts next to the rules. Few and large shapes, because a planet has many of them.

type V3 = [number, number, number];
interface Build { still: THREE.Group; live: THREE.Group; c: string }
const GOLD = "#ffc62e", WOOD = "#a8733f", BARK = "#7a5236", STONE = "#a9b0c0";
const leaf = (r: number, c: THREE.ColorRepresentation, at: V3, turn = 0, d = 1) => mesh(rock(r, d), mat(c, { flatShading: true, roughness: 0.9 }), at, [turn, turn * 2, 0]);
const shade = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
const gold = () => mat(GOLD, { metalness: 0.7, roughness: 0.25 });
const fused = (...o: THREE.Object3D[]): THREE.Group => { const g = group(...o); fuse(g); return g; };
/** How far the ground of a planet drops at this distance from where a piece stands. */
const drop = (r: number) => Math.sqrt(100 - r * r) - 10;
/** Is somebody close enough to read this? */
const near = (a: Around, far: number): boolean => { const me = a.me(); return !!me && me.lengthSq() < far * far; };

/** Words that a war left on a piece: title, text, and an icon or a number. Drawn again when they change. */
function written(live: THREE.Group, draw: (title: string, text: string, more: string) => THREE.Object3D[]): Live {
  let was: string | undefined;
  const at = group();
  live.add(at);
  return { tick: (_dt, a) => {
    at.visible = !a.home || near(a, 17);
    const now = a.home?.words.get(a.id ?? "") ?? "";
    if (now === was || !at.visible) return;
    was = now;
    for (const o of [...at.children]) free(o);
    const [title = "", text = "", more = ""] = now.split("\n");
    at.add(...draw(title, text, more));
  } };
}
/** A text in lines of about this many letters. */
function lines(text: string, wide: number, most = 4): string[] {
  const out: string[] = [];
  for (const w of text.split(" ")) if (out.length && (out.at(-1)!.length + w.length < wide)) out[out.length - 1] += ` ${w}`; else out.push(w);
  if (out.length > most) { out.length = most; out[most - 1] += "..."; }
  return out;
}
const board = (w: number, h: number, text: string[], at: V3, turn = 0, ink?: string, paper?: string) => { const s = sign(w, h, text.length ? text : [" "], ink, paper); s.position.set(...at); s.rotation.set(turn, 0, 0); return s; };

/** A cloth in the wind, with a sticker on both sides of it. */
function cloth(live: THREE.Group, w: number, h: number, at: V3, color: string): { m: THREE.Mesh; wave(t: number): void; art(n: number): void } {
  const geo = () => new THREE.PlaneGeometry(w, h, 9, 1).translate(w / 2, 0, 0), g = geo(), m = mesh(g, mat(color, { side: THREE.DoubleSide }), at), marks: THREE.Mesh[] = [];
  live.add(m);
  let shown = 0;
  const bend = (p: THREE.BufferAttribute, x0: number, k: number, t: number, off: number) => { for (let i = 0; i < p.count; i++) { const x = x0 + p.getX(i); p.setZ(i, (Math.sin(x * 4.2 - t * 5) * 0.13 * Math.min(1, x * 1.4)) * k + off); } p.needsUpdate = true; };
  return {
    m,
    wave: (t) => { bend(g.attributes.position as THREE.BufferAttribute, 0, 1, t, 0); marks.forEach((q, i) => bend(q.geometry.attributes.position as THREE.BufferAttribute, 0, 1, t, i ? -0.012 : 0.012)); },
    art: (n) => {
      if (n === shown) return;
      shown = n;
      for (const q of marks.splice(0)) { q.removeFromParent(); q.geometry.dispose(); }
      if (!n) return;
      const s = h * 0.82, cx = cellOf(n) % COLS, cy = Math.floor(cellOf(n) / COLS);
      for (const back of [false, true]) {
        const q = new THREE.PlaneGeometry(s, s, 6, 1), uv = q.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + (back ? 1 - uv.getX(i) : uv.getX(i))) / COLS, 1 - (cy + 1 - uv.getY(i)) / ROWS);
        q.translate(w / 2, 0, 0);
        if (back) { const ix = q.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } }
        const o = new THREE.Mesh(q, stickerInk());
        o.position.set(...at); o.renderOrder = 1;
        marks.push(o); live.add(o);
      }
    },
  };
}

/** Colours of plants, that have nothing to do with their owner. */
export const GARDEN_COLORS: Record<string, string> = { tree: "#5cb85f", pine: "#2f8f6b", palm: "#59bb5a", bush: "#6cc265", cactus: "#4fbf6a", mushroom: "#ff5470", rocks: STONE, fence: "#f4efe4", gardenbench: "#c58b52", nose: "#f6a58c", sign: WOOD };

export const GARDEN_BUILD: Record<string, (b: Build) => Live | void> = {
  tree: ({ still, live, c }) => {
    still.add(mesh(cyl(0.14, 0.24, 1.7, 7), BARK, [0, 0.8, 0]), mesh(cyl(0.05, 0.08, 0.7, 5), BARK, [0.24, 1.35, 0], [0, 0, -0.8]));
    const top = fused(leaf(0.95, c, [0, 2.35, 0], 0.4), leaf(0.68, shade(c, 1.14), [0.62, 1.95, 0.18], 1.1), leaf(0.7, shade(c, 0.88), [-0.55, 2.02, -0.22], 2), leaf(0.55, shade(c, 1.08), [0.05, 3, 0.12], 0.8), ...[[0.5, 1.6, 0.6], [-0.4, 1.85, 0.62], [0.2, 2.5, 0.92], [-0.7, 2.3, 0.35]].map(([x, y, z]) => mesh(ball(0.1, 7), "#ff4d4d", [x, y, z])));
    live.add(top);
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt); top.rotation.z = Math.sin(k * 24) * k * 0.07; }, react: (_n, _v, a) => { k = 1; a.note(210, 0.12, "triangle", 330); a.spray([0, 2, 0], 14, c, { speed: 2, size: 0.12, life: 1.1, gravity: 5 }); } };
  },
  pine: ({ still, c }) => { still.add(mesh(cyl(0.13, 0.2, 0.7, 6), BARK, [0, 0.3, 0]), ...[[1, 1.3, 1.05], [0.8, 1.15, 1.75], [0.58, 1, 2.45], [0.34, 0.8, 3.05]].map(([r, h, y], i) => mesh(cone(r, h, 8), mat(shade(c, 0.86 + i * 0.1), { flatShading: true, roughness: 0.9 }), [0, y, 0], [0, i * 0.5, 0]))); },
  palm: ({ still, live, c }) => {
    for (let i = 0; i < 6; i++) still.add(mesh(cyl(0.12 - i * 0.008, 0.15 - i * 0.008, 0.52, 7), i % 2 ? "#a5794c" : "#b98a59", [Math.sin(i * 0.17) * i * 0.13, 0.24 + i * 0.47, 0], [0, 0, -i * 0.09]));
    const top = group(), x = 0.66, y = 2.95;
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7, g = group(mesh(cone(0.2, 1.05, 4), mat(shade(c, i % 2 ? 1.1 : 0.9), { flatShading: true }), [0, 0.16, 0.5], [1.35, 0, 0], [1, 1, 0.3]), mesh(cone(0.2, 0.95, 4), mat(shade(c, i % 2 ? 1 : 0.82), { flatShading: true }), [0, 0.05, 1.18], [2.15, 0, 0], [1, 1, 0.3]));
      g.rotation.y = a;
      top.add(g);
    }
    top.add(mesh(ball(0.12, 8), "#6b4526", [0.1, -0.06, 0.1]), mesh(ball(0.12, 8), "#7a5230", [-0.12, -0.06, 0.04]), mesh(ball(0.11, 8), "#6b4526", [0.02, -0.08, -0.13]));
    fuse(top);
    top.position.set(x, y, 0);
    live.add(top);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt); top.rotation.z = Math.sin(a.t * 0.9) * 0.03 + Math.sin(k * 20) * k * 0.12; }, react: (_n, _v, a) => { k = 1; a.note(500, 0.5, "sine", 130); setTimeout(() => a.note(90, 0.12, "square"), 480); a.spray([x, y, 0], 5, "#6b4526", { speed: 1.2, size: 0.2, life: 0.9, gravity: 9 }); } };
  },
  bush: ({ still, c }) => { still.add(leaf(0.46, c, [0, 0.3, 0], 0.3), leaf(0.34, shade(c, 1.15), [0.38, 0.22, 0.1], 1), leaf(0.32, shade(c, 0.86), [-0.36, 0.2, 0.12], 2), ...[[0.1, 0.72, 0.1], [0.4, 0.5, 0.25], [-0.25, 0.48, 0.36], [0.05, 0.42, 0.46]].map(([x, y, z], i) => mesh(ball(0.07, 6), i % 2 ? "#ff8fb3" : "#ffffff", [x, y, z]))); },
  cactus: ({ still, live, c }) => {
    const g = fused(mesh(new THREE.CapsuleGeometry(0.24, 1.15, 3, 9), mat(c, { flatShading: true }), [0, 0.75, 0]), mesh(new THREE.CapsuleGeometry(0.12, 0.3, 3, 7), mat(c, { flatShading: true }), [0.42, 1.12, 0]), mesh(cyl(0.11, 0.11, 0.3, 7), c, [0.28, 0.9, 0], [0, 0, 1.4]), mesh(new THREE.CapsuleGeometry(0.11, 0.24, 3, 7), mat(c, { flatShading: true }), [-0.4, 0.88, 0]), mesh(cyl(0.1, 0.1, 0.3, 7), c, [-0.27, 0.72, 0], [0, 0, 1.7]), mesh(ball(0.11, 8), "#ff5fa2", [0, 1.62, 0], [0, 0, 0], [1, 0.7, 1]), mesh(ball(0.07, 7), "#ffd166", [0.42, 1.42, 0]));
    live.add(g);
    still.add(mesh(cyl(0.34, 0.42, 0.06, 9), "#d9b97c", [0, 0.02, 0]));
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt * 1.4); g.scale.set(1 - Math.sin(k * 20) * k * 0.1, 1 + Math.sin(k * 20) * k * 0.12, 1 - Math.sin(k * 20) * k * 0.1); }, react: (_n, _v, a) => { k = 1; a.note(900, 0.3, "sawtooth", 1500); a.spray([0, 1, 0.3], 10, "#ffffff", { speed: 3, size: 0.05, life: 0.5 }); } };
  },
  flowers: ({ still, live }) => {
    const tints = ["#ff8fb3", "#ffd166", "#ffffff", "#c77dff", "#ff6b6b"];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i / 9) * 0.62, h = 0.26 + ((i * 0.37) % 1) * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r; still.add(mesh(cyl(0.012, 0.015, h, 4), "#3f9e4d", [x, h / 2, z]), mesh(cyl(0.1, 0.05, 0.05, 6), mat(tints[i % 5], { flatShading: true }), [x, h, z]), mesh(ball(0.035, 5), i % 5 === 1 ? "#a8733f" : "#ffc62e", [x, h + 0.03, z])); }
    const bee = fused(mesh(ball(0.05, 7), "#ffd23f", [0, 0, 0], [0, 0, 0], [0.8, 0.8, 1.2]), mesh(cyl(0.043, 0.043, 0.025, 8), "#2b3145", [0, 0, -0.01], [Math.PI / 2, 0, 0]), mesh(ball(0.03, 5), "#ffffff", [0.05, 0.05, 0], [0, 0, 0.6], [1, 0.3, 0.7]), mesh(ball(0.03, 5), "#ffffff", [-0.05, 0.05, 0], [0, 0, -0.6], [1, 0.3, 0.7]));
    live.add(bee);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt * 0.4); const s = a.t * (1.4 + k * 9), r = 0.42 + k * 0.5; bee.position.set(Math.cos(s) * r, 0.62 + Math.sin(a.t * 3.1) * 0.08 + k * 0.6, Math.sin(s * 1.3) * r); bee.rotation.y = -s; }, react: (_n, v, a) => { if (v % 3) { k = 1; a.note(210, 1.4, "sawtooth", 260); } else a.note(780, 0.25, "sine", 980); } };
  },
  mushroom: ({ still, live, c }) => {
    const model = toy("mushroom", c), cap = model ?? group(mesh(new THREE.SphereGeometry(0.85, 16, 7, 0, 6.3, 0, 1.5), mat(c, { roughness: 0.35 }), [0, 0.42, 0], [0, 0, 0], [1, 0.55, 1]));
    if (!model) still.add(mesh(cyl(0.3, 0.42, 0.5, 10), "#fff4e0", [0, 0.25, 0]));
    if (!model) for (let j = 0; j < 6; j++) cap.add(mesh(ball(0.13, 7), "#ffffff", [Math.cos(j * 1.05) * 0.55, 0.76, Math.sin(j * 1.05) * 0.55], [0, 0, 0], [1, 0.4, 1]));
    if (!model) fuse(cap);
    live.add(cap);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt * 2); cap.scale.y = 1 - Math.sin(k * 9) * k * 0.4; const me = a.me(); if (me && k < 0.4 && me.y < 2.3 && me.x * me.x + me.z * me.z < 0.8) { k = 1; a.note(260, 0.3, "sine", 620); } } };
  },
  rocks: ({ still, c }) => { still.add(leaf(0.55, c, [0, 0.22, 0], 0.7), leaf(0.36, shade(c, 0.84), [0.55, 0.12, 0.22], 1.7), leaf(0.26, shade(c, 1.12), [-0.5, 0.08, 0.3], 2.4)); },
  fence: ({ still, c }) => { for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.42, y = drop(x); still.add(mesh(box(0.11, 0.95, 0.07), c, [x, y + 0.4, 0]), mesh(cone(0.078, 0.12, 4), c, [x, y + 0.93, 0], [0, Math.PI / 4, 0])); } still.add(mesh(box(1.9, 0.09, 0.04), c, [0, 0.62, -0.04]), mesh(box(1.9, 0.09, 0.04), c, [0, 0.28, -0.04])); },
  pond: ({ still, live }) => {
    // Round, like the planet that it lies on.
    const bowl = (r: number, up: number) => { const g = new THREE.CircleGeometry(r, 26).rotateX(-Math.PI / 2), q = new THREE.RingGeometry(0.01, r, 26, 4).rotateX(-Math.PI / 2), p = q.attributes.position; g.dispose(); for (let i = 0; i < p.count; i++) p.setY(i, drop(Math.hypot(p.getX(i), p.getZ(i))) + up); q.computeVertexNormals(); return q; };
    still.add(mesh(bowl(2.15, 0.1), "#e8d3a0"), mesh(bowl(1.85, 0.14), mat("#4bb8ea", { roughness: 0.12 })), mesh(bowl(1.05, 0.155), mat("#3aa3dc", { roughness: 0.12 })));
    for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2; if (i === 2 || i === 3) continue; still.add(leaf(0.2 + (i % 3) * 0.06, i % 2 ? STONE : "#8f97aa", [Math.cos(a) * 2.05, drop(2.05) + 0.12, Math.sin(a) * 2.05], i, 0)); }
    for (const [x, z] of [[-1.1, 0.7], [0.9, -1.1], [-0.6, -1.25]]) still.add(mesh(cyl(0.26, 0.26, 0.02, 9), "#4fbf6a", [x, drop(Math.hypot(x, z)) + 0.17, z]), mesh(cone(0.09, 0.14, 6), "#ff8fb3", [x, drop(Math.hypot(x, z)) + 0.24, z]));
    const y = mat("#ffd23f", { roughness: 0.3 }), duck = fused(mesh(ball(0.2, 10), y, [0, 0.06, 0], [0, 0, 0], [1, 0.75, 1.3]), mesh(ball(0.13, 9), y, [0, 0.27, 0.16]), mesh(cone(0.06, 0.13, 6), "#ff7a1a", [0, 0.26, 0.32], [Math.PI / 2, 0, 0]), mesh(ball(0.025, 5), "#1b1f2e", [0.07, 0.31, 0.26]), mesh(ball(0.025, 5), "#1b1f2e", [-0.07, 0.31, 0.26])), drops = mesh(ring(0.4, 0.03, 20), clear("#ffffff", 0.7), [0, 0.2, 0], [Math.PI / 2, 0, 0]);
    live.add(duck, drops);
    let k = 0;
    return { tick: (dt, a) => {
      k = Math.max(0, k - dt * 0.7);
      const s = a.t * 0.35, x = Math.cos(s) * 0.95, z = Math.sin(s) * 0.95;
      duck.position.set(x, drop(0.95) + 0.16 + Math.sin(a.t * 2.4) * 0.015 + Math.max(0, Math.sin((1 - k) * Math.PI)) * (k > 0 ? 1.5 : 0), z);
      duck.rotation.set(k * 6.28, -s, 0);
      drops.visible = k > 0.3; drops.scale.setScalar(1 + (1 - k) * 5); (drops.material as THREE.MeshBasicMaterial).opacity = k - 0.3;
    }, react: (_n, _v, a) => { k = 1; a.note(500, 0.35, "sine", 90); setTimeout(() => a.note(420, 0.14, "sawtooth", 300), 420); setTimeout(() => a.note(420, 0.14, "sawtooth", 290), 600); for (const c of ["#ffffff", "#9fe0ff"]) a.spray([0, 0.3, 0], 34, c, { speed: 3.4, up: 6, size: 0.13, life: 1, gravity: 9 }); } };
  },
  campfire: ({ still, live }) => {
    for (let i = 0; i < 9; i++) { const a = (i * Math.PI * 2) / 9; still.add(leaf(0.16, i % 2 ? STONE : "#8890a3", [Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62], i, 0)); }
    for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; still.add(mesh(cyl(0.06, 0.07, 0.85, 6), i % 2 ? BARK : "#8a5a35", [Math.cos(a) * 0.17, 0.28, Math.sin(a) * 0.17], [Math.sin(a) * -0.75, 0, Math.cos(a) * 0.75])); }
    still.add(mesh(cyl(0.45, 0.5, 0.04, 12), "#4a3b38", [0, 0.03, 0]), mesh(ball(0.2, 7), glow("#ff7a1a", 1.2), [0, 0.1, 0], [0, 0, 0], [1.4, 0.5, 1.4]));
    const fires = [0, 1, 2].map((i) => { const f = flame(), g = group(f); f.rotation.x = Math.PI / 2; f.scale.setScalar(0.8); g.position.set(Math.cos(i * 2.1) * 0.12, 0.12, Math.sin(i * 2.1) * 0.12); live.add(g); return g; });
    let up = 0, wait = 0;
    return { tick: (dt, a) => {
      up = Math.max(0, up - dt * 0.35);
      fires.forEach((f, i) => { const k = 0.72 + Math.sin(a.t * (9 + i * 2.3) + i * 2) * 0.13 + Math.sin(a.t * 23 + i) * 0.06 + up * 0.8; f.scale.set(0.95 + up * 0.35, k, 0.95 + up * 0.35); f.rotation.y = a.t * (i - 1); });
      if (!software && (wait -= dt) < 0 && near(a, 9)) { wait = 0.5; a.spray([0, 0.7, 0], 2, "#ffb347", { speed: 0.5, up: 1.6, size: 0.05, life: 1.6, gravity: -0.5 }); }
    }, react: (n, v, a) => {
      if (n === 0) { a.note(240, 0.18, "triangle", 170); return; }
      // The more people sing, the bigger the fire and the fuller the choir.
      up = Math.min(1, 0.3 + v * 0.25);
      const base = [262, 294, 330, 392, 440][Math.floor(a.t * 1.7) % 5];
      for (let i = 0; i < Math.min(4, v); i++) for (const [k, at] of [[1, 0], [1.25, 260], [1.5, 520], [1.25, 780]]) setTimeout(() => a.note(base * k * [1, 1.26, 1.5, 2][i], 0.42, i % 2 ? "triangle" : "sine", base * k * [1, 1.26, 1.5, 2][i] * 1.02), at);
      a.spray([0, 0.8, 0], 8 + v * 8, "#ffd166", { speed: 1.4, up: 3, size: 0.07, life: 1.3, gravity: 0 });
    } };
  },
  gardenbench: ({ still, c }) => { still.add(...[-0.17, 0.02, 0.21].map((z) => mesh(box(1.5, 0.06, 0.16, 0.02), c, [0, 0.45, z])), ...[0.68, 0.88].map((y) => mesh(box(1.5, 0.15, 0.05, 0.02), c, [0, y, -0.28 - (y - 0.68) * 0.25], [-0.2, 0, 0])), ...[-0.62, 0.62].flatMap((x) => [mesh(box(0.07, 0.46, 0.07, 0.01), "#3a4260", [x, 0.2, 0.18]), mesh(box(0.07, 0.95, 0.07, 0.01), "#3a4260", [x, 0.45, -0.24], [-0.1, 0, 0])])); },
  flagpole: ({ still, live, c }) => {
    still.add(mesh(cyl(0.24, 0.32, 0.22, 10), STONE, [0, 0.08, 0]), mesh(cyl(0.045, 0.06, 5.6, 8), "#f4f7ff", [0, 2.8, 0]), mesh(ball(0.12, 10), gold(), [0, 5.66, 0]), mesh(box(0.05, 0.22, 0.12, 0.01), "#3a4260", [0, 1.2, 0.07]));
    const f = cloth(live, 1.9, 1.15, [0.05, 4.9, 0], c), tint = new THREE.Color();
    let up = 1, now = "";
    return { tick: (dt, a) => {
      const h = a.home, key = h ? `${h.flagBy},${h.flagColor},${h.flagArt},${h.color}` : "";
      if (h && key !== now) { if (now) up = 0; now = key; f.m.material = (f.m.material as THREE.MeshStandardMaterial); (f.m.material as THREE.MeshStandardMaterial).color.copy(tint.set(COLORS[(h.flagBy ? h.flagColor : h.color) % COLORS.length])); f.art(h.flagArt); }
      up = Math.min(1, up + dt * 0.45);
      for (const o of live.children) o.position.y = 1.5 + (4.9 - 1.5) * (1 - (1 - up) ** 2);
      f.wave(a.t);
    }, react: (_n, _v, a) => { up = 0; [392, 523, 659, 784].forEach((hz, i) => setTimeout(() => a.note(hz, 0.3, "square"), i * 170)); } };
  },
  mailbox: ({ still, live, c }) => {
    still.add(mesh(box(0.12, 0.95, 0.12, 0.02), WOOD, [0, 0.45, 0]), mesh(box(0.42, 0.26, 0.66, 0.03), c, [0, 1.03, 0]), mesh(cyl(0.21, 0.21, 0.66, 14), c, [0, 1.16, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.17, 0.17, 0.02, 14), mat(shade(c, 0.6)), [0, 1.14, 0.335], [Math.PI / 2, 0, 0]), mesh(box(0.2, 0.025, 0.02, 0.01), "#1b1f2e", [0, 1.16, 0.35]));
    const flag = fused(mesh(box(0.03, 0.36, 0.05, 0.01), "#e2433f", [0, 0.16, 0]), mesh(box(0.03, 0.13, 0.2, 0.01), "#e2433f", [0, 0.3, 0.09])), mail = fused(mesh(box(0.26, 0.18, 0.02, 0.01), "#fff8ec", [0, 0, 0]), mesh(rock(0.03, 0), "#e2433f", [0, 0, 0.015]));
    flag.position.set(0.235, 1.08, 0.05);
    mail.position.set(0.02, 1.24, 0.4); mail.rotation.set(-0.3, 0, 0.12);
    live.add(flag, mail);
    let k = 0, hop = 0;
    return { tick: (dt, a) => { const on = !!a.home?.unread; k += ((on ? 1 : 0) - k) * Math.min(1, dt * 5); hop = Math.max(0, hop - dt * 2); flag.rotation.x = (1 - k) * 1.5; mail.visible = on || hop > 0; mail.position.y = 1.24 + (on ? Math.abs(Math.sin(a.t * 3)) * 0.05 : 0) + hop * 0.3; }, react: (_n, _v, a) => { a.note(420, 0.08, "square", 300); setTimeout(() => a.note(330, 0.08, "square", 260), 90); } };
  },
  hut: ({ still, live, c }) => {
    const wall = "#fff1d8";
    still.add(mesh(cyl(1.12, 1.2, 1.95, 12), mat(wall, { flatShading: true }), [0, 0.85, 0]), mesh(cone(1.62, 1.5, 12), mat(c, { flatShading: true }), [0, 2.5, 0]), mesh(cyl(1.2, 1.24, 0.2, 12), STONE, [0, 0.02, 0]), mesh(box(0.34, 0.8, 0.34, 0.03), "#b5564a", [0.72, 2.75, -0.35]),
      mesh(box(0.68, 1.4, 0.1, 0.03), WOOD, [0, 0.68, 1.14]), mesh(ball(0.05, 7), gold(), [0.22, 0.72, 1.2]), mesh(box(0.84, 0.1, 0.4, 0.03), c, [0, 1.52, 1.24], [0.25, 0, 0]), mesh(box(0.8, 0.09, 0.45, 0.02), STONE, [0, 0.03, 1.35]));
    for (const a of [1.35, -1.35, Math.PI]) { const w = group(mesh(box(0.56, 0.56, 0.08, 0.02), "#ffffff"), mesh(box(0.44, 0.44, 0.1, 0.01), glow("#ffdf8a", 1.15)), mesh(box(0.04, 0.46, 0.12, 0.01), "#ffffff"), mesh(box(0.46, 0.04, 0.12, 0.01), "#ffffff")); w.position.set(Math.sin(a) * 1.13, 1.2, Math.cos(a) * 1.13); w.rotation.y = a; still.add(w); }
    const puffs = [0, 1, 2].map((i) => { const m = mesh(rock(0.2, 1), clear("#ffffff", 0.5), [0.72, 3.2, -0.35]); m.userData.i = i; live.add(m); return m; });
    return { tick: (_dt, a) => puffs.forEach((m, i) => { const k = (a.t * 0.22 + i / 3) % 1; m.position.set(0.72 + Math.sin(a.t + i) * 0.1 + k * 0.5, 3.2 + k * 1.7, -0.35); m.scale.setScalar(0.5 + k * 1.3); (m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k); }), react: (_n, _v, a) => { a.note(988, 0.35, "sine"); setTimeout(() => a.note(784, 0.6, "sine"), 260); } };
  },
  lantern: ({ still, c }) => { still.add(mesh(cyl(0.13, 0.17, 0.12, 8), "#3a4260", [0, 0.05, 0]), mesh(cyl(0.035, 0.045, 1.6, 7), "#3a4260", [0, 0.85, 0]), mesh(cyl(0.16, 0.12, 0.3, 6), glow("#ffe2a0", 1.3), [0, 1.78, 0]), mesh(cone(0.23, 0.2, 6), c, [0, 2.02, 0]), mesh(cyl(0.14, 0.14, 0.05, 6), "#3a4260", [0, 1.62, 0])); },
  nose: ({ still, live, c }) => {
    const n = fused(mesh(ball(0.62, 14), c, [0, 0.42, 0.12], [0, 0, 0], [1, 0.95, 1.05]), mesh(ball(0.34, 10), mat(shade(c, 0.94)), [0.5, 0.22, 0.1]), mesh(ball(0.34, 10), mat(shade(c, 0.94)), [-0.5, 0.22, 0.1]), mesh(cyl(0.2, 0.34, 0.9, 10), c, [0, 0.95, -0.28], [-0.35, 0, 0]), mesh(ball(0.12, 8), mat(shade(c, 0.45)), [0.34, 0.12, 0.42]), mesh(ball(0.12, 8), mat(shade(c, 0.45)), [-0.34, 0.12, 0.42]));
    live.add(n);
    const eyes = [-1, 1].map((s) => { const p = fused(mesh(ball(0.17, 10), "#10142a", [0, 0, 0.27], [0, 0, 0], [1, 1, 0.6]), mesh(ball(0.045, 6), "#ffffff", [0.05, 0.07, 0.35])); p.position.set(s * 0.44, 1.32, -0.42); still.add(mesh(ball(0.34, 12), mat("#ffffff", { roughness: 0.2 }), [s * 0.44, 1.32, -0.42]), mesh(cyl(0.12, 0.2, 0.9, 8), c, [s * 0.42, 0.7, -0.5])); live.add(p); return p; }), lids = [-1, 1].map((s) => { const b = fused(mesh(box(0.56, 0.11, 0.14, 0.04), "#5a3420")); b.position.set(s * 0.44, 1.78, -0.3); live.add(b); return b; });
    let k = 0, ah = 0;
    return { tick: (dt, a) => {
      k = Math.max(0, k - dt * 1.3); ah = Math.max(0, ah - dt * 0.12);
      n.scale.set(1 + Math.sin(k * 26) * k * 0.12, 1 - Math.sin(k * 26) * k * 0.1, 1 + ah * 0.12);
      n.rotation.x = -ah * 0.25;
      const me = a.me();
      eyes.forEach((e, i) => { if (me) { const y = Math.atan2(me.x - e.position.x, me.z - e.position.z), x = -Math.atan2(me.y - 1.32, Math.hypot(me.x, me.z)); e.rotation.set(Math.max(-1, Math.min(1, x)), Math.max(-1.3, Math.min(1.3, y)), 0); } lids[i].position.y = 1.78 + ah * 0.22 + Math.sin(k * 26) * k * 0.05; lids[i].rotation.z = (i ? 1 : -1) * (0.12 - ah * 0.5); });
    }, react: (_n, v, a) => {
      k = 1;
      if (v < 2) { ah = (v + 1) / 2; a.note(240 + v * 130, 0.55, "triangle", 420 + v * 200); return; }
      ah = 0;
      a.note(900, 0.12, "sawtooth", 1300); setTimeout(() => { a.note(320, 0.7, "sawtooth", 40); a.note(1400, 0.4, "square", 200); }, 110);
      for (const x of [-0.34, 0.34]) for (const c of ["#ffffff", "#c9f27a"]) a.spray([x, 0.2, 0.7], 40, c, { speed: 9, up: 4, size: 0.16, life: 1.1, gravity: 6 });
    } };
  },
  // ---------------------------------------------------------------- what a war leaves
  sign: ({ still, live, c }) => {
    still.add(mesh(box(0.1, 1.5, 0.1, 0.02), c, [0, 0.72, -0.03]), mesh(box(1.34, 0.86, 0.07, 0.03), c, [0, 1.32, 0]));
    return written(live, (title, text) => [board(1.24, 0.18, ["LAW"], [0, 1.65, 0.04], 0, "#fff4d6", "#7a5236"), board(1.24, 0.42, lines(title || "?", 16, 3), [0, 1.36, 0.04]), ...(text ? [board(1.24, 0.16, [text.slice(0, 44)], [0, 1.05, 0.04], 0, "#5a3420", "#f0dcae")] : [])]);
  },
  colony: ({ still, live, c }) => {
    still.add(mesh(cyl(0.3, 0.38, 0.62, 8), mat("#5b6480", { flatShading: true }), [0, 0.28, 0]), mesh(cyl(0.34, 0.3, 0.08, 8), "#cfd6e6", [0, 0.62, 0]));
    const globe = group(), tilt = group(globe), stick = fused(mesh(cyl(0.014, 0.014, 0.62, 5), "#f4f7ff", [0, 0.3, 0]), mesh(new THREE.BoxGeometry(0.34, 0.21, 0.015), c, [0.18, 0.5, 0]));
    tilt.position.y = 1.06; tilt.rotation.z = 0.35; stick.position.y = 1.4;
    live.add(tilt, stick);
    const words = written(live, (title, text, n) => {
      // Every planet has its own look, and always the same one.
      let h = 7;
      for (const q of title) h = (h * 31 + q.charCodeAt(0)) % 9973;
      for (const o of [...globe.children]) free(o);
      const hue = (h % 360) / 360, col = (l: number, d = 0) => new THREE.Color().setHSL((hue + d) % 1, 0.55, l);
      globe.add(mesh(rock(0.36, 2), mat(col(0.6), { flatShading: true })), ...[0, 1, 2, 3].map((i) => mesh(rock(0.13, 1), mat(col(0.45, 0.08), { flatShading: true }), new THREE.Vector3().setFromSphericalCoords(0.29, 0.6 + ((h >> i) % 5) * 0.4, i * 1.6 + h).toArray() as V3)));
      if (h % 3 === 0) globe.add(mesh(ring(0.52, 0.03, 26), mat(col(0.75, 0.5)), [0, 0, 0], [Math.PI / 2, 0, 0]));
      fuse(globe);
      return [board(0.62, 0.2, [Number(n) > 1 ? `${title} x${n}` : title], [0, 0.42, 0.37], -0.12), ...(text ? [board(0.62, 0.13, [text.slice(0, 40)], [0, 0.24, 0.395], -0.12, "#fff4d6", "#3a4260")] : [])];
    });
    return { tick: (dt, a) => { words.tick!(dt, a); globe.rotation.y += dt * 0.5; }, react: (_n, _v, a) => a.note(523, 0.2, "triangle", 660) };
  },
  cup: ({ still, live, c }) => {
    const model = won("cup", still, live, c);
    if (model) return model;
    still.add(mesh(cyl(0.62, 0.74, 0.34, 8), mat("#5b3a8e", { flatShading: true }), [0, 0.12, 0]), mesh(cyl(0.48, 0.56, 0.3, 8), mat("#6f49ab", { flatShading: true }), [0, 0.43, 0]));
    const g = fused(mesh(cyl(0.12, 0.26, 0.5, 12), gold(), [0, 0.8, 0]), mesh(ball(0.13, 9), gold(), [0, 1.08, 0]), mesh(new THREE.LatheGeometry([[0, 0], [0.18, 0.03], [0.42, 0.3], [0.54, 0.75], [0.6, 1.12], [0.54, 1.12], [0.46, 0.72], [0.3, 0.3], [0, 0.18]].map(([x, y]) => new THREE.Vector2(x, y)), 16), gold(), [0, 1.14, 0]), mesh(ring(0.3, 0.05, 16), gold(), [0.62, 1.8, 0], [0, 0, 0], [0.8, 1, 1]), mesh(ring(0.3, 0.05, 16), gold(), [-0.62, 1.8, 0], [0, 0, 0], [0.8, 1, 1]), mesh(rock(0.2, 0), glow("#fff3b0", 1.2), [0, 2.36, 0]));
    live.add(g);
    return party(g, written(live, (title, text) => [board(0.8, 0.24, [title], [0, 0.42, 0.56], -0.12), ...(text ? [board(0.8, 0.22, lines(text, 26, 2), [0, 0.15, 0.71], -0.18, "#fff4d6", "#3a4260")] : [])]));
  },
  rocketcup: ({ still, live, c }) => {
    const model = won("rocketcup", still, live, c);
    if (model) return model;
    still.add(mesh(cyl(0.58, 0.7, 0.34, 8), mat("#2b4a7a", { flatShading: true }), [0, 0.12, 0]), mesh(cyl(0.34, 0.5, 0.34, 8), mat("#3a62a0", { flatShading: true }), [0, 0.44, 0]));
    const g = fused(mesh(new THREE.LatheGeometry([[0, 0], [0.22, 0], [0.34, 0.4], [0.36, 0.85], [0.24, 1.35], [0, 1.75]].map(([x, y]) => new THREE.Vector2(x, y)), 14), gold(), [0, 0.86, 0]), mesh(ring(0.13, 0.035, 14), "#ffffff", [0, 1.75, 0.33]), mesh(ball(0.11, 9), "#4cc9f0", [0, 1.75, 0.31]), ...[0, 1, 2].map((i) => mesh(box(0.06, 0.55, 0.42, 0.02), "#ff5470", [Math.sin(i * 2.09) * 0.42, 0.98, Math.cos(i * 2.09) * 0.42], [0, i * 2.09, 0])), mesh(cone(0.18, 0.5, 9), glow("#ffb347", 1.3), [0, 0.68, 0], [Math.PI, 0, 0]));
    live.add(g);
    return party(g, written(live, (title, text) => [board(0.78, 0.22, [title], [0, 0.44, 0.45], -0.42), ...(text ? [board(0.8, 0.22, lines(text, 26, 2), [0, 0.15, 0.67], -0.18, "#fff4d6", "#3a4260")] : [])]));
  },
  prize: ({ still, live, c }) => {
    const base = prize("base", c);
    if (base) {
      // Every prize has its own statue, that turns to look around and jumps when somebody reads about it.
      const on = group();
      let k = 0;
      still.add(base); live.add(on);
      on.position.y = BASE;
      const words = written(live, (title, text, icon) => { on.clear(); on.add(prize(statueOf(icon), c)!); return [board(0.6, 0.2, lines(title, 15, 2), [0, 0.51, 0.362], -0.064), ...(text ? [board(0.6, 0.24, lines(text, 24, 3), [0, 0.25, 0.379], -0.064, "#fff4d6", "#3a4260")] : [])]; });
      return { tick: (dt, a) => { words.tick!(dt, a); k = Math.max(0, k - dt); on.rotation.y = Math.sin(a.t * 0.8) * 0.4; on.position.y = BASE + Math.abs(Math.sin(k * 9.4)) * k * 0.25; }, react: (_n, _v, a) => { k = 1; a.note(392, 0.16, "triangle"); setTimeout(() => a.note(330, 0.4, "triangle", 300), 170); } };
    }
    still.add(mesh(cyl(0.27, 0.36, 0.72, 6), mat(c, { flatShading: true }), [0, 0.33, 0]), mesh(cyl(0.34, 0.28, 0.07, 6), gold(), [0, 0.72, 0]));
    const top = group();
    top.position.y = 1.12;
    live.add(top);
    const words = written(live, (title, text, icon) => {
      for (const o of [...top.children]) free(o);
      const back = board(0.62, 0.62, [icon || "?"], [0, 0, -0.012]);
      back.rotation.y = Math.PI;
      top.add(board(0.62, 0.62, [icon || "?"], [0, 0, 0.012]), back);
      return [board(0.6, 0.2, lines(title, 15, 2), [0, 0.5, 0.345], -0.13), ...(text ? [board(0.6, 0.22, lines(text, 24, 3), [0, 0.24, 0.375], -0.13, "#fff4d6", "#3a4260")] : [])];
    });
    return { tick: (dt, a) => { words.tick!(dt, a); top.visible = !a.home || near(a, 17); top.position.y = 1.14 + Math.sin(a.t * 1.6) * 0.05; top.rotation.y = Math.sin(a.t * 0.8) * 0.5; }, react: (_n, _v, a) => { a.note(392, 0.16, "triangle"); setTimeout(() => a.note(330, 0.4, "triangle", 300), 170); } };
  },
};
/** A cup as a model, once it is here. */
function won(name: "cup" | "rocketcup", still: THREE.Group, live: THREE.Group, c: string): Live | null {
  const base = prize("cupbase", c), top = prize(name, c);
  if (!base || !top) return null;
  const g = group(top);
  top.position.y = CUPBASE;
  still.add(base); live.add(g);
  return party(g, written(live, (title, text) => [board(0.8, 0.2, [title], [0, 0.435, 0.522], -0.145), ...(text ? [board(0.8, 0.2, lines(text, 26, 2), [0, 0.14, 0.674], -0.12, "#fff4d6", "#3a4260")] : [])]));
}
/** A cup that jumps and throws paper around when somebody shows off with it. */
function party(g: THREE.Group, words: Live): Live {
  let k = 0;
  return { tick: (dt, a) => { words.tick!(dt, a); k = Math.max(0, k - dt * 0.5); g.position.y = Math.abs(Math.sin(k * 12)) * k * 0.4; g.rotation.y = k * k * 12; }, react: (_n, _v, a) => { k = 1; [523, 659, 784, 1047, 784, 1047].forEach((hz, i) => setTimeout(() => a.note(hz, 0.2, "square"), i * 120)); for (const c of ["#ffd166", "#ff5fa2", "#4cc9f0", "#80ed99"]) a.spray([0, 2.4, 0], 18, c, { speed: 3.5, up: 5, size: 0.1, life: 1.6, gravity: 5 }); } };
}

/** The ground of a home, in the colour of its owner. `d` is how round it is. */
export function groundOf(place: PlaceDef, color: string, d: number, rnd: () => number): THREE.Group {
  const g = group(), geo = rock(place.r, d), q = geo.attributes.position, v = new THREE.Vector3(), base = soft(color), high = (x: THREE.Vector3) => heightOf(place, x.x, x.z, x.y);
  for (let k = 0; k < q.count; k++) { v.fromBufferAttribute(q, k).normalize(); v.multiplyScalar(high(v)); q.setXYZ(k, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  g.add(mesh(geo, mat(base, { flatShading: true, roughness: 0.9 })));
  if (d < 8) return g;
  // A round clearing for the fire, and spots and tufts everywhere else.
  const spot = (at: THREE.Vector3, r: number, c: THREE.Color, up: number, n = 9, rings = 1) => {
    const s = new THREE.RingGeometry(0.01, r, n, rings).rotateX(-Math.PI / 2), p = s.attributes.position, turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), at);
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i), Math.sqrt(100 - p.getX(i) ** 2 - p.getZ(i) ** 2), p.getZ(i)).applyQuaternion(turn).normalize(); v.multiplyScalar(high(v) + up); p.setXYZ(i, v.x, v.y, v.z); }
    s.computeVertexNormals();
    g.add(mesh(s, mat(c, { roughness: 0.95 })));
  };
  const look = new THREE.Vector3(place.look[0], place.look[2], place.look[1]);
  spot(look, 3.5, new THREE.Color("#e6d2a4").lerp(base, 0.12), 0.035, 30, 6);
  for (let i = 0; i < 26; i++) { const at = any(rnd); if (at.angleTo(look) < 0.42) continue; spot(at, 0.4 + rnd() * 0.8, base.clone().multiplyScalar(i % 2 ? 1.18 : 0.78), 0.03 + i * 0.0004, 8); }
  for (let i = 0; i < 90; i++) {
    const at = any(rnd), tuft = i % 4 !== 0, o = tuft ? group(...[0, 1, 2].map((k) => mesh(cone(0.035, 0.2 + rnd() * 0.14, 3), mat(base.clone().multiplyScalar(0.72 + k * 0.16), { flatShading: true }), [(k - 1) * 0.07, 0.1, (k % 2) * 0.06], [0, 0, (1 - k) * 0.35]))) : mesh(rock(0.07 + rnd() * 0.12, 0), mat(i % 8 ? "#b7bdcc" : "#8d95a8", { flatShading: true }), [0, 0, 0]);
    if (at.angleTo(look) < 0.38) continue;
    const w = group(o);
    w.position.copy(at).multiplyScalar(high(at) - 0.01);
    w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at);
    g.add(w);
  }
  return g;
}
const any = (rnd: () => number): THREE.Vector3 => { const z = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(a) * q, z, Math.sin(a) * q); };
/** The colour of somebody as grass: never too bright and never grey. */
export function soft(color: string): THREE.Color { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(color).getHSL(h); return new THREE.Color().setHSL(h.h, Math.min(0.5, h.s * 0.72), 0.44 + (h.l - 0.6) * 0.35); }
