import * as THREE from "three";
import { Many, VEIL, X, Z, screen, shared } from "./look.ts";

export interface Arrow { from: number; to: number; owner: number; /** 0..1: how much of it is there. */ on: number; /** Into a system of somebody else. */ attack: boolean; /** A number that shifts it to the side, for arrows that cross. */ side?: number; jump?: boolean; fade?: number; /** To a fleet of your own: a dashed line. */ join?: boolean }
const STEPS = 22;

/**
 * Orders as arrows over the map, and the lanes between the systems. An arrow is as thick on the screen from far away as it is from close by:
 * a dark outline, an edge in the colour of the player, and a white core, or a red one for an attack.
 */
export class Arrows {
  readonly obj = new THREE.Group();
  private bodies: Many<"at" | "tint" | "look">; private heads: Many<"at" | "tint" | "look">; private lanes: Many<"at" | "tint">;
  private c = new THREE.Color();
  constructor() {
    const strip = new THREE.PlaneGeometry(1, 1, 1, STEPS).translate(0, 0.5, 0);
    // The way there is a bow, so that you can see where it starts and ends. `at` is where it stops, and `px` how much of the world one pixel is there.
    const WAY = `uniform float t, big; uniform vec3 scr; attribute vec4 at, tint, look; varying vec2 p; varying vec4 c, k;
      vec3 way(float u) { vec2 d = at.zw - at.xy, m = at.xy + d * u; float l = length(d); vec2 s = vec2(-d.y, d.x) / l; float b = 4. * u * (1. - u); return vec3(m.x + s.x * b * look.z * .3, .3 + b * (.32 + l * .1), m.y + s.y * b * look.z * .3); }
      vec4 eye(vec3 m) { return projectionMatrix * viewMatrix * vec4(m, 1.); } vec2 pix(vec4 q) { return q.xy / q.w * scr.xy * .5; }
      float tip(float l) { return mix(.42 / l, 1. - .46 / l, look.x); }
      float px(vec4 q) { return q.w / (projectionMatrix[1][1] * scr.y * .5); }`;
    const bodyV = `${WAY} void main() { float l = length(at.zw - at.xy), a = .4 / l, e = tip(l); vec4 q = eye(way(e)); float b = max(a, e - px(q) * 30. * scr.z / l), u = mix(a, b, position.y); vec4 m = eye(way(u)); vec2 n = pix(eye(way(u + .01))) - pix(eye(way(u - .01))); n = normalize(vec2(-n.y, n.x));
        float w = (19. + big * 10.) * scr.z * (.72 + .28 * position.y); p = vec2(position.x * 2., (u - a) * l / max(.004, px(m)) / scr.z); c = tint; k = vec4(look.xy, (b - a) * l, look.w); m.xy += n * position.x * w / (scr.xy * .5) * m.w; gl_Position = m; }`;
    const headV = `${WAY} void main() { float l = length(at.zw - at.xy), e = tip(l), g = smoothstep(0., .3, look.x) * (1. + .06 * sin(t * 5.)); vec4 m = eye(way(e)); vec2 f = normalize(pix(m) - pix(eye(way(e - .04)))), s = vec2(f.y, -f.x), o = position.xy * (1. + big * .3) * 1.12; c = tint; k = look; p = position.xy; m.xy += (s * o.x + f * o.y) * g * scr.z / (scr.xy * .5) * m.w; gl_Position = m; }`;
    const uniforms = (big: number) => ({ ...shared(), scr: screen, big: { value: big } }), flat = { ...VEIL, depthTest: false, side: THREE.DoubleSide };
    const DASH = "float dash = k.w > .5 ? smoothstep(.62, .56, abs(fract(p.y / 30. - t * .9) - .5) * 2.) : 1.;";
    this.bodies = new Many(strip, new THREE.ShaderMaterial({
      ...flat, uniforms: uniforms(0), vertexShader: bodyV,
      fragmentShader: `varying vec2 p; varying vec4 c, k; uniform float t;
        void main() { float w = abs(p.x); ${DASH} float body = smoothstep(1., .86, w) * dash, core = smoothstep(.62, .5, w), run = smoothstep(.0, .5, fract(p.y / 74. - t * .85)) * smoothstep(1., .86, fract(p.y / 74. - t * .85));
          vec3 in_ = mix(vec3(.86, .9, 1.), vec3(1., .1, .06), k.y); in_ += run * mix(vec3(.3), vec3(.35, .5, .4), k.y); float a = body * c.a; gl_FragColor = vec4(mix(c.rgb * 1.05, in_, core) * a, a); }`,
    }), 200, { at: 4, tint: 4, look: 4 }, 11);
    const head = new THREE.BufferGeometry();
    head.setAttribute("position", new THREE.Float32BufferAttribute([0, 4, 0, -23, -40, 0, 0, -31, 0, 0, 4, 0, 0, -31, 0, 23, -40, 0], 3));
    this.heads = new Many(head, new THREE.ShaderMaterial({
      ...flat, uniforms: uniforms(0), vertexShader: headV,
      // The distance to the slanted sides gives the edge in the colour of the player.
      fragmentShader: "varying vec2 p; varying vec4 c, k; void main() { float side = (4. - p.y) * .4631 - abs(p.x) * .8863, low = p.y + 31. + abs(p.x) * .39, e = min(side, low); vec3 in_ = mix(vec3(.96, .98, 1.), vec3(1., .12, .07), k.y); gl_FragColor = vec4(mix(c.rgb * 1.05, in_, smoothstep(3., 4.5, e)) * c.a, c.a); }",
    }), 200, { at: 4, tint: 4, look: 4 }, 12);
    // The dark outline is the same shapes again, a bit bigger, below all of them.
    const dark = (of: THREE.Mesh, vertexShader: string, dash: string) => { const m = new THREE.Mesh(of.geometry, new THREE.ShaderMaterial({ ...flat, uniforms: uniforms(1), vertexShader, fragmentShader: `varying vec2 p; varying vec4 c, k; uniform float t; void main() { ${dash} float a = .92 * c.a * dash * smoothstep(1., .9, ${of === this.bodies.mesh ? "abs(p.x)" : "0."}); gl_FragColor = vec4(vec3(.012, .016, .045) * a, a); }` })); m.frustumCulled = false; m.renderOrder = 10; of.add(m); };
    dark(this.bodies.mesh, bodyV, DASH.replace(".62, .56", ".86, .8")); dark(this.heads.mesh, headV.replace("o = position.xy * (1. + big * .3) * 1.12", "o = (position.xy + vec2(0., 17.)) * 1.42 - vec2(0., 17.)"), "float dash = 1.;");
    this.lanes = new Many(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      ...VEIL, uniforms: { ...shared(), scr: screen }, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 at, tint; uniform vec3 scr; varying vec2 p; varying vec4 c;
        void main() {
          vec4 a = projectionMatrix * viewMatrix * vec4(at.x, .03, at.y, 1.);
          vec4 b = projectionMatrix * viewMatrix * vec4(at.z, .03, at.w, 1.);
          vec2 d = (b.xy / b.w - a.xy / a.w) * scr.xy;
          vec4 q = mix(a, b, position.y);
          // Keep the lane readable when zoomed out. The darker edge also shows up against bright stars.
          q.xy += vec2(-d.y, d.x) / max(length(d), .001) * position.x * (9. * scr.z) * q.w / scr.xy;
          gl_Position = q; p = vec2(position.x * 2., position.y); c = tint;
        }`,
      fragmentShader: `varying vec2 p; varying vec4 c; uniform float t;
        void main() {
          float w = abs(p.x), end = smoothstep(0., .14, min(p.y, 1. - p.y));
          float edge = 1. - smoothstep(.65, 1., w), core = 1. - smoothstep(.24, .58, w);
          float pulse = c.a * pow(.5 + .5 * cos(6.283 * (p.y - t * .6)), 6.);
          vec3 ink = mix(vec3(.016, .012, .064), c.rgb + pulse * .36, core);
          float alpha = end * edge * .94;
          gl_FragColor = vec4(ink * alpha, alpha);
        }`,
    }), 1400, { at: 4, tint: 4 }, 1);
    this.obj.add(this.lanes.mesh, this.bodies.mesh, this.heads.mesh);
  }
  setLanes(each: (add: (a: number, b: number, c: THREE.Color | null) => void) => void): void {
    this.lanes.clear();
    each((a, b, c) => {
      if (!this.lanes.room) return;
      const x = X(a), z = Z(a), dx = X(b) - x, dz = Z(b) - z, cut = 0.19;
      this.lanes.set("at", x + dx * cut, z + dz * cut, x + dx * (1 - cut), z + dz * (1 - cut));
      if (c) this.lanes.set("tint", c.r * 0.94 + 0.32, c.g * 0.94 + 0.32, c.b * 0.94 + 0.32, 1); else this.lanes.set("tint", 0.48, 0.64, 0.96, 0);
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
        m.set("at", X(a.from), Z(a.from), X(a.to), Z(a.to)); m.set("tint", c.r, c.g, c.b, fade); m.set("look", Math.min(1, a.on), a.attack ? 1 : 0, a.side ?? 0.5, a.join ? 1 : 0); m.next();
      }
      m.done();
    }
  }
}
