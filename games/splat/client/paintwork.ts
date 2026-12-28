import * as THREE from "three";
import { software, type Solid as Lit } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { noiseUniform } from "../../../core/client/shade.ts";
import type { Field } from "../level.ts";
import type { Solid } from "../solids.ts";

// Every wall, slope and floor of the field has its own piece of one big picture. Paint is stamped into that picture, so it goes
// around corners, runs down, lies on top of older paint and stays for the whole match. It costs the same with 10 or 10,000 splats.

/** One flat side of something, or the side of a barrel rolled out. `at` is where it lies in the picture, in metres. */
interface Face { solid: number; o: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; n: THREE.Vector3; w: number; h: number; round?: { x: number; z: number; r: number }; at: [number, number]; wall: boolean }
interface Run { face: Face; x: number; y: number; left: number; speed: number; wide: number; color: THREE.Color }

const STAMPS = 320, GAP = 0.12;
const uniforms = { paintMap: { value: null as THREE.Texture | null }, paintNoise: noiseUniform, flood: { value: new THREE.Vector4(1, 0, 0, 0) } };
/** Four splats in one picture, soft at the edge: the shader makes them sharp again at any size. */
function shapes(): THREE.CanvasTexture {
  const S = 256, c = document.createElement("canvas"), g = c.getContext("2d")!, rnd = dice(11);
  c.width = c.height = S * 2;
  g.fillStyle = "#000"; g.fillRect(0, 0, S * 2, S * 2); g.fillStyle = "#fff";
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect((k % 2) * S, (k >> 1) * S, S, S); g.clip(); g.translate((k % 2) * S + S / 2, (k >> 1) * S + S / 2); g.filter = "blur(5px)";
    const blob = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    blob(0, 0, S * 0.19);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.3, r = S * (0.08 + rnd() * 0.1); blob(Math.cos(a) * r, Math.sin(a) * r, S * (0.07 + rnd() * 0.05)); }
    // Fingers that end in a drop, and a few drops that flew further.
    const n = 9 + k * 2;
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.7) / n) * 6.283, far = S * (0.24 + rnd() * 0.16), end = S * (0.018 + rnd() * 0.026);
      for (let t = 0; t <= 1; t += 0.05) blob(Math.cos(a) * far * t, Math.sin(a) * far * t, S * 0.05 * (1 - t) ** 1.4 + end * (0.35 + 0.65 * t * t));
      if (rnd() < 0.55) blob(Math.cos(a + 0.1) * (far + S * 0.07), Math.sin(a + 0.1) * (far + S * 0.07), S * (0.012 + rnd() * 0.014));
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Makes a material take paint. Its shape needs a `paint` attribute, which `Paintwork.map` fills in. Call it after all other patches. */
export function paintable<M extends Lit | THREE.Material>(m: M): M {
  if (software || m.userData.takesPaint) return m;
  m.userData.takesPaint = true;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("void main() {", "attribute vec2 paint; varying vec2 vPaint; varying vec3 vPaintAt;\nvoid main() {")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvPaint = paint; vPaintAt = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("void main() {", `uniform sampler2D paintMap, paintNoise; uniform vec4 flood; varying vec2 vPaint; varying vec3 vPaintAt; float pOn = 0., pH = 0.; vec2 pG = vec2(0.); vec3 pC;
      // Between the points of the picture it curves, so that an edge stays round when you stand right in front of it.
      vec4 paintAt(vec2 uv) {
        vec2 size = vec2(textureSize(paintMap, 0)), t = uv * size - .5, i = floor(t), f = t - i;
        if (max(fwidth(t.x), fwidth(t.y)) > .8) return texture2D(paintMap, uv);
        vec2 f2 = f * f, f3 = f2 * f, w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, p = (i - .5 + w1 / a) / size, q = (i + 1.5 + w3 / b) / size;
        return a.y * (a.x * textureLod(paintMap, p, 0.) + b.x * textureLod(paintMap, vec2(q.x, p.y), 0.)) + b.y * (a.x * textureLod(paintMap, vec2(p.x, q.y), 0.) + b.x * textureLod(paintMap, q, 0.));
      }\nvoid main() {`)
      .replace("#include <alphatest_fragment>", `{
        vec4 k = paintAt(vPaint); vec3 w = vPaintAt; vec4 n = texture2D(paintNoise, w.xz * .9 + w.y * .7), big = texture2D(paintNoise, w.xz * .11 + w.y * .13);
        float a = k.a + (n.b - .5) * .3 * smoothstep(.05, .4, k.a) * (1. - smoothstep(.7, .95, k.a)); pC = k.rgb * k.rgb / max(k.a * k.a, .001);
        // The wave of a nuke: everything within its reach.
        float reach = flood.w - length(w.xz) + (big.r - .5) * 9. + (n.r - .5) * 1.5 - w.y * .5, all = smoothstep(0., .5, reach) * step(.001, flood.w); a = max(a, all); pC = mix(pC, flood.rgb * (.9 + .2 * big.g), all);
        // How wide a pixel is, from the place in the picture: that changes evenly, so the edge has no dots.
        vec2 across = vec2(textureSize(paintMap, 0)), ux = dFdx(vPaint) * across, uy = dFdy(vPaint) * across; float px = clamp(max(length(ux), length(uy)) * .22, .02, .3); pOn = smoothstep(.46 - px, .46 + px, a);
        // Thick at the edge, where it stopped flowing, with soft bumps in the middle.
        pH = big.g * .05;
        if (k.a > .02) { vec2 e = 1.3 / across; vec2 g_ = vec2(texture2D(paintMap, vPaint + vec2(e.x, 0.)).a - texture2D(paintMap, vPaint - vec2(e.x, 0.)).a, texture2D(paintMap, vPaint + vec2(0., e.y)).a - texture2D(paintMap, vPaint - vec2(0., e.y)).a) / 2.6; pG = vec2(dot(g_, ux), dot(g_, uy)) * smoothstep(.98, .6, k.a) * .055; }
        pC = max(mix(vec3(dot(pC, vec3(.3, .59, .11))), pC, 1.14), 0.);
        diffuseColor.rgb = mix(diffuseColor.rgb, pC * (.86 + .2 * smoothstep(.45, .75, a)), pOn);
      }\n#include <alphatest_fragment>`)
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - pOn; roughnessFactor = mix(roughnessFactor, .2, pOn);")
      .replace("#include <emissivemap_fragment>", `{
        vec3 flat_ = normalize(mix(normal, nonPerturbedNormal, pOn * .85)), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), A = cross(sy, flat_), B = cross(flat_, sx); float det = dot(sx, A); vec2 dh = (vec2(dFdx(pH), dFdy(pH)) * 1.5 + pG) * pOn;
        normal = normalize(max(abs(det), 1e-9) * flat_ - sign(det) * (dh.x * A + dh.y * B)); float rim_ = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); totalEmissiveRadiance += pOn * (pC * .13 + rim_ * (pC * .3 + .015));
      }\n#include <emissivemap_fragment>`);
  };
  m.customProgramCacheKey = () => `${key}|paint`;
  return m;
}

