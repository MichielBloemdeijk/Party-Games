import * as THREE from "three";
import { GRID, POST, SIDES } from "../deck.ts";
import { C, H, partOf } from "../parts.ts";
import { PAINT, ROOF } from "../pieces.ts";
import type { Room } from "../schema.ts";
import { ball, box, clear, cone, cyl, fuse, glow, group, mat, melt, mesh, ring, rock, sign, solidMesh } from "./kit.ts";
import type { Around, Live } from "./pieces.ts";
import { TOY_DECOR, TOY_TINT } from "./toys.ts";

const TINT: Record<string, string> = {
  bathtub: "#cfe6f5", chair: "#f3e3c3", toilet: "#d8efe4", rocket: "#f0c9b8", fan: "#cfe0f2", plank: "#f6ead0", crate: "#cfe8d2", trampoline: "#e6d3f2", anchor: "#c9d3e4", plunger: "#f4cfcf",
  balloon: "#d4ecfb", shed: "#ead7b8", disco: "#7a66b8", sheep: "#dcebbf", blower: "#f5dfb5", fishtank: "#9fd8f2", bottle: "#f1cdb6", piano: "#ecd2c4", coop: "#f3e6b0", phonebox: "#f3cfc9", booth: "#d9d2ee", cannon: "#f2d3b3", gnome: "#d3e8bf", washer: "#d5ecf2", copier: "#dfe3ea", ...TOY_TINT,
};
/** Rooms with a wooden floor, the others have tiles. */
const WOOD = new Set(["plank", "shed", "chair", "crate", "coop", "piano", "cannon", "cuckoo"]);
/** Rooms without windows, so with whole walls for stickers. */
const BLIND = new Set(["plank", "disco"]);
export const colorOfRoom = (r: Pick<Room, "part" | "color">): string => PAINT[r.color] || TINT[r.part] || TINT.plank;
const SKIN = "#e9edf7", THICK = 0.12;
type Has = (x: number, y: number) => boolean;
export interface Shell { obj: THREE.Group; still: THREE.Mesh[]; /** Windows and domes. */ glass: THREE.Mesh[]; does: Live[] }

