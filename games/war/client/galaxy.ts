import * as THREE from "three";
import { colourTarget, software, solid } from "../../../core/client/device.ts";
import { makePuffs } from "../../../core/client/space.ts";
import { NOISE, clock, makeHole, makeSpiral, softDot } from "./art.ts";
import { stock } from "./armada.ts";
import { stone } from "./hulls.ts";

/** Everything of the galaxy that is not a planet or a ship: the spiral below the map, suns, belts of stones, borders, lanes and the black hole. */

const random = (seed: number) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
const QUAD = "void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }";

/** Arms of stars and gas far below the map, in layers that shift when you move. */
export function makeDepths(renderer: THREE.WebGLRenderer): THREE.Group {
  const g = new THREE.Group(), rnd = random(77), c = new THREE.Color();
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(258, 258).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: makeSpiral(renderer, "#4d63ff", "#ffb06a", software ? 512 : 1536).texture, color: new THREE.Color().setScalar(0.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  disc.position.y = -30; disc.renderOrder = -6; g.add(disc);
  if (software) return g;
  // Thousands of stars along the arms, thicker towards the middle.
  const n = 5200, at = new Float32Array(n * 3), tint = new Float32Array(n * 3), size = new Float32Array(n * 2);
  const arm = (r: number) => Math.floor(rnd() * 3) * 2.094 + Math.log(r / 129 + 0.06) * 2.6;
  for (let i = 0; i < n; i++) {
    const r = 6 + 135 * rnd() ** 0.85, a = arm(r) + (rnd() - 0.5) * (rnd() < 0.7 ? 0.48 : 2.6), hot = Math.exp(-r / 50);
    at.set([Math.cos(a) * r, -8 - 34 * rnd() ** 0.7 * (0.5 + hot), Math.sin(a) * r], i * 3);
    c.setHSL(rnd() < 0.55 - hot * 0.3 ? 0.58 + rnd() * 0.12 : rnd() < 0.3 ? 0.93 : 0.08, 0.55 + 0.4 * rnd(), 0.6 + 0.2 * rnd()).toArray(tint, i * 3);
    size[i * 2] = 0.22 + 0.9 * rnd() ** 7; size[i * 2 + 1] = rnd() * 6.283;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(at, 3)); geo.setAttribute("tint", new THREE.BufferAttribute(tint, 3)); geo.setAttribute("size", new THREE.BufferAttribute(size, 2));
  const stars = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: clock, k: pixel },
    vertexShader: `attribute vec3 tint; attribute vec2 size; uniform float t, k; varying vec4 c; varying float flare;
      void main() {
        // Nearby stars drift faster. The arms stay together as the whole field turns.
        float angle = sin(t * .08 + size.y) * 1.8 / (8. + length(position.xz)), a = cos(angle), b = sin(angle);
        vec3 p = position; p.xz = mat2(a, b, -b, a) * p.xz;
        vec4 m = modelViewMatrix * vec4(p, 1.);
        float s = size.x * k / max(1., -m.z), pulse = .76 + .24 * sin(t * 1.4 + size.y);
        flare = smoothstep(.97, 1.12, size.x) * pulse;
        c = vec4(tint, min(1., s / 1.6) * pulse * smoothstep(4., 17., -m.z));
        gl_PointSize = clamp(s * (1. + 2. * flare), 1.6, 40.);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `varying vec4 c; varying float flare;
      void main() {
        vec2 p = abs(gl_PointCoord * 2. - 1.); float r = length(p), core = r * (1. + 2. * flare);
        float glow = (1. - smoothstep(0., .5, core)) + exp(-core * 4.) * .38;
        float rays = flare * exp(-min(p.x, p.y) * 28.) * (1. - smoothstep(0., .95, r));
        vec3 hue = mix(c.rgb, vec3(1.), (1. - smoothstep(0., .4, core)) * .65);
        gl_FragColor = vec4(hue * (glow + rays) * (1. - smoothstep(.7, 1., r)), c.a);
      }` }));
  stars.frustumCulled = false; stars.renderOrder = -5; g.add(stars);

  // Clouds of gas between the arms. The dark ones hide what is below them, which gives the galaxy its lanes of dust.
  const puffs = makePuffs(renderer), total = 130, pos = new Float32Array(total * 4), look = new Float32Array(total * 4), card = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(2, 2), all: { p: number[]; l: number[]; y: number }[] = [], hues = ["#7a3df0", "#2f7df5", "#d43f8f", "#1fb0b8", "#f0703a"];
  for (let i = 0; i < total; i++) {
    const dark = i % 5 < 2, r = 26 + 135 * rnd(), a = arm(r) + (dark ? 0.55 : 0) + (rnd() - 0.5) * 0.5, y = -14 - 24 * rnd(), s = 10 + 20 * rnd();
    c.set(hues[Math.floor(rnd() * hues.length)]).multiplyScalar(0.56);
    all.push({ p: [Math.cos(a) * r, y, Math.sin(a) * r, s], l: [dark ? 0.012 : c.r, dark ? 0.01 : c.g, dark ? 0.03 : c.b, Math.floor(rnd() * 4) + rnd() * 0.99], y });
  }
  all.sort((x, y) => x.y - y.y).forEach((x, i) => { pos.set(x.p, i * 4); look.set(x.l, i * 4); });
  card.index = plane.index; card.setAttribute("position", plane.getAttribute("position")); card.setAttribute("at", new THREE.InstancedBufferAttribute(pos, 4)); card.setAttribute("look", new THREE.InstancedBufferAttribute(look, 4));
  const gas = new THREE.Mesh(card, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: puffs.texture }, t: clock },
    vertexShader: `attribute vec4 at, look; uniform float t; varying vec2 u; varying vec3 c; varying float fade;
      void main() { float w = floor(look.w), turn = fract(look.w) * 6.283 + t * .003 * (w - 1.5), s = sin(turn), k = cos(turn); vec2 q = mat2(k, s, -s, k) * position.xy; u = (vec2(mod(w, 2.), floor(w / 2.)) + position.xy * .5 + .5) * .5; c = look.rgb; vec4 m = modelViewMatrix * vec4(at.xyz, 1.); fade = smoothstep(at.w * .4, at.w * 1.8, -m.z); m.xy += q * at.w; gl_Position = projectionMatrix * m; }`,
    fragmentShader: "uniform sampler2D map; varying vec2 u; varying vec3 c; varying float fade; void main() { vec4 k = texture2D(map, u); float dark = step(c.r + c.g + c.b, .08), a = k.g * mix(.26, .6, dark) * fade; gl_FragColor = vec4((c * (.12 + .8 * k.r) + c * pow(k.g, 3.) * .3) * a, a * mix(.55, 1., dark)); }" }));
  gas.frustumCulled = false; gas.renderOrder = -4; g.add(gas);
  return g;
}
/** How many pixels something of one unit is at a distance of one. Points need it for their size. */
export const pixel = { value: 800 };

/** Suns: a boiling ball with a crown of light, that stays round from every side. The first one lights the map. */
export function makeSuns(sun: THREE.Vector3): THREE.Mesh {
  const list: [number, number, number, number, string][] = [[...sun.clone().normalize().multiplyScalar(620).toArray(), 74, "#ffd0a8"] as [number, number, number, number, string],
    [-430, -90, -300, 7, "#a9b4ff"], [440, -120, -210, 5.5, "#ff9a6c"], [300, -120, 380, 6, "#ffc49a"], [-390, -150, 330, 5, "#ffa8d8"], [70, -170, -560, 8, "#9ab8ff"]];
  const card = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(2, 2), c = new THREE.Color();
  card.index = plane.index; card.setAttribute("position", plane.getAttribute("position"));
  card.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([x, y, z, s]) => [x, y, z, s])), 4)); card.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => c.set(l[4]).toArray())), 3));
  const m = new THREE.Mesh(card, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: clock },
    vertexShader: "attribute vec4 at; attribute vec3 tint; varying vec2 p; varying vec3 c; varying float s; void main() { p = position.xy * 5.; c = tint; s = at.x; vec4 m = modelViewMatrix * vec4(at.xyz, 1.); m.xy += p * at.w; gl_Position = projectionMatrix * m; }",
    fragmentShader: `varying vec2 p; varying vec3 c; varying float s; uniform float t; ${NOISE}
      void main() { float r = length(p), a = atan(p.y, p.x); vec3 col = vec3(0.);
        if (r < 1.) { vec3 q = vec3(p, sqrt(1. - r * r)); float n = fbm(q * 3.4 + s + t * .05), m = fbm(q * 9. - t * .07); col = mix(c * c * .55, mix(c, vec3(1., .97, .9), .35), smoothstep(.3, .72, n)) * (.45 + 1.15 * m) * (.55 + .6 * q.z) * smoothstep(1., .88, r); }
        float ray = fbm(vec3(cos(a) * 2.5, sin(a) * 2.5, t * .06 + s)) * .8 + fbm(vec3(cos(a) * 8., sin(a) * 8., t * .1)) * .5, out_ = max(0., r - .96);
        col += c * (exp(-out_ * 4.4) * (.35 + ray * .5) + exp(-out_ * 1.3) * .09) * smoothstep(.86, 1., r) * smoothstep(5., 3., r); col += mix(c, vec3(1.), .4) * exp(-pow((r - .95) / .075, 2.)) * .85;
        gl_FragColor = vec4(col, 1.); }` }));
  m.frustumCulled = false; m.renderOrder = -3;
  return m;
}

/** Rings of stones: one around the black hole and one around the whole map. You can fly between them. */
export class Belts {
  readonly obj = new THREE.Group();
  private rings: THREE.Object3D[] = [];
  /** Where somebody honked, and how long ago. Stones nearby go out of the way and come back. */
  private puff = { value: new THREE.Vector4(0, 0, 0, 9) };
  blow(p: THREE.Vector3): void { this.puff.value.set(p.x, p.y, p.z, 0); }
  private material(): THREE.Material {
    const m = solid({ color: "#ffffff", roughness: 0.92, flatShading: true }).clone();
    m.onBeforeCompile = (o) => { o.uniforms.puff = this.puff; o.vertexShader = `uniform vec4 puff;\n${o.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vec3 mid = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz - puff.xyz; float near = length(mid), hit = smoothstep(17., 3., near) * exp(-puff.w * 1.3) * sin(min(1., puff.w * 4.) * 1.57) * (1. + .5 * sin(puff.w * 14.));
      mvPosition.xyz += mat3(viewMatrix) * (mid / max(near, .01)) * hit * 2.6; gl_Position = projectionMatrix * mvPosition;`)}`; };
    return m;
  }
  constructor() {
    const rock = this.material(), rnd = random(5), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    for (const [r0, r1, n, big, thick, speed] of software ? [[56, 66, 60, 0.6, 3, 0.004]] : [[10.6, 13.6, 230, 0.24, 0.9, 0.022], [60, 78, 420, 0.8, 7, 0.0035]]) {
      const ring = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const mesh = new THREE.InstancedMesh(stone(k * 3 + 1, k ? 1 : 2), rock, Math.floor(n / 3));
        for (let i = 0; i < mesh.count; i++) {
          const a = rnd() * 6.283, r = r0 + (r1 - r0) * (0.5 + 0.5 * (rnd() + rnd() - 1)), w = big * (0.18 + 1.1 * rnd() ** 5) * (k ? 1 : 1.5);
          m.compose(p.set(Math.cos(a) * r, (rnd() + rnd() - 1) * thick - (r0 > 30 ? 4 : 0.6), Math.sin(a) * r), q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), s.set(w * (0.8 + 0.7 * rnd()), w, w * (0.8 + 0.5 * rnd())));
          mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.setHSL(rnd() < 0.7 ? 0.07 : 0.65, 0.16, 0.22 + 0.24 * rnd()));
        }
        mesh.frustumCulled = false; ring.add(mesh);
      }
      // The outer one follows the shape of the map.
      const frame = new THREE.Group(); if (r0 > 30) frame.scale.set(1.3, 1, 1.06); frame.add(ring);
      ring.userData.speed = speed; this.rings.push(ring); this.obj.add(frame);
    }
  }
  update(dt: number): void { this.puff.value.w += dt; for (const r of this.rings) r.rotation.y += dt * r.userData.speed; }
}

