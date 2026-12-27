import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { ball, box, can, cone, dome, glow, hoop, join, mesh, some, type Lit, type Look, type Rig, type Three } from "./shapes.ts";

/** A rough lump. Corners that belong together move together, so that it has no holes. */
const moon = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)], n = at[0] * 7 + at[1] * 13 + at[2] * 29, edge = at.filter((v) => Math.abs(v) > 0.4).length;
    p.setXYZ(i, ...(at.map((v, k) => (Math.abs(v) > 0.4 ? v * (edge > 1 ? 0.95 : 1.04) : v) + (some(n + k * 5) - 0.5) * 0.09) as Three));
  }
  g.computeVertexNormals();
  return g;
})();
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
  const middle = mesh(body, ball, coat, [0, 0.38, 0], [0.26, 0.29, 0.29]), white = "#eef1f7";
  mesh(body, can, white, [0, 0.27, 0], [0.27, 0.06, 0.3]);
  // Tank on the back, helmet with a dark window, and a stripe over it
  mesh(body, box, white, [-0.29, 0.46, 0], [0.2, 0.42, 0.42]);
  mesh(body, box, own, [-0.4, 0.5, 0], [0.03, 0.1, 0.26], glow(own, 0.7));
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
  mesh(body, ball, coat, [0.05, 0.42, -0.33], [0.14, 0.08, 0.08], {}, [0, 0, -0.5]);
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
    body, arm, feet, pick, sword, bow, coat: middle, sway: 0.06, hop: 0.13,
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
  shapes: {
    rock: { geo: moon, material: () => solid({ roughness: 0.95, flatShading: true }) },
    shield: { geo: box, material: () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false }), flat: true },
    posts: { geo: box, material: () => solid({ roughness: 0.5 }) },
    lights: { geo: box, material: () => new THREE.MeshBasicMaterial(), flat: true },
    pipes: { geo: pipe, material: () => solid({ vertexColors: true, roughness: 0.45, metalness: 0.2 }) },
    gears: { geo: gear, material: () => solid({ vertexColors: true, roughness: 0.4, metalness: 0.3 }) },
    ice: { geo: chunk, material: () => solid({ roughness: 0.45, flatShading: true, emissive: "#2f8fb0", emissiveIntensity: 0.25 }) },
    uranium: { geo: chunk, material: () => solid({ roughness: 0.4, flatShading: true, emissive: "#5fae00", emissiveIntensity: 0.9 }) },
    crystals: { geo: crystal, material: () => solid({ vertexColors: true, roughness: 0.12, flatShading: true, emissive: "#7a22c8", emissiveIntensity: 0.7 }) },
    crates: { geo: crate, material: () => solid({ vertexColors: true, roughness: 0.6 }) },
  },
  whole: [],
  block({ i, x, y, high, kind, rock, color, shade }, put) {
    const r = (n: number) => some(i * 3 + n), stone = (much: number) => put("rock", rock, x, high * much / 2, y, 1.04, high * much, 1.04, 0, Math.floor(r(1) * 4) * Math.PI / 2, 0);
    if (kind === "wall") {
      put("shield", rock, x, high / 2, y, 1, high, 1);
      // A field between pylons
      put("posts", shade("#46506a", 1), x, high * 0.52, y, 0.24, high * 1.04, 0.24);
      put("lights", shade("#e4fdff", 1), x, high * 1.06, y, 0.3, 0.09, 0.3);
    } else if (kind === "wood") {
      stone(0.4);
      for (let n = 0; n < 3; n++) put("pipes", shade(n === 1 ? "#cfd6e2" : color), x + (r(n) - 0.5) * 0.1, high * (n === 2 ? 0.86 : 0.55), y + (n === 2 ? 0 : n ? 0.24 : -0.24), 1, 1, 1, 0, (n === 2 ? 1.1 : 0) + (r(n + 2) - 0.5) * 0.5, 0);
      put("gears", shade("#ffd34a"), x + 0.27, high * 0.62, y + 0.36, 1, 1, 1, 1.2, 0, r(5) * 3);
    } else if (kind === "stone") {
      stone(0.3);
      for (let n = 0; n < 5; n++) { const a = n * 1.57 + r(8), d = n === 4 ? 0 : 0.28, s = 0.27 + r(n) * 0.07; put("ice", shade(color).offsetHSL(0, 0, (r(n + 3) - 0.6) * 0.1), x + Math.cos(a) * d, high * (n === 4 ? 0.72 : 0.42), y + Math.sin(a) * d, s, s * high, s, r(n) * 3, r(n + 1) * 3, 0); }
    } else if (kind === "iron") {
      stone(0.95);
      for (let n = 0; n < (software ? 4 : 6); n++) { const s = 0.1 + r(n) * 0.08, front = n > 3; put("uranium", shade(color), x - 0.25 + (n % 2) * 0.5 + (r(n + 2) - 0.5) * 0.2, high * (front ? 0.5 + r(n) * 0.2 : 0.97), front ? y + 0.5 : y - 0.25 + ((n >> 1) % 2) * 0.45, s, s, s, r(n) * 3, r(n + 1) * 6, 0); }
    } else if (kind === "gem") {
      stone(0.6);
      for (let n = 0; n < 5; n++) { const a = n * 1.57 + r(4), d = n === 4 ? 0 : 0.22, s = n === 4 ? 1.05 : 0.6 + r(n) * 0.3; put("crystals", shade(color).offsetHSL(0, 0, (r(n) - 0.5) * 0.12), x + Math.cos(a) * d, high * 0.5, y + Math.sin(a) * d, s * 1.1, s, s * 1.1, Math.sin(a) * d * 2.2, 0, -Math.cos(a) * d * 2.2); }
    } else if (kind === "chest") put("crates", shade("#ffffff"), x, 0, y, 1, high / 0.85, 1, 0, (r(1) - 0.5) * 0.4, 0);
    else stone(1);
  },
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
      for (const [x, z, turn] of [[0, -0.25, 0], [0, 0.25, 0], [-0.25, 0, 1], [0.25, 0, 1]]) sparks.push(mesh(g, box, "#fff7c0", [x, 0.29, z], [0.5, 0.025, 0.025], glow("#fff08a", 1.6), [0, turn * Math.PI / 2, 0]));
      return (now) => sparks.forEach((s, n) => { s.visible = some(Math.floor(now * 9) + n * 7 + i) > 0.5; });
    } else if (what === "turret") {
      mesh(g, can, color, [0, 0.03, 0], [0.47, 0.06, 0.47]);
      mesh(g, can, dark, [0, 0.12, 0], [0.38, 0.16, 0.38]);
      mesh(g, can, steel, [0, 0.33, 0], [0.17, 0.4, 0.17]);
      const head = new THREE.Group();
      head.position.y = 0.66;
      g.add(head);
      mesh(head, ball, color, [0, 0, 0], [0.33, 0.27, 0.33], { roughness: 0.35 });
      for (const s of [-1, 1]) { mesh(head, can, steel, [s * 0.16, 0.03, 0.42], [0.075, 0.5, 0.075], {}, [Math.PI / 2, 0, 0]); mesh(head, ball, "#ff5a8a", [s * 0.16, 0.03, 0.67], [0.085, 0.085, 0.06], glow("#ff2f6e", 1.4)); }
      mesh(head, box, dark, [0, 0.27, -0.04], [0.1, 0.06, 0.26]);
      return (now) => { head.rotation.y = Math.sin(now * 0.8 + i) * 0.9; };
    } else if (what === "forge") {
      // A printer that is always busy
      mesh(g, box, dark, [0, 0.16, 0], [0.96, 0.32, 0.86]);
      mesh(g, box, color, [0, 0.17, 0.44], [0.98, 0.12, 0.03]);
      mesh(g, box, "#8ff0ff", [0, 0.33, 0], [0.7, 0.03, 0.6], glow("#3fd8ff", 1.2));
      for (const x of [-0.42, 0.42]) mesh(g, box, steel, [x, 0.72, -0.3], [0.1, 0.84, 0.12]);
      mesh(g, box, color, [0, 1.12, -0.3], [0.98, 0.14, 0.2]);
      const print = mesh(g, can, "#ffb52e", [0, 0.4, 0], [0.17, 0.2, 0.17]), rail = mesh(g, box, steel, [0, 0.8, 0], [0.82, 0.05, 0.08]), nozzle = mesh(g, cone, dark, [0, 0.72, 0], [0.08, 0.16, 0.08], {}, [Math.PI, 0, 0]);
      return (now) => { const k = (now * 0.12 + some(i)) % 1; nozzle.position.x = Math.sin(now * 5) * 0.16; print.scale.y = 0.05 + k * 0.32; print.position.y = 0.35 + print.scale.y / 2; rail.position.y = 0.6 + k * 0.32; nozzle.position.y = rail.position.y - 0.09; };
    } else {
      // The rocket that brings the crew back, on its pad
      mesh(g, can, dark, [0.5, 0.06, 0.5], [0.97, 0.12, 0.97]);
      mesh(g, hoop, color, [0.5, 0.13, 0.5], [0.82, 0.2, 0.82], glow(color, 0.4));
      const rocket = new THREE.Group();
      rocket.position.set(0.5, 0.2, 0.5);
      g.add(rocket);
      mesh(rocket, can, dark, [0, 0.08, 0], [0.24, 0.16, 0.24]);
      mesh(rocket, can, "#f4f7fc", [0, 0.62, 0], [0.35, 0.95, 0.35], { roughness: 0.35, ...glow("#f4f7fc", 0.25) });
      mesh(rocket, can, color, [0, 0.98, 0], [0.375, 0.2, 0.375], glow(color, 0.3));
      mesh(rocket, dome, color, [0, 1.07, 0], [0.37, 0.78, 0.37], { roughness: 0.35, ...glow(color, 0.3) });
      mesh(rocket, can, "#ffb52e", [0, 0.68, 0.33], [0.18, 0.06, 0.18], {}, [Math.PI / 2, 0, 0]);
      mesh(rocket, can, "#1a2a52", [0, 0.68, 0.36], [0.13, 0.05, 0.13], { roughness: 0.1 }, [Math.PI / 2, 0, 0]);
      for (let n = 0; n < 4; n++) { const a = n * Math.PI / 2 + Math.PI / 4; mesh(rocket, box, color, [Math.cos(a) * 0.46, 0.32, Math.sin(a) * 0.46], [0.4, 0.5, 0.09], glow(color, 0.3), [0, -a, -0.4]); }
      const flame = mesh(rocket, cone, "#ffb52e", [0, -0.02, 0], [0.16, 0.2, 0.16], glow("#ff8a1a", 1.6), [Math.PI, 0, 0]);
      return (now) => { rocket.position.y = 0.24 + Math.sin(now * 2) * 0.04; flame.scale.y = 0.2 + Math.sin(now * 23) * 0.05; };
    }
  },
  arrow(g, color) { mesh(g, ball, color, [0, 0, 0], [0.3, 0.075, 0.075], glow(color, 1.1)); mesh(g, ball, "#ffffff", [0.08, 0.02, 0], [0.18, 0.05, 0.05], glow("#ffffff", 1)); },
  bomb(g) { mesh(g, ball, "#1a1030", [0, 0, 0], [0.16, 0.16, 0.16], { roughness: 0.2 }); mesh(g, hoop, "#c98aff", [0, 0, 0], [0.24, 0.12, 0.24], glow("#a04cff", 1.6), [0.5, 0, 0.3]); mesh(g, ball, "#e9d0ff", [0, 0.09, 0.09], [0.05, 0.05, 0.05], glow("#d9a8ff", 1.5)); },
  grain: 16,
  floor(g, w, h, P) {
    const W = w * P, H = h * P, any = Math.random;
    for (let i = 0; i < w * h * 5; i++) { g.fillStyle = i % 2 ? "#00000022" : "#ffffff10"; g.fillRect(any() * W, any() * H, 1 + any() * 3, 1 + any() * 2); }
    // Flat craters, lit from the same side as everything else
    for (let i = 0; i < w * h / 11; i++) {
      const x = any() * W, y = any() * H, r = P * (0.15 + any() ** 2 * 0.75);
      g.fillStyle = "#0000002e"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = "#ffffff1c"; g.lineWidth = Math.max(1, r * 0.16); g.beginPath(); g.arc(x, y, r, -0.6, 2.4); g.stroke();
    }
  },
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
