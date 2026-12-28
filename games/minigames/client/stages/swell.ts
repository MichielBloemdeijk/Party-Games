import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, noiseUniform } from "../../../../core/client/shade.ts";
import { bevel } from "../../../../core/client/surface.ts";
import { G, mat, paint, put } from "../shapes.ts";
import { Pile, sunny } from "./beach.ts";

// What comes and goes on the beach of shade.ts: the big wave, the burning glass of a ghost, the way of the sun, and shoes.

/** The big wave: a sheet of water with a high front that comes up the beach and slides back. */
export class Swell {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Where the front is (z), how high, and how clearly you see it. */
  z = -99; high = 0; show = 0;
  constructor(R: number, light: boolean) {
    const nx = light ? 50 : 100, nz = light ? 24 : 44, at: number[] = [], index: number[] = [];
    // Most points near the front, because that is where the shape is.
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { at.push((i / nx - 0.5) * (R * 2 + 26), 0, 1 - (j / nz) ** 2); if (i < nx && j < nz) { const k = j * (nx + 1) + i; index.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
    const material = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { time: clock, noise: noiseUniform, sun: sunny.sun, glare: sunny.glare, blaze: sunny.blaze, at: { value: new THREE.Vector4() } }, defines: software ? { SOFT: 1 } : {},
      vertexShader: `uniform vec4 at; uniform float time; varying vec3 w; varying float v, tall;
        void main() { float x = position.x; v = position.z; float edge = at.x + sin(x * .8) * .3 + sin(x * 1.7 + time * 2.) * .14 + sin(x * .31 + 2.) * .5 * at.y, back = at.w, z = mix(back, edge, v), d = edge - z;
          float b1 = (d - .62) / .55, b2 = (d - 2.4) / 1.1, bump = exp(-b1 * b1) * smoothstep(0., .22, d) + .4 * exp(-b2 * b2); tall = at.y * bump * (.85 + .15 * sin(x * 1.3 + time * 3.));
          // The top of the front hangs over.
          w = vec3(x, .05 + tall * 1.25 + smoothstep(0., .5, d) * .05 * (1. + sin(x * 2. + time * 3. + d * 2.) * .5), z + tall * .38 * smoothstep(1.3, .5, d)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `uniform vec4 at; uniform float time, blaze; uniform sampler2D noise; uniform vec3 sun, glare; varying vec3 w; varying float v, tall;
        void main() { float edge = at.x + sin(w.x * .8) * .3 + sin(w.x * 1.7 + time * 2.) * .14 + sin(w.x * .31 + 2.) * .5 * at.y, d = edge - w.z + tall * .38;
          vec3 n = normalize(cross(dFdx(w), dFdy(w))); if (n.y < 0.) n = -n; vec4 a = texture2D(noise, w.xz * .16 + vec2(.02, -.06) * time), b = texture2D(noise, w.xz * .38 - vec2(.03, .05) * time);
          vec3 c = mix(vec3(.45, .95, .86), vec3(.05, .62, .78), smoothstep(.2, 4., d)); c = mix(c, vec3(.35, .98, .85), smoothstep(.25, .9, tall) * .7); c *= .82 + .3 * max(0., dot(n, sun)) + (a.g - .5) * .3;
          c += glare * smoothstep(.62, .78, a.g * b.g + b.r * .35) * .5;
          float lace = max(smoothstep(.35, .8, a.a), smoothstep(.45, .85, b.a) * .8), foam = max(smoothstep(.55, .1, d + (b.r - .5) * .5), smoothstep(.45, 1.0, tall + (b.g - .5) * .5)); foam = max(foam, smoothstep(.75, 1.05, lace + .45 * smoothstep(5., .5, d))); foam = clamp(foam, 0., 1.);
          c = mix(c, vec3(1., 1.02, 1.02) * (.86 + .14 * b.g), foam); c *= mix(vec3(1.), vec3(1.15, .85, .7), blaze);
          gl_FragColor = vec4(c, max(mix(.5, .8, smoothstep(0., 3., d)), foam * .96) * at.z * smoothstep(0., .12, v));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.obj = new THREE.Mesh(g, material); this.obj.frustumCulled = false; this.obj.renderOrder = 2; this.obj.visible = false; this.obj.userData.free = () => { g.dispose(); material.dispose(); };
  }
  update(R: number): void { this.obj.visible = this.show > 0.01; this.obj.material.uniforms.at.value.set(this.z, this.high, this.show, Math.min(-R - 6, this.z - 5)); }
}

/** A burning glass that floats in the light, with a hot spot below it. */
export function lens(size: number): THREE.Object3D {
  const o = new THREE.Group(), glass = new THREE.Group(), p = new Pile(), ring = new THREE.TorusGeometry(0.62, 0.075, 10, 34).rotateX(Math.PI / 2), handle = bevel(0.9, 0.15, 0.17, 0.05);
  p.add(ring, "#e9b84a").add(handle, "#8a3f2b", 1.12, 0, 0); ring.dispose(); const pane = put(glass, G.disc, mat("#bfeaff", { glow: 0.5, rough: 0.1, clear: 0.35 }), 0, 0, 0, [0.6, 0.05, 0.6], false); pane.renderOrder = 5; glass.add(p.mesh());
  const beam = new THREE.CylinderGeometry(0.6, size * 0.5, 1, 28, 1, true), light = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: clock }, vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 u; uniform float time; void main() { gl_FragColor = vec4(vec3(1., .72, .25) * (.12 + .42 * (1. - u.y) * (1. - u.y)) * (.85 + .15 * sin(time * 30.)), 1.); }" }), ray = new THREE.Mesh(beam, light); ray.frustumCulled = false; ray.renderOrder = 5;
  const spot = new THREE.Mesh(G.spot, paint("#fff2b0", 0.85)), rim = new THREE.Mesh(G.flat, paint("#ff5a12", 0.95)); spot.position.y = 0.05; rim.position.y = 0.06; rim.scale.setScalar(size); spot.scale.setScalar(size * 0.55); spot.renderOrder = rim.renderOrder = 4;
  o.add(glass, ray, spot, rim); o.userData = { glass, ray, spot, rim, free: () => { beam.dispose(); light.dispose(); } }; return o;
}
const UP = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3(), from = new THREE.Vector3();
/** Hangs the glass between the sun and its spot. */
export function moveLens(o: THREE.Object3D, time: number): void {
  const { glass, ray, spot } = o.userData as Record<string, THREE.Object3D>, f = sunny.fall.value, h = 2.9; from.set(-f.x * f.z * 0.55, h, -f.y * f.z * 0.55); glass.position.copy(from); glass.rotation.set(0.25, time * 0.6, 0.15);
  way.copy(from).normalize(); ray.quaternion.setFromUnitVectors(UP, way); ray.position.copy(from).multiplyScalar(0.5); ray.scale.set(1, from.length(), 1); spot.scale.setScalar(spot.scale.x * 0.8 + (0.45 + Math.sin(time * 24) * 0.05) * 0.2);
}

/** Arrows along the way that the sun is going to jump. One draw call. */
export class SunWay {
  readonly obj: THREE.InstancedMesh; private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.32, 0.5, 0, 0.12, 0.5, 0, 0.5, 0, 0, 0.06, 0, 0, -0.32, -0.5, 0, 0.12, -0.5, 0], 3)); g.setIndex([0, 3, 1, 1, 3, 2, 3, 4, 5, 3, 5, 2]);
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthTest: false, toneMapped: false }); this.obj = new THREE.InstancedMesh(g, m, 11); this.obj.renderOrder = 6; this.obj.frustumCulled = false; this.obj.visible = false; this.obj.userData.free = () => { g.dispose(); m.dispose(); this.obj.dispose(); };
  }
  /** `where` gives the place of the sun at 0..1 of its way. `on` = how clearly, and `size` = how big the sun is. */
  draw(on: number, time: number, size: number, camera: THREE.Camera | null, where: (k: number, to: THREE.Vector3) => void): void {
    const n = this.obj.count; this.obj.visible = on > 0.02 && !!camera; if (!this.obj.visible) return;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), x = new THREE.Vector3(1, 0, 0).applyQuaternion(camera!.quaternion), y = new THREE.Vector3(0, 1, 0).applyQuaternion(camera!.quaternion);
    for (let i = 0; i < n; i++) {
      const k = 0.13 + (i / (n - 1)) * 0.87, run = (((time * 1.6 - k * 1.5) % 1) + 1) % 1; where(k - 0.03, a); where(k, b); this.o.position.copy(b); b.sub(a);
      this.o.quaternion.copy(camera!.quaternion); this.o.rotateZ(Math.atan2(b.dot(y), b.dot(x))); this.o.scale.setScalar(size * (i === n - 1 ? 1.1 : 0.5) * on * (1 + 0.35 * Math.exp(-run * 5))); this.o.updateMatrix(); this.obj.setMatrixAt(i, this.o.matrix); this.obj.setColorAt(i, this.c.set(run < 0.3 ? "#ffffff" : "#ff7a10"));
    }
    this.obj.instanceMatrix.needsUpdate = true; this.obj.instanceColor!.needsUpdate = true; (this.obj.material as THREE.MeshBasicMaterial).opacity = on;
  }
}

