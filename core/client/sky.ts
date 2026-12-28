import * as THREE from "three";
import { software } from "./device.ts";
import { LOOKS, type Look } from "./light.ts";
import { clock, noiseUniform } from "./shade.ts";

/** What you see when you look down past the edge of the world: nothing but colour, a sea of clouds, stars, or the lights of a city. */
export type Below = "none" | "clouds" | "mist" | "stars" | "city";
const BELOW: Below[] = ["none", "clouds", "mist", "stars", "city"];

/** The sky all around: colours, clouds that drift, a sun or a moon, stars and northern lights. One draw call, and no picture to load. */
export class Sky {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(look: Look = LOOKS.day, below: Below = "none", depth = 30) {
    const c = () => ({ value: new THREE.Color() });
    this.obj = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, defines: software ? { SOFT: 1 } : {},
      uniforms: { time: clock, noise: noiseUniform, top: c(), mid: c(), horizon: c(), low: c(), sun: c(), way: { value: new THREE.Vector3() }, more: { value: new THREE.Vector4() }, below: { value: 0 }, depth: { value: depth } },
      vertexShader: "varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z = p.w * .99999; }",
      fragmentShader: `varying vec3 d; uniform sampler2D noise; uniform vec3 top, mid, horizon, low, sun, way; uniform vec4 more; uniform float time, depth; uniform int below;
        vec4 nz(vec2 p) { return texture2D(noise, p); }
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float stars(vec2 p, float many) { vec2 i = floor(p), f = fract(p) - .5; float h = hash(i); if (h < many) return 0.; vec2 o = (vec2(hash(i + 3.), hash(i + 7.)) - .5) * .7; return smoothstep(.13 * (.4 + hash(i + 11.)), 0., length(f - o)) * (.35 + 1.6 * pow(hash(i + 5.), 4.)) * (.8 + .2 * sin(time * (1. + 2. * h) + h * 99.)); }
        void main() {
          vec3 n = normalize(d); float y = n.y, s = max(0., dot(n, way));
          vec3 c = mix(mix(horizon, mid, smoothstep(0., .28, y)), top, smoothstep(.2, .85, y));
          c += sun * (pow(s, 6.) * .12 + pow(s, 40.) * .25) * (1. - more.w * .7);
          #ifndef SOFT
          if (more.y > 0.) { vec2 q = vec2(atan(n.z, n.x) * 3.18, y * 5.); c += (stars(q * 9., .8) + stars(q * 17. + 4., .86) * .6) * more.y * smoothstep(-.05, .4, y) * vec3(.85, .9, 1.) * 1.3; }
          #endif
          if (more.z > 0. && y > 0.) { float w = nz(vec2(n.x * .35 + time * .003, .2)).r * 1.4, b = nz(vec2(n.x * 1.7 + w, time * .008)).g, h = y - .22 - w * .35; float k = smoothstep(0., .05, h) * exp(-max(h, 0.) * 5.) * (.35 + b); c += mix(vec3(.1, .9, .55), vec3(.55, .25, .95), smoothstep(0., .4, h)) * k * more.z * .8; }
          if (more.w > 0.) { float m = smoothstep(.9985, .9988, s), e = nz(n.xy * 9.).r; c += vec3(1., .97, .88) * (m * (1.1 - .35 * smoothstep(.45, .75, e)) + pow(s, 260.) * .35) * more.w; }
          else c += sun * smoothstep(.9988, .9993, s) * 4. * smoothstep(-.02, .02, y);
          if (more.x > 0. && y > .0) {
            vec2 q = n.xz / (y + .22) * .11 + time * vec2(.0016, .0007); float a = nz(q).r * .62 + nz(q * 2.7 + 7.).g * .3 + nz(q * 6.).r * .1, b = nz(q + way.xz * .012).r * .62 + nz(q * 2.7 + 7.).g * .3, t = smoothstep(.66 - more.x * .2, .86 - more.x * .14, a);
            vec3 lit = mix(mix(mid, horizon, .5), (vec3(1.) * .35 + sun * .72) * mix(1., .3, more.w), .55 + clamp((a - b) * 5., -.3, .45)); c = mix(c, lit, t * smoothstep(.0, .16, y) * .9);
          }
          if (y < .02) {
            float k = smoothstep(.02, -.02, y), far = smoothstep(-.02, -.42, y); vec3 g = mix(horizon, low, far); vec2 at = cameraPosition.xz + n.xz / max(.02, -y) * (cameraPosition.y + depth);
            if (below == 1 || below == 2) {
              float e = below == 1 ? .009 : .006; vec2 q = at * e + time * vec2(.0012, .0008); float a = nz(q).r * .7 + nz(q * 2.6 + 3.).g * .3, b = nz(q + way.xz * .03).r * .7 + nz(q * 2.6 + 3. + way.xz * .05).g * .3;
              float bump = clamp((a - b) * 4., -.6, .6), body = smoothstep(.25, .75, a);
              vec3 lit = mix(mix(low, mid, .3), below == 2 ? horizon * 1.15 : vec3(.42) + sun * .62, below == 1 ? .42 + bump * .55 + body * .25 : .13 + bump * .05 + body * .1); g = mix(lit, horizon, 1. - smoothstep(-.02, -.3, y)); if (below == 1) g = mix(g, mix(low, top, .35), (1. - body) * .55 * far);
            }
            #ifndef SOFT
            if (below == 3) { vec2 q = n.xz / (1. - y) * 9.; float w = nz(q * .03 + .1).r, v = nz(q * .05 + 5. + w * .2).g; g = mix(low, mid, smoothstep(.35, .8, w)) * (.7 + .5 * v) + horizon * pow(max(0., v * w), 2.) * .9; g += (stars(q * 3.2, .82) + stars(q * 6.4 + 9., .86) * .7) * vec3(.85, .9, 1.) * 1.4 * more.y; }
            if (below == 4) { vec2 q = at * .5; float r = stars(q, .72) + stars(q * 1.9 + 5., .8) * .7; g += mix(vec3(1., .72, .36), vec3(.7, .85, 1.), step(.75, hash(floor(q)))) * r * smoothstep(-.02, -.12, y) * 1.1; g += vec3(.5, .24, .2) * smoothstep(.4, .9, nz(at * .004).r) * .35; }
            #endif
            c = mix(c, g, k);
          }
          gl_FragColor = vec4(c, 0.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = -10;
    this.set(look, below, depth);
  }
  set(look: Look, below?: Below, depth?: number): void {
    const u = this.obj.material.uniforms;
    for (const k of ["top", "mid", "horizon", "low"] as const) u[k].value.set(look[k]);
    u.sun.value.set(look.key); u.way.value.set(...look.from).normalize(); u.more.value.set(look.clouds, look.stars, look.aurora, look.moon);
    if (below) u.below.value = BELOW.indexOf(below);
    if (depth !== undefined) u.depth.value = depth;
  }
  dispose(): void { this.obj.removeFromParent(); this.obj.geometry.dispose(); this.obj.material.dispose(); }
}

export interface SkylineOptions {
  /** How far away the nearest and the last layer are. */ near?: number; far?: number; layers?: number;
  /** Colour of the nearest layer. It fades into the haze of the look with every layer. */ color?: string;
  /** Height of the tops, and where the foot is. */ high?: number; foot?: number;
  seed?: number;
}
/** Layers of silhouettes around the horizon with haze between them: hills, a city with lit windows, mountains with snow, or a forest. One draw call. */
export function skyline(kind: "hills" | "city" | "mountains" | "forest", look: Look, o: SkylineOptions = {}): THREE.Mesh {
  const layers = o.layers ?? 4, near = o.near ?? 60, far = o.far ?? 170, high = o.high ?? 14, foot = o.foot ?? -12, haze = new THREE.Color(look.haze ?? look.horizon), base = new THREE.Color(o.color ?? { hills: "#5f9a55", city: "#232552", mountains: "#5c7098", forest: "#2f6448" }[kind]);
  let s = (o.seed ?? 3) * 7919 + 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), at: number[] = [], rgb: number[] = [], uv: number[] = [], index: number[] = [], c = new THREE.Color();
  const wall = (a0: number, a1: number, r: number, h0: number, h1: number, color: THREE.Color, top: THREE.Color) => {
    const i = at.length / 3, far_ = Math.max(0.01, r);
    for (const [a, h] of [[a0, foot], [a1, foot], [a0, h0], [a1, h1]]) { at.push(Math.cos(a) * r, h, Math.sin(a) * r); uv.push(a * far_, h - foot); (h === foot ? color : top).toArray(rgb, rgb.length); }
    index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  };
  for (let l = layers - 1; l >= 0; l--) {
    const k = layers > 1 ? l / (layers - 1) : 0, r = near + (far - near) * k, up = high * (0.55 + 0.75 * k), body = base.clone().lerp(haze, 0.12 + 0.74 * k), low = body.clone().lerp(haze, 0.55);
    if (kind === "city") {
      for (let a = 0; a < Math.PI * 2;) { const w = (2.5 + rnd() * 5) / near, h = foot + (up - foot) * (0.35 + 0.65 * rnd() ** 1.6); wall(a, a + w, r + rnd() * 6, h, h, low, c.copy(body).offsetHSL(0, 0, (rnd() - 0.5) * 0.03)); if (rnd() < 0.2) wall(a + w * 0.3, a + w * 0.45, r, h + 3, h + 3, body, body); a += w * (0.9 + rnd() * 0.25); }
      continue;
    }
    const n = kind === "forest" ? 260 : 150, p = [rnd() * 9, rnd() * 9, rnd() * 9], top = kind === "mountains" ? body.clone().lerp(new THREE.Color("#ffffff"), 0.4 * (1 - k * 0.5)) : body.clone().lerp(new THREE.Color(look.key), 0.16);
    const line = (i: number) => { const a = (i / n) * Math.PI * 2, v = 0.5 + 0.28 * Math.sin(a * 3 + p[0]) + 0.16 * Math.sin(a * 7 + p[1]) + 0.08 * Math.sin(a * 17 + p[2]); return kind === "mountains" ? foot + (up - foot) * (0.35 + 0.8 * Math.abs(Math.sin(a * 4 + p[0]) * 0.5 + Math.sin(a * 11 + p[1]) * 0.3 + Math.sin(a * 29 + p[2]) * 0.12)) : foot + (up - foot) * (0.45 + 0.6 * v) + (kind === "forest" ? (i % 2 ? 2.6 : 0) + Math.sin(i * 12.9) * 0.8 : 0); };
    for (let i = 0; i < n; i++) wall((i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2, r, line(i % n), line((i + 1) % n), low, top);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const mat = new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, uniforms: { time: clock, lit: { value: kind === "city" ? 1 : 0 } },
    vertexShader: "varying vec3 c; varying vec2 w; void main() { c = color; w = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec3 c; varying vec2 w; uniform float lit, time; float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main() { vec3 k = c; if (lit > 0.) { vec2 q = w / vec2(1.1, 1.5), i = floor(q), f = fract(q), e = fwidth(q); float on = step(.72, hash(i)) * smoothstep(.2 - e.x, .2 + e.x, f.x) * smoothstep(.8 + e.x, .8 - e.x, f.x) * smoothstep(.25 - e.y, .25 + e.y, f.y) * smoothstep(.75 + e.y, .75 - e.y, f.y); k += mix(vec3(1., .7, .35), vec3(.6, .85, 1.), step(.8, hash(i + 9.))) * on * (.4 + .6 * hash(i + 4.)) * exp(-max(e.x, e.y) * .8); }
        gl_FragColor = vec4(k, 0.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -9; mesh.userData.free = () => { g.dispose(); mat.dispose(); };
  return mesh;
}
