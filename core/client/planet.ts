import * as THREE from "three";
import { software } from "./device.ts";

/** What a planet is made of. The colours go from the lowest to the highest place: deep, low, high, top. */
export const WORLDS = {
  green: { colors: ["#123a6b", "#2f7fb5", "#5fae52", "#d8e6c0"], sea: 0.5, air: "#8fd0ff", clouds: 0.75, bands: 0, glow: "#000000" },
  ocean: { colors: ["#0b2f6e", "#1b6fb8", "#39b6c9", "#e6f5dd"], sea: 0.62, air: "#7fd6ff", clouds: 0.9, bands: 0, glow: "#000000" },
  desert: { colors: ["#7a3f22", "#b8703a", "#e2ad62", "#f7e0b0"], sea: 0, air: "#ffcf96", clouds: 0.2, bands: 0.15, glow: "#000000" },
  ice: { colors: ["#4f78b0", "#93bfe4", "#d6ecfa", "#ffffff"], sea: 0.38, air: "#cfeaff", clouds: 0.55, bands: 0, glow: "#000000" },
  lava: { colors: ["#ff6a1f", "#3a2430", "#55353c", "#7d5550"], sea: 0.42, air: "#ff8a4d", clouds: 0, bands: 0, glow: "#ff5a14" },
  gas: { colors: ["#8a5a3c", "#c98f5e", "#edc896", "#fff0d2"], sea: 0, air: "#ffd9a8", clouds: 0, bands: 1, glow: "#000000" },
  toxic: { colors: ["#2c2050", "#6a3f9c", "#a75fd0", "#7ff0a0"], sea: 0.44, air: "#c98cff", clouds: 0.5, bands: 0, glow: "#1c7a3c" },
  rock: { colors: ["#3f434f", "#676c7b", "#8f94a1", "#c3c6cf"], sea: 0, air: "#9aa6c0", clouds: 0, bands: 0, glow: "#000000" },
} as const;
export type World = keyof typeof WORLDS;

const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < ${software ? 3 : 5}; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;

let ball: THREE.SphereGeometry | null = null;
/** What all planets share: the time, and where the light comes from. */
export const planetTime = { value: 0 };

/** One planet with weather, mountains and air around it. It turns by itself, as long as `planetTime` goes on. */
export class Planet {
  readonly obj = new THREE.Group();
  readonly mat: THREE.ShaderMaterial;
  private air: THREE.ShaderMaterial;

