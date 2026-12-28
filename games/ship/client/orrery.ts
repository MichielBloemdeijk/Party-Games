import * as THREE from "three";
import { COLORS } from "../../../core/client/character.ts";
import type { Home } from "../schema.ts";
import { ball, box, cone, cyl, fab, free, fuse, glow, group, mesh } from "./kit.ts";
import { meadow } from "./nature.ts";

// A pocket version of the owner's planet for the table between wars.
// Keep the landmarks in their real places, with chunky silhouettes at this scale.
function globe(home: Home, color: string): THREE.Group {
  const grass = meadow(color).lerp(new THREE.Color("#40cc84"), 0.4), world = group();
  const surface = ball(1, 38), points = surface.attributes.position, tints = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  const shade = new THREE.Color("#146465"), light = new THREE.Color("#cef077"), tint = new THREE.Color(), v = new THREE.Vector3();
  const feet: THREE.Vector3[] = [];
  const up = new THREE.Vector3(0, 1, 0), crown = up.clone();
  for (const p of home.pieces.values()) {
    const n = new THREE.Vector3(p.x, p.z, p.y).normalize(), g = group();
    switch (p.what) {
      case "campfire":
        crown.copy(n);
        g.add(mesh(cyl(0.13, 0.19, 0.05, 9), "#b98757"), mesh(cone(0.06, 0.15), glow("#ffaf29"), [0, 0.09, 0]));
        break;
      case "hut":
        g.add(mesh(cyl(0.13, 0.14, 0.23, 8), "#fff0cd", [0, 0.1, 0]), mesh(cone(0.19, 0.17, 8), "#e64636", [0, 0.29, 0]));
        for (let i = 0; i < 4; i++) g.add(mesh(box(0.06, 0.08, 0.02), "#4b3461", [Math.sin(i * 1.57) * 0.13, 0.12, Math.cos(i * 1.57) * 0.13], [0, i * 1.57, 0]));
        break;
      case "flagpole":
        g.add(mesh(cyl(0.011, 0.016, 0.45, 7), "#fffbed", [0, 0.21, 0]), mesh(ball(0.025, 7), "#ffc432", [0, 0.45, 0]), mesh(box(0.21, 0.14, 0.023), home.flagBy ? COLORS[home.flagColor] ?? color : color, [0.105, 0.35, 0]));
        break;
      case "pond":
        g.add(mesh(ball(0.22, 14), "#62d8ff", [0, 0, 0], [0, 0, 0], [1, 0.22, 0.86]), mesh(ball(0.24, 14), "#ffe49a", [0, -0.02, 0], [0, 0, 0], [1, 0.21, 0.86]));
        break;
      case "flowers": case "bush":
        for (let i = 0; i < 3; i++) g.add(mesh(ball(i === 0 ? 0.053 : 0.035, 6), p.what === "bush" ? "#76b63c" : ["#ff9142", "#fc6598", "#fff4c4"][i], [0.07 * Math.cos(i * 2.1), 0.025, 0.07 * Math.sin(i * 2.1)]));
        break;
      case "mushroom":
        g.add(mesh(cyl(0.032, 0.05, 0.14, 8), "#fff2cc", [0, 0.05, 0]), mesh(ball(0.106, 9), "#f84252", [0, 0.14, 0], [0, 0, 0], [1, 0.65, 1]));
        for (let i = 0; i < 4; i++) g.add(mesh(ball(0.018, 6), "#fff5db", [0.076 * Math.cos(i * 1.57), 0.18, 0.076 * Math.sin(i * 1.57)]));
        break;
      case "tree": case "pine": case "palm": case "cactus":
        g.add(mesh(cyl(0.02, 0.035, 0.19, 6), "#a55936", [0, 0.08, 0]));
        if (p.what === "pine") g.add(mesh(cone(0.12, 0.22, 8), "#00644a", [0, 0.18, 0]), mesh(cone(0.088, 0.2, 8), "#14a26a", [0, 0.29, 0]));
        else if (p.what === "palm") for (let i = 0; i < 3; i++) g.add(mesh(ball(0.16, 7), "#19a95d", [0, 0.19, 0], [0, i * Math.PI / 3, 0], [1, 0.25, 0.36]));
        else g.add(mesh(ball(0.11, 9), "#168251", [0, 0.2, 0], [0, 0, 0], p.what === "tree" ? [1, 1.2, 1] : [0.56, 1.54, 0.56]));
        break;
      default: continue;
    }
    g.scale.setScalar(Math.min(1.6, p.size / 100));
    g.quaternion.setFromUnitVectors(up, n);
    g.position.copy(n).multiplyScalar(0.992);
    feet.push(n); world.add(g);
  }
  // Patches of dyed felt, darker around the foot of every tree.
  for (let i = 0; i < points.count; i++) {
    v.fromBufferAttribute(points, i);
    const patch = Math.sin(v.y * 8 + Math.sin(v.z * 7)) + Math.sin(v.x * 9 + home.seed) + Math.cos(v.z * 6);
    tint.copy(grass).lerp(patch > 0 ? light : shade, Math.abs(patch) * 0.16);
    for (const foot of feet) tint.multiplyScalar(1 - 0.52 * Math.max(0, 1 - v.distanceToSquared(foot) * 35));
    tints.setXYZ(i, tint.r, tint.g, tint.b);
  }
  surface.setAttribute("color", tints);
  world.add(mesh(surface, fab("#fff", "felt", { vertexColors: true })));
  world.quaternion.setFromUnitVectors(crown, up);
  const toy = group(world);
  for (let i = 0; i < 42; i++) {
    const a = i * Math.PI / 21;
    toy.add(mesh(ball(0.012, 6), "#fcebb4", [Math.sin(a), 0, Math.cos(a)], [0, a, 0.2], [3.8, 1, 1]));
  }
  fuse(toy);
  return toy;
}

