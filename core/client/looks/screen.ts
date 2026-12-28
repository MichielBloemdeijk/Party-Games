import * as THREE from "three";
import { live } from "./surface.ts";
import { tile, type Pattern } from "./tiles.ts";

/** How the finished picture is treated. `code` is GLSL with `vec3 look(vec2 uv)`, which can use everything in HEAD. */
export interface Finish {
  code: string;
  pattern: Pattern;
  /** Draws this many lines from top to bottom, and stretches them without smoothing. */
  lines?: number;
  /** Draws a sky of its own, behind everything see-through that has nothing else behind it. */
  sky?: boolean;
  /** Needs a blurred copy, for glow or for a lens that is not sharp everywhere. */
  soft?: boolean;
}
/** What a game tells about its picture. Everything can be left out. */
export interface Scene {
  /** What the camera looks at. */
  focus?: THREE.Vector3;
  /** Where you are, and which way you look, for the torch. */
  me?: { x: number; y: number; z: number; aim: number } | null;
  /** The colour of the sky of this level. */
  sky?: THREE.ColorRepresentation;
  /** What belongs to the sky of the look of now, such as stars. Left out when a look has its own sky. */
  hide?: (THREE.Object3D | null | undefined)[];
}

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const HEAD = `
uniform sampler2D tColor, tDepth, tSoft, tWide, tLook; uniform vec2 res; uniform mat4 inv; uniform vec3 eye, focus, sky; uniform vec4 me; uniform float time, near, far, unit, effort, eyes; varying vec2 vUv;
float grey(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 full(vec3 c, float k) { return max(vec3(0.0), mix(vec3(grey(c)), c, k)); }
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/** The distance to the camera, and the place in the world. */
float deep(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
vec3 place(vec2 uv) { vec4 p = inv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
bool isSky(vec2 uv) { return texture2D(tDepth, uv).x > 0.99999; }
/** Puts what is see-through, such as rings and lanes, over a sky. */
vec3 air(vec2 uv, vec3 s) { vec3 c = texture2D(tColor, uv).rgb; return s * (1.0 - min(1.0, max(c.r, max(c.g, c.b)) * 1.4)) + c; }
/** Lines where one thing is in front of another (x) and where a surface bends (y). w is how thick, in points of a picture of 720 lines. */
vec2 lines(vec2 uv, float w) {
  vec2 p = max(1.0, w * unit) / res; float d = deep(uv), l = deep(uv - vec2(p.x, 0.0)), r = deep(uv + vec2(p.x, 0.0)), b = deep(uv - vec2(0.0, p.y)), t = deep(uv + vec2(0.0, p.y));
  float c = texture2D(tColor, uv).a, e = abs(texture2D(tColor, uv + vec2(p.x, p.y) * 0.7).a - texture2D(tColor, uv - vec2(p.x, p.y) * 0.7).a) + abs(texture2D(tColor, uv + vec2(p.x, -p.y) * 0.7).a - texture2D(tColor, uv + vec2(-p.x, p.y) * 0.7).a);
  float gap = max(abs(l + r - 2.0 * d), abs(b + t - 2.0 * d)) / min(d, 60.0);
  return vec2(smoothstep(0.012, 0.03, gap), smoothstep(0.12, 0.3, e) * step(d, 120.0));
}
/** Darker in corners and under things. */
float corners(vec2 uv, float reach) {
  float d = deep(uv), r = reach / d, sum = 0.0, turn = fract(52.98 * fract(dot(floor(uv * res), vec2(0.0671, 0.00584)))) * 6.28; if (d > 120.0 || d < 0.3) return 1.0;
  vec2 k = vec2(res.y / res.x, 1.0) * r;
  for (int i = 0; i < 14; i++) { float a = turn + float(i) * 2.4, l = (float(i) + 0.6) / 14.0, q = d - deep(uv + vec2(cos(a), sin(a)) * k * l); sum += smoothstep(0.02, 0.12, q / reach) * (1.0 - smoothstep(0.8, 2.6, q / reach)); }
  return 1.0 - sum / 14.0;
}
/** Bright, but never white all at once. */
vec3 tone(vec3 c) { float m = max(c.r, max(c.g, c.b)); if (m < 0.76) return c; float n = 1.0 - 0.0576 / (m + 0.24 - 0.76); return mix(c * n / m, vec3(n), 1.0 - 1.0 / (0.15 * (m - n) + 1.0)); }
float vignette(vec2 uv, float k) { vec2 q = uv - 0.5; return 1.0 - k * smoothstep(0.12, 0.62, dot(q, q) * 1.35); }
vec3 toScreen(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c)); }
vec3 toLight(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
`;
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
const target = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false, ...o });

