import * as THREE from "three";
import { ball, block as cut, box, can, cone, dome, glow, hoop, bones, keg, shell as spiral, join, many, mesh, moves, slab, some, type Lit, type Look, type Rig } from "./shapes.ts";

const chunk = new THREE.IcosahedronGeometry(1, 0), prism = new THREE.CylinderGeometry(0.8, 1, 1, 6), tip = new THREE.ConeGeometry(0.8, 1, 6);
const crystal = join([prism, "#ffffff", [0, 0.3, 0], [0.12, 0.6, 0.12]], [tip, "#ffffff", [0, 0.7, 0], [0.12, 0.2, 0.12]]);
/** A piece of pipe along x with a rim on both ends, and dark inside. */
const pipe = join([can, "#ffffff", [0, 0, 0], [0.13, 0.86, 0.13], [0, 0, Math.PI / 2]], ...[-1, 1].flatMap((s): Parameters<typeof join> => [[can, "#dfe5ee", [s * 0.42, 0, 0], [0.175, 0.08, 0.175], [0, 0, Math.PI / 2]], [can, "#17141d", [s * 0.462, 0, 0], [0.11, 0.01, 0.11], [0, 0, Math.PI / 2]]]));
const gear = join([can, "#ffffff", [0, 0, 0], [0.2, 0.09, 0.2]], [can, "#17141d", [0, 0.01, 0], [0.08, 0.09, 0.08]], ...Array.from({ length: 8 }, (_, n): Parameters<typeof join>[0] => [box, "#ffffff", [Math.cos(n * Math.PI / 4) * 0.22, 0, Math.sin(n * Math.PI / 4) * 0.22], [0.09, 0.085, 0.09], [0, -n * Math.PI / 4, 0]]));
const crate = join(
  [box, "#ffffff", [0, 0.4, 0], [0.84, 0.74, 0.84]], ...[-1, 1].flatMap((x) => [-1, 1].map((z): Parameters<typeof join>[0] => [box, "#ff9a2e", [x * 0.4, 0.4, z * 0.4], [0.14, 0.82, 0.14]])),
  [box, "#2b6bd8", [0, 0.79, 0], [0.5, 0.03, 0.16]], [box, "#2b6bd8", [0, 0.79, 0], [0.16, 0.031, 0.5]], [box, "#2b6bd8", [0, 0.42, 0.43], [0.4, 0.13, 0.02]], [box, "#2b6bd8", [0, 0.42, 0.43], [0.13, 0.4, 0.021]],
);

/** By level: steel, ice or uranium, and crystal. */
const DRILL = ["#8e96a6", "#c9d1dd", "#7fe2ff", "#c56bff"], BLASTER = ["#c9d1dd", "#c9d1dd", "#b4ff3a", "#c56bff"], SUIT = ["#ffffff", "#8fe6ff", "#b4ff3a", "#c56bff"];

