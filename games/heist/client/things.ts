import * as THREE from "three";
import type { LootDef } from "../spec.ts";
import { G, mat, put, shade, soft, some, still, turned } from "./shapes.ts";

const GOLD = { metal: 0.55, rough: 0.28 }, H = Math.PI / 2;
const HOOK = new THREE.TorusGeometry(1, 0.26, 6, 12, Math.PI * 1.3);
const RIB = new THREE.TorusGeometry(1, 0.13, 6, 14, Math.PI * 1.25);
type Draw = (g: THREE.Group, d: LootDef, L: number, W: number, c: string) => void;
/** What every piece of loot looks like. x is along its length, and it stands on the floor. */
const DRAW: Record<LootDef["shape"], Draw> = {
  bag: (g, _d, _l, _w, c) => {
    const m = mat(c, { rough: 0.92 }), k = mat(shade(c, -0.12), { rough: 0.92 });
    // A sack that is far too full.
    put(g, turned([[0, 0], [0.26, 0.01], [0.33, 0.1], [0.335, 0.24], [0.27, 0.4], [0.13, 0.5], [0.1, 0.55], [0.17, 0.66], [0.15, 0.68], [0.09, 0.62]], 16), m, 0, 0, 0, [1, 1, 0.9]);
    put(g, G.ring, mat("#8a4a2c", { rough: 0.8 }), 0, 0.54, 0, 0.115); put(g, G.tube, mat("#8a4a2c", { rough: 0.8 }), 0.1, 0.46, 0.09, [0.02, 0.16, 0.02], [0.3, 0, 0.3]);
    for (let i = 0; i < 5; i++) put(g, G.box, mat(i % 2 ? "#7ed88a" : "#a6efa8", { glow: 0.12 }), Math.cos(i * 2.2) * 0.09, 0.68 + i * 0.012, Math.sin(i * 2.2) * 0.08, [0.2, 0.012, 0.1], [0.5 - i * 0.2, i * 1.3, 0.4 - i * 0.25]);
    // A dollar sign on the front and on the back
    for (const a of [0, Math.PI]) { const f = new THREE.Group(); f.rotation.y = a; g.add(f); const n = mat("#2f8f52", { glow: 0.25 }); put(f, HOOK, n, 0, 0.3, 0.285, 0.055, [0, 0, 0.5]); put(f, HOOK, n, 0, 0.2, 0.3, 0.055, [0, 0, 0.5 + Math.PI]); put(f, G.box, n, 0, 0.25, 0.3, [0.022, 0.28, 0.025]); }
    for (const [x, z] of [[0.42, 0.12], [-0.3, 0.3]]) put(g, G.tube, mat("#ffd24a", GOLD), x, 0.015, z, [0.07, 0.03, 0.07]);
    void k;
  },
  vase: (g, _d, _l, _w, c) => {
    const m = mat(c, { rough: 0.12 }), w = mat("#f6f1e4", { rough: 0.15 }), gold = mat("#e6b44c", GOLD);
    put(g, turned([[0, 0.02], [0.13, 0.02], [0.15, 0.07], [0.27, 0.24], [0.29, 0.36], [0.22, 0.5], [0.1, 0.6], [0.09, 0.68], [0.15, 0.76], [0.13, 0.77], [0.07, 0.68]], 22), w);
    for (const [y, r] of [[0.24, 0.274], [0.44, 0.256]]) put(g, G.thin, m, 0, y, 0, [r, 0.35, r]);
    for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; put(g, G.ball, m, Math.cos(a) * 0.27, 0.34, Math.sin(a) * 0.27, [0.055, 0.075, 0.055]); put(g, G.ball, m, Math.cos(a + 0.45) * 0.2, 0.13, Math.sin(a + 0.45) * 0.2, 0.03); }
    put(g, G.ring, gold, 0, 0.76, 0, [0.14, 0.14, 0.14]); put(g, G.ring, gold, 0, 0.06, 0, [0.14, 0.2, 0.14]); for (const e of [-1, 1]) put(g, G.thin, m, e * 0.17, 0.58, 0, [0.1, 0.3, 0.12], [H, 0, 0]);
  },
  painting: (g, _d, L, _w, c) => {
    // Leaning back a bit, in a frame that is worth more than the picture.
    const p = new THREE.Group(), gold = mat(c, { metal: 0.8, rough: 0.24 }); p.position.set(0, 0.46, 0.02); p.rotation.x = -0.42; g.add(p);
    put(p, G.box, mat("#5b3c22"), 0, 0, -0.05, [L - 0.04, 0.84, 0.05]);
    for (const e of [-1, 1]) { put(p, soft(L + 0.04, 0.13, 0.13, 0.05), gold, 0, e * 0.4, 0); put(p, soft(0.13, 0.9, 0.13, 0.05), gold, e * (L / 2 - 0.04), 0, 0); for (const f of [-1, 1]) put(p, G.ball, gold, e * (L / 2 - 0.04), f * 0.4, 0.05, [0.1, 0.1, 0.06]); }
    put(p, G.box, mat("#4d8fb8", { rough: 0.4 }), 0, 0.08, 0.0, [L - 0.18, 0.6, 0.03]); put(p, G.box, mat("#5d9a58", { rough: 0.4 }), 0, -0.23, 0.005, [L - 0.18, 0.24, 0.03]); put(p, G.ball, mat("#ffe39a", { glow: 0.4 }), -L * 0.28, 0.2, 0.02, [0.07, 0.07, 0.012]);
    // A portrait of a very serious cow
    put(p, soft(0.44, 0.3, 0.05, 0.02), mat("#7a2f45"), 0, -0.25, 0.03); put(p, G.ball, mat("#f1ece2"), 0, 0.0, 0.04, [0.17, 0.2, 0.05]); put(p, G.ball, mat("#4a332a"), 0.08, 0.06, 0.065, [0.08, 0.1, 0.03]); put(p, G.ball, mat("#efb0a2"), 0, -0.11, 0.075, [0.12, 0.075, 0.035]);
    for (const e of [-1, 1]) { put(p, G.cone, mat("#e6d6b2"), e * 0.13, 0.2, 0.03, [0.028, 0.12, 0.02], [0, 0, -e * 0.5]); put(p, G.ball, mat("#d9b8a4"), e * 0.2, 0.09, 0.03, [0.07, 0.035, 0.02], [0, 0, e * 0.3]); put(p, G.ball, mat("#1c1a22"), e * 0.07, 0.04, 0.09, [0.024, 0.03, 0.012]); put(p, G.ball, mat("#8a4a48"), e * 0.04, -0.11, 0.105, 0.014); }
  },
  crown: (g, _d, _l, _w, c) => {
    const gold = mat(c, { metal: 0.9, rough: 0.16 });
    put(g, soft(0.56, 0.2, 0.56, 0.09), mat("#a3223f", { rough: 0.95 }), 0, 0.11, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.ball, mat("#e6b44c", GOLD), x * 0.27, 0.1, z * 0.27, 0.05);
    put(g, G.tube, gold, 0, 0.28, 0, [0.235, 0.12, 0.235]); put(g, G.tube, mat("#7c1c36", { rough: 0.9 }), 0, 0.35, 0, [0.19, 0.12, 0.19]); put(g, G.ring, gold, 0, 0.23, 0, [0.24, 0.24, 0.24]); put(g, G.ring, gold, 0, 0.34, 0, [0.235, 0.16, 0.235]);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, x = Math.cos(a) * 0.225, z = Math.sin(a) * 0.225; put(g, G.cone, gold, x, 0.44, z, [0.075, 0.22, 0.045], [0, -a + H, 0]); put(g, G.ball, i % 2 ? mat("#fff6e0", { rough: 0.15 }) : gold, x * 1.04, 0.57, z * 1.04, 0.036); put(g, G.low, mat(["#ff3f66", "#3fc8ff", "#4dff94", "#c86bff"][i % 4], { glow: 0.8, rough: 0.1 }), x * 1.06, 0.285, z * 1.06, 0.045); }
  },
  duck: (g, _d, _l, _w, c) => {
    const m = mat(c, { metal: 0.85, rough: 0.14 });
    put(g, G.tube, mat("#3a2436", { rough: 0.3 }), 0, 0.04, 0, [0.34, 0.08, 0.28]); put(g, G.ring, m, 0, 0.08, 0, [0.33, 0.2, 0.27]);
    put(g, G.ball, m, 0, 0.29, 0, [0.33, 0.21, 0.25]); put(g, G.ball, m, 0.1, 0.42, 0, [0.15, 0.16, 0.14]); put(g, G.ball, m, 0.17, 0.6, 0, 0.18); put(g, G.cone, m, -0.31, 0.4, 0, [0.1, 0.24, 0.12], [0, 0, 0.9]);
    put(g, G.ball, mat("#ff8a3c", { rough: 0.25 }), 0.37, 0.57, 0, [0.12, 0.035, 0.09]); put(g, G.ball, mat("#e0662a", { rough: 0.25 }), 0.35, 0.54, 0, [0.1, 0.025, 0.075]);
    for (const e of [-1, 1]) { put(g, G.ball, mat("#1c1a22", { rough: 0.1 }), 0.28, 0.66, e * 0.11, 0.032); put(g, G.ball, m, -0.05, 0.33, e * 0.22, [0.21, 0.12, 0.06], [0, 0, 0.2]); }
  },
  goose: (g, _d, _l, _w, c) => {
    const m = mat(c, { rough: 0.8 });
    put(g, G.ball, m, -0.03, 0.34, 0, [0.33, 0.24, 0.23]); put(g, G.cone, m, -0.38, 0.42, 0, [0.1, 0.24, 0.13], [0, 0, 1.1]);
    put(g, G.tube, m, 0.25, 0.62, 0, [0.065, 0.46, 0.065], [0, 0, -0.22]); put(g, G.ball, m, 0.32, 0.87, 0, 0.115);
    put(g, G.cone, mat("#ff8a2c"), 0.47, 0.85, 0, [0.06, 0.2, 0.06], [0, 0, -H]);
    for (const s of [-1, 1]) { put(g, G.ball, mat("#1c1a22"), 0.39, 0.92, s * 0.075, 0.024); put(g, G.box, mat("#1c1a22"), 0.38, 0.97, s * 0.075, [0.09, 0.025, 0.03], [0, 0, -0.5]); put(g, G.ball, mat("#dcd8cc"), -0.08, 0.38, s * 0.19, [0.24, 0.14, 0.07]); put(g, G.box, mat("#ff8a2c"), 0.03, 0.06, s * 0.1, [0.13, 0.12, 0.05]); }
  },
  clock: (g, _d, _l, _w, c) => {
    for (const [x, z, s, k] of [[0, 0, 1, c], [-0.24, 0.12, 0.62, "#58b6c9"], [0.23, 0.15, 0.55, "#e2c04c"]] as const) {
      put(g, G.tube, mat(k), x, 0.25 * s, z, [0.22 * s, 0.13 * s, 0.22 * s], [H, 0, 0]); put(g, G.tube, mat("#fffaf0"), x, 0.25 * s, z + 0.055 * s, [0.17 * s, 0.05 * s, 0.17 * s], [H, 0, 0]);
      put(g, G.box, mat("#2a2632"), x, 0.29 * s, z + 0.09 * s, [0.025, 0.11 * s, 0.02]); for (const e of [-1, 1]) put(g, G.half, mat("#d9d9e2", GOLD), x + e * 0.13 * s, 0.44 * s, z, 0.09 * s, [0, 0, -e * 0.5]);
    }
  },
  piano: (g, _d, L, W, c) => {
    const m = mat(c, { rough: 0.1 }), l = L / 2, w = W / 2, gold = mat("#e0ae4e", { metal: 0.85, rough: 0.2 });
    for (const [x, z] of [[-l + 0.2, w - 0.24], [l - 0.2, w - 0.24], [-0.1, -w + 0.26]]) { put(g, turned([[0.05, 0], [0.05, 0.05], [0.035, 0.08], [0.06, 0.18], [0.09, 0.3], [0.09, 0.4]], 12), m, x, 0, z); put(g, G.ball, gold, x, 0.04, z, 0.05); }
    put(g, soft(L, 0.26, W * 0.55, 0.05), m, 0, 0.5, w * 0.32); put(g, soft(L * 0.66, 0.26, W * 0.6, 0.12), m, -L * 0.17, 0.5, -w * 0.36); put(g, G.tube, m, -l * 0.34, 0.5, -w + 0.36, [0.6, 0.26, 0.36]);
    put(g, soft(L * 0.62, 0.02, W * 0.52, 0.01), mat("#c98a3a", { rough: 0.3 }), -L * 0.16, 0.636, -w * 0.3); for (let i = 0; i < 9; i++) put(g, G.box, gold, -L * 0.42 + i * 0.13, 0.65, -w * 0.3, [0.012, 0.008, W * 0.5 - i * 0.03]);
    // The lid stands open, on its stick.
    put(g, soft(L * 0.84, 0.035, W * 0.78, 0.015), m, -L * 0.06, 0.95, -w * 0.62, 1, [0.86, 0, 0]); put(g, G.tube, gold, l * 0.42, 0.85, -w * 0.12, [0.014, 0.5, 0.014], [-0.3, 0, 0]);
    put(g, soft(L * 0.86, 0.04, 0.2, 0.01), mat("#fdfaf2", { rough: 0.15 }), 0, 0.6, w - 0.1); put(g, soft(L, 0.16, 0.06, 0.02), m, 0, 0.55, w - 0.01); put(g, soft(L * 0.5, 0.2, 0.02, 0.01), m, 0, 0.78, w * 0.42, 1, [-0.25, 0, 0]); put(g, G.box, mat("#f7f0dc"), 0, 0.79, w * 0.44, [0.36, 0.18, 0.01], [-0.25, 0, 0]);
    for (let i = 0; i < 15; i++) { put(g, G.box, mat("#b9b2a4"), -L * 0.41 + i * L * 0.0586, 0.622, w - 0.1, [0.006, 0.004, 0.19]); if (i % 7 !== 2 && i % 7 !== 6) put(g, G.box, mat("#17141c", { rough: 0.2 }), -L * 0.41 + (i + 0.0) * L * 0.0586, 0.64, w - 0.15, [0.045, 0.035, 0.11]); }
  },
  tank: (g, _d, L, W, c) => {
    put(g, G.box, mat("#4a3a2c"), 0, 0.12, 0, [L, 0.24, W]); put(g, G.box, mat("#e6cf94"), 0, 0.29, 0, [L - 0.1, 0.1, W - 0.1]);
    for (const [x, z, k, s] of [[-0.4, 0.1, "#ff8b3d", 1], [0.25, -0.12, "#ffd84a", 0.8], [0.5, 0.18, "#ff5f7a", 0.7]] as const) { put(g, G.ball, mat(k, { glow: 0.35 }), x, 0.58, z, [0.14 * s, 0.09 * s, 0.05 * s]); put(g, G.cone, mat(k, { glow: 0.35 }), x - 0.17 * s, 0.58, z, [0.07 * s, 0.1 * s, 0.03], [0, 0, -H]); }
    put(g, G.cone, mat("#4fae6a"), -0.65, 0.5, -0.15, [0.08, 0.4, 0.08]); put(g, G.cone, mat("#4fae6a"), 0.68, 0.45, -0.2, [0.07, 0.3, 0.07]);
    put(g, G.box, mat(c, { clear: 0.42, rough: 0.1 }), 0, 0.57, 0, [L - 0.06, 0.62, W - 0.06]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.box, mat("#2d2a35"), x * (L / 2 - 0.04), 0.56, z * (W / 2 - 0.04), [0.07, 0.68, 0.07]);
  },
  chandelier: (g, _d, L, _w, c) => {
    put(g, G.tube, mat("#d5a83e", GOLD), 0, 0.5, 0, [0.07, 0.9, 0.07]); put(g, G.ball, mat("#d5a83e", GOLD), 0, 0.22, 0, 0.16); put(g, G.ring, mat("#d5a83e", GOLD), 0, 0.34, 0, L / 2 - 0.1); put(g, G.ring, mat("#d5a83e", GOLD), 0, 0.68, 0, L / 4);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = L / 2 - 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r; put(g, G.tube, mat("#fffbe8"), x, 0.46, z, [0.045, 0.2, 0.045]); put(g, G.ball, mat(c, { glow: 1.4 }), x, 0.6, z, [0.055, 0.09, 0.055]); put(g, G.cone, mat("#d8f3ff", { rough: 0.1 }), x, 0.2, z, [0.05, 0.16, 0.05], [Math.PI, 0, 0]); if (i % 2) put(g, G.box, mat("#d5a83e", GOLD), x / 2, 0.34, z / 2, [r, 0.045, 0.045], [0, -a, 0]); }
  },
  statue: (g, _d, L, W, c) => {
    const m = mat(c, { rough: 0.42 }), k = mat(shade(c, -0.22), { rough: 0.35 });
    put(g, soft(L, 0.14, W, 0.03), k, 0, 0.07, 0); put(g, soft(L - 0.16, 0.16, W - 0.16, 0.03), m, 0, 0.21, 0); put(g, G.box, mat("#e0ae4e", GOLD), 0, 0.2, W / 2 - 0.07, [0.4, 0.09, 0.03]);
    // Somebody important, in a coat that flutters, pointing at something far away
    put(g, turned([[0, 0.28], [0.34, 0.28], [0.3, 0.4], [0.2, 0.72], [0.25, 0.98], [0.22, 1.06], [0.09, 1.12], [0.08, 1.18], [0, 1.18]], 14), m, 0, 0, 0, [1, 1, 0.8]); put(g, G.cone, m, -0.2, 0.52, -0.12, [0.24, 0.6, 0.14], [0.1, 0, -0.35]);
    put(g, G.ball, m, 0.01, 1.28, 0.01, [0.15, 0.17, 0.15]); put(g, G.ball, m, 0.03, 1.27, 0.15, [0.03, 0.04, 0.04]); put(g, G.ball, m, 0, 1.2, 0.11, [0.1, 0.07, 0.06]); put(g, G.half, m, 0, 1.36, 0, [0.31, 0.12, 0.17]); put(g, G.ring, m, 0, 1.37, 0, [0.24, 0.3, 0.14]);
    put(g, G.tube, m, 0.36, 1.03, 0.1, [0.065, 0.52, 0.065], [0.1, 0, -1.25]); put(g, G.ball, m, 0.62, 1.11, 0.12, 0.075); put(g, G.tube, m, 0.72, 1.14, 0.12, [0.024, 0.14, 0.024], [0, 0, -1.3]); put(g, G.tube, m, -0.26, 0.84, 0.08, [0.065, 0.46, 0.065], [0, 0, -0.42]); put(g, G.tube, m, -0.36, 0.6, 0.12, [0.03, 0.9, 0.03], [0.05, 0, 0.05]);
  },
  bones: (g, _d, L, _w, c) => {
    const m = mat(c, { rough: 0.8 }), l = L / 2;
    put(g, G.tube, m, -0.1, 0.62, 0, [0.075, L - 0.7, 0.075], [0, 0, H]);
    for (let i = 0; i < 6; i++) { const x = -l * 0.35 + i * 0.26, s = 0.36 - Math.abs(i - 2.5) * 0.035; put(g, RIB, m, x, 0.5, 0, s, [0.4, H, 0]); }
    for (const [x, z] of [[-0.45, 0.3], [-0.45, -0.3], [0.6, 0.27], [0.6, -0.27]]) put(g, G.tube, m, x, 0.25, z, [0.055, 0.52, 0.055]);
    put(g, G.box, m, l - 0.28, 0.82, 0, [0.52, 0.24, 0.32]); put(g, G.box, m, l - 0.24, 0.6, 0, [0.46, 0.08, 0.26], [0, 0, -0.2]);
    for (const s of [-1, 1]) put(g, G.ball, mat("#2b2530"), l - 0.36, 0.88, s * 0.15, 0.06);
    put(g, G.cone, m, -l + 0.32, 0.6, 0, [0.08, 0.7, 0.08], [0, 0, H + 0.1]);
  },
  sofa: (g, _d, L, W, c) => {
    const m = mat(c, { rough: 0.95 }), k = mat(shade(c, 0.07), { rough: 0.95 }), gold = mat("#d9a546", GOLD);
    put(g, soft(L, 0.22, W, 0.08), m, 0, 0.27, 0); put(g, soft(L - 0.1, 0.62, 0.26, 0.12), m, 0, 0.62, -W / 2 + 0.14); for (let i = 0; i < 6; i++) for (const y of [0.62, 0.78]) put(g, G.ball, gold, -L * 0.36 + i * L * 0.145 + (y > 0.7 ? 0.07 : 0), y, -W / 2 + 0.275, 0.018);
    for (const e of [-1, 1]) { put(g, soft(0.24, 0.4, W - 0.04, 0.1), m, e * (L / 2 - 0.12), 0.46, 0.02); put(g, G.tube, m, e * (L / 2 - 0.12), 0.66, 0.02, [0.14, W, 0.14], [H, 0, 0]); put(g, G.tube, gold, e * (L / 2 - 0.12), 0.66, W / 2 + 0.03, [0.09, 0.02, 0.09], [H, 0, 0]); put(g, soft(L * 0.37, 0.17, W * 0.68, 0.07), k, e * L * 0.19, 0.43, 0.09); put(g, soft(0.34, 0.32, 0.14, 0.06), mat("#e6b95a", { rough: 0.95 }), e * L * 0.3, 0.63, -0.12, 1, [-0.35, e * 0.3, 0.1]); for (const z of [-1, 1]) put(g, turned([[0.02, 0], [0.04, 0.03], [0.03, 0.08], [0.05, 0.17]], 8), gold, e * (L / 2 - 0.14), 0, z * (W / 2 - 0.12)); }
  },
  cart: (g, _d, L, W, c) => {
    const m = mat(c, { metal: 0.5, rough: 0.3 });
    for (const y of [0.3, 0.68]) put(g, G.box, y > 0.5 ? mat("#fff7ec") : m, 0, y, 0, [L, 0.06, W]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { put(g, G.tube, m, x * (L / 2 - 0.08), 0.45, z * (W / 2 - 0.08), [0.035, 0.66, 0.035]); put(g, G.tube, mat("#2b2832"), x * (L / 2 - 0.08), 0.1, z * (W / 2 - 0.08), [0.1, 0.06, 0.1], [H, 0, 0]); }
    put(g, G.half, mat("#dfe5ee", GOLD), 0.32, 0.72, 0, 0.27); put(g, G.ball, mat("#dfe5ee", GOLD), 0.32, 1, 0, 0.05); put(g, G.tube, mat("#ff9db0"), -0.32, 0.8, 0.05, [0.22, 0.18, 0.22]); put(g, G.ball, mat("#e23b4e"), -0.32, 0.93, 0.05, 0.06); put(g, G.tube, mat("#9ad0ff"), -0.05, 0.78, -0.22, [0.07, 0.14, 0.07]);
  },
  safe: (g, _d, L, W, c) => {
    const m = mat(c, { metal: 0.55, rough: 0.32 }), k = mat(shade(c, 0.09), { metal: 0.6, rough: 0.26 }), gold = mat("#e8b84a", { metal: 0.9, rough: 0.18 });
    put(g, soft(L, 1.08, W, 0.07), m, 0, 0.62, 0); put(g, soft(L - 0.2, 0.86, 0.1, 0.04), k, 0, 0.63, W / 2); for (const e of [-1, 1]) for (const y of [0.32, 0.94]) { put(g, G.tube, gold, -L / 2 + 0.12, y, W / 2 + 0.05, [0.045, 0.2, 0.045]); put(g, G.ball, gold, e * (L / 2 - 0.05), y > 0.5 ? 1.13 : 0.12, W / 2 - 0.05, 0.05); }
    put(g, G.tube, mat("#1d2230"), -0.14, 0.76, W / 2 + 0.06, [0.15, 0.05, 0.15], [H, 0, 0]); put(g, G.tube, mat("#e6ebf2", { metal: 0.8, rough: 0.2 }), -0.14, 0.76, W / 2 + 0.1, [0.1, 0.06, 0.1], [H, 0, 0]); for (let i = 0; i < 10; i++) put(g, G.box, mat("#f6f8fb"), -0.14 + Math.sin(i * 0.628) * 0.13, 0.76 + Math.cos(i * 0.628) * 0.13, W / 2 + 0.088, [0.012, 0.03, 0.006], [0, 0, -i * 0.628]);
    // A wheel with three arms, and a line of gold all around.
    for (let i = 0; i < 3; i++) put(g, G.tube, gold, 0.22, 0.6, W / 2 + 0.12, [0.022, 0.36, 0.022], [0, 0, i * 1.047]); put(g, G.ring, gold, 0.22, 0.6, W / 2 + 0.12, 0.13, [H, 0, 0]); put(g, G.ball, gold, 0.22, 0.6, W / 2 + 0.13, 0.05);
    for (const e of [-1, 1]) { put(g, G.box, gold, 0, 0.63 + e * 0.38, W / 2 + 0.055, [L - 0.34, 0.018, 0.01]); put(g, G.box, gold, e * (L / 2 - 0.17), 0.63, W / 2 + 0.055, [0.018, 0.76, 0.01]); } put(g, soft(L * 0.6, 0.05, W * 0.5, 0.02), gold, 0, 1.17, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.tube, mat("#23202b", { rough: 0.4 }), x * (L / 2 - 0.12), 0.05, z * (W / 2 - 0.12), [0.08, 0.1, 0.08]);
  },
  // ------------------------------------------------ the prizes: bigger than life
  rex: (g, _d, L, W, c) => {
    const m = mat(c, { rough: 0.6 }), dark = mat(shade(c, -0.16), { rough: 0.7 }), base = mat("#5a3524", { rough: 0.35 }), gold = mat("#e8b84a", { metal: 0.85, rough: 0.2 }), l = L / 2;
    put(g, soft(L, 0.16, W, 0.05), base, 0, 0.08, 0); put(g, soft(L - 0.1, 0.05, W - 0.1, 0.02), gold, 0, 0.18, 0); put(g, G.box, gold, 0, 0.09, W / 2 + 0.005, [0.6, 0.09, 0.02]);
    /** A bone from here to there, with a knob at both ends. */
    const bone = (a: [number, number, number], b: [number, number, number], r: number, knob = 1.5) => {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      put(g, G.tube, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [r, n, r], [e.x, e.y, e.z]); for (const p of [a, b]) put(g, G.ball, m, p[0], p[1], p[2], r * knob);
    };
    // Legs like a dancer, a long back, and a tail that sticks out.
    for (const z of [-1, 1]) { bone([-0.12, 1.12, z * 0.16], [0.22 * z + 0.05, 0.72, z * 0.26], 0.075); bone([0.22 * z + 0.05, 0.72, z * 0.26], [0.22 * z - 0.16, 0.4, z * 0.26], 0.055); bone([0.22 * z - 0.16, 0.4, z * 0.26], [0.22 * z + 0.02, 0.22, z * 0.26], 0.045); for (const t of [-0.1, 0, 0.1]) put(g, G.cone, m, 0.22 * z + 0.14, 0.235, z * 0.26 + t, [0.03, 0.22, 0.03], [0, -t * 3, -H]); }
    const back: [number, number][] = [[-1.32, 1.5], [-1.08, 1.36], [-0.84, 1.26], [-0.6, 1.19], [-0.36, 1.15], [-0.12, 1.15], [0.1, 1.2], [0.3, 1.3], [0.46, 1.44], [0.57, 1.6]];
    back.forEach(([x, y], i) => { const s = i < 5 ? 0.045 + i * 0.012 : 0.105 - (i - 5) * 0.006; put(g, G.low, m, x, y, 0, s * 1.15); put(g, G.cone, m, x - 0.02, y + s * 1.6, 0, [s * 0.45, s * 1.6, s * 0.45], [0, 0, 0.25]); });
    for (let i = 0; i < 5; i++) { const x = -0.22 + i * 0.135, s = 0.29 - Math.abs(i - 1.8) * 0.03; put(g, RIB, m, x, 0.98 + i * 0.045, 0, s, [0.45, H, 0]); }
    for (const z of [-1, 1]) { bone([0.36, 1.18, z * 0.2], [0.52, 1.02, z * 0.24], 0.032); bone([0.52, 1.02, z * 0.24], [0.63, 1.1, z * 0.2], 0.026); }
    // The head: far too big, and it laughs.
    const h = new THREE.Group(); h.position.set(l - 0.38, 1.78, 0); h.rotation.z = 0.12; g.add(h);
    put(h, soft(0.62, 0.24, 0.34, 0.08), m, 0.12, 0.06, 0); put(h, soft(0.34, 0.34, 0.4, 0.1), m, -0.14, 0.08, 0); put(h, soft(0.56, 0.1, 0.27, 0.04), m, 0.08, -0.24, 0, 1, [0, 0, -0.3]);
    for (const z of [-1, 1]) { put(h, G.ball, mat("#2a1f1c", { rough: 0.8 }), -0.06, 0.13, z * 0.185, [0.085, 0.08, 0.04]); put(h, G.ball, mat("#ffb52e", { glow: 1.6 }), -0.05, 0.13, z * 0.2, 0.026); put(h, G.ball, mat("#2a1f1c", { rough: 0.8 }), 0.34, 0.12, z * 0.15, [0.04, 0.028, 0.03]); put(h, soft(0.2, 0.05, 0.06, 0.02), dark, -0.06, 0.235, z * 0.17, 1, [0, 0, 0.16]); }
    for (let i = 0; i < 6; i++) for (const z of [-1, 1]) { put(h, G.cone, mat("#fffdf2", { rough: 0.2 }), -0.02 + i * 0.082, -0.1, z * 0.145, [0.026, 0.12, 0.026], [Math.PI, 0, 0]); if (i < 5) put(h, G.cone, mat("#fffdf2", { rough: 0.2 }), 0.0 + i * 0.085, -0.17 - i * 0.025, z * 0.115, [0.022, 0.09, 0.022]); }
  },
  grand: (g, d, L, W) => {
    DRAW.piano(g, d, L, W, "#ffc53a");
    const gold = mat("#ffe08a", { metal: 0.9, rough: 0.12 }), red = mat("#a3223f", { rough: 0.9 });
    for (const x of g.children) { const s = ((x as THREE.Mesh).material as THREE.Material).userData.stuff as { color: string; metal: number } | undefined; if (s?.color === "#ffc53a") (x as THREE.Mesh).material = mat("#ffc53a", { metal: 0.75, rough: 0.16 }); }
    // Three candles on top, and a cloth with tassels.
    put(g, soft(L * 0.34, 0.03, W * 0.3, 0.01), red, -L * 0.24, 0.65, W * 0.02);
    const c = new THREE.Group(); c.position.set(L * 0.36, 0.63, -W * 0.02); g.add(c); put(c, turned([[0.12, 0], [0.13, 0.03], [0.03, 0.08], [0.025, 0.3], [0.05, 0.34]], 12), gold); for (const a of [-1, 0, 1]) { if (a) put(c, G.thin, gold, a * 0.09, 0.34, 0, [0.09, 0.5, 0.09], [H, 0, 0]); put(c, G.tube, mat("#fffaf0"), a * 0.18, 0.44 + (a ? 0 : 0.06), 0, [0.028, 0.18, 0.028]); put(c, G.ball, mat("#ffd97a", { glow: 3.4 }), a * 0.18, 0.57 + (a ? 0 : 0.06), 0, [0.026, 0.055, 0.026]); }
    for (const [x, z] of [[-1, 1], [1, 1]]) put(g, G.ball, gold, x * (L / 2 - 0.05), 0.68, z * (W / 2 - 0.08), 0.08);
  },
  cake: (g, _d, L, W, c) => {
    const cream = mat(c, { rough: 0.55 }), pink = mat("#ff9fb6", { rough: 0.5 }), gold = mat("#e8b84a", { metal: 0.8, rough: 0.2 }), R = Math.min(L, W) / 2;
    put(g, G.tube, mat("#dfe6ee", { metal: 0.85, rough: 0.15 }), 0, 0.05, 0, [R, 0.06, R]); put(g, G.ring, mat("#dfe6ee", { metal: 0.85, rough: 0.15 }), 0, 0.07, 0, [R, R * 0.5, R]);
    for (let i = 0, y = 0.08; i < 4; i++) {
      const r = R * (0.9 - i * 0.2), h = 0.38 - i * 0.035;
      put(g, turned([[0, 0], [r, 0], [r + 0.015, 0.03], [r, 0.06], [r, h - 0.04], [r - 0.04, h], [0, h]], 32), i % 2 ? pink : cream, 0, y, 0);
      const n = Math.round(r * 22); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; put(g, G.ball, i % 2 ? cream : pink, Math.cos(a) * r, y + 0.03, Math.sin(a) * r, 0.045); if (k % 2) put(g, G.ball, i % 2 ? cream : pink, Math.cos(a) * r * 0.98, y + h - 0.09, Math.sin(a) * r * 0.98, [0.035, 0.05, 0.035]); }
      for (let k = 0; k < 5 - i; k++) { const a = k * 6.283 / (5 - i) + i, x = Math.cos(a) * (r - 0.05), z = Math.sin(a) * (r - 0.05); put(g, G.ball, mat("#e2344f", { rough: 0.2 }), x, y + h + 0.03, z, 0.055); put(g, G.cone, mat("#5fae5a"), x, y + h + 0.085, z, [0.03, 0.04, 0.03]); }
      y += h;
    }
    // Two very small people who have no idea.
    const y = 1.39; for (const [x, k] of [[-0.075, "#20202c"], [0.075, "#ffffff"]] as const) { put(g, G.cone, mat(k, { rough: 0.6 }), x, y + 0.08, 0, [x > 0 ? 0.09 : 0.055, 0.2, x > 0 ? 0.09 : 0.055]); put(g, G.ball, mat("#e8b48c"), x, y + 0.21, 0, 0.05); put(g, G.ball, mat(x > 0 ? "#f0c65a" : "#3a2620"), x, y + 0.235, -0.012, [0.054, 0.042, 0.054]); }
    put(g, G.thin, gold, 0, y + 0.16, -0.03, [0.21, 0.3, 0.24], [H, 0, 0]);
  },
  gold: (g, _d, L, W, c) => {
    const m = mat(c, { metal: 0.9, rough: 0.14 }), k = mat(shade(c, -0.07), { metal: 0.9, rough: 0.2 }), wood = mat("#8a5c38", { rough: 0.85 });
    for (const x of [-0.42, 0, 0.42]) put(g, G.box, wood, x * L, 0.07, 0, [0.12, 0.1, W]); for (let i = 0; i < 5; i++) put(g, G.box, wood, 0, 0.14, (i - 2) * W * 0.22, [L, 0.05, W * 0.17]);
    // Bars like bricks, and every row is a bit shorter.
    const bar = (x: number, y: number, z: number, turned_: boolean, n: number) => { const s = turned_ ? [0.2, 0.13, 0.4] : [0.4, 0.13, 0.2]; put(g, soft(s[0], s[1], s[2], 0.03, 1), n % 3 ? m : k, x, y, z, 1, [0, (n % 5 - 2) * 0.02, 0]); };
    let n = 0;
    for (let row = 0; row < 6; row++) { const flat = row % 2 === 0, w = L - 0.12 - row * 0.24, d = W - 0.12 - row * 0.16, nx = Math.max(1, Math.floor(w / (flat ? 0.42 : 0.22))), nz = Math.max(1, Math.floor(d / (flat ? 0.22 : 0.42))); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (row < 1 || i === 0 || j === 0 || i === nx - 1 || j === nz - 1 || row > 3) bar((i - (nx - 1) / 2) * (flat ? 0.42 : 0.22), 0.235 + row * 0.135, (j - (nz - 1) / 2) * (flat ? 0.22 : 0.42), !flat, n++); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.4 + some(i) * 0.3; put(g, G.tube, m, Math.cos(a) * r * L * 0.75, 0.185, Math.sin(a) * r * W * 0.7, [0.06, 0.025, 0.06]); }
    put(g, turned([[0, 0], [0.05, 0], [0.13, 0.12], [0.14, 0.2], [0.12, 0.2], [0, 0.08]], 14), m, 0, 1.05, 0); for (const [x, q] of [[-0.05, "#ff3f66"], [0.05, "#3fc8ff"], [0, "#4dff94"]] as const) put(g, G.low, mat(q, { glow: 0.9, rough: 0.1 }), x, 1.24, (x === 0 ? 0.04 : -0.02), 0.05);
  },
};
export function lootModel(d: LootDef): THREE.Group {
  const g = new THREE.Group();
  (DRAW[d.shape] ?? DRAW.bag)(g, d, d.long, d.wide, d.lootColor);
  // Small things are a bit bigger than they are, so that you see them from up there.
  if (d.people < 2 && d.long < 1) for (const c of g.children) { c.position.multiplyScalar(1.22); c.scale.multiplyScalar(1.22); }
  return still(g, { bright: true });
}

