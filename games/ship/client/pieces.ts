import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { C, THINGS, partOf } from "../parts.ts";
import { PAINT, PIECES } from "../pieces.ts";
import type { Home, Piece } from "../schema.ts";
import { DECO_BUILD, DECO_COLORS } from "./deco.ts";
import { GARDEN_BUILD, GARDEN_COLORS } from "./garden.ts";
import { grey, material, ball, box, clear, cone, cyl, flame, free, fuse, glow, group, mat, melt, mesh, ring, rock, sign, solidMesh, type Melted } from "./kit.ts";
import { SHAPES, modern, part, toy } from "./models.ts";
import { captain, holo, mirror, trophies } from "./bridge.ts";
import { THINGS_MORE } from "./more.ts";
import { SHAPE_BUILD, SHAPE_COLORS } from "./shapes.ts";
import { TOYS } from "./toys.ts";

type V3 = THREE.Vector3;
export const GOLD = "#ffc62e";
/** What moving things need to know. */
export interface Around {
  t: number;
  /** Your eyes, as seen from the piece, or null when you are somewhere else. */
  me(): V3 | null;
  /** Bits that fly around, from a place on the piece. */
  spray(at: [number, number, number], n: number, color: string, how?: { speed?: number; size?: number; life?: number; up?: number; gravity?: number; alpha?: number; glow?: number; fire?: boolean; smoke?: boolean }): void;
  note(hz: number, time?: number, type?: OscillatorType, to?: number): void;
  engines: boolean;
  /** Who came last, for the cake. */
  last(): { name: string; color: string; title: string };
  /** On a planet: the one it stands on, and the number of this piece. */
  home?: Home; id?: string;
}
/** Moves something. `react` comes when somebody uses it, `v` counts how often. */
export interface Live { tick?(dt: number, a: Around): void; react?(n: number, v: number, a: Around): void }
export type Build = { still: THREE.Group; live: THREE.Group; c: string; out: boolean; piece: Pick<Piece, "on" | "what" | "air"> };

const big = (p: string, c: string, k: number, x = 0, y = 0, z = 0) => { const g = part(p, c); g.scale.setScalar(k); g.position.set(x, y, z); return g; };
const post = (x: number, z: number, h: number, w = 0.05, y = 0) => mesh(cyl(w, w, h, 10), mat("#8f9bb3", { metalness: 0.4 }), [x, y + h / 2, z]);
const seat = (id: string) => ({ still, c, out }: Build): void => {
  still.add(big(id, c, 1.3, 0, 0, -0.25));
  if (!out) still.add(toy("wheel", c) ?? group(post(0, 0.72, 0.95), mesh(ring(0.27, 0.035, 26), "#2b3145", [0, 1, 0.7], [1, 0, 0]), mesh(box(0.5, 0.03, 0.05), "#2b3145", [0, 1, 0.7]), mesh(ball(0.07, 12), c, [0, 1.02, 0.69])));
};
const splash = (at: [number, number, number], color = "#6fd0ff"): Live => ({ react: (n, _v, a) => { if (n === 1) a.spray(at, 26, color, { speed: 2, up: 4, size: 0.09, life: 0.8, gravity: 9 }); } });
const prism = (x: number, y: number, z: number): THREE.BufferGeometry => {
  const s = new THREE.Shape([new THREE.Vector2(-z / 2, 0), new THREE.Vector2(z / 2, 0), new THREE.Vector2(-z / 2, y)]);
  return new THREE.ExtrudeGeometry(s, { depth: x, bevelEnabled: false }).translate(0, 0, -x / 2).rotateY(-Math.PI / 2);
};

