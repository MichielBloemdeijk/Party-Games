import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { clock } from "../../../core/client/shade.ts";

const SIDE = 56, HIGH = 26, MANY = software ? 420 : 1700, FLAKES = software ? 160 : 700;
const wrapped = `vec3 at(vec3 p, vec3 speed) { vec3 q = p * vec3(${SIDE}., ${HIGH}., ${SIDE}.) + speed * time; vec3 o = eye - vec3(${SIDE / 2}., ${HIGH / 2 - 2}., ${SIDE / 2}.); return o + mod(q - o, vec3(${SIDE}., ${HIGH}., ${SIDE}.)); }`;

/** Rain in a storm, snow around the pass, and lightning. Everything falls in a box around the camera, so it costs two draw calls at most. */
export class Rain {
  readonly obj = new THREE.Group();
  /** How bright a flash of lightning is right now, 0 to 1. */
  flash = 0;
  private rain: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>; private snow: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private next = 6; private again = 0; private cold = 0;
  constructor() {
    const eye = { value: new THREE.Vector3() }, g = new THREE.BufferGeometry(), at = new Float32Array(MANY * 6), end = new Float32Array(MANY * 2);
    for (let i = 0; i < MANY; i++) { const p = [Math.random(), Math.random(), Math.random()]; at.set([...p, ...p], i * 6); end[i * 2 + 1] = 1; }
    g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("end", new THREE.BufferAttribute(end, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, eye, wind: { value: 0 }, power: { value: 0 }, tint: { value: new THREE.Color("#cfe0f4") } },
      vertexShader: `attribute float end; uniform float time, wind; uniform vec3 eye; varying float k; ${wrapped} void main() { vec3 s = vec3(wind * 9. + 3., -30. - fract(position.x * 91.) * 9., 1.); vec3 p = at(position, s) - s * end * .034; float d = length(p - eye); k = (1. - end * .8) * smoothstep(1.5, 5., d) * smoothstep(${SIDE / 2}., ${SIDE / 4}., d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: "varying float k; uniform float power; uniform vec3 tint; void main() { gl_FragColor = vec4(tint, k * .42 * power); }" }));
    const s = new THREE.BufferGeometry(), f = new Float32Array(FLAKES * 3); for (let i = 0; i < f.length; i++) f[i] = Math.random(); s.setAttribute("position", new THREE.BufferAttribute(f, 3));
    this.snow = new THREE.Points(s, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, eye, power: { value: 0 }, tall: { value: 700 } },
      vertexShader: `uniform float time, tall; uniform vec3 eye; varying float k; ${wrapped} void main() { vec3 p = at(position, vec3(1.4, -2.2 - position.z, .5)); p.x += sin(time * 1.3 + position.z * 40.) * .5; float d = length(p - eye); k = smoothstep(1., 4., d) * smoothstep(${SIDE / 2}., ${SIDE / 4}., d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = clamp(tall * .11 / gl_Position.w, 1.5, 12.); }`,
      fragmentShader: "varying float k; uniform float power; void main() { float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., 1., 1., smoothstep(1., .3, r) * k * power * .85); }" }));
    this.rain.frustumCulled = this.snow.frustumCulled = false; this.rain.renderOrder = this.snow.renderOrder = 7; this.obj.add(this.rain, this.snow);
  }
  /** `wet` is 0 to 1, `high` is how high you are in metres. Returns true when lightning strikes. */
  update(camera: THREE.Vector3, wet: number, wind: number, high: number, dt: number): boolean {
    this.rain.material.uniforms.eye.value.copy(camera); this.rain.material.uniforms.wind.value += (wind - this.rain.material.uniforms.wind.value) * Math.min(1, dt * 0.8);
    const pour = Math.max(0, (wet - 0.4) / 0.6), cold = Math.max(0, Math.min(1, (high - 22) / 8)); this.cold += (cold - this.cold) * Math.min(1, dt);
    this.rain.material.uniforms.power.value = pour * (1 - this.cold * 0.7); this.rain.visible = pour > 0.02;
    this.snow.material.uniforms.power.value = this.cold; this.snow.material.uniforms.tall.value = innerHeight; this.snow.visible = this.cold > 0.02;
    this.flash = Math.max(0, this.flash - dt * 3.4);
    if (pour < 0.6) { this.next = Math.max(this.next, 3); return false; }
    this.next -= dt; this.again -= dt;
    if (this.again < 0 && this.again > -1) { this.again = -9; this.flash = Math.max(this.flash, 0.75); }
    if (this.next > 0) return false;
    this.next = 7 + Math.random() * 9; this.flash = 1; this.again = 0.16;
    return true;
  }
  dispose(): void { this.obj.removeFromParent(); this.rain.geometry.dispose(); this.rain.material.dispose(); this.snow.geometry.dispose(); this.snow.material.dispose(); }
}
