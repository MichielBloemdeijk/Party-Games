import * as THREE from "three";
import { Clay, ball, rod } from "../../../../core/client/clay.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { rngFrom } from "../../../../core/shared/random.ts";

const GOLD = "#efb466", PLUM = "#372346", CREAM = "#fff1bd";
const SIDES = [-1, 1], PI = Math.PI;
const LANES = [
  { x: -3.4, velvet: "#cb5367", piping: "#ff9178" },
  { x: 0, velvet: "#da9446", piping: "#ffd572" },
  { x: 3.4, velvet: "#269992", piping: "#65ffe0" },
];

/** A soft pool of coloured light, baked with all the others into one additive mesh. */
const pool = (() => {
  const g = new THREE.RingGeometry(0, 1, 10, 4), p = g.attributes.position, rgb = [];
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, 1 - Math.hypot(p.getX(i), p.getY(i))) ** 3;
    rgb.push(k, k, k);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  return g;
})();
function glow(c: Clay, x: number, y: number, z: number, size: number, color: string, horizontal = false): void {
  c.add(pool, color, x, y, z, { size, turn: [horizontal ? -PI / 2 : -0.58, 0, 0] });
}

/** The stage floor has a dark rounded edge, a narrow piping and a quiet centre for the players. */
function floor(c: Clay): void {
  c.add(bevel(17, 0.6, 12, 0.16), "#261a38", 0, -0.55, 1.65);
  for (let i = 0; i < 21; i++) c.add(bevel(0.805, 0.1, 12, 0.015), i % 2 ? "#46304e" : "#402c49", (i - 10) * 0.81, -0.2, 1.65);
  c.add(bevel(10.55, 0.25, 4.41, 0.09), "#8f525e", 0, -0.17, 1.575);
  c.add(bevel(10.47, 0.07, 4.32), GOLD, 0, -0.066, 1.575, { metal: true });
  c.add(bevel(10.39, 0.08, 4.22), PLUM, 0, -0.056, 1.575);
  const rounded = (w: number, h: number, r: number) => {
    const s = new THREE.Shape();
    s.moveTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
    s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r);
    s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    return s;
  };
  const border = rounded(1.663, 2.015, 0.24);
  border.holes.push(rounded(1.621, 1.973, 0.2));
  const trim = new THREE.ShapeGeometry(border, 5).rotateX(-PI / 2);
  // Shallow rolled edges, with an inset seam and a soft spotlight over the centre.
  const fabric = new THREE.PlaneGeometry(3.256, 3.958, 32, 32).rotateX(-PI / 2);
  const p = fabric.attributes.position, rgb = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), u = Math.abs(x) / 1.628, v = Math.abs(z) / 1.979;
    const edge = Math.max(u, v), k = 1.02 - 0.21 * u * u - 0.13 * v * v - 0.16 * edge ** 12 + 0.065 * Math.cos((x - z) * 1.45);
    rgb.push(k, k, k);
    if (u > 0.87 && v > 0.89) {
      const dx = Math.abs(x) - 1.422, dz = Math.abs(z) - 1.773, d = Math.hypot(dx, dz);
      if (d > 0.206) p.setXYZ(i, Math.sign(x) * (1.422 + dx * 0.206 / d), 0, Math.sign(z) * (1.773 + dz * 0.206 / d));
    }
  }
  fabric.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  for (const { x, velvet, piping } of LANES) {
    c.add(fabric, velvet, x, 0, 1.575, { top: velvet });
    c.add(trim, piping, x, 0.003, 1.575, { glow: 1.12 });
    for (let i = -4; i <= 4; i++) c.add(ball(6), piping, x + i * 0.35, -0.095, 3.784, { size: 0.028, glow: 1.52 });
    for (const side of SIDES) for (let j = -3; j <= 3; j++) {
      c.add(ball(6), piping, x + side * 1.548, 0.005, 1.575 + j * 0.545, { size: [0.033, 0.009, 0.033], glow: 1.25 });
    }
  }
  trim.dispose(); fabric.dispose();
}

