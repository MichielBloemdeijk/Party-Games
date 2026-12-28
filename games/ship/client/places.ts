import * as THREE from "three";
import { BARN, BELL, BOX, BUTTON, FIRST_PLACE, HERD, LENS, PADS, PLACES, SOFA, WRECK, dirOf, heightOf } from "../places.ts";
import { software } from "../../../core/client/device.ts";
import { Meadow, air, belt, ground as soilOf, type Ground } from "./nature.ts";
import { ball, box, clear, cyl, fuse, group, mat, mesh, random, rock, sign } from "./kit.ts";
import { part, toy } from "./models.ts";
import { outing, turnTo, v3 } from "./outings.ts";
import type { ShipState } from "../schema.ts";

type V = THREE.Vector3;
const big = (p: string, c: string, k: number) => { const g = part(p, c); g.scale.setScalar(k); return g; };
export interface PlaceView {
  obj: THREE.Group;
  /** `you` is where you stand when you are here. */
  tick(dt: number, t: number, you: V | null, state: ShipState): void;
  react(n: number, v: number): void;
  /** How far the eye is away. From very far only the planet itself is drawn. */
  see(far: number): void;
}
interface Kit { obj: THREE.Group; put(o: THREE.Object3D, d: V, turn?: number, live?: boolean): THREE.Group }
export type Fill = (k: Kit) => Omit<PlaceView, "obj" | "see">;