/** One shoe: a sole, a body with an opening, a tongue and laces. Looks along +x. */
export function shoe(color: string): THREE.Mesh {
  const p = new Pile(), ball = new THREE.SphereGeometry(1, 16, 10), half = new THREE.SphereGeometry(1, 18, 9, 0, 6.2832, 0, Math.PI / 2), hole = new THREE.CylinderGeometry(1, 1, 1, 16), collar = new THREE.TorusGeometry(1, 0.2, 7, 18).rotateX(Math.PI / 2), bar = bevel(1, 1, 1, 0.12);
  p.add(half, "#fff6ea", 0.06, 0, 0, [0, 0, 0], [0.37, 0.09, 0.185]).add(half, "#fff6ea", 0.2, 0, 0, [0, 0, 0], [0.26, 0.1, 0.195]);
  p.add(half, color, 0.17, 0.07, 0, [0, 0, 0], [0.24, 0.17, 0.165]).add(half, "#fff6ea", 0.31, 0.065, 0, [0, 0, 0], [0.115, 0.115, 0.155]).add(half, color, -0.1, 0.07, 0, [0, 0, 0], [0.2, 0.27, 0.155]);
  p.add(collar, color, -0.11, 0.3, 0, [0, 0, -0.16], [0.125, 0.16, 0.11]).add(hole, "#2a1a20", -0.11, 0.295, 0, [0, 0, -0.16], [0.105, 0.05, 0.09]).add(bar, "#fff6ea", 0.04, 0.3, 0, [0, 0, 0.95], [0.05, 0.2, 0.13]);
  for (let i = 0; i < 3; i++) p.add(bar, "#fff6ea", 0.085 + i * 0.062, 0.268 - i * 0.027, 0, [0, i % 2 ? 0.25 : -0.25, -0.42], [0.03, 0.028, 0.2]);
  for (const s of [-1, 1]) p.add(ball, "#fff6ea", 0.05, 0.3, s * 0.1, [0, s * 0.5, 0.3], [0.05, 0.03, 0.05]);
  for (const g of [ball, half, hole, collar]) g.dispose(); return p.mesh();
}