/** A black hole that bends the light of everything around it: every point of it follows the path of its own ray. */
export class Hole {
  readonly obj = new THREE.Group();
  private mat: THREE.ShaderMaterial | null = null;
  private card: THREE.Mesh | null = null; private core: THREE.Mesh | null = null;
  private plain: ReturnType<typeof makeHole> | null = null;
  private k = 1;
  want = 1;
  constructor(sky: THREE.Texture) {
    if (software) { this.plain = makeHole("#ff9a4d", 3.4); this.obj.add(this.plain.obj); return; }
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: clock, sky: { value: sky }, k: { value: 1 }, soft: { value: 1 } },
      vertexShader: "varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
      fragmentShader: `varying vec3 w; uniform float t, k, soft; uniform sampler2D sky; uniform mat4 projectionMatrix; ${NOISE}
        const float RS = 1.25, OUT = 13.5;
        vec3 heavens(vec3 d) { return textureLod(sky, vec2(atan(d.z, d.x) * .15915494 + .5, asin(clamp(d.y, -1., 1.)) * .31830989 + .5), 0.).rgb; }
        vec4 gas(vec3 p, vec3 v) { float r = length(p.xz), f = (r - 3.3) / 6.4; if (f < 0. || f > 1.) return vec4(0.);
          float a = atan(p.z, p.x) + t * 5.2 / (r * sqrt(r)) + 9. / r, n = fbm(vec3(cos(a) * r * .55, sin(a) * r * .55, r * 1.9)), m = fbm(vec3(r * 5.2, cos(a) * 1.2, sin(a) * 1.2));
          float heat = pow(max(0., 1. - f), 1.7), body = smoothstep(.0, .07, f) * smoothstep(1., .45, f) * (.25 + 1.25 * n) * (.45 + .9 * m);
          // What comes towards you is brighter and bluer.
          vec3 way = normalize(vec3(p.z, 0., -p.x)); float shift = 1. + .62 * dot(way, -v); shift *= shift;
          vec3 c = mix(vec3(1., .2, .035), vec3(1., .56, .18), smoothstep(.0, .5, heat)); c = mix(c, vec3(1., .9, .74), smoothstep(.45, 1., heat * shift));
          return vec4(c * (.2 + 1.45 * heat) * shift * body * 1.15, min(1., body * 1.25)); }
        void main() { vec3 o = cameraPosition / k, v = normalize(w / k - o); float b = dot(o, v), q = b * b - dot(o, o) + OUT * OUT; if (q < 0.) discard;
          vec3 p = o + v * max(0., -b - sqrt(q)), h = cross(p, v); float h2 = dot(h, h), far = sqrt(h2), hold = 1.; vec3 sum = vec3(0.); bool in_ = false; vec3 v0 = v;
          for (int i = 0; i < 64; i++) { float r2 = dot(p, p), r = sqrt(r2); if (r < RS) { in_ = true; break; } if (r > OUT + .1 && dot(p, v) > 0.) break;
            float s = clamp((r - RS * .8) * .2, .05, 1.1); v += p * (-1.5 * RS * h2 / (r2 * r2 * r)) * s; vec3 q = p + v * s;
            if (p.y * q.y < 0.) { vec4 g = gas(mix(p, q, p.y / (p.y - q.y)), normalize(v)); sum += g.rgb * hold; hold *= 1. - g.a; if (hold < .02) break; }
            p = q; }
          // Only close to the hole does it hide what is really there. Further out you see the planets themselves.
          float edge = smoothstep(7.4, 4.2, far) * smoothstep(0., 5., -b); vec3 back = in_ ? vec3(0.) : heavens(normalize(v)) + vec3(1., .62, .3) * .02 * smoothstep(.5, .2, far / OUT);
          float glow = in_ ? 0. : exp(-max(0., far - 3.25) * .55) * .22; sum += vec3(1., .6, .28) * glow * hold * .8; sum *= soft;
          float a = max(edge, 1. - hold); if (a < .004) discard; gl_FragColor = vec4((sum + back * hold * edge) / max(a, .001), a);
          // It is as far away as the hole itself: whatever is closer goes in front of it.
          vec4 z = projectionMatrix * viewMatrix * vec4((o + v0 * max(-b, 3.)) * k, 1.); gl_FragDepth = clamp(z.z / z.w * .5 + .5, 0., 1.); }` });
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.card.renderOrder = 0; this.card.frustumCulled = false;
    // After the picture of the hole comes its solid core: nothing behind it shines through, and no glow falls on it.
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor })); this.core.renderOrder = 0.5;
    this.obj.add(this.card, this.core);
  }
  /** It just ate something: for a moment it is bigger. */
  swell(k: number): void { this.k += k * this.want; }
  update(dt: number, camera: THREE.Camera, soft = 1): void {
    if (this.mat) this.mat.uniforms.soft.value = soft;
    this.k += (this.want - this.k) * Math.min(1, dt * 1.5);
    if (this.plain) { this.plain.face.quaternion.copy(camera.quaternion); this.obj.scale.setScalar(this.k); return; }
    const far = camera.position.length(), r = 13.5 * this.k;
    this.core!.scale.setScalar(this.k * 3.05); this.mat!.uniforms.k.value = this.k; this.card!.quaternion.copy(camera.quaternion); this.card!.scale.setScalar(far > r * 1.05 ? r * far / Math.sqrt(far * far - r * r) : r * 40);
    if (far <= r * 1.05) this.card!.position.set(0, 0, -r * 0.5).applyQuaternion(camera.quaternion).add(camera.position).multiplyScalar(0.6); else this.card!.position.set(0, 0, 0);
  }
}

