import * as THREE from "three";
import { C } from "../parts.ts";
import { puff } from "../toys.ts";
import { MODELS, ball, box, clear, cone, cyl, fuse, glow, group, mat, mesh, ring, sign } from "./kit.ts";
import { part } from "./models.ts";
import type { Around, Build, Live } from "./pieces.ts";

// The bouncy castle, the fridge, the cuckoo clock and the crocodile. What they do is in ../toys.ts.

const rubber = (c: string) => mat(c, { roughness: 0.28 });
const live = (o: THREE.Object3D) => { fuse(o); return o; };
/** The face of somebody who came last, as cream on a cake. */
function face(color: string): THREE.Mesh {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 128;
  const disc = (x: number, y: number, r: number, f: string, ry = r) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
  disc(64, 64, 62, "#fffaf0"); disc(64, 64, 50, color); disc(64, 62, 40, "#141726", 27);
  g.strokeStyle = "#ffffff"; g.lineWidth = 6; g.lineCap = "round";
  for (const x of [48, 80]) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x - 6, 54 - 6 * s); g.lineTo(x + 6, 54 + 6 * s); g.stroke(); }
  g.beginPath(); g.arc(64, 84, 12, 3.5, 5.9); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.CircleGeometry(0.2, 26), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

Object.assign(MODELS, {
  castle: (c = "#4cc9f0") => {
    const g = group(mesh(cyl(0.3, 0.34, 1.45, 18), rubber("#ffd166"), [0, 0.72, 0]), mesh(cone(0.44, 0.62, 18), rubber(c), [0, 1.9, 0]), mesh(ball(0.08, 12), rubber("#ffffff"), [0, 2.24, 0]));
    for (let i = 0; i < 5; i++) g.add(mesh(ring(0.29, 0.1, 22), rubber(i % 2 ? "#ff6b6b" : c), [0, 0.12 + i * 0.32, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 5; i++) g.add(mesh(ball(0.12, 12), rubber("#ff6b6b"), [Math.cos(i * 1.257) * 0.3, 1.52, Math.sin(i * 1.257) * 0.3]));
    return g;
  },
  fridge: (c = "#4cc9f0") => {
    const g = group(mesh(box(0.86, 1.86, 0.7, 0.1), mat("#f7f9ff", { roughness: 0.2 }), [0, 0.98, 0]), mesh(box(0.8, 0.5, 0.06, 0.03), mat("#eef2fb", { roughness: 0.2 }), [0, 0.36, 0.35]), mesh(box(0.34, 0.05, 0.05), "#8f9bb3", [0, 0.5, 0.41]), mesh(box(0.72, 0.1, 0.72, 0.02), c, [0, 1.9, 0]));
    for (const x of [-0.32, 0.32]) g.add(mesh(cyl(0.05, 0.05, 0.08, 10), "#2b3145", [x, 0.03, 0.2]));
    for (const [x, y, k, m] of [[-0.2, 0.72, 0.05, "#ff6b6b"], [0.24, 0.68, 0.04, "#80ed99"], [0.05, 0.74, 0.045, "#ffd166"]] as const) g.add(mesh(ball(k, 10), m, [x, y - 0.06, 0.37], [0, 0, 0], [1, 1, 0.5]));
    return g;
  },
  cuckoo: (c = "#4cc9f0") => {
    const w = mat("#8a5a33", { roughness: 0.85 }), g = group(mesh(box(0.9, 1.15, 0.42, 0.05), w, [0, 1.45, 0]), mesh(cyl(0.3, 0.3, 0.05, 30), "#fff4d6", [0, 1.32, 0.23], [Math.PI / 2, 0, 0]), mesh(ring(0.3, 0.04, 30), c, [0, 1.32, 0.24]), mesh(box(0.3, 1, 0.3, 0.04), w, [0, 0.5, -0.03]), mesh(box(0.66, 0.1, 0.44, 0.03), w, [0, 0.05, 0]));
    for (const s of [-1, 1]) g.add(mesh(box(0.78, 0.09, 0.62, 0.03), c, [s * 0.29, 2.18, 0.03], [0, 0, s * -0.7]), mesh(ball(0.07, 10), "#4fbf6a", [s * 0.4, 0.98, 0.22], [0, 0, 0], [1.7, 0.7, 0.6]));
    for (let i = 0; i < 12; i++) g.add(mesh(box(0.02, i % 3 ? 0.03 : 0.06, 0.01), "#2b3145", [Math.sin(i * 0.5236) * 0.24, 1.32 + Math.cos(i * 0.5236) * 0.24, 0.26], [0, 0, -i * 0.5236]));
    return g;
  },
  croc: (c = "#5bbf6a") => {
    // It is always green. Only the belt is yours.
    const skin = rubber("#5bbf6a"), g = group(mesh(ball(0.42, 22), skin, [0, 0.19, 0], [0, 0, 0], [1, 0.46, 1.75]), mesh(ball(0.26, 18), skin, [0, 0.2, 0.72], [0, 0, 0], [1, 0.6, 1.1]), mesh(ball(0.19, 16), skin, [0, 0.17, 1.02], [0, 0, 0], [1.05, 0.6, 1.5]), mesh(cone(0.2, 0.75, 14), skin, [0, 0.16, -0.95], [-Math.PI / 2, 0, 0], [1, 1, 0.7]), mesh(ring(0.4, 0.05, 26), rubber(c), [0, 0.2, 0.02], [0, 0, 0], [1.03, 0.5, 1]), mesh(cyl(0.05, 0.06, 0.09, 10), "#ffd166", [0, 0.3, -0.92]));
    for (const s of [-1, 1]) {
      g.add(mesh(ball(0.09, 12), "#ffffff", [s * 0.13, 0.37, 0.68]), mesh(ball(0.045, 10), "#141726", [s * 0.14, 0.39, 0.755]), mesh(ball(0.025, 8), "#2f7d3f", [s * 0.06, 0.28, 1.25]));
      for (const z of [-0.45, 0.4]) g.add(mesh(ball(0.13, 12), skin, [s * 0.44, 0.09, z], [0, s * 0.5, 0], [1.6, 0.6, 0.9]));
      for (let i = 0; i < 4; i++) g.add(mesh(cone(0.028, 0.06, 5), "#ffffff", [s * (0.17 - i * 0.012), 0.12, 0.95 + i * 0.085], [Math.PI, 0, 0]));
    }
    for (let i = 0; i < 6; i++) g.add(mesh(cone(0.06, 0.12, 6), rubber("#ffd166"), [0, 0.4 - Math.abs(i - 2.5) * 0.028, 0.4 - i * 0.2]));
    return g;
  },
});
const model = part;

/** Joins BUILD in pieces.ts. */
export const TOYS: Record<string, (b: Build) => Live | void> = {
  castle: ({ still, live: l, c, out }) => {
    still.add(model("castle", c));
    const rope = group(mesh(cyl(0.025, 0.025, 1.1, 8), "#e2b36b", [0, -0.55, 0]), mesh(ball(0.07, 12), "#ff6b6b", [0, -1.12, 0]));
    live(rope);
    rope.position.set(0.3, 1.75, 0.3);
    if (!out) l.add(rope);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt * 2); rope.scale.y = 1 + Math.sin(k * 14) * k * 0.3; rope.rotation.z = Math.sin(a.t * 1.7) * 0.05; }, react: (_n, _v, a) => { k = 1; a.note(180, 0.4, "triangle", 620); a.note(90, 0.3, "square", 200); } };
  },
  fridge: ({ still, live: l, c, out }) => {
    still.add(model("fridge", c));
    if (out) return;
    const door = group(mesh(box(0.8, 1.14, 0.06, 0.03), mat("#ffffff", { roughness: 0.2 }), [0.4, 0, 0.03]), mesh(box(0.05, 0.4, 0.05), "#8f9bb3", [0.7, 0, 0.09])), light = mesh(new THREE.PlaneGeometry(0.72, 1.04), clear("#fff3c4", 0.95), [0, 1.26, 0.352]);
    live(door);
    door.position.set(-0.4, 1.26, 0.35);
    const cake = group(mesh(cyl(0.27, 0.27, 0.05, 26), "#dfe5ee", [0, 0, 0]), mesh(cyl(0.24, 0.24, 0.17, 26), "#f2a7c3", [0, 0.1, 0]), mesh(cyl(0.245, 0.245, 0.04, 26), "#fffaf0", [0, 0.19, 0]));
    live(cake);
    // It stands on its side, so that you can see who it is.
    cake.position.set(0, 1.42, 0.38); cake.rotation.x = 1.15;
    l.add(light, cake, door);
    let who = "", pic: THREE.Mesh | null = null, card: THREE.Mesh | null = null, open = 0, wait = 0;
    return {
      tick: (dt, a) => {
        const last = a.last(), key = `${last.name}${last.color}`;
        if (key !== who) {
          who = key;
          for (const m of [pic, card]) if (m) { m.removeFromParent(); m.geometry.dispose(); const k = m.material as THREE.MeshBasicMaterial; k.map?.dispose(); k.dispose(); }
          pic = face(last.color); pic.position.y = 0.22; pic.rotation.x = -Math.PI / 2; cake.add(pic);
          card = sign(0.62, 0.24, [last.title, last.name], "#c5303b", "#ffffff"); card.position.set(0.4, 0.3, 0.064); door.add(card);
        }
        const me = a.me();
        // It opens for whoever comes close, because there is cake.
        wait = Math.max(0, wait - dt);
        const want = wait > 0 || (me && me.z > 0 && Math.hypot(me.x, me.z) < 1.9) ? 1 : 0;
        open += (want - open) * Math.min(1, dt * 5);
        door.rotation.y = -open * 1.9;
        light.visible = cake.visible = open > 0.03;
        cake.rotation.z = Math.sin(a.t * 1.4) * 0.04;
      },
      react: (n, _v, a) => { wait = 2; if (n) { a.note(70, 0.6, "sawtooth", 48); return; } a.note(520, 0.1, "triangle"); setTimeout(() => a.note(392, 0.3, "triangle", 330), 110); a.spray([0, 1.4, 0.5], 14, "#fffaf0", { speed: 1.6, size: 0.06, life: 0.6 }); },
    };
  },
  cuckoo: ({ still, live: l, c, out }) => {
    still.add(model("cuckoo", c));
    const swing = group(mesh(cyl(0.012, 0.012, 0.5, 6), "#d9b45a", [0, -0.25, 0]), mesh(cyl(0.12, 0.12, 0.03, 20), mat("#ffd166", { metalness: 0.7, roughness: 0.25 }), [0, -0.52, 0], [Math.PI / 2, 0, 0])), hands = [0.13, 0.2].map((h, i) => live(group(mesh(box(0.025 - i * 0.008, h, 0.01), "#2b3145", [0, h / 2, 0]))));
    live(swing);
    swing.position.set(0, 0.92, 0.2);
    hands.forEach((h) => { h.position.set(0, 1.32, 0.27); l.add(h); });
    const doors = [-1, 1].map((s) => { const d = live(group(mesh(box(0.15, 0.28, 0.02), c, [-s * 0.075, 0, 0]))); d.position.set(s * 0.15, 1.85, 0.22); l.add(d); return d; });
    const bird = group(mesh(ball(0.1, 14), "#4cc9f0", [0, 0, 0], [0, 0, 0], [1, 1, 1.3]), mesh(ball(0.08, 14), "#4cc9f0", [0, 0.1, 0.1]), mesh(cone(0.035, 0.12, 8), "#ff9f43", [0, 0.09, 0.22], [Math.PI / 2, 0, 0]), mesh(box(0.03, 0.03, 0.5), "#8f9bb3", [0, -0.09, -0.25]), ...[-1, 1].map((s) => mesh(ball(0.022, 8), "#ffffff", [s * 0.045, 0.13, 0.16])), ...[-1, 1].map((s) => mesh(ball(0.011, 6), "#141726", [s * 0.048, 0.132, 0.18])));
    live(bird);
    bird.position.set(0, 1.83, -0.1);
    l.add(swing, bird);
    let k = 0, out1 = 0;
    return {
      tick: (dt, a) => {
        swing.rotation.z = Math.sin(a.t * 3.1) * 0.34;
        hands[0].rotation.z = -a.t * 0.02; hands[1].rotation.z = -a.t * 0.24;
        k = Math.max(0, k - dt);
        out1 += ((k > 0 ? 1 : 0) - out1) * Math.min(1, dt * 12);
        bird.position.z = -0.1 + out1 * 0.62; bird.position.y = 1.83 - out1 * 0.2 + Math.abs(Math.sin(k * 7)) * 0.05 * out1; bird.rotation.x = out1 * 0.25; bird.visible = out1 > 0.05 || out;
        doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * out1 * 1.9; });
      },
      react: (_n, _v, a) => { k = 2.6; for (let i = 0; i < 3; i++) { setTimeout(() => a.note(784, 0.18, "triangle"), i * 620); setTimeout(() => a.note(622, 0.3, "triangle"), i * 620 + 210); } },
    };
  },
  croc: ({ live: l, c, piece, out }) => {
    const g = group(model("croc", c)), pump = group(mesh(cyl(0.09, 0.11, 0.26, 14), "#ff6b6b", [0, 0.13, 0]), mesh(box(0.3, 0.04, 0.12), "#2b3145", [0, 0.02, 0])), stick = group(mesh(cyl(0.02, 0.02, 0.26, 8), "#c9d1dd", [0, 0.1, 0]), mesh(box(0.22, 0.04, 0.05), "#2b3145", [0, 0.24, 0]));
    live(g); live(pump); live(stick);
    pump.position.set(0.72, 0, 0.1); stick.position.set(0.72, 0.24, 0.1);
    l.add(g, ...(out ? [] : [pump, stick]));
    let was = piece.air, now = piece.air, k = 0, noise = 0, fart = 0;
    return {
      tick: (dt, a) => {
        now += (piece.air - now) * Math.min(1, dt * 6);
        noise -= dt; k = Math.max(0, k - dt * 3); fart = Math.max(0, fart - dt);
        // It lets go of its air with a sound that is always funny.
        if (piece.air < was && fart <= 0 && noise < 0) { noise = 0.3; a.note(95 + piece.air * 0.6, 0.26, "sawtooth", 70 + piece.air * 0.5); }
        was = piece.air;
        const h = puff(now), flat = 1 - Math.min(1, now / 100);
        g.scale.set((1 + flat * 0.22) * (now > 100 ? 1 + (now - 100) * 0.004 : 1), h, 1 + flat * 0.08);
        g.rotation.z = Math.sin(a.t * 1.6) * 0.02 * h + Math.sin(k * 20) * k * 0.05;
        g.position.x = fart > 0 ? Math.sin(a.t * 60) * 0.03 : 0;
        stick.position.y = 0.24 - Math.sin(k * Math.PI) * 0.12;
      },
      react: (n, _v, a) => {
        if (n === 0) { k = 1; if (piece.air < 10) { a.note(60, 0.5, "square", 30); a.spray([0, 0.3, 0], 40, "#80ed99", { speed: 6, size: 0.1, life: 0.7 }); } else a.note(200, 0.22, "sawtooth", 420); }
        else if (n === 1) { fart = 1.1; a.note(150, 1.1, "sawtooth", 52); a.spray([0, 0.25, -1.25], 40, "#eaffe8", { speed: 5, size: 0.08, life: 0.9, gravity: 0 }); }
        else a.note(110, 0.9, "sawtooth", 40);
      },
    };
  },
};
export const TOY_TINT: Record<string, string> = { castle: "#ffd9ea", fridge: "#d9ecf5", cuckoo: "#e6d2ae", croc: "#bfe8f5" };
/** Joins DECOR in hull.ts. */
export const TOY_DECOR: Record<string, (still: THREE.Group, live: THREE.Group) => Live | void> = {
  castle: (g) => {
    const COL = ["#ff6b6b", "#ffd166", "#4cc9f0", "#80ed99"];
    // The floor and the lower walls are full of air. The rolls stay low enough to step over in a doorway.
    for (let i = 0; i < 8; i++) g.add(mesh(cyl(0.2, 0.2, C - 0.1, 14), rubber(COL[i % 4]), [((i - 3.5) * C) / 8, -0.1, 0], [Math.PI / 2, 0, 0]));
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 4; i++) g.add(mesh(ball(0.22, 14), rubber(COL[(i + (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)) % 4]), [x * 1.4, 0.25 + i * 0.4, z * 1.4], [0, 0, 0], [0.8, 1, 0.8]));
    let y = 0, v = 0;
    return { tick: (dt: number, a: Around) => {
      // You hear yourself bounce.
      const me = a.me();
      if (!me || Math.abs(me.x) > C / 2 || Math.abs(me.z) > C / 2) return;
      const now = (me.y - y) / Math.max(dt, 0.001);
      if (now > 1.4 && v < -1) a.note(170 + Math.min(4, now) * 30, 0.22, "triangle", 420);
      v = now; y = me.y;
    } };
  },
  fridge: (g) => { for (let i = 0; i < 5; i++) g.add(mesh(cyl(0.14, 0.14, 0.012, 14), "#eaf7ff", [Math.sin(i * 2.6) * 0.8, 0.008, Math.cos(i * 3.7) * 0.8 - 0.1], [0, 0, 0], [1, 1, 0.5 + (i % 3) * 0.2])); },
  cuckoo: (g) => { for (let i = 0; i < 7; i++) g.add(mesh(cyl(0.16, 0.16, 0.03, 18), mat(["#c58b52", "#a8733f", "#ffd166"][i % 3], { metalness: 0.3 }), [(i % 2 ? 1 : -1) * 1.43, 1 + (i * 0.23) % 1.3, -1 + i * 0.34], [0, 0, Math.PI / 2])); },
  croc: (g) => { g.add(mesh(cyl(1.35, 1.35, 0.02, 34), rubber("#6fd0ff"), [0, 0.01, 0]), mesh(ring(1.35, 0.07, 34), rubber("#f4f7ff"), [0, 0.05, 0], [Math.PI / 2, 0, 0])); for (let i = 0; i < 4; i++) g.add(mesh(cyl(0.09, 0.09, 0.008, 14), glow("#d8f4ff", 1), [Math.sin(i * 2.2) * 1.05, 0.024, Math.cos(i * 2.2) * 1.05])); },
};
