import * as THREE from "three";
import { ball, star } from "../../../../core/client/clay.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { release } from "../release.ts";
import { G, mat, put } from "../shapes.ts";
import { bake } from "./bits.ts";

type Point = [number, number, number];
const sides = [-1, 1], ink = "#271935", cream = "#fff4d9", white = "#fffaf5", gold = "#ffc449";
const enamel = (color: string) => color === gold ? mat(color, { rough: 0.32, metal: 0.32 }) : mat(color);
const group = (to: THREE.Group, x: number, y: number, z: number) => {
  const part = new THREE.Group();
  to.add(part);
  part.position.set(x, y, z);
  return part;
};
const oval = (to: THREE.Group, color: string, x: number, y: number, z: number, w: number, h = w, d = w) =>
  put(to, Math.max(w, h, d) < 0.065 ? ball(8) : Math.max(w, h, d) < 0.26 ? ball(12) : G.ball, enamel(color), x, y, z, [w, h, d]);
const block = (to: THREE.Group, color: string, x: number, y: number, z: number, w: number, h: number, d: number) =>
  put(to, bevel(w, h, d, 0.045), enamel(color), x, y, z);
const hoop = (to: THREE.Group, color: string, x: number, y: number, z: number, w: number, h = w) => {
  put(to, G.ring, enamel(color), x, y, z, [w, w, h]).rotation.x = Math.PI / 2;
};

// Only the merged shapes go to the renderer. The shared primitives stay in the kit.
class Parts extends THREE.Group {
  private offcuts: THREE.BufferGeometry[] = [];
  cord(color: string, radius: number, ...points: Point[]) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const shape = new THREE.TubeGeometry(path, points.length * 3, radius, 8);
    this.offcuts.push(shape);
    return put(this, shape, enamel(color));
  }
  badge(path: THREE.Shape, color: string, x: number, y: number, z: number, size: number) {
    const shape = new THREE.ExtrudeGeometry(path, { depth: 0.1, bevelSize: 0.07, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 6 });
    this.offcuts.push(shape);
    return put(this, shape, enamel(color), x, y, z, size);
  }
  finish(shadow = true) {
    bake(this, shadow);
    for (const shape of this.offcuts) shape.dispose();
    this.offcuts.length = 0;
    return this;
  }
}

function flower(to: THREE.Group, color: string, x: number, y: number, z: number, size: number) {
  const bloom = group(to, x, y, z);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    oval(bloom, color, Math.sin(a) * size * 0.54, Math.cos(a) * size * 0.54, 0, size * 0.32, size * 0.49, size * 0.23).rotation.z = -a;
  }
  oval(bloom, gold, 0, 0, size * 0.22, size * 0.37);
  return bloom;
}