/** Drops of sweat: round below and pointed above, and they fall the way they point. One draw call. */
export class Drops {
  readonly obj: THREE.InstancedMesh; private all: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }[] = []; private o = new THREE.Object3D(); private v = new THREE.Vector3();
  constructor(most = 70) {
    const line = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return new THREE.Vector2(Math.sin(a) * (0.55 + 0.45 * Math.cos(a) ** 2) * (a > 1.6 ? 1 : 0.55 + 0.28 * a), Math.cos(a) * (a < 1.57 ? 1.9 : 1)); }), g = new THREE.LatheGeometry(line, 10), m = new THREE.MeshStandardMaterial({ color: "#7fdcff", roughness: 0.12, emissive: "#2f9fe0", emissiveIntensity: 0.45 });
    this.obj = new THREE.InstancedMesh(g, m, most); this.obj.count = 0; this.obj.frustumCulled = false; this.obj.userData.free = () => { g.dispose(); m.dispose(); this.obj.dispose(); };
  }
  add(x: number, y: number, z: number, side: number): void { if (this.all.length < this.obj.instanceMatrix.count) this.all.push({ x, y, z, vx: side * (1 + Math.random()), vy: 2.2 + Math.random() * 1.6, vz: Math.random() - 0.3, t: 0 }); }
  update(dt: number): void {
    let n = 0; for (const d of this.all) {
      d.t += dt; d.vy -= 12 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < 0.03 || d.t > 1) continue;
      this.all[n] = d; this.o.position.set(d.x, d.y, d.z); this.o.quaternion.setFromUnitVectors(UP, this.v.set(-d.vx, -d.vy, -d.vz).normalize()); this.o.scale.setScalar(0.062); this.o.updateMatrix(); this.obj.setMatrixAt(n++, this.o.matrix);
    }
    this.all.length = n; this.obj.count = n; this.obj.instanceMatrix.needsUpdate = true;
  }
}
