import * as THREE from "three";

const MAX = 24, LIFE = 0.17;
/** The arc that a weapon leaves in the air, in the colour of its clan. All of them are one draw. */
export class Slashes {
  readonly obj: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry(); private n = 0; private any = 0;
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); private look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); private tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); private c = new THREE.Color();
  constructor() {
    const g = this.geo, ring = new THREE.PlaneGeometry(1, 1, 14, 1); g.index = ring.index; g.setAttribute("position", ring.getAttribute("position"));
    this.look.array.fill(9);
    for (const [k, a] of [["at", this.at], ["look", this.look], ["tint", this.tint]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    g.instanceCount = MAX;
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: {},
      // at: middle, and which way. look: age, which side it starts, how wide, how big.
      vertexShader: `attribute vec4 at, look; attribute vec3 tint; varying vec2 p; varying float age; varying vec3 c;
        void main() { p = vec2(position.x + .5, position.y + .5); age = look.x / ${LIFE.toFixed(2)}; c = tint; float a = at.w + look.y * (position.x * -look.z), r = look.w * (1. + age * .12) * mix(.62, 1.04, p.y);
          vec4 w = vec4(at.x + cos(a) * r, at.y - (1. - p.y) * .12 + position.x * look.y * .18, at.z + sin(a) * r, 1.); gl_Position = age > 1. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec2 p; varying float age; varying vec3 c;
        void main() { float front = clamp(age * 2.2, 0., 1.), tail = smoothstep(front - .95, front, p.x) * step(p.x, front + .02), thin = 4. * p.y * (1. - p.y), edge = smoothstep(.0, .75, thin * sin(3.1416 * clamp(p.x, .02, 1.))); float a = tail * edge * (1. - age * age);
          gl_FragColor = vec4(mix(c, vec3(1.), .55 * smoothstep(.62, .95, p.y) * tail), a * .85);
          #include <colorspace_fragment>
        }`,
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 6; this.obj.visible = false;
  }
  /** `side` is 1 or -1: which way it goes around. */
  add(x: number, up: number, y: number, a: number, side: number, color: THREE.ColorRepresentation, big = 1.35, wide = 2.1): void {
    const i = this.n++ % MAX; this.at.setXYZW(i, x, up, y, a); this.look.setXYZW(i, 0, side, wide, big); this.c.set(color).multiplyScalar(1.1).toArray(this.tint.array, i * 3); this.at.needsUpdate = this.tint.needsUpdate = true; this.any = LIFE;
  }
  update(dt: number): void {
    this.obj.visible = (this.any -= dt) > 0; if (!this.obj.visible) return;
    for (let i = 0; i < MAX; i++) this.look.array[i * 4] += dt; this.look.needsUpdate = true;
  }
}