/** Borders: the ground of every empire as a soft field in its colour, with a bright edge. Drawn into a texture when something changes. */
export class Borders {
  readonly mesh: THREE.Mesh;
  private now: THREE.WebGLRenderTarget; private old: THREE.WebGLRenderTarget;
  private bake: THREE.ShaderMaterial;
  private mat: THREE.ShaderMaterial;
  private scene = new THREE.Scene();
  private key = "";
  private static readonly N = 56;
  static readonly HALF = 84;
  constructor() {
    const rt = () => new THREE.WebGLRenderTarget(software ? 256 : 1024, software ? 256 : 1024, { depthBuffer: false, type: colourTarget }), N = Borders.N;
    this.now = rt(); this.old = rt();
    this.bake = new THREE.ShaderMaterial({ depthTest: false, vertexShader: `varying vec2 u; ${QUAD}`, uniforms: { p: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, -1)) }, s: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, so: { value: new Float32Array(N).fill(-1) }, col: { value: Array.from({ length: 13 }, () => new THREE.Vector3()) } },
      fragmentShader: `varying vec2 u; uniform vec4 p[${N}], s[${N}]; uniform float so[${N}]; uniform vec3 col[13]; ${NOISE}
        void main() { vec2 q = (u * 2. - 1.) * ${Borders.HALF.toFixed(1)}; q += (vec2(noise(vec3(q * .16, 1.)), noise(vec3(q * .16, 9.))) - .5) * 2.6; float f[13]; for (int i = 0; i < 13; i++) f[i] = 0.;
          for (int i = 0; i < ${N}; i++) { if (p[i].w < 0.) continue; vec2 d = q - p[i].xy; f[int(p[i].w)] += exp(-dot(d, d) / (p[i].z * p[i].z)); }
          for (int i = 0; i < ${N}; i++) { if (so[i] < 0.) continue; vec2 a = s[i].xy, b = s[i].zw - a, d = q - a; d -= b * clamp(dot(d, b) / dot(b, b), 0., 1.); f[int(so[i])] = max(f[int(so[i])], .62 * exp(-dot(d, d) / 26.)); }
          float best = 0., next = .2; int who = -1; for (int i = 0; i < 13; i++) if (f[i] > best) { best = f[i]; who = i; } for (int i = 0; i < 13; i++) if (i != who) next = max(next, f[i]);
          gl_FragColor = vec4(who < 0 || who == 12 ? vec3(0.) : col[who], who == 12 ? 0. : clamp(.5 + (best - next) * .9, 0., 1.)); }` });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bake); quad.frustumCulled = false; this.scene.add(quad);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: this.now.texture }, b: { value: this.old.texture }, k: { value: 1 }, t: clock, show: { value: 1 }, from: { value: new THREE.Vector3() }, me: { value: new THREE.Vector3(-1, -1, -1) } },
      vertexShader: "varying vec2 u; varying float d; void main() { u = uv; vec4 m = modelViewMatrix * vec4(position, 1.); d = length(m.xyz); gl_Position = projectionMatrix * m; }",
      fragmentShader: `varying vec2 u; varying float d; uniform sampler2D a, b; uniform float k, t, show; uniform vec3 me, from;
        vec4 ground(vec4 q) { float in_ = smoothstep(.5, .515, q.a), rim = in_ * smoothstep(.62, .5, q.a), line = in_ * smoothstep(.535, .515, q.a), mine = step(length(q.rgb - me), .02);
          // Soft crests wash out towards the frontier. Only your own frontier has a double rim.
          float crest = .5 + .5 * cos((q.a - .5) * 20. + t * 1.25);
          float wash = in_ * (1. - smoothstep(.54, 1., q.a)) * crest * crest;
          float second = smoothstep(.565, .575, q.a) * smoothstep(.6, .59, q.a);
          return vec4(q.rgb * (in_ * mix(.033, .085, mine) + wash * mix(.034, .09, mine) + rim * mix(.09, .2, mine) + line * mix(.6, 1.35, mine) + second * mine * .68), 1.); }
        void main() { vec4 q = ground(texture2D(a, u)); if (k < 1.) {
            // New land runs out from the planet that was taken, with a bright edge in front.
            float far = distance((u * 2. - 1.) * ${Borders.HALF.toFixed(1)}, from.xy), at = from.z > 0. ? smoothstep(0., 3.5, k * 34. - far) : k, edge = from.z * smoothstep(3., 0., abs(k * 34. - far - 1.)) * (1. - k);
            q = mix(ground(texture2D(b, u)), q, at) + vec4(texture2D(a, u).rgb * edge * 1.3 * step(.5, texture2D(a, u).a), 0.); } gl_FragColor = vec4(q.rgb * show * smoothstep(10., 34., d), 1.); }` });
    // The map lies with north up: the texture is read from above.
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(Borders.HALF * 2, Borders.HALF * 2, 24, 24).rotateX(Math.PI / 2), this.mat);
    this.mesh.position.y = -2.6; this.mesh.renderOrder = -2;
  }
  /** `at`: x, z and owner of everything, with -1 for nobody. `ties`: lanes between two places of the same owner. */
  set(renderer: THREE.WebGLRenderer, at: { x: number; z: number; owner: number; home?: boolean }[], ties: [number, number][], colors: THREE.Color[], me: number, from: { x: number; z: number } | null = null): void {
    const key = JSON.stringify([at.map((p) => [Math.round(p.x), p.owner]), colors, me]);
    if (key === this.key) return;
    // On another map nothing of the one before it fades away.
    const whole = !this.key;
    this.key = key; (this.mat.uniforms.from.value as THREE.Vector3).set(from?.x ?? 0, from?.z ?? 0, from ? 1 : 0);
    const u = this.bake.uniforms, N = Borders.N;
    for (let i = 0; i < N; i++) {
      const p = at[i], t = ties[i];
      (u.p.value as THREE.Vector4[])[i].set(p?.x ?? 0, p?.z ?? 0, p?.home ? 8.6 : p?.owner < 0 ? 6.4 : 10.4, p ? (p.owner < 0 ? 12 : p.owner) : -1);
      (u.so.value as Float32Array)[i] = t ? at[t[0]].owner : -1; if (t) (u.s.value as THREE.Vector4[])[i].set(at[t[0]].x, at[t[0]].z, at[t[1]].x, at[t[1]].z);
    }
    colors.forEach((c, i) => (u.col.value as THREE.Vector3[])[i]?.set(c.r, c.g, c.b));
    [this.now, this.old] = [this.old, this.now];
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(this.now); renderer.render(this.scene, new THREE.Camera()); renderer.setRenderTarget(old);
    this.mat.uniforms.a.value = this.now.texture; this.mat.uniforms.b.value = this.old.texture; this.mat.uniforms.k.value = whole ? 1 : 0;
    if (colors[me]) (this.mat.uniforms.me.value as THREE.Vector3).set(colors[me].r, colors[me].g, colors[me].b); else (this.mat.uniforms.me.value as THREE.Vector3).set(-1, -1, -1);
  }
  release(): void { this.now.dispose(); this.old.dispose(); }
  clear(): void { this.key = ""; this.mat.uniforms.show.value = 0; }
  update(dt: number, show: number): void { if (!this.key) { this.mesh.visible = false; return; } const u = this.mat.uniforms; u.k.value = Math.min(1, u.k.value + dt * 0.9); u.show.value += (show - u.show.value) * Math.min(1, dt * 5); this.mesh.visible = u.show.value > 0.01; }
}