/** Two layers of rooftops seen through the open back of the terrace. */
function city(c: Clay): void {
  const random = rngFrom(260), plane = new THREE.PlaneGeometry(1, 1);
  c.add(plane, "#342551", 0, -4.25, -8.7, { size: [55, 5.5, 1], top: "#e87391", glow: 0.76 });
  c.add(plane, "#e87391", 0, -0.38, -8.7, { size: [55, 2.24, 1], top: "#774f9b", glow: 0.76 });
  c.add(plane, "#774f9b", 0, 1.97, -8.7, { size: [55, 2.46, 1], top: "#272654", glow: 0.76 });
  c.add(plane, "#272654", 0, 11.6, -8.7, { size: [55, 16.8, 1], top: "#100f26", glow: 0.76 });
  c.add(ball(19), "#ffddb3", -5.15, 1.62, -8.35, { size: 0.61, glow: 1.2 });
  for (let i = 0; i < 48; i++) {
    const r = 0.014 + random() * 0.025;
    c.add(plane, "#ffe8cd", (random() - 0.5) * 22, 1 + random() * 4, -8.6, { turn: [0, 0, PI / 4], size: [r, r * 2, 1], glow: 1.4 });
  }
  for (const near of [false, true]) {
    const z = near ? -5.8 : -7.6, wall = near ? "#272445" : "#493766";
    for (let left = -16; left < 16;) {
      const w = 0.7 + random() * 1.22, x = left + w / 2, y = random() * 1.75 - (near ? 0.8 : 0.25);
      c.add(plane, wall, x, y - 3.5, z, { size: [w, 7, 1], top: near ? "#413768" : "#755281", glow: 0.85 });
      if (random() < 0.65) c.add(plane, wall, x - w * 0.12, y + 0.13, z, { size: [w * 0.6, 0.26, 1], glow: 1 });
      for (let col = 0.2; col < w - 0.1; col += 0.32) for (let row = 0; row < 7; row++) {
        if (random() < 0.68) continue;
        c.add(plane, random() < 0.7 ? "#ffc586" : "#91a4e1", left + col, y - 0.24 - row * 0.39, z + 0.015, { size: [0.115, 0.18, 1], glow: 0.27 + random() * 0.35 });
      }
      left += w + 0.035;
    }
  }
  plane.dispose();
  for (let i = -10; i <= 10; i++) c.add(rod(0.04, 1.07, 0.04, 7), "#a46760", i * 0.82, 0.37, -4.18);
  for (const side of SIDES) c.add(bevel(6.6, 0.13, 0.18), GOLD, side * 5.2, 0.91, -4.18);
}

/** Pleats flare at the hem and at the top, then gather into a brass tie. */
function drape(c: Clay, side: number): void {
  const g = new THREE.PlaneGeometry(1, 1, 24, 16), p = g.attributes.position, rgb = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, fold = Math.cos(PI * 8 * u);
    const spread = Math.abs(v - 0.38) ** 1.45, w = 0.45 + spread * 1.8;
    p.setXYZ(i, side * (2.21 - spread * 0.42) + (u - 0.5) * w, 0.08 + v * 3.34 + 0.055 * fold, -3.61 + fold * (0.055 + spread * 0.16));
    const k = 0.72 + 0.28 * fold;
    rgb.push(k, k, k);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.computeVertexNormals();
  c.add(g, "#75133f", 0, 0, 0, { top: "#f24572" }); g.dispose();
  c.add(rod(0.064, 1.53, 0.064, 10), GOLD, side * 2.02, 3.45, -3.58, { turn: [0, 0, PI / 2] });
  for (const x of [1.25, 2.79]) c.add(ball(8), GOLD, side * x, 3.45, -3.58, { size: 0.114 });
  c.add(puck(0.32, 0.16, 0.025, 12), GOLD, side * 2.15, 1.35, -3.62, { size: [1, 1, 0.6], metal: true });
  c.add(rod(0.11, 0.38, 0.037, 8), GOLD, side * 1.96, 1.11, -3.43);
  c.add(ball(8), "#ffc465", side * 1.96, 1.32, -3.42, { size: 0.083 });
}

function heartShape(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.48);
  s.bezierCurveTo(0.16, -0.31, 0.51, -0.09, 0.51, 0.17);
  s.bezierCurveTo(0.51, 0.47, 0.16, 0.54, 0, 0.31);
  s.bezierCurveTo(-0.16, 0.54, -0.51, 0.47, -0.51, 0.17);
  s.bezierCurveTo(-0.51, -0.09, -0.16, -0.31, 0, -0.48);
  return new THREE.ExtrudeGeometry(s, { curveSegments: 7, depth: 0.08, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }).translate(0, 0, -0.04);
}

