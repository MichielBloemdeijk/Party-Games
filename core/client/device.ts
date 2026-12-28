import * as THREE from "three";

/** The choice belongs to this browser. Meshes and materials are built once when a page opens. */
export function graphicsChoice(): "max" | "low" {
  try { return localStorage.getItem("graphics") === "low" ? "low" : "max"; }
  catch { return "max"; }
}
export const graphics = graphicsChoice();

function probe() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return { noGraphics: true, cpu: false, half: false, samples: [] };
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const half = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  // Colour and depth have to support the same sample count. MAX_SAMPLES alone only describes the best format.
  const counts = (format: number): Int32Array => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? [];
  const depth = counts(gl.DEPTH_COMPONENT24);
  const samples = half ? [...counts(gl.RGBA16F)].filter((n) => depth.includes(n)) : [];
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { noGraphics: false, cpu: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name), half, samples };
}
const device = probe();
export const { noGraphics, cpu } = device;
/** The lightweight materials and effects originally used for software rendering. Low still uses the GPU. */
export const software = !device.half || (document.documentElement.dataset.graphics !== "full" && (cpu || graphics === "low"));
/** Some WebGL 2 devices can sample half floats but cannot render into them, even for the sky. */
export const colourTarget = device.half ? THREE.HalfFloatType : THREE.UnsignedByteType;
/** WebGL lists sample counts from high to low. Some GPUs only offer 4 even when we ask for 2. */
export function filmSamples(requested: number): number {
  if (!requested) return 0;
  return device.samples.find((n) => n <= requested) ?? device.samples.at(-1) ?? 0;
}

export type Solid = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
/** A lit material. Without graphics acceleration it uses simpler light, which costs far less per pixel. */
export function solid(o: THREE.MeshStandardMaterialParameters): Solid {
  if (!software) return new THREE.MeshStandardMaterial(o);
  const { roughness: _r, metalness: _m, ...rest } = o;
  return new THREE.MeshLambertMaterial(rest);
}
