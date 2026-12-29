import * as THREE from "three";
import { ball, hoop, lathe, puffs, rod, type Clay } from "../../../../core/client/clay.ts";
import { software } from "../../../../core/client/device.ts";
import { fence, flowers, grass, rocks, trees } from "../../../../core/client/nature.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { at, duck, folk } from "../folk.ts";
import { ROUND } from "../kerb.ts";
import type { Place, Yard } from "../place.ts";

// The garden of somebody who grows prize vegetables, sleeps a lot, and has too many gnomes.

const WOOD = "#b57a48", CREAM = "#fff3dc", PETALS = ["#ff6f91", "#ffd23f", "#ffffff", "#b983ff", "#ff9a3c", "#ff5470"];

function cottage(c: Clay): void {
  c.add(bevel(6.4, 2.6, 4.4, 0.1), "#fbe9cf", 0, 1.3, 0); c.add(bevel(6.6, 0.5, 4.6, 0.1), "#b9a48e", 0, 0.25, 0);
  // Thatch: rows that overlap, rounder towards the top.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) c.add(bevel(7.2 - i * 0.12, 0.34, 1.02, 0.14), i % 2 ? "#dba652" : "#e8b964", 0, 2.75 + i * 0.52, s * (2.5 - i * 0.56), { turn: [s * 0.76, 0, 0] });
  c.add(rod(0.3, 7, 0.3, 14), "#c98f3f", 0, 5.1, 0, { turn: [0, 0, Math.PI / 2] });
  c.add(bevel(0.9, 2.2, 0.9, 0.08), "#c65f48", 2, 5, -0.5); c.add(bevel(1.1, 0.25, 1.1, 0.06), "#e98a6c", 2, 6.1, -0.5);
  c.add(bevel(1.2, 1.9, 0.2, 0.06), "#3f8f86", 0, 1, 2.25); c.add(ball(8), "#ffcf3f", 0.38, 1, 2.4, { size: 0.08, metal: true });
  for (const x of [-2.1, 2.1]) { c.add(bevel(1.3, 1.1, 0.16, 0.05), CREAM, x, 1.5, 2.22); c.add(bevel(1.05, 0.85, 0.06, 0.02), "#ffd88a", x, 1.5, 2.31, { glow: 1.3 }); c.add(bevel(0.08, 0.9, 0.1, 0.02), CREAM, x, 1.5, 2.33); c.add(bevel(1.5, 0.3, 0.4, 0.06), WOOD, x, 0.8, 2.45); for (let i = 0; i < 5; i++) c.add(ball(8), PETALS[i % 6], x - 0.56 + i * 0.28, 1.03, 2.5, { size: 0.16 }); }
}
function greenhouse(c: Clay): void {
  const W = 4.4, D = 3; c.add(bevel(W, 0.5, D, 0.08), "#c98d6a", 0, 0.25, 0);
  for (const s of [-1, 1]) { c.add(bevel(W, 1.4, 0.08, 0.02), "#bfeee6", 0, 1.2, (s * D) / 2, { top: "#eafffb" }); c.add(bevel(W, 0.08, 1.86, 0.02), "#c9f5ec", 0, 2.42, s * 0.76, { turn: [s * 0.6, 0, 0], top: "#f2fffc" }); for (let i = 0; i <= 5; i++) { c.add(bevel(0.1, 0.12, 1.9, 0.02), "#ffffff", -W / 2 + (i * W) / 5, 2.47, s * 0.77, { turn: [s * 0.6, 0, 0] }); c.add(bevel(0.1, 1.5, 0.12, 0.02), "#ffffff", -W / 2 + (i * W) / 5, 1.2, (s * D) / 2); } }
  c.add(bevel(W + 0.2, 0.14, 0.2, 0.04), "#ffffff", 0, 2.98, 0); for (let i = 0; i < 4; i++) c.add(ball(10), i % 2 ? "#ff5a4a" : "#6cbf52", -1.5 + i, 2.2, 0.55, { size: 0.32 });
}
/** A watering can as big as a car, that never runs dry. */
function can(c: Clay): void {
  c.add(lathe([[1.25, 0], [1.3, 0.1], [1.2, 1.9], [1.05, 2.1]], 28, false), "#2f9fc4", 0, 0, 0, { top: "#5cc7e6" }); c.add(puck(1.04, 0.1, 0.03, 28), "#1b6b8c", 0, 1.95, 0); c.add(hoop(1.24, 0.08, Math.PI * 2, 28), "#bdf0ff", 0, 0.5, 0, { turn: [Math.PI / 2, 0, 0] });
  c.add(hoop(1.05, 0.13, Math.PI, 20), "#2f9fc4", 0, 2, 0, { turn: [0, Math.PI / 2, 0] }); c.add(rod(0.3, 2.6, 0.17, 14), "#2f9fc4", 1.9, 1.7, 0, { turn: [0, 0, -0.86] }); c.add(rod(0.2, 0.4, 0.55, 18), "#ffcf3f", 3, 2.6, 0, { turn: [0, 0, -0.86] });
}
function gnome(c: Clay, x: number, y: number, z: number, turn: number, size: number, hat: string, coat: string): void {
  at(c, x, y, z, turn, size, () => { for (const s of [-1, 1]) c.add(ball(8), "#4a3226", s * 0.15, 0.08, 0.08, { size: [0.13, 0.1, 0.2] }); c.add(lathe([[0.3, 0.05], [0.36, 0.3], [0.22, 0.62]], 14), coat, 0, 0, 0); c.add(ball(12), "#f6c39a", 0, 0.74, 0, { size: 0.24 }); c.add(ball(12), "#ffffff", 0, 0.58, 0.14, { size: [0.23, 0.27, 0.16] }); c.add(ball(8), "#ee9a78", 0, 0.75, 0.24, { size: 0.075 }); c.add(rod(0.29, 0.78, 0.015, 14), hat, 0, 1.22, -0.02, { turn: [-0.12, 0, 0] }); });
}
function barrow(c: Clay): void {
  c.add(lathe([[0.5, 0], [0.95, 0.65], [1, 0.7]], 18), "#4aa36a", 0, 0.45, 0, { size: [1.35, 1, 0.9] }); c.add(ball(12), "#6b4630", 0, 0.98, 0, { size: [1.1, 0.24, 0.72] }); c.add(hoop(0.33, 0.1, Math.PI * 2, 18), "#2b2b3c", 1.55, 0.36, 0); for (const s of [-1, 1]) { c.add(rod(0.06, 2.4, 0.06, 8), WOOD, -0.6, 0.72, s * 0.5, { turn: [0, 0, 1.45] }); c.add(rod(0.06, 0.6, 0.06, 8), WOOD, -0.7, 0.3, s * 0.5); }
}
/** Rows of vegetables, some of them larger than is good for anybody. */
function patch(c: Clay, rnd: () => number): void {
  c.add(bevel(5.6, 0.24, 3.8, 0.1), "#6b4630", 0, 0.06, 0); for (let r = 0; r < 4; r++) c.add(rod(0.3, 5.2, 0.3, 10), "#7f5538", 0, 0.12, -1.35 + r * 0.9, { turn: [0, 0, Math.PI / 2], size: [0.6, 1, 1] });
  for (let i = 0; i < 6; i++) { const x = -2.2 + i * 0.88; c.add(ball(10), "#5fae4e", x, 0.42, -1.35, { size: [0.34, 0.27, 0.34], top: "#a8dc6c" }); c.add(rod(0.17, 0.5, 0.24, 10), "#ff8a2b", x, 0.4, -0.45, { turn: [(rnd() - 0.5) * 0.3, 0, 0] }); for (let k = 0; k < 3; k++) c.add(rod(0.05, 0.5, 0.01, 5), "#58a83f", x + (k - 1) * 0.08, 0.82, -0.45, { turn: [0.1, 0, (1 - k) * 0.45] }); if (i % 2) c.add(ball(12), "#ff9a2b", x, 0.4, 0.5, { size: [0.42, 0.33, 0.42] }); else c.add(ball(10), "#4f9a45", x, 0.26, 0.5, { size: [0.32, 0.12, 0.3] }); c.add(rod(0.05, 1.3, 0.05, 6), WOOD, x, 0.75, 1.35); for (let k = 0; k < 3; k++) c.add(ball(8), k ? "#ff4a3d" : "#5fae4e", x + (k % 2 ? 0.14 : -0.13), 0.5 + k * 0.3, 1.45, { size: 0.15 }); }
}
function hive(c: Clay): void { c.add(bevel(1.2, 0.5, 1.2, 0.06), CREAM, 0, 0.3, 0); for (let i = 0; i < 4; i++) c.add(hoop(0.55 - i * 0.11, 0.18, Math.PI * 2, 20), i % 2 ? "#f0b53f" : "#e29f2e", 0, 0.7 + i * 0.27, 0, { turn: [Math.PI / 2, 0, 0] }); c.add(ball(10), "#f0b53f", 0, 1.62, 0, { size: 0.24 }); c.add(ball(8), "#3a2414", 0, 0.78, 0.68, { size: [0.17, 0.14, 0.08] }); }
/** A bush that somebody cut into a duck. */
function topiary(c: Clay): void { puffs(c, [[0, 1, -0.2, 1], [0, 0.95, -0.9, 0.72], [0, 2.05, 0.5, 0.62]], "#2f7a46", "#8fcb55", 0.07, 3); c.add(ball(10), "#ffb02e", 0, 1.98, 1.12, { size: [0.3, 0.12, 0.3] }); for (const s of [-1, 1]) c.add(ball(8), "#1d2233", s * 0.3, 2.2, 0.98, { size: 0.1 }); }