function marquee(c: Clay, light: Clay, heart: THREE.BufferGeometry): THREE.Group {
  const face = new THREE.Shape();
  face.moveTo(-2, 0); face.lineTo(2, 0); face.lineTo(2, 1.74); face.absellipse(0, 1.74, 2, 1.64, 0, PI, false); face.closePath();
  const back = new THREE.ShapeGeometry(face, 20);
  c.add(back, "#39204e", 0, 0, -4.09, { top: "#814077", glow: 0.85 }); back.dispose();
  for (const [radius, thickness, color, z] of [[2.03, 0.18, "#842740", -3.97], [2.12, 0.046, GOLD, -3.83], [1.88, 0.043, "#ffbd69", -3.83]] as const) {
    const arc = new THREE.TorusGeometry(radius, thickness, 7, 40, PI);
    c.add(arc, color, 0, 1.74, z, { size: [1, 0.82, 1] }); arc.dispose();
  }
  for (let i = 0; i <= 22; i++) {
    const a = i / 22 * PI, x = Math.cos(a) * 2, y = 1.74 + Math.sin(a) * 1.64;
    c.add(ball(7), CREAM, x, y, -3.78, { size: 0.072, glow: 2.2 });
    glow(light, x, y, -3.69, 0.34, "#ff9236");
  }
  for (const side of SIDES) {
    drape(c, side);
    for (let i = 0; i < 3; i++) {
      const x = side * (1.21 + (i % 2) * 0.38), y = 0.92 + i * 0.59;
      c.add(bevel(0.13, 0.13, 0.045), "#ffc277", x, y, -4.02, { size: [1, 1.2, 1], turn: [0, 0, PI / 4], glow: 1.1 });
    }
    const points = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14, x = side * (2.81 + u * 5.22), y = 3.45 - 0.62 * Math.sin(PI * u) - u * 0.47;
      points.push(new THREE.Vector3(x, y, -3.55));
      if (i === 0) continue;
      c.add(rod(0.032, 0.12, 0.032, 6), "#704358", x, y - 0.06, -3.55);
      c.add(ball(7), i % 3 ? CREAM : "#ff996e", x, y - 0.17, -3.55, { size: [0.071, 0.095, 0.071], glow: 2.1 });
      glow(light, x, y - 0.14, -3.46, 0.36, "#ff9542");
    }
    const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 22, 0.018, 5);
    c.add(cord, "#452842", 0, 0, 0); cord.dispose();
    c.add(rod(0.07, 3.21, 0.07, 10), "#713757", side * 8.03, 1.46, -3.55);
  }
  const sign = new Clay();
  sign.add(heart, "#842340", 0, 0, 0, { size: 1.26, glow: 1 });
  sign.add(heart, "#ffd682", 0, 0, 0.045, { size: 1.14, glow: 1.6 });
  sign.add(heart, "#ff306d", 0, 0, 0.096, { size: 1, top: "#ff7890", glow: 1.4 });
  sign.add(ball(8), "#fff0db", -0.29, 0.27, 0.185, { size: [0.088, 0.044, 0.026], turn: [0, 0, 0.52], glow: 2 });
  const badge = sign.bake(false);
  badge.position.set(0, 3.74, -3.69); badge.rotation.x = -0.48;
  glow(light, 0, 3.83, -3.49, 1.05, "#ff335c");
  return badge;
}

/** Pleated lampshade, brass pedestal and the light falling onto the table. */
function lamp(c: Clay, light: Clay, x: number, y: number, z: number): void {
  c.add(puck(0.13, 0.045, 0.012, 10), GOLD, x, y + 0.023, z, { metal: true });
  c.add(rod(0.033, 0.38, 0.026, 8), GOLD, x, y + 0.22, z);
  c.add(rod(0.225, 0.24, 0.134, 10), "#ffe199", x, y + 0.44, z, { top: "#fa8350", glow: 1.5 });
  c.add(rod(0.23, 0.028, 0.225, 10), CREAM, x, y + 0.32, z, { glow: 1.7 });
  c.add(ball(7), GOLD, x, y + 0.58, z, { size: 0.048, metal: true });
  glow(light, x, y + 0.52, z + 0.18, 0.7, "#ff9f45");
  glow(light, x, y + 0.006, z, 0.55, "#ff9f45", true);
}

