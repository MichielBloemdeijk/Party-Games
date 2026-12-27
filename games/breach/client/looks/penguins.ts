import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { software, solid } from "../../../../core/client/device.ts";
import { ball, bead, box, can, cone, dome, glow, hoop, join, mesh, some, type Lit, type Look, type Rig, type Three } from "./shapes.ts";

// Rounding costs nine times the triangles.
const soft = software ? box : new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
/** Nibbled by the sea: thinner at one end, with the stump of a branch. */
const stick = join([new THREE.CylinderGeometry(0.7, 1, 1, 7), "#ffffff", [0, 0, 0], [0.13, 1, 0.13]], [can, "#ffffff", [0.13, 0.12, 0], [0.045, 0.26, 0.045], [0, 0, -0.9]], [can, "#ffe9c8", [0, 0.5, 0], [0.085, 0.015, 0.085]], [can, "#ffe9c8", [0, -0.5, 0], [0.12, 0.015, 0.12]]);
/** Looks along +x. White is for the colour of the scales. */
const fishShape = (belly: string, bill = 0) => join(
  [bead, "#ffffff", [0, 0, 0], [0.4, 0.17, 0.13]], [bead, belly, [0.03, -0.05, 0], [0.33, 0.13, 0.125]],
  [cone, "#ffffff", [-0.45, 0.09, 0], [0.1, 0.26, 0.035], [0, 0, 0.75]], [cone, "#ffffff", [-0.45, -0.09, 0], [0.1, 0.26, 0.035], [0, 0, 2.4]],
  [cone, "#d0d0d0", [-0.02, 0.17, 0], [0.13, 0.16, 0.025], [0, 0, 0.5]],
  ...[-1, 1].flatMap((s): Parameters<typeof join> => [[bead, "#ffffff", [0.26, 0.05, s * 0.085], [0.05, 0.05, 0.03]], [bead, "#10131c", [0.275, 0.05, s * 0.105], [0.028, 0.03, 0.02]]]),
  ...(bill ? [[cone, "#e8eef5", [0.36 + bill / 2, 0.01, 0], [0.045, bill, 0.03], [0, 0, -Math.PI / 2]] as Parameters<typeof join>[0]] : []),
);
const fish = fishShape("#ffe3d6"), swordfish = fishShape("#eaf4ff", 0.42);
/** An open shell with a pearl in it, facing the camera. */
const shell = join(
  [dome, "#e06aa8", [0, 0.1, 0.03], [0.36, 0.13, 0.3], [Math.PI, 0, 0]], [can, "#ffd3ea", [0, 0.1, 0.03], [0.33, 0.02, 0.27]],
  ...[-2, -1, 0, 1, 2].map((n): Parameters<typeof join>[0] => [bead, n % 2 ? "#ff9fd2" : "#f27fbd", [n * 0.105, 0.32 - Math.abs(n) * 0.035, -0.24], [0.085, 0.27 - Math.abs(n) * 0.03, 0.05], [-0.35, 0, -n * 0.28]]),
  [bead, "#fffafd", [0, 0.23, 0.06], [0.15, 0.15, 0.15]],
);
const chest = join(
  [box, "#8a5228", [0, 0.25, 0], [0.86, 0.5, 0.62]], [can, "#a2632f", [0, 0.5, 0], [0.31, 0.86, 0.25], [0, 0, Math.PI / 2]],
  ...[-0.3, 0.3].flatMap((x): Parameters<typeof join> => [[box, "#ffcf4a", [x, 0.25, 0], [0.09, 0.52, 0.65]], [can, "#ffcf4a", [x, 0.5, 0], [0.33, 0.09, 0.27], [0, 0, Math.PI / 2]]]),
  [box, "#ffcf4a", [0, 0.5, 0], [0.9, 0.06, 0.66]], [box, "#fff0b0", [0, 0.44, 0.33], [0.16, 0.2, 0.05]], [box, "#3a2210", [0, 0.42, 0.36], [0.04, 0.09, 0.02]],
);

const DARK = "#1f2533", BEAK = "#ff9d2e";
/** By level: made of driftwood, ice and pearl. */
const PICK = ["#a97c50", "#c9b08e", "#5fcdf7", "#ff8fd0"], SLING = ["#a97c50", "#a97c50", "#ff7a4d", "#ff8fd0"], ARMOUR = ["#ffffff", "#86dcff", "#ff8d5e", "#ff9fd8"];