// Lumi floats just clear of the stool, holding a little rangefinder with both hands.
function lumi(body: Parts, head: Parts, hands: Parts) {
  const mist = "#c3f5ff", lilac = "#8faef6", plum = "#63388c", berry = "#de4a84";
  oval(body, mist, 0, 0.64, 0, 0.6, 0.56, 0.48);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 2 * i / 9;
    oval(body, i % 3 ? "#aadfff" : "#b9edff", Math.sin(a) * 0.46, 0.28 + 0.05 * Math.cos(a * 3), Math.cos(a) * 0.31, 0.2, 0.23, 0.2);
  }
  oval(head, mist, 0, 0, 0, 0.76, 0.74, 0.65);
  oval(head, mist, 0, -0.29, -0.03, 0.78, 0.4, 0.59);
  const beret = group(head, -0.13, 0.6, -0.02);
  beret.rotation.z = 0.2;
  oval(beret, plum, 0, 0, 0, 0.62, 0.16, 0.57);
  oval(beret, "#9054bb", -0.06, 0.14, 0, 0.67, 0.24, 0.6);
  oval(beret, plum, -0.09, 0.36, 0, 0.085, 0.09, 0.085);
  put(head, star(), enamel(gold), -0.44, 0.59, 0.54, 0.13).rotation.z = 0.19;
  oval(body, berry, 0, 0.87, 0.12, 0.64, 0.14, 0.5);
  oval(body, "#ff8aa3", 0.49, 0.73, 0.41, 0.12, 0.32, 0.08).rotation.z = 0.53;
  for (const s of sides) {
    body.cord(plum, 0.036, [s * 0.47, 0.9, 0.39], [s * 0.43, 0.76, 0.56], [s * 0.36, 0.59, 0.68]);
    oval(hands, lilac, s * 0.55, 0.55, 0.31, 0.19, 0.21, 0.32).rotation.x = 0.45;
    oval(hands, mist, s * 0.46, 0.49, 0.67, 0.18, 0.18, 0.2);
    oval(hands, mist, s * 0.39, 0.55, 0.8, 0.07, 0.12, 0.071).rotation.z = s * 0.45;
  }
  const camera = group(hands, 0, 0.52, 0.71);
  camera.rotation.x = -0.32;
  block(camera, ink, 0, 0, 0, 0.81, 0.45, 0.23);
  block(camera, "#ffa95a", 0, 0.13, 0.009, 0.82, 0.17, 0.235);
  block(camera, white, -0.25, 0.137, 0.125, 0.18, 0.079, 0.05);
  block(camera, ink, -0.13, 0.23, 0, 0.23, 0.09, 0.18);
  put(camera, puck(0.08, 0.06), mat(berry), 0.26, 0.245, 0);
  put(camera, puck(0.19, 0.16, 0.02, 24), mat(ink), 0.025, -0.02, 0.16).rotation.x = Math.PI / 2;
  hoop(camera, gold, 0.025, -0.02, 0.24, 0.155);
  oval(camera, "#22589b", 0.025, -0.02, 0.248, 0.137, 0.137, 0.056);
  oval(camera, "#a2efff", -0.017, 0.023, 0.295, 0.052, 0.035, 0.017).rotation.z = 0.64;
}

// Otto has a pair of arms for serving and six for keeping his balance.
function otto(body: Parts, head: Parts, hands: Parts) {
  const coral = "#ff715c", pale = "#ffbb8e", wine = "#853046", blue = "#293655";
  oval(body, blue, 0, 0.54, 0, 0.6, 0.52, 0.48);
  oval(body, cream, 0, 0.57, 0.31, 0.43, 0.44, 0.22);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const z = i * 0.49 - 0.43, x = i === 1 ? 1.03 : 0.68, y = 0.31 + 0.1 * (i % 2);
      body.cord(coral, 0.143, [s * 0.21, 0.42, 0], [s * x * 0.64, 0.16, z], [s * x, y, z], [s * (x - 0.07), y + 0.12, z]);
      oval(body, coral, s * (x - 0.07), y + 0.12, z, 0.143);
      for (let j = 0; j < 3; j++) oval(body, pale, s * x * (0.62 + 0.16 * j), 0.16 + j * j * 0.024, z + 0.13, 0.06);
    }
    const p: Point = [s * 0.91, s > 0 ? 0.94 : 0.77, 0.38];
    hands.cord(coral, 0.14, [s * 0.45, 0.74, 0.22], [s * 0.76, 0.61, 0.37], [s * 1.02, 0.71, 0.37], p);
    oval(hands, coral, ...p, 0.145);
    oval(hands, pale, s * 0.92, p[1], 0.505, 0.071, 0.069, 0.038);
    for (const y of [0.42, 0.56]) oval(body, gold, s * 0.133, y, 0.54, 0.042);
    oval(body, wine, s * 0.18, 0.79, 0.58, 0.19, 0.12, 0.075).rotation.z = s * 0.36;
  }
  oval(body, "#de384d", 0, 0.79, 0.62, 0.105);
  const spoon = group(hands, 0.95, 0.94, 0.34);
  spoon.rotation.z = -0.22;
  put(spoon, G.tube, enamel(gold), 0, 0.18, 0, [0.039, 0.75, 0.039]);
  oval(spoon, gold, 0, 0.56, 0, 0.143, 0.21, 0.068);
  oval(spoon, "#ffedb5", -0.023, 0.59, 0.049, 0.089, 0.14, 0.022);
  oval(head, coral, 0, 0, 0, 0.762, 0.69, 0.65);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) oval(head, "#ff9476", s * (0.47 + i * 0.083), 0.3 - i * 0.07, 0.39 - i * 0.039, 0.065 - i * 0.009);
    head.cord(wine, 0.048, [0, -0.139, 0.672], [s * 0.11, -0.115, 0.683], [s * 0.245, -0.17, 0.633], [s * 0.338, -0.12, 0.594]);
    oval(head, wine, s * 0.125, -0.14, 0.665, 0.143, 0.071, 0.054).rotation.z = -s * 0.15;
  }
  const toque = group(head, -0.12, 0.56, -0.07);
  toque.rotation.z = 0.14;
  put(toque, puck(0.47, 0.39, 0.04, 24), mat(cream), 0, 0.07, 0);
  put(toque, puck(0.478, 0.063, 0.013, 24), mat(blue), 0, -0.04, 0);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7;
    oval(toque, white, Math.sin(a) * 0.36, 0.311, Math.cos(a) * 0.35, 0.268, 0.235, 0.255);
  }
  oval(toque, white, 0, 0.41, 0, 0.4, 0.2, 0.36);
}

