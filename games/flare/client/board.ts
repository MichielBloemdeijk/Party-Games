import * as THREE from "three";
import { HEX_SIZE, TILES } from "../../../core/shared/hex.ts";
import { AROUND, SIZE, isOpen, wedgeOf } from "../map.ts";
import { SEEN, calm, clock } from "./art.ts";

export const MARK = { NONE: 0, MOVE: 1, ATTACK: 2, BUILD: 3, COVER: 4 } as const;
export interface Paint { color: (owner: number) => THREE.Color; dead: Set<number>; marks: Map<number, number>; planned: Set<number>; hover: number; selected: number; warn: number; lit: number; /** Only in a campaign: the sector of every system, and the one where everybody plays now. */ sectors?: ArrayLike<number>; host?: number }

/** All sectors in one draw call. Borders, warnings and highlights are drawn by the shader. */
export class BoardMesh {
  readonly obj: THREE.Mesh;
  private pos = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 2), 2);
  private col = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 3), 3);
  /** Border bits, borders of sectors (64 = everybody plays here now), highlight, and flags: 1 = without power, 2 = warning, 4 = lit, 8 = hover, 16 = selected, 32 = owned, 64 = planned. */
  private info = new THREE.InstancedBufferAttribute(new Float32Array(SIZE * 4), 4);
  private geo: THREE.InstancedBufferGeometry;

  constructor() {
    const base = new THREE.CircleGeometry(HEX_SIZE * 0.985, 6, Math.PI / 6).rotateX(-Math.PI / 2).toNonIndexed(), geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", base.getAttribute("position"));
    for (const [k, a] of [["iPos", this.pos], ["iCol", this.col], ["iInfo", this.info]] as const) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
    this.geo = geo;
    this.obj = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: clock, calm },
      vertexShader: `attribute vec2 iPos; attribute vec3 iCol; attribute vec4 iInfo; varying vec2 p, at; varying vec3 col; varying vec4 info;
        void main() { p = position.xz; at = iPos; col = iCol; info = iInfo; gl_Position = projectionMatrix * viewMatrix * vec4(position.x + iPos.x, position.y, position.z + iPos.y, 1.); }`,
      fragmentShader: `varying vec2 p, at; varying vec3 col; varying vec4 info; uniform float t, calm; ${SEEN}
        void main() {
          int edges = int(info.x + .5), parts = int(info.y + .5), mark = int(info.z + .5), flags = int(info.w + .5);
          bool owned = (flags & 32) > 0, dead = (flags & 1) > 0;
          float rim = 0., line = 0., halo = 0., part = 0.;
          for (int k = 0; k < 6; k++) {
            float a = float(k) * 1.0471976, d = 1. - dot(p, vec2(cos(a), sin(a)));
            rim = max(rim, smoothstep(.075, .035, d));
            if ((edges >> k & 1) > 0) { line = max(line, smoothstep(.15, .1, d)); halo = max(halo, exp(-d * 3.4)); }
            if ((parts >> k & 1) > 0) part = max(part, smoothstep(.085, .05, d) * step(.42, fract(dot(p, vec2(-sin(a), cos(a))) * 3.2)));
          }
          float r = length(p), alpha = owned ? .5 : .16;
          vec3 c = owned ? col * .13 * (.55 + r * .6) : vec3(.01, .014, .03);
          c += (owned ? col * .1 : vec3(.05, .065, .1)) * rim;
          if (calm > .5) {
            // Solid colours: whose it is, is what you look for first.
            vec3 k = seen(col), m = mark == 2 ? vec3(1., .33, .28) : mark == 3 ? vec3(.4, 1., .6) : mark == 4 ? vec3(.8, .95, 1.) : vec3(.45, .8, 1.);
            c = owned ? k * (.29 + .05 * r) + .015 : vec3(.065, .08, .125);
            c = mix(c, owned ? k * .5 : vec3(.15, .18, .26), rim * .8);
            if (dead) { float s = step(.5, fract((p.x + p.y) * 2.5 + t * .15)); c *= .45 + .4 * s; line *= .6 + .3 * sin(t * 6.); }
            if ((flags & 64) > 0) c += k * .16 * smoothstep(.3, .7, sin((p.x - p.y) * 7. - t * 3.) * .5 + .5);
            if ((flags & 2) > 0) c += vec3(.5, .2, .05) * (.25 + .5 * smoothstep(.35, .65, sin(length(at + p) * 2.6 - t * 3.) * .5 + .5));
            if ((flags & 4) > 0) c += vec3(.3, .22, .08);
            c = mix(c, k * .95 + .05, line);
            if (mark > 0) {
              // Flying through your own space is not worth much attention. Everything else you can do here is.
              float weak = mark == 1 && owned ? .3 : 1., pulse = .8 + .2 * sin(t * 4.), d = 1. - max(max(abs(p.x), abs(p.x * .5 + p.y * .8660254)), abs(p.x * .5 - p.y * .8660254));
              c = mix(c, m, weak * pulse * (.32 + .68 * smoothstep(.055, .03, abs(d - .2))));
            }
            c = mix(c, vec3(.95, .97, 1.), part * .8);
            if ((parts & 64) > 0) c += .1 + .06 * sin(t * 4.);
            if ((flags & 8) > 0) c += .07 + .2 * rim;
            if ((flags & 16) > 0) c = mix(c, vec3(1., .95, .75), rim * .95 + .08);
            gl_FragColor = show(c, owned || mark > 0 ? .94 : .8);
            return;
          }
          if (dead) { float s = step(.5, fract((p.x + p.y) * 2.5 + t * .15)); c = mix(vec3(dot(c, vec3(.33))), c, .4) * (.5 + .5 * s); line *= .55 + .35 * sin(t * 6.); halo *= .3; }
          c += col * (line * .85 + halo * .16);
          if ((flags & 64) > 0) { float s = smoothstep(.3, .7, sin((p.x - p.y) * 7. - t * 3.) * .5 + .5); c += col * .22 * s; }
          vec2 w = at + p;
          if ((flags & 2) > 0) { float s = smoothstep(.35, .65, sin(length(w) * 2.6 - t * 3.) * .5 + .5); c += vec3(1., .34, .06) * (.05 + .13 * s); }
          if ((flags & 4) > 0) c += vec3(1., .7, .25) * (.09 + .05 * sin(length(w) * 1.5 - t * 2.));
          if (mark > 0) { vec3 m = mark == 1 ? vec3(.35, .75, 1.) : mark == 2 ? vec3(1., .3, .25) : mark == 4 ? vec3(.75, .95, 1.) : vec3(.4, 1., .6); float pulse = .75 + .25 * sin(t * 4.);
            c += m * (.1 * pulse + smoothstep(.09, .0, abs(r - .56)) * .6 * pulse); }
          c = mix(c, vec3(.8, .86, 1.), part * .75);
          if ((parts & 64) > 0) c += vec3(.13, .12, .08) * (1. + .5 * sin(t * 4.));
          if ((flags & 8) > 0) c += vec3(.16, .18, .24) + vec3(.4) * rim;
          if ((flags & 16) > 0) c += vec3(1., .9, .6) * (rim * .9 + .12);
          gl_FragColor = vec4(c, alpha);
        }`,
    }));
    this.obj.frustumCulled = false;
  }

  update(land: ArrayLike<number>, owners: ArrayLike<number>, o: Paint): void {
    let n = 0;
    for (let i = 0; i < SIZE; i++) {
      if (!isOpen(land[i])) continue;
      const me = owners[i], t = TILES[i], c = me ? o.color(me) : null, dir = wedgeOf(i);
      let edges = 0, parts = 0;
      if (me) AROUND[i].forEach((j, k) => { if (j < 0 || owners[j] !== me || !isOpen(land[j])) edges |= 1 << k; });
      if (o.sectors) { const k = o.sectors[i]; AROUND[i].forEach((j, d) => { if (j >= 0 && isOpen(land[j]) && o.sectors![j] !== k) parts |= 1 << d; }); if (k >= 0 && k === o.host) parts |= 64; }
      this.pos.setXY(n, t.x, t.y);
      this.col.setXYZ(n, c?.r ?? 0, c?.g ?? 0, c?.b ?? 0);
      this.info.setXYZW(n, edges, parts, o.marks.get(i) ?? 0, (o.dead.has(i) ? 1 : 0) | (o.warn === dir ? 2 : 0) | (o.lit === dir ? 4 : 0) | (o.hover === i ? 8 : 0) | (o.selected === i ? 16 : 0) | (me ? 32 : 0) | (o.planned.has(i) ? 64 : 0));
      n++;
    }
    this.geo.instanceCount = n;
    this.pos.needsUpdate = this.col.needsUpdate = this.info.needsUpdate = true;
  }
}
