import * as THREE from "three";

/** A ring on the floor that fills up. */
export class Meter {
  readonly obj: THREE.Mesh; private u = { part: { value: 0 }, color: { value: new THREE.Color() }, wide: { value: 0.16 }, back: { value: 0.25 } };
  constructor(to: THREE.Object3D, r: number, wide = 0.16, back = 0.25) {
    this.u.wide.value = wide; this.u.back.value = back;
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: "varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec2 at; uniform float part, wide, back; uniform vec3 color; void main() { float d = length(at), w = fwidth(d) * 1.5, r = smoothstep(1., 1. - w, d) * smoothstep(1. - wide - w, 1. - wide, d), a = fract(atan(at.x, at.y) / 6.28318 + 1.); float on = step(a, part); if (r < .01) discard; gl_FragColor = vec4(mix(vec3(.02, .02, .06), color, on), r * mix(back, 1., on)); }" }));
    this.obj.scale.setScalar(r); this.obj.renderOrder = 2; to.add(this.obj);
  }
  set(part: number, color: THREE.ColorRepresentation, power = 1): void { this.u.part.value = part; this.u.color.value.set(color).multiplyScalar(power); }
}