// Ember sings into a striped brass microphone. The two wings frame the face.
function ember(body: Parts, head: Parts, hands: Parts) {
  const red = "#e74451", cherry = "#a31f4b", apricot = "#ffb15e", velvet = "#552456";
  oval(body, velvet, 0, 0.53, 0, 0.59, 0.53, 0.48);
  oval(body, apricot, 0, 0.55, 0.29, 0.36, 0.42, 0.21);
  oval(head, red, 0, 0, 0, 0.74, 0.68, 0.65);
  oval(head, apricot, 0, -0.232, 0.544, 0.409, 0.237, 0.241);
  for (const s of sides) {
    const wing = new THREE.Shape();
    wing.moveTo(0, 0);
    wing.quadraticCurveTo(s * 0.25, 1.22, s * 1.02, 1.33);
    wing.quadraticCurveTo(s * 0.84, 0.98, s * 1.02, 0.63);
    wing.quadraticCurveTo(s * 0.64, 0.63, s * 0.65, 0.21);
    wing.quadraticCurveTo(s * 0.32, 0.44, 0, 0);
    body.badge(wing, cherry, s * 0.31, 0.49, -0.34, 0.86);
    body.cord(red, 0.06, [s * 0.32, 0.48, -0.24], [s * 0.62, 1.18, -0.22], [s * 1.18, 1.63, -0.25]);
    body.cord("#ff8b56", 0.038, [s * 0.54, 0.73, -0.18], [s * 0.81, 1.14, -0.17], [s * 1.16, 1.59, -0.19]);
    oval(body, red, s * 0.373, 0.144, 0.23, 0.238, 0.144, 0.22);
    oval(body, cherry, s * 0.34, 0.73, 0.39, 0.14, 0.34, 0.093).rotation.z = -s * 0.78;
    oval(head, cherry, s * 0.132, -0.121, 0.75, 0.048, 0.035, 0.03).rotation.z = -s * 0.38;
    oval(head, red, s * 0.677, 0.124, -0.028, 0.312, 0.14, 0.147).rotation.z = s * 0.61;
    oval(head, apricot, s * 0.72, 0.15, 0.067, 0.201, 0.08, 0.055).rotation.z = s * 0.61;
    put(head, G.cone, mat(cream), s * 0.49, 0.655, -0.13, [0.18, 0.656, 0.18]).rotation.z = -s * 0.36;
    oval(head, gold, s * 0.432, 0.51, -0.13, 0.165, 0.08, 0.168).rotation.z = -s * 0.36;
    hoop(head, gold, s * 0.804, -0.018, 0.085, 0.092, 0.125);
    put(head, star(), enamel(gold), s * 0.813, -0.148, 0.117, 0.075);
  }
  for (let i = 0; i < 3; i++) {
    const tuft = group(head, 0.17 - i * 0.19, 0.687 + (i % 2) * 0.105, 0.005);
    tuft.rotation.z = -0.44;
    oval(tuft, i === 1 ? gold : "#ff7836", 0, 0, 0, 0.144, 0.29, 0.252);
  }
  put(body, star(), enamel(gold), 0, 0.679, 0.539, 0.163);
  hands.cord(red, 0.135, [-0.446, 0.788, 0.124], [-0.678, 0.577, 0.294], [-0.866, 0.928, 0.446]);
  hands.cord(red, 0.135, [0.446, 0.788, 0.124], [0.653, 0.465, 0.334], [0.449, 0.614, 0.525]);
  oval(hands, red, 0.444, 0.614, 0.53, 0.169);
  oval(hands, red, -0.866, 0.93, 0.455, 0.172);
  const mic = group(hands, -0.864, 0.96, 0.556);
  mic.rotation.z = -0.285;
  put(mic, G.tube, mat(velvet), 0, 0.084, 0, [0.061, 0.564, 0.061]);
  put(mic, puck(0.096, 0.084), enamel(gold), 0, 0.208, 0);
  oval(mic, gold, 0, 0.382, 0, 0.171, 0.222, 0.156);
  for (let i = -1; i <= 1; i++) block(mic, ink, 0, 0.38 + i * 0.073, 0.146 - Math.abs(i) * 0.014, 0.211, 0.028, 0.034);
}

