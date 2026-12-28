import * as THREE from "three";

/** True when the browser cannot draw 3D at all. */
export let noGraphics = false;
/** True when the browser draws 3D on the processor, for example because graphics acceleration is off. */
export const software: boolean = (() => {
  const gl = document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info");
  noGraphics = !gl;
  const name = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "";
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  // A page that has to show everything, however slow it is: `<html data-graphics="full">`.
  if (gl && document.documentElement.dataset.graphics === "full") return false;
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
})();

export type Solid = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
/** A lit material. Without graphics acceleration it uses simpler light, which costs far less per pixel. */
export function solid(o: THREE.MeshStandardMaterialParameters): Solid {
  if (!software) return new THREE.MeshStandardMaterial(o);
  const { roughness: _r, metalness: _m, ...rest } = o;
  return new THREE.MeshLambertMaterial(rest);
}