const tmp = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), n: new THREE.Vector3(), m: new THREE.Vector3(), color: new THREE.Color() };

/** The paint on the whole field. */
export class Paintwork {
  private faces: Face[] = [];
  private bySolid = new Map<number, Face[]>();
  private target: THREE.WebGLRenderTarget | null = null;
  private size = 1;
  private scene = new THREE.Scene(); private eye = new THREE.Camera();
  private geo = new THREE.InstancedBufferGeometry();
  private rect = new Float32Array(STAMPS * 4); private span = new Float32Array(STAMPS * 4); private tint = new Float32Array(STAMPS * 4); private more = new Float32Array(STAMPS * 2);
  private n = 0;
  private runs: Run[] = [];
  private wipe = true;
  /** How many metres the picture is wide. */
  private metres = 1;
  private renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const g = this.geo; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, a, k] of [["rect", this.rect, 4], ["span", this.span, 4], ["tint", this.tint, 4], ["more", this.more, 2]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, toneMapped: false, uniforms: { shape: { value: software ? null : shapes() } },
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "attribute vec4 rect, span, tint; attribute vec2 more; varying vec2 p, k; varying vec4 c; void main() { p = mix(span.xy, span.zw, position.xy); c = tint; k = more; gl_Position = vec4(mix(rect.xy, rect.zw, position.xy) * 2. - 1., 0., 1.); }",
      // p goes from -1 to 1 over a splat. `more.x` is how far this side is from where it hit, `more.y` which shape and how it is turned, below 0 for a round drop.
      fragmentShader: `uniform sampler2D shape; varying vec2 p, k; varying vec4 c; void main() { float a;
        if (k.y < 0.) a = smoothstep(1., .35, length(p));
        else { float r = length(p); vec2 q = p * sqrt(r * r + k.x * k.x) / max(r, .001); float t = fract(k.y) * 6.283, sn = sin(t), cs = cos(t); q = mat2(cs, sn, -sn, cs) * q; if (max(abs(q.x), abs(q.y)) > .98) discard; float id = floor(k.y);
          a = smoothstep(.2, .78, texture2D(shape, (q * .5 + .5 + vec2(mod(id, 2.), floor(id * .5))) * .5).r); }
        if (a < .01) discard; gl_FragColor = vec4(sqrt(c.rgb), a * c.a); }`,
    }));
    mesh.frustumCulled = false; this.scene.add(mesh);
  }

  /** Rolls out every side of the field and finds each a place in the picture. */
  lay(f: Field, phone: boolean): void {
    const F: Face[] = this.faces = [], V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), W = f.hx * 2, D = f.hy * 2;
    this.bySolid.clear(); this.runs = []; this.n = 0;
    const face = (solid: number, o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, w: number, h: number, round?: Face["round"]) => { if (w > 0.05 && h > 0.05) F.push({ solid, o, u, v, n: round ? V(0, 0, 0) : u.clone().cross(v).normalize(), w, h, round, at: [0, 0], wall: Math.abs(v.y) > 0.7 }); };
    face(-1, V(-f.hx, 0, f.hy), V(1, 0, 0), V(0, 0, -1), W, D);
    f.solids.forEach((s, i) => {
      const c = Math.cos(s.a), n = Math.sin(s.a), at = (u: number, y: number, v: number) => V(s.x + u * c - v * n, y, s.y + u * n + v * c), X = V(c, 0, n), Z = V(-n, 0, c), U = s.w / 2, E = s.d / 2, high = s.z1 - s.z0;
      if (s.kind === "can") {
        face(i, V(0, s.z0, 0), V(1, 0, 0), V(0, 1, 0), Math.PI * s.w, high, { x: s.x, z: s.y, r: U });
        face(i, V(s.x - U, s.z1, s.y + U), V(1, 0, 0), V(0, 0, -1), s.w, s.w);
        return;
      }
      const lo = s.kind === "ramp" ? s.lo : s.z1, up = V(0, 1, 0), slope = at(U, s.z1, E).sub(at(-U, lo, E));
      face(i, at(-U, lo, E), slope.clone().normalize(), Z.clone().negate(), slope.length(), s.d);
      if (s.z0 > 0.1) face(i, at(-U, s.z0, -E), X, Z, s.w, s.d);
      face(i, at(-U, s.z0, E), X, up, s.w, high);
      face(i, at(U, s.z0, -E), X.clone().negate(), up, s.w, high);
      face(i, at(U, s.z0, E), Z.clone().negate(), up, s.d, high);
      if (lo > s.z0) face(i, at(-U, s.z0, -E), Z, up, s.d, lo - s.z0);
    });
    for (const x of F) this.bySolid.set(x.solid, [...(this.bySolid.get(x.solid) ?? []), x]);
    // Shelves: the highest first, each shelf from left to right. The picture grows until everything fits.
    const list = [...F].sort((a, b) => b.h - a.h || b.w - a.w);
    const fits = (M: number) => { let x = GAP, y = GAP, row = 0; for (const s of list) { if (s.w + GAP * 2 > M) return false; if (x + s.w + GAP > M) { x = GAP; y += row + GAP; row = 0; } if (y + s.h + GAP > M) return false; s.at = [x, y]; x += s.w + GAP; row = Math.max(row, s.h); } return true; };
    let M = Math.sqrt(F.reduce((t, s) => t + (s.w + GAP) * (s.h + GAP), 0));
    while (!fits(M)) M *= 1.02;
    this.metres = M; this.wipe = true;
    if (software) return;
    const size = Math.min(phone ? 1024 : 3072, this.renderer.capabilities.maxTextureSize);
    if (!this.target || this.size !== size) {
      this.target?.dispose(); this.size = size;
      const t = this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: phone ? 2 : 4 });
      t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
    }
    uniforms.paintMap.value = this.target.texture;
  }

  /** Where a triangle of something that belongs to a solid gets its paint from. Writes three pairs into `out`. */
  map(solid: number, p: ArrayLike<number>, i: number, out: number[]): void {
    const all = this.bySolid.get(solid); if (!all) { out.push(0, 0, 0, 0, 0, 0); return; }
    const a = tmp.a.fromArray(p, i), b = tmp.b.fromArray(p, i + 3), c = tmp.c.fromArray(p, i + 6), n = tmp.n.copy(b).sub(a).cross(tmp.m.copy(c).sub(a)).normalize(), mid = tmp.m.copy(a).add(b).add(c).divideScalar(3);
    let best = all[0], top = -Infinity;
    for (const f of all) {
      let on: number, off: number;
      if (f.round) { const dx = mid.x - f.round.x, dz = mid.z - f.round.z, l = Math.hypot(dx, dz) || 1; on = (n.x * dx + n.z * dz) / l; off = Math.abs(l - f.round.r) * 0.2; }
      else { on = n.dot(f.n); off = Math.abs((mid.x - f.o.x) * f.n.x + (mid.y - f.o.y) * f.n.y + (mid.z - f.o.z) * f.n.z); }
      const score = on - off * 1.5;
      if (score > top) { top = score; best = f; }
    }
    const turn = best.round ? this.around(best, mid) : 0;
    for (const q of [a, b, c]) {
      let u: number, v: number;
      if (best.round) { u = this.around(best, q); if (u - turn > best.w / 2) u -= best.w; if (turn - u > best.w / 2) u += best.w; v = q.y - best.o.y; }
      else { u = (q.x - best.o.x) * best.u.x + (q.y - best.o.y) * best.u.y + (q.z - best.o.z) * best.u.z; v = (q.x - best.o.x) * best.v.x + (q.y - best.o.y) * best.v.y + (q.z - best.o.z) * best.v.z; }
      out.push((best.at[0] + Math.max(0, Math.min(best.w, u))) / this.metres, (best.at[1] + Math.max(0, Math.min(best.h, v))) / this.metres);
    }
  }
  private around(f: Face, p: THREE.Vector3): number { const r = f.round!; return ((Math.atan2(p.z - r.z, p.x - r.x) / (Math.PI * 2) + 1) % 1) * f.w; }

  private put(f: Face, x: number, y: number, rx: number, ry: number, color: THREE.Color, off: number, kind: number, alpha = 1): void {
    if (this.n >= STAMPS) return;
    // Cut off at the sides of this face, so that it never gets onto its neighbour in the picture.
    const x0 = Math.max(0, x - rx), x1 = Math.min(f.w, x + rx), y0 = Math.max(0, y - ry), y1 = Math.min(f.h, y + ry);
    if (x1 <= x0 || y1 <= y0) return;
    const i = this.n++ * 4, M = this.metres, r = this.rect, s = this.span, t = this.tint;
    r[i] = (f.at[0] + x0) / M; r[i + 1] = (f.at[1] + y0) / M; r[i + 2] = (f.at[0] + x1) / M; r[i + 3] = (f.at[1] + y1) / M;
    s[i] = (x0 - x) / rx; s[i + 1] = (y0 - y) / ry; s[i + 2] = (x1 - x) / rx; s[i + 3] = (y1 - y) / ry;
    t[i] = color.r; t[i + 1] = color.g; t[i + 2] = color.b; t[i + 3] = alpha;
    this.more[i / 2] = off; this.more[i / 2 + 1] = kind;
  }

  /** Paint lands at a point on something that looks along `n`. `size` is how wide the whole splat is. */
  splat(at: THREE.Vector3, n: THREE.Vector3, size: number, color: THREE.ColorRepresentation, runs = 1): void {
    const c = tmp.color.set(color), r = size / 2, kind = Math.floor(Math.random() * 4) + Math.random() * 0.999;
    for (const f of this.faces) {
      let x: number, y: number, off: number;
      if (f.round) {
        const dx = at.x - f.round.x, dz = at.z - f.round.z, l = Math.hypot(dx, dz);
        off = Math.abs(l - f.round.r); if (off > r || at.y > f.o.y + f.h + r) continue;
        x = this.around(f, at); y = at.y - f.o.y;
        if (x < r) this.put(f, x + f.w, y, r, r, c, off / r, kind);
        if (x > f.w - r) this.put(f, x - f.w, y, r, r, c, off / r, kind);
      } else {
        const dx = at.x - f.o.x, dy = at.y - f.o.y, dz = at.z - f.o.z;
        off = Math.abs(dx * f.n.x + dy * f.n.y + dz * f.n.z);
        if (off > r * 0.9 || f.n.dot(n) < -0.2) continue;
        x = dx * f.u.x + dy * f.u.y + dz * f.u.z; y = dx * f.v.x + dy * f.v.y + dz * f.v.z;
        if (x < -r || x > f.w + r || y < -r || y > f.h + r) continue;
      }
      this.put(f, x, y, r, r, c, off / r, kind);
      // Thick paint on a wall starts to run.
      if (f.wall && off < 0.05 && runs && size > 0.35) for (let i = 0, m = Math.round((0.6 + Math.random() * 2.2) * Math.min(2, size) * runs); i < m && this.runs.length < 60; i++)
        this.runs.push({ face: f, x: x + (Math.random() - 0.5) * size * 0.5, y: y - size * 0.1 * Math.random(), left: size * (0.35 + Math.random() * 1.3), speed: 0.5 + Math.random() * 0.9, wide: 0.022 + Math.random() * 0.03, color: c.clone() });
    }
  }
  clear(): void { this.wipe = true; this.runs = []; this.n = 0; }
  /** Covers everything within reach of the middle in one colour. 0 takes it away again. */
  flood(color: string, reach: number): void { tmp.color.set(color); uniforms.flood.value.set(tmp.color.r, tmp.color.g, tmp.color.b, reach); }

  /** Lets paint run, and stamps what is new. Call it every frame, before the picture is drawn. */
  update(dt: number): void {
    if (software || !this.target) return;
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i], step = Math.min(r.left, r.speed * dt * Math.min(1, r.left * 3 + 0.12));
      r.y -= step; r.left -= step;
      this.put(r.face, r.x, r.y, r.wide * 1.9, r.wide * 2.1 + step, r.color, 0, -1);
      if (r.left < 0.015 || r.y < -0.05) this.runs.splice(i, 1);
    }
    if (!this.n && !this.wipe) return;
    const R = this.renderer, was = R.getRenderTarget(), auto = R.autoClear, tone = R.toneMapping;
    R.autoClear = false; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(this.target);
    if (this.wipe) { const a = R.getClearAlpha(); R.getClearColor(tmp.color); R.setClearColor("#000000", 0); R.clear(true, false, false); R.setClearColor(tmp.color, a); this.wipe = false; }
    if (this.n) {
      for (const k of ["rect", "span", "tint", "more"]) { const a = this.geo.getAttribute(k) as THREE.InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
      this.geo.instanceCount = this.n; const shadows = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.render(this.scene, this.eye); R.shadowMap.autoUpdate = shadows; this.n = 0;
    }
    R.setRenderTarget(was); R.autoClear = auto; R.toneMapping = tone;
  }

  /** Old paint from earlier games, so that a field never looks brand new. */
  used(f: Field, amount: number, colors: readonly string[], seed = 3): void {
    if (software) return;
    const rnd = dice(seed), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3();
    for (let i = 0; i < amount; i++) {
      const color = colors[Math.floor(rnd() * colors.length)], s: Solid = f.solids[Math.floor(rnd() * f.solids.length)];
      if (rnd() < 0.45 || !s) { at.set((rnd() * 2 - 1) * f.hx, 0, (rnd() * 2 - 1) * f.hy); this.splat(at, up, 0.3 + rnd() * 0.5, color, 0); continue; }
      const all = this.bySolid.get(f.solids.indexOf(s))!.filter((x) => !x.round && x.n.y > -0.5), x = all[Math.floor(rnd() * all.length)]; if (!x) continue;
      at.copy(x.o).addScaledVector(x.u, rnd() * x.w).addScaledVector(x.v, rnd() * x.h); this.splat(at, x.n, 0.3 + rnd() * 0.45, color, 0);
    }
  }
}