const still = { tick: () => {}, react: () => {} };
const FILL: Fill[] = [
  ({ put }) => {
    const herd = HERD.map((d, i) => {
      const g = group(big("sheep", "#fff", 1.1));
      if (i === BELL) g.add(mesh(cyl(0.05, 0.13, 0.15, 14), mat("#ffc62e", { metalness: 0.7, roughness: 0.25 }), [0, 0.42, 0.62]));
      fuse(g);
      g.rotation.y = i * 2;
      put(g, v3(d), 0, true);
      return { g, hop: 0 };
    });
    put(group(big("shed", "#c2445a", 2.6)), v3(BARN), 2.8);
    for (let i = 0; i < 9; i++) put(group(mesh(box(0.09, 0.8, 0.09), "#f4efe4", [0, 0.4, 0]), mesh(box(1.25, 0.09, 0.05), "#f4efe4", [0, 0.6, 0]), mesh(box(1.25, 0.09, 0.05), "#f4efe4", [0, 0.32, 0])), v3(dirOf(1.02 + Math.sin(i) * 0.02, i * 0.19 - 1.6)));
    return {
      tick: (dt, t, you) => herd.forEach((h, i) => { h.hop = Math.max(0, h.hop - dt * 1.5); h.g.position.y = Math.abs(Math.sin(h.hop * 9)) * h.hop * 0.5; h.g.rotation.x = you ? Math.max(0, Math.sin(t * 0.7 + i * 2)) * 0.16 : 0; }),
      react: (n) => { if (herd[n]) herd[n].hop = 1; },
    };
  },
  ({ put }) => {
    for (const [id, la, lo, k, a, b] of WRECK) { const m = big(id, "#ff8a5b", k); m.rotation.set(a, 1, b); m.position.y = 0.5; put(group(m), v3(dirOf(la, lo))); }
    const gold = () => mat("#ffd166", { metalness: 0.4 }), chest = toy("chest") ?? group(mesh(box(1.2, 0.7, 0.9), "#8a4fd0", [0, 0.35, 0]), mesh(box(1.26, 0.12, 0.96), gold(), [0, 0.12, 0]), mesh(box(0.14, 0.72, 0.94), gold(), [0.35, 0.36, 0]), mesh(box(0.14, 0.72, 0.94), gold(), [-0.35, 0.36, 0]));
    const lid = toy("lid") ?? group(mesh(box(1.26, 0.26, 0.96), "#a56be6", [0, 0.13, 0.45]), mesh(box(0.26, 0.26, 0.08), gold(), [0, 0.06, 0.95]));
    fuse(chest); fuse(lid);
    lid.position.set(0, 0.7, -0.45);
    const beam = mesh(cyl(0.75, 0.35, 5, 20), clear("#ffd166", 0.2, { side: THREE.DoubleSide }), [0, 2.9, 0]), all = group(chest, lid, beam), w = put(all, v3(BOX), 0.4, true);
    let open = 0, wait = 0;
    return {
      tick: (dt, t, you) => {
        if (you) turnTo(all, w, you);
        wait = Math.max(0, wait - dt);
        open = Math.max(0, Math.min(1, open + (wait > 0 ? dt * 1.5 : -dt * 0.7)));
        lid.rotation.x = -1.9 * (1 - (1 - open) ** 3);
        beam.visible = open > 0.2;
        all.rotation.z = open ? 0 : Math.max(0, Math.sin(t * 2.4) - 0.8) * Math.sin(t * 34) * 0.25;
      },
      react: () => { wait = 4; },
    };
  },
  ({ put }) => {
    const m = "#ff6b6b", sofa = toy("sofa") ?? group(mesh(box(2.4, 0.45, 0.95, 0.12), m, [0, 0.32, 0]), mesh(box(2.4, 0.8, 0.3, 0.12), m, [0, 0.75, -0.42]), mesh(box(0.35, 0.7, 1, 0.12), m, [1.15, 0.45, 0]), mesh(box(0.35, 0.7, 1, 0.12), m, [-1.15, 0.45, 0]), mesh(box(1, 0.16, 0.7, 0.07), "#ff8f8f", [0.52, 0.6, 0.05]), mesh(box(1, 0.16, 0.7, 0.07), "#ff8f8f", [-0.52, 0.6, 0.05]));
    turnTo(sofa, put(sofa, v3(SOFA), 0), v3(dirOf(0.86, 1.25)).multiplyScalar(10));
    const tele = toy("telescope") ?? group(...[0, 1, 2].map((i) => mesh(cyl(0.03, 0.03, 1.2, 8), "#dfe5ee", [Math.sin(i * 2.1) * 0.25, 0.55, Math.cos(i * 2.1) * 0.25], [Math.cos(i * 2.1) * -0.4, 0, Math.sin(i * 2.1) * 0.4])), mesh(cyl(0.12, 0.16, 1.1, 18), "#4cc9f0", [0, 1.3, 0.1], [1.1, 0, 0]), mesh(cyl(0.18, 0.18, 0.14, 18), "#ffd166", [0, 1.52, 0.56], [1.1, 0, 0]));
    put(tele, v3(LENS));
    return still;
  },
  ({ put }) => {
    const pads = PADS.map((d, i) => {
      const c = ["#ff5470", "#ffd166", "#4cc9f0"][i % 3], model = toy("mushroom", c), cap = model ?? group(mesh(new THREE.SphereGeometry(0.85, 22, 10, 0, 6.3, 0, 1.5), mat(c, { roughness: 0.35 }), [0, 0.5, 0], [0, 0, 0], [1, 0.55, 1]));
      if (!model) {
        for (let j = 0; j < 6; j++) cap.add(mesh(ball(0.12, 10), "#ffffff", [Math.cos(j * 1.05) * 0.55, 0.83, Math.sin(j * 1.05) * 0.55], [0, 0, 0], [1, 0.4, 1]));
        cap.add(mesh(cyl(0.3, 0.4, 0.5, 14), "#fff4e0", [0, 0.25, 0]));
      }
      fuse(cap);
      put(cap, v3(d), 0, true);
      return { cap, d: v3(d), k: 0 };
    });
    return { react: () => {}, tick: (dt, _t, you) => { const u = you?.clone().normalize(); for (const q of pads) { q.k = Math.max(0, q.k - dt * 2); q.cap.scale.y = 1 - Math.sin(q.k * 9) * q.k * 0.4; if (u && q.k < 0.4 && u.angleTo(q.d) < 0.9 / 11 && you!.length() < 11.7) q.k = 1; } } };
  },
  ({ put }) => {
    const cap = mesh(cyl(1.3, 1.3, 0.5, 34), mat("#f0444f", { roughness: 0.22 }), [0, 0.75, 0]), c = group(cap), s = group(sign(1.9, 0.9, ["Really, do not"], "#fff", "#c5303b"));
    fuse(c);
    put(group(mesh(cyl(1.7, 1.95, 0.6, 34), "#3a4260", [0, 0.3, 0])), v3(BUTTON));
    put(c, v3(BUTTON), 0, true);
    s.children[0].position.y = 1.5;
    s.add(mesh(cyl(0.05, 0.05, 1.3, 8), "#dfe5ee", [0, 0.55, -0.05]));
    const w = put(s, v3(dirOf(0.83, 0.5)), 0, true);
    let k = 0;
    return { tick: (dt, _t, you) => { k = Math.max(0, k - dt); c.position.y = -Math.min(1, k * 2) * 0.15; if (you) turnTo(s, w, you); }, react: () => { k = 0.8; } };
  },
];

