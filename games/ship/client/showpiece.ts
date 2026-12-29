import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Home } from "../schema.ts";
import { SHOWCASE, isAward, type Award, type Kind } from "../showcase.ts";
import { of, pad } from "./hull.ts";
import { ball, box, cone, cyl, free, fuse, glow, group, halos, mesh, ring, roughly } from "./kit.ts";

type Point = [number, number, number];
type Model = { obj: THREE.Group; tick(t: number): void };
const YELLOW = "#ffc847", AQUA = "#42f6db", PINK = "#fe597d", INK = "#222044";
const gold = () => of(YELLOW, "metal"), velvet = (c: string) => of(c, "felt"), trim = (c: string) => of(c, "painted");
const pair = [-1, 1], flat: Point = [Math.PI / 2, 0, 0];
const solid = (...bits: THREE.Object3D[]) => { const g = group(...bits); fuse(g); return g; };
function star(r: number, at: Point, color: THREE.Material) {
  const shape = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
    const d = i % 2 ? r * 0.52 : r;
    return new THREE.Vector2(Math.sin(i * Math.PI / 5) * d, Math.cos(i * Math.PI / 5) * d);
  }));
  return mesh(pad(shape, r * 0.27, r * 0.075), color, at);
}

/** A travelling star, a little solar system and a rocket that takes off and lands again. */
function trophy(key: Award): Model {
  const base = solid(mesh(cyl(0.3, 0.34, 0.11), trim(INK), [0, 0.055, 0]), mesh(cyl(0.26, 0.31, 0.05), gold(), [0, 0.13, 0]),
    mesh(cyl(0.17, 0.23, 0.07), trim("#6148bf"), [0, 0.19, 0]), mesh(ring(0.17, 0.014), glow(AQUA), [0, 0.23, 0], flat));
  if (key === "orbit") {
    const world = solid(mesh(ball(0.28, 22), of("#428ee2", "china")),
      ...Array.from({ length: 9 }, (_, i) => mesh(ball(0.1, 9), velvet("#7de397"),
        [0.23 * Math.cos(i * 2.4), Math.cos(i * 3.2) * 0.08 + Math.sin(i * 2.4) * 0.07, 0.23 * Math.sin(i * 2.4)], [0, -i * 2.4, i], [0.88, 1.18, 1]))),
      orbit = solid(mesh(ring(0.45, 0.027, 28), gold(), [0, 0, 0], flat), mesh(ball(0.09, 12), trim(PINK), [0.45, 0, 0]),
        mesh(ball(0.055, 10), glow(YELLOW), [-0.45, 0, 0]));
    base.add(world, orbit);
    return { obj: base, tick(t) {
      world.position.y = orbit.position.y = 0.61 + Math.sin(t * 2) * 0.025;
      world.rotation.y = -t * 0.55; orbit.rotation.set(0.14, 2 * t, 0.48, "ZXY");
    } };
  }
  if (key === "rocket") {
    const ship = solid(mesh(ball(0.19, 16), trim("#f3f5ff"), [0, 0.08, 0], [0, 0, 0], [1, 1.48, 1]),
      mesh(cone(0.158, 0.23, 15), trim(PINK), [0, 0.35, 0]), mesh(cyl(0.11, 0.15, 0.07), gold(), [0, -0.15, 0]),
      mesh(ring(0.075, 0.024, 16), gold(), [0, 0.1, 0.18]), mesh(ball(0.075, 12), glow(AQUA), [0, 0.1, 0.145]),
      ...pair.map((s) => mesh(cone(0.11, 0.28, 5), trim(PINK), [s * 0.18, -0.08, 0], [0, 0, s * 0.45])));
    const jet = solid(mesh(cone(0.09, 0.24), glow("#ff8933"), [0, -0.12, 0], [Math.PI, 0, 0]));
    jet.position.y = -0.17; ship.add(jet); base.add(ship);
    return { obj: base, tick(t) {
      const lift = (1 + Math.sin(t * 2.2)) / 2;
      ship.position.y = 0.47 + 0.17 * lift; jet.scale.y = 0.23 + lift * (0.62 + 0.14 * Math.sin(t * 35));
      ship.rotation.set(0, 0.4 * Math.sin(t), -0.19 + 0.06 * Math.cos(t * 3));
    } };
  }
  const bowl = solid(mesh(cyl(0.09, 0.14, 0.22, 12), gold(), [0, 0.31, 0]), mesh(cyl(0.31, 0.09, 0.24, 14), gold(), [0, 0.49, 0]),
    mesh(ring(0.295, 0.024, 22), glow("#ffcb50"), [0, 0.61, 0], flat),
    ...pair.map((s) => mesh(ring(0.13, 0.032, 14), gold(), [s * 0.28, 0.51, 0])));
  const gem = solid(star(0.225, [0, 0, 0], trim(PINK)), star(0.155, [0, 0, 0.065], glow("#fff17d")));
  base.add(bowl, gem);
  return { obj: base, tick(t) { gem.position.y = 0.83 + Math.sin(t * 3) * 0.055; gem.rotation.y = Math.sin(t * 2) * 0.85; } };
}

