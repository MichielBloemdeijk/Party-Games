import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { ball, box, can, cone, dome, gemShape, log, mesh, some, type Look, type Rig } from "./shapes.ts";

const METAL = ["#6b5a48", "#9a8468", "#c3ccd8", "#4fe0d0"];
const curve = new THREE.TorusGeometry(0.24, 0.022, 6, 16, Math.PI * 1.1);

/** Bark around it, and rings on the ends. */
function logMaterials(): THREE.Material[] {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 64;
  g.fillStyle = "#6b4526";
  g.fillRect(0, 0, 64, 64);
  for (const [r, color] of [[27, "#e3bd84"], [22, "#b98a50"], [19, "#e3bd84"], [14, "#b98a50"], [11, "#e3bd84"], [6, "#a87840"]] as const) { g.fillStyle = color; g.beginPath(); g.arc(32, 32, r, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const end = solid({ map, roughness: 0.9 });
  return [solid({ color: "#8a5a33", roughness: 0.95 }), end, end];
}

function character(coat: string, beard: string): Rig {
  const body = new THREE.Group(), arm = new THREE.Group(), pick = new THREE.Group(), sword = new THREE.Group(), bow = new THREE.Group(), feet: THREE.Mesh[] = [], horns: THREE.Mesh[] = [];
  const middle = mesh(body, ball, coat, [0, 0.36, 0], [0.27, 0.29, 0.31]);
  mesh(body, can, "#3a2a1c", [0, 0.3, 0], [0.285, 0.07, 0.32]);
  mesh(body, box, "#ffcf5a", [0.28, 0.3, 0], [0.04, 0.09, 0.11]);
  const plate = mesh(body, ball, "#c3ccd8", [0.09, 0.4, 0], [0.23, 0.17, 0.2], { metalness: 0.5, roughness: 0.4 });
  mesh(body, ball, "#e7b08a", [0.03, 0.7, 0], [0.19, 0.18, 0.2]);
  mesh(body, ball, beard, [0.13, 0.53, 0], [0.17, 0.22, 0.2]);
  mesh(body, ball, "#d98f6c", [0.23, 0.69, 0], [0.06, 0.055, 0.06]);
  for (const s of [-1, 1]) {
    mesh(body, ball, "#1b1310", [0.19, 0.745, s * 0.075], [0.028, 0.035, 0.028]);
    feet.push(mesh(body, ball, "#33241a", [0.04, 0.07, s * 0.13], [0.14, 0.08, 0.09]));
    horns.push(mesh(body, cone, "#f3e6c8", [0, 0.93, s * 0.2], [0.045, 0.2, 0.045], {}, [s * 0.6, 0, 0]));
  }
  const helmet = mesh(body, dome, "#6b5a48", [0, 0.75, 0], [0.225, 0.21, 0.235], { metalness: 0.4, roughness: 0.45 });
  mesh(body, box, coat, [0, 0.95, 0], [0.4, 0.1, 0.09]);
  for (const s of [-1, 1]) mesh(body, ball, coat, [0, 0.48, s * 0.27], [0.13, 0.12, 0.11]);
  // The arm that holds things, turning around the shoulder
  arm.position.set(0.02, 0.5, 0.28);
  mesh(arm, ball, coat, [0.1, -0.02, 0], [0.16, 0.08, 0.08]);
  for (const tool of [pick, sword]) { tool.position.set(0.24, 0, 0); arm.add(tool); }
  mesh(pick, can, "#7a5230", [0, 0.16, 0], [0.028, 0.5, 0.028]);
  const head = mesh(pick, box, "#9a8468", [0.02, 0.4, 0], [0.42, 0.07, 0.07], { metalness: 0.4, roughness: 0.4 });
  mesh(sword, box, "#5a3a22", [0, 0.02, 0], [0.05, 0.16, 0.05]);
  mesh(sword, box, "#ffcf5a", [0, 0.11, 0], [0.18, 0.04, 0.06]);
  const blade = mesh(sword, box, "#c3ccd8", [0, 0.36, 0], [0.09, 0.48, 0.03], { metalness: 0.5, roughness: 0.3 });
  bow.add(new THREE.Mesh(curve, solid({ color: "#8a5a2e" })));
  bow.position.set(-0.27, 0.48, 0);
  bow.rotation.set(0, Math.PI / 2, 0.6);
  return {
    body, arm, feet, pick, sword, bow, coat: middle, sway: 0.09, hop: 0.05,
    wear(p) {
      head.material.color.set(METAL[p.pick]);
      blade.material.color.set(METAL[p.sword]);
      helmet.material.color.set(METAL[p.armour]);
      plate.visible = p.armour > 0;
      plate.material.color.set(p.armour === 1 ? "#8b8f9b" : METAL[p.armour]);
      for (const h of horns) h.visible = p.armour > 1;
    },
  };
}

export const dwarves: Look = {
  shapes: {
    rock: { geo: box, material: () => solid({ roughness: 0.95 }) },
    bits: { geo: gemShape, material: () => solid({ roughness: 0.35, metalness: 0.25 }) },
    logs: { geo: log, material: logMaterials },
  },
  whole: ["stone", "chest"],
  block({ i, x, y, high, kind, rock, color, near, shade }, put) {
    // Timber is a pile of logs, with only something dark in the gaps.
    if (kind === "wood") {
      put("rock", shade("#2a1a10", 1), x, high * 0.4, y, 0.96, high * 0.8, 0.9);
      for (let n = 0; n < 4; n++) {
        const r = some(i * 3 + n), up = high / 4;
        put("logs", shade("#ffffff", (near ? 1 : 0.62) * (0.86 + r * 0.14)), x - 0.25 + (n % 2) * 0.5, up + (n >> 1) * up * 2, y + (r - 0.5) * 0.05, 0.25, 0.25 * high / 0.96, 0.98, 0, 0, r * 6);
      }
      return;
    }
    put("rock", rock, x, high * 0.5, y, 1, high, 1);
    if (kind === "iron" || kind === "gem" || kind === "chest") for (let n = 0; n < 4; n++) {
      const r = some(i * 5 + n), size = kind === "gem" ? 0.12 + r * 0.1 : 0.11 + r * 0.06;
      put("bits", shade(kind === "chest" ? "#fff0b0" : color, 1), x - 0.25 + (n % 2) * 0.5 + (r - 0.5) * 0.2, high, y - 0.25 + (n >> 1) * 0.5 + (some(i + n * 3) - 0.5) * 0.2, size, size, size, r * 3, r * 6, 0);
    }
  },
  character,
  furnish(what, g, color, i) {
    if (what === "barricade") {
      for (let n = 0; n < 4; n++) mesh(g, box, n % 2 ? "#8a5c33" : "#9c6a3c", [-0.36 + n * 0.24, 0.34 + some(i + n) * 0.06, 0], [0.2, 0.7, 0.8]);
      mesh(g, box, color, [0, 0.74, 0], [1, 0.07, 0.16]);
    } else if (what === "spikes") {
      mesh(g, box, color, [0, 0.02, 0], [0.9, 0.03, 0.9]);
      for (let n = 0; n < 9; n++) mesh(g, cone, "#c3ccd8", [-0.3 + (n % 3) * 0.3, 0.16, -0.3 + Math.floor(n / 3) * 0.3], [0.07, 0.3, 0.07], { metalness: 0.5, roughness: 0.35 });
    } else if (what === "turret") {
      mesh(g, can, "#6b6f7b", [0, 0.25, 0], [0.4, 0.5, 0.4]);
      mesh(g, box, "#8a5c33", [0, 0.66, 0], [0.7, 0.1, 0.12]);
      mesh(g, box, "#c3ccd8", [0, 0.72, 0], [0.12, 0.1, 0.72]);
      mesh(g, can, color, [0, 0.55, 0], [0.3, 0.1, 0.3]);
    } else if (what === "forge") {
      mesh(g, box, "#55504e", [0, 0.4, -0.1], [1, 0.8, 0.8]);
      mesh(g, box, "#ff8a2a", [0, 0.32, 0.31], [0.55, 0.4, 0.04], { emissive: "#ff6a10", emissiveIntensity: 1.6 });
      mesh(g, box, "#3b3d45", [0, 1, -0.2], [0.36, 0.5, 0.36]);
      mesh(g, box, "#9aa3b2", [0, 0.84, 0.15], [0.7, 0.12, 0.3], { metalness: 0.5, roughness: 0.4 });
    } else {
      mesh(g, box, "#4a4644", [0.5, 0.12, 0.5], [1.9, 0.24, 1.9]);
      const crystal = mesh(g, gemShape, color, [0.5, 0.95, 0.5], [0.52, 0.85, 0.52], { emissive: color, emissiveIntensity: 0.55, roughness: 0.2 });
      for (const [x, z] of [[-0.25, -0.25], [1.25, -0.25], [-0.25, 1.25], [1.25, 1.25]]) mesh(g, box, "#5d5855", [x, 0.4, z], [0.26, 0.8, 0.26]);
      return (now) => { crystal.rotation.y = now * 0.7; crystal.position.y = 0.95 + Math.sin(now * 2) * 0.06; };
    }
  },
  arrow(g, color) { mesh(g, box, "#e9d7b0", [0, 0, 0], [0.5, 0.035, 0.035]); mesh(g, box, color, [-0.22, 0, 0], [0.12, 0.09, 0.09]); },
  bomb(g) { mesh(g, ball, "#23212a", [0, 0, 0], [0.17, 0.17, 0.17], { roughness: 0.3 }); mesh(g, ball, "#ffb347", [0, 0.2, 0], [0.05, 0.05, 0.05], { emissive: "#ff7a10", emissiveIntensity: 2 }); },
  grain: 8,
  floor(g, w, h, P) {
    for (let i = 0; i < w * h * 7; i++) { g.fillStyle = i % 2 ? "#00000018" : "#ffffff0d"; const s = 1 + Math.floor(Math.random() * 3); g.fillRect(Math.floor(Math.random() * w * P), Math.floor(Math.random() * h * P), s, s); }
  },
};
