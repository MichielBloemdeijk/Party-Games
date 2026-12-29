import * as THREE from "three";
import { filmSamples, software } from "./device.ts";
import { clock } from "./shade.ts";

/** How a finished picture is coloured. All parts may change while it runs. */
export interface Grade {
  /** Brightness of everything. */ exposure: number;
  /** Colour that is added to the dark parts, multiplied in the middle, and multiplied in the light parts. */
  lift: THREE.Color; gamma: THREE.Color; gain: THREE.Color;
  saturation: number; contrast: number;
  /** Shading in corners and under things, 0..1. */ ao: number;
  /** Glow around lamps, 0..1, and how bright something must be for it. */ bloom: number; glowFrom: number;
  /** Darker corners of the picture, 0..1. */ vignette: number;
  /** Blur of what is far in front of or behind the focus, 0..1. */ tilt: number;
}
const grade = (exposure: number, lift: string, gamma: string, gain: string, saturation: number, contrast: number, ao: number, bloom: number, glowFrom: number, vignette: number, tilt = 0): Grade =>
  ({ exposure, lift: new THREE.Color(lift), gamma: new THREE.Color().setStyle(gamma, THREE.LinearSRGBColorSpace), gain: new THREE.Color().setStyle(gain, THREE.LinearSRGBColorSpace), saturation, contrast, ao, bloom, glowFrom, vignette, tilt });

/** Colours for each kind of light. `Studio` picks the right one by itself. */
export const GRADES = {
  plain: () => grade(1, "#000000", "#ffffff", "#ffffff", 1, 1, 0.8, 0.25, 1.4, 0.12),
  day: () => grade(1.04, "#0a1016", "#fdfffb", "#fffdf6", 1.04, 1.05, 0.95, 0.22, 1.7, 0.16, 0.6),
  dusk: () => grade(1.04, "#130c1e", "#fff9fb", "#fff8f0", 1.02, 1.06, 0.95, 0.4, 1.35, 0.24, 0.6),
  night: () => grade(1.12, "#0a0e22", "#f8faff", "#fffaf4", 1.04, 1.07, 0.95, 0.6, 1.1, 0.28, 0.6),
  indoor: () => grade(1.04, "#100b0e", "#fffdfa", "#fffcf6", 1.0, 1.05, 1, 0.35, 1.4, 0.24, 0.6),
  space: () => grade(1.06, "#080a1c", "#fbfbff", "#fffdf8", 1.02, 1.06, 0.95, 0.5, 1.2, 0.24, 0.35),
  party: () => grade(1.06, "#140a20", "#fffaff", "#fffaf2", 1.06, 1.06, 0.95, 0.5, 1.2, 0.24, 0.6),
};
export type Mood = keyof typeof GRADES;

/** What gets lighter with every step when frames come late: millions of pixels, samples per pixel, corners, glow, blur. */
const STEPS = [
  { px: 3.4, samples: 4, ao: 14, bloom: 5, blur: true }, { px: 2.1, samples: 4, ao: 10, bloom: 5, blur: true }, { px: 1.6, samples: 4, ao: 7, bloom: 4, blur: false },
  { px: 1.2, samples: 2, ao: 0, bloom: 4, blur: false }, { px: 0.7, samples: 0, ao: 0, bloom: 3, blur: false },
];
const PHONE = [
  { px: 1.5, samples: 4, ao: 7, bloom: 4, blur: false }, { px: 1.1, samples: 4, ao: 0, bloom: 4, blur: false }, { px: 0.8, samples: 2, ao: 0, bloom: 3, blur: false }, { px: 0.5, samples: 0, ao: 0, bloom: 0, blur: false },
];
/** Millions of pixels when the processor does the drawing. */
const SOFT = [0.52, 0.36, 0.23, 0.13];

