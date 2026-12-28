import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { noiseUniform } from "../../../core/client/shade.ts";
import type { Paintwork } from "./paintwork.ts";

const MOST = software ? 160 : 640, CROWNS = 14, UP = new THREE.Vector3(0, 1, 0);
interface How { a?: number; cone?: number; speed?: number; up?: number; size?: number; life?: number; gravity?: number; /** 0 for drops, 1 for long threads with a thin tail. */ thread?: number; /** Seconds before it starts. */ wait?: number }
/** What is on a line, for paint that lands on walls. The same as `castRay`, with y up. */
export type Cast = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => { t: number; nx: number; ny: number; nz: number } | null;

// Paint flies along its own path: every point of a drop is where the drop was a moment ago, so a fast one becomes a thread that bends down.
// The graphics card works it all out from where and how a drop started, so hundreds of them cost next to nothing.
const PATH = `
attribute vec4 from, speed; attribute vec4 kind; uniform float now;
vec3 way(float t) { return from.xyz + speed.xyz * t - vec3(0., speed.w * t * t * .5, 0.); }`;
const FLY = `
float t = now - from.w, life = kind.y, s = position.z, much = kind.z; vec3 vel = speed.xyz - vec3(0., speed.w * t, 0.); float fast = length(vel);
vec3 ahead = fast > .001 ? vel / fast : vec3(0., 1., 0.), side = normalize(cross(ahead, abs(ahead.y) > .95 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), over = cross(side, ahead);
vec3 mid = way(t); float far = length(mid - cameraPosition);
// Small at first and gone before it vanishes, and never big right in front of your eyes.
float R = min(kind.x, max(0., far - .25) * .035) * min(1., .35 + t * 16.) * clamp((1. - t / life) * 3.5, 0., 1.) * step(0., t) * step(t, life);
// A round drop, or a thick head with a thin tail and a few beads in it.
float ball = sqrt(max(0., 1. - (2. * s - 1.) * (2. * s - 1.))), tear = s < .2 ? sqrt(max(0., 1. - pow(1. - s / .2, 2.))) : pow(1. - (s - .2) / .8, 2.3) * .95 + .05 + .17 * pow(.5 + .5 * sin(s * 21. + kind.w * 40.), 3.) * smoothstep(.3, .5, s) * (1. - s);
float wide = mix(ball, tear, much), back = min(t, mix(0., .13, much));
vec3 c = mix(mid, way(t - back * s), step(.001, much)) - ahead * (s - .5) * 2. * R * (1. + much * .7);
float lump = 1. + .2 * sin(atan(position.y, position.x) * 2. + kind.w * 50. + t * 26.) * (1. - much * .6);
vec3 round_ = side * position.x + over * position.y;`;

/** A ring of paint that jumps up when something bursts: it opens, gets fingers along its edge, and tears. */
const CROWN = `
attribute vec4 from, kind; uniform float now; uniform sampler2D noise; varying vec3 vTorn;
float rag(float a, float k) { return texture2D(noise, vec2(cos(a), sin(a)) * k + kind.w * 7.).r; }
vec3 crown(float a, float s, float t) {
  // Up on the outside, over the thick edge, and down again on the inside.
  float h = 1. - abs(1. - s * 2.), side = s < .5 ? 1. : -1., e = 1. - pow(1. - t, 2.4), wild = rag(a, .3);
  // Fingers, never at the same distance and never as long as each other.
  float n = 9. + floor(kind.w * 4. + kind.x * 1.2), q = .5 + .5 * sin(a * n + wild * 9. + kind.w * 20.), peak = pow(q, 5.) * (.1 + 1.5 * pow(rag(a + 2., .27), 1.5));
  float tall = kind.x * (.17 + wild * .24 + peak * .6) * (kind.x > 2. ? .8 : 1.) * sin(min(1., .14 + t * .93) * 3.1416), r = kind.x * (.2 + .5 * e) * (1. + h * h * (.12 + .42 * e) * (1. + peak * .5)) * (.86 + .28 * wild);
  float thick = kind.x * (.016 + .03 * h * h + .03 * peak * h) * sqrt(max(0., 1. - pow(h, 6.))) * (1. - .55 * t);
  r += thick * side; return vec3(cos(a) * r, h * tall - h * h * h * tall * .18 * e, sin(a) * r);
}`;

/**
 * Paint that flies around, in layers: a crown that jumps up and tears, threads with a thick head, and drops of many sizes.
 * It leaves a mark where it lands. Everything together is two objects.
 */