/** A wall of one room, seen from the inside. The skin of the ship is on the other side. */
function wall(open: boolean, tint: string, color: string, glass: THREE.Group, turn: number, at: [number, number, number]): THREE.Group {
  const g = new THREE.Group(), s = new THREE.Shape([[-C / 2, 0], [C / 2, 0], [C / 2, H], [-C / 2, H]].map(([x, y]) => new THREE.Vector2(x, y))), hole = new THREE.Path();
  if (open) { hole.absarc(0, 1.5, 0.56, 0, Math.PI * 2, true); s.holes.push(hole); }
  const slab = (depth: number, z: number, m: THREE.Material) => mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }), m, [0, 0, z]);
  g.add(slab(0.06, -0.06, mat(tint, { roughness: 0.85 })), slab(0.06, -THICK, mat(SKIN, { roughness: 0.5 })));
  g.add(mesh(box(C, 0.16, 0.05, 0.01), color, [0, 0.08, 0.02]), mesh(box(C, 0.09, 0.06, 0.01), "#ffffff", [0, H - 0.05, 0.02]), mesh(box(C, 0.42, 0.04, 0.01), color, [0, 0.1, -THICK - 0.01]), mesh(box(C, 0.1, 0.04, 0.01), color, [0, H - 0.1, -THICK - 0.01]));
  if (open) {
    g.add(mesh(ring(0.6, 0.075, 26), mat("#f4f7ff", { roughness: 0.4 }), [0, 1.5, 0.01]), mesh(ring(0.6, 0.09, 26), color, [0, 1.5, -THICK]));
    for (let i = 0; i < 8; i++) g.add(mesh(new THREE.OctahedronGeometry(0.03), "#8f9bb3", [Math.cos(i * 0.785) * 0.6, 1.5 + Math.sin(i * 0.785) * 0.6, 0.08]));
    const p = group(mesh(new THREE.CircleGeometry(0.56, 22), "#ffffff", [0, 1.5, -0.06]));
    p.position.set(...at); p.rotation.y = turn;
    glass.add(p);
  }
  g.position.set(...at); g.rotation.y = turn;
  return g;
}
function roof(part: string, color: string, glass: THREE.Group): THREE.Group {
  const g = new THREE.Group(), tall = partOf(part).dome, D = ROOF - H;
  if (tall) {
    const s = new THREE.Shape([[-C / 2, -C / 2], [C / 2, -C / 2], [C / 2, C / 2], [-C / 2, C / 2]].map(([x, y]) => new THREE.Vector2(x, y))), h = new THREE.Path();
    h.absarc(0, 0, 1.12, 0, Math.PI * 2, true);
    s.holes.push(h);
    g.add(mesh(new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false, curveSegments: 20 }), SKIN, [0, ROOF, 0], [Math.PI / 2, 0, 0]), mesh(ring(1.14, 0.07, 32), color, [0, ROOF, 0], [Math.PI / 2, 0, 0]), mesh(ring(1.12, 0.03, 32), "#f4f7ff", [0, ROOF + tall, 0], [Math.PI / 2, 0, 0]));
    glass.add(mesh(new THREE.CylinderGeometry(1.12, 1.12, tall, 24, 1, true), "#ffffff", [0, ROOF + tall / 2, 0]), mesh(new THREE.SphereGeometry(1.12, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#ffffff", [0, ROOF + tall, 0]));
  } else g.add(mesh(box(C, D, C, 0.01), SKIN, [0, H + D / 2, 0]), mesh(cyl(0.3, 0.34, 0.07, 24), glow(part === "disco" ? "#ffb3dc" : "#fff3cf", 1.5), [0, H - 0.03, 0]), mesh(box(C - 0.5, 0.03, C - 0.5, 0.01), color, [0, ROOF, 0]), mesh(box(C - 0.7, 0.04, C - 0.7, 0.01), SKIN, [0, ROOF, 0]));
  return g;
}
/** Everything around a room. `inside` adds what you only see when you are in it. */
export function shell(r: Pick<Room, "part" | "x" | "y" | "color" | "look">, has: Has, color: string, inside: boolean): Shell {
  const g = new THREE.Group(), walls = new THREE.Group(), glass = new THREE.Group(), top = roof(r.part, color, glass), tint = colorOfRoom(r), obj = new THREE.Group(), floor = new THREE.Group();
  for (const [dx, dy] of SIDES) if (!has(r.x + dx, r.y + dy)) walls.add(wall(!BLIND.has(r.part), tint, color, glass, dx ? (-dx * Math.PI) / 2 : dy > 0 ? Math.PI : 0, [(dx * C) / 2, 0, (dy * C) / 2]));
  floor.add(mesh(box(C, 0.2, C, 0.02), "#39415f", [0, -0.2, 0]));
  if (WOOD.has(r.part)) for (let i = 0; i < 6; i++) floor.add(mesh(box(C / 6 - 0.015, 0.1, C, 0.01), mat(["#c58b52", "#b67a43", "#d29a60"][i % 3], { roughness: 0.9 }), [-C / 2 + ((i + 0.5) * C) / 6, -0.05, 0]));
  else for (let i = 0; i < 16; i++) floor.add(mesh(box(C / 4 - 0.02, 0.1, C / 4 - 0.02, 0.01), (i + (i >> 2)) % 2 ? "#8ea3c8" : "#a5b8d8", [(((i % 4) - 1.5) * C) / 4, -0.05, ((Math.floor(i / 4) - 1.5) * C) / 4]));
  g.add(floor, top);
  const does = inside ? DECOR[r.part]?.(g, obj) : undefined, still = [...melt(walls, { look: r.look || undefined }), ...melt(g)].map(solidMesh);
  // The sun has to come in, so what is above your head throws no shadow. Neither does a wall.
  for (const m of still) m.castShadow = false;
  const panes = melt(glass, { look: "pane" }).map(solidMesh);
  obj.add(...still, ...panes);
  return { obj, still, glass: panes, does: does ? [does] : [] };
}
/** A stolen room says whose it is: on every wall outside, and on a board under the ceiling. */
export function property(r: Pick<Room, "x" | "y">, rooms: readonly { x: number; y: number }[], name: string, inside: boolean): THREE.Group {
  const g = new THREE.Group(), board = (w: number, h: number, both: boolean) => {
    const b = group(mesh(box(w + 0.08, h + 0.08, 0.06, 0.02), "#ffffff"));
    for (const x of [-1, 1]) b.add(mesh(ball(0.035, 8), "#8f9bb3", [x * (w / 2 - 0.08), h / 2 - 0.07, 0.04]));
    fuse(b);
    for (const back of both ? [0, 1] : [0]) { const s = sign(w, h, [`Property of ${name}`], "#d13a45", "#fbeecb"); s.position.z = back ? -0.036 : 0.036; s.rotation.y = back * Math.PI; b.add(s); }
    return b;
  };
  for (const [dx, dy] of SIDES) {
    if (rooms.some((q) => q.x === r.x + dx && q.y === r.y + dy)) continue;
    const b = board(2.5, 0.5, false);
    b.position.set(dx * (C / 2 + 0.2), 2.42, dy * (C / 2 + 0.2));
    b.rotation.set(0, dx ? (dx * Math.PI) / 2 : dy > 0 ? 0 : Math.PI, 0.05, "YXZ");
    g.add(b);
  }
  if (inside) { const b = board(1.5, 0.3, true); b.position.set(0, 2.2, 0); b.rotation.set(0, Math.PI / 4, 0.04, "YXZ"); g.add(b, ...[-0.6, 0.6].map((x) => mesh(cyl(0.012, 0.012, 0.3, 6), "#8f9bb3", [x * 0.707, 2.47, -x * 0.707]))); }
  g.position.set(r.x * C, 0, r.y * C);
  return g;
}
/** Posts in the corners and beams between rooms, for a whole ship. */
export function frame(rooms: readonly { x: number; y: number }[], posts: readonly [number, number][], color: string): THREE.Mesh[] {
  const g = new THREE.Group(), has = (x: number, y: number) => rooms.some((r) => r.x === x && r.y === y);
  for (const [x, y] of posts) g.add(mesh(cyl(POST, POST, H, 12), mat("#ffffff"), [x, H / 2, y]), mesh(cyl(0.17, 0.17, 0.2, 12), color, [x, 0.1, y]), mesh(cyl(0.24, 0.24, ROOF + 0.32, 12), color, [x + Math.sign(edge(x, y, has)[0]) * 0.08, ROOF / 2 - 0.13, y + Math.sign(edge(x, y, has)[1]) * 0.08]));
  for (const p of rooms) for (const [dx, dy] of [[1, 0], [0, 1]]) if (has(p.x + dx, p.y + dy)) g.add(mesh(box(dx ? 0.14 : C, 0.16, dx ? C : 0.14, 0.02), "#ffffff", [(p.x + dx / 2) * C, H - 0.08, (p.y + dy / 2) * C]));
  return fuse(g);
}
/** Which way is outside, seen from a corner. */
function edge(x: number, y: number, has: Has): [number, number] {
  let a = 0, b = 0;
  for (const p of [-1, 1]) for (const q of [-1, 1]) if (!has(x / C + p / 2, y / C + q / 2)) { a += p; b += q; }
  return [a, b];
}
/** Places where the next room could go. */
export function openings(rooms: readonly { x: number; y: number }[]): { x: number; y: number; from: { x: number; y: number }; dx: number; dy: number }[] {
  const at = new Set(rooms.map((r) => `${r.x},${r.y}`));
  return rooms.flatMap((r) => SIDES.filter(([dx, dy]) => !at.has(`${r.x + dx},${r.y + dy}`) && Math.abs(r.x + dx) <= GRID && Math.abs(r.y + dy) <= GRID).map(([dx, dy]) => ({ x: r.x + dx, y: r.y + dy, from: { x: r.x, y: r.y }, dx, dy })));
}
/** The round yellow button on a wall that builds a room. */
export function plusSign(dx: number, dy: number): THREE.Group {
  const g = group(mesh(cyl(0.17, 0.17, 0.05, 22), mat("#ffd166", { roughness: 0.4 }), [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(box(0.2, 0.05, 0.03, 0.01), "#1d1430", [0, 0, 0.03]), mesh(box(0.05, 0.2, 0.03, 0.01), "#1d1430", [0, 0, 0.03]));
  g.position.set(dx * (C / 2 - 0.05) + (dy ? 1.05 : 0), 0.62, dy * (C / 2 - 0.05) + (dx ? 1.05 : 0));
  g.rotation.y = dx ? (-dx * Math.PI) / 2 : dy > 0 ? Math.PI : 0;
  fuse(g);
  return g;
}

const straw = (g: THREE.Group, n: number) => { for (let i = 0; i < n; i++) g.add(mesh(box(0.03, 0.02, 0.34), i % 2 ? "#e8c65a" : "#d9b040", [Math.sin(i * 7.1) * 1.1, 0.02 + (i % 4) * 0.012, Math.cos(i * 4.3) * 1.1], [0, i * 1.7, 0])); };
/** What belongs to a room and can't be moved. `still` is melted into the room. */
const DECOR: Record<string, (still: THREE.Group, live: THREE.Group) => Live | void> = {
  ...TOY_DECOR,
  bathtub: (g) => { g.add(mesh(cyl(0.75, 0.75, 0.02, 30), "#ffffff", [0, 0.012, -0.25], [0, 0, 0], [1, 1, 1.25])); },
  chair: (g) => { g.add(mesh(cyl(1.05, 1.05, 0.02, 30), "#4cc9f0", [0, 0.012, 0]), mesh(cyl(0.8, 0.8, 0.025, 30), "#fff4d6", [0, 0.014, 0])); },
  rocket: (g) => { for (const s of [-1, 1]) g.add(mesh(cyl(0.07, 0.07, 2.7, 12), mat("#c9d1dd", { metalness: 0.5 }), [s * 1.36, 1.35, -1.2]), mesh(ring(0.09, 0.03, 16), "#ffd166", [s * 1.36, 1.2, -1.2], [Math.PI / 2, 0, 0])); },
  balloon: (_g, live) => { const b = group(...Array.from({ length: 6 }, (_, i) => mesh(ball(0.2 + (i % 3) * 0.05, 16), mat(["#ff6b6b", "#ffd166", "#80ed99", "#c77dff"][i % 4], { roughness: 0.15 }), [Math.sin(i * 1.9) * 1.05, 2.42, Math.cos(i * 1.9)]))); fuse(b); live.add(b); return { tick: (_dt, a) => { b.position.y = Math.sin(a.t * 0.9) * 0.03; } }; },
  sheep: (g) => straw(g, 40),
  coop: (g) => straw(g, 26),
  gnome: (g) => { g.add(mesh(cyl(1.25, 1.25, 0.02, 34), "#8cc46a", [0, 0.012, 0])); for (let i = 0; i < 26; i++) g.add(mesh(cone(0.03, 0.1, 5), i % 3 ? "#7ab859" : "#a3d67e", [Math.sin(i * 7.1) * 1.05, 0.06, Math.cos(i * 4.3) * 1.05])); for (const [x, z, k] of [[-0.9, 0.8, 1], [-0.65, 0.98, 0.6]]) g.add(mesh(cyl(0.05 * k, 0.06 * k, 0.2 * k, 10), "#fff4d6", [x, 0.1 * k, z]), mesh(ball(0.14 * k, 16), "#e2433f", [x, 0.2 * k, z], [0, 0, 0], [1, 0.6, 1])); },
  cannon: (g) => { g.add(mesh(cyl(1.1, 1.1, 0.02, 34), "#e2433f", [0, 0.012, 0]), mesh(cyl(0.8, 0.8, 0.025, 34), "#fff4d6", [0, 0.014, 0]), mesh(cyl(0.45, 0.45, 0.03, 30), "#e2433f", [0, 0.016, 0])); },
  fishtank: (g, live) => {
    const water = mesh(new THREE.BoxGeometry(C - 0.02, 1.26, C - 0.02), clear("#2fa8ea", 0.26, { side: THREE.DoubleSide }), [0, 0.64, 0]);
    water.renderOrder = 5;
    live.add(water);
    for (let i = 0; i < 9; i++) g.add(mesh(cone(0.07, 0.5 + (i % 3) * 0.25, 7), i % 2 ? "#4fbf6a" : "#3aa557", [Math.sin(i * 2.3) * 1.2, 0.3, Math.cos(i * 2.3) * 1.2]), mesh(rock(0.14, 0), mat("#d8c49a", { flatShading: true }), [Math.sin(i * 1.7 + 1) * 1.05, 0.05, Math.cos(i * 1.7 + 1) * 1.05]));
    const fish = (k: number, c: string) => {
      const f = group(mesh(ball(k, 14), mat(c, { roughness: 0.3 }), [0, 0, 0], [0, 0, 0], [0.6, 0.9, 1.3]), mesh(cone(k * 0.7, k, 8), c, [0, 0, -k * 1.5], [Math.PI / 2, 0, 0], [0.4, 1, 1]));
      for (const s of [-1, 1]) f.add(mesh(ball(k * 0.24, 8), "#ffffff", [s * k * 0.42, k * 0.25, k * 0.75]), mesh(ball(k * 0.12, 6), "#1b1f2e", [s * k * 0.5, k * 0.27, k * 0.94]));
      fuse(f);
      live.add(f);
      return f;
    };
    const small = [fish(0.09, "#ff8a2b"), fish(0.08, "#ffd166"), fish(0.09, "#ff5fa2")], fat = fish(0.27, "#ff7a45");
    fat.position.set(1, 0.85, 0.9);
    return { tick: (dt: number, a: Around) => {
      small.forEach((f, i) => { const q = a.t * (0.5 + i * 0.13) + i * 2; f.position.set(Math.sin(q) * 1.15, 0.5 + i * 0.22 + Math.sin(a.t * 1.3 + i) * 0.08, Math.cos(q) * 1.15); f.rotation.y = q + Math.PI / 2; });
      fat.position.y = 0.85 + Math.sin(a.t) * 0.07;
      const me = a.me();
      if (me) { const w = Math.atan2(me.x - 1, me.z - 0.9) - fat.rotation.y; fat.rotation.y += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 2); }
    } };
  },
  disco: (_g, live) => {
    const COL = ["#ff5fa2", "#ffd166", "#4cc9f0", "#80ed99", "#c77dff"].map((c) => new THREE.Color(c)), tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.03, 0.7), new THREE.MeshBasicMaterial(), 16), spots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 12), clear("#ffffff", 0.75), 14), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < 16; i++) { o.position.set(((i % 4) - 1.5) * 0.73, 0.012, (Math.floor(i / 4) - 1.5) * 0.73); o.updateMatrix(); tiles.setMatrixAt(i, o.matrix); }
    for (let i = 0; i < 14; i++) spots.setColorAt(i, COL[i % 5]);
    tiles.frustumCulled = spots.frustumCulled = false;
    live.add(tiles, spots);
    let beat = -1;
    return { tick: (_dt, a) => {
      const k = Math.floor(a.t * 2.2);
      if (k !== beat) { beat = k; for (let i = 0; i < 16; i++) tiles.setColorAt(i, c.copy(COL[(i * 7 + k * 3 + (i >> 2)) % 5]).multiplyScalar(0.62)); tiles.instanceColor!.needsUpdate = true; }
      for (let i = 0; i < 14; i++) {
        const q = a.t * 0.5 + i * 2.4, x = Math.cos(q), z = Math.sin(q), l = 1.43 / Math.max(Math.abs(x), Math.abs(z));
        o.position.set(x * l, 0.4 + ((i * 0.61) % 1) * 2, z * l);
        o.rotation.y = Math.abs(x) > Math.abs(z) ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0;
        o.updateMatrix();
        spots.setMatrixAt(i, o.matrix);
      }
      spots.instanceMatrix.needsUpdate = true;
    } };
  },
};