/** What does not fill its own square yet: `still` is melted together, `live` keeps moving. */
const BUILD: Record<string, (b: Build) => Live | void> = {
  holo, captain, mirror, trophies,
  ...TOYS,
  ...SHAPE_BUILD,
  ...DECO_BUILD,
  ...GARDEN_BUILD,
  bathtub: (b) => { seat("bathtub")(b); return splash([0, 0.8, -0.2]); },
  chair: seat("chair"),
  toilet: (b) => { seat("toilet")(b); return splash([0, 0.9, -0.1], "#dff6ff"); },
  fishtank: seat("fishtank"),
  rocket: ({ still, live, c, out }) => { still.add(big("rocket", c, 2.1)); if (out) return fire(live, 2.1); },
  fan: ({ still, live, c, out, piece }) => {
    still.add(big("fan", c, 2.1));
    const model = toy("blades"), b = model ?? group(...[0, 1, 2, 3].map((i) => mesh(box(0.62, 0.02, 0.2), "#f7f9ff", [Math.cos((i * Math.PI) / 2) * 0.34, Math.sin((i * Math.PI) / 2) * 0.34, 0], [0.5, 0, (i * Math.PI) / 2])));
    b.position.set(0, 1.18, model ? -0.23 : -0.17);
    fuse(b);
    live.add(b);
    const wind = Array.from({ length: 8 }, (_, i) => { const m = mesh(new THREE.BoxGeometry(0.014, 0.014, 0.5), clear("#ffffff", 0.5), [Math.sin(i * 2.4) * 0.6, 1.2 + Math.cos(i * 2.4) * 0.6, 0]); live.add(m); return m; });
    let v = 9;
    return { tick: (dt, a) => {
      const on = out ? a.engines : piece.on;
      v += ((on ? 14 : out ? 1.5 : 0) - v) * dt * 2;
      b.rotation.z += v * dt;
      wind.forEach((m, i) => { m.visible = v > 3; m.position.z = (out ? -0.5 - ((a.t * 4 + i * 0.37) % 2.1) : 0.25 + ((a.t * 2.4 + i * 0.37) % 2.1)); });
    } };
  },
  bottle: ({ still, live, c, out }) => {
    still.add(big("bottle", c, 2.3, 0, 0.1));
    if (out) return fire(live, 2.3, 0.1, ["#ffe9c4", "#fff8ec", "#ffffff"]);
    const n = software ? 50 : 130, foam = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 9, 7), mat("#fff8ec", { roughness: 0.95 }), n), o = new THREE.Object3D();
    foam.frustumCulled = foam.visible = false;
    live.add(foam);
    let k = 0, up = false;
    return {
      tick: (dt, a) => {
        k = Math.max(0, Math.min(1, k + (up ? dt * 0.9 : -dt * 0.22)));
        if (k >= 1) up = false;
        foam.visible = k > 0.01;
        if (!foam.visible) return;
        for (let i = 0; i < n; i++) {
          const q = Math.sqrt(i / n) * 1.5;
          o.position.set(Math.sin(i * 2.4) * q, (0.12 + ((i * 0.37) % 1) * 0.5) * k + Math.sin(a.t * 2 + i) * 0.02, Math.cos(i * 2.4) * q);
          o.scale.setScalar(0.2 + k * (0.6 + ((i * 0.61) % 1) * 0.6));
          o.updateMatrix();
          foam.setMatrixAt(i, o.matrix);
        }
        foam.instanceMatrix.needsUpdate = true;
      },
      react: (_n, v, a) => { a.note(180 + (v % 4) * 60, 0.12, "triangle"); if (v % 4 === 3) { up = true; a.note(900, 1.2, "sawtooth", 120); } },
    };
  },
  crate: ({ still, c }) => { still.add(big("crate", c, 1.05)); },
  trampoline: ({ still, c }) => { still.add(big("trampoline", c, 2.4)); },
  anchor: ({ still, live, c, out }) => {
    if (out) { still.add(big("anchor", c, 1.35)); return; }
    const a = group(big("anchor", c, 1.35));
    fuse(a);
    live.add(a);
    for (let i = 0; i < 5; i++) still.add(mesh(ring(0.07, 0.022, 12), mat("#8590a8", { metalness: 0.5 }), [0, 1.98 + i * 0.13, 0], [0, i % 2 ? Math.PI / 2 : 0, 0], [0.8, 1.2, 1]));
    let k = 0;
    return { tick: (dt, w) => { k = Math.max(0, k - dt); a.position.y = 0.35 - (k > 0 ? 0.3 : 0); a.rotation.z = Math.sin(w.t * 1.3) * 0.05; }, react: (_n, _v, w) => { k = 2; w.note(90, 0.7, "square", 45); } };
  },
  plunger: ({ still, c }) => { still.add(big("plunger", c, 1.7, 0, 0.25, -0.1), mesh(cyl(0.5, 0.6, 0.3, 20), "#3a4260", [0, 0.15, -0.1])); return { react: (_n, _v, w) => { w.note(160, 0.18, "triangle", 60); w.spray([0, 1, 1], 8, "#ffffff", { speed: 2, size: 0.1, life: 0.3 }); } }; },
  balloon: ({ live, c }) => { const b = group(big("balloon", c, 1.35)); fuse(b); live.add(b); return { tick: (_dt, a) => { b.rotation.z = Math.sin(a.t) * 0.04; }, react: (_n, _v, a) => a.note(1300, 0.25, "sine", 1700) }; },
  shed: ({ live, c }) => { const g = group(big("shed", c, 1.75)); fuse(g); live.add(g); let k = 0; return { tick: (dt) => { k = Math.max(0, k - dt * 2.5); g.rotation.z = Math.sin(k * 26) * k * 0.05; }, react: (_n, _v, a) => { k = 1; a.note(120, 0.09, "square"); setTimeout(() => a.note(110, 0.09, "square"), 140); } }; },
  disco: ({ still, live, out }) => {
    const b = group(mesh(rock(0.4, software ? 1 : 2), mat("#f4f6ff", { metalness: 0.95, roughness: 0.12, flatShading: true })));
    fuse(b);
    b.position.y = -0.55;
    live.add(b);
    if (out) still.add(post(0, 0, 0.95, 0.05, -1.3), mesh(cyl(0.34, 0.4, 0.12, 18), "#2b3145", [0, -1.24, 0])); else still.add(mesh(cyl(0.015, 0.015, 0.3, 6), "#dfe5ee", [0, -0.1, 0]));
    return { tick: (dt) => { b.rotation.y += dt * 1.4; } };
  },
  sheep: ({ live, c }) => {
    const s = group(big("sheep", c, 1.15));
    fuse(s);
    live.add(s);
    let hop = 0, a = 0;
    return {
      tick: (dt, w) => {
        hop = Math.max(0, hop - dt * 1.6);
        s.position.y = Math.abs(Math.sin(hop * 9)) * hop * 0.35;
        const me = w.me();
        if (me && me.x * me.x + me.z * me.z < 16) { const want = Math.atan2(me.x, me.z); a += Math.atan2(Math.sin(want - a), Math.cos(want - a)) * Math.min(1, dt * 3); }
        s.rotation.set(0, a, Math.sin(w.t * 2) * 0.02);
      },
      react: (_n, v, w) => { hop = 1; if (v % 5 === 4) w.note(1900, 0.8, "sine"); else w.note(v % 4 === 3 ? 260 : 420, 0.35, "sawtooth", v % 4 === 3 ? 160 : 330); },
    };
  },
  piano: ({ still, c }) => { still.add(big("piano", c, 1.7)); return { react: (_n, _v, a) => { for (const h of [262, 311, 370, 415]) a.note(h, 1.1, "triangle"); } }; },
  coop: ({ still, c }) => { still.add(big("coop", c, 1.6)); return { react: (_n, _v, a) => a.note(700, 0.09, "square", 1100) }; },
  phonebox: ({ still, c }) => { still.add(big("phonebox", c, 1)); return { react: (_n, _v, a) => { for (const h of [440, 480]) a.note(h, 1.2, "sine"); } }; },
  booth: ({ still, live, c }) => {
    still.add(big("booth", c, 1));
    const flash = mesh(new THREE.PlaneGeometry(1.2, 1.7), clear("#ffffff", 0.9, { side: THREE.DoubleSide }), [0.25, 1, 0.2]);
    flash.visible = false;
    live.add(flash);
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt * 3); flash.visible = k > 0; (flash.material as THREE.MeshBasicMaterial).opacity = k * 0.9; }, react: (_n, _v, a) => { k = 1; a.note(1400, 0.05, "square", 500); a.spray([-0.55, 1.4, 0.6], 14, "#ffffff", { speed: 2, size: 0.05, life: 0.4, gravity: 0 }); } };
  },
  cannon: ({ still, c }) => { still.add(big("cannon", c, 1)); return { react: (_n, _v, a) => { a.note(120, 0.7, "sawtooth", 34); a.spray([0, 1.6, 0.9], 60, "#dfe5f2", { speed: 6, size: 0.14, life: 1, gravity: -0.5 }); } }; },
  gnome: ({ still, c }) => { still.add(big("gnome", c, 1)); return { react: (_n, _v, a) => a.note(90, 0.5, "sine", 70) }; },
  washer: ({ still, live, c }) => {
    still.add(big("washer", c, 1));
    const drum = group(...[0, 1, 2].map((i) => mesh(box(0.13, 0.22, 0.03, 0.02), ["#ff6b6b", "#ffd166", "#4cc9f0"][i], [Math.cos(i * 2.1) * 0.12, Math.sin(i * 2.1) * 0.12, 0], [0, 0, i * 2.1])));
    drum.position.set(0, 0.43, 0.425);
    fuse(drum);
    live.add(drum, mesh(new THREE.CircleGeometry(0.25, 28), clear("#9fdcff", 0.35), [0, 0.43, 0.455]));
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt * 0.4); drum.rotation.z += dt * (0.5 + k * 22); }, react: (_n, _v, a) => { k = 1; a.note(70, 2.2, "sawtooth", 160); a.spray([0, 0.9, 0.5], 34, "#dff6ff", { speed: 1.6, up: 2, size: 0.11, life: 1.3, gravity: -0.6 }); } };
  },
  copier: ({ still, live, c }) => {
    still.add(big("copier", c, 1));
    const bar = mesh(box(0.05, 0.012, 0.48), glow("#c8fff0", 2), [-0.4, 0.846, 0]);
    bar.visible = false;
    live.add(bar);
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt * 0.8); bar.visible = k > 0; bar.position.x = 0.32 - k * 0.72; }, react: (_n, _v, a) => { k = 1; a.note(300, 1.1, "square", 520); } };
  },
  blower: ({ still, c }) => { still.add(big("blower", c, 1.7, 0, 0.45, 0.05), mesh(box(1.1, 0.42, 1.1), "#a8733f", [0, 0.21, 0])); return { react: (_n, _v, a) => { a.note(200, 0.9, "sawtooth", 90); a.spray([0, 1, 1], 30, "#ffffff", { speed: 9, size: 0.06, life: 0.5, gravity: 0 }); } }; },
  button: ({ still, live, out }) => {
    still.add(toy("button") ?? group(mesh(cyl(0.16, 0.2, 0.94, 14), "#3a4260", [0, 0.47, 0]), mesh(cyl(0.19, 0.19, 0.06, 18), "#ffd166", [0, 0.97, 0])));
    const g = group(toy("cap") ?? mesh(cyl(0.13, 0.13, 0.09, 18), mat("#f0444f", { roughness: 0.25 }), [0, 1.03, 0]));
    fuse(g);
    live.add(g);
    if (!out) { const s = sign(0.62, 0.3, ["Do not press"], "#fff", "#c5303b"); const back = s.clone(); s.position.y = back.position.y = 1.36; s.rotation.y = Math.PI * 0.8; back.rotation.y = -Math.PI * 0.2; live.add(s, back); still.add(post(0, 0.05, 1.25, 0.02)); }
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt * 3); g.position.y = -Math.min(1, k) * 0.05; }, react: (_n, _v, a) => { k = 2; a.note(110, 1.4, "sawtooth", 420); } };
  },
  paint: ({ still, c }) => { still.add(toy("paint", c) ?? group(mesh(cyl(0.15, 0.13, 0.3, 16), mat("#dfe5ee", { metalness: 0.4 }), [0, 0.15, 0]), mesh(cyl(0.135, 0.135, 0.02, 16), mat(c, { roughness: 0.2 }), [0, 0.3, 0]))); },
  bench: ({ still }) => { still.add(toy("bench") ?? group(mesh(box(0.55, 0.08, 1.4), "#a8733f", [0, 0.85, 0]), post(-0.17, -0.55, 0.82), post(0.17, -0.55, 0.82), post(0.17, 0.55, 0.82), post(-0.17, 0.55, 0.82), mesh(box(0.34, 0.2, 0.22), "#ff6b6b", [0, 0.99, -0.35]), mesh(cyl(0.02, 0.02, 0.18, 8), "#2b3145", [0, 1.14, -0.35], [Math.PI / 2, 0, 0]))); },
  winch: ({ still }) => { still.add(toy("winch") ?? group(mesh(cyl(0.22, 0.22, 0.7, 18), "#8a6a48", [0, 0.75, 0], [0, 0, Math.PI / 2]), post(0.32, 0, 0.8), post(-0.34, 0, 0.8), mesh(ring(0.24, 0.03, 20), "#ff6b6b", [-0.4, 0.75, 0], [0, Math.PI / 2, 0]))); },
  trough: ({ still }) => { still.add(toy("trough") ?? group(mesh(box(0.9, 0.3, 0.4), "#a8733f", [0, 0.15, 0]), mesh(box(0.8, 0.08, 0.3), mat("#6fd0ff", { roughness: 0.1 }), [0, 0.28, 0]))); },
  keys: ({ live }) => {
    const COL = ["#ff6b6b", "#ff9f4b", "#ffd166", "#80ed99", "#4cc9f0", "#6f9bff", "#c77dff", "#ff5fa2"];
    const keys = COL.map((_, i) => { const m = mesh(box(C / 8 - 0.03, 0.05, 1.9, 0.015), mat("#ffffff", { roughness: 0.3 }), [C / 2 - ((i + 0.5) * C) / 8, 0.03, 0]); live.add(m); return m; });
    // Who stands on it is told by the picture of the whole ship, see `press`.
    return { react: (n) => keys.forEach((m, j) => { (m.material as THREE.MeshStandardMaterial).color.set((n >> j) & 1 ? COL[j] : "#ffffff"); m.position.y = (n >> j) & 1 ? 0.01 : 0.03; }) };
  },
  // ---------------------------------------------------------------- plain shapes
  block: ({ still, c }) => { still.add(mesh(box(0.6, 0.6, 0.6, 0.05), c, [0, 0.3, 0])); },
  plate: ({ still, c }) => { still.add(mesh(box(1.2, 0.1, 1.2, 0.03), c, [0, 0.05, 0])); },
  beam: ({ still, c }) => { still.add(mesh(box(0.24, 0.24, 1.8, 0.03), c, [0, 0.12, 0])); },
  tube: ({ still, c }) => { still.add(mesh(cyl(0.2, 0.2, 1.2, 18), c, [0, 0.6, 0]), mesh(ring(0.2, 0.03, 18), "#8f9bb3", [0, 0.03, 0], [Math.PI / 2, 0, 0]), mesh(ring(0.2, 0.03, 18), "#8f9bb3", [0, 1.17, 0], [Math.PI / 2, 0, 0])); },
  ball: ({ still, c }) => { still.add(mesh(ball(0.4, 22), c, [0, 0.4, 0])); },
  cone: ({ still, c }) => { still.add(mesh(cone(0.38, 0.9, 20), c, [0, 0.45, 0])); },
  wedge: ({ still, c }) => { still.add(mesh(prism(0.62, 0.5, 0.64), mat(c, { flatShading: true }))); },
  hoop: ({ still, c }) => { still.add(mesh(ring(0.42, 0.09, 26), c, [0, 0.09, 0], [Math.PI / 2, 0, 0])); },
  wing: ({ still, c }) => { still.add(mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.8, 0.12], [-0.35, -0.3], [0.35, -0.3], [0.8, 0.12], [0.8, 0.26], [-0.8, 0.26]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.08, bevelEnabled: false }).rotateX(-Math.PI / 2), mat(c, { flatShading: true }), [0, 0.01, 0]), mesh(box(1.5, 0.1, 0.1, 0.02), "#f4f7ff", [0, 0.05, -0.2])); },
  lamp: ({ still, c }) => { still.add(toy("lamp", c) ?? group(mesh(cyl(0.16, 0.2, 0.06, 18), "#3a4260", [0, 0.03, 0]), post(0, 0, 0.9, 0.03), mesh(cyl(0.12, 0.24, 0.26, 18), c, [0, 1.05, 0]), mesh(ball(0.1, 12), glow("#fff3cf", 1.4), [0, 0.92, 0]))); },
  flag: ({ still, live, c }) => {
    still.add(post(0, 0, 1.5, 0.025), mesh(ball(0.05, 10), GOLD, [0, 1.52, 0]));
    const geo = new THREE.PlaneGeometry(0.8, 0.48, 8, 1).translate(0.4, 1.22, 0).rotateY(Math.PI), m = mesh(geo, mat(c, { side: THREE.DoubleSide })), p = geo.attributes.position;
    live.add(m);
    return { tick: (_dt, a) => { for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7 + a.t * 5) * 0.06 * Math.min(1, -p.getX(i) * 3)); p.needsUpdate = true; } };
  },
  antenna: ({ still, c }) => { still.add(toy("antenna", c) ?? group(mesh(cyl(0.1, 0.14, 0.1, 14), "#3a4260", [0, 0.05, 0]), post(0, 0, 1.3, 0.018), mesh(ball(0.07, 12), glow("#ff5470", 1.3), [0, 1.36, 0]), mesh(new THREE.SphereGeometry(0.26, 18, 6, 0, 6.3, 0, 0.9), mat(c, { side: THREE.DoubleSide }), [0, 0.72, 0.1], [-1.9, 0, 0]))); },
  eye: ({ live }) => {
    live.add(fuseOf(mesh(ball(0.4, 22), mat("#ffffff", { roughness: 0.15 }), [0, 0.4, 0])));
    const p = fuseOf(mesh(cyl(0.2, 0.24, 0.06, 22), mat("#4cc9f0"), [0, 0, 0.35], [Math.PI / 2, 0, 0]), mesh(cyl(0.1, 0.12, 0.05, 18), mat("#10142a", { roughness: 0.1 }), [0, 0, 0.385], [Math.PI / 2, 0, 0]));
    p.position.y = 0.4;
    live.add(p);
    return { tick: (dt, a) => { const me = a.me(), y = me ? Math.atan2(me.x, me.z) : Math.sin(a.t * 0.6) * 0.7, x = me ? -Math.atan2(me.y - 0.4, Math.hypot(me.x, me.z)) : 0; p.rotation.y += Math.atan2(Math.sin(y - p.rotation.y), Math.cos(y - p.rotation.y)) * Math.min(1, dt * 5); p.rotation.x += (x - p.rotation.x) * Math.min(1, dt * 5); } };
  },
  horn: ({ still, c }) => { still.add(toy("horn", c) ?? group(mesh(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.06, 0.35], [0.12, 0.55], [0.26, 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 20), mat(c, { side: THREE.DoubleSide, metalness: 0.5, roughness: 0.3 })))); },
  table: ({ still, c }) => { still.add(toy("table", c) ?? group(mesh(cyl(0.55, 0.55, 0.07, 28), c, [0, 0.72, 0]), post(0, 0, 0.7, 0.06), mesh(cyl(0.3, 0.34, 0.05, 20), "#3a4260", [0, 0.025, 0]))); },
  stool: ({ still, c }) => { still.add(toy("stool", c) ?? group(mesh(cyl(0.21, 0.21, 0.08, 20), c, [0, 0.46, 0]), ...[0, 1, 2].map((i) => mesh(cyl(0.025, 0.025, 0.46, 8), "#c58b52", [Math.sin(i * 2.1) * 0.13, 0.22, Math.cos(i * 2.1) * 0.13], [Math.cos(i * 2.1) * -0.18, 0, Math.sin(i * 2.1) * 0.18])))); },
  plant: ({ still, c }) => { still.add(toy("plant", c) ?? group(mesh(cyl(0.2, 0.15, 0.3, 16), c, [0, 0.15, 0]), mesh(cyl(0.18, 0.18, 0.02, 16), "#5a3f2a", [0, 0.3, 0]), ...Array.from({ length: 7 }, (_, i) => mesh(cone(0.07, 0.62, 6), i % 2 ? "#4fbf6a" : "#3aa557", [Math.sin(i * 2.4) * 0.1, 0.56, Math.cos(i * 2.4) * 0.1], [Math.cos(i * 2.4) * 0.4, 0, -Math.sin(i * 2.4) * 0.4])))); },
};
function fuseOf(...o: THREE.Object3D[]): THREE.Group { const g = group(...o); fuse(g); return g; }
/** An engine that only burns while the ship flies. */
function fire(live: THREE.Group, k: number, y = 0, colors?: string[]): Live {
  const f = flame(colors);
  f.position.set(0, 0.36 * k + y, -0.5 * k);
  live.add(f);
  let on = 0;
  return { tick: (dt, a) => { on = Math.max(0, Math.min(1, on + (a.engines ? dt : -dt) * 5)); f.visible = on > 0.02; f.scale.set(k * on, k * on, k * on * (0.85 + Math.sin(a.t * 47) * 0.1 + Math.sin(a.t * 31) * 0.1)); } };
}
/** These come in one colour, so paint goes over everything. */
const PLAIN = new Set(["plank", "crate", "anchor", "sheep", "disco", "bench", "winch", "trough", "keys", "button", "eye", "flowers", "campfire", "pond", "hut", "colony", "cup", "rocketcup"]);
/** Shapes that are not in the colour of the owner. */
const OWN: Record<string, string> = { block: "#f4f1e8", plate: "#c9d1dd", beam: "#c58b52", tube: "#dfe5ee", paint: "#ff6b6b", plant: "#d98a5a", table: "#c58b52", horn: GOLD, ball: "#ffd166", hoop: "#ff9f43", ...SHAPE_COLORS, ...GARDEN_COLORS, ...DECO_COLORS };
export const colorFor = (p: Pick<Piece, "what" | "color">, owner: string, gold: readonly string[]): string => PAINT[p.color] || (gold.includes(PIECES[p.what]?.part ?? "-") && partOf(PIECES[p.what].part!).rare ? GOLD : OWN[p.what] ?? owner);