/** Draws a scene into a picture of its own, and finishes that on the screen in one go. */
export class Screen {
  private renderer: THREE.WebGLRenderer;
  private main: THREE.WebGLRenderTarget | null = null;
  private samples = -1;
  /** Smaller and smaller copies, for everything that is blurred. */
  private steps = [0, 1, 2, 3].map(() => target());
  private back = target();
  private down = pass("uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main() { vec4 c = texture2D(t, vUv) * 4.0; c += texture2D(t, vUv + px) + texture2D(t, vUv - px) + texture2D(t, vUv + vec2(px.x, -px.y)) + texture2D(t, vUv + vec2(-px.x, px.y)); gl_FragColor = min(c / 8.0, vec4(12.0)); }", { t: { value: null }, px: { value: new THREE.Vector2() } });
  private up = pass("uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main() { vec4 c = texture2D(t, vUv + vec2(px.x * 2.0, 0.0)) + texture2D(t, vUv - vec2(px.x * 2.0, 0.0)) + texture2D(t, vUv + vec2(0.0, px.y * 2.0)) + texture2D(t, vUv - vec2(0.0, px.y * 2.0)); c += 2.0 * (texture2D(t, vUv + px) + texture2D(t, vUv - px) + texture2D(t, vUv + vec2(px.x, -px.y)) + texture2D(t, vUv + vec2(-px.x, px.y))); gl_FragColor = c / 12.0; }", { t: { value: null }, px: { value: new THREE.Vector2() } });
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.Scene();
  private lens = new THREE.Camera();
  private finish!: THREE.ShaderMaterial;
  private def!: Finish;
  private size = new THREE.Vector2();
  private mine = false;
  private old = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.quad.frustumCulled = false;
    this.flat.add(this.quad);
    // See-through things must not change the numbers that the lines are made from.
    const gl = renderer.getContext(), both = gl.blendFuncSeparate.bind(gl), one = gl.blendFunc.bind(gl);
    gl.blendFuncSeparate = (a, b, c, d) => { if (this.mine) both(a, b, gl.ZERO, gl.ONE); else both(a, b, c, d); };
    gl.blendFunc = (a, b) => { if (this.mine) both(a, b, gl.ZERO, gl.ONE); else one(a, b); };
  }

  set(def: Finish): void {
    this.def = def;
    this.finish?.dispose();
    const u = (value: unknown) => ({ value });
    this.finish = pass(`${HEAD}\n${def.code}\nvoid main() { gl_FragColor = vec4(look(vUv), 1.0); }`, {
      tColor: u(null), tDepth: u(null), tSoft: u(null), tWide: u(null), tLook: u(tile(def.pattern)), res: u(new THREE.Vector2()), inv: u(new THREE.Matrix4()), eye: u(new THREE.Vector3()), focus: u(new THREE.Vector3()),
      sky: u(new THREE.Color()), me: u(new THREE.Vector4()), time: u(0), near: u(0.1), far: u(100), unit: u(1), effort: u(1), eyes: u(0),
    });
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.renderer.setRenderTarget(to); this.renderer.render(this.flat, this.lens); }
  private blur(m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void {
    m.uniforms.t.value = from.texture;
    m.uniforms.px.value.set(0.5 / from.width, 0.5 / from.height).multiplyScalar(m === this.down ? 2 : 1);
    this.draw(m, to);
  }

  /** `effort` 2 is everything, 1 leaves out smooth edges and dark corners, 0 also the blur. `over` is drawn on top, such as your hands. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, about: Scene, effort: number, over?: [THREE.Scene, THREE.PerspectiveCamera] | null): void {
    const R = this.renderer, d = this.def, s = R.getDrawingBufferSize(this.size), /* Counted along the short side, or a phone that is held upright gets blocks. */ k = d.lines ? Math.min(1, d.lines / Math.min(s.x, s.y)) : 1, w = Math.max(4, Math.round(s.x * k)), h = Math.max(4, Math.round(s.y * k)), samples = d.lines || effort < 2 ? 0 : 4;
    if (!this.main || this.samples !== samples) { this.main?.dispose(); this.main = target({ depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.samples = samples; }
    const main = this.main, filter = d.lines ? THREE.NearestFilter : THREE.LinearFilter;
    if (main.texture.magFilter !== filter) { main.texture.magFilter = main.texture.minFilter = filter; main.texture.needsUpdate = true; }
    if (main.width !== w || main.height !== h) { main.setSize(w, h); this.steps.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.back.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); }
    const clear = R.autoClear, u = this.finish.uniforms;
    // Before the hands are drawn, because they have a camera of their own.
    u.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(camera.matrixWorld); u.near.value = camera.near; u.far.value = camera.far;
    this.mine = true;
    live.set(1, (performance.now() / 1000) % 1000, h / 720, 0);
    R.state.reset(); R.setRenderTarget(main);
    R.autoClear = true;
    const back = scene.background, hidden = d.sky ? about.hide?.filter((o) => o?.visible) : null, old = R.getClearColor(this.old), alpha = R.getClearAlpha();
    if (d.sky) { scene.background = null; for (const o of hidden ?? []) o!.visible = false; R.setClearColor(0, 1); } else R.setClearAlpha(1);
    R.render(scene, camera);
    if (d.sky) { scene.background = back; for (const o of hidden ?? []) o!.visible = true; }
    R.setClearColor(old, alpha);
    // Nearer than everything else, and what is behind it keeps its distance.
    if (over) { const gl = R.getContext(); R.autoClear = false; gl.depthRange(0, 0.02); R.render(...over); gl.depthRange(0, 1); }
    this.mine = false; live.x = 0;
    R.state.reset();
    R.autoClear = true;
    if (d.soft && effort > 0) {
      const [a, b, c, e] = this.steps;
      this.blur(this.down, main, a); this.blur(this.down, a, b); this.blur(this.down, b, c); this.blur(this.down, c, e);
      this.blur(this.up, e, c); this.blur(this.up, c, this.back);
    }
    const soft = d.soft && effort > 0;
    u.tColor.value = main.texture; u.tDepth.value = main.depthTexture; u.tSoft.value = soft ? this.steps[1].texture : main.texture; u.tWide.value = soft ? this.back.texture : main.texture;
    u.res.value.set(w, h); u.time.value = (performance.now() / 1000) % 1000; u.unit.value = h / 720; u.effort.value = effort;
    const f = about.focus, me = about.me;
    if (f) u.focus.value.copy(f); else u.focus.value.set(0, 0, -12).applyMatrix4(camera.matrixWorld);
    u.me.value.set(me?.x ?? u.focus.value.x, me?.y ?? u.focus.value.y, me?.z ?? u.focus.value.z, me?.aim ?? 0);
    // 1 when you look out of your own eyes, or over your own shoulder. -1 when there is nobody to look at.
    u.eyes.value = !me ? -1 : u.eye.value.distanceTo(u.me.value as unknown as THREE.Vector3) < 5 ? 1 : 0;
    u.sky.value.set(about.sky ?? (scene.background instanceof THREE.Color ? scene.background : "#7f95b8"));
    this.draw(this.finish, null);
    R.autoClear = clear;
  }
}
