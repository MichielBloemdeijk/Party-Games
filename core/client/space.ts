import * as THREE from "three";
import { colourTarget, software, solid } from "./device.ts";

const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;

/** The colours of a part of space: two clouds that flow into each other, and the light of the sun. */
export interface SpaceColors { a: THREE.ColorRepresentation; b: THREE.ColorRepresentation; sun: THREE.ColorRepresentation }
export interface SpaceOptions { colors: SpaceColors; /** The same number gives the same sky. */ seed?: number;
  /** How far away the loose stars, clouds and rocks begin and end. */ near?: number; far?: number;
  clouds?: number; rocks?: number;
  /** How big the loose stars are, for a scene that is much bigger or smaller. */ stars?: number;
  /** Which way the sun is. */ sun?: THREE.Vector3 }

/** How to let go of the pixels of something baked, and how to paint them again. */
const baked = new WeakMap<THREE.WebGLRenderTarget, { release: () => void; paint: () => void }>();
/** Draws something once into a texture. */
function bake(renderer: THREE.WebGLRenderer, w: number, h: number, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, options: THREE.RenderTargetOptions = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(w, h, { type: colourTarget, depthBuffer: false, ...options });
  // The target stays connected to the scene and uniforms, but a reset loses its pixels.
  const paint = () => {
    const mat = new THREE.ShaderMaterial({ vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader, uniforms, depthTest: false, toneMapped: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), old = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(quad, new THREE.Camera());
    renderer.setRenderTarget(old);
    quad.geometry.dispose(); mat.dispose();
  };
  paint();
  const canvas = renderer.domElement;
  const forget = () => {
    canvas.removeEventListener("webglcontextlost", release);
    canvas.removeEventListener("webglcontextrestored", paint);
  };
  const release = () => {
    // Drop Three's bindings while they still belong to the old context. The game keeps the target.
    target.removeEventListener("dispose", forget);
    target.dispose();
    target.addEventListener("dispose", forget);
  };
  canvas.addEventListener("webglcontextlost", release);
  canvas.addEventListener("webglcontextrestored", paint);
  target.addEventListener("dispose", forget);
  baked.set(target, { release, paint });
  return target;
}

/** A sky with clouds of gas, dark dust and thousands of small stars, all around you. */
function makeSky(renderer: THREE.WebGLRenderer, o: Required<Pick<SpaceOptions, "colors" | "seed" | "sun">>): THREE.WebGLRenderTarget {
  const big = !software && renderer.capabilities.maxTextureSize >= 8192 && matchMedia("(pointer: fine)").matches, size = software ? 512 : big ? 2048 : 1024;
  // The big one has no alpha and smaller floats, which takes half the memory. Not every GPU can draw into those. No smaller copies either: it is never seen from far away.
  const small = big && renderer.extensions.has("EXT_color_buffer_float") ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : {};
  const sky = bake(renderer, size * 2, size, `varying vec2 u; uniform vec3 a, b, sun, way; uniform float seed; ${NOISE}
    float ridge(vec3 p) { float v = 0., k = .5; for (int i = 0; i < 5; i++) { float n = 1. - abs(noise(p) * 2. - 1.); v += k * n * n; p = p * 2.1 + 3.7; k *= .5; } return v; }
    void main() {
      float lon = (u.x - .5) * 6.2831853, lat = (u.y - .5) * 3.1415927;
      vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon)), s = d + seed;
      vec3 warp = vec3(fbm(s * 1.6), fbm(s * 1.6 + 5.2), fbm(s * 1.6 + 9.7)) - .5;
      // A band across the sky, thicker in some places, where most of the gas and the stars are.
      float across = dot(d, normalize(vec3(.32, .86, -.4))) * 2.1 + warp.x * 1.1, band = exp(-across * across);
      float gas = fbm(s * 2.3 + warp * 2.4), fine = ridge(s * 3.2 + warp * 1.8), dust = smoothstep(.42, .72, fbm(s * 4.1 + warp * 3.1 + 20.));
      float body = smoothstep(.3, .82, gas) * (.18 + band), veins = pow(max(0., fine), 3.) * band;
      vec3 hue = mix(a, b, smoothstep(.34, .66, fbm(s * 1.3 + 31. + warp)));
      vec3 col = vec3(.0035, .0048, .012) + a * .012;
      col += hue * body * .42 + mix(hue, vec3(1., .82, .72), .45) * veins * .34;
      col += mix(b, vec3(1.), .4) * pow(max(0., band * gas), 5.) * 3.2;
      col *= 1. - dust * .74 * smoothstep(.1, .7, band);
      // Around the sun the gas glows.
      float close = max(0., dot(d, way)); col += sun * (pow(close, 9.) * .1 + pow(close, 60.) * .35) * (.55 + .9 * gas);
      for (int k = 0; k < 4; k++) {
        float n = 90. + float(k) * 95.; vec3 q = d * n, i = floor(q); float h = hash(i + float(k) * 13. + seed);
        if (h > .972 - band * .03) { float r = length(fract(q) - .5 - (vec3(hash(i + 1.), hash(i + 2.), hash(i + 4.)) - .5) * .5), t = hash(i + 3.); col += mix(vec3(.62, .74, 1.), vec3(1., .8, .6), t * t) * smoothstep(.2, 0., r) * (.12 + 1.5 * pow(hash(i + 9.), 5.)) * (1. - dust * .6 * band); }
      }
      gl_FragColor = vec4(max(col, 0.), 1.);
    }`, { a: { value: new THREE.Color(o.colors.a) }, b: { value: new THREE.Color(o.colors.b) }, sun: { value: new THREE.Color(o.colors.sun) }, way: { value: o.sun }, seed: { value: o.seed } }, { ...small, generateMipmaps: false, wrapS: THREE.RepeatWrapping });
  return sky;
}

/**
 * Draws the sky straight from its flat picture. As the `background` of a scene, three.js first copies it into a cube with depth buffers,
 * which takes many times the memory of the picture and stays as long as the sky does.
 */
function backdrop(map: THREE.Texture): THREE.Mesh {
  const turn = new THREE.Matrix3(), m = new THREE.Matrix4(), power = { value: 1 };
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { map: { value: map }, power, turn: { value: turn } },
    vertexShader: "uniform mat3 turn; varying vec3 d; void main() { d = turn * position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position.z = 0.; }",
    fragmentShader: `uniform sampler2D map; uniform float power; varying vec3 d;
      void main() {
        vec3 n = normalize(d); gl_FragColor = vec4(textureLod(map, vec2(atan(n.z, n.x) * .15915494 + .5, asin(clamp(n.y, -1., 1.)) * .31830989 + .5), 0.).rgb * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -1000;
  sky.onBeforeRender = (_, scene) => { power.value = scene.backgroundIntensity; turn.setFromMatrix4(m.makeRotationFromEuler(scene.backgroundRotation)).transpose(); };
  return sky;
}

/** Four puffs of gas in one texture. Red is how much light reaches it from the right above, alpha how thick it is. */
export const makePuffs = (renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget => bake(renderer, software ? 256 : 1024, software ? 256 : 1024, `varying vec2 u; ${NOISE}
  float thick(vec2 p, float k) { float r = length(p), n = fbm(vec3(p * 2.1, k)), m = fbm(vec3(p * 4.6 + n * 1.7, k + 9.)); return smoothstep(.0, .75, (1. - r * 1.12) * .95 + (n - .5) * 1.25 + (m - .5) * .62 - .18) * smoothstep(1., .7, r); }
  void main() { vec2 c = floor(u * 2.), p = fract(u * 2.) * 2. - 1.; float k = c.x * 7. + c.y * 17. + 3., d = thick(p, k), l = 0.;
    for (int i = 1; i < 6; i++) l += thick(p + vec2(.055, .075) * float(i), k); gl_FragColor = vec4(exp(-l * .55), d, 0., d); }`, {});

/**
 * Real space around a scene: a sky far away, and in front of it stars, clouds and rocks at different distances,
 * so that everything shifts when the camera moves. Only add `obj`: the sky is in it, and not the `background` of the scene.
 * It does listen to `backgroundRotation` and `backgroundIntensity`.
 */
export class Space {
  readonly obj = new THREE.Group();
  /** The sky as a flat picture, for something that bends its light. */
  readonly picture: THREE.Texture;
  private sky: THREE.WebGLRenderTarget;
  private puffs: THREE.WebGLRenderTarget | null = null;
  private time = { value: 0 };
  private pixel = { value: 1 };
  private rocks: THREE.InstancedMesh | null = null;
  private spin: { at: THREE.Vector3; axis: THREE.Vector3; speed: number; size: THREE.Vector3 }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion();

  constructor(renderer: THREE.WebGLRenderer, o: SpaceOptions) {
    const seed = o.seed ?? 1, near = o.near ?? 40, far = o.far ?? 220, sun = (o.sun ?? new THREE.Vector3(0.6, 0.35, -0.7)).clone().normalize();
    let n = seed * 9301 + 49297;
    const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    const place = (to: number, flat = 1) => { const a = rnd() * 6.283, y = (rnd() * 2 - 1) * flat, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(to); };
    this.sky = makeSky(renderer, { colors: o.colors, seed, sun });
    this.picture = this.sky.texture; this.obj.add(backdrop(this.picture));

    // ---- loose stars
    const count = software ? 200 : 900, at = new Float32Array(count * 3), tint = new Float32Array(count * 3), size = new Float32Array(count * 2), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      place(near * 1.4 + (far - near) * rnd()).toArray(at, i * 3);
      c.setHSL(rnd() < 0.6 ? 0.6 : 0.09, 0.5 * rnd(), 0.75).toArray(tint, i * 3);
      size[i * 2] = (0.12 + 0.5 * rnd() ** 6) * (o.stars ?? 1); size[i * 2 + 1] = rnd() * 6.283;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(at, 3)); geo.setAttribute("tint", new THREE.BufferAttribute(tint, 3)); geo.setAttribute("size", new THREE.BufferAttribute(size, 2));
    const stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: this.time, k: this.pixel },
      vertexShader: "attribute vec3 tint; attribute vec2 size; uniform float t, k; varying vec4 c; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); float s = size.x * k * 6. / -m.z; c = vec4(tint, min(1., s / 2.) * (.75 + .25 * sin(t * 1.3 + size.y))); gl_PointSize = max(2., s); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec4 c; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p), core = smoothstep(.22, 0., r), glow = exp(-r * 5.) * .5, ray = max(0., 1. - abs(p.x) * 16.) * max(0., 1. - abs(p.y)) + max(0., 1. - abs(p.y) * 16.) * max(0., 1. - abs(p.x)); gl_FragColor = vec4(c.rgb * (core + glow + ray * ray * .5) * smoothstep(1., .7, r) * 1.6, c.a); }",
    }));
    stars.frustumCulled = false; stars.renderOrder = -8;
    this.obj.add(stars);

    // ---- clouds: groups of puffs behind each other, lit from the side of the sun
    const clouds = software ? 0 : o.clouds ?? 7;
    if (clouds) {
      this.puffs = makePuffs(renderer);
      const each = 9, total = clouds * each, pos = new Float32Array(total * 4), look = new Float32Array(total * 4), card = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(2, 2), a = new THREE.Color(o.colors.a), b = new THREE.Color(o.colors.b), all: { p: number[]; l: number[]; d: number }[] = [];
      for (let k = 0; k < clouds; k++) {
        const d = near * 1.6 + (far - near) * (0.2 + 0.75 * rnd()), mid = place(d, 0.55), big = d * (0.2 + 0.17 * rnd()), along = place(1, 0.4), hue = rnd();
        for (let i = 0; i < each; i++) {
          const p = mid.clone().addScaledVector(along, (i / each - 0.5) * big * 3.4).add(place(big * 0.55)), s = big * (0.55 + 0.75 * rnd());
          c.copy(a).lerp(b, Math.min(1, Math.max(0, hue + (rnd() - 0.5) * 0.5)));
          all.push({ p: [p.x, p.y, p.z, s], l: [c.r, c.g, c.b, Math.floor(rnd() * 4) + rnd() * 0.99], d: p.length() });
        }
      }
      all.sort((x, y) => y.d - x.d).forEach((x, i) => { pos.set(x.p, i * 4); look.set(x.l, i * 4); });
      card.index = plane.index; card.setAttribute("position", plane.getAttribute("position"));
      card.setAttribute("at", new THREE.InstancedBufferAttribute(pos, 4)); card.setAttribute("look", new THREE.InstancedBufferAttribute(look, 4));
      const mesh = new THREE.Mesh(card, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { map: { value: this.puffs.texture }, sun: { value: new THREE.Color(o.colors.sun) }, way: { value: sun }, t: this.time },
        vertexShader: `attribute vec4 at, look; uniform vec3 way; uniform float t; varying vec2 p, u; varying vec3 c; varying float warm, fade;
          void main() { p = position.xy; float w = floor(look.w), turn = fract(look.w) * 6.283 + t * .004 * (w - 1.5), s = sin(turn), k = cos(turn); vec2 q = mat2(k, s, -s, k) * p; u = (vec2(mod(w, 2.), floor(w / 2.)) + p * .5 + .5) * .5; c = look.rgb;
            vec4 m = modelViewMatrix * vec4(at.xyz, 1.); fade = smoothstep(at.w * .5, at.w * 1.6, -m.z); warm = pow(max(0., dot(normalize(at.xyz), way)), 3.); m.xy += q * at.w; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `uniform sampler2D map; uniform vec3 sun; varying vec2 p, u; varying vec3 c; varying float warm, fade;
          void main() { vec4 k = texture2D(map, u); float a = k.g * .34 * fade; vec3 lit = c * (.1 + .75 * k.r) + sun * k.r * (.05 + .5 * warm) + c * pow(k.g, 3.) * .15; gl_FragColor = vec4(lit * a, a * .8); }`,
      }));
      mesh.frustumCulled = false; mesh.renderOrder = -7;
      this.obj.add(mesh);
    }

    // ---- rocks
    const rocks = software ? 0 : o.rocks ?? 60;
    if (rocks) {
      const shape = new THREE.IcosahedronGeometry(1, 2), v = shape.getAttribute("position") as THREE.BufferAttribute, p = new THREE.Vector3();
      for (let i = 0; i < v.count; i++) { p.fromBufferAttribute(v, i); p.multiplyScalar(0.8 + 0.16 * Math.sin(p.x * 3.1 + 1) + 0.13 * Math.sin(p.y * 4.3 + p.z * 2) + 0.1 * Math.cos(p.z * 5.7)); v.setXYZ(i, p.x, p.y, p.z); }
      shape.computeVertexNormals();
      this.rocks = new THREE.InstancedMesh(shape, solid({ color: "#ffffff", roughness: 0.95, flatShading: true }), rocks);
      for (let i = 0; i < rocks; i++) {
        const d = near + (far * 0.5 - near) * rnd() ** 1.6, s = d * (0.003 + 0.011 * rnd() ** 4);
        this.spin.push({ at: place(d, 0.35), axis: place(1), speed: 0.05 + 0.25 * rnd(), size: new THREE.Vector3(s * (0.8 + 0.7 * rnd()), s, s * (0.8 + 0.4 * rnd())) });
        this.rocks.setColorAt(i, c.setHSL(0.62 + 0.1 * rnd(), 0.12, 0.3 + 0.2 * rnd()));
      }
      this.rocks.frustumCulled = false;
      this.obj.add(this.rocks);
    }
  }

  /** `height` is how many pixels the picture is high. */
  update(dt: number, camera: THREE.PerspectiveCamera, height: number): void {
    this.time.value += dt;
    this.pixel.value = height / Math.tan(camera.fov * Math.PI / 360) / 12;
    if (!this.rocks) return;
    this.spin.forEach((r, i) => this.rocks!.setMatrixAt(i, this.m.compose(r.at, this.q.setFromAxisAngle(r.axis, this.time.value * r.speed + i), r.size)));
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  private resting = false;
  /** Lets go of the sky while nobody sees it. */
  rest(): void { if (!this.resting) { this.resting = true; baked.get(this.sky)!.release(); } }
  /** Paints it again. */
  wake(): void { if (this.resting) { this.resting = false; baked.get(this.sky)!.paint(); } }

  dispose(): void {
    this.sky.dispose(); this.puffs?.dispose();
    this.obj.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  }
}