function drink(c: Clay, x: number, y: number, z: number, side: number): void {
  c.add(rod(0.145, 0.024, 0.14, 12), CREAM, x, y + 0.012, z);
  c.add(rod(0.077, 0.31, 0.119, 10), "#ff7a56", x, y + 0.18, z, { top: side > 0 ? "#ffc951" : "#ff4582", glow: 0.97 });
  c.add(rod(0.119, 0.027, 0.119, 10), "#ffecdc", x, y + 0.34, z);
  c.add(rod(0.014, 0.27, 0.014, 5), "#f6ffff", x + side * 0.067, y + 0.41, z, { turn: [0, 0, -side * 0.28] });
  c.add(ball(7), "#ce1a40", x - side * 0.081, y + 0.37, z, { size: 0.062 });
}

function counter(c: Clay, light: Clay, heart: THREE.BufferGeometry): void {
  c.add(bevel(4.5, 0.45, 2.67, 0.13), "#65294a", 0, 0.075, -2.8);
  c.add(bevel(3.92, 0.89, 0.81, 0.1), "#4c2548", 0, 0.36, -1.85);
  for (let i = -10; i <= 10; i++) c.add(bevel(0.171, 0.66, 0.11, 0.035), "#993e50", i * 0.18, 0.44, -1.42, { top: "#dc6262" });
  c.add(bevel(3.96, 0.095, 0.94), GOLD, 0, 0.12, -1.85, { metal: true });
  c.add(bevel(4.09, 0.076, 0.98), "#ffba6b", 0, 0.802, -1.85, { glow: 1.18 });
  c.add(bevel(4.21, 0.17, 1.04), "#ad5052", 0, 0.915, -1.85, { top: "#e59876" });
  c.add(heart, GOLD, 0, 0.445, -1.33, { size: 0.67 });
  c.add(heart, "#ff4978", 0, 0.445, -1.286, { size: 0.52, glow: 1.45 });
  for (const side of SIDES) for (let i = 0; i < 3; i++) {
    c.add(bevel(0.89 - i * 0.18, 0.047, 0.06), GOLD, side * (0.87 - i * 0.09), 0.59 - i * 0.14, -1.34);
  }
  lamp(c, light, -1.65, 1, -1.85);
  drink(c, 1.56, 1, -1.84, 1);
}

function stool(c: Clay, x: number, z: number, color: string): void {
  c.add(puck(0.31, 0.07, 0.02, 12), "#764259", x, -0.115, z);
  c.add(rod(0.087, 0.53, 0.054, 9), GOLD, x, 0.15, z, { metal: true });
  c.add(puck(0.363, 0.07, 0.02, 14), GOLD, x, 0.405, z);
  c.add(puck(0.364, 0.18, 0.055, 14), color, x, 0.52, z);
}

function coffee(c: Clay, x: number, z: number, side: number): void {
  c.add(puck(0.245, 0.045, 0.012, 14), CREAM, x, 0.86, z);
  c.add(puck(0.15, 0.19, 0.019, 14, 0.11), "#fff5db", x, 0.971, z);
  c.add(rod(0.124, 0.012, 0.124, 14), "#70332e", x, 1.069, z);
  const handle = new THREE.TorusGeometry(0.069, 0.021, 5, 12);
  c.add(handle, CREAM, x + side * 0.153, 0.99, z); handle.dispose();
}

function table(c: Clay, light: Clay, x: number, z: number, side: number): void {
  c.add(puck(0.35, 0.075, 0.02, 12), "#683549", x, -0.11, z);
  c.add(rod(0.12, 0.81, 0.078, 12), GOLD, x, 0.3, z, { metal: true });
  c.add(puck(0.73, 0.076, 0.015, 20), GOLD, x, 0.69, z);
  c.add(puck(0.75, 0.114, 0.04, 20), "#de8e72", x, 0.783, z, { top: "#ffe0bb" });
  lamp(c, light, x + side * 0.31, 0.84, z - 0.18);
  if ((side < 0) === (z < 0)) coffee(c, x - side * 0.32, z + 0.13, -side);
  else drink(c, x - side * 0.33, 0.84, z + 0.13, side);
}

