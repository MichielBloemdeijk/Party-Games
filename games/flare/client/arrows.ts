import * as THREE from "three";
import { ADD, Many, SHARED, VEIL, X, Z, shared } from "./look.ts";

export interface Arrow { from: number; to: number; owner: number; /** 0..1: how much of it is there. */ on: number; /** Into a system of somebody else. */ attack: boolean; /** A number that shifts it to the side, for arrows that cross. */ side?: number; jump?: boolean; fade?: number }
const STEPS = 22;

/** Orders as arrows over the map, and the lanes between the systems. */
export class Arrows {
  readonly obj = new THREE.Group();
  private bodies: Many<"at" | "tint" | "look">; private heads: Many<"at" | "tint" | "look">; private lanes: Many<"at" | "tint">;
  private c = new THREE.Color();
  constructor() {
    const strip = new THREE.PlaneGeometry(1, 1, 1, STEPS).translate(0, 0.5, 0);
    // The way there is a bow, so that you can see where it starts and ends.
    const WAY = `uniform float t; attribute vec4 at, tint, look; varying vec2 p; varying vec4 c, k;
      vec3 way(float u) { vec2 d = at.zw - at.xy, m = at.xy + d * u; float l = length(d); vec2 s = vec2(-d.y, d.x) / l; float b = 4. * u * (1. - u); return vec3(m.x + s.x * b * look.z * .35, .22 + b * (.16 + l * .07), m.y + s.y * b * look.z * .35); }`;
    this.bodies = new Many(strip, new THREE.ShaderMaterial({
      ...VEIL, depthTest: false, uniforms: shared(), side: THREE.DoubleSide,
      vertexShader: `${WAY} void main() { float l = length(at.zw - at.xy), a = .34 / l, b = max(a, (1. - .5 / l) * look.x), u = mix(a, b, position.y); p = vec2(position.x * 2., (u - a) * l); c = tint; k = vec4(look.xy, (b - a) * l, look.w); vec3 m = way(u), n = way(u + .02) - way(u - .02); vec2 s = normalize(vec2(-n.z, n.x)); m.xz += s * position.x * (.34 + .05 * position.y); gl_Position = projectionMatrix * viewMatrix * vec4(m, 1.); }`,
      fragmentShader: `varying vec2 p; varying vec4 c, k; ${SHARED}
        void main() { float w = abs(p.x), body = smoothstep(1., .82, w), rim = smoothstep(.6, .8, w) * body, start = smoothstep(0., .3, p.y); float v = fract(p.y * 1.9 + w * .32 - t * 1.5), go = smoothstep(.55, .75, v) * smoothstep(1., .9, v) * smoothstep(.85, .5, w);
          float a = body * start * c.a; gl_FragColor = vec4((c.rgb * (.5 + rim * .55) + (c.rgb * .4 + .6) * go * .95) * a, a * .88); }`,
    }), 200, { at: 4, tint: 4, look: 4 }, 10);
    const head = new THREE.BufferGeometry();
    head.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.36, -0.36, 0, -0.22, 0, 0, -0.1, 0, 0, 0.36, 0, 0, -0.1, 0.36, 0, -0.22], 3));
    this.heads = new Many(head, new THREE.ShaderMaterial({
      ...VEIL, depthTest: false, uniforms: shared(), side: THREE.DoubleSide,
      vertexShader: `${WAY} void main() { float l = length(at.zw - at.xy), u = max(.3 / l, (1. - .5 / l) * look.x); vec3 m = way(u), n = way(u + .02) - way(u - .02); vec2 f = normalize(n.xz), s = vec2(f.y, -f.x); float g = smoothstep(0., .35, look.x) * (1. + .07 * sin(t * 5.)); c = tint; k = look; p = position.xz; m.xz += (s * position.x + f * position.z) * g * 1.12; m.y += .02; gl_Position = projectionMatrix * viewMatrix * vec4(m, 1.); }`,
      fragmentShader: "varying vec2 p; varying vec4 c, k; void main() { float lit = .75 + .5 * smoothstep(-.2, .36, p.y); gl_FragColor = vec4((c.rgb * .85 + .15) * lit * c.a, c.a); }",
    }), 200, { at: 4, tint: 4, look: 4 }, 11);
    this.lanes = new Many(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      ...ADD, uniforms: shared(), side: THREE.DoubleSide,
      vertexShader: "attribute vec4 at, tint; varying vec2 p; varying vec4 c; varying float l; void main() { vec2 d = at.zw - at.xy; l = length(d); vec2 f = d / l, s = vec2(-f.y, f.x), m = at.xy + d * position.y + s * position.x * .13; p = vec2(position.x * 2., position.y); c = tint; gl_Position = projectionMatrix * viewMatrix * vec4(m.x, .03, m.y, 1.); }",
      fragmentShader: `varying vec2 p; varying vec4 c; varying float l; ${SHARED} void main() { float w = abs(p.x), end = smoothstep(0., .22, p.y) * smoothstep(1., .78, p.y), dots = smoothstep(.3, .1, length(vec2(w * .13, (fract(p.y * l * 3.2 - t * .22 * c.a) - .5) / 3.2)) / .13); gl_FragColor = vec4(c.rgb * end * (exp(-w * w * 5.) * .3 + dots * .85), 1.); }`,
    }), 1400, { at: 4, tint: 4 }, 1);
    this.obj.add(this.lanes.mesh, this.bodies.mesh, this.heads.mesh);
  }
  setLanes(each: (add: (a: number, b: number, c: THREE.Color | null) => void) => void): void {
    this.lanes.clear();
    each((a, b, c) => {
      if (!this.lanes.room) return;
      const x = X(a), z = Z(a), dx = X(b) - x, dz = Z(b) - z, cut = 0.24;
      this.lanes.set("at", x + dx * cut, z + dz * cut, x + dx * (1 - cut), z + dz * (1 - cut));
      if (c) this.lanes.set("tint", c.r * 0.75 + 0.12, c.g * 0.75 + 0.12, c.b * 0.75 + 0.12, 1); else this.lanes.set("tint", 0.2, 0.27, 0.4, 0);
      this.lanes.next();
    });
    this.lanes.done();
  }
  draw(list: readonly Arrow[], color: (o: number) => THREE.Color): void {
    for (const m of [this.bodies, this.heads]) {
      m.clear();
      for (const a of list) {
        if (a.on <= 0.02 || a.from === a.to || !m.room) continue;
        const c = this.c.copy(color(a.owner)), fade = a.fade ?? 1;
        m.set("at", X(a.from), Z(a.from), X(a.to), Z(a.to)); m.set("tint", c.r, c.g, c.b, fade); m.set("look", Math.min(1, a.on), a.attack ? 1 : 0, a.side ?? 0.5, 0); m.next();
      }
      m.done();
    }
  }
}