export function coneModel(): THREE.Group {
  const g = new THREE.Group();
  put(g, G.box, mat("#ff7a2a"), 0, 0.03, 0, [0.42, 0.06, 0.42]); put(g, G.cone, mat("#ff7a2a"), 0, 0.32, 0, [0.16, 0.56, 0.16]); put(g, G.tube, mat("#ffffff"), 0, 0.3, 0, [0.105, 0.1, 0.105]);
  return still(g);
}
/** What the police puts across the road. Every piece flies its own way. */
export function blockModel(): THREE.Group {
  const all = new THREE.Group(), white = mat("#f4f2ea", { rough: 0.5 }), red = mat("#e8392f", { rough: 0.5 }), iron = mat("#2a3146", { rough: 0.5, metal: 0.4 });
  for (const z of [-1.15, 1.15]) {
    const g = new THREE.Group(); g.position.set(0, 0, z);
    for (const y of [0.62, 1.02]) { put(g, soft(0.09, 0.27, 2.1, 0.03), white, 0, y, 0); for (let i = 0; i < 4; i++) put(g, G.box, red, 0, y, -0.78 + i * 0.52, [0.1, 0.27, 0.22], [0.5, 0, 0]); }
    for (const s of [-0.8, 0.8]) { put(g, G.box, iron, -0.16, 0.6, s, [0.05, 1.24, 0.08], [0, 0, -0.26]); put(g, G.box, iron, 0.16, 0.6, s, [0.05, 1.24, 0.08], [0, 0, 0.26]); put(g, G.tube, iron, 0, 1.2, s, [0.09, 0.08, 0.09]); put(g, G.ball, mat("#ff9b2f", { glow: 3 }), 0, 1.31, s, [0.1, 0.12, 0.1]); }
    all.add(still(g));
  }
  for (const [x, z] of [[-0.9, -1.9], [-0.9, 0], [-0.9, 1.9]]) { const c = coneModel(); c.position.set(x, 0.36, z); all.add(c); }
  return all;
}
export function binModel(): THREE.Group {
  const g = new THREE.Group(), m = mat("#2f8f6b"), k = mat("#1f6b50");
  put(g, G.box, m, 0, 0.42, 0, [0.6, 0.72, 0.6]); put(g, G.box, k, 0, 0.82, 0, [0.72, 0.1, 0.72]); put(g, G.box, k, -0.36, 0.76, 0, [0.12, 0.09, 0.5]); put(g, G.box, mat("#f4f7f2"), 0.06, 0.88, 0, [0.26, 0.02, 0.26], [0, 0.78, 0]);
  // Reflective tape makes bins readable against the dark road as the headlights hit.
  put(g, G.box, mat("#ffb528", { glow: 1.2 }), 0, 0.61, 0, [0.62, 0.12, 0.62]);
  for (const s of [-1, 1]) put(g, G.tube, mat("#1b1920"), -0.24, 0.12, s * 0.3, [0.12, 0.08, 0.12], [H, 0, 0]);
  return still(g);
}
export function phoneModel(): THREE.Group {
  const g = new THREE.Group();
  put(g, G.tube, mat("#5b4433"), 0, 0.3, 0, [0.06, 0.6, 0.06]); put(g, G.tube, mat("#6b4f3a"), 0, 0.6, 0, [0.32, 0.06, 0.32]);
  put(g, G.box, mat("#d8354a", { rough: 0.3 }), 0, 0.71, 0, [0.32, 0.16, 0.26]); put(g, G.tube, mat("#fff4e0"), 0.02, 0.8, 0, [0.09, 0.03, 0.09]); put(g, G.box, mat("#d8354a", { rough: 0.3 }), 0, 0.86, 0, [0.44, 0.07, 0.09]); for (const s of [-1, 1]) put(g, G.ball, mat("#d8354a", { rough: 0.3 }), s * 0.2, 0.83, 0, 0.085);
  return still(g);
}
export function fuseModel(): THREE.Group {
  const g = new THREE.Group();
  put(g, G.box, mat("#8b95a4", { metal: 0.3 }), -0.38, 0.55, 0, [0.18, 0.75, 0.6]); put(g, G.box, mat("#ffd23f", { glow: 0.3 }), -0.28, 0.66, 0, [0.03, 0.3, 0.3]);
  put(g, G.box, mat("#22202a"), -0.255, 0.7, 0.02, [0.02, 0.16, 0.07], [0.5, 0, 0]); put(g, G.box, mat("#22202a"), -0.255, 0.6, -0.02, [0.02, 0.16, 0.07], [0.5, 0, 0]); put(g, G.box, mat("#e2414a"), -0.24, 0.32, 0.12, [0.08, 0.18, 0.07], [0, 0, 0.5]);
  return still(g);
}
export function cameraModel(): THREE.Group {
  const g = new THREE.Group();
  put(g, G.box, mat("#e8ecf2"), 0.05, 1.25, 0, [0.4, 0.2, 0.2], [0, 0, -0.25]); put(g, G.tube, mat("#1c1a22"), 0.27, 1.19, 0, [0.075, 0.09, 0.075], [0, 0, H - 0.25]); put(g, G.ball, mat("#ff3b3b", { glow: 1.6 }), -0.1, 1.4, 0, 0.045);
  return still(g);
}
/** The cap and the badge of a guard. In the directions of a head at the origin. */
export function capModel(color = "#22315c"): THREE.Group {
  const g = new THREE.Group();
  put(g, G.tube, mat(color), -0.02, 0.1, 0, [0.3, 0.12, 0.3]); put(g, G.tube, mat(shade(color, 0.06)), -0.02, 0.2, 0, [0.37, 0.1, 0.37]); put(g, G.box, mat("#14121a", { rough: 0.2 }), 0.3, 0.06, 0, [0.22, 0.035, 0.4], [0, 0, -0.2]); put(g, G.box, mat("#ffd24a", GOLD), 0.3, 0.2, 0, [0.06, 0.1, 0.1]);
  return still(g);
}
export function cuffModel(): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) put(g, G.ring, mat("#e3e7ef", GOLD), 0.3, 0.55, s * 0.12, 0.09, [0, 0, 0.6]);
  put(g, G.box, mat("#e3e7ef", GOLD), 0.32, 0.55, 0, [0.04, 0.04, 0.1]);
  return still(g);
}
