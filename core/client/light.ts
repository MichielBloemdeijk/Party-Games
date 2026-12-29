import * as THREE from "three";
import { software } from "./device.ts";
import type { Mood } from "./film.ts";
import { SKY_LIGHT, airLight, clock, edgeLight, noiseUniform } from "./shade.ts";

/** All colours of one kind of light, so that lamp, air and sky belong together. Change a copy for your own scene: `{ ...LOOKS.dusk, haze: "#ff9a6b" }`. */
export interface Look {
  /** The one clear light: its colour, how strong, and the side it comes from. */
  key: string; power: number; from: [number, number, number];
  /** Soft light from above and from the floor, and how strong. */
  sky: string; ground: string; fill: number;
  /** How much shiny things reflect of the sky. */
  shine: number;
  /** The light on the edge of characters. */
  edge: string; edgePower: number;
  /** The sky from top to horizon, and what is below the horizon. */
  top: string; mid: string; horizon: string; low: string;
  /** 0..1. */ clouds: number; stars: number; aurora: number; moon: number;
  /** What far away things fade into. Leave it out for no haze. */
  haze?: string; hazeFrom?: number; hazeTo?: number;
}
export const LOOKS: Record<Mood, Look> = {
  plain: { key: "#fff4e6", power: 3, from: [-0.5, 1, 0.1], sky: "#dfe9ff", ground: "#6a6480", fill: 1.2, shine: 0.45, edge: "#dfeaff", edgePower: 0.5, top: "#5d8fd6", mid: "#8fb6e6", horizon: "#d6e6f5", low: "#a9bdd6", clouds: 0.4, stars: 0, aurora: 0, moon: 0 },
  day: { key: "#ffeccb", power: 4, from: [-0.62, 0.84, -0.06], sky: "#b4d2ff", ground: "#7f8a66", fill: 0.95, shine: 0.5, edge: "#fff3cf", edgePower: 0.7, top: "#3f8fe0", mid: "#7cc0f4", horizon: "#e2f3f8", low: "#b4dcea", clouds: 0.75, stars: 0, aurora: 0, moon: 0, haze: "#cfe9f2", hazeFrom: 30, hazeTo: 150 },
  dusk: { key: "#ffc08a", power: 4, from: [-0.78, 0.55, -0.12], sky: "#b8b0f6", ground: "#8a666e", fill: 1.5, shine: 0.55, edge: "#ffc79a", edgePower: 1, top: "#4b4a9e", mid: "#c9719f", horizon: "#ffc182", low: "#d98a86", clouds: 0.8, stars: 0.25, aurora: 0, moon: 0, haze: "#f0a58c", hazeFrom: 28, hazeTo: 130 },
  night: { key: "#b4c6ff", power: 2.2, from: [-0.55, 0.85, -0.2], sky: "#6d80d8", ground: "#5a3a62", fill: 1.15, shine: 0.6, edge: "#a9c4ff", edgePower: 1.3, top: "#0c1238", mid: "#26306e", horizon: "#6a5aa8", low: "#241f4a", clouds: 0.3, stars: 1, aurora: 0, moon: 1, haze: "#4a4488", hazeFrom: 24, hazeTo: 100 },
  indoor: { key: "#fff0dc", power: 2.9, from: [-0.5, 1, 0.05], sky: "#e6e4f6", ground: "#8a7470", fill: 1.05, shine: 0.55, edge: "#ffd9b0", edgePower: 0.7, top: "#4a3540", mid: "#5d4048", horizon: "#74505a", low: "#3a2630", clouds: 0, stars: 0, aurora: 0, moon: 0 },
  space: { key: "#fff1df", power: 3.3, from: [-0.6, 0.85, 0.05], sky: "#aab6f4", ground: "#5a4a78", fill: 1.25, shine: 0.6, edge: "#9fc0ff", edgePower: 1.2, top: "#070a20", mid: "#141a44", horizon: "#2a2460", low: "#0a0c26", clouds: 0, stars: 1, aurora: 0.35, moon: 0 },
  party: { key: "#ffe6d0", power: 3, from: [-0.5, 0.95, 0.05], sky: "#d4b8f4", ground: "#7a4a70", fill: 1.4, shine: 0.65, edge: "#ff9fe0", edgePower: 1.2, top: "#2b1450", mid: "#5c2a86", horizon: "#b04a9c", low: "#3a1a58", clouds: 0, stars: 0.6, aurora: 0.6, moon: 0 },
};

