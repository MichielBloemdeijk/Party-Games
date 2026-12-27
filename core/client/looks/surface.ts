import * as THREE from "three";
import { tile, type Pattern } from "./tiles.ts";

/**
 * How everything that light falls on is drawn. This replaces parts of the shaders of Three.js, so it works for every
 * object in a game, also for ones that are added later. A look writes three functions in GLSL:
 *
 *   float lkRamp(float d)      how much light a surface gets. d is 1 when it faces the light and -1 when it faces away
 *   void lkPaint(inout vec3 c, inout vec3 n)     changes the colour and the direction of the surface
 *   vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow)     the colour that you see
 *
 * They can use `lkP`, the place on the object in units, `lkTri(scale)` for the pattern, `lkEdge`, which is 1 where it turns away from you, and HERO, which is only there for characters.
 */
export interface Surface { pattern: Pattern; code: string }

const CHUNKS = THREE.ShaderChunk as Record<string, string>, ORIGINAL = { ...CHUNKS };
const LIT = "defined(STANDARD) || defined(LAMBERT) || defined(PHONG)";
/** For every material at once. x is 1 while a picture with a finish is drawn, y the time, z how many points there are for one of 720 lines. */
export const live = new THREE.Vector4(0, 0, 1, 0);
live.clone = () => live;
let key = "";
/** Goes up when the look changes, so that shaders that exist already are made again. */
let epoch = 0;
const seen = new WeakMap<THREE.Material, number>();
const proto = THREE.Material.prototype as THREE.Material & { customProgramCacheKey(): string }, before = proto.customProgramCacheKey;
proto.customProgramCacheKey = function (this: THREE.Material): string { return before.call(this) + key; };

const VARYINGS = `
#if ${LIT}
  varying vec3 vLkP; varying vec3 vLkO; flat varying float vLkS;
#endif`;
const VERTEX = `
#if ${LIT}
  mat4 lkM = modelMatrix;
  #ifdef USE_INSTANCING
    lkM = modelMatrix * instanceMatrix;
  #endif
  vec3 lkSize = vec3(length(lkM[0].xyz), length(lkM[1].xyz), length(lkM[2].xyz));
  vLkP = position * lkSize; vLkO = normal / max(lkSize, vec3(1e-4)); 
  vLkS = fract(sin(dot(lkSize.xyz + floor(lkM[3].xyz * 3.0) * 0.37, vec3(12.9, 78.2, 37.7))) * 4375.5);
  // The floors of the arenas change size, and what is drawn on them should not.
  if (max(lkSize.x, lkSize.z) > 3.0) { vLkP = (lkM * vec4(position, 1.0)).xyz; vLkS += 2.0; }
#endif`;
const TOOLS = `
#if ${LIT}
  uniform sampler2D tLook; uniform vec4 lkLive;
  vec3 lkKey = vec3(0.0); float lkShine = 0.0; float lkEdge = 0.0; float lkCode = 1.0;
  #define lkP vLkP
  /** A number that is different for every object, and whether it is something big such as a floor. */
  #define lkSeed fract(vLkS)
  #define lkBig (vLkS > 1.5)
  /** The pattern from three sides. */
  vec3 lkTri(float s) {
    vec3 w = pow(abs(normalize(vLkO)) + 1e-3, vec3(5.0)); w /= w.x + w.y + w.z;
    return texture2D(tLook, vLkP.zy * s).rgb * w.x + texture2D(tLook, vLkP.xz * s).rgb * w.y + texture2D(tLook, vLkP.xy * s).rgb * w.z;
  }
  /** The pattern from the side that faces you most. */
  vec3 lkOne(float s) { vec3 a = abs(vLkO); vec2 p = a.y > max(a.x, a.z) ? vLkP.xz : a.x > a.z ? vLkP.zy : vLkP.xy; return texture2D(tLook, p * s).rgb; }
  /** The pattern at about the same size on the screen from near and far, as if it was drawn on the picture. k is how many times it fits in the height. lkS tells how small it became. */
  float lkS = 1.0;
  vec3 lkNear(float k) {
    float l = log2(k / max(0.3, length(vViewPosition))), f = floor(l); lkS = exp2(f);
    return mix(lkTri(lkS), lkTri(lkS * 2.0), smoothstep(0.3, 0.7, l - f));
  }
  /** Bends the surface along a height. */
  vec3 lkBump(vec3 n, float h, float much) {
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
    return normalize(abs(det) * n - much * sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }
  float lkGrey(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  vec3 lkFull(vec3 c, float k) { return max(vec3(0.0), mix(vec3(lkGrey(c)), c, k)); }
#endif`;
const COLLECT = `
  lkKey += directLight.color * RECIPROCAL_PI * lkRamp(dot(geometryNormal, directLight.direction));
  lkShine = max(lkShine, saturate(dot(geometryNormal, normalize(directLight.direction + geometryViewDir))) * step(0.02, lkGrey(directLight.color)));`;

