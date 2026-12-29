import * as THREE from "three";
import { expect, test, vi } from "vitest";
import { Copies, Fittings } from "../client/fittings.ts";
import { Props } from "../client/props.ts";
import { defaultContent } from "../library.ts";
import { TILE } from "../schema.ts";

// Exercise the real models and instance matrices without opening a WebGL context.
vi.mock("../../../core/client/device.ts", () => ({
  software: false, solid: (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(options),
}));

function stage() {
  const scene = new THREE.Group(), props = new Props(scene);
  const draw = (dt = 0) => {
    props.draw(0, 0, 10, dt);
    return scene.children.reduce((total, o) => total + (o instanceof THREE.InstancedMesh ? o.count * o.geometry.index.count : 0), 0);
  };
  return { scene, props, draw };
}

test("every obstacle restores missing parts quietly and only throws a newly detached part once", () => {
  for (const def of Object.values(defaultContent().obstacles)) {
    const { scene, props, draw } = stage();
    const whole = props.make(def, 0), intact = draw();
    whole.dispose();
    const half = props.make(def, 1), joined = draw();
    expect(joined, def.look).toBeLessThan(intact);
    expect(draw(2)).toBe(joined);
    expect(half.chip(3)).toBe(true);
    expect(half.chip(3)).toBe(false);
    expect(draw()).toBe(joined); // the same shape has just started flying
    expect(draw(2)).toBeLessThan(joined);
    half.dispose(); props.dispose();
    expect(scene.children).toHaveLength(0);
  }
});

test("a smash and a falling floor in one update throw both visible monitors and hide the original desk", () => {
  const { props, draw } = stage(), def = defaultContent().obstacles.desk;
  const desk = props.make(def, 0), intact = draw();
  props.smash(def, 0, 0, 0, 1);
  const thrown = draw();
  expect(thrown).toBeGreaterThan(0); expect(thrown).toBeLessThan(intact);
  desk.obj.position.y = -2;
  desk.chip(1);
  expect(draw()).toBe(thrown);
  expect(draw(2)).toBe(0);
  desk.dispose();
  const bare = props.make(def, 3);
  expect(draw() + thrown).toBe(intact);
  bare.dispose(); props.dispose();
});

test("a late smash releases only the parts that were still attached", () => {
  const { props, draw } = stage(), def = defaultContent().obstacles.desk;
  const desk = props.make(def, 1), withMonitor = draw();
  desk.chip(3);
  const bare = draw(2);
  desk.dispose();
  props.smash(def, 0, 0, 0, 1);
  expect(draw()).toBe(withMonitor - bare);
  expect(draw(2)).toBe(0);
  props.dispose();
});

test("a loose piece bounces off a wall and floor, keeps falling over gaps and clears with the round", () => {
  const scene = new THREE.Group(), root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.1).translate(-0.3, 0.9, 0)));
  const part = new Copies(scene, root), mesh = scene.children[0] as THREE.InstancedMesh, motion = new Fittings(1);
  const step = (dt: number) => {
    motion.update(dt); part.draw();
    const m = new THREE.Matrix4(); mesh.getMatrixAt(0, m);
    return part.centre.clone().applyMatrix4(m);
  };
  for (const floor of [TILE.SOLID, TILE.GONE]) {
    motion.terrain = (x) => x < -0.75 ? TILE.WALL : floor;
    // A one-piece budget always gives the most recent impact a turn.
    motion.release([part], 1, new THREE.Object3D().translateX(5), false);
    motion.release([part], 1, new THREE.Object3D(), false);
    expect(step(0).distanceTo(part.centre)).toBeLessThan(1e-5);
    for (let i = 0; i < 50; i++) expect(step(1 / 60).x).toBeGreaterThanOrEqual(-0.75);
    expect(step(0).y > 0).toBe(floor === TILE.SOLID);
    expect(mesh.count).toBe(1);
    motion.clear(); step(0);
    expect(mesh.count).toBe(0);
  }
  part.dispose();
});
