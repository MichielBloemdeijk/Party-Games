import * as THREE from "three";
import type { WarView } from "./view.ts";

/** A thin beam of light in your own colour on every planet that you can go to, so that you see from the helm where you can choose. */
export class Beams {
  readonly obj: THREE.InstancedMesh; private o = new THREE.Object3D(); private k = 0; private list: number[] = []; private p = new THREE.Vector3(); private color = { value: new THREE.Color() }; private fade = { value: 0 }; private t = { value: 0 };
  constructor() {
    this.obj = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: this.color, k: this.fade, t: this.t },
      vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }",
      fragmentShader: "uniform vec3 c; uniform float k, t; varying vec2 v; void main() { float x = abs(v.x - .5) * 2., y = v.y; float core = exp(-x * x * 70.), wide = exp(-x * x * 9.) * .22, run = .75 + .5 * smoothstep(.12, 0., abs(fract(y * 1.4 - t * .35) - .5)); gl_FragColor = vec4((c * 1.3 * (core + wide) + vec3(core * .35)) * run * pow(1. - y, 1.5) * smoothstep(0., .06, y) * k * .5, 1.); }" }), 24);
    this.obj.frustumCulled = false; this.obj.count = 0; this.obj.renderOrder = 2;
  }
  update(dt: number, T: number, to: number[], own: THREE.Color, view: WarView, me: THREE.Vector3): void {
    if (to.length) this.list = to; this.k += ((to.length ? 1 : 0) - this.k) * Math.min(1, dt * 4); this.obj.visible = this.k > 0.02; if (!this.obj.visible) return;
    this.color.value.copy(own); this.fade.value = this.k; this.t.value = T; let n = 0; const e = view.camera.position;
    for (const i of this.list) {
      if (n >= 24) break; const p = view.spot(i, this.p), d = Math.hypot(p.x - me.x, p.z - me.z), near = Math.min(1, Math.max(0, (d - 8) / 10)); if (near <= 0) continue;
      // Turns to the camera, and stays as thin from far as from close by.
      this.o.position.copy(p); this.o.position.y += 2.4; this.o.rotation.set(0, Math.atan2(e.x - p.x, e.z - p.z), 0); this.o.scale.set((0.9 + d * 0.022) * near, 11, 1); this.o.updateMatrix(); this.obj.setMatrixAt(n++, this.o.matrix);
    }
    this.obj.count = n; this.obj.instanceMatrix.needsUpdate = true;
  }
}