/** Puts the functions of a look into the shaders. null puts everything back. */
export function setSurface(name: string, s: Surface | null): void {
  Object.assign(CHUNKS, ORIGINAL);
  epoch++;
  key = s ? `look:${name}` : "";
  if (!s) return;
  CHUNKS.common += VARYINGS;
  CHUNKS.begin_vertex += VERTEX;
  const own = `${TOOLS}\n#if ${LIT}\n${s.code}\n#endif\n`, view = "varying vec3 vViewPosition;";
  CHUNKS.normal_fragment_maps += `\n#if ${LIT}\n  lkPaint(diffuseColor.rgb, normal);\n#endif\n`;
  for (const c of ["lights_physical_pars_fragment", "lights_lambert_pars_fragment", "lights_phong_pars_fragment"]) {
    const lights = CHUNKS[c].replace("vec3 irradiance = dotNL * directLight.color;", (l) => l + COLLECT);
    CHUNKS[c] = lights.includes(view) ? lights.replace(view, () => view + own) : own + lights;
  }
  CHUNKS.opaque_fragment = `
#if ${LIT}
  { vec3 lkN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    lkEdge = 1.0 - saturate(dot(normal, geometryViewDir));
    // A floor would shine in one big white spot.
    lkShine *= 1.0 - smoothstep(0.9, 0.99, lkN.y);
    outgoingLight = lkLight(diffuseColor.rgb, lkKey, irradiance * RECIPROCAL_PI, lkShine, lkN, geometryViewDir, totalEmissiveRadiance);
    // For the lines around things: a number that jumps where the surface bends.
    lkCode = 0.5 + 0.45 * dot(lkN, vec3(0.41, 0.72, 0.56)); }
#endif
${CHUNKS.opaque_fragment}
#if ${LIT}
  #ifdef OPAQUE
    if (lkLive.x > 0.5) gl_FragColor.a = lkCode;
  #endif
#endif`;
  for (const id of ["standard", "physical", "lambert", "phong"]) Object.assign((THREE.ShaderLib as Record<string, { uniforms: object }>)[id].uniforms, { tLook: { value: tile(s.pattern) }, lkLive: { value: live } });
}

/** After a change of the look while playing: tells everything in the scene to use the new one. */
export function refresh(scene: THREE.Object3D): void {
  // Nobody changed anything yet: everything is still as Three.js makes it.
  if (!epoch) return;
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const one of Array.isArray(m) ? m : [m]) {
      if (seen.get(one) === epoch) continue;
      if (!seen.has(one) && Object.hasOwn(one, "customProgramCacheKey")) { const own = one.customProgramCacheKey; one.customProgramCacheKey = () => own.call(one) + key; }
      seen.set(one, epoch);
      // Small bits are drawn as something see-through, so that they get no lines around them.
      if (one.userData.bits) { one.transparent = !!key; one.depthWrite = !key; }
      one.needsUpdate = true;
    }
  });
}
