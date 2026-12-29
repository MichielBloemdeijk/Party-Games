import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Country } from "../country.ts";

/** How many places along a patch know how high the road is there. */
const ROWS = 7, MAX = 48;
const own = (n: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
const ADDS = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

/**
 * The light of trucks. On the road it is a patch that follows the slope, so a hill never cuts it off in a straight line.
 * In the air it is a soft ribbon that always turns its flat side to you, and is gone before it touches the ground.
 */
export class Beams {
  readonly obj = new THREE.Group();
  private road = new THREE.InstancedBufferGeometry(); private air = new THREE.InstancedBufferGeometry(); private n = 0; private m = 0; private c = new THREE.Color();
  private place = own(MAX, 4); private size = own(MAX, 4); private tint = own(MAX, 3); private low = own(MAX, 4); private high = own(MAX, 3);
  private lamp = own(MAX, 4); private way = own(MAX, 3); private glow = own(MAX, 3);
  constructor() {
    const flat = new THREE.PlaneGeometry(1, 2, ROWS - 1, 2).translate(0.5, 0, 0), strip = new THREE.PlaneGeometry(1, 2, 4, 1).translate(0.5, 0, 0);
    this.road.index = flat.index; this.road.setAttribute("position", flat.getAttribute("position")); this.air.index = strip.index; this.air.setAttribute("position", strip.getAttribute("position"));
    for (const [k, a] of Object.entries({ place: this.place, size: this.size, tint: this.tint, low: this.low, high: this.high })) { a.setUsage(THREE.DynamicDrawUsage); this.road.setAttribute(k, a); }
    for (const [k, a] of Object.entries({ lamp: this.lamp, way: this.way, tint: this.glow })) { a.setUsage(THREE.DynamicDrawUsage); this.air.setAttribute(k, a); }
    const road = new THREE.ShaderMaterial({ ...ADDS, blendSrc: THREE.DstColorFactor, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 place, size, low; attribute vec3 tint, high; varying vec2 p; varying vec3 c; varying float kind;
        void main() { p = position.xy; c = tint; kind = size.w; float h[7] = float[7](low.x, low.y, low.z, low.w, high.x, high.y, high.z);
          float u = p.x * size.x, v = p.y * size.y; gl_Position = projectionMatrix * viewMatrix * vec4(place.x + place.z * u - place.w * v, h[int(p.x * 6. + .5)] + v * size.z + .11, place.y + place.w * u + place.z * v, 1.); }`,
      fragmentShader: `varying vec2 p; varying vec3 c; varying float kind;
        void main() { float k;
          if (kind > .5) { vec2 q = vec2(p.x * 2. - 1., p.y); float r = dot(q, q); if (r > 1.) discard; k = (1. - r) * (1. - r); }
          else {
            // Two lamps that melt together, wider and weaker the further they get.
            float x = clamp(p.x, 0., 1.), y = p.y / mix(.26, .92, x * (1.6 - .6 * x)), two = .42 * (1. - smoothstep(0., .4, x)), a = abs(y) - two;
            k = smoothstep(0., .22, x) * (1. - x) * (1. - x * .6) * exp(-a * a * 2.3) * (1. - smoothstep(.6, 1., abs(p.y))); }
          gl_FragColor = vec4(c * k, 1.); }` });
    const air = new THREE.ShaderMaterial({ ...ADDS, blendSrc: THREE.OneFactor, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 lamp; attribute vec3 way, tint; varying vec2 p; varying vec3 c; varying float up;
        void main() { p = position.xy; vec3 a = lamp.xyz + way * p.x * 8., e = a - cameraPosition, s = cross(way, e); float l = length(s) / length(e); s = normalize(s);
          a += s * p.y * mix(.2, 1.5, p.x); up = a.y - lamp.w; c = tint * smoothstep(.12, .6, l); gl_Position = projectionMatrix * viewMatrix * vec4(a, 1.); }`,
      fragmentShader: `varying vec2 p; varying vec3 c; varying float up; void main() { float y = 1. - p.y * p.y; gl_FragColor = vec4(c * (1. - p.x) * (1. - p.x) * y * y * smoothstep(.1, 1., up), 1.); }` });
    const a = new THREE.Mesh(this.road, road), b = new THREE.Mesh(this.air, air); a.frustumCulled = b.frustumCulled = false; a.renderOrder = 1; b.renderOrder = 5; this.obj.add(a, b);
  }
  /** Light on the road from this place in direction `a`. `kind` 0 is a pair of headlamps, 1 a round patch. */
  onRoad(C: Country, x: number, y: number, a: number, long: number, wide: number, color: string, power: number, kind: 0 | 1 = 0): void {
    if (this.n >= MAX || power < 0.02) return;
    const i = this.n++, c = Math.cos(a), s = Math.sin(a), h = (k: number) => C.height(x + c * long * k, y + s * long * k), mx = x + c * long * 0.4, my = y + s * long * 0.4, t = this.c.set(color).multiplyScalar(power);
    this.place.setXYZW(i, x, y, c, s); this.size.setXYZW(i, long, wide, (C.height(mx - s * 2, my + c * 2) - C.height(mx + s * 2, my - c * 2)) / 4, kind); this.tint.setXYZ(i, t.r, t.g, t.b);
    this.low.setXYZW(i, h(0), h(1 / 6), h(2 / 6), h(3 / 6)); this.high.setXYZ(i, h(4 / 6), h(5 / 6), h(1));
  }
  /** Light in the air, from a lamp. `floor` is how high the road is there. */
  inAir(at: THREE.Vector3, way: THREE.Vector3, floor: number, color: string, power: number): void {
    if (this.m >= MAX) return;
    const i = this.m++, t = this.c.set(color).multiplyScalar(power * (software ? 0.6 : 1)); this.lamp.setXYZW(i, at.x, at.y, at.z, floor); this.way.setXYZ(i, way.x, way.y, way.z); this.glow.setXYZ(i, t.r, t.g, t.b);
  }
  end(): void {
    this.road.instanceCount = this.n; this.air.instanceCount = this.m; this.obj.children[0].visible = this.n > 0; this.obj.children[1].visible = this.m > 0; this.n = this.m = 0;
    for (const a of [this.place, this.size, this.tint, this.low, this.high, this.lamp, this.way, this.glow]) a.needsUpdate = true;
  }
}