function character(coat: string, own: string): Rig {
  const body = new THREE.Group(), arm = new THREE.Group(), pick = new THREE.Group(), sword = new THREE.Group(), bow = new THREE.Group(), feet: THREE.Mesh[] = [], plates: Lit[] = [], pearls: Lit[] = [], crest: Lit[] = [];
  const back = mesh(body, ball, coat, [-0.02, 0.42, 0], [0.29, 0.36, 0.32]);
  mesh(body, ball, "#f8fbff", [0.07, 0.37, 0], [0.245, 0.3, 0.26]);
  mesh(body, ball, DARK, [0.02, 0.83, 0], [0.205, 0.2, 0.21]);
  mesh(body, cone, BEAK, [0.27, 0.79, 0], [0.075, 0.2, 0.09], {}, [0, 0, -Math.PI / 2]);
  mesh(body, hoop, own, [0.02, 0.66, 0], [0.19, 0.24, 0.2]);
  for (const s of [-1, 1]) {
    mesh(body, ball, "#ffffff", [0.13, 0.85, s * 0.1], [0.1, 0.11, 0.09]);
    mesh(body, ball, "#0b0d14", [0.215, 0.87, s * 0.1], [0.03, 0.045, 0.035]);
    feet.push(mesh(body, ball, BEAK, [0.04, 0.07, s * 0.14], [0.17, 0.05, 0.11]));
    crest.push(mesh(body, cone, "#ffe04a", [-0.05, 1.01, s * 0.19], [0.05, 0.3, 0.04], {}, [s * 1.1, 0, 0.7]));
    plates.push(mesh(body, ball, "#ffffff", [-0.01, 0.6, s * 0.25], [0.17, 0.1, 0.13], { roughness: 0.3 }));
  }
  // A woolly hat in the colour of the colony
  mesh(body, dome, coat, [0.0, 0.89, 0], [0.225, 0.22, 0.23]);
  mesh(body, ball, "#ffffff", [-0.02, 1.13, 0], [0.075, 0.075, 0.075]);
  plates.push(mesh(body, hoop, "#ffffff", [0, 0.9, 0], [0.185, 0.2, 0.19], { roughness: 0.3 }), mesh(body, hoop, "#ffffff", [0.01, 0.36, 0], [0.27, 0.42, 0.285], { roughness: 0.3 }));
  for (const a of [-0.8, 0, 0.8]) pearls.push(mesh(body, ball, "#fffafd", [0.01 + Math.cos(a) * 0.33, 0.37, Math.sin(a) * 0.34], [0.05, 0.05, 0.05], { roughness: 0.15 }));
  mesh(body, ball, coat, [-0.02, 0.44, -0.33], [0.1, 0.24, 0.055], {}, [0.45, 0, 0]);
  arm.position.set(0.02, 0.52, 0.29);
  mesh(arm, ball, coat, [0.11, -0.02, 0], [0.18, 0.09, 0.06]);
  for (const tool of [pick, sword]) { tool.position.set(0.24, 0, 0); arm.add(tool); }
  mesh(pick, can, "#8d6a48", [0, 0.16, 0], [0.028, 0.5, 0.028]);
  const heads = [-1, 1].map((s) => mesh(pick, cone, "#ffffff", [s * 0.13, 0.39, 0], [0.06, 0.28, 0.05], { roughness: 0.25 }, [0, 0, -s * 1.75]));
  // Held by the tail
  const catches = ([[fish, "#aab7c6", 0.62], [fish, "#ff7a4d", 0.92], [swordfish, "#a9bcf2", 1.05]] as const).map(([geo, color, size]) => mesh(sword, geo, color, [0.02, 0.42 * size, 0], [size, size, size * 1.15], { vertexColors: true, roughness: 0.35 }, [0, 0, Math.PI / 2 - 0.12]));
  const wood = mesh(bow, can, "#ffffff", [0, -0.12, 0], [0.032, 0.26, 0.032]), prongs = [-1, 1].map((s) => mesh(bow, can, "#ffffff", [s * 0.09, 0.1, 0], [0.03, 0.26, 0.03], {}, [0, 0, -s * 0.6]));
  mesh(bow, box, "#3a2a2a", [0, 0.2, 0.02], [0.32, 0.03, 0.02]);
  bow.position.set(-0.33, 0.55, 0);
  bow.rotation.set(0, Math.PI / 2, 0.5);
  return {
    body, arm, feet, pick, sword, bow, coat: back, sway: 0.17, hop: 0.04,
    wear(p) {
      for (const h of heads) h.material.color.set(PICK[p.pick]);
      catches.forEach((c, n) => { c.visible = n === Math.max(1, p.sword) - 1; });
      for (const w of [wood, ...prongs]) w.material.color.set(SLING[p.bow]);
      for (const a of plates) { a.visible = p.armour > 0; a.material.color.set(ARMOUR[p.armour]); }
      for (const c of crest) c.visible = p.armour > 1;
      for (const c of pearls) c.visible = p.armour > 2;
    },
  };
}