/** What every place is made of, and what flies around it, in the order of places.ts. */
const MADE: Ground[] = ["grass", "canyon", "ice", "candy", "plates", "patch", "marble", "boxes", "cobbles", "pool", "grass"];
const tinted = (g: THREE.BufferGeometry, c: string): THREE.BufferGeometry => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
const pick = (i: number, ...c: string[]) => c[i % c.length];
const AROUND: Record<number, (r: number) => THREE.Mesh> = {
  1: (r) => belt(r + 2.9, (i, q) => tinted(rock(0.16 + q() ** 2 * 0.62, 1).scale(1, 0.7, 0.85), pick(i, "#b0623a", "#d98c52", "#7a3d2a", "#c9c2b8")), 64, BITS(), 0.38, 5, 2.2),
  2: (r) => belt(r + 2.8, (_, q) => tinted(new THREE.OctahedronGeometry(0.14 + q() ** 3 * 0.5).scale(0.6, 1.5, 0.6), q() < 0.6 ? "#cfeaff" : "#8fb8f0"), 90, BITS(0.15), -0.5, 8, 1.7),
  3: (r) => belt(r + 2.9, (i) => tinted(new THREE.SphereGeometry(0.62, 14, 10), pick(i, "#ff5470", "#fff0dc", "#ffc23d", "#4cc9f0")), 13, BITS(0.2), 0.3, 13, 0.2),
  5: (r) => belt(r + 2.9, (i) => (i % 3 ? tinted(new THREE.BoxGeometry(0.7, 0.5, 0.55), pick(i, "#c98f57", "#5f8fb8", "#d9564a")) : tinted(new THREE.TorusGeometry(0.34, 0.12, 6, 12), "#ffd166")), 17, BITS(), 0.55, 31, 1.4),
  8: (r) => belt(r + 2.8, (i) => tinted(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 14), pick(i, "#ffc62e", "#ffdc7a")), 16, BITS(0.25, 0.6), 0.2, 41, 0.3),
  9: (r) => belt(r + 2.6, (_, q) => tinted(new THREE.SphereGeometry(0.16 + q() * 0.42, 12, 9), q() < 0.5 ? "#ffffff" : "#d8f4ff"), 34, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }), 0.25, 43, 2),
};
const BITS = (rough = 0.8, metal = 0): THREE.Material => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
/** One of the small places. It is measured from its own middle, like the people who walk on it. */
export function placeView(i: number): PlaceView {
  const p = PLACES[i], obj = new THREE.Group(), ground = new THREE.Group(), rnd = random(p.seed + 3), base = new THREE.Color(p.ground), hsl = { h: 0, s: 0, l: 0 }; base.getHSL(hsl);
  // Green ones have grass and air, and the others are of stone.
  const kind = MADE[i] ?? "stone", green = kind === "grass", top = green ? new THREE.Color().setHSL(hsl.h * 0.6 + 0.108, 0.48, 0.34) : base.clone().multiplyScalar(0.92);
  obj.add(ground, soilOf(p, software ? 10 : 20, { top, under: green ? new THREE.Color("#8d6b4a") : base.clone().multiplyScalar(0.5), kind }));
  const grass = green ? new Meadow(p, top, ["#ffffff", "#ffd95a", "#ff9fc4"], rnd, null, 0.8) : null, busyAt: { at: THREE.Vector3; r: number }[] = [];
  if (grass) obj.add(grass.obj, air(p.r, top, p.seed, true)); else if (kind === "ice" || kind === "pool") obj.add(air(p.r, new THREE.Color("#a8dcff"), p.seed, kind === "pool"));
  const round = AROUND[i]?.(p.r); if (round) obj.add(round);
  const always = new Set<THREE.Object3D>(obj.children.filter((o) => o !== ground && o !== grass?.obj));
  const put = (o: THREE.Object3D, d: V, turn = 0, live = false): THREE.Group => {
    const w = group(o);
    o.rotation.y += turn;
    w.position.copy(d).multiplyScalar(heightOf(p, d.x, d.z, d.y) - 0.04);
    w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    (live ? obj : ground).add(w); if (!(o as THREE.Mesh).isMesh) { const b = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); busyAt.push({ at: d.clone().normalize(), r: Math.max(b.x, b.z) * 0.5 }); }
    return w;
  };
  const any = () => v3(dirOf(Math.asin(rnd() * 2 - 1), rnd() * 6.283)), shade = (k: number) => new THREE.Color(p.ground).multiplyScalar(k);
  if (software) for (let k = 0; k < 16; k++) put(mesh(new THREE.CircleGeometry(0.35 + rnd() * 0.6, 9), mat(shade(k % 2 ? 1.16 : 0.84)), [0, 0.06, 0], [-Math.PI / 2, 0, 0]), any());
  // Where something is going on, no rocks lie in the way.
  const busy = i < FIRST_PLACE - 1 ? [] : [p.look, ...p.uses.map((u) => u.at)].map((d, j) => ({ d: v3(d), near: j ? 1.9 : 7 }));
  for (let k = 0; k < 60; k++) { const s = 0.12 + rnd() * 0.34, d = any(); if (!busy.some((q) => q.d.angleTo(d) * p.r < q.near)) put(mesh(rock(s, 2), mat(green ? (k % 2 ? "#a8aebb" : "#8b8f9f") : shade(k % 2 ? 1.15 : 0.7), { roughness: 0.9 }), [0, s * 0.2, 0], [k, k * 2, 0], [1, 0.7, 0.9]), d); }
  const does = (outing(i) ?? FILL[i])({ put, obj });
  // Once the rocks are part of the ground, their empty holders still cost a transform
  // every frame. Keep holders with signs, glass or slots for lost rooms.
  const holders = [...ground.children];
  fuse(ground); grass?.trim(busyAt);
  for (const w of holders) if (!w.children.length) ground.remove(w);
  let near = true;
  return { obj, ...does, tick: (dt, t, you, state) => { if (round) round.rotation.y = t * 0.045; does.tick(dt, t, you, state); }, see: (far) => { const on = far < p.r + 75; if (on !== near) { near = on; for (const o of obj.children) if (!always.has(o)) o.visible = on; } } };
}