function fern(body: Parts, head: Parts, hands: Parts) {
  const leaf = "#54c881", lime = "#9ce061", mint = "#adffd0", teal = "#166969", red = "#ff5b56";
  oval(body, teal, 0, 0.617, 0, 0.556, 0.549, 0.428);
  oval(body, "#2c9b82", 0, 0.622, 0.276, 0.394, 0.44, 0.188);
  oval(head, leaf, 0, 0, 0, 0.698, 0.803, 0.65);
  for (const s of sides) {
    oval(body, white, s * 0.307, 0.153, 0.179, 0.248, 0.153, 0.295);
    oval(body, red, s * 0.307, 0.105, 0.218, 0.252, 0.1, 0.297);
    block(body, gold, s * 0.265, 0.721, 0.422, 0.083, 0.081, 0.064);
    oval(head, "#3ab278", s * 0.386, 0, -0.013, 0.36, 0.69, 0.435);
    for (let i = -1; i <= 1; i++) {
      const x = s * (0.735 - Math.abs(i) * 0.059);
      put(head, G.cone, mat(cream), x, i * 0.284, 0.113, [0.049, 0.164, 0.049]).rotation.z = -s * (Math.PI / 2 - i * 0.39);
      oval(head, mint, s * (0.567 - i * i * 0.036), i * 0.215, 0.413, 0.03, 0.053, 0.032);
    }
    const y = s < 0 ? 1.169 : 0.88;
    hands.cord(leaf, 0.155, [s * 0.474, 0.704, 0.03], [s * 0.872, 0.593, 0.11], [s * 0.969, y, 0.139]);
    oval(hands, leaf, s * 0.969, y, 0.139, 0.155);
    put(hands, puck(0.176, 0.109), mat(cream), s * 0.966, y - 0.104, 0.14);
    put(hands, puck(0.179, 0.044), mat(red), s * 0.966, y - 0.105, 0.14);
  }
  const band = group(head, 0, 0.456, 0);
  band.rotation.z = -0.072;
  put(band, puck(0.55, 0.188, 0.035, 32, 0.66), mat(cream), 0, 0, 0).scale.z = 0.96;
  put(band, puck(0.597, 0.075, 0.013, 32, 0.64), mat(red), 0, 0, 0).scale.z = 0.968;
  for (const s of sides) oval(head, lime, -0.502 + s * 0.188, 0.645, 0.196, 0.086, 0.251, 0.09).rotation.z = -s * 0.72;
  flower(head, "#ff6786", -0.5, 0.596, 0.411, 0.297);
  flower(body, cream, 0, 0.498, 0.47, 0.17);
  for (let i = -1; i <= 1; i++) {
    const x = 0.924 + i * 0.172, y = 1.33 - Math.abs(i) * 0.123;
    hands.cord(teal, 0.026, [0.964, 0.638, 0.279], [0.97, 0.927, 0.276], [x, y, 0.346]);
    flower(hands, ["#ff873a", cream, "#ff5685"][i + 1], x, y, 0.363, 0.173).rotation.x = -0.35;
  }
  oval(hands, lime, 1.072, 1.002, 0.264, 0.091, 0.179, 0.071).rotation.z = -0.68;
}