export interface Line { a: THREE.Vector3; b: THREE.Vector3; color: THREE.Color; width: number; /** 0 is a thin line of light, 1 is a way that somebody goes, with light that runs along it. */ flow: number; arc?: number }
/** Lines of light that always turn their flat side to you: lanes, and where people go. */
export class Lines {
  readonly mesh: THREE.Mesh;
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: clock, near: { value: 1 } },
      vertexShader: "attribute vec3 way, tint; attribute vec4 q; attribute float fade; varying float hide; varying vec3 c; varying vec4 k; varying float d; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); vec3 w = mat3(modelViewMatrix) * way; hide = smoothstep(7., 13., length(position.xz)) * fade; vec3 s = normalize(cross(w, m.xyz)); d = -m.z; m.xyz += s * q.x * q.z * clamp(d / 34., .7, 4.2); c = tint; k = q; gl_Position = projectionMatrix * m; }",
      fragmentShader: `varying vec3 c; varying vec4 k; varying float d, hide; uniform float t, near; void main() { float x = abs(k.x), core = smoothstep(.3, .05, x), soft = pow(max(0., 1. - x), 2.4), flow = fract(k.y * .16 - t * .9), run = k.w > .5 ? .3 + 1.5 * smoothstep(.55, 1., flow) : .8 + .5 * smoothstep(.9, 1., fract(k.y * .045 - t * .12));
        gl_FragColor = vec4(c * (core * .95 + soft * .3) * run * hide * smoothstep(2., 9., d), 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  set(all: Line[]): void {
    const pos: number[] = [], way: number[] = [], tint: number[] = [], q: number[] = [], fade: number[] = [], p = new THREE.Vector3(), w = new THREE.Vector3(), idx: number[] = [];
    for (const l of all) {
      const n = l.arc ? 28 : 10, long = l.a.distanceTo(l.b), at = (t: number, out: THREE.Vector3) => out.lerpVectors(l.a, l.b, t).setY(l.a.y + (l.b.y - l.a.y) * t + Math.sin(t * Math.PI) * (l.arc ?? 0)), base = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        at(i / n, p); at((i + 1) / n, w).sub(p).normalize();
        for (const s of [1, -1]) { pos.push(p.x, p.y, p.z); way.push(w.x, w.y, w.z); tint.push(l.color.r, l.color.g, l.color.b); q.push(s, i / n * long, l.width, l.flow); fade.push(l.arc ? 1 : Math.min(1, i / 2, (n - i) / 2)); }
        if (i < n) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [name, list, k] of [["position", pos, 3], ["way", way, 3], ["tint", tint, 3], ["q", q, 4], ["fade", fade, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, k));
    g.setIndex(idx); this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.visible = all.length > 0;
  }
}

/** Small lights that go up and down the lanes of an empire: trade, mail and tourists. */
export class Traffic {
  readonly points: THREE.Points;
  constructor() {
    this.points = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: clock, k: pixel, map: { value: softDot() } },
      vertexShader: "attribute vec3 to, tint; attribute vec3 q; uniform float t, k; varying vec3 c; void main() { float f = fract(q.x + t * q.y), e = f * f * (3. - 2. * f); vec3 w = to - position, s = normalize(vec3(-w.z, 0., w.x)); vec4 m = modelViewMatrix * vec4(position + w * e + s * q.z + vec3(0., sin(f * 3.14159) * .5, 0.), 1.); c = tint * smoothstep(0., .06, f) * smoothstep(1., .94, f); gl_PointSize = clamp(.34 * k / -m.z, 2., 26.); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D map; varying vec3 c; void main() { float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(c * a * 1.4 + vec3(1.) * pow(a, 6.) * step(.01, c.r + c.g + c.b) * .8, 1.); }" }));
    this.points.frustumCulled = false; this.points.renderOrder = 2;
  }
  set(ways: { a: THREE.Vector3; b: THREE.Vector3; color: THREE.Color }[]): void {
    const rnd = random(9), pos: number[] = [], to: number[] = [], tint: number[] = [], q: number[] = [];
    for (const w of ways) for (let i = 0, n = software ? 1 : 5; i < n; i++) { const [a, b] = i % 2 ? [w.b, w.a] : [w.a, w.b], long = a.distanceTo(b); pos.push(...a.toArray()); to.push(...b.toArray()); tint.push(w.color.r, w.color.g, w.color.b); q.push(rnd(), (0.9 + rnd()) / long, 0.18 + 0.25 * rnd()); }
    const g = new THREE.BufferGeometry();
    for (const [name, list] of [["position", pos], ["to", to], ["tint", tint], ["q", q]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    this.points.geometry.dispose(); this.points.geometry = g; this.points.visible = pos.length > 0;
  }
}

/** What a ring around a planet says. */
export const RING = { owner: 0, reach: 1, chosen: 2, doomed: 3, region: 4, look: 5, brave: 6 } as const;
/** A planet has four at most: its sector, its owner, that it is doomed, and what you can do there. The biggest map has 24 planets, and every home can have one. */
export const MOST_RINGS = 24 * 4 + 12;
/** Rings of light around planets, all in one go. */
export class Rings {
  readonly mesh: THREE.Mesh;
  private fill: ReturnType<typeof stock>;
  constructor() {
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry();
    g.index = flat.index; g.setAttribute("position", flat.getAttribute("position")); this.fill = stock(g, MOST_RINGS, ["at", "tint"]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: clock, far: { value: 0 }, grow: { value: 1 }, soft: { value: 1 } },
      vertexShader: "attribute vec4 at; attribute vec4 tint; uniform float grow; varying vec2 p; varying vec4 c; void main() { p = position.xz; c = tint; vec3 q = at.xyz + position * at.w * grow; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }",
      fragmentShader: `varying vec2 p; varying vec4 c; uniform float t, far, soft; float band(float r, float at, float w) { float x = abs(r - at); return smoothstep(w, w * .3, x) + smoothstep(w * 5., 0., x) * .22; }
        void main() { float r = length(p), a = atan(p.y, p.x), w = .012 + .016 * far, v = 0.; int kind = int(c.a + .5);
          if (kind == 0) { v = band(r, .8, w) * .75 + band(r, .8, w * 1.6) * smoothstep(.9, 1., sin(a * 3. - t * .7)) * .9; v *= 1. - far; }
          else if (kind == 1) { float s = .66, k = .5 + .5 * sin(t * 2.6), q = (fract((a + t * .16) / 6.2831853 * 4. + .125) - .5) * 6.2831853 / 4. * r, x = r - s - .05 - .03 * k, e = .012 + .012 * far; v = band(r, s, w * 1.25) * (.75 + .4 * k) + smoothstep(.45, s, r) * step(r, s) * (.1 + .07 * k);
            // Four arrows around it that point at the planet. Planets can have a ring of their own, but never these.
            v += smoothstep(e, -e, abs(q) - x * .72) * smoothstep(.22 + e, .22 - e, x) * step(0., x) * (1.1 + .4 * k); }
          else if (kind == 5) { float s = .86, corner = abs(cos(2. * a));
            v = band(r, s, w * 1.25) * .78 + band(r, .94, w * 1.75) * smoothstep(.8, .9, corner); }
          else if (kind == 2) { float k = .5 + .5 * sin(t * 4.2), q = abs(fract((a - t * .35) / 1.5707963) - .5); v = band(r, .85, w * 1.7) * (1.05 + .45 * k) + smoothstep(w * 1.6, w * .6, abs(r - .94 - .02 * k)) * smoothstep(.2, .16, q) * 1.1 + smoothstep(.42, .85, r) * step(r, .85) * (.14 + .1 * k); }
          else if (kind == 3) {
            // White and black, like the tape around a hole in the road, and it is pulled in. No empire has that.
            float q = smoothstep(.44, .5, abs(fract(a * 1.9098593 + r * 5. + t * .55) - .5) * 2.), in_ = smoothstep(.70, .72, r) * smoothstep(.93, .91, r); v = in_ * q * .62 + band(r, .955, w) * .5 + band(r, .675, w) * .5;
            float s = fract(r * 2.2 + t * .5); v += smoothstep(.3, .68, r) * step(r, .68) * smoothstep(.9, 1., s) * .5; }
          else if (kind == 6) {
            // Fire around a ship that has nothing to lose.
            float s = .64, n = sin(a * 9. + t * 3.1) * .5 + sin(a * 17. - t * 4.7) * .3 + sin(a * 5. - t * 1.9) * .4, top = .13 + .09 * n; v = smoothstep(s - .06, s, r) * smoothstep(s + top, s, r) * 1.3 + band(r, s, w) * .7; }
          else { float q = abs(fract(a * 5.7295779) - .5); v = smoothstep(w, w * .4, abs(r - .96)) * smoothstep(.2, .14, q) * .5; }
          if (v < .003) discard; gl_FragColor = vec4(c.rgb * v * soft * smoothstep(1., .985, r), 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  set(all: { at: THREE.Vector3; r: number; color: THREE.Color; kind: number }[]): void {
    this.fill([all.flatMap((o) => [o.at.x, o.at.y, o.at.z, o.r]), all.flatMap((o) => [o.color.r, o.color.g, o.color.b, o.kind])]); this.mesh.visible = all.length > 0;
  }
  /** `far` makes the lines thicker, and `grow` makes everything bigger. */
  look(far: number, grow: number, soft = 1): void { const u = (this.mesh.material as THREE.ShaderMaterial).uniforms; u.soft.value = soft; u.far.value = far; u.grow.value = grow; }
}
