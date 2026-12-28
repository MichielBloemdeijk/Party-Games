import * as THREE from "three";
import { Looks } from "../../../core/client/looks/index.ts";
import type { Entry } from "../spec.ts";

/** Where the sun is, low over the road. It never moves, so it can be part of the shaders. */
export const SUN = new THREE.Vector3(0.86, 0.16, -0.48).normalize();
const V = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

/**
 * Fog that glows on the side of the sun. All materials share it, so this changes the shader that three.js puts in each of them.
 * Another look puts the shaders of three.js back first, so then this has to happen again.
 */
function glowingFog(): void {
  THREE.ShaderChunk.fog_pars_vertex = "#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogAt;\n#endif";
  THREE.ShaderChunk.fog_vertex = "#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogAt = mvPosition.xyz;\n#endif";
  THREE.ShaderChunk.fog_pars_fragment = "#ifdef USE_FOG\n uniform vec3 fogColor;\n varying float vFogDepth;\n varying vec3 vFogAt;\n uniform float fogNear;\n uniform float fogFar;\n#endif";
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  vec3 fogWay = normalize((vec4(vFogAt, 0.0) * viewMatrix).xyz);
  float fogSun = pow(max(dot(fogWay, ${V(SUN)}), 0.0), 7.0);
  float fogFactor = smoothstep(fogNear, fogFar, length(vFogAt));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * (1.0 + 0.55 * fogSun) + vec3(0.10, 0.045, 0.0) * fogSun, fogFactor);
#endif`;
}
glowingFog();
export class WalkLooks extends Looks {
  override use(...keys: string[]) { const look = super.use(...keys); glowingFog(); return look; }
}

const FRAGMENT = `
varying vec3 vWay;
uniform vec3 top; uniform vec3 glow; uniform vec3 sun; uniform float night; uniform float storm;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 d = normalize(vWay);
  float up = max(d.y, 0.0), near = max(dot(d, ${V(SUN)}), 0.0), flat_ = pow(near, 7.0);
  vec3 low = glow * (1.0 + 0.55 * flat_) + vec3(0.10, 0.045, 0.0) * flat_;
  vec3 c = mix(low, mix(glow, top, 0.72), smoothstep(0.0, 0.26, up));
  c = mix(c, top, smoothstep(0.16, 0.7, up));
  // Long clouds, lit from below
  vec2 at = d.xz / (up + 0.13);
  float cloud = noise(at * vec2(0.8, 2.2)) * 0.6 + noise(at * vec2(2.1, 5.3)) * 0.4;
  cloud = smoothstep(0.52 - storm * 0.3, 0.86, cloud) * smoothstep(0.02, 0.16, up) * (1.0 - smoothstep(0.5, 0.95, up));
  c = mix(c, mix(low * 1.06, top * 0.75, storm * 0.8), cloud * (0.55 + storm * 0.3));
  // The sun, half behind the hills
  float disc = smoothstep(0.9972, 0.9981, dot(d, ${V(SUN)}));
  c += sun * (pow(near, 60.0) * 0.35 + pow(near, 12.0) * 0.12) * (1.0 - night * 0.7) * (1.0 - storm * 0.7);
  c = mix(c, sun * 1.25, disc * (1.0 - storm * 0.8) * (1.0 - night * 0.6));
  // Stars when it gets late
  vec2 grid = vec2(atan(d.z, d.x) * 60.0, d.y * 70.0), cell = floor(grid);
  float star = step(0.965, hash(cell)) * smoothstep(0.42, 0.0, length(fract(grid) - 0.5 + (hash(cell + 3.0) - 0.5) * 0.4));
  c += star * night * smoothstep(0.12, 0.4, up) * (1.0 - cloud) * 0.9;
  // Far hills
  float a = atan(d.z, d.x);
  for (int i = 0; i < 3; i++) {
    float k = float(i), h = 0.082 - k * 0.026 + sin(a * (4.0 + k * 2.0) + k * 2.3) * 0.016 + sin(a * (11.0 + k * 5.0) + k) * 0.0065 + sin(a * 31.0 + k * 4.0) * 0.0018;
    c = mix(c, mix(low, top * 0.55, 0.16 + k * 0.17), smoothstep(h + 0.0012, h - 0.0012, d.y));
  }
  c = mix(c, low, smoothstep(0.03, -0.012, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

/** The sky, the light and the fog. It gets later while you walk. */
export class Sky {
  readonly sun = new THREE.DirectionalLight("#ffc27a", 3);
  readonly soft = new THREE.HemisphereLight("#8d93c8", "#6b5a55", 1.6);
  readonly fog = new THREE.Fog("#ff9a5a", 18, 135);
  readonly dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private top = new THREE.Color(); private glow = new THREE.Color(); private light = new THREE.Color();
  private night = 0; private storm = 0; private dark = 0;

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
      uniforms: { top: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, night: { value: 0 }, storm: { value: 0 } },
      vertexShader: "varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: FRAGMENT });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), material);
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 18, bottom: -14, near: 1, far: 120 });
    scene.fog = this.fog;
    scene.add(this.dome, this.sun, this.sun.target, this.soft);
  }

  /** `late` goes from 0 to 1 along the road, `dark` is how far you are inside of a tunnel. */
  update(L: Entry<"levels">, thick: number, late: number, storm: number, dark: number, eye: THREE.Vector3, at: THREE.Vector3, dt: number): void {
    const k = Math.min(1, dt * 2.2), u = this.dome.material.uniforms;
    this.night += (late * late - this.night) * k; this.storm += (storm - this.storm) * k * 0.6; this.dark += (dark - this.dark) * Math.min(1, dt * 5);
    const n = this.night, s = this.storm, d = this.dark, blue = NIGHT, open = 1 - d * 0.93;
    this.top.set(L.skyColor).lerp(blue, n * 0.72).multiplyScalar(1 - s * 0.35);
    this.glow.set(L.glowColor).lerp(DUSK, n * 0.62).lerp(GREY, s * 0.62);
    (u.top.value as THREE.Color).copy(this.top); (u.glow.value as THREE.Color).copy(this.glow); (u.sun.value as THREE.Color).set(L.sunColor).lerp(RED, n * 0.6);
    u.night.value = n; u.storm.value = s;
    this.fog.color.copy(this.glow).multiplyScalar(1 - d * 0.25);
    this.fog.near = (22 - s * 14 + d * 22) / thick; this.fog.far = (150 - s * 62 - n * 12) / thick;
    this.sun.color.copy(this.light.set(L.sunColor).lerp(RED, n * 0.5));
    this.sun.intensity = 3.4 * (1 - n * 0.62) * (1 - s * 0.75) * (1 - d);
    this.soft.color.copy(this.top).lerp(WHITE, 0.42); this.soft.groundColor.copy(this.glow).multiplyScalar(0.62);
    this.soft.intensity = (2.5 - n * 0.5) * open + 0.05;
    this.dome.position.copy(eye);
    this.sun.position.copy(at).addScaledVector(SUN, 60); this.sun.position.y += 5;
    this.sun.target.position.copy(at);
  }
}
const NIGHT = new THREE.Color("#0b1030"), DUSK = new THREE.Color("#6a3f78"), GREY = new THREE.Color("#5d6478"), RED = new THREE.Color("#ff7a5c"), WHITE = new THREE.Color("#ffffff");
