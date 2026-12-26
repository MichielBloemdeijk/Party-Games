import * as THREE from "three";
import { HEX_SIZE, TILES } from "../../shared/hex.ts";
import { AROUND, LAND, SIZE, isOpen, wedgeOf } from "../map.ts";
import { clock } from "./art.ts";

export const MARK = { NONE: 0, MOVE: 1, ATTACK: 2, BUILD: 3 } as const;
export interface Paint { color: (owner: number) => THREE.Color; dead: Set<number>; marks: Map<number, number>; hover: number; selected: number; warn: number; lit: number }

/** All sectors in one draw call. Borders, warnings and highlights are drawn by the shader. */
export class BoardMesh {
  readonly obj: THREE.Mesh;
  private pos = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 2), 2);
  private col = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 3), 3);
  /** Border bits, kind of land, highlight, and flags: 1 = without power, 2 = warning, 4 = lit, 8 = hover, 16 = selected, 32 = owned. */
  private info = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 4), 4);
  private geo: THREE.InstancedBufferGeometry;

  constructor() {
    const base = new THREE.CylinderGeometry(HEX_SIZE * 0.975, HEX_SIZE * 0.8, 0.34, 6, 1).toNonIndexed(), geo = new THREE.InstancedBufferGeometry();
    base.translate(0, -0.17, 0);
    for (const k of ["position", "normal"]) geo.setAttribute(k, base.getAttribute(k));
    for (const [k, a] of [["iPos", this.pos], ["iCol", this.col], ["iInfo", this.info]] as const) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
    this.geo = geo;
    this.obj = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { t: clock },
      vertexShader: `attribute vec2 iPos; attribute vec3 iCol; attribute vec4 iInfo; varying vec2 p, at; varying vec3 col, n; varying vec4 info; varying float h;
        void main() { p = position.xz; at = iPos; col = iCol; info = iInfo; n = normal; h = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(position.x + iPos.x, position.y, position.z + iPos.y, 1.); }`,
      fragmentShader: `varying vec2 p, at; varying vec3 col, n; varying vec4 info; varying float h; uniform float t;
        void main() {
          int edges = int(info.x + .5), land = int(info.y + .5), mark = int(info.z + .5), flags = int(info.w + .5);
          bool owned = (flags & 32) > 0, dead = (flags & 1) > 0;
          if (n.y < .5) { gl_FragColor = vec4((owned ? col * .16 : vec3(.03, .04, .075)) * (1. + h * 2.4), 1.); return; }
          float rim = 0., line = 0., halo = 0.;
          for (int k = 0; k < 6; k++) {
            float a = float(k) * 1.0471976, d = 1. - dot(p, vec2(cos(a), sin(a)));
            rim = max(rim, smoothstep(.075, .035, d));
            if ((edges >> k & 1) > 0) { line = max(line, smoothstep(.15, .1, d)); halo = max(halo, exp(-d * 3.4)); }
          }
          float r = length(p), tint = owned ? 1. : 0.;
          vec3 c = mix(vec3(.022, .03, .062), col * .17 + vec3(.01, .014, .03), tint) * (1.25 - r * .4);
          c += (owned ? col * .16 : vec3(.045, .065, .12)) * rim;
          if (land == ${LAND.NEBULA}) c += mix(vec3(.05, .16, .19), vec3(.16, .06, .22), .5 + .5 * sin(at.x + p.x * 2. + t * .4)) * (1.1 - r * .7) * .8;
          if (land == ${LAND.ASTEROIDS}) c *= .7;
          if (dead) { float s = step(.5, fract((p.x + p.y) * 2.5 + t * .15)); c = mix(vec3(dot(c, vec3(.33))), c, .4) * (.5 + .5 * s); line *= .55 + .35 * sin(t * 6.); halo *= .3; }
          c += col * (line * 1.15 + halo * .34);
          vec2 w = at + p;
          if ((flags & 2) > 0) { float s = smoothstep(.35, .65, sin(length(w) * 2.6 - t * 3.) * .5 + .5); c += vec3(1., .34, .06) * (.05 + .13 * s); }
          if ((flags & 4) > 0) c += vec3(1., .7, .25) * (.09 + .05 * sin(length(w) * 1.5 - t * 2.));
          if (mark > 0) { vec3 m = mark == 1 ? vec3(.35, .75, 1.) : mark == 2 ? vec3(1., .3, .25) : vec3(.4, 1., .6); float pulse = .75 + .25 * sin(t * 4.);
            c += m * (.1 * pulse + smoothstep(.09, .0, abs(r - .56)) * .6 * pulse); }
          if ((flags & 8) > 0) c += vec3(.16, .18, .24) + vec3(.4) * rim;
          if ((flags & 16) > 0) c += vec3(1., .9, .6) * (rim * .9 + .12);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.obj.frustumCulled = false;
  }

  update(land: ArrayLike<number>, owners: ArrayLike<number>, o: Paint): void {
    let n = 0;
    for (let i = 0; i < SIZE; i++) {
      if (!isOpen(land[i])) continue;
      const me = owners[i], t = TILES[i], c = me ? o.color(me) : null, dir = wedgeOf(i);
      let edges = 0;
      if (me) AROUND[i].forEach((j, k) => { if (j < 0 || owners[j] !== me || !isOpen(land[j])) edges |= 1 << k; });
      this.pos.setXY(n, t.x, t.y);
      this.col.setXYZ(n, c?.r ?? 0, c?.g ?? 0, c?.b ?? 0);
      this.info.setXYZW(n, edges, land[i], o.marks.get(i) ?? 0, (o.dead.has(i) ? 1 : 0) | (o.warn === dir ? 2 : 0) | (o.lit === dir ? 4 : 0) | (o.hover === i ? 8 : 0) | (o.selected === i ? 16 : 0) | (me ? 32 : 0));
      n++;
    }
    this.geo.instanceCount = n;
    this.pos.needsUpdate = this.col.needsUpdate = this.info.needsUpdate = true;
  }
}
