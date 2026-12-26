import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { castRay } from "../solids.ts";
import type { BunkerSolid } from "../move.ts";

// Without graphics acceleration the processor calculates every pixel. Normally Three.js works out light, colour and fog per pixel.
// These versions do the light and colour per corner, which looks nearly the same here and is several times faster.

const START = `
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform vec3 diffuse;
varying vec3 vShade;
#ifdef USE_COLOR_ALPHA
  varying float vSee;
#endif
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFog;
#endif
// Screens use another scale than light. Multiplying works on both, so the picture on a surface can be applied afterwards.
vec3 forScreen(vec3 c) { return pow(max(c, vec3(0.0)), vec3(0.4545)); }
`;
const PLACE = `
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <fog_vertex>
  #ifdef USE_FOG
    vFog = forScreen(fogColor);
  #endif
`;
const TINT = `
  vec3 tint = diffuse;
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
    tint *= vColor.rgb;
  #endif
`;
const LIT = `${START}
uniform vec3 emissive;
uniform vec3 ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
  struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
  uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
#endif
#if NUM_DIR_LIGHTS > 0
  struct DirectionalLight { vec3 direction; vec3 color; };
  uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
#endif
void main() {
  #include <uv_vertex>
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  ${PLACE}
  ${TINT}
  vec3 n = normalize(transformedNormal), light = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_HEMI_LIGHTS; i++) { light += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, 0.5 * dot(n, hemisphereLights[i].direction) + 0.5); }
    #pragma unroll_loop_end
  #endif
  #if NUM_DIR_LIGHTS > 0
    float d;
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      d = dot(n, directionalLights[i].direction);
      #ifdef DOUBLE_SIDED
        d = abs(d);
      #endif
      light += directionalLights[i].color * max(0.0, d);
    }
    #pragma unroll_loop_end
  #endif
  vShade = forScreen(tint * light * RECIPROCAL_PI + emissive);
}`;
const PLAIN = `${START}
void main() {
  #include <uv_vertex>
  #include <color_vertex>
  #if defined(USE_SKINNING)
    #include <skinbase_vertex>
  #endif
  ${PLACE}
  ${TINT}
  vShade = forScreen(tint);
  #ifdef USE_COLOR_ALPHA
    vSee = vColor.a;
  #endif
}`;
const PIXEL = `
uniform float opacity;
varying vec3 vShade;
#ifdef USE_COLOR_ALPHA
  varying float vSee;
#endif
#include <uv_pars_fragment>
#include <map_pars_fragment>
#ifdef USE_FOG
  uniform float fogNear;
  uniform float fogFar;
  varying float vFogDepth;
  varying vec3 vFog;
#endif
void main() {
  vec4 c = vec4(vShade, opacity);
  #ifdef USE_COLOR_ALPHA
    c.a *= vSee;
  #endif
  #ifdef USE_MAP
    vec4 t = texture2D(map, vMapUv);
    #ifdef WHITE_MAP
      // Clear parts of a picture count as black, which would give a dark edge.
      t.rgb = vec3(1.0);
    #elif !defined(RAW_MAP)
      t.rgb = sqrt(t.rgb);
    #endif
    c *= t;
  #endif
  #ifdef USE_FOG
    c.rgb = mix(c.rgb, vFog, clamp((vFogDepth - fogNear) / (fogFar - fogNear), 0.0, 1.0));
  #endif
  #ifdef OPAQUE
    c.a = 1.0;
  #endif
  gl_FragColor = c;
}`;

/** Call once, before anything is drawn. */
export function drawSimply(): void {
  if (!software) return;
  Object.assign(THREE.ShaderLib.lambert, { vertexShader: LIT, fragmentShader: PIXEL });
  Object.assign(THREE.ShaderLib.basic, { vertexShader: PLAIN, fragmentShader: PIXEL });
}

/** A picture made for this drawing: already on the scale of the screen, and without the filtering that costs the most. */
export function simplePicture(t: THREE.Texture): void {
  if (!software) return;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 1;
}
/** Tells a material that its picture went through `simplePicture`. WHITE is for pictures that are only white and clear. */
export const WHITE: Record<string, string> | undefined = software ? { WHITE_MAP: "" } : undefined;
export const RAW: Record<string, string> | undefined = software ? { RAW_MAP: "" } : undefined;

/** The colours of the sky per corner instead of per pixel. */
export function simpleSky(m: THREE.ShaderMaterial): void {
  if (!software) return;
  m.vertexShader = `uniform vec3 low; uniform vec3 high; varying vec3 c; void main() {
    c = pow(mix(low, high, smoothstep(-0.02, 0.6, normalize(position).y)), vec3(0.4545));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
  m.fragmentShader = "varying vec3 c; void main() { gl_FragColor = vec4(c, 1.0); }";
}

const SHADES = 24;
/** Soft round shadows below players. */
export class Shades {
  private geo = new THREE.BufferGeometry();
  private disc = new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2);
  constructor(scene: THREE.Scene) {
    const d = this.disc.attributes.position.count, from = this.disc.index!, index: number[] = [], color: number[] = [];
    for (let i = 0; i < SHADES; i++) {
      for (let k = 0; k < from.count; k++) index.push(from.getX(k) + i * d);
      // Dark in the middle and clear at the edge.
      for (let k = 0; k < d; k++) color.push(0, 0, 0, k ? 0 : 0.6);
    }
    this.geo.setIndex(index);
    this.geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 4));
    this.geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SHADES * d * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  update(feet: THREE.Vector3[], solids: BunkerSolid[]): void {
    const to = this.geo.attributes.position as THREE.BufferAttribute, disc = this.disc.attributes.position, d = disc.count, n = Math.min(SHADES, feet.length);
    for (let i = 0; i < n; i++) {
      const p = feet[i], z = p.y + 0.3, floor = z * (1 - (castRay(solids, p.x, p.z, z, 0, 0, -z)?.t ?? 1)), size = Math.max(0.4, 1.15 - (p.y - floor) * 0.2);
      for (let k = 0; k < d; k++) to.setXYZ(i * d + k, p.x + disc.getX(k) * size, floor + 0.02, p.z + disc.getZ(k) * size);
    }
    this.geo.setDrawRange(0, n * this.disc.index!.count);
    to.needsUpdate = true;
  }
}