/** The pivot matches the captain's chair. Visitors can still sit and take the helm. */
function seat(key: Award): Model {
  const shell = key === "pearl", crown = key === "throne";
  const cloth = velvet(shell ? "#e777bf" : crown ? "#c12756" : "#128f91"), rim = shell ? of("#83ffe9", "china") : gold();
  const back = group(mesh(box(0.68, 0.09, 0.56), rim, [0, 0.34, 0]),
    mesh(box(0.62, 0.17, 0.56, 0.08), cloth, [0, 0.44, 0.02]));
  for (const s of pair) back.add(mesh(box(0.095, 0.26, 0.43), rim, [s * 0.34, 0.56, -0.01]),
    mesh(box(0.125, 0.12, 0.52, 0.055), cloth, [s * 0.34, 0.68, 0]),
    mesh(ball(0.06, 10), rim, [s * 0.34, 0.68, 0.22]));
  if (shell) {
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.25, c = velvet(i % 2 ? "#ea85bd" : "#ffc7df");
      back.add(mesh(ball(0.15, 14), c, [Math.sin(a) * 0.51, 0.47 + Math.cos(a) * 0.47, -0.27], [-0.1, 0, -a], [0.96, 3.1, 0.7]));
    }
  } else {
    const wood = of("#a54b30", "wood");
    back.add(mesh(box(0.72, 0.91, 0.16, 0.06), crown ? rim : wood, [0, 0.9, -0.32]),
      mesh(box(0.58, 0.74, 0.16, 0.07), cloth, [0, 0.91, -0.24]));
    for (const s of pair) {
      back.add(mesh(box(0.075, 0.9, 0.24), rim, [s * 0.29, 0.9, -0.28]),
        mesh(ball(0.055, 9), rim, [s * 0.29, 1.36, -0.28]));
      if (crown) back.add(mesh(cone(0.09, 0.2, 6), rim, [s * 0.19, 1.41, -0.28]));
    }
    if (!crown) back.add(mesh(box(0.16, 0.19, 0.055), rim, [0, 0.37, 0.302]),
      mesh(ball(0.036, 8), INK, [0, 0.4, 0.33]), mesh(box(0.04, 0.066, 0.01), INK, [0, 0.36, 0.335]));
    for (const y of [0.76, 1.02]) for (const x of [-0.14, 0.14]) back.add(mesh(ball(0.026, 8), gold(), [x, y, -0.15]));
  }
  fuse(back);
  const crest = shell ? solid(mesh(ball(0.115, 16), of("#fffaeb", "china")), mesh(ring(0.145, 0.018, 20), gold())) :
    solid(star(0.155, [0, 0, 0], rim), star(0.095, [0, 0, 0.05], glow(crown ? PINK : AQUA)));
  back.add(crest);
  return { obj: back, tick(t) { crest.position.set(0, (crown ? 1.45 : 1.29) + 0.024 * Math.sin(t * 2), -0.15); crest.rotation.y = 0.32 * Math.sin(t * 1.7); } };
}

/** Blinking, flapping companions with a different rhythm for each one. */
function companion(key: Award): Model {
  const toast = key === "toast", ray = key === "ray", body = group(), eyes = group(), bread = group();
  const color = ray ? "#44b7d8" : toast ? "#ef6056" : YELLOW;
  const wings = pair.map((s) => {
    const wing = solid(mesh(ball(0.17, 10), velvet(ray ? "#4680d9" : "#c2fcff"), [s * 0.13, 0, 0], [0, 0, s * 0.3], [1.32, 0.5, 0.86]));
    wing.position.set(s * 0.26, ray ? 0.02 : 0.15, -0.07);
    eyes.add(mesh(ball(0.06, 10), INK, [s * 0.128, 0, 0], [0, 0, 0], [0.83, 1.18, 0.6]),
      mesh(ball(0.019, 7), "#fff", [s * 0.128 - 0.013, 0.025, 0.03]));
    body.add(mesh(ball(0.045, 9), "#ff8c8f", [s * 0.193, -0.067, ray ? 0.193 : 0.204], [0, 0, 0], [1.12, 0.6, 0.4]));
    return wing;
  });
  if (toast) {
    body.add(mesh(box(0.62, 0.44, 0.39, 0.085), trim(color)), mesh(box(0.5, 0.04, 0.29), INK, [0, 0.208, 0]),
      mesh(box(0.6, 0.07, 0.36), trim(INK), [0, -0.215, 0]), mesh(ball(0.075, 10), gold(), [0.316, 0, 0]));
    bread.add(mesh(box(0.4, 0.27, 0.11, 0.04), "#c36a32"), mesh(box(0.33, 0.23, 0.12, 0.04), "#ffdb94"),
      ...pair.map((s) => mesh(ball(0.126, 12), "#f7b867", [s * 0.097, 0.09, 0], [0, 0, 0], [1, 0.86, 0.52])));
    fuse(bread);
  } else {
    body.add(mesh(ball(0.31, 16), velvet(color), [0, 0, 0], [0, 0, 0], ray ? [1.2, 0.59, 0.8] : [1, 0.95, 0.95]),
      mesh(ball(0.22, 12), velvet("#fff4d8"), [0, -0.124, 0.075], [0, 0, 0], ray ? [1.17, 0.33, 0.84] : [1.05, 0.73, 0.92]));
    if (ray) body.add(mesh(cone(0.06, 0.52, 8), trim(color), [0, -0.06, -0.42], [-1.6, 0, 0]),
      mesh(ball(0.057, 9), glow(AQUA), [0, -0.06, -0.66]), star(0.055, [0, 0.14, 0.143], gold()));
    else for (const s of pair) {
      body.add(mesh(cyl(0.014, 0.018, 0.17, 7), INK, [s * 0.11, 0.316, 0], [0, 0, -s * 0.57]),
        mesh(ball(0.044, 9), INK, [s * 0.16, 0.394, 0]),
        mesh(ring(s === 1 ? 0.275 : 0.217, 0.035, 19), velvet(INK), [0, 0, s === 1 ? -0.08 : -0.188]));
    }
  }
  const front = toast ? 0.21 : ray ? 0.234 : 0.284;
  body.add(mesh(new THREE.TorusGeometry(0.047, 0.011, 5, 10, Math.PI), INK, [0, -0.045, front], [0, 0, Math.PI]));
  eyes.position.set(0, 0.034, front - 0.006);
  fuse(body); fuse(eyes); body.add(eyes, bread, ...wings);
  return { obj: body, tick(t) {
    eyes.scale.y = 1 - 0.94 * Math.max(0, 1 - Math.abs(t % 3.4 - 2) * 9);
    wings.forEach((w, i) => { w.rotation.z = pair[i] * ((ray ? 0 : 0.42) + Math.sin(t * (ray ? 4.7 : toast ? 8 : 22)) * 0.68); });
    if (toast) bread.position.y = 0.18 + 0.32 * Math.max(0, Math.sin(t * 3)) ** 4;
    body.rotation.z = Math.sin(t * 2.3) * 0.13;
  } };
}