export class Drops {
  readonly mesh: THREE.Mesh; readonly crowns: THREE.Mesh;
  amount = 1;
  cast: Cast = () => null;
  private now = { value: 0 };
  private next = 0; private top = 0; private crown = 0; private crownEnd = 0;
  private from = new Float32Array(MOST * 4); private speed = new Float32Array(MOST * 4); private kind = new Float32Array(MOST * 4); private tint = new Float32Array(MOST * 3); private ends = new Float32Array(MOST);
  private cFrom = new Float32Array(CROWNS * 4); private cKind = new Float32Array(CROWNS * 4); private cTint = new Float32Array(CROWNS * 3);
  private geo: THREE.InstancedBufferGeometry; private crownGeo: THREE.InstancedBufferGeometry;
  /** Marks that still have to land: when, where, which way, how big and which colour. */
  private marks: { at: number; p: THREE.Vector3; n: THREE.Vector3; size: number; color: string }[] = [];
  private work: Paintwork; private c = new THREE.Color();
  private sent = 0;

  constructor(scene: THREE.Scene, work: Paintwork) {
    this.work = work;
    const geo = (g: THREE.BufferGeometry, all: [string, Float32Array, number][]) => { const o = new THREE.InstancedBufferGeometry(); o.index = g.index; for (const k of ["position", "normal"]) o.setAttribute(k, g.getAttribute(k)); for (const [name, a, n] of all) o.setAttribute(name, new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage)); o.instanceCount = 0; return o; };
    // Round and as long as one: z is how far it is from the head.
    const tube = new THREE.CylinderGeometry(1, 1, 1, software ? 5 : 8, software ? 4 : 8, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5); tube.deleteAttribute("uv");
    this.geo = geo(tube, [["from", this.from, 4], ["speed", this.speed, 4], ["kind", this.kind, 4], ["tint", this.tint, 3]]);
    this.mesh = new THREE.Mesh(this.geo, this.wet(PATH, FLY, "vec3 transformed = c + round_ * R * wide * lump;", "vec3 objectNormal = normalize(round_ * (.25 + wide) + ahead * (1. - 2. * s) * mix(1., .35, much));", "drops"));
    const sheet = new THREE.PlaneGeometry(1, 1, software ? 24 : 84, software ? 4 : 14).translate(0.5, 0.5, 0); sheet.deleteAttribute("uv");
    this.crownGeo = geo(sheet, [["from", this.cFrom, 4], ["kind", this.cKind, 4], ["tint", this.cTint, 3]]);
    this.crowns = new THREE.Mesh(this.crownGeo, this.wet(CROWN, `float t = clamp((now - from.w) / kind.y, 0., 1.), a = position.x * 6.28318, h = position.y; float on = step(from.w, now) * step(now - from.w, kind.y); vec3 c = crown(a, h, t), ca = crown(a + .06, h, t) - c, ch = crown(a, min(1., h + .02), t) - crown(a, max(0., h - .02), t); vTorn = vec3(a, 1. - abs(1. - position.y * 2.), t);`,
      "vec3 transformed = from.xyz + c * on;", "vec3 objectNormal = normalize(cross(ca, ch) + vec3(0., .0001, 0.));", "crown",
      "float hole = texture2D(noise, vec2(cos(vTorn.x), sin(vTorn.x)) * .5 + vTorn.y * .35).g; if (hole < (vTorn.z - .32) * 1.5 * (1.15 - vTorn.y * .5)) discard;"));
    (this.crowns.material as THREE.Material).side = THREE.DoubleSide;
    for (const m of [this.mesh, this.crowns]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  private wet(head: string, first: string, move: string, bend: string, key: string, cut = ""): THREE.Material {
    const m = solid({ color: "#ffffff", roughness: 0.13 });
    m.onBeforeCompile = (s) => {
      s.uniforms.now = this.now; s.uniforms.noise = noiseUniform;
      s.vertexShader = s.vertexShader.replace("void main() {", `${head}\nattribute vec3 tint; varying vec3 vTint;\nvoid main() { vTint = tint;\n${first}`).replace("#include <beginnormal_vertex>", bend).replace("#include <begin_vertex>", move);
      s.fragmentShader = s.fragmentShader.replace("void main() {", `varying vec3 vTint; ${key === "crown" ? "varying vec3 vTorn; uniform sampler2D noise;" : ""}\nvoid main() { ${cut}`).replace("#include <color_fragment>", "diffuseColor.rgb *= vTint;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vTint * .16;");
    };
    m.customProgramCacheKey = () => `paint-${key}`;
    return m;
  }

  /** Drops, or threads. `n` is how many. */
  burst(x: number, y: number, z: number, n: number, color: string, { a = 0, cone = Math.PI * 2, speed = 3, up = 3, size = 0.1, life = 0.6, gravity = 14, thread = 0, wait = 0 }: How = {}): void {
    this.c.set(color); const now = this.now.value + wait;
    for (let i = Math.max(1, Math.round(n * this.amount)); i > 0; i--) {
      const k = this.next++ % MOST, j = k * 4, w = a + (Math.random() - 0.5) * cone, s = speed * (thread ? 0.5 + Math.random() * 0.7 : 0.2 + Math.random() * 0.95), g = gravity * 1.25;
      const vx = Math.cos(w) * s, vz = Math.sin(w) * s, vy = up * (thread ? 0.35 + Math.random() * 0.75 : Math.random() * 1.05 - 0.1);
      // Many small ones and a few big ones: from 1 to 8.
      const r = thread ? size * (0.24 + Math.random() * 0.3) : size * (0.09 + 0.62 * Math.random() ** 5); let last = life * (0.7 + Math.random() * 0.8);
      if (r > 0.028 && g > 4) {
        // Where it comes down, so that it stops there and leaves a mark.
        let px = x, py = y, pz = z; const step = 0.11;
        for (let t = 0; t < last; t += step) {
          const qx = x + vx * (t + step), qy = y + vy * (t + step) - (g * (t + step) ** 2) / 2, qz = z + vz * (t + step), hit = this.cast(px, py, pz, qx - px, qy - py, qz - pz);
          if (hit) { last = t + hit.t * step; this.marks.push({ at: now + last, p: new THREE.Vector3(px + (qx - px) * hit.t, py + (qy - py) * hit.t, pz + (qz - pz) * hit.t), n: new THREE.Vector3(hit.nx, hit.ny, hit.nz), size: 0.1 + r * (thread ? 5 : 4), color }); break; }
          px = qx; py = qy; pz = qz;
        }
      }
      const off = 0.02 * Math.min(1, size * 8) * (2 + Math.random() * 6), o = thread ? 0 : off; this.from.set([x + (vx / (s + 0.1)) * o, y + (Math.random() - 0.4) * o, z + (vz / (s + 0.1)) * o, now + (thread ? 0 : Math.random() * 0.05)], j); this.speed.set([vx, vy, vz, g], j); this.kind.set([Math.min(0.13, r), Math.max(0.05, last), thread ? 0.75 + Math.random() * 0.25 : Math.random() * 0.35 * Math.min(1, speed / 6), Math.random()], j); this.c.toArray(this.tint, k * 3);
      this.ends[k] = now + last; this.top = Math.max(this.top, k + 1);
    }
  }
  /** A ring of paint that jumps up from the ground, `size` wide. */
  splash(x: number, y: number, z: number, size: number, color: string, time = 0.36): void {
    const k = this.crown++ % CROWNS; this.cFrom.set([x, y, z, this.now.value], k * 4); this.cKind.set([size, time, 0, Math.random()], k * 4); this.c.set(color).toArray(this.cTint, k * 3);
    // Drops that let go of the edge when it is at its widest.
    for (let i = Math.round((6 + size * 9) * this.amount); i > 0; i--) { const a = Math.random() * 6.283, q = 0.2 + Math.random() * 0.5, r = size * (0.35 + 0.5 * q); this.burst(x + Math.cos(a) * r, y + size * (0.3 + Math.random() * 0.4) * Math.sin(q * 3.1), z + Math.sin(a) * r, 1, color, { a, cone: 0.5, speed: 0.8 + size * 2.4, up: 1 + size * 1.6, size: 0.05 + size * 0.09, life: 0.6, wait: time * q }); }
    this.crownEnd = Math.max(this.crownEnd, this.now.value + time); this.crownGeo.instanceCount = Math.min(CROWNS, this.crown); this.crowns.visible = true; this.send(this.crownGeo, ["from", "kind", "tint"]);
  }
  private send(g: THREE.InstancedBufferGeometry, all: string[]): void { for (const k of all) g.getAttribute(k).needsUpdate = true; }

  /** `mark` puts paint where drops landed. */
  update(dt: number, mark: (p: THREE.Vector3, n: THREE.Vector3, size: number, color: string) => void = (p, n, size, color) => this.work.splat(p, n, size, color, 0)): void {
    const now = (this.now.value += dt);
    while (this.top && this.ends[this.top - 1] < now) this.top--;
    if (!this.top) this.next = this.sent = 0;
    // The shader moves existing drops. Upload only new arrivals, in two pieces if the ring wraps.
    if (this.next > this.sent) {
      const count = Math.min(MOST, this.next - this.sent), start = count === MOST ? 0 : this.sent % MOST;
      const first = Math.min(count, MOST - start);
      for (const key of ["from", "speed", "kind", "tint"]) {
        const a = this.geo.getAttribute(key) as THREE.InstancedBufferAttribute;
        // Keep pending ranges from skipped frames unless we started over or replaced every slot.
        if (!this.sent || count === MOST) a.clearUpdateRanges();
        a.addUpdateRange(start * a.itemSize, first * a.itemSize);
        if (count > first) a.addUpdateRange(0, (count - first) * a.itemSize);
        a.needsUpdate = true;
      }
      this.sent = this.next;
    }
    this.geo.instanceCount = this.top; this.mesh.visible = this.top > 0; this.crowns.visible = this.crownEnd > now; if (!this.crowns.visible) this.crown = 0;
    let most = 10;
    for (let i = this.marks.length - 1; i >= 0 && most; i--) { const m = this.marks[i]; if (m.at > now) continue; mark(m.p, m.n, m.size, m.color); this.marks[i] = this.marks[this.marks.length - 1]; this.marks.pop(); most--; }
  }
}
export { UP };
