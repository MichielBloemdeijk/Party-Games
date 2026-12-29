import * as THREE from "three";
import { afterEach, expect, test, vi } from "vitest";
import { discard, modelMaterial } from "../client/models.ts";
import { Sky } from "../client/sky.ts";

vi.mock("../../../core/client/device.ts", () => ({ software: true, colourTarget: THREE.UnsignedByteType }));
afterEach(() => { vi.restoreAllMocks(); });

test("changing skies releases the entire cube render target", () => {
  // Skip just the drawing. The target and its texture are real.
  vi.spyOn(THREE.CubeCamera.prototype, "update").mockImplementation(() => {});
  const sky = new Sky({} as THREE.WebGLRenderer), released = vi.spyOn(THREE.WebGLCubeRenderTarget.prototype, "dispose");
  sky.dispose();
  expect(released).toHaveBeenCalledOnce();
});

test("discarding a group releases its geometry and local shaders but keeps the shared model shader", () => {
  const scene = new THREE.Scene(), group = new THREE.Group(), ship = new THREE.Mesh(new THREE.BufferGeometry(), modelMaterial()), stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
  scene.add(group); group.add(ship, stars);
  const local = vi.spyOn(stars.material, "dispose"), shared = vi.spyOn(ship.material, "dispose"), geometry = vi.spyOn(ship.geometry, "dispose");
  discard(group);
  expect(scene.children).toHaveLength(0);
  expect(geometry).toHaveBeenCalledOnce();
  expect(local).toHaveBeenCalledOnce();
  expect(shared).not.toHaveBeenCalled();
});