/** A little enamel rocket running along a dotted path. */
function shuttle(): THREE.Group {
  const body = group(
    mesh(cyl(0.034, 0.034, 0.09, 12), "#fff6dd"),
    mesh(cone(0.035, 0.064, 12), "#f44835", [0, 0.077, 0]),
    mesh(cyl(0.019, 0.031, 0.024, 10), "#3c4167", [0, -0.057, 0]),
    mesh(cone(0.023, 0.063, 10), glow("#ffbd32"), [0, -0.096, 0], [Math.PI, 0, 0]),
  );
  for (const s of [-1, 1]) body.add(mesh(ball(0.018, 9), "#156eac", [0, 0.01, s * 0.029]), mesh(box(0.032, 0.05, 0.015), "#f44835", [s * 0.04, -0.036, 0], [0, 0, s * 0.52]));
  body.position.z = 0.47; body.rotation.z = -Math.PI / 2;
  const path = group(body);
  for (let i = 1; i < 40; i++) {
    const a = i * Math.PI / 20;
    path.add(mesh(ball(0.006, 6), glow("#ffdf85"), [-0.47 * Math.sin(a), 0, 0.47 * Math.cos(a)], [0, -a, 0], [2.4, 1, 1]));
  }
  fuse(path);
  return path;
}

export class Orrery {
  readonly obj = group();
  private top = group();
  private orbit = shuttle();
  private key = "";

  constructor() {
    this.top.scale.setScalar(0.275);
    this.top.rotation.x = 0.61;
    const tilt = group(this.orbit); tilt.rotation.set(0.24, 0, -0.24);
    this.obj.add(this.top, tilt);
  }

  update(home: Home, color: string, t: number): void {
    const key = [home.seed, home.rev, home.pieces.size, home.flagColor, home.flagBy, color].join();
    if (key !== this.key) {
      this.key = key;
      if (this.top.children.length) free(this.top.children[0]);
      this.top.add(globe(home, color));
    }
    this.top.rotation.y = t * 0.26;
    this.orbit.rotation.y = t * 0.84;
    this.obj.position.y = 1.26 + Math.sin(t * 1.5) * 0.018;
  }
}