// Cosmo keeps a model of home tucked between the gloves.
function cosmo(body: Parts, head: Parts, hands: Parts) {
  const fur = "#ffe2bb", pink = "#ff8c99", navy = "#203263", blue = "#527add", sky = "#51e4fc";
  block(body, navy, 0, 0.654, -0.323, 1.38, 0.882, 0.567);
  oval(body, white, 0, 0.61, 0, 0.622, 0.555, 0.54);
  put(body, puck(0.591, 0.145), mat(blue), 0, 0.84, 0);
  oval(head, white, 0, 0, -0.103, 0.848, 0.798, 0.724);
  oval(head, navy, 0, 0, 0.171, 0.797, 0.719, 0.458);
  hoop(head, gold, 0, 0, 0.342, 0.699, 0.628);
  oval(head, fur, 0, -0.018, 0.278, 0.661, 0.589, 0.409);
  for (const s of sides) {
    const ear = group(head, s * 0.334, 0.877, -0.016);
    ear.rotation.z = s < 0 ? 0.57 : -0.185;
    oval(ear, fur, 0, 0, 0, 0.18, 0.485, 0.146);
    oval(ear, pink, 0, 0.039, 0.09, 0.106, 0.392, 0.064);
    for (const [x, r, color] of [[0.815, 0.243, navy], [0.899, 0.188, blue], [0.957, 0.115, sky]] as const) {
      put(head, puck(r, 0.128, 0.03, 20), mat(color), s * x, 0, 0).rotation.z = Math.PI / 2;
    }
    oval(head, white, s * 0.116, -0.186, 0.649, 0.162, 0.126, 0.068);
    oval(body, navy, s * 0.311, 0.155, 0.185, 0.227, 0.155, 0.271);
    oval(hands, white, s * 0.632, 0.581, 0.208, 0.223, 0.245, 0.3);
    oval(hands, blue, s * 0.494, 0.534, 0.483, 0.157, 0.193, 0.17);
    oval(hands, white, s * 0.327, 0.523, 0.629, 0.193, 0.18, 0.17);
    oval(hands, white, s * 0.258, 0.63, 0.72, 0.073, 0.108, 0.081).rotation.z = -s * 0.42;
  }
  oval(head, pink, 0, -0.125, 0.709, 0.088, 0.058, 0.042);
  head.cord(navy, 0.025, [-0.838, 0.075, 0], [-0.916, 0.335, -0.021], [-0.982, 0.555, 0]);
  put(head, star(), enamel(gold), -0.982, 0.584, 0, 0.137);
  const planet = group(hands, 0, 0.536, 0.784);
  planet.rotation.set(0.215, -0.08, 0.318);
  oval(planet, blue, 0, 0, 0, 0.228);
  put(planet, G.ring, mat(gold), 0, 0, 0, [0.338, 0.23, 0.338]);
  oval(planet, sky, -0.068, 0.075, 0.194, 0.065, 0.048, 0.034);
}