export const penguins: Look = {
  shapes: {
    snow: { geo: soft, material: () => solid({ roughness: 0.95 }) },
    glacier: { geo: box, material: () => solid({ roughness: 0.18, emissive: "#1b5f92", emissiveIntensity: 0.35 }) },
    ice: { geo: soft, material: () => solid({ roughness: 0.08, emissive: "#0f6fae", emissiveIntensity: 0.35 }) },
    sticks: { geo: stick, material: () => solid({ vertexColors: true, roughness: 0.95 }) },
    fish: { geo: fish, material: () => solid({ vertexColors: true, roughness: 0.35 }) },
    shells: { geo: shell, material: () => solid({ vertexColors: true, roughness: 0.3 }) },
    chests: { geo: chest, material: () => solid({ vertexColors: true, roughness: 0.6 }) },
  },
  whole: [],
  block({ i, x, y, high, kind, rock, color, shade }, put) {
    const r = (n: number) => some(i * 3 + n), snow = (much: number) => put("snow", rock, x, high * much / 2, y, 1.06, high * much, 1.06), white = shade("#ffffff").clone();
    if (kind === "wall") { put("glacier", rock, x, high / 2, y, 1, high, 1); put("snow", shade("#ffffff", 1), x, high, y, 1.04, 0.16, 1.04); }
    else if (kind === "wood") {
      snow(0.4);
      for (let n = 0; n < 4; n++) put("sticks", shade(color).offsetHSL(0, -0.08, (r(n) - 0.4) * 0.16), x + (n - 1.5) * 0.12, high * (0.45 + n * 0.14), y + (n % 2 ? 0.1 : -0.12), 1, 0.98, 1, 0, (n % 2 ? 0.75 : -0.7) + r(n) * 0.5, Math.PI / 2 + (r(n + 4) - 0.5) * 0.3);
    } else if (kind === "stone") {
      const s = 0.5, up = high / 0.95;
      for (let n = 0; n < 4; n++) put("ice", shade(color).offsetHSL(0, 0, (r(n) - 0.5) * 0.12), x - 0.25 + (n % 2) * 0.5, 0.23 * up, y - 0.25 + (n >> 1) * 0.5, s, s * up * 0.95, s, 0, (r(n) - 0.5) * 0.5, 0);
      for (let n = 0; n < (software ? 1 : 3); n++) put("ice", shade(color).offsetHSL(0, 0, 0.05 + r(n + 5) * 0.1), x + Math.cos(n * 2.1 + r(9) * 6) * 0.23, 0.66 * up, y + Math.sin(n * 2.1 + r(9) * 6) * 0.23, 0.42, 0.42 * up, 0.42, (r(n + 6) - 0.5) * 0.7, r(n + 7) * 3, (r(n + 8) - 0.5) * 0.7);
    } else if (kind === "iron") {
      snow(0.82);
      for (let n = 0; n < 2; n++) put("fish", shade(color), x + (r(n) - 0.5) * 0.12, high * 0.82 + 0.07, y - 0.2 + n * 0.42, 1, 1, 1.15, n ? -1.1 : -1.3, (r(n + 2) - 0.5) * 0.7 + (n ? Math.PI : 0), 0);
    } else if (kind === "gem") { snow(0.75); put("shells", white, x, high * 0.75 - 0.02, y + 0.06, 1.15, 1.15, 1.15, 0, (r(1) - 0.5) * 0.7, 0); }
    else if (kind === "chest") put("chests", white, x, 0, y, 1, high / 0.85, 1, 0, (r(1) - 0.5) * 0.3, 0);
    else put("snow", rock, x, high / 2, y, 1.06, high, 1.06);
  },
  character,
  furnish(what, g, color, i) {
    const wood = "#a97c50", stickAt = (at: Three, size: Three, turn: Three) => mesh(g, stick, wood, at, size, { vertexColors: true }, turn);
    if (what === "barricade") {
      for (const x of [-0.42, 0.42]) stickAt([x, 0.42, 0], [1.1, 0.95, 1.1], [0, some(i + x) * 6, 0]);
      for (let n = 0; n < 3; n++) stickAt([0, 0.2 + n * 0.23, (n - 1) * 0.08], [0.85, 1, 0.85], [0, (n - 1) * 0.12, Math.PI / 2 + (some(i + n) - 0.5) * 0.25]);
      // A flag of the colony hangs over it
      mesh(g, box, color, [0, 0.52, 0.17], [0.58, 0.42, 0.03], {}, [-0.12, 0, 0]);
      mesh(g, box, color, [0, 0.75, 0.02], [0.58, 0.04, 0.34]);
    } else if (what === "spikes") {
      mesh(g, can, color, [0, 0.02, 0], [0.47, 0.03, 0.47]);
      for (let n = 0; n < 8; n++) { const a = n * 0.9, d = n ? 0.3 : 0, up = n ? 0.26 + some(i + n) * 0.16 : 0.5; mesh(g, cone, "#a5e6ff", [Math.cos(a) * d, up / 2, Math.sin(a) * d], [0.075, up, 0.075], { roughness: 0.1, ...glow("#2a8fc8", 0.35) }, [Math.sin(a) * d * 0.7, 0, -Math.cos(a) * d * 0.7]); }
    } else if (what === "turret") {
      // Snowman
      mesh(g, ball, "#ffffff", [0, 0.28, 0], [0.4, 0.34, 0.4]);
      mesh(g, ball, "#ffffff", [0, 0.76, 0], [0.27, 0.26, 0.27]);
      mesh(g, hoop, color, [0, 0.57, 0], [0.25, 0.42, 0.25]);
      mesh(g, box, color, [0.14, 0.42, 0.33], [0.13, 0.32, 0.05], {}, [-0.25, 0, 0.15]);
      mesh(g, cone, "#ff8a2a", [0, 0.75, 0.36], [0.05, 0.26, 0.05], {}, [Math.PI / 2, 0, 0]);
      for (const s of [-1, 1]) { mesh(g, ball, "#14161f", [s * 0.1, 0.84, 0.23], [0.04, 0.04, 0.03]); mesh(g, can, "#7a5636", [s * 0.45, 0.55, 0.06], [0.03, 0.42, 0.03], {}, [0, 0, -s * 1]); mesh(g, ball, "#ffffff", [s * 0.63, 0.7, 0.06], [0.12, 0.12, 0.12]); }
      mesh(g, can, color, [0, 0.98, 0], [0.31, 0.04, 0.31]);
      mesh(g, can, color, [0, 1.1, 0], [0.2, 0.24, 0.2]);
    } else if (what === "forge") {
      // Igloo
      mesh(g, dome, "#eef7fd", [0, 0, -0.06], [0.56, 0.78, 0.54]);
      for (const [up, r] of [[0.2, 0.555], [0.42, 0.485], [0.62, 0.35]]) mesh(g, hoop, "#a9cbe0", [0, up, -0.06], [r * 0.97, 0.05, r * 0.94]);
      mesh(g, can, "#dcebf5", [0, 0.2, 0.36], [0.27, 0.34, 0.27], {}, [Math.PI / 2, 0, 0]);
      mesh(g, can, "#ffb04a", [0, 0.19, 0.525], [0.2, 0.02, 0.2], glow("#ff8a1a", 1.5), [Math.PI / 2, 0, 0]);
      mesh(g, can, "#7a5636", [0, 0.98, -0.06], [0.025, 0.5, 0.025]);
      mesh(g, box, color, [0.2, 1.1, -0.06], [0.38, 0.24, 0.03]);
    } else {
      // The egg of the colony, on a nest
      mesh(g, can, "#dfeaf2", [0.5, 0.06, 0.5], [0.98, 0.12, 0.98]);
      for (let n = 0; n < 12; n++) { const a = n * Math.PI / 6; stickAt([0.5 + Math.cos(a) * 0.68, 0.2 + (n % 2) * 0.09, 0.5 + Math.sin(a) * 0.68], [0.9, 0.62, 0.9], [Math.PI / 2, 0, a + (n % 2 ? 0.25 : -0.2)]); }
      const egg = new THREE.Group();
      egg.position.set(0.5, 0.86, 0.5);
      g.add(egg);
      mesh(egg, ball, color, [0, 0, 0], [0.54, 0.62, 0.54], { roughness: 0.3, ...glow(color, 0.35) });
      mesh(egg, dome, color, [0, 0, 0], [0.54, 0.84, 0.54], { roughness: 0.3, ...glow(color, 0.35) });
      for (let n = 0; n < 9; n++) { const a = n * 2.4, up = -0.3 + n * 0.11, d = Math.sqrt(Math.max(0, 1 - (up / (up > 0 ? 0.84 : 0.62)) ** 2)) * 0.53; mesh(egg, ball, "#ffffff", [Math.cos(a) * d, up, Math.sin(a) * d], [0.1, 0.1, 0.1]); }
      return (now) => { egg.rotation.set(Math.sin(now * 2.2) * 0.05, now * 0.4, Math.cos(now * 1.7) * 0.05); };
    }
  },
  arrow(g, color) { mesh(g, ball, "#ffffff", [0.05, 0, 0], [0.13, 0.13, 0.13], glow("#9fd8f5", 0.4)); mesh(g, ball, color, [-0.13, 0, 0], [0.1, 0.09, 0.09], glow(color, 0.5)); mesh(g, ball, color, [-0.28, 0, 0], [0.07, 0.05, 0.05], glow(color, 0.5)); },
  bomb(g) {
    mesh(g, ball, "#ffc52e", [0, 0, 0], [0.2, 0.19, 0.2], glow("#a85a00", 0.3));
    mesh(g, ball, "#fff6df", [0, -0.05, 0], [0.18, 0.16, 0.18]);
    for (let n = 0; n < 14; n++) { const up = 1 - (n + 0.5) / 7, a = n * 2.4, d = Math.sqrt(1 - up * up); mesh(g, cone, "#e08a1a", [Math.cos(a) * d * 0.22, up * 0.21, Math.sin(a) * d * 0.22], [0.025, 0.1, 0.025], {}, [0, -a, -Math.acos(up)]).rotation.order = "YXZ"; }
    for (const s of [-1, 1]) { mesh(g, ball, "#ffffff", [s * 0.09, 0.08, 0.16], [0.06, 0.06, 0.04]); mesh(g, ball, "#10131c", [s * 0.09, 0.08, 0.195], [0.03, 0.035, 0.02]); }
  },
  grain: 16,
  floor(g, w, h, P) {
    const W = w * P, H = h * P, any = Math.random;
    // Drifts of snow under clear ice, and cracks in it
    for (let i = 0; i < w * h / 3; i++) { g.fillStyle = i % 3 ? "#ffffff0b" : "#00203014"; g.beginPath(); g.ellipse(any() * W, any() * H, P * (0.4 + any() * 1.6), P * (0.2 + any() * 0.6), any() * 3, 0, 7); g.fill(); }
    g.lineCap = "round";
    for (let i = 0; i < w * h / 9; i++) {
      let x = any() * W, y = any() * H, a = any() * 7;
      g.strokeStyle = i % 2 ? "#cfeeff38" : "#cfeeff1c"; g.lineWidth = 1 + any();
      g.beginPath(); g.moveTo(x, y);
      for (let n = 0; n < 4; n++) { a += (any() - 0.5) * 1.3; x += Math.cos(a) * P * 0.7; y += Math.sin(a) * P * 0.7; g.lineTo(x, y); }
      g.stroke();
    }
  },
  /** The sea, with a few floes. */
  around(w, h) {
    const g = new THREE.Group();
    mesh(g, box, "#14506e", [w / 2, -1.2, h / 2], [w + 80, 0.2, h + 80], { roughness: 0.4 }).castShadow = false;
    mesh(g, box, "#9cc9e2", [w / 2, -0.6, h / 2], [w - 0.02, 1.1, h - 0.02]);
    for (let n = 0; n < (software ? 8 : 40); n++) {
      const side = n % 4, along = some(n) * 1.3 - 0.15, off = 2 + some(n + 50) * 12, s = 0.5 + some(n + 9) * 1.3;
      mesh(g, soft, "#e6f3fb", [side < 2 ? along * w : side === 2 ? -off : w + off, -1.05, side > 1 ? along * h : side ? h + off : -off], [s * 1.5, 0.3, s], {}, [0, some(n + 3) * 6, 0]);
    }
    return g;
  },
};
