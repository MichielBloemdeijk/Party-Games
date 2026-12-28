import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ball, bead, block as cut, box, can, cone, dome, gemShape, glow, hoop, bones, keg, shell as spiral, join, many, melt, mesh, moves, simple, slab, some, type Lit, type Look, type Rig, type Three } from "./shapes.ts";
import { plain } from "../bake.ts";

// Rounding costs nine times the triangles.
const soft = simple ? box : new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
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
  mesh(body, ball, coat, [-0.02, 0.42, 0], [0.29, 0.36, 0.32]);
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
  const other = new THREE.Group(), bag = new THREE.Group(); body.add(other, bag);
  other.position.set(0.0, 0.52, -0.28); mesh(other, ball, coat, [0.13, -0.02, 0], [0.19, 0.09, 0.06]);
  // A net with what it caught
  bag.position.set(-0.3, 0.42, 0); mesh(bag, ball, "#5f8fa8", [0, 0, 0], [0.16, 0.2, 0.2], { roughness: 0.9 }); mesh(bag, hoop, "#a97c50", [-0.01, 0.17, 0], [0.1, 0.12, 0.12]); mesh(bag, ball, "#fffafd", [-0.02, 0.21, 0.05], [0.06, 0.06, 0.06], { roughness: 0.15 }); mesh(bag, cone, "#ff7a4d", [-0.02, 0.27, -0.05], [0.09, 0.16, 0.03], {}, [0, 0, Math.PI]);
  // Goggles with a lamp, because it is dark under the ice
  mesh(body, hoop, "#2c3b52", [0.02, 0.93, 0], [0.215, 0.18, 0.22], { roughness: 0.5 }); mesh(body, can, "#cfd8e4", [0.24, 0.98, 0], [0.075, 0.08, 0.075], { metalness: 0.7, roughness: 0.3 }, [0, 0, -Math.PI / 2]); mesh(body, can, "#fff0c8", [0.29, 0.98, 0], [0.058, 0.02, 0.058], glow("#ffe0a0", 3), [0, 0, -Math.PI / 2]);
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
    body, arm, feet, pick, sword, bow, other, bag, sway: 0.17, hop: 0.04,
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
  cut: { sharp: 0.15, ledge: 0.035, layers: 0.35, rough: 0.45, worn: "#ffffff" },
  ore: { iron: [0, 0], gem: [0.25, 0.7], wood: [0, 0], chest: [0, 0], stone: [0.75, 0.1] },
  shapes: {
    keg: () => many(keg), spiral: () => many(spiral), bones: () => many(bones),
    ice: () => many((g) => { for (const [x, z, h, w, a, b] of [[0, 0, 0.95, 0.34, 0.05, 0.05], [0.26, 0.1, 0.62, 0.25, 0.2, -0.4], [-0.25, 0.08, 0.7, 0.27, 0.1, 0.35], [0.02, -0.26, 0.6, 0.24, -0.4, 0]]) mesh(g, cut, "#ffffff", [x, h * 0.35, z], [w, h, w], { roughness: 0.06, metalness: 0.15, emissive: "#ffffff", emissiveIntensity: 0.12 }, [a, x * 5 + z * 3, b]); }),
    sticks: () => many((g) => { mesh(g, stick, "#ffffff", [0, 0, 0], [1, 1, 1], { vertexColors: true, roughness: 0.95 }); }),
    fish: () => many((g) => { mesh(g, fish, "#ffffff", [0, 0, 0], [1, 1, 1], { vertexColors: true, roughness: 0.3 }); }),
    shells: () => many((g) => { mesh(g, shell, "#ffffff", [0, 0, 0], [1, 1, 1], { vertexColors: true, roughness: 0.25 }); mesh(g, ball, "#fffafd", [0, 0.23, 0.06], [0.16, 0.16, 0.16], { roughness: 0.1, ...glow("#ffb8e4", 0.9) }); }),
    chests: () => many((g) => { mesh(g, chest, "#ffffff", [0, 0, 0], [0.92, 0.9, 0.92], { vertexColors: true, roughness: 0.55 }); }),
  },
  block({ i, x, y, high, kind, color, open, shade }, put) {
    const r = (n: number) => some(i * 3 + n), white = shade("#ffffff", 1).clone(), side = (n: number, out: number): [number, number] => [x + [out, 0, -out, 0][n], y + [0, out, 0, -out][n]];
    if (kind === "wood") {
      for (let n = 0; n < 4; n++) put("sticks", shade(color).offsetHSL(0, -0.08, (r(n) - 0.4) * 0.16), x + (n - 1.5) * 0.14, high * (0.72 + n * 0.1), y + (n % 2 ? 0.1 : -0.12), 1.1, 1.05, 1.1, 0, (n % 2 ? 0.75 : -0.7) + r(n) * 0.5, Math.PI / 2 + (r(n + 4) - 0.5) * 0.3);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.46); put("sticks", shade(color), a, high * 0.45, b, 1, 0.8, 1, (r(n) - 0.5) * 0.8, 0, Math.PI / 2 - 0.3, ); }
    } else if (kind === "stone") {
      put("ice", shade(color), x, high * 0.82, y, 0.9, 0.62, 0.9, 0, r(1) * 6);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.38); put("ice", shade(color), a, high * 0.12, b, 0.62, 0.72, 0.62, 0, r(n) * 6); }
    } else if (kind === "iron") {
      for (let n = 0; n < 2; n++) put("fish", shade(color), x + (r(n) - 0.5) * 0.12, high + 0.02, y - 0.2 + n * 0.42, 1.05, 1.05, 1.3, n ? -1.1 : -1.3, (r(n + 2) - 0.5) * 0.7 + (n ? Math.PI : 0), 0);
      if (open[1]) put("fish", shade(color), x, high * 0.5, y + 0.47, 1, 1, 1.2, 0, r(3) > 0.5 ? 0.2 : Math.PI - 0.2, 0.2);
      for (const n of [0, 2]) if (open[n]) { const [a, b] = side(n, 0.47); put("fish", shade(color), a, high * 0.5, b, 1, 1, 1.2, 0, Math.PI / 2 + 0.2, 0.2); }
    } else if (kind === "gem") put("shells", white, x, high - 0.12, y + 0.06, 1.25, 1.25, 1.25, 0, (r(1) - 0.5) * 0.7, 0);
    else if (kind === "chest") put("chests", white, x, high * 0.62, y, 1, 1, 1, 0, (r(1) - 0.5) * 0.3, 0);
    else if (kind === "keg") put("keg", white, x, 0.02, y, 1.02, 1.02, 1.02, 0, some(i) * 6);
    else if (kind === "dirt") put(some(i) > 0.5 ? "spiral" : "bones", shade("#e9f3fa", 0.8), x, high, y, 1, 0.8, 1, 0, some(i + 40) * 6, 0);
  },
  shine: { keg: { color: "#ff5a30", r: 2.1, power: 0.55, flicker: 0.12 }, gem: { color: "#ff9ad8", r: 2.6, power: 1, flicker: 0.1 }, chest: { color: "#ffc04a", r: 1.6, power: 0.6 }, stone: { color: "#5fcdf7", r: 1.4, power: 0.28 } },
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
      const egg = moves(new THREE.Group());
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
  lights: { forge: { color: "#ffa24a", r: 6, power: 2, flicker: 0.12, dy: 0.7 }, core: { r: 5.6, power: 1.3, flicker: 0.05, dx: 0.5, dy: 0.5 }, turret: { r: 1.4, power: 0.2 } },
  wall(g, n) {
    // A glacier: big blue blocks that lean on each other, with snow on top and light deep inside.
    let r = n * 7 + 2;
    for (let k = 0; k < 7; k++) { const z = -0.85 + k * 0.28, h = 1.7 + some(r++) * 0.75, c = new THREE.Color("#7cc6ea").offsetHSL((some(r++) - 0.5) * 0.03, 0, (some(r++) - 0.5) * 0.12); const at = (some(r++) - 0.5) * 0.3, wide = 1.62 + some(r++) * 0.2; for (const s of [-1, 1]) for (const up of [0.25, 0.75]) mesh(g, cut, `#${c.getHexString()}`, [at + s * wide / 4, h * up, z], [wide / 2, h / 2, 0.42], { roughness: 0.1, metalness: 0.1, emissive: "#1d6fa8", emissiveIntensity: 0.18 }, [(some(r++) - 0.5) * 0.1, (some(r++) - 0.5) * 0.24, (some(r++) - 0.5) * 0.12]); for (const s of [-1, 1]) mesh(g, slab, "#ffffff", [s * 0.38, h + 0.05, z], [0.78, 0.2, 0.44], { roughness: 1 }); }
    mesh(g, slab, "#f2f9ff", [0, 0.06, 0], [2.1, 0.24, 2.1], { roughness: 1 });
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) mesh(g, cone, "#c8f0ff", [s * 0.88, 1.5 - some(r) * 0.3, -0.8 + k * 0.4], [0.055, 0.35 + some(r++) * 0.35, 0.055], { roughness: 0.05, ...glow("#58c4f2", 0.4) }, [Math.PI, 0, 0]);
    if (n % 2 === 0) for (const s of [-1, 1]) { mesh(g, can, "#7a5636", [s * 1.08, 0.7, 0], [0.04, 1.4, 0.04]); mesh(g, slab, "#2c3b52", [s * 1.08, 1.4, 0], [0.24, 0.05, 0.24]); mesh(g, cut, "#ffe0a0", [s * 1.08, 1.25, 0], [0.16, 0.22, 0.16], glow("#ffb648", 2.6)); }
  },
  wallLight: { color: "#ffc27a", r: 4.4, power: 1.2, flicker: 0.08 },
  decor: {
    frame(g) { for (const s of [-1, 1]) { mesh(g, stick, "#a97c50", [0, 0.6, s * 0.45], [1.1, 1.25, 1.1], { vertexColors: true }); mesh(g, slab, "#f4faff", [0, 0.06, s * 0.45], [0.4, 0.18, 0.3], { roughness: 1 }); } mesh(g, stick, "#b98d62", [0, 1.2, 0], [1, 1.3, 1], { vertexColors: true }, [Math.PI / 2, 0, 0]); for (let k = 0; k < 6; k++) mesh(g, cone, "#c8f0ff", [0, 1.02 - (k % 2) * 0.05, -0.4 + k * 0.15], [0.035, 0.2 + (k % 3) * 0.06, 0.035], { roughness: 0.05, ...glow("#58c4f2", 0.4) }, [Math.PI, 0, 0]); mesh(g, cut, "#ffe0a0", [0.13, 0.95, 0.24], [0.13, 0.17, 0.13], glow("#ffb648", 2.8)); mesh(g, slab, "#2c3b52", [0.13, 1.06, 0.24], [0.18, 0.05, 0.18]); },
    lamp: { color: "#ffbd6a", r: 4, power: 1, flicker: 0.05, dx: 0.13, dy: 0.2, up: 1 },
    plant(g) { for (const [x, z, h, a] of [[0, 0, 0.5, 0], [0.13, 0.08, 0.34, -0.35], [-0.12, 0.06, 0.38, 0.3], [0.03, -0.13, 0.26, 0.1]]) mesh(g, gemShape, "#bff0ff", [x, h * 0.42, z], [0.075, h * 0.6, 0.075], { roughness: 0.04, ...glow("#3fb8ef", 0.8) }, [0, a, a]); },
    plantLight: { color: "#5fd0ff", r: 1.5, power: 0.5 },
    stone(g) { mesh(g, slab, "#ffffff", [0, 0.07, 0], [0.32, 0.2, 0.28], { roughness: 1 }, [0, 0.5, 0]); mesh(g, slab, "#ffffff", [0.22, 0.05, 0.1], [0.18, 0.13, 0.16], { roughness: 1 }, [0, 0.2, 0]); },
  },
  floor: { second: "#6fa4c0", stones: 0.2, wet: 1, kind: "ice" },
  /** The sea, with a few floes. */
  around(w, h) {
    const g = new THREE.Group();
    mesh(g, box, "#14506e", [w / 2, -1.2, h / 2], [w + 80, 0.2, h + 80], { roughness: 0.4 }).castShadow = false;
    mesh(g, box, "#9cc9e2", [w / 2, -0.6, h / 2], [w - 0.02, 1.1, h - 0.02]);
    for (let n = 0; n < (simple ? 8 : 40); n++) {
      const side = n % 4, along = some(n) * 1.3 - 0.15, off = 2 + some(n + 50) * 12, s = 0.5 + some(n + 9) * 1.3;
      mesh(g, soft, "#e6f3fb", [side < 2 ? along * w : side === 2 ? -off : w + off, -1.05, side > 1 ? along * h : side ? h + off : -off], [s * 1.5, 0.3, s], {}, [0, some(n + 3) * 6, 0]);
    }
    // One draw instead of forty, and no shadow: nobody walks there.
    melt(g, plain()); g.traverse((o) => { o.castShadow = false; });
    return g;
  },
};
