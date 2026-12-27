import * as THREE from "three";
import type { LootDef } from "../spec.ts";
import { G, mat, put, shade, still } from "./shapes.ts";

const GOLD = { metal: 0.55, rough: 0.28 }, H = Math.PI / 2;
const RIB = new THREE.TorusGeometry(1, 0.13, 6, 14, Math.PI * 1.25);
type Draw = (g: THREE.Group, d: LootDef, L: number, W: number, c: string) => void;
/** What every piece of loot looks like. x is along its length, and it stands on the floor. */
const DRAW: Record<LootDef["shape"], Draw> = {
  bag: (g, _d, _l, _w, c) => {
    put(g, G.ball, mat(c, { rough: 0.9 }), 0, 0.24, 0, [0.3, 0.25, 0.27]);
    put(g, G.cone, mat(c, { rough: 0.9 }), 0, 0.5, 0, [0.15, 0.2, 0.15], [Math.PI, 0, 0]);
    put(g, G.ring, mat("#e8d9a0"), 0, 0.45, 0, 0.1);
    put(g, G.box, mat("#f4ecc8"), 0.05, 0.27, 0.24, [0.17, 0.17, 0.07]);
    for (const [x, z] of [[-0.05, 0.05], [0.06, -0.04]]) put(g, G.box, mat("#8fd18a"), x, 0.6, z, [0.14, 0.03, 0.09], [0.3, x * 20, 0.2]);
  },
  vase: (g, _d, _l, _w, c) => {
    put(g, G.ball, mat(c, { rough: 0.25 }), 0, 0.28, 0, [0.25, 0.27, 0.25]);
    put(g, G.tube, mat(c, { rough: 0.25 }), 0, 0.57, 0, [0.09, 0.16, 0.09]);
    put(g, G.ring, mat("#f3f0e6", { rough: 0.25 }), 0, 0.65, 0, 0.12); put(g, G.ring, mat("#f3f0e6", { rough: 0.25 }), 0, 0.3, 0, 0.25); put(g, G.tube, mat("#f3f0e6"), 0, 0.03, 0, [0.14, 0.06, 0.14]);
  },
  painting: (g, _d, L, _w, c) => {
    put(g, G.box, mat(c, GOLD), 0, 0.42, 0, [L, 0.8, 0.09], [-0.5, 0, 0]);
    put(g, G.box, mat("#7fb6d6"), 0, 0.45, 0.045, [L - 0.2, 0.6, 0.06], [-0.5, 0, 0]);
    // A portrait of a very serious cow
    put(g, G.ball, mat("#6b4a3a"), 0, 0.44, 0.08, [0.17, 0.2, 0.06], [-0.5, 0, 0]); put(g, G.ball, mat("#e9b6a0"), 0, 0.36, 0.13, [0.12, 0.08, 0.05], [-0.5, 0, 0]);
    for (const s of [-1, 1]) { put(g, G.cone, mat("#f2ead8"), s * 0.15, 0.62, -0.02, [0.035, 0.12, 0.035], [-0.5, 0, -s * 0.5]); put(g, G.ball, mat("#1c1a22"), s * 0.07, 0.5, 0.11, 0.024); }
  },
  crown: (g, _d, _l, _w, c) => {
    put(g, G.box, mat("#7b2540"), 0, 0.09, 0, [0.44, 0.18, 0.44]);
    put(g, G.tube, mat(c, GOLD), 0, 0.27, 0, [0.21, 0.13, 0.21]);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * 0.19, z = Math.sin(a) * 0.19; put(g, G.cone, mat(c, GOLD), x, 0.42, z, [0.06, 0.2, 0.06]); put(g, G.ball, mat(["#ff5470", "#5fd3ff", "#7dff9a"][i % 3], { glow: 0.5 }), x, 0.54, z, 0.045); }
  },
  duck: (g, _d, _l, _w, c) => {
    const m = mat(c, { metal: 0.6, rough: 0.2 });
    put(g, G.ball, m, 0, 0.24, 0, [0.32, 0.23, 0.24]); put(g, G.ball, m, 0.2, 0.54, 0, 0.17); put(g, G.cone, m, -0.32, 0.36, 0, [0.09, 0.2, 0.11], [0, 0, 0.8]);
    put(g, G.box, mat("#ff8a3c"), 0.4, 0.51, 0, [0.16, 0.05, 0.15]);
    for (const s of [-1, 1]) put(g, G.ball, mat("#1c1a22"), 0.3, 0.6, s * 0.1, 0.03);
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
    const m = mat(c, { rough: 0.45 }), l = L / 2, w = W / 2;
    for (const [x, z] of [[-l + 0.2, w - 0.2], [l - 0.2, w - 0.2], [0, -w + 0.2]]) put(g, G.tube, m, x, 0.17, z, [0.07, 0.34, 0.07]);
    put(g, G.box, m, 0, 0.48, 0.1, [L, 0.28, W - 0.2]); put(g, G.tube, m, -l * 0.3, 0.48, -w + 0.42, [0.62, 0.28, 0.42]);
    put(g, G.box, m, -0.05, 0.92, -0.28, [L * 0.86, 0.04, W * 0.7], [0.75, 0, 0]); put(g, G.box, mat("#caa24a", GOLD), 0, 0.635, -0.1, [L * 0.8, 0.02, W * 0.5]);
    put(g, G.box, mat("#fbf8ef"), 0, 0.6, w - 0.12, [L * 0.86, 0.06, 0.22]);
    for (let i = 0; i < 12; i++) if (i % 7 !== 2 && i % 7 !== 6) put(g, G.box, mat("#17141c"), -L * 0.4 + i * L * 0.073, 0.645, w - 0.17, [0.05, 0.04, 0.12]);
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
    const m = mat(c, { rough: 0.7 });
    put(g, G.box, mat(shade(c, -0.18)), 0, 0.14, 0, [L, 0.28, W]); put(g, G.tube, m, 0, 0.62, 0, [0.3, 0.7, 0.24]); put(g, G.ball, m, 0, 1.13, 0, 0.21);
    // Pointing at something far away
    put(g, G.tube, m, 0.38, 0.92, 0.1, [0.075, 0.6, 0.075], [0, 0, -1.2]); put(g, G.tube, m, -0.28, 0.66, 0.05, [0.075, 0.5, 0.075], [0, 0, -0.4]); put(g, G.box, m, 0, 1.36, 0, [0.44, 0.09, 0.3]); put(g, G.box, m, 0, 1.03, 0.2, [0.3, 0.07, 0.08]);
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
  sofa: (g, d, L, W, c) => {
    const m = mat(c, { rough: 0.95 }), k = mat(shade(c, 0.07), { rough: 0.95 });
    put(g, G.box, m, 0, 0.24, 0, [L, 0.3, W]); put(g, G.box, m, 0, 0.55, -W / 2 + 0.12, [L, 0.55, 0.24]); for (const s of [-1, 1]) { put(g, G.box, m, s * (L / 2 - 0.13), 0.42, 0, [0.26, 0.42, W]); put(g, G.box, k, s * L * 0.2, 0.42, 0.08, [L * 0.38, 0.13, W * 0.7]); }
    void d;
  },
  cart: (g, _d, L, W, c) => {
    const m = mat(c, { metal: 0.5, rough: 0.3 });
    for (const y of [0.3, 0.68]) put(g, G.box, y > 0.5 ? mat("#fff7ec") : m, 0, y, 0, [L, 0.06, W]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { put(g, G.tube, m, x * (L / 2 - 0.08), 0.45, z * (W / 2 - 0.08), [0.035, 0.66, 0.035]); put(g, G.tube, mat("#2b2832"), x * (L / 2 - 0.08), 0.1, z * (W / 2 - 0.08), [0.1, 0.06, 0.1], [H, 0, 0]); }
    put(g, G.half, mat("#dfe5ee", GOLD), 0.32, 0.72, 0, 0.27); put(g, G.ball, mat("#dfe5ee", GOLD), 0.32, 1, 0, 0.05); put(g, G.tube, mat("#ff9db0"), -0.32, 0.8, 0.05, [0.22, 0.18, 0.22]); put(g, G.ball, mat("#e23b4e"), -0.32, 0.93, 0.05, 0.06); put(g, G.tube, mat("#9ad0ff"), -0.05, 0.78, -0.22, [0.07, 0.14, 0.07]);
  },
  safe: (g, _d, L, W, c) => {
    put(g, G.box, mat(c, { metal: 0.4, rough: 0.4 }), 0, 0.6, 0, [L, 1.1, W]); put(g, G.box, mat(shade(c, 0.1), { metal: 0.4, rough: 0.4 }), 0, 0.62, W / 2, [L - 0.22, 0.88, 0.08]);
    put(g, G.tube, mat("#d9dde6", GOLD), -0.12, 0.66, W / 2 + 0.07, [0.17, 0.07, 0.17], [H, 0, 0]); put(g, G.box, mat("#d9dde6", GOLD), 0.27, 0.62, W / 2 + 0.08, [0.07, 0.3, 0.07]); put(g, G.box, mat("#e8c34a", GOLD), 0, 1.16, 0, [L * 0.6, 0.03, W * 0.5]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.box, mat("#23202b"), x * (L / 2 - 0.12), 0.04, z * (W / 2 - 0.12), [0.16, 0.09, 0.16]);
  },
};
export function lootModel(d: LootDef): THREE.Group {
  const g = new THREE.Group();
  (DRAW[d.shape] ?? DRAW.bag)(g, d, d.long, d.wide, d.lootColor);
  return still(g);
}

/** An open car in the colour of a crew, 4 long and 2 wide. It looks along +x. Seats and the back are in `SEATS` and `BACK`. */
export const SEATS: [number, number][] = [[0.42, -0.42], [0.42, 0.42], [-0.32, 0]], BACK = { x: -1.2, y: 0.72 };
export function carModel(color: string): THREE.Group {
  const g = new THREE.Group(), body = mat(color, { rough: 0.3 }), dark = mat("#26232e"), chrome = mat("#dfe4ee", GOLD);
  put(g, G.box, body, 0, 0.42, 0, [3.9, 0.42, 1.76]); put(g, G.box, body, 1.35, 0.66, 0, [1.1, 0.2, 1.66]);
  put(g, G.box, dark, 0.15, 0.65, 0, [1.5, 0.06, 1.5]); put(g, G.box, dark, -1.25, 0.64, 0, [1.2, 0.05, 1.5]);
  for (const z of [-1, 1]) { put(g, G.box, body, -0.55, 0.78, z * 0.82, [2.7, 0.34, 0.12]); put(g, G.box, mat("#ffffff"), -0.3, 0.5, z * 0.885, [2.6, 0.09, 0.02]); }
  put(g, G.box, body, -1.92, 0.76, 0, [0.12, 0.3, 1.7]); put(g, G.box, body, -0.62, 0.86, 0, [0.12, 0.4, 1.6]);
  put(g, G.box, mat("#a9dcf2", { clear: 0.5, rough: 0.1 }), 0.84, 0.98, 0, [0.06, 0.46, 1.5], [0, 0, 0.35]);
  for (const [x, z] of SEATS.slice(0, 2)) put(g, G.box, mat("#5b4433", { rough: 0.9 }), x - 0.25, 0.86, z, [0.12, 0.4, 0.56]);
  for (const x of [-1.25, 1.25]) for (const z of [-1, 1]) { put(g, G.tube, mat("#1b1920", { rough: 0.9 }), x, 0.32, z * 0.86, [0.34, 0.24, 0.34], [H, 0, 0]); put(g, G.tube, chrome, x, 0.32, z * 0.98, [0.17, 0.03, 0.17], [H, 0, 0]); }
  put(g, G.box, chrome, 1.98, 0.34, 0, [0.1, 0.14, 1.72]); put(g, G.box, chrome, -2.02, 0.36, 0, [0.12, 0.14, 1.72]);
  for (const z of [-0.6, 0.6]) { put(g, G.ball, mat("#fff3c4", { glow: 1.6 }), 1.95, 0.57, z, [0.07, 0.13, 0.16]); put(g, G.box, mat("#ff3b3b", { glow: 0.9 }), -1.99, 0.62, z, [0.05, 0.12, 0.26]); }
  return still(g);
}

export function coneModel(): THREE.Group {
  const g = new THREE.Group();
  put(g, G.box, mat("#ff7a2a"), 0, 0.03, 0, [0.42, 0.06, 0.42]); put(g, G.cone, mat("#ff7a2a"), 0, 0.32, 0, [0.16, 0.56, 0.16]); put(g, G.tube, mat("#ffffff"), 0, 0.3, 0, [0.105, 0.1, 0.105]);
  return still(g);
}
export function binModel(): THREE.Group {
  const g = new THREE.Group(), m = mat("#2f8f6b"), k = mat("#1f6b50");
  put(g, G.box, m, 0, 0.42, 0, [0.6, 0.72, 0.6]); put(g, G.box, k, 0, 0.82, 0, [0.72, 0.1, 0.72]); put(g, G.box, k, -0.36, 0.76, 0, [0.12, 0.09, 0.5]); put(g, G.box, mat("#f4f7f2"), 0.06, 0.88, 0, [0.26, 0.02, 0.26], [0, 0.78, 0]);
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