function character(coat: string, own: string): Rig {
  const body = new THREE.Group(), arm = new THREE.Group(), pick = new THREE.Group(), sword = new THREE.Group(), bow = new THREE.Group(), feet: THREE.Mesh[] = [], plates: Lit[] = [], fins: Lit[] = [];
  const white = "#eef1f7";
  mesh(body, ball, coat, [0, 0.38, 0], [0.26, 0.29, 0.29]);
  mesh(body, can, white, [0, 0.27, 0], [0.27, 0.06, 0.3]);
  // Tank on the back, helmet with a dark window, and a stripe over it
  const other = new THREE.Group(), bag = new THREE.Group(); body.add(other, bag); bag.position.set(-0.29, 0.46, 0);
  mesh(bag, slab, white, [0, 0, 0], [0.2, 0.42, 0.42]); mesh(bag, box, own, [-0.1, 0.04, 0], [0.03, 0.1, 0.26], glow(own, 0.7)); mesh(bag, chunk, "#b4ff3a", [-0.01, 0.24, 0.07], [0.07, 0.07, 0.07], glow("#7fe000", 1)); mesh(bag, chunk, "#c56bff", [0.0, 0.23, -0.07], [0.06, 0.08, 0.06], glow("#8a2ce0", 1));
  mesh(body, can, "#3b3f4c", [0.2, 1.03, 0], [0.075, 0.1, 0.075], {}, [0, 0, -Math.PI / 2]); mesh(body, can, "#eafcff", [0.26, 1.03, 0], [0.058, 0.02, 0.058], glow("#c8f4ff", 3), [0, 0, -Math.PI / 2]);
  mesh(body, hoop, white, [0, 0.61, 0], [0.18, 0.2, 0.19]);
  mesh(body, ball, coat, [0, 0.82, 0], [0.265, 0.255, 0.265], { roughness: 0.35 });
  mesh(body, ball, "#141c38", [0.085, 0.82, 0], [0.205, 0.17, 0.205], { roughness: 0.08, metalness: 0.3 });
  mesh(body, box, "#9fe0ff", [0.262, 0.89, 0.07], [0.02, 0.035, 0.08], glow("#9fe0ff", 0.8), [0, 0, 0.35]);
  mesh(body, ball, white, [-0.045, 0.845, 0], [0.245, 0.26, 0.055]);
  for (const s of [-1, 1]) {
    mesh(body, ball, coat, [0, 0.5, s * 0.27], [0.12, 0.12, 0.11]);
    feet.push(mesh(body, ball, white, [0.04, 0.07, s * 0.13], [0.15, 0.09, 0.1]));
    plates.push(mesh(body, dome, "#ffffff", [0, 0.55, s * 0.29], [0.16, 0.12, 0.14], { roughness: 0.3 }));
    fins.push(mesh(body, can, white, [-0.03, 1.06, s * 0.16], [0.016, 0.24, 0.016], {}, [s * 0.4, 0, 0]), mesh(body, ball, "#ffffff", [-0.03, 1.18, s * 0.21], [0.05, 0.05, 0.05]));
  }
  plates.push(mesh(body, box, "#ffffff", [0.23, 0.42, 0], [0.08, 0.22, 0.3], { roughness: 0.3 }));
  other.position.set(0.02, 0.5, -0.28); mesh(other, ball, coat, [0.09, -0.02, 0], [0.15, 0.085, 0.085]); mesh(other, ball, white, [0.22, 0, 0], [0.085, 0.085, 0.085]);
  arm.position.set(0.02, 0.5, 0.28);
  mesh(arm, ball, coat, [0.09, -0.02, 0], [0.15, 0.085, 0.085]);
  mesh(arm, ball, white, [0.22, 0, 0], [0.075, 0.075, 0.075]);
  for (const tool of [pick, sword]) { tool.position.set(0.24, 0, 0); arm.add(tool); }
  // Points forwards and a little up
  pick.rotation.z = -1;
  mesh(pick, can, "#ffb52e", [0, 0.17, 0], [0.09, 0.24, 0.09]);
  mesh(pick, can, "#3b3f4c", [0, 0.31, 0], [0.105, 0.06, 0.105]);
  const bits = [mesh(pick, cone, "#ffffff", [0, 0.49, 0], [0.095, 0.32, 0.095], { metalness: 0.3, roughness: 0.3 }), mesh(pick, hoop, "#ffffff", [0, 0.4, 0], [0.075, 0.07, 0.075], { metalness: 0.3, roughness: 0.3 })];
  const wrench = new THREE.Group(), beam = new THREE.Group();
  mesh(wrench, box, "#b9c1cd", [0, 0.22, 0], [0.07, 0.46, 0.04], { metalness: 0.4, roughness: 0.4 });
  for (const s of [-1, 1]) mesh(wrench, box, "#b9c1cd", [s * 0.075, 0.51, 0], [0.06, 0.17, 0.05], { metalness: 0.4, roughness: 0.4 }, [0, 0, s * 0.2]);
  mesh(wrench, box, "#b9c1cd", [0, 0.44, 0], [0.2, 0.06, 0.05], { metalness: 0.4, roughness: 0.4 });
  mesh(beam, can, "#3b3f4c", [0, 0.04, 0], [0.045, 0.22, 0.045]);
  const light = mesh(beam, can, "#ffffff", [0, 0.47, 0], [0.042, 0.62, 0.042], glow("#ffffff"));
  sword.add(wrench, beam);
  mesh(bow, box, "#3b3f4c", [0, 0, 0], [0.5, 0.11, 0.08]);
  mesh(bow, box, "#3b3f4c", [-0.13, -0.1, 0], [0.08, 0.16, 0.06]);
  const barrel = [mesh(bow, can, "#ffffff", [0.16, 0.01, 0.0], [0.065, 0.2, 0.065], {}, [0, 0, Math.PI / 2]), mesh(bow, box, "#ffffff", [-0.05, 0.075, 0], [0.24, 0.05, 0.085])];
  bow.position.set(-0.45, 0.5, 0);
  bow.rotation.set(0, Math.PI / 2, 0.7);
  return {
    body, arm, feet, pick, sword, bow, other, bag, sway: 0.06, hop: 0.13,
    wear(p) {
      for (const b of bits) b.material.color.set(DRILL[p.pick]);
      wrench.visible = p.sword < 2;
      beam.visible = p.sword > 1;
      light.material.color.set(SUIT[p.sword]);
      light.material.emissive?.set(SUIT[p.sword]);
      light.scale.y = p.sword > 2 ? 0.78 : 0.56;
      light.position.y = 0.16 + light.scale.y / 2;
      for (const b of barrel) b.material.color.set(BLASTER[p.bow]);
      for (const a of plates) { a.visible = p.armour > 0; a.material.color.set(SUIT[p.armour]); }
      fins.forEach((f, n) => { f.visible = p.armour > 1; if (n % 2) f.material.color.set(SUIT[p.armour]); });
    },
  };
}

