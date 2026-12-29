import * as THREE from "three";
import { afterEach, expect, test, vi } from "vitest";
import { Space } from "../client/space.ts";

vi.mock("../client/device.ts", () => ({ software: true, colourTarget: THREE.HalfFloatType, solid: (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o) }));
afterEach(() => { vi.restoreAllMocks(); });

function make() {
  let target: THREE.WebGLRenderTarget | null = null; const painted: (THREE.Texture | undefined)[] = [];
  const domElement = new EventTarget();
  const renderer = { domElement, capabilities: { maxTextureSize: 8192 }, getRenderTarget: () => target, setRenderTarget: (t: THREE.WebGLRenderTarget | null) => { target = t; }, render: () => { painted.push(target?.texture); } } as unknown as THREE.WebGLRenderer;
  return { painted, domElement, space: new Space(renderer, { colors: { a: "#00f", b: "#f0f", sun: "#fa6" } }) };
}

test("the sky is drawn from its flat picture, which three.js would copy into a big cube as a background", () => {
  const { space } = make(), scene = new THREE.Scene(), sky = space.obj.children.find((o) => o.renderOrder === -1000) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  expect(sky.material.uniforms.map.value).toBe(space.picture);
  expect(space.picture.mapping).toBe(THREE.UVMapping);
  // The scene still decides how bright it is and how it is turned.
  scene.backgroundIntensity = 1.2; scene.backgroundRotation.set(0, 0, Math.PI / 2);
  sky.onBeforeRender(null as never, scene, null as never, null as never, null as never, null as never);
  expect(sky.material.uniforms.power.value).toBe(1.2);
  const way = new THREE.Vector3(1, 0, 0).applyMatrix3(sky.material.uniforms.turn.value);
  expect(way.y).toBeCloseTo(-1);
  space.dispose();
});

test("a sky that rests lets go of its pixels once, and is painted again once", () => {
  const { space, painted } = make(), gone = vi.fn(), sky = space.picture;
  vi.spyOn(THREE.WebGLRenderTarget.prototype, "dispose").mockImplementation(gone);
  expect(painted).toEqual([sky]);
  space.wake(); expect(painted).toHaveLength(1);
  space.rest(); space.rest(); expect(gone).toHaveBeenCalledOnce();
  space.wake(); space.wake(); expect(painted).toEqual([sky, sky]);
});

test("after a rest it still comes back with the graphics context, until it is thrown away", () => {
  const { space, painted, domElement } = make();
  space.rest(); space.wake();
  domElement.dispatchEvent(new Event("webglcontextrestored")); expect(painted).toHaveLength(3);
  space.dispose();
  domElement.dispatchEvent(new Event("webglcontextrestored")); expect(painted).toHaveLength(3);
});