const guests = [lumi, otto, ember, fern, cosmo];
const faces = [
  { height: 1.41, spacing: 0.289, pupil: "#533480", iris: "#8170d4", smileY: -0.164, smileZ: 0.64 },
  { height: 1.30, spacing: 0.264, pupil: ink, iris: "#78304d", smileY: -0.279, smileZ: 0.603 },
  { height: 1.36, spacing: 0.283, pupil: ink, iris: "#ee743b", smileY: -0.261, smileZ: 0.792 },
  { height: 1.36, spacing: 0.254, pupil: "#163946", iris: "#2b9283", smileY: -0.181, smileZ: 0.646 },
  { height: 1.24, spacing: 0.273, pupil: "#342741", iris: "#82515a", smileY: -0.255, smileZ: 0.717 },
];

function portrait(id: number) {
  const root = new THREE.Group(), head = group(root, 0, faces[id].height, 0);
  const body = new Parts(), skull = new Parts(), hands = new Parts(), eyes = new Parts(), hearts = new Parts(), smile = new Parts();
  guests[id](body, skull, hands);
  const { spacing, pupil, iris, smileY, smileZ } = faces[id];
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.94);
  heart.bezierCurveTo(-0.49, -0.42, -1.06, -0.04, -0.94, 0.45);
  heart.bezierCurveTo(-0.86, 0.87, -0.36, 1.01, 0, 0.52);
  heart.bezierCurveTo(0.36, 1.01, 0.86, 0.87, 0.94, 0.45);
  heart.bezierCurveTo(1.06, -0.04, 0.49, -0.42, 0, -0.94);
  const brows: THREE.Mesh[] = [];
  for (const s of sides) {
    const x = s * spacing, z = id === 4 ? 0.644 : 0.589;
    const cheek = oval(skull, id === 2 ? "#ff8e6e" : "#ff93a1", s * 0.434, -0.118, id === 4 ? 0.571 : 0.505, 0.109, 0.063, 0.033);
    cheek.rotation.y = s * 0.52;
    const whiteEye = id === 1 || id === 2;
    if (whiteEye) oval(eyes, cream, x, 0, z, 0.147, 0.151, 0.084);
    const front = z + (whiteEye ? 0.063 : 0.01);
    const eye = group(eyes, x - s * (whiteEye ? 0.026 : 0), 0, front);
    eye.rotation.y = s * 0.22;
    const width = whiteEye ? 0.088 : 0.11, height = id === 0 ? 0.161 : whiteEye ? 0.113 : 0.137;
    oval(eye, pupil, 0, 0, 0, width, height, 0.069);
    oval(eye, iris, 0, -height * 0.49, 0.051, width * 0.64, height * 0.34, 0.016);
    oval(eye, white, -0.024, 0.041, 0.064, 0.036);
    oval(eye, white, 0.037, -0.027, 0.063, 0.016);
    if (id === 2) oval(eyes, ink, x + s * 0.128, 0.08, z + 0.022, 0.096, 0.029, 0.035).rotation.z = s * 0.44;
    hearts.badge(heart, cream, x, 0, z + 0.043, 0.177);
    hearts.badge(heart, "#f0235d", x, 0, z + 0.069, 0.15);
    oval(hearts, white, x - 0.072, 0.066, z + 0.094, 0.034, 0.024, 0.015);
    const brow = put(head, G.ball, mat(pupil), x, 0.261, z - 0.032, [0.105, id === 1 ? 0.041 : 0.029, 0.036], false);
    brow.rotation.y = s * 0.4;
    brows.push(brow);
  }
  smile.cord(ink, 0.025, [-0.143, 0.04, -0.014], [0, -0.038, 0], [0.143, 0.04, -0.014]);
  for (const s of sides) oval(smile, ink, s * 0.143, 0.04, -0.014, 0.025);
  smile.position.set(0, smileY, smileZ);
  eyes.position.y = hearts.position.y = 0.047;
  root.add(body.finish(), hands.finish());
  head.add(skull.finish(), eyes.finish(false), hearts.finish(false), smile.finish(false));
  root.visible = false;
  return { root, head, eyes, hearts, brows, smile, hands };
}