export const astronauts: Look = {
  cut: { sharp: 0.7, ledge: 0.05, layers: 0.55, rough: 0.9, worn: "#c9c2ff" },
  ore: { iron: [0.5, 0.9], gem: [0.4, 1], wood: [0, 0], chest: [0, 0], stone: [0.45, 0.25] },
  shapes: {
    keg: () => many(keg), spiral: () => many(spiral), bones: () => many(bones),
    pipes: () => many((g) => { mesh(g, pipe, "#ffffff", [0, 0, 0], [1, 1, 1], { vertexColors: true, roughness: 0.4, metalness: 0.5 }); }),
    gears: () => many((g) => { mesh(g, gear, "#ffffff", [0, 0, 0], [1, 1, 1], { vertexColors: true, roughness: 0.35, metalness: 0.6 }); }),
    ice: () => many((g) => { mesh(g, chunk, "#ffffff", [0, 0, 0], [1, 1, 1], { roughness: 0.15, emissive: "#ffffff", emissiveIntensity: 0.12 }); mesh(g, chunk, "#ffffff", [0.7, -0.3, 0.5], [0.5, 0.5, 0.5], { roughness: 0.15, emissive: "#ffffff", emissiveIntensity: 0.12 }); }),
    uranium: () => many((g) => { mesh(g, chunk, "#ffffff", [0, 0, 0], [1, 1, 1], { roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0.75 }); mesh(g, chunk, "#ffffff", [-0.8, -0.2, 0.6], [0.45, 0.45, 0.45], { roughness: 0.3, emissive: "#ffffff", emissiveIntensity: 0.6 }); }),
    crystals: () => many((g) => { for (const [x, z, k] of [[0, 0, 1.15], [0.2, 0.1, 0.75], [-0.19, 0.12, 0.8], [0.03, -0.2, 0.65], [-0.04, 0.24, 0.5]]) mesh(g, crystal, "#ffffff", [x, -0.05, z], [k * 1.2, k, k * 1.2], { vertexColors: true, roughness: 0.1, emissive: "#ffffff", emissiveIntensity: 0.6 }, [z * 2.4, x * 9, -x * 2.4]); }),
    crates: () => many((g) => { mesh(g, crate, "#ffffff", [0, 0, 0], [0.9, 0.9, 0.9], { vertexColors: true, roughness: 0.5 }); }),
  },
  block({ i, x, y, high, kind, color, open, shade }, put) {
    const r = (n: number) => some(i * 3 + n), side = (n: number, out: number): [number, number] => [x + [out, 0, -out, 0][n], y + [0, out, 0, -out][n]];
    if (kind === "wood") {
      for (let n = 0; n < 3; n++) put("pipes", shade(n === 1 ? "#cfd6e2" : color), x + (r(n) - 0.5) * 0.1, high * (n === 2 ? 1.02 : 0.8), y + (n === 2 ? 0 : n ? 0.24 : -0.24), 1.1, 1.1, 1.1, 0, (n === 2 ? 1.1 : 0) + (r(n + 2) - 0.5) * 0.5, 0);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.44); put("pipes", shade(color), a, high * 0.5, b, 1, 1, 1, 0, n % 2 ? 0 : Math.PI / 2, 0.2); put("gears", shade("#ffd34a"), a + (n % 2 ? 0.24 : 0), high * 0.24, b + (n % 2 ? 0 : 0.24), 1, 1, 1, n % 2 ? 1.4 : 0, 0, n % 2 ? 0 : 1.4); }
    } else if (kind === "stone") {
      put("ice", shade(color), x + (r(1) - 0.5) * 0.3, high * 0.96, y + (r(2) - 0.5) * 0.3, 0.24, 0.26, 0.24, r(3) * 3, r(4) * 3);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.42); put("ice", shade(color), a, high * 0.45, b, 0.22, 0.22, 0.22, r(n) * 3, r(n + 2) * 3); }
    } else if (kind === "iron") {
      put("uranium", shade(color), x + (r(1) - 0.5) * 0.3, high * 0.98, y + (r(2) - 0.5) * 0.3, 0.2, 0.2, 0.2, r(3) * 3, r(4) * 3);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.43); put("uranium", shade(color), a, high * 0.5, b, 0.19, 0.19, 0.19, r(n) * 3, r(n + 2) * 3); }
    } else if (kind === "gem") {
      put("crystals", shade(color), x, high * 0.86, y, 1, 0.95, 1, 0, r(1) * 6);
      for (let n = 0; n < 4; n++) if (open[n]) { const [a, b] = side(n, 0.34); put("crystals", shade(color), a, high * 0.36, b, 0.75, 0.7, 0.75, n === 1 ? 1.1 : n === 3 ? -1.1 : 0, 0, n === 0 ? -1.1 : n === 2 ? 1.1 : 0); }
    } else if (kind === "chest") put("crates", shade("#ffffff", 1), x, high * 0.42, y, 1, 1, 1, 0, (r(1) - 0.5) * 0.4, 0);
    else if (kind === "keg") put("keg", shade("#ffffff", 1), x, 0.02, y, 1.02, 1.02, 1.02, 0, some(i) * 6);
    else if (kind === "dirt") put(some(i) > 0.5 ? "spiral" : "bones", shade("#8f7fd0", 0.8), x, high, y, 1, 0.8, 1, 0, some(i + 40) * 6, 0);
  },
  shine: { keg: { color: "#ff5a30", r: 2.1, power: 0.55, flicker: 0.12 }, gem: { color: "", r: 3, power: 1.1, flicker: 0.1 }, iron: { color: "", r: 2, power: 0.55, flicker: 0.12 }, chest: { color: "#ffb060", r: 1.6, power: 0.4 }, stone: { color: "", r: 1.2, power: 0.2 } },
  character,
  furnish(what, g, color, i) {
    const steel = "#c9d1dd", dark = "#3b3f4c";
    if (what === "barricade") {
      for (const x of [-0.42, 0.42]) { mesh(g, box, steel, [x, 0.4, 0], [0.15, 0.8, 0.3]); mesh(g, box, "#ffb52e", [x, 0.83, 0], [0.17, 0.07, 0.32]); }
      mesh(g, box, color, [0, 0.42, 0], [0.72, 0.58, 0.16], glow(color, 0.45));
      for (const up of [0.27, 0.42, 0.57]) mesh(g, box, "#ffffff", [0, up, 0.085], [0.6, 0.025, 0.02], glow("#ffffff", 0.5));
    } else if (what === "spikes") {
      mesh(g, box, color, [0, 0.02, 0], [0.94, 0.04, 0.94]);
      mesh(g, box, dark, [0, 0.05, 0], [0.74, 0.04, 0.74]);
      const sparks: Lit[] = [];
      for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) { mesh(g, can, steel, [x, 0.15, z], [0.05, 0.2, 0.05]); mesh(g, ball, "#ffe45a", [x, 0.29, z], [0.08, 0.08, 0.08], glow("#ffd000", 1.3)); }
      for (const [x, z, turn] of [[0, -0.25, 0], [0, 0.25, 0], [-0.25, 0, 1], [0.25, 0, 1]]) sparks.push(moves(mesh(g, box, "#fff7c0", [x, 0.29, z], [0.5, 0.025, 0.025], glow("#fff08a", 1.6), [0, turn * Math.PI / 2, 0])));
      return (now) => sparks.forEach((s, n) => { s.visible = some(Math.floor(now * 9) + n * 7 + i) > 0.5; });
    } else if (what === "turret") {
      mesh(g, can, color, [0, 0.03, 0], [0.47, 0.06, 0.47]);
      mesh(g, can, dark, [0, 0.12, 0], [0.38, 0.16, 0.38]);
      mesh(g, can, steel, [0, 0.33, 0], [0.17, 0.4, 0.17]);
      const head = moves(new THREE.Group());
      head.position.y = 0.66;
      g.add(head);
      mesh(head, ball, color, [0, 0, 0], [0.33, 0.27, 0.33], { roughness: 0.35 });
      for (const s of [-1, 1]) { mesh(head, can, steel, [s * 0.16, 0.03, 0.42], [0.075, 0.5, 0.075], {}, [Math.PI / 2, 0, 0]); mesh(head, ball, "#ff5a8a", [s * 0.16, 0.03, 0.67], [0.085, 0.085, 0.06], glow("#ff2f6e", 1.4)); }
      mesh(head, box, dark, [0, 0.27, -0.04], [0.1, 0.06, 0.26]);
      return (now) => { if (!head.userData.busy) head.rotation.y = Math.sin(now * 0.8 + i) * 0.9; };
    } else if (what === "forge") {
      // A printer that is always busy
      mesh(g, box, dark, [0, 0.16, 0], [0.96, 0.32, 0.86]);
      mesh(g, box, color, [0, 0.17, 0.44], [0.98, 0.12, 0.03]);
      mesh(g, box, "#8ff0ff", [0, 0.33, 0], [0.7, 0.03, 0.6], glow("#3fd8ff", 1.2));
      for (const x of [-0.42, 0.42]) mesh(g, box, steel, [x, 0.72, -0.3], [0.1, 0.84, 0.12]);
      mesh(g, box, color, [0, 1.12, -0.3], [0.98, 0.14, 0.2]);
      const print = moves(mesh(g, can, "#ffb52e", [0, 0.4, 0], [0.17, 0.2, 0.17])), rail = moves(mesh(g, box, steel, [0, 0.8, 0], [0.82, 0.05, 0.08])), nozzle = moves(mesh(g, cone, dark, [0, 0.72, 0], [0.08, 0.16, 0.08], {}, [Math.PI, 0, 0]));
      return (now) => { const k = (now * 0.12 + some(i)) % 1; nozzle.position.x = Math.sin(now * 5) * 0.16; print.scale.y = 0.05 + k * 0.32; print.position.y = 0.35 + print.scale.y / 2; rail.position.y = 0.6 + k * 0.32; nozzle.position.y = rail.position.y - 0.09; };
    } else {
      // The rocket that brings the crew back, on its pad
      mesh(g, can, dark, [0.5, 0.06, 0.5], [0.97, 0.12, 0.97]);
      mesh(g, hoop, color, [0.5, 0.13, 0.5], [0.82, 0.2, 0.82], glow(color, 0.4));
      const rocket = moves(new THREE.Group());
      rocket.position.set(0.5, 0.2, 0.5);
      g.add(rocket);
      mesh(rocket, can, dark, [0, 0.08, 0], [0.24, 0.16, 0.24]);
      mesh(rocket, can, "#f4f7fc", [0, 0.62, 0], [0.35, 0.95, 0.35], { roughness: 0.35, ...glow("#f4f7fc", 0.25) });
      mesh(rocket, can, color, [0, 0.98, 0], [0.375, 0.2, 0.375], glow(color, 0.3));
      mesh(rocket, dome, color, [0, 1.07, 0], [0.37, 0.78, 0.37], { roughness: 0.35, ...glow(color, 0.3) });
      mesh(rocket, can, "#ffb52e", [0, 0.68, 0.33], [0.18, 0.06, 0.18], {}, [Math.PI / 2, 0, 0]);
      mesh(rocket, can, "#1a2a52", [0, 0.68, 0.36], [0.13, 0.05, 0.13], { roughness: 0.1 }, [Math.PI / 2, 0, 0]);
      for (let n = 0; n < 4; n++) { const a = n * Math.PI / 2 + Math.PI / 4; mesh(rocket, box, color, [Math.cos(a) * 0.46, 0.32, Math.sin(a) * 0.46], [0.4, 0.5, 0.09], glow(color, 0.3), [0, -a, -0.4]); }
      const flame = moves(mesh(rocket, cone, "#ffb52e", [0, -0.02, 0], [0.16, 0.2, 0.16], glow("#ff8a1a", 1.6), [Math.PI, 0, 0]));
      return (now) => { rocket.position.y = 0.24 + Math.sin(now * 2) * 0.04; flame.scale.y = 0.2 + Math.sin(now * 23) * 0.05; };
    }
  },
  arrow(g, color) { mesh(g, ball, color, [0, 0, 0], [0.3, 0.075, 0.075], glow(color, 1.1)); mesh(g, ball, "#ffffff", [0.08, 0.02, 0], [0.18, 0.05, 0.05], glow("#ffffff", 1)); },
  bomb(g) { mesh(g, ball, "#1a1030", [0, 0, 0], [0.16, 0.16, 0.16], { roughness: 0.2 }); mesh(g, hoop, "#c98aff", [0, 0, 0], [0.24, 0.12, 0.24], glow("#a04cff", 1.6), [0.5, 0, 0.3]); mesh(g, ball, "#e9d0ff", [0, 0.09, 0.09], [0.05, 0.05, 0.05], glow("#d9a8ff", 1.5)); },
  lights: { forge: { color: "#6fe4ff", r: 6, power: 1.8, flicker: 0.05, dy: 0.4 }, core: { r: 6, power: 1.4, flicker: 0.05, dx: 0.5, dy: 0.5 }, turret: { r: 1.6, power: 0.35 }, spikes: { color: "#ffe060", r: 1.8, power: 0.5, flicker: 0.4 } },
  wall(g, n) {
    // Two rows of armour plates with energy between them.
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const z = -0.5 + k; mesh(g, cut, k ^ (n & 1) ? "#59647f" : "#4c566f", [s * 0.62, 1.05, z], [0.5, 1.9, 0.96], { metalness: 0.5, roughness: 0.45 }); mesh(g, cut, "#7e8aa6", [s * 0.84, 0.55, z], [0.14, 0.62, 0.74], { metalness: 0.5, roughness: 0.4 }); mesh(g, box, "#8df1ff", [s * 0.9, 1.25, z], [0.06, 0.1, 0.72], glow("#38dcff", 1.8)); mesh(g, box, "#ffb52e", [s * 0.9, 1.6, z], [0.06, 0.16, 0.8], { roughness: 0.5 }); }
    for (const up of [0.32, 0.96, 1.6]) for (const z of [-0.5, 0.5]) mesh(g, box, "#8df1ff", [0, up, z], [0.5, 0.64, 0.99], glow("#38dcff", 1.1)); mesh(g, slab, "#353c50", [0, 0.1, 0], [2, 0.26, 2], { metalness: 0.4, roughness: 0.6 }); for (const s of [-1, 1]) for (const z of [-0.49, 0.49]) mesh(g, slab, "#6c7894", [s * 0.44, 2.06, z], [0.88, 0.2, 0.98], { metalness: 0.5, roughness: 0.4 });
    if (n % 2 === 0) { mesh(g, cut, "#343b4f", [0, 1.15, 0], [1.98, 2.3, 0.36], { metalness: 0.5, roughness: 0.4 }); for (const s of [-1, 1]) { mesh(g, can, "#ffb52e", [s * 0.8, 2.36, 0], [0.1, 0.1, 0.1]); mesh(g, dome, "#ff5a4a", [s * 0.8, 2.4, 0], [0.1, 0.14, 0.1], glow("#ff2f1f", 2.4)); } }
  },
  wallLight: { color: "#62e2ff", r: 4.4, power: 1.1, flicker: 0.1 },
  decor: {
    frame(g) { for (const s of [-1, 1]) { mesh(g, cut, "#8a94ab", [0, 0.6, s * 0.45], [0.14, 1.2, 0.12], { metalness: 0.5, roughness: 0.4 }); mesh(g, slab, "#3b4256", [0, 0.05, s * 0.45], [0.3, 0.1, 0.22]); mesh(g, box, "#ffb52e", [0.075, 0.45, s * 0.45], [0.01, 0.2, 0.09]); } mesh(g, cut, "#a7b1c6", [0, 1.24, 0], [0.16, 0.12, 1.12], { metalness: 0.5, roughness: 0.4 }); mesh(g, can, "#3b4256", [0.02, 1.15, 0.0], [0.05, 0.6, 0.05], {}, [Math.PI / 2, 0, 0]); mesh(g, box, "#eafcff", [0.02, 1.11, 0], [0.07, 0.04, 0.5], glow("#a8f0ff", 2.6)); },
    lamp: { color: "#a4ecff", r: 4.2, power: 1.05, flicker: 0.04, up: 1.05 },
    plant(g) { for (const [x, z, h] of [[0, 0, 0.42], [0.14, 0.1, 0.26], [-0.13, 0.08, 0.3]]) { mesh(g, can, "#8a5ad8", [x, h / 2, z], [0.025, h, 0.025], glow("#5a2ab8", 0.6)); mesh(g, ball, "#d79aff", [x, h, z], [0.075, 0.09, 0.075], glow("#a84cff", 1.4)); } },
    plantLight: { color: "#b070ff", r: 1.6, power: 0.6, flicker: 0.1 },
    stone(g) { mesh(g, chunk, "#ffffff", [0, 0.09, 0], [0.16, 0.13, 0.15], {}, [0.3, 0.5, 0]); mesh(g, chunk, "#ffffff", [0.2, 0.05, 0.1], [0.09, 0.08, 0.08], {}, [1, 0.5, 0]); },
  },
  floor: { second: "#5b5470", stones: 0.7, wet: 0, kind: "moon" },
  /** Nothing but stars. */
  around(w, h) {
    const g = new THREE.Group(), at = new Float32Array(900 * 3);
    for (let n = 0; n < 900; n++) at.set([w / 2 + (some(n) - 0.5) * (w + 90), -4 - some(n + 0.3) * 8, h / 2 + (some(n + 0.6) - 0.5) * (h + 90)], n * 3);
    const stars = new THREE.BufferGeometry();
    stars.setAttribute("position", new THREE.BufferAttribute(at, 3));
    g.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: "#dfe6ff", size: 1.8, sizeAttenuation: false })));
    return g;
  },
};