/** Bees that never find the same flower twice. */
function bees(y: Yard, x: number, h: number, z: number): void {
  const n = 7, m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6).scale(1.35, 1, 1), new THREE.MeshBasicMaterial({ color: "#ffc93c" }), n), o = new THREE.Object3D(); m.userData.own = true; m.frustumCulled = false; y.add(m);
  y.tick((t) => { for (let i = 0; i < n; i++) { const a = t * (1.1 + i * 0.13) + i * 2.1, r = 0.9 + 0.8 * Math.sin(t * 0.7 + i * 1.7); o.position.set(x + Math.cos(a) * r, h + 0.7 + Math.sin(a * 1.7 + i) * 0.5, z + Math.sin(a * 1.2) * r); o.rotation.y = -a; o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
}

export default {
  ground: { light: "#66a250", tee: "#2f7a55", bank: ["#a9805a", "#4f9a9a"] },
  // A border of earth for the flowers, and behind it grass that nobody mowed.
  land: { colors: ["#558a40", "#83a84a", "#7a5236"], code: `c = mix(base, second, smoothstep(.3, .72, n.r * .6 + m.g * .4)); c *= .82 + .3 * mix(.5, k.b, fade); h = (m.r * .05 + k.b * .03) * fade; float bed = smoothstep(1.5 + (m.r - .5) * .9, 1.32 + (m.r - .5) * .9, d); vec3 soil = third * (.75 + .5 * k.r) * (.85 + .3 * m.g); c = mix(c, soil, bed); h += bed * k.r * .05; r = .05;` },
  kerb: { shape: ROUND(0.46, 0.46), piece: 0.92, gap: 0.05, colors: ["#fff1da", "#f6e2c4", "#efd9bd", "#fff8ea", "#eed3b4"], uneven: 0.45 },
  wall: { colors: ["#fff1da", "#f3dcbc"], piece: 0.8 },
  water: { shallow: "#7fe3dc", deep: "#1f86b8" }, bed: "#7a5236",
  high: (x, z, d) => Math.max(0, d - 5) * 0.075 * (1.1 + Math.sin(x * 0.19) * Math.cos(z * 0.16)),
  post: (c, p) => { c.add(lathe([[p.r, 0], [p.r * 0.94, 0.2], [p.r * 0.92, 0.6]], 20, false), "#94623c", 0, 0, 0); c.add(puck(p.r * 0.92, 0.08, 0.03, 20), "#f0cf98", 0, 0.62, 0); c.add(hoop(p.r * 0.5, 0.03, Math.PI * 2, 20), "#c99a62", 0, 0.66, 0, { turn: [Math.PI / 2, 0, 0] }); },
  // Toadstools.
  bumper: (c, r, y) => { c.add(ball(20), "#ff4f9a", 0, y - 0.1, 0, { size: [r * 0.95, 0.42, r * 0.95], top: "#ff7cb6" }); for (const [a, q, s] of [[0, 0, 0.19], [0.5, 0.52, 0.14], [1.9, 0.55, 0.11], [3.1, 0.5, 0.15], [4.4, 0.55, 0.12], [5.4, 0.5, 0.1]]) c.add(ball(8), "#fff8ee", Math.cos(a) * q, y - 0.1 + 0.42 * Math.sqrt(1 - (q / (r * 0.95)) ** 2), Math.sin(a) * q, { size: [s, 0.05, s] }); },
  block: 0.42,
  // A ladybird on wheels.
  slider: (c, w, d, y) => {
    const r = Math.min(w, d) * 0.47; at(c, 0, y, 0, w >= d ? Math.PI / 2 : 0, 1, () => { c.add(ball(20), "#ff3b45", 0, 0, -0.06, { size: [r * 0.94, 0.5, r * 0.94], top: "#ff6a5c" }); c.add(ball(12), "#23202f", 0, 0.08, r * 0.72, { size: [r * 0.5, 0.26, r * 0.32] }); c.add(bevel(0.05, 0.03, r * 1.7, 0.01), "#23202f", 0, 0.5, -0.1); for (const s of [-1, 1]) { for (const [a, b] of [[0.42, 0.3], [0.52, -0.25], [0.3, -0.62]]) c.add(ball(8), "#23202f", s * a * r, 0.5 * Math.sqrt(Math.max(0, 1 - a * a - b * b)), b * r - 0.06, { size: [0.11, 0.05, 0.11] }); c.add(ball(8), "#ffffff", s * r * 0.24, 0.26, r * 0.92, { size: 0.085, glow: 1.1 }); } });
  },
  // A daisy turns on top.
  hub: (c) => { c.add(rod(0.17, 0.8, 0.15, 12), "#4f9a45", 0, 0.4, 0); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; c.add(ball(10), "#ffffff", Math.cos(a) * 0.3, 0.86, Math.sin(a) * 0.3, { size: [0.21, 0.05, 0.11], turn: [0, -a, 0.15], top: "#ffffff" }); } c.add(ball(12), "#ffc933", 0, 0.9, 0, { size: [0.19, 0.12, 0.19] }); },

  dress(y) {
    const { w, h } = y.hole, c = y.clay, rnd = y.rnd;
    // The big things first, behind the hole, where the camera looks.
    const house = y.find([[w * 0.24, -7.5], [w * 0.5, -8], [w * 0.75, -8], [w * 0.5, -10]], 5.6, 4.4); if (house) y.keep("garden-cottage", cottage, house.x, house.y, house.z, 0.12, 1.15);
    const glass = y.find([[w * 0.82, -6.2], [w + 3, -5], [w * 0.1, -6], [w + 5, 2]], 3, 2.6); if (glass) y.keep("garden-greenhouse", greenhouse, glass.x, glass.y, glass.z, -0.2);
    const pot = y.find([[w + 3.4, h * 0.36], [w + 3.6, h * 0.55], [-3.6, h * 0.4], [w + 4, h * 0.2]], 3, 1.9);
    if (pot) { const turn = pot.x > w / 2 ? 2.5 : 0.7; y.keep("garden-can", can, pot.x, pot.y, pot.z, turn); y.take(pot.x + Math.cos(turn) * 3.6, pot.z - Math.sin(turn) * 3.6, 1); pour(y, pot.x + Math.cos(turn) * 3.3, pot.y + 2.5, pot.z - Math.sin(turn) * 3.3, turn); }
    const veg = y.find([[-4.6, h * 0.3], [-4.8, h * 0.5], [w + 4.8, h * 0.7], [-5, h * 0.75], [-7, h * 0.4]], 1.4, 3); if (veg) at(c, veg.x, veg.y, veg.z, Math.PI / 2 + 0.08, 1, () => patch(c, rnd));
    const nap = y.find([[-3, h * 0.72], [w + 3, h * 0.75], [w + 3.4, h * 0.9], [-4, h * 0.9]], 2, 1.6);
    if (nap) { at(c, nap.x, nap.y, nap.z, nap.x < 0 ? -0.5 : 2.6, 1.15, () => { barrow(c); folk(c, { x: -0.25, y: 1, z: 0.1, turn: Math.PI / 2, color: "#5a8fd8", hat: "straw", pose: "sleep", trim: "#e2574c" }); }); }
    const bee = y.find([[w + 2.4, -1.5], [-2.6, -2], [w + 2.6, h * 0.15], [-3, h * 0.12]], 1.9, 0.9); if (bee) { at(c, bee.x, bee.y, bee.z, 0, 1, () => hive(c)); bees(y, bee.x, bee.y + 0.7, bee.z); }
    for (const [i, p] of y.spots(2, 2.8, 1.2, { from: 1.6, to: 8, seed: 4, near: true }).entries()) at(c, p.x, p.y, p.z, i ? -0.7 : 0.6, 0.95, () => topiary(c));
    // Water lilies, and a duck that goes round between them.
    const pond = y.water(9, 0.5); pond.forEach((p, i) => { c.add(puck(0.34 + (i % 3) * 0.07, 0.04, 0.015, 18), "#4d9c4a", p.x, y.wet + 0.03, p.z, { top: "#86c85a" }); if (i % 3 === 0) { for (let k = 0; k < 6; k++) c.add(ball(8), "#ffb3d1", p.x + Math.cos(k * 1.047) * 0.13, y.wet + 0.14, p.z + Math.sin(k * 1.047) * 0.13, { size: [0.13, 0.06, 0.08], turn: [0, -k * 1.047, 0.5] }); c.add(ball(6), "#ffd23f", p.x, y.wet + 0.17, p.z, { size: 0.07 }); } });
    for (const [i, p] of y.water(2, 1.6, 8).entries()) { const g = y.keep("garden-duck", (k) => duck(k, 0, 0, 0, 0, 0.85), p.x, y.wet - 0.04, p.z); y.tick((t) => { const a = t * 0.35 + i * 2; g.position.set(p.x + Math.cos(a) * 0.7, y.wet - 0.05 + Math.sin(t * 2 + i) * 0.03, p.z + Math.sin(a) * 0.5); g.rotation.y = -a; }); }
    // Gnomes, everywhere. One of them has a duck.
    y.spots(9, 1.4, 0.45, { from: 1, to: 6, seed: 9, apart: 3 }).forEach((p, i) => { gnome(c, p.x, p.y, p.z, Math.atan2(w / 2 - p.x, h / 2 - p.z) * 0.6, 0.95 + (i % 3) * 0.1, ["#e63c4f", "#3f7fe0", "#ffb02e"][i % 3], ["#3f7fe0", "#e9553f", "#4aa36a"][i % 3]); if (i === 1) duck(c, p.x + 0.62, p.y, p.z + 0.2, 0.5, 0.6); });
    // On the pieces of ground in the middle nothing grows higher than a knee.
    for (const b of y.beds()) for (const [i, p] of b.spots(9, 0.45).entries()) c.add(ball(10), i % 3 ? "#5fae4e" : PETALS[i % 6], p.x, 0.42, p.y, { size: [0.36, 0.28, 0.36], top: i % 3 ? "#a8dc6c" : PETALS[i % 6] });

    y.add(trees("round", y.spots(software ? 10 : 22, 4.4, 1.5, { from: 4, to: 24, seed: 12, apart: 3.4 }).map((p, i) => ({ ...p, size: 0.95 + (i % 4) * 0.13 })), { dots: "#ff5a4a" }, 0.6));
    y.add(trees("bush", y.spots(software ? 10 : 26, 1, 0.7, { from: 1.7, to: 15, seed: 21, apart: 2 }).map((p, i) => ({ ...p, size: 0.8 + (i % 3) * 0.25 })), { light: "#a2d05e", dots: "#ff8fb6" }, 0.5));
    y.add(rocks(y.spots(12, 0.5, 0.4, { from: 1, to: 7, seed: 31 }).map((p, i) => ({ ...p, y: p.y - 0.05, size: 0.24 + (i % 3) * 0.12 })), "#c9c3c0", 4, "#8fb84f"));
    y.add(flowers(y.plants(software ? 1.2 : 3.4, (d, x, z, r) => (d < 1.45 ? (r() < 0.8 ? 1.15 + r() * 0.6 : 0) : Math.sin(x * 0.6) * Math.cos(z * 0.5) > 0.45 && r() < 0.3 ? 1 : 0)).map((s, i) => ({ ...s, color: PETALS[Math.floor(Math.abs(Math.sin(s.x * 0.45) + Math.cos(s.z * 0.5)) * 3 + (i % 5 ? 0 : 2)) % 6] })), 0.3));
    y.add(grass(y.plants(software ? 1.5 : 7, (d, _x, _z, r) => (d < 1.2 ? (r() < 0.25 ? 0.8 : 0) : r() < 0.62 ? 0.8 + r() * 0.8 : 0), 6), { color: "#4c8a3a", tip: "#a4cf5a", high: 0.36, blades: 5, wide: 0.055 }));
    const m = 13; y.add(fence([[-m, -m * 0.95], [w * 0.5, -m * 1.04], [w + m, -m * 0.95]], { color: "#fff3e2", tall: 1.2, high: (x, z) => y.y(x, z) })); for (const s of [-m, w + m]) y.add(fence([[s, -m * 0.95], [s, h + 6]], { color: "#fff3e2", tall: 1.2, high: (x, z) => y.y(x, z) }));
  },
} satisfies Place;

/** What falls out of the can. */
function pour(y: Yard, x: number, top: number, z: number, turn: number): void {
  const n = 26, m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5).scale(1, 1.8, 1), new THREE.MeshBasicMaterial({ color: "#c9f6ff" }), n), o = new THREE.Object3D(); m.userData.own = true; m.frustumCulled = false; y.add(m);
  y.tick((t) => { for (let i = 0; i < n; i++) { const k = (t * 1.15 + i * 0.618) % 1, a = i * 2.4, r = 0.15 + (i % 5) * 0.09; o.position.set(x + Math.cos(turn) * k * 1.1 + Math.cos(a) * r, top - k * k * (top + 0.1), z - Math.sin(turn) * k * 1.1 + Math.sin(a) * r); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
}