// The shadows of three.js are dotted when they are soft. Nine samples in a tent are smooth and stand still.
{
  const at = "shadowmap_pars_fragment" as const, old = THREE.ShaderChunk[at];
  THREE.ShaderChunk[at] = old.replace(/float phi = interleavedGradientNoise[\s\S]*?\) \* 0\.2;/, `vec3 sc = shadowCoord.xyz; vec2 e = radius * 1.15; shadow = 0.;
    for (int sx = -1; sx <= 1; sx++) for (int sy = -1; sy <= 1; sy++) shadow += texture(shadowMap, vec3(sc.xy + vec2(float(sx), float(sy)) * e, sc.z)) * float((2 - abs(sx)) * (2 - abs(sy)));
    shadow /= 16.;`);
}

/**
 * The light of a scene: one key light with soft shadows that stand still when the view moves, soft light from sky and
 * floor, an edge of light around characters (see `rim`), and reflections in the colours of the sky.
 */
export class Rig {
  readonly key = new THREE.DirectionalLight();
  readonly fill = new THREE.HemisphereLight();
  /** A little light from the other side, so that nothing is flat in the shadow. */
  readonly back = new THREE.DirectionalLight();
  look: Look;
  private scene: THREE.Scene; private renderer: THREE.WebGLRenderer;
  private env: THREE.WebGLRenderTarget | null = null;
  private reflected?: Look;
  // Three restores uploaded textures, but only we know how to repaint this generated sky.
  private release = () => {
    this.env?.dispose(); this.env = null; this.scene.environment = null;
  };
  private restore = () => { if (this.reflected) this.reflect(this.reflected); };
  private reach = 0; private way = new THREE.Vector3(); private x = new THREE.Vector3(); private y = new THREE.Vector3(); private at = new THREE.Vector3(); private tint = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, look: Look = LOOKS.day, reach = 16) {
    this.renderer = renderer; this.scene = scene; this.look = look;
    const s = this.key.shadow; s.bias = -0.00023; s.radius = 1.3;
    scene.add(this.key, this.key.target, this.fill, this.back);
    if (!software) {
      renderer.domElement.addEventListener("webglcontextlost", this.release);
      renderer.domElement.addEventListener("webglcontextrestored", this.restore);
    }
    this.set(look); this.quality(0); this.follow(0, 0, 0, reach);
  }
  /** Another light. Give `false` to keep the reflections, for light that changes all the time. */
  set(look: Look, reflections = true): void {
    this.look = look;
    this.key.color.set(look.key); this.key.intensity = look.power;
    this.fill.color.set(look.sky); this.fill.groundColor.set(look.ground); this.fill.intensity = look.fill * (software ? 1.5 : 1);
    this.way.set(...look.from).normalize();
    this.back.color.set(look.edge); this.back.intensity = look.edgePower * (software ? 0.35 : 0.5);
    this.back.position.set(-this.way.x, software ? 0.45 : 0.3, -this.way.z || -0.6).multiplyScalar(10);
    edgeLight.from.value.set(-this.way.x * 0.7, 0.75, -Math.abs(this.way.z) - 0.5).normalize();
    edgeLight.color.value.set(look.edge).multiplyScalar(look.edgePower);
    // Half from the key light and half from the sky, against a sunny day.
    airLight.value.set(look.key).multiplyScalar(look.power * 0.17).add(this.tint.set(look.sky).multiplyScalar(look.fill * 0.34)); const most = Math.max(airLight.value.r, airLight.value.g, airLight.value.b); if (most > 1) airLight.value.multiplyScalar(1 / most);
    this.y.set(0, 1, 0); this.x.crossVectors(this.y, this.way).normalize(); this.y.crossVectors(this.way, this.x).normalize();
    if (look.haze) { const f = this.scene.fog as THREE.Fog | null; if (f instanceof THREE.Fog) { f.color.set(look.haze); f.near = look.hazeFrom ?? 30; f.far = look.hazeTo ?? 150; } else this.scene.fog = new THREE.Fog(look.haze, look.hazeFrom ?? 30, look.hazeTo ?? 150); } else this.scene.fog = null;
    if (reflections && !software) {
      // Some games animate this same Look in place but update reflections less often.
      this.reflected = { ...look, from: [...look.from] };
      if (!this.renderer.getContext().isContextLost()) this.reflect(this.reflected);
    }
    this.scene.environmentIntensity = look.shine;
  }
  /** 0 is sharp and soft, 1 half as many points, 2 no shadows. Draw round spots under everybody then. */
  quality(q: number): void {
    const k = this.key, size = q ? 1024 : 2048;
    k.castShadow = !software && q < 2;
    if (k.shadow.mapSize.x !== size) { k.shadow.mapSize.setScalar(size); k.shadow.map?.dispose(); k.shadow.map = null; }
  }
  /** Lets go of the shadows while nobody sees them. The next picture makes them again. */
  rest(): void { const s = this.key.shadow; s.map?.dispose(); s.map = null; }
  /** Shadows around this place, over `reach` metres to each side. Call it every frame. */
  follow(x: number, y: number, z: number, reach = this.reach): void {
    const c = this.key.shadow.camera, a = this.at.set(x, y, z);
    if (reach !== this.reach) { this.reach = reach; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = reach * 5; c.updateProjectionMatrix(); }
    // Move in whole points of the shadow, otherwise its edges crawl.
    const step = (reach * 2) / this.key.shadow.mapSize.x, u = a.dot(this.x), v = a.dot(this.y);
    // About one shadow texel keeps feet planted, even when the camera comes close.
    this.key.shadow.normalBias = THREE.MathUtils.clamp(step * 1.15, 0.012, 0.04);
    a.addScaledVector(this.x, Math.round(u / step) * step - u).addScaledVector(this.y, Math.round(v / step) * step - v);
    this.key.target.position.copy(a); this.key.position.copy(a).addScaledVector(this.way, reach * 2.4);
    this.key.target.updateMatrixWorld();
  }
  /** Which way the key light comes from. */
  get from(): THREE.Vector3 { return this.way; }

  private reflect(l: Look): void {
    const scene = new THREE.Scene(), box = new THREE.SphereGeometry(10, 32, 20), c = (v: string) => ({ value: new THREE.Color(v) });
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: {
      top: c(l.top), mid: c(l.mid), horizon: c(l.horizon), low: c(l.ground), sun: c(l.key), way: { value: new THREE.Vector3(...l.from).normalize() },
      noise: noiseUniform, time: { value: 0 }, more: { value: new THREE.Vector4(l.clouds, 0, 0, l.moon) }, edge: { value: new THREE.Color(l.edge).multiplyScalar(l.edgePower) },
    },
      vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 d; uniform vec3 low, edge; ${SKY_LIGHT}
      void main() {
        vec3 n = normalize(d); float s = max(0., dot(n, way));
        vec3 c = cloudLayer(daylight(n, s), n, s);
        vec3 bounce = low * (.3 - .48 * n.y) + horizon * .035;
        c = mix(bounce, c, smoothstep(-.10, .05, n.y));
        // A small hot key and a long, soft strip catch differently on glass and brushed metal.
        c += sun * (smoothstep(.967, .991, s) * 10. + smoothstep(.66, 1., s) * 1.6);
        float side = dot(n, normalize(vec3(-way.x, .38, -way.z)));
        float strip = smoothstep(.61, .83, side) * (1. - smoothstep(.06, .20, abs(n.y - .46)));
        c += (edge * 1.4 + horizon * .58) * strip;
        c += mix(vec3(1.), horizon, .45) * .9 * smoothstep(.56, .94, side) * smoothstep(-.06, .25, n.y);
        gl_FragColor = vec4(c, 1.);
      }` });
    scene.add(new THREE.Mesh(box, mat));
    const p = new THREE.PMREMGenerator(this.renderer), old = this.env;
    this.env = p.fromScene(scene, 0.02); this.scene.environment = this.env.texture;
    p.dispose(); box.dispose(); mat.dispose(); old?.dispose();
  }
  dispose(): void {
    this.renderer.domElement.removeEventListener("webglcontextlost", this.release);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.restore);
    this.scene.remove(this.key, this.key.target, this.fill, this.back);
    this.key.dispose(); this.release(); this.scene.fog = null;
  }
}

const quad = new THREE.PlaneGeometry(2, 2);
export interface Lamp { x: number; y: number; z: number; color: THREE.ColorRepresentation; /** Size of the glow in the air. */ size?: number; /** Radius of the light on the floor, 0 for none. */ pool?: number; /** Height of that floor. */ floor?: number; power?: number; /** 0..1, how unsteady it burns. */ flicker?: number }
/**
 * Many lamps for the price of two: a glow in the air, and a pool of light that makes the floor below brighter in its own colours.
 * It is not real light, so nothing gets a shadow from it. Give one or two lamps close to players a real `PointLight` too.
 */
export class Lamps {
  readonly obj = new THREE.Group();
  private at: THREE.InstancedBufferAttribute; private tint: THREE.InstancedBufferAttribute; private more: THREE.InstancedBufferAttribute;
  private geo = new THREE.InstancedBufferGeometry(); private n = 0; private c = new THREE.Color();
  constructor(max = 64) {
    const g = this.geo; g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); g.instanceCount = 0;
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.more = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    g.setAttribute("at", this.at); g.setAttribute("tint", this.tint); g.setAttribute("more", this.more);
    const LIFE = "attribute vec4 at, tint; attribute vec2 more; uniform float time; varying vec2 p; varying vec3 c; float life() { float s = at.x * 7.1 + at.z * 3.3; return 1. - tint.a * (.5 + .5 * sin(time * 11. + s) * sin(time * 7.3 + s * 1.7)); }";
    const pool = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: clock }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      defines: software ? { SOFT: 1 } : {},
      vertexShader: `${LIFE} varying vec3 glint;
        void main() {
          p = position.xy; c = tint.rgb * life();
          vec3 floorAt = vec3(at.x, more.y + .03, at.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(floorAt + vec3(p.x, 0., -p.y) * more.x, 1.);
          #ifndef SOFT
          // Project the bulb mirrored below the floor onto the pool. Do this at the four corners only.
          vec3 eye = cameraPosition - floorAt;
          float height = max(0., at.y - floorAt.y);
          vec2 dir = length(eye.xz) > .001 ? normalize(eye.xz) : vec2(0., 1.);
          vec2 mirror = eye.xz * (height / max(.01, height + eye.y));
          vec2 d = vec2(p.x, -p.y) - mirror / max(.01, more.x);
          glint = vec3(dot(d, vec2(dir.y, -dir.x)) * 10., dot(d, dir) * 4., step(.01, min(min(eye.y, height), at.w)));
          #endif
        }`,
      fragmentShader: `varying vec2 p; varying vec3 c, glint;
        void main() {
          float r = dot(p, p); if (r > 1.) discard;
          float k = (1. - r) * (1. - r) / (1. + r * 7.);
          #ifndef SOFT
          float falloff = 1. / (1. + dot(glint.xy, glint.xy));
          k += .55 * glint.z * (1. - r) * falloff * falloff;
          #endif
          gl_FragColor = vec4(c * k * ${software ? "2." : "5."}, 1.);
        }` });
    const glow = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: clock }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `${LIFE} void main() { p = position.xy; c = tint.rgb * life(); vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += p * at.w; gl_Position = projectionMatrix * m; m.z = min(-.3, m.z + at.w * .8); vec4 f = projectionMatrix * m; gl_Position.z = f.z / f.w * gl_Position.w; }`,
      fragmentShader: "varying vec2 p; varying vec3 c; void main() { float r = length(p), k = pow(max(0., 1. - r), 2.6); gl_FragColor = vec4(c * k * .55, 1.); }" });
    const a = new THREE.Mesh(g, pool), b = new THREE.Mesh(g, glow); a.frustumCulled = b.frustumCulled = false; a.renderOrder = 1; b.renderOrder = 6;
    this.obj.add(a, b);
  }
  /** Returns the number of the lamp, for `set`. */
  add(l: Lamp): number { const i = this.n++; if (i >= this.at.count) throw new Error("Too many lamps"); this.set(i, l); this.geo.instanceCount = this.n; return i; }
  set(i: number, l: Lamp): void {
    const c = this.c.set(l.color), p = l.power ?? 1;
    this.at.setXYZW(i, l.x, l.y, l.z, l.size ?? 1); this.tint.setXYZW(i, c.r * p, c.g * p, c.b * p, l.flicker ?? 0); this.more.setXY(i, l.pool ?? 3, l.floor ?? 0);
    this.at.needsUpdate = this.tint.needsUpdate = this.more.needsUpdate = true;
  }
  dispose(): void { this.obj.removeFromParent(); this.geo.dispose(); for (const m of this.obj.children as THREE.Mesh[]) (m.material as THREE.Material).dispose(); }
}