/** Broad tropical leaves above a fluted terracotta pot. */
function palm(c: Clay, x: number, z: number): void {
  c.add(puck(0.39, 0.65, 0.04, 10, 0.29), "#8f404c", x, 0.175, z, { top: "#cc6d57" });
  c.add(puck(0.43, 0.11, 0.02, 10), GOLD, x, 0.48, z);
  c.add(puck(0.36, 0.05, 0.01, 10), "#382337", x, 0.53, z);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, lean = i < 4 ? 0.33 : 0.99, r = Math.sin(lean) * 0.46;
    const tilt = Math.asin(Math.sin(lean) * Math.sin(a)), pitch = Math.atan2(Math.sin(lean) * Math.cos(a), Math.cos(lean));
    c.add(ball(6), i % 2 ? "#17675f" : "#244869", x + Math.sin(a) * r, 0.56 + Math.cos(lean) * 0.48, z + Math.cos(a) * r, {
      top: i % 2 ? "#67dfa5" : "#39afac", turn: [pitch, 0, -tilt], size: [0.17, i < 4 ? 0.66 : 0.5, 0.078],
    });
  }
}

function booths(c: Clay, light: Clay): void {
  for (const side of SIDES) {
    const x = side * 4.25, fabric = side < 0 ? "#d94369" : "#207d88", piping = side < 0 ? "#ff8e88" : "#54d1b4";
    c.add(bevel(3.14, 0.61, 0.93, 0.12), PLUM, x, 0.16, -3.49);
    c.add(bevel(3.1, 0.24, 1.04, 0.12), fabric, x, 0.49, -3.44, { top: piping });
    for (let i = -4; i <= 4; i++) {
      const h = 1.09 - 0.025 * i * i;
      c.add(bevel(0.344, h, 0.34, 0.1), fabric, x + 0.342 * i, 0.49 + h / 2, -3.79, { top: piping, turn: [-0.12, 0, 0] });
      if (!(i % 2)) c.add(ball(6), GOLD, x + 0.342 * i, 0.54 + h * 0.5, -3.605, { size: 0.043 });
    }
    for (const end of SIDES) c.add(bevel(0.29, 0.72, 1.08, 0.095), fabric, x + end * 1.49, 0.53, -3.46);
    table(c, light, x, -2.33, side);
    stool(c, x + side * 0.57, -1.45, fabric);
    stool(c, x - side * 0.6, -1.4, fabric);
    palm(c, side * 6.72, -3.2);
    table(c, light, side * 6.69, 0.43, side);
    for (const end of SIDES) stool(c, side * 6.35, 0.43 + end * 1.19, fabric);
    palm(c, side * 5.94, 3.63);
  }
}

/** A rooftop date. Only the heart and the pools of light respond to the reveal. */
export class Cafe {
  private readonly room = new THREE.Group();
  private readonly badge: THREE.Group;
  private readonly glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  private time = 0;
  private lit = 0;

  constructor(root: THREE.Group) {
    const c = new Clay(), light = new Clay(), heart = heartShape();
    city(c); floor(c); booths(c, light); counter(c, light, heart);
    this.badge = marquee(c, light, heart);
    heart.dispose();
    this.room.add(c.bake(), this.badge, new THREE.Mesh(light.shape(), this.glowMaterial));
    root.add(this.room);
    this.update(0, false);
  }

  update(dt: number, revealed: boolean): void {
    this.time += dt;
    this.lit += ((revealed ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 9));
    const beat = Math.max(0, Math.sin(this.time * 5)) ** 4;
    this.badge.scale.setScalar(0.65 + 0.025 * beat + this.lit * (0.06 + 0.036 * beat));
    this.glowMaterial.color.setScalar(0.56 + 0.05 * beat + this.lit * 0.36);
  }

  dispose(): void {
    this.room.removeFromParent();
    // Clay shares its materials and primitives across stages. Only the baked geometries belong to us.
    this.room.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.glowMaterial.dispose();
    this.room.clear();
  }
}
