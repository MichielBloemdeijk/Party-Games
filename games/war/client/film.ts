import * as THREE from "three";

/**
 * How the picture gets its glow and its colours. Written for this map, where hundreds of tiny shiny things are often smaller than one
 * pixel: a single bright pixel never becomes a flash, and the black hole stays black because no glow falls on it.
 * Whatever writes an alpha of zero into the scene gets no glow over it.
 */
const FULL = "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const LUM = "float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }";
/** Broken numbers and wild ones out. Written so that it also catches what is not a number. */
const TAME = "vec3 tame(vec3 c) { c = max(c, vec3(0.)); return vec3(c.r < 12. ? c.r : 12., c.g < 12. ? c.g : 12., c.b < 12. ? c.b : 12.); }";
const LEVELS = 6;

export class Film {
  private scene_: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private flat = new THREE.Scene(); private eye = new THREE.Camera();
  private first: THREE.ShaderMaterial; private shrink: THREE.ShaderMaterial; private grow: THREE.ShaderMaterial; private last: THREE.ShaderMaterial;
  /** `dark`: everything goes dark, from 0 to 1, but not around `spot`: x and y on the screen from 0 to 1, and how wide. */
  readonly look = { glow: 0.5, dark: 0, spot: new THREE.Vector3(0.5, 0.5, 0.2), rush: 0 };
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera, samples = 4) {
    const half = { type: THREE.HalfFloatType } as const;
    this.scene_ = new THREE.WebGLRenderTarget(4, 4, { ...half, samples });
    for (let i = 0; i < LEVELS; i++) { this.down.push(new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false })); if (i < LEVELS - 1) this.up.push(new THREE.WebGLRenderTarget(4, 4, { ...half, depthBuffer: false })); }
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    // The first step weighs bright pixels less, so that one of them does not decide what the glow does.
    this.first = mat(`varying vec2 u; uniform sampler2D map; uniform vec2 px; ${LUM} ${TAME}
      vec4 box(vec2 o) { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec4 q = texture2D(map, u + (o + vec2(i % 2 == 0 ? -.5 : .5, i < 2 ? -.5 : .5)) * px); vec3 c = min(tame(q.rgb), vec3(5.)) * clamp(q.a, 0., 1.); float w = 1. / (1. + lum(c) * 1.6); s += vec4(c * w, w); } return s; }
      void main() { vec4 s = box(vec2(0.)) * 2. + box(vec2(-2., 0.)) + box(vec2(2., 0.)) + box(vec2(0., -2.)) + box(vec2(0., 2.)); vec3 c = s.rgb / s.a; float l = lum(c); gl_FragColor = vec4(c * smoothstep(.55, 1.5, l), 1.); }`, { map: { value: null }, px: { value: new THREE.Vector2() } });
    this.shrink = mat("varying vec2 u; uniform sampler2D map; uniform vec2 px; vec3 t(float x, float y) { return texture2D(map, u + vec2(x, y) * px).rgb; } void main() { gl_FragColor = vec4(t(0., 0.) * .125 + (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .125 + (t(-2., 0.) + t(2., 0.) + t(0., -2.) + t(0., 2.)) * .0625 + (t(-2., -2.) + t(2., -2.) + t(-2., 2.) + t(2., 2.)) * .03125, 1.); }", { map: { value: null }, px: { value: new THREE.Vector2() } });
    this.grow = mat("varying vec2 u; uniform sampler2D map, more; uniform vec2 px; uniform float k; vec3 t(float x, float y) { return texture2D(map, u + vec2(x, y) * px).rgb; } void main() { gl_FragColor = vec4(texture2D(more, u).rgb + k * (t(0., 0.) * .25 + (t(-1., 0.) + t(1., 0.) + t(0., -1.) + t(0., 1.)) * .125 + (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .0625), 1.); }", { map: { value: null }, more: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.8 } });
    this.last = new THREE.ShaderMaterial({ vertexShader: FULL, depthTest: false, depthWrite: false, uniforms: { map: { value: null }, glow: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.5 }, dark: { value: 0 }, spot: { value: this.look.spot }, wide: { value: 1 }, rush: { value: 0 } },
      fragmentShader: `varying vec2 u; uniform sampler2D map, glow; uniform vec2 px; uniform float k, dark, wide, rush; uniform vec3 spot; ${LUM} ${TAME}
        void main() { vec4 q = texture2D(map, u); vec3 c = tame(q.rgb); float l = lum(c);
          // One bright pixel between dark ones is a glint on something tiny. It may not be brighter than what is next to it.
          if (l > 1.) { float m = max(max(lum(tame(texture2D(map, u + vec2(px.x, 0.)).rgb)), lum(tame(texture2D(map, u - vec2(px.x, 0.)).rgb))), max(lum(tame(texture2D(map, u + vec2(0., px.y)).rgb)), lum(tame(texture2D(map, u - vec2(0., px.y)).rgb)))); c *= min(1., max(1., m * 1.5) / l); }
          vec2 e = u - .5;
          if (rush > .001) { vec3 s = c; for (int i = 1; i < 6; i++) s += tame(texture2D(map, u - e * float(i) * .014 * rush * smoothstep(.12, .6, length(e))).rgb); c = s / 6.; }
          c += texture2D(glow, u).rgb * k * clamp(q.a, 0., 1.);
          vec2 d = (u - spot.xy) * vec2(wide, 1.); c *= mix(1., mix(.13, 1., smoothstep(spot.z, spot.z * .45, length(d))), dark);
          c *= 1. - .42 * smoothstep(.32, .86, length(e * vec2(1.1, 1.)));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.quad.frustumCulled = false; this.flat.add(this.quad);
  }
  /** In real pixels. */
  resize(w: number, h: number): void {
    this.scene_.setSize(w, h);
    for (let i = 0; i < LEVELS; i++) { const k = 2 << i, x = Math.max(2, Math.round(w / k)), y = Math.max(2, Math.round(h / k)); this.down[i].setSize(x, y); this.up[i]?.setSize(x, y); }
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.renderer.setRenderTarget(to); this.renderer.render(this.flat, this.eye); }
  render(): void {
    const r = this.renderer, s = this.scene_, set = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => { m.uniforms.map.value = t.texture; (m.uniforms.px.value as THREE.Vector2).set(1 / t.width, 1 / t.height); }, auto = r.autoClear;
    r.setRenderTarget(s); r.autoClear = true; r.render(this.scene, this.camera); r.autoClear = false;
    set(this.first, s); this.pass(this.first, this.down[0]);
    for (let i = 1; i < LEVELS; i++) { set(this.shrink, this.down[i - 1]); this.pass(this.shrink, this.down[i]); }
    for (let i = LEVELS - 2; i >= 0; i--) { set(this.grow, i === LEVELS - 2 ? this.down[LEVELS - 1] : this.up[i + 1]); this.grow.uniforms.more.value = this.down[i].texture; this.pass(this.grow, this.up[i]); }
    set(this.last, s); const u = this.last.uniforms, o = this.look; u.glow.value = this.up[0].texture; u.k.value = o.glow; u.dark.value = o.dark; u.rush.value = o.rush; u.wide.value = s.width / s.height;
    this.pass(this.last, null); r.autoClear = auto;
  }
}