/** A single seat at the café. Local zero is the stool, with the player on the +z side. */
export class Sweetheart {
  readonly obj = new THREE.Group();
  private readonly cast = guests.map((_, i) => portrait(i));
  private guest = -1;
  private time = 0;
  private since = 0;
  private reaction = 0;

  constructor() {
    for (const actor of this.cast) this.obj.add(actor.root);
    this.update(0, 0, 0);
  }

  update(guest: number, reaction: number, dt: number): void {
    const id = this.cast[guest] ? guest : 0;
    const { root, head, eyes, hearts, brows, smile, hands } = this.cast[id];
    if (this.guest !== id) {
      if (this.guest >= 0) this.cast[this.guest].root.visible = false;
      root.visible = true;
      this.guest = id;
      this.time = this.since = 0;
    }
    if (reaction !== this.reaction) {
      this.reaction = reaction;
      this.since = 0;
    }
    this.time += dt;
    this.since += dt;
    const t = this.time, beat = this.since, flop = reaction < 0, like = reaction > 0, adore = reaction > 1;
    const breath = Math.sin(t * (2.43 + id * 0.15)), sway = Math.sin(t * 1.63 + id);
    const pop = Math.sin(Math.min(1, beat / 0.45) * Math.PI);
    const nod = like ? Math.sin(beat * 15) * Math.exp(-beat * 3) : 0;
    root.position.y = (id === 0 ? 0.048 + breath * 0.044 : 0) + (adore ? 0.125 : like ? 0.066 : 0) * pop;
    root.scale.y = 1 + breath * 0.012 - (flop ? 0.064 : 0) * pop;
    head.position.y = faces[id].height + breath * 0.019 + (flop ? -0.079 : adore ? 0.037 : 0);
    head.rotation.set(
      -0.42 + 0.025 * breath + (flop ? 0.135 : 0.19 * nod),
      sway * 0.075 + (flop ? 0.26 * Math.sin(19 * beat) * Math.exp(-beat * 3.2) : 0),
      sway * 0.043 + (flop ? -0.14 : like ? 0.1 : id === 0 ? -0.067 : 0), "YXZ",
    );
    hands.position.y = breath * 0.023 + (like ? 0.082 : flop ? -0.051 : 0) + nod * 0.052;
    hands.rotation.z = Math.sin(t * 2.8) * 0.019 + (like ? (id === 1 || id === 3 ? 0.077 : -0.068) * pop : 0);
    const blink = Math.abs(((t + 0.62) % (2.92 + id * 0.17)) - 2.01);
    eyes.visible = !adore;
    hearts.visible = adore;
    eyes.scale.y = Math.max(0.08, Math.min(1, blink * 11)) * (flop ? 0.68 : 1);
    hearts.scale.y = 1 + Math.sin(beat * 11) * 0.087;
    for (let i = 0; i < 2; i++) {
      const brow = brows[i];
      brow.rotation.z = sides[i] * (flop ? -0.44 : id === 2 ? 0.28 : id === 0 ? -0.19 : 0.08);
      brow.position.y = (id === 1 ? 0.231 : 0.261) + (like ? 0.047 : flop && i === 1 ? -0.034 : 0);
    }
    smile.scale.x = like ? 1.23 : flop ? 0.82 : 0.72;
    smile.scale.y = flop ? -1.2 : adore ? 1.49 : like ? 1.14 : 0.56;
  }

  dispose(): void {
    release(this.obj);
    this.obj.clear();
    this.cast.length = 0;
  }
}
