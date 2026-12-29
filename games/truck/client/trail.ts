import * as THREE from "three";
import type { Country } from "../country.ts";

/** A place on the way, and which way it goes there. */
export interface Dot { x: number; y: number; dx: number; dy: number }
const MOST = 72;

/**
 * The way to go, painted on the road: bright arrows with a dark edge that run ahead of you. It bends with the road and follows every hill.
 * In a yard there is a dark line with a bright edge below them, because there is no road to follow there, and lamps shine on the ground.
 */
export class Trail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private at = new THREE.BufferAttribute(new Float32Array(MOST * 6), 3); private uv = new THREE.BufferAttribute(new Float32Array(MOST * 4), 2); private n = 0; private far = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), index: number[] = []; g.setAttribute("position", this.at.setUsage(THREE.DynamicDrawUsage)); g.setAttribute("uv", this.uv.setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(index);
    // `gap` is from arrow to arrow, and `line` how strong the line below them is.
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { color: { value: new THREE.Color() }, run: { value: 0 }, gap: { value: 9 }, line: { value: 0 }, wide: { value: 2 }, total: { value: 1 } },
      vertexShader: "varying vec2 p; void main() { p = uv; vec4 m = modelViewMatrix * vec4(position, 1.); float far = length(m.xyz); gl_Position = projectionMatrix * m; vec4 f = projectionMatrix * vec4(m.xyz * (1. - min(.35, far * .008) / far), 1.); gl_Position.z = f.z / f.w * gl_Position.w; }",
      fragmentShader: `varying vec2 p; uniform vec3 color; uniform float run, gap, line, wide, total;
        void main() {
          float x = abs(p.x), aa = fwidth(p.x), y = (mod(p.y - run, gap) - gap * .5) / 1.6, ay = max(aa, fwidth(p.y) / 1.6);
          // An arrow: two legs that meet in a point. How far it is from its middle line, across the leg.
          float leg = abs(y + x * .85 - wide * .28) * .76, body = max(leg - wide * .2, x - wide * .84), mark = smoothstep(ay * .7, -ay * .7, body), edge = smoothstep(ay * .7, -ay * .7, body - .26);
          float band = smoothstep(aa, -aa, x - wide * .5) * line, rim = smoothstep(aa, -aa, x - wide * .5 - .2) * line;
          float ends = smoothstep(0., 5., p.y) * smoothstep(0., 7., total - p.y);
          vec3 c = mix(color * .8, vec3(.03, .04, .12), band); float a = max(band * .72, rim * .85); c = mix(c, vec3(.02, .03, .09), edge); a = max(a, edge * .8); c = mix(c, color, mark); a = max(a, mark);
          gl_FragColor = vec4(c, a * ends); if (gl_FragColor.a < .01) discard;
          #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
  }
  begin(): void { this.n = this.far = 0; }
  put(C: Country, d: Dot, wide: number): void {
    if (this.n >= MOST) return; const i = this.n++, w = wide + 0.3, A = this.at, U = this.uv, o = Math.max(0, i - 1) * 2;
    if (i) this.far += Math.hypot(d.x - (A.getX(o) + A.getX(o + 1)) / 2, d.y - (A.getZ(o) + A.getZ(o + 1)) / 2);
    for (const s of [0, 1]) { const k = s ? w : -w, x = d.x - d.dy * k, y = d.y + d.dx * k; A.setXYZ(i * 2 + s, x, C.height(x, y) + 0.2, y); U.setXY(i * 2 + s, k, this.far); }
  }
  /** All of a way at once, with its sharp corners made round. */
  bend(C: Country, way: Dot[], wide: number): void {
    for (let pass = 0; pass < 6; pass++) for (let i = 1, px = way[0]?.x, py = way[0]?.y; i < way.length - 1; i++) { const q = way[i], x = q.x, y = q.y; q.x = (px + x * 2 + way[i + 1].x) / 4; q.y = (py + y * 2 + way[i + 1].y) / 4; px = x; py = y; }
    way.forEach((q, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y); if (l > 0.01) { q.dx = (b.x - a.x) / l; q.dy = (b.y - a.y) / l; } this.put(C, q, wide); });
  }
  end(color: string, wide: number, gap: number, line: number, run: number): void {
    this.mesh.visible = this.n > 1; if (!this.mesh.visible) return;
    this.mesh.geometry.setDrawRange(0, (this.n - 1) * 6); this.at.needsUpdate = this.uv.needsUpdate = true; const u = this.mesh.material.uniforms;
    u.color.value.set(color); u.wide.value = wide; u.gap.value = gap; u.line.value = line; u.run.value = run % gap; u.total.value = this.far;
  }
}

/** A tall light above the yard you have to go to, in its own colour. */
export class Beacon {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 90, 20, 1, true).translate(0, 45, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { color: { value: new THREE.Color() }, power: { value: 0 } },
      vertexShader: "varying float h; varying vec3 n, v; void main() { h = uv.y; vec4 m = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -m.xyz; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying float h; varying vec3 n, v; uniform vec3 color; uniform float power; void main() { float side = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(color * 1.1, pow(1. - h, 1.6) * side * side * power);\n#include <colorspace_fragment>\n }" }));
    this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  set(C: Country, depot: number, color: string, from: { x: number; y: number }): void {
    const d = C.depots[depot], away = d ? Math.hypot(d.x - from.x, d.y - from.y) : 0, k = Math.max(0, Math.min(1, (away - 55) / 45)); this.mesh.visible = k > 0; if (!k) return;
    this.mesh.position.set(d.x, d.h, d.y); this.mesh.material.uniforms.color.value.set(color); this.mesh.material.uniforms.power.value = k * 0.62;
  }
}