const cache = new Map<string, Melted[]>();
export interface PieceView { obj: THREE.Group; still: THREE.Mesh[]; live: THREE.Group; does: Live; dispose(): void }
/** Builds a piece. The still part of it is shared with every other one that looks the same. */
export function pieceView(p: Pick<Piece, "what" | "out" | "color" | "look" | "on"> & { air?: number }, owner: string, gold: readonly string[] = []): PieceView {
  const c = colorFor(p, owner, gold), shiny = c === GOLD && !p.look ? 3 : p.look, tint = p.color && PLAIN.has(p.what) ? c : undefined, key = [p.what, p.out, c, shiny, tint, modern(p.what)].join();
  const still = new THREE.Group(), live = new THREE.Group(), obj = group(live), does = (BUILD[p.what] ?? BUILD.block)({ still, live, c, out: p.out, piece: p as Build["piece"] }) ?? {};
  // Paint for what moves too.
  if (tint || shiny) live.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.MeshStandardMaterial).vertexColors) repaint(m, tint, shiny); });
  let list = cache.get(key);
  if (!list) {
    list = melt(still, { look: shiny, tint });
    // Water and glass can't melt with the rest, but they are shared too.
    still.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) list!.push({ geo: m.geometry.clone().applyMatrix4(m.matrixWorld), mat: m.material as THREE.Material }); });
    for (const m of list) m.geo.userData.keep = m.mat.userData.keep = true;
    cache.set(key, list);
  } else still.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  const meshes = list.map(solidMesh);
  if (meshes.length) obj.add(...meshes);
  return { obj, still: meshes, live, does, dispose: () => { for (const m of meshes) m.removeFromParent(); free(obj); } };
}
function repaint(m: THREE.Mesh, tint: string | undefined, look: number): void {
  if (look) m.material = material(String(look), (m.material as THREE.Material).side);
  if (!tint) return;
  const a = m.geometry.attributes.color, t = new THREE.Color(tint), c = new THREE.Color();
  for (let i = 0; i < a.count; i++) { const l = grey(c.fromBufferAttribute(a as THREE.BufferAttribute, i)); a.setXYZ(i, t.r * l, t.g * l, t.b * l); }
}
/** Puts an object where a piece is, on its ship. */
export function pose(o: THREE.Object3D, p: Pick<Piece, "x" | "y" | "z" | "qx" | "qy" | "qz" | "qw" | "size" | "flip">): void {
  const k = p.size / 100;
  o.position.set(p.x / 1000, p.z / 1000, p.y / 1000);
  o.quaternion.set(-p.qx, -p.qz, -p.qy, p.qw).normalize();
  o.scale.set(p.flip ? -k : k, k, k);
}

