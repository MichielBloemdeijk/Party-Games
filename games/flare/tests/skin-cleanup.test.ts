import * as THREE from "three";
import { afterEach, expect, test, vi } from "vitest";
import { discard, modelMaterial } from "../client/models.ts";
import { Sky } from "../client/sky.ts";

vi.mock("../../../core/client/device.ts", () => ({ software: true, colourTarget: THREE.UnsignedByteType }));
afterEach(() => { vi.restoreAllMocks(); });

test("only the current sky is painted again when the graphics context returns", () => {
  // Skip just the drawing. The target and its texture are real.
  const drawn: THREE.Texture[] = [];
  vi.spyOn(THREE.CubeCamera.prototype, "update").mockImplementation(function (this: THREE.CubeCamera) { drawn.push(this.renderTarget.texture); });
  const domElement = new EventTarget();
  let lost = false;
  const renderer = { domElement, getContext: () => ({ isContextLost: () => lost }) } as unknown as THREE.WebGLRenderer;
  const sky = new Sky(renderer), released = vi.spyOn(THREE.WebGLCubeRenderTarget.prototype, "dispose");
  expect(drawn).toHaveLength(1);
  lost = true;
  sky.dispose();
  expect(released).toHaveBeenCalledOnce();
  const next = new Sky(renderer);
  expect(drawn).toHaveLength(1);
  lost = false;
  domElement.dispatchEvent(new Event("webglcontextrestored"));
  expect(drawn).toHaveLength(2);
  expect(drawn[1]).toBe(next.background);
  next.dispose();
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
