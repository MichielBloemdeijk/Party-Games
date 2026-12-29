import * as THREE from "three";
import { clock } from "../../../core/client/shade.ts";

const PAD = 0, ARROW = 1, MOUTH = 2, RING = 3;
/** Everything that is painted on the floor and moves: boost plates, arrows, the dark mouth of a pipe, and the circle that a mill sweeps. One draw call for all of them. */
export class Signs {
  readonly mesh: THREE.Mesh; private geo = new THREE.InstancedBufferGeometry();
  private at: number[] = []; private tint: number[] = []; private more: number[] = [];
  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2); this.geo.index = quad.index; this.geo.setAttribute("position", quad.getAttribute("position"));
    this.mesh = new THREE.Mesh(this.geo, material()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false; this.mesh.userData.own = true;
  }
  private put(kind: number, x: number, y: number, r: number, turn: number, color: THREE.ColorRepresentation, extra = 0): void { const c = new THREE.Color(color); this.at.push(x, y, r, kind); this.tint.push(c.r, c.g, c.b); this.more.push(turn, extra); }
  /** A plate of 2 by 2 that shoots you in the direction `dx`, `dy`. */
  pad(x: number, y: number, dx: number, dy: number, color = "#ffd92e"): void { this.put(PAD, x, y, 1.02, Math.atan2(dy, dx), color); }
  arrow(x: number, y: number, dx: number, dy: number, color: string, size = 0.7): void { this.put(ARROW, x, y, size, Math.atan2(dy, dx), color); }
  /** `out` is a mouth that things come out of. */
  mouth(x: number, y: number, r: number, color: string, out = false): void { this.put(MOUTH, x, y, r, 0, color, +out); }
  /** Dashes around a place, that turn with `speed` radians a second. */
  ring(x: number, y: number, r: number, color: string, speed = 0): void { this.put(RING, x, y, r + 0.1, 0, color, speed); }
  done(): THREE.Mesh {
    const g = this.geo, I = (a: number[], n: number) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);
    g.setAttribute("at", I(this.at, 4)); g.setAttribute("tint", I(this.tint, 3)); g.setAttribute("more", I(this.more, 2)); g.instanceCount = this.at.length / 4; this.mesh.visible = g.instanceCount > 0;
    return this.mesh;
  }
}
let kept: THREE.ShaderMaterial | null = null;
const material = () => (kept ??= new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { time: clock }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  vertexShader: "attribute vec4 at; attribute vec3 tint; attribute vec2 more; varying vec2 p; varying vec3 c; varying vec4 a; varying float e; void main() { a = at; c = tint; e = more.y; p = vec2(position.x, -position.y); float s = sin(more.x), o = cos(more.x); vec2 q = p * at.z; p = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x + q.x * o - q.y * s, .02, at.y + q.x * s + q.y * o, 1.); }",
  fragmentShader: `varying vec2 p; varying vec3 c; varying vec4 a; varying float e; uniform float time;
    float arrow(vec2 q, float w) { return abs(q.x + abs(q.y) * .85) - w; }
    void main() { float aa = fwidth(p.x) + fwidth(p.y), k = a.w, R = a.z; vec4 o = vec4(0.);
      if (k < .5) { vec2 b = abs(p) - .98 + .3; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .3, run = mod(p.x - time * 2.6, 1.) - .3, v = smoothstep(aa, -aa, arrow(vec2(run, p.y), .15)) * smoothstep(.62 + aa, .62 - aa, abs(p.y)); vec3 plate = mix(vec3(.05, .03, .12), vec3(.12, .07, .25), smoothstep(-.9, .9, p.x)); vec3 l = mix(plate, c, max(v * (.45 + .55 * smoothstep(-1., .6, p.x)), smoothstep(-.17 - aa, -.17 + aa, d))); o = vec4(l, smoothstep(aa, -aa, d)); }
      else if (k < 1.5) { vec2 q = p / R; float w = fwidth(q.x) + fwidth(q.y), run = mod(q.x - time * 1.1, .8) - .1, v = smoothstep(w, -w, arrow(vec2(run, q.y), .13)) * smoothstep(.6 + w, .6 - w, abs(q.y)) * smoothstep(1., .5, abs(q.x)); float dark = smoothstep(.12, 0., arrow(vec2(run, q.y), .13)) * smoothstep(.75, .55, abs(q.y)) * smoothstep(1., .5, abs(q.x)); o = vec4(mix(vec3(.03, .02, .07), c, v / max(.01, max(v, dark * .5))), max(v, dark * .5)); }
      else if (k < 2.5) { float d = length(p) / R, turn = atan(p.y, p.x), s = sin(turn * 3. + log(max(d, .02)) * 5. + time * (e > .5 ? -2.4 : 2.4)); vec3 deep = mix(vec3(.012, .01, .03), c * .42, smoothstep(.25, 1., d) * (.45 + .3 * smoothstep(-.2, .5, s))); o = vec4(deep, smoothstep(1. + aa / R, 1. - aa / R, d)); }
      else { float d = length(p), r = R - .1, turn = atan(p.y, p.x), dash = sin((turn - time * e) * floor(r * 3.2)); float w = smoothstep(.055 + aa, .055 - aa * .5, abs(d - r)); o = vec4(c, w * smoothstep(-.2, .1, dash) * .62); }
      if (o.a < .01) discard; gl_FragColor = o;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