  constructor(world: World, radius: number, seed: number, sun: THREE.Vector3) {
    const w = WORLDS[world], [a, b, c, d] = w.colors.map((k) => new THREE.Color(k));
    ball ??= new THREE.SphereGeometry(1, 64, 40);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { t: planetTime, sun: { value: sun.clone().normalize() }, seed: { value: seed * 3.7 }, sea: { value: w.sea }, bands: { value: w.bands }, cloudy: { value: w.clouds }, a: { value: a }, b: { value: b }, c: { value: c }, d: { value: d }, air: { value: new THREE.Color(w.air) }, hot: { value: new THREE.Color(w.glow) }, dim: { value: 0 }, shine: { value: 1 } },
      vertexShader: "varying vec3 p, n, v; void main() { p = position; n = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 p, n, v; uniform float t, seed, sea, bands, cloudy, dim, shine; uniform vec3 sun, a, b, c, d, air, hot; ${NOISE}
        vec3 turn(vec3 q, float k) { float s = sin(k), e = cos(k); return vec3(q.x * e - q.z * s, q.y, q.x * s + q.z * e); }
        float land(vec3 q) { float h = fbm(q * 2.1 + seed), m = fbm(q * 5.3 + h * 1.6 + seed); return h * .72 + m * .32; }
        void main() {
          vec3 q = turn(p, t * .02 + seed), N = normalize(n); float h, wet = 0., glow = 0.; vec3 col;
          if (bands > .5) {
            float w = fbm(vec3(q.x * 2., q.y * 5., q.z * 2.) + seed); float s = q.y * 7. + w * 2.6; h = .5 + .5 * sin(s) * (.7 + .3 * sin(s * 2.7 + seed));
            col = mix(mix(a, b, smoothstep(.05, .4, h)), mix(c, d, smoothstep(.6, 1., h)), smoothstep(.35, .7, h));
            vec2 e = (vec2(atan(q.z, q.x), q.y) - vec2(.7, -.32)) * vec2(1., 2.1); float r = length(e); col = mix(col, a * .9 + vec3(.12, .02, 0.), smoothstep(.36, .2, r + w * .12));
          } else {
            h = land(q); float line = mix(.0, 1., sea), up = smoothstep(line, 1., h);
            // How steep it is, so that mountains catch the light.
            vec3 k = normalize(q); float e = .02; vec3 g = vec3(land(k + vec3(e, 0., 0.)) - h, land(k + vec3(0., e, 0.)) - h, land(k + vec3(0., 0., e)) - h) / e;
            wet = sea > 0. ? 1. - smoothstep(sea - .012, sea + .012, h) : 0.;
            float s = -(t * .02 + seed); N = normalize(N - turn(g - k * dot(g, k), s) * .22 * (1. - wet));
            col = mix(mix(b, c, smoothstep(.02, .22, up)), d, smoothstep(.32, .5, up)); if (sea <= 0.) col = mix(mix(a, b, smoothstep(.36, .46, h)), mix(c, d, smoothstep(.56, .68, h)), smoothstep(.44, .58, h));
            col = mix(col, mix(a, b, smoothstep(sea - .2, sea, h)), wet);
            col = mix(col, vec3(.95), smoothstep(.8, .9, abs(k.y) + (h - .5) * .35) * step(.6, cloudy));
            glow = wet * step(.01, hot.r + hot.g) * (.7 + .5 * noise(q * 14. + t * .2));
          }
          float day = dot(N, sun), lit = smoothstep(-.12, .75, day), edge = clamp(1. - dot(normalize(n), v), 0., 1.);
          vec3 light = mix(vec3(.92, .88, .82), vec3(1.18, 1.1, .98), shine) * lit + vec3(.05, .065, .12);
          col *= light;
          if (wet > 0. && hot.r + hot.g < .01) col += vec3(1., .93, .8) * pow(max(0., dot(reflect(-sun, normalize(n)), v)), 34.) * .7 * wet * shine;
          if (cloudy > 0.) { vec3 k = turn(p, t * .032 + seed); float m = fbm(k * 2.6 + vec3(0., t * .006, seed) + fbm(k * 4. + seed) * 1.1), f = smoothstep(.62 - cloudy * .16, .78, m) * .88; col = mix(col, vec3(1.) * (smoothstep(-.12, .75, dot(normalize(n), sun)) * mix(.72, 1.1, shine) + .06), f); }
          col += hot * glow * 1.4;
          col = mix(col, air * (smoothstep(-.3, .7, dot(normalize(n), sun)) * 1.15 + .04), pow(edge, 3.2) * .8);
          col = mix(col, vec3(dot(col, vec3(.33))) * .35, dim);
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.air = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { sun: this.mat.uniforms.sun, air: this.mat.uniforms.air },
      vertexShader: "varying vec3 n, v; void main() { n = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying vec3 n, v; uniform vec3 sun, air; void main() { float e = max(0., -dot(normalize(n), v)); gl_FragColor = vec4(air * (smoothstep(-.4, .8, dot(normalize(n), sun)) + .05), pow(smoothstep(0., .55, e), 2.4) * .75); }",
    });
    const body = new THREE.Mesh(ball, this.mat), halo = new THREE.Mesh(ball, this.air);
    halo.scale.setScalar(world === "rock" ? 1.06 : 1.16);
    this.obj.add(body, halo);
    this.obj.scale.setScalar(radius);
  }

  /** A flat ring of ice and stones around it. */
  ring(inner: number, outer: number, color: THREE.ColorRepresentation, tilt = 0.4): void {
    const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 128, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { r0: { value: inner }, r1: { value: outer }, c: { value: new THREE.Color(color) }, sun: this.mat.uniforms.sun },
      vertexShader: "varying vec2 p; varying vec3 w; void main() { p = position.xy; w = mat3(modelMatrix) * position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 p; varying vec3 w; uniform float r0, r1; uniform vec3 c, sun; ${NOISE}
        void main() { float r = length(p), f = (r - r0) / (r1 - r0), n = fbm(vec3(r * 14., 0., 3.)), m = noise(vec3(r * 60., 1., 1.)); float a = (.25 + .9 * n) * (.65 + .5 * m) * smoothstep(0., .06, f) * smoothstep(1., .85, f) * (1. - .85 * smoothstep(.03, .0, abs(f - .62)));
          // The planet throws its shadow over the ring.
          vec3 k = w / length(w) * r; float along = dot(k, sun), off = length(k - sun * along), shade = along < 0. ? smoothstep(.96, 1.04, off) : 1.;
          gl_FragColor = vec4(c * (.12 + .95 * shade), a * .85);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    ring.rotation.x = Math.PI / 2 - tilt;
    this.obj.add(ring);
  }

  dispose(): void { this.obj.traverse((o) => { if (o instanceof THREE.Mesh) { (o.material as THREE.Material).dispose(); if (o.geometry !== ball) o.geometry.dispose(); } }); }
}