const VERT = "varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
const DEPTH = "uniform float near, far; float metres(float d) { return near * far / (far - d * (far - near)); }";
/** One pixel that is not a number would grow into a black hole in the glow and the blur, so it counts as nothing. */
const SAFE = "vec3 safe(vec3 c) { return mix(vec3(0.), c, lessThan(abs(c), vec3(6e4))); }";
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o });
const target = (type: THREE.TextureDataType = THREE.HalfFloatType, format: THREE.PixelFormat = THREE.RGBAFormat, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter) => new THREE.WebGLRenderTarget(4, 4, { type, format, minFilter: filter, magFilter: filter, depthBuffer: false });

/**
 * The last step of a picture, as in a film: shading in corners, lamps that glow, a soft blur far away, and colours.
 * Give it the renderer, scene and camera that you have, and call `render` instead of `renderer.render`.
 *
 *     const film = new Film(renderer, scene, camera, "day");
 *     film.resize(innerWidth, innerHeight, phone);
 *     // every frame:
 *     film.pace(milliseconds); film.focus = distance; film.render(dt);
 *
 * A material that writes less than 1 as alpha while it is not see-through (grass, leaves) gets less shading in corners.
 */
export class Film {
  grade: Grade;
  /** How far the camera is from what matters, in metres, and how many metres around that stay sharp. */
  focus = 20; depth = 9;
  /** Which way colours that are too bright turn white: "film" is softer, "clear" keeps the colours of toys. */
  readonly tone: "clear" | "film";
  /** 0 is the most beautiful. Goes up by itself when frames come late. */
  step = 0;
  /** Called after each step, to make shadows and such lighter too. */
  onStep: (step: number) => void = () => {};
  readonly renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene; private camera: THREE.PerspectiveCamera;
  private phone = false; private w = 1; private h = 1;
  private main: THREE.WebGLRenderTarget | null = null;
  private corner = [target(THREE.HalfFloatType, THREE.RGFormat, THREE.NearestFilter), target(THREE.HalfFloatType, THREE.RGFormat, THREE.NearestFilter)];
  private glow = [0, 1, 2, 3, 4].map(() => target());
  private soft = [target(), target()];
  private tri = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial() as THREE.Material);
  private eye = new THREE.Camera();
  private lens = { near: { value: 0.1 }, far: { value: 100 }, grid: { value: new THREE.Vector4() } };
  private aoMat: THREE.ShaderMaterial; private aoBlur: THREE.ShaderMaterial; private down: THREE.ShaderMaterial; private up: THREE.ShaderMaterial; private cut: THREE.ShaderMaterial; private far: THREE.ShaderMaterial; private farBlur: THREE.ShaderMaterial; private out: THREE.ShaderMaterial;
  private gaps = new Float32Array(90); private n = 0; private first = 0;
  private none: THREE.DataTexture;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, mood: Mood | Grade = "day", tone: "clear" | "film" = "clear") {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.tone = tone;
    this.grade = typeof mood === "string" ? GRADES[mood]() : mood;
    renderer.toneMapping = software && tone === "clear" ? THREE.NoToneMapping : tone === "film" ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
    this.tri.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri.frustumCulled = false;
    this.none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.none.needsUpdate = true;
    const L = this.lens;

    // Sample the centre of each depth texel. At half size, u lands between texels and even a flat
    // floor can get stripes if the depth and the reconstructed position belong to different points.
    this.aoMat = pass(`uniform highp sampler2D depth; uniform vec4 grid; uniform float radius; uniform int count; ${DEPTH}
      vec3 at(ivec2 p, ivec2 size) {
        p = clamp(p, ivec2(0), size - 1);
        float z = metres(texelFetch(depth, p, 0).r);
        return vec3(((vec2(p) + .5) * grid.xy + grid.zw) * z, -z);
      }
      void main() {
        ivec2 size = textureSize(depth, 0), p = ivec2(gl_FragCoord.xy) * 2;
        vec3 P = at(p, size); float z = -P.z;
        // The two-pixel normal stencil needs four distinct neighbours.
        if (z > 90. || any(lessThan(p, ivec2(2))) || any(greaterThanEqual(p, size - 2))) { gl_FragColor = vec4(1., z, 0., 1.); return; }
        vec3 l = at(p - ivec2(2, 0), size), r = at(p + ivec2(2, 0), size), b = at(p - ivec2(0, 2), size), t = at(p + ivec2(0, 2), size);
        vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, dy = abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P;
        vec3 normal = cross(dx, dy); normal *= inversesqrt(max(dot(normal, normal), 1e-18));
        // Rotate a spiral across each 4 x 4 block. Spend more of the same taps at the contact point.
        ivec2 c = ivec2(gl_FragCoord.xy) & 3; float k = float((c.x * 5 + c.y * 7 + c.x * c.y * 3) & 15) / 16.;
        float pixel = z * grid.y, bias = .004 + .45 * pixel;
        float turn = k * 6.2831853, sum = 0., reach = min(radius / pixel, .16 * float(size.y)), n = float(count);
        for (int i = 0; i < count; i++) {
          float f = (float(i) + .25 + k * .5) / n, a = turn + float(i) * 2.399963; f *= .18 + .82 * f;
          ivec2 offset = ivec2(round(vec2(cos(a), sin(a)) * max(1.5, reach * f)));
          vec3 v = at(p + offset, size) - P; float d2 = dot(v, v);
          float falloff = max(0., 1. - d2 / (radius * radius));
          sum += max(0., dot(v, normal) - bias) * (.28 + f) * falloff * falloff / (d2 + .008 * radius * radius);
        }
        float ao = max(.16, 1. - sum * radius * 2.25 / n);
        gl_FragColor = vec4(mix(ao, 1., smoothstep(45., 90., z)), z, 0., 1.);
      }`, { depth: { value: null }, grid: L.grid, near: L.near, far: L.far, radius: { value: 1.1 }, count: { value: 14 } });
    this.aoBlur = pass(`varying vec2 u; uniform highp sampler2D map; uniform vec2 way; void main() { vec2 c = texture2D(map, u).rg; float s = c.r, w = 1.;
      for (int i = -2; i <= 2; i++) { if (i == 0) continue; vec2 k = texture2D(map, u + way * float(i)).rg; float q = (abs(i) == 2 ? .5 : 1.) * (1. - smoothstep(.006 * c.g, .021 * c.g + .06, abs(k.g - c.g))); s += k.r * q; w += q; } gl_FragColor = vec4(s / w, c.g, 0., 1.); }`, { map: { value: null }, way: { value: new THREE.Vector2() } });

    // Glow: only what is brighter than a white wall in the sun, smaller and smaller, and then back on top of each other.
    const KERNEL = "vec3 s(vec2 o) { return min(texture2D(map, u + o * px).rgb, vec3(24.)); } vec3 box() { return s(vec2(0.)) * .25 + (s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) * .125 + (s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., -2.)) + s(vec2(0., 2.))) * .0625; }";
    this.cut = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 px; uniform float from; ${SAFE} vec3 s(vec2 o) { vec3 c = min(safe(texture2D(map, u + o * px).rgb), vec3(24.)); float l = max(c.r, max(c.g, c.b)), k = max(0., l - from); k = k * k / (k + .35); return c * (k / max(l, .001)) / (1. + l * .15); }
      void main() { gl_FragColor = vec4((s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) * .25, 1.); }`, { map: { value: null }, px: { value: new THREE.Vector2() }, from: { value: 1 } });
    this.down = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 px; ${KERNEL} void main() { gl_FragColor = vec4(box(), 1.); }`, { map: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 px; uniform float k; vec3 s(vec2 o) { return texture2D(map, u + o * px).rgb; }
      void main() { vec3 c = s(vec2(0.)) * 4. + (s(vec2(-1., 0.)) + s(vec2(1., 0.)) + s(vec2(0., -1.)) + s(vec2(0., 1.))) * 2. + s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.)); gl_FragColor = vec4(c / 16. * k, 1.); }`, { map: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });

    // Blur: a small copy of only what is out of focus, so that sharp things don't leak into it.
    const AWAY = `${DEPTH} uniform vec2 focus; float away(float z) { return smoothstep(focus.y, focus.y * 3.4, z - focus.x) + .45 * smoothstep(focus.y * .6, focus.y * 1.3, focus.x - z); }`;
    const F = { focus: { value: new THREE.Vector2(20, 9) } };
    this.far = pass(`varying vec2 u; uniform sampler2D map; uniform highp sampler2D depth; uniform vec2 px; ${AWAY} ${SAFE} void main() { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 p = u + (vec2(float(i & 1), float(i >> 1)) * 2. - 1.) * px; float k = clamp(away(metres(texture2D(depth, p).r)), 0., 1.) + .0001; s += vec4(min(safe(texture2D(map, p).rgb), vec3(6.)) * k, k); } gl_FragColor = s * .25; }`, { map: { value: null }, depth: { value: null }, px: { value: new THREE.Vector2() }, near: L.near, far: L.far, focus: F.focus });
    this.farBlur = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 way; void main() { vec4 s = texture2D(map, u) * .2; s += (texture2D(map, u + way * 1.4) + texture2D(map, u - way * 1.4)) * .24; s += (texture2D(map, u + way * 3.2) + texture2D(map, u - way * 3.2)) * .16; gl_FragColor = s; }`, { map: { value: null }, way: { value: new THREE.Vector2() } });

    this.out = pass(`varying vec2 u; uniform sampler2D map, glow, soft; uniform highp sampler2D depth, corner; uniform vec2 half_; uniform vec4 on; uniform vec3 lift, gamma, gain; uniform float exposure, saturation, contrast, vignette, aspect; ${AWAY} ${SAFE}
      vec3 clear(vec3 c) { float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p; return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.)); }
      vec3 aces(vec3 v) { v = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * v / .6; vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .432951) + .238081; return mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b); }
      float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() {
        vec4 px = texture2D(map, u); vec3 c = safe(px.rgb); if (!(px.a < 2.)) px.a = 1.;
        float z = on.x > 0. || on.z > 0. ? metres(texture2D(depth, u).r) : 0.;
        if (on.x > 0.) {
          // Each AO texel belongs to the first full pixel of its 2 x 2 block, also on odd-sized screens.
          vec2 q = (u * vec2(textureSize(depth, 0)) - .5) * .5, i = floor(q), f = q - i; float s = 0., w = 0.;
          for (int k = 0; k < 4; k++) { vec2 o = vec2(float(k & 1), float(k >> 1)); vec2 a = texture2D(corner, (i + o + .5) * half_).rg; float g = mix(1. - f.x, f.x, o.x) * mix(1. - f.y, f.y, o.y) / (.02 + abs(a.g - z) / z * 12.) + 1e-4; s += a.r * g; w += g; }
          // Lamps and bright light do not get dark in a corner, and dark corners keep a bit of their colour.
          float ao = mix(1., s / w, on.x * clamp(px.a, 0., 1.) * (1. - .75 * smoothstep(.9, 2.2, max(c.r, max(c.g, c.b))))); c *= mix(vec3(ao), vec3(1.), (1. - ao) * c / (max(c.r, max(c.g, c.b)) + .001) * .32);
        }
        if (on.z > 0.) { vec4 s = texture2D(soft, u); float k = clamp(away(z), 0., 1.) * on.z; if (s.a > .0005) c = mix(c, s.rgb / s.a, smoothstep(0., .6, k)); }
        if (on.y > 0.) c += texture2D(glow, u).rgb * on.y;
        c *= exposure; c = c * gain + lift * (1. - min(vec3(1.), c));
        vec2 e = (u - .5) * vec2(min(1.3, aspect), 1.); c *= 1. - vignette * smoothstep(.18, 1.05, dot(e, e) * 1.6);
        c = pow(max(c, 0.), 1. / max(gamma, .01));
        c = ${tone === "film" ? "clamp(aces(c), 0., 1.)" : "clear(c)"};
        c = mix(c * 12.92, 1.055 * pow(max(c, .0031308), vec3(1. / 2.4)) - .055, step(.0031308, c));
        float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, saturation); c = mix(c, c * c * (3. - 2. * c), contrast - 1. < 0. ? 0. : (contrast - 1.) * 3.);
        gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
      }`, { map: { value: null }, glow: { value: this.none }, soft: { value: this.none }, corner: { value: this.none }, depth: { value: null }, half_: { value: new THREE.Vector2() }, on: { value: new THREE.Vector4() }, near: L.near, far: L.far, focus: F.focus, lift: { value: null }, gamma: { value: null }, gain: { value: null }, exposure: { value: 1 }, saturation: { value: 1 }, contrast: { value: 1 }, vignette: { value: 0 }, aspect: { value: 1 } });
    renderer.info.autoReset = false;
  }

  get steps(): typeof STEPS { return this.phone ? PHONE : STEPS; }
  /** The size of the picture on the page. Phones get a lighter film. */
  resize(w: number, h: number, phone = false): void {
    this.w = Math.max(1, w); this.h = Math.max(1, h); this.phone = phone;
    const last = (software ? SOFT : this.steps).length - 1; this.step = Math.min(this.step, last);
    const q = this.steps[Math.min(this.step, this.steps.length - 1)], most = (software ? SOFT[this.step] : q.px) * 1e6;
    const ratio = Math.min(software ? 1 : Math.min(2, devicePixelRatio), Math.sqrt(most / (this.w * this.h)));
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    if (software) return;
    const W = this.renderer.domElement.width, H = this.renderer.domElement.height;
    const samples = filmSamples(q.samples);
    if (!this.main || this.main.samples !== samples) {
      this.main?.depthTexture?.dispose(); this.main?.dispose();
      this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    } else this.main.setSize(W, H);
    const half = (n: number, k: number) => Math.max(1, Math.round(n / k));
    for (const t of this.corner) t.setSize(half(W, 2), half(H, 2));
    this.glow.forEach((t, i) => t.setSize(half(W, 2 << i), half(H, 2 << i)));
    for (const t of this.soft) t.setSize(half(W, 4), half(H, 4));
  }
  /** Tell it how long the last frame took, in milliseconds. It takes a step down when frames keep coming late, and goes back when that does not help at all. */
  pace(ms: number): void {
    if (ms > 1000 || document.hidden) { this.n = 0; return; }
    this.gaps[this.n++] = ms;
    if (this.n < 90) return;
    this.n = 0;
    const usual = this.gaps.slice().sort()[45], last = (software ? SOFT : this.steps).length - 1;
    if (usual <= 21 || this.first < 0) return;
    if (!this.step) this.first = usual;
    if (this.step < last) this.step++;
    else if (!software && usual > this.first * 0.94) { this.first = -1; this.step = Math.min(1, last); }
    else return;
    this.resize(this.w, this.h, this.phone); this.onStep(this.step);
  }
  /** Other colours, for another place or moment. */
  set(mood: Mood | Grade): void { this.grade = typeof mood === "string" ? GRADES[mood]() : mood; }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.tri.material = m; this.renderer.setRenderTarget(to); this.renderer.render(this.tri, this.eye);
  }
  /**
   * How long one picture takes here, by drawing it again and waiting for it. `pace` needs seconds of late frames before it knows, and
   * nobody likes seconds of late frames, so this starts a slow laptop or phone at the right step.
   */
  private test(): void {
    const gl = this.renderer.getContext(), px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let ms = 1e9;
    wait(); for (let i = 0; i < 3 && ms > 9; i++) { const from = performance.now(); this.render(0); wait(); ms = Math.min(ms, performance.now() - from); }
    const step = Math.min(this.steps.length - 1, ms > 34 ? 3 : ms > 22 ? 2 : ms > 13 ? 1 : 0);
    if (step > this.step) { this.step = step; this.resize(this.w, this.h, this.phone); this.onStep(step); }
  }
  private frames = 0;
  render(dt: number): void {
    if (!software && dt > 0 && !document.hidden && [12, 240].includes(++this.frames)) this.test();
    clock.value += dt;
    const r = this.renderer, g = this.grade, cam = this.camera; r.info.reset();
    if (software || !this.main) { r.toneMappingExposure = software && this.tone === "clear" ? 1 : g.exposure; r.render(this.scene, cam); return; }
    const q = this.steps[this.step], main = this.main, L = this.lens, auto = r.autoClear, shadows = r.shadowMap.autoUpdate, W = main.width, H = main.height;
    // Texel size and lower left corner at unit depth, including a camera shifted to make room for the HUD.
    const projection = cam.projectionMatrix.elements;
    L.near.value = cam.near; L.far.value = cam.far;
    L.grid.value.set(2 / (W * projection[0]), 2 / (H * projection[5]), (projection[8] - 1) / projection[0], (projection[9] - 1) / projection[5]);
    const map = main.texture, o = this.out.uniforms, on = o.on.value as THREE.Vector4;
    on.set(q.ao ? g.ao : 0, q.bloom ? g.bloom : 0, q.blur ? g.tilt : 0, 0);
    // The scene always tests depth. Only corner shading and focus blur need a copy of it afterwards.
    main.resolveDepthBuffer = !!(on.x || on.z);
    const depth = main.resolveDepthBuffer ? main.depthTexture : this.none;
    r.setRenderTarget(main); r.render(this.scene, cam);
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    if (on.x) {
      const a = this.aoMat.uniforms, b = this.aoBlur.uniforms, [one, two] = this.corner;
      a.depth.value = depth; a.count.value = q.ao; this.draw(this.aoMat, one);
      b.map.value = one.texture; b.way.value.set(1 / one.width, 0); this.draw(this.aoBlur, two);
      b.map.value = two.texture; b.way.value.set(0, 1 / one.height); this.draw(this.aoBlur, one);
      o.corner.value = one.texture; o.half_.value.set(1 / one.width, 1 / one.height);
    }
    if (on.y) {
      const c = this.cut.uniforms, d = this.down.uniforms, p = this.up.uniforms, n = q.bloom, G = this.glow;
      c.map.value = map; c.px.value.set(1 / W, 1 / H); c.from.value = g.glowFrom / g.exposure; this.draw(this.cut, G[0]);
      for (let i = 1; i < n; i++) { d.map.value = G[i - 1].texture; d.px.value.set(1 / G[i - 1].width, 1 / G[i - 1].height); this.draw(this.down, G[i]); }
      for (let i = n - 1; i > 0; i--) { p.map.value = G[i].texture; p.px.value.set(1 / G[i].width, 1 / G[i].height); p.k.value = 0.85; this.draw(this.up, G[i - 1]); }
      o.glow.value = G[0].texture;
    }
    if (on.z) {
      const f = this.far.uniforms, b = this.farBlur.uniforms, [one, two] = this.soft;
      f.focus.value.set(this.focus, this.depth); f.map.value = map; f.depth.value = depth; f.px.value.set(1 / W, 1 / H); this.draw(this.far, one);
      b.map.value = one.texture; b.way.value.set(1 / one.width, 0); this.draw(this.farBlur, two);
      b.map.value = two.texture; b.way.value.set(0, 1 / one.height); this.draw(this.farBlur, one);
      o.soft.value = one.texture;
    }
    o.map.value = map; o.depth.value = depth; o.lift.value = g.lift; o.gamma.value = g.gamma; o.gain.value = g.gain;
    o.exposure.value = g.exposure; o.saturation.value = g.saturation; o.contrast.value = g.contrast; o.vignette.value = g.vignette; o.aspect.value = W / H;
    this.draw(this.out, null);
    r.autoClear = auto; r.shadowMap.autoUpdate = shadows;
  }
  /** The picture before the last step, with colours above 1. Depth is current only when an effect uses it. Null when the processor does the drawing. */
  get raw(): THREE.WebGLRenderTarget | null { return this.main; }
  /** How many pixels the picture is high. */
  get height(): number { return this.renderer.domElement.height; }

  dispose(): void {
    this.main?.depthTexture?.dispose(); this.main?.dispose(); this.none.dispose(); this.tri.geometry.dispose();
    for (const t of [...this.corner, ...this.glow, ...this.soft]) t.dispose();
    for (const m of [this.aoMat, this.aoBlur, this.down, this.up, this.cut, this.far, this.farBlur, this.out]) m.dispose();
  }
}