/** A chain of enamel suns, moons with their own rings or disco diamonds. */
function garland(key: Award): Model {
  const moon = key === "moons", night = key === "midnight";
  const points = Array.from({ length: 7 }, (_, i) => new THREE.Vector3((i - 3) * 0.3, (i - 3) ** 2 * 0.023, 0));
  const obj = solid(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 20, 0.021, 6), gold()),
    ...pair.map((s) => mesh(ball(0.047, 8), gold(), [s * 0.9, 0.207, 0])));
  const bulbs = points.slice(1, -1).map((p, i) => {
    const color = (night ? [AQUA, "#ff5791", "#b992ff"] : moon ? ["#92edeb", "#fee490", "#bfa9ff"] : ["#ff914b", "#fff5ab", YELLOW])[i % 3];
    const g = group(mesh(cyl(0.023, 0.033, 0.12, 8), gold(), [0, -0.045, 0]));
    if (night) g.add(mesh(new THREE.OctahedronGeometry(0.143), glow(color, 1.12), [0, -0.2, 0], [0, 0, 0], [0.9, 1.28, 0.9]));
    else if (moon) g.add(mesh(ball(0.098, 12), glow(color, 1.12), [0, -0.18, 0]), mesh(ring(0.135, 0.014, 15), gold(), [0, -0.18, 0], [1.18, 0.26, 0]));
    else g.add(star(0.156, [0, -0.205, 0], glow(color, 1.12)));
    fuse(g); g.position.copy(p); obj.add(g);
    if (!software) g.add(halos([{ at: [0, -0.18, -0.21], color, size: 0.57 }], 0.18));
    return g;
  });
  return { obj, tick(t) { bulbs.forEach((b, i) => { b.rotation.z = 0.19 * Math.sin(t * 2.6 - i * 0.8); b.rotation.y = night ? i + t : 0.52 * Math.cos(t * 2 - i); }); } };
}

export function showpiece(key: Award): Model {
  return roughly(software ? 0.5 : 1, () => {
    switch (SHOWCASE[key].kind) {
      case "trophy": return trophy(key);
      case "chair": return seat(key);
      case "lights": return garland(key);
      case "pal": return companion(key);
    }
  });
}

/** One moving part of the display. Changes never rebuild a room or move a player. */
export class Display {
  readonly obj = group();
  private key?: string;
  private model?: Model;
  private kind: Kind;
  constructor(kind: Kind, parent: THREE.Object3D, at: Point = [0, 0, 0], size = 1) {
    this.kind = kind;
    this.obj.position.set(...at); this.obj.scale.setScalar(size);
    parent.add(this.obj);
  }
  tick(home: Home | undefined, t: number): boolean {
    const key = home?.display.get(this.kind);
    if (key !== this.key) {
      this.key = key;
      if (this.model) free(this.model.obj);
      this.model = isAward(key) && SHOWCASE[key].kind === this.kind ? showpiece(key) : undefined;
      if (this.model) this.obj.add(this.model.obj);
    }
    this.model?.tick(t);
    return !!this.model;
  }
}