// ---------------------------------------------------------------- small loose things

const THING: Record<string, () => THREE.Object3D> = {
  ...THINGS_MORE,
  duck: () => {
    const g = new THREE.Group(),
      y = mat("#ffd23f", { roughness: 0.3 });
    g.add(
      mesh(ball(0.15, 16), y, [0, -0.02, 0], [0, 0, 0], [1, 0.8, 1.2]),
      mesh(ball(0.1, 14), y, [0, 0.13, 0.08]),
      mesh(cone(0.05, 0.09, 8), "#ff7a1a", [0, 0.12, 0.2], [Math.PI / 2, 0, 0]),
      mesh(ball(0.02, 8), "#1b1f2e", [0.05, 0.16, 0.16]),
      mesh(ball(0.02, 8), "#1b1f2e", [-0.05, 0.16, 0.16]),
    );
    return g;
  },
  ball: () => mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshStandardMaterial({ color: "#ffffff", flatShading: true, roughness: 0.5 })),
  roll: () => {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.13, 0.13, 0.2, 18), "#ffffff", [0, 0, 0], [0, 0, Math.PI / 2]), mesh(cyl(0.05, 0.05, 0.204, 12), "#b98d5a", [0, 0, 0], [0, 0, Math.PI / 2]));
    return g;
  },
  bottle: () => {
    const g = new THREE.Group();
    g.add(
      mesh(cyl(0.09, 0.09, 0.26, 12), mat("#7a4a1e", { roughness: 0.15 })),
      mesh(cyl(0.035, 0.07, 0.16, 10), mat("#7a4a1e", { roughness: 0.15 }), [0, 0.2, 0]),
      mesh(cyl(0.04, 0.04, 0.03, 10), "#ffd166", [0, 0.29, 0]),
      mesh(cyl(0.092, 0.092, 0.11, 12), "#fff4d6", [0, 0, 0]),
    );
    return g;
  },
  wrench: () => {
    const g = new THREE.Group(),
      m = mat("#dfe5ee", { metalness: 0.5, roughness: 0.3 });
    g.add(mesh(box(0.05, 0.03, 0.4), m), mesh(new THREE.TorusGeometry(0.07, 0.025, 8, 16, 4.6), m, [0, 0, 0.24], [Math.PI / 2, 0, 0.9]));
    return g;
  },
  plunger: () => {
    const g = new THREE.Group();
    g.add(mesh(cyl(0.03, 0.03, 0.5, 8), "#c58b52", [0, 0, -0.2], [Math.PI / 2, 0, 0]), mesh(cyl(0.16, 0.07, 0.15, 16), "#e2433f", [0, 0, 0.08], [Math.PI / 2, 0, 0]));
    return g;
  },
  egg: () => mesh(ball(0.1, 14), mat("#fff3df", { roughness: 0.4 }), [0, 0, 0], [0, 0, 0], [0.85, 1.15, 0.85]),
  cake: () => group(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.13, 8, 1, false, -0.45, 0.9), "#f2a7c3", [0, 0, -0.12]), mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.04, 8, 1, false, -0.45, 0.9), "#fffaf0", [0, 0.08, -0.12]), mesh(ball(0.035, 10), "#e2433f", [0, 0.12, 0.02])),
  cone: () => group(mesh(cone(0.13, 0.34, 14), "#ff7a1a", [0, 0, 0]), mesh(cyl(0.075, 0.095, 0.07, 14), "#ffffff", [0, 0, 0]), mesh(box(0.32, 0.04, 0.32), "#ff7a1a", [0, -0.18, 0])),
  trophy: () => { const g = mat(GOLD, { metalness: 0.7, roughness: 0.25 }); return group(mesh(cyl(0.12, 0.05, 0.16, 16), g, [0, 0.06, 0]), mesh(ring(0.12, 0.018, 18), g, [0, 0.08, 0], [0, 0, 0], [1.25, 0.6, 1]), mesh(cyl(0.02, 0.03, 0.08, 8), g, [0, -0.05, 0]), mesh(box(0.15, 0.06, 0.15), "#3a2a20", [0, -0.12, 0])); },
  cactus: () => group(mesh(cyl(0.1, 0.075, 0.13, 14), "#d98a5a", [0, -0.1, 0]), mesh(new THREE.CapsuleGeometry(0.06, 0.18, 4, 10), "#4fbf6a", [0, 0.09, 0]), mesh(new THREE.CapsuleGeometry(0.03, 0.07, 4, 8), "#4fbf6a", [0.09, 0.11, 0]), mesh(ball(0.03, 8), "#ff5fa2", [0, 0.24, 0])),
  globe: () => group(mesh(cyl(0.11, 0.13, 0.08, 16), "#8a4fd0", [0, -0.12, 0]), mesh(cone(0.05, 0.14, 8), "#3aa557", [0, 0, 0]), mesh(cyl(0.1, 0.1, 0.02, 14), "#ffffff", [0, -0.07, 0]), mesh(ball(0.13, 16), clear("#dff6ff", 0.35), [0, 0.02, 0])),
  crab: () => { const r = mat("#ff5a4d", { roughness: 0.35 }), g = group(mesh(ball(0.13, 14), r, [0, 0, 0], [0, 0, 0], [1.2, 0.6, 0.9])); for (const s of [-1, 1]) g.add(mesh(ball(0.05, 10), r, [s * 0.19, 0.03, 0.09], [0, 0, 0], [1, 0.7, 1.3]), mesh(ball(0.03, 8), "#ffffff", [s * 0.05, 0.1, 0.07]), mesh(ball(0.014, 6), "#10142a", [s * 0.05, 0.105, 0.097]), mesh(cyl(0.012, 0.012, 0.12, 5), r, [s * 0.17, -0.05, -0.04], [0, 0, s * 0.9])); return g; },
  boot: () => group(mesh(cyl(0.075, 0.075, 0.2, 12), "#7a4a2a", [0, 0.05, -0.04]), mesh(ball(0.085, 12), "#7a4a2a", [0, -0.09, 0.05], [0, 0, 0], [0.9, 0.7, 1.5]), mesh(box(0.15, 0.03, 0.28), "#2b3145", [0, -0.15, 0.03])),
  cheese: () => group(mesh(cyl(0.17, 0.17, 0.14, 3), mat("#ffd23f", { flatShading: true })), ...[[0.05, 0.075, 0.03], [-0.05, 0.075, 0.05], [0, 0.075, -0.06]].map(([x, y, z]) => mesh(ball(0.026, 8), "#e0a92a", [x, y, z], [0, 0, 0], [1, 0.3, 1]))),
  skull: () => group(mesh(ball(0.13, 16), "#f7f3e8", [0, 0.03, 0]), mesh(box(0.13, 0.09, 0.12, 0.03), "#f7f3e8", [0, -0.09, 0.04]), ...[-1, 1].map((s) => mesh(ball(0.035, 10), "#22202e", [s * 0.05, 0.02, 0.11])), mesh(cone(0.016, 0.03, 4), "#22202e", [0, -0.03, 0.13])),
};
const things = new Map<string, Melted[]>();
/** Another name once the models are here, so that everybody looks again. */
export const thingKey = (kind: string): string => (SHAPES.ready ? `t_${kind}` : kind);
/** A small loose thing. */
export function thingView(kind: string): THREE.Group {
  const key = thingKey(kind), simple = THING[kind] ?? THING.ball;
  let list = things.get(key);
  if (!list) {
    const g = group(toy(key, [], simple) ?? simple());
    list = melt(g);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) list!.push({ geo: m.geometry.clone().applyMatrix4(m.matrixWorld), mat: m.material as THREE.Material }); });
    for (const m of list) m.geo.userData.keep = m.mat.userData.keep = true;
    things.set(key, list);
  }
  return group(...list.map(solidMesh));
}
export const thingSize = (kind: string): number => (THINGS as Record<string, { r: number }>)[kind]?.r ?? 0.15;
