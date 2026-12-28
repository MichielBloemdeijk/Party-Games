import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { WORLD, WORLD_AT, patch } from "../../../core/client/shade.ts";

/** One texel for every lamp of the mountain that may burn at the same time. */
const MAX = 220;
const none = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };

/** What every material needs to know about the light. Shared, so that a new map reaches all of them at once. */
export const lamplight = {
  lampColor: { value: none() as THREE.Texture }, lampWay: { value: none() as THREE.Texture },
  /** Which blocks are rock: 1 is rock. Smooth between the blocks. */
  rockMap: { value: none() as THREE.Texture },
  mapSize: { value: new THREE.Vector2(1, 1) }, lampPower: { value: 1 },
  /** What is left of the cave: its middle, and how far it goes from there. Behind that it is dark. */
  cave: { value: new THREE.Vector4(0, 0, 1e4, 1e4) },
};
const HEAD = `${WORLD}
uniform sampler2D lampColor, lampWay, rockMap; uniform vec2 mapSize; uniform float lampPower; uniform vec4 cave;
/** The light that reaches this place, on something with this normal. Many lamps together do not get much brighter than two: in a fight you want to see who is who. */
vec3 lampAt(vec3 at, vec3 n, float wrap) {
  vec2 uv = (at.xz + n.xz * .32) / mapSize; vec3 c = texture2D(lampColor, uv).rgb; c /= 1. + max(0., max(c.r, max(c.g, c.b)) - 1.5) * .42; vec3 w = texture2D(lampWay, uv).rgb;
  vec2 way = w.xy / (w.z + .002); vec3 l = normalize(vec3(way.x, mix(.85, .22, smoothstep(.5, 1.5, at.y)), way.y));
  return c * max(0., (dot(n, l) + wrap) / (1. + wrap)) * lampPower * smoothstep(3.4, 1.2, at.y);
}`;
/** Makes a material take part in the light of the lamps. */
export function lampLit<M extends THREE.Material>(m: M, wrap = 0.25): M {
  return patch(m, {
    key: `lamps${wrap.toFixed(2)}`, uniforms: lamplight, head: HEAD, vertex: WORLD_AT,
    end: `vec3 wn_ = normalize((vec4(normal, 0.) * viewMatrix).xyz), li_ = lampAt(vAt, wn_, ${wrap.toFixed(2)}); outgoingLight += diffuseColor.rgb * li_;
      vec3 vv_ = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); vec2 uv_ = (vAt.xz + wn_.xz * .32) / mapSize; vec3 w_ = texture2D(lampWay, uv_).rgb; vec3 hl_ = normalize(normalize(vec3(w_.x / (w_.z + .002), .6, w_.y / (w_.z + .002))) + vv_);
      float g_ = 1. - roughnessFactor; outgoingLight += li_ * pow(max(0., dot(wn_, hl_)), mix(6., 70., g_)) * g_ * mix(vec3(.5), diffuseColor.rgb * 2., metalnessFactor) * 1.4;
      vec2 gone_ = abs(vAt.xz - cave.xy) - cave.zw; outgoingLight *= 1. - .9 * smoothstep(.6, 3.4, max(gone_.x, gone_.y));`,
  });
}

/**
 * The light of all lamps, gems and fires, drawn on a map of the mountain seen from above. Rock stops it, so it falls
 * into side tunnels and around pillars. Hundreds of lamps cost as much as a few, and no material counts them.
 */
export class LampMap {
  private target: THREE.WebGLRenderTarget | null = null;
  private scene = new THREE.Scene(); private camera = new THREE.Camera();
  private geo = new THREE.InstancedBufferGeometry();
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private way = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  private n = 0; private w = 0; private h = 0; private detail = 0;
  private rock: THREE.DataTexture | null = null;
  private haze: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The light that hangs in the dusty air. Put it in the scene. */
  readonly air = new THREE.Group();

  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2), g = this.geo;
    g.index = quad.index; g.setAttribute("position", quad.getAttribute("position"));
    for (const [k, a] of [["at", this.at], ["tint", this.tint], ["way", this.way]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { rockMap: lamplight.rockMap, mapSize: lamplight.mapSize },
      vertexShader: "in vec4 at, tint; in vec2 way; uniform vec2 mapSize; out vec2 p; flat out vec4 a, c; flat out vec2 d; void main() { p = at.xy + position.xy * at.z; a = at; c = tint; d = way; gl_Position = vec4(p / mapSize * 2. - 1., 0., 1.); }",
      fragmentShader: `precision highp float; in vec2 p; flat in vec4 a, c; flat in vec2 d; uniform sampler2D rockMap; uniform vec2 mapSize; layout(location = 0) out vec4 one; layout(location = 1) out vec4 two;
        void main() {
          vec2 to = a.xy - p; float l = length(to), k = l / a.z; if (k > 1.) discard;
          float rock = 0.; for (int i = 0; i < 12; i++) rock += smoothstep(.42, .62, texture(rockMap, mix(p, a.xy, (float(i) + .5) / 12.) / mapSize).r);
          float f = 1. - k * k; f = f * f / (1. + 5. * k * k) * exp(-rock / 12. * l * 1.9);
          // A lamp on a helmet shines forward, and a little around.
          if (c.a > 0.) f *= mix(1. - c.a, 1., smoothstep(.15, .92, dot(-to / max(l, .001), d)) + smoothstep(.9, .1, l) * .6);
          vec3 v = c.rgb * f; float s = max(v.r, max(v.g, v.b)); one = vec4(v, 1.); two = vec4(to / max(l, .35) * s, s, 1.);
        }`,
    }));
    m.frustumCulled = false; this.scene.add(m);
    this.haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { ...lamplight, much: { value: 0.1 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "varying vec2 u; void main() { vec4 w = modelMatrix * vec4(position, 1.); u = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying vec2 u; uniform sampler2D lampColor; uniform vec2 mapSize; uniform float much; void main() { gl_FragColor = vec4(min(texture2D(lampColor, u / mapSize).rgb, vec3(1.3)) * much * .6, 1.); }" }));
    this.haze.renderOrder = 5; this.haze.frustumCulled = false;
    this.air.add(this.haze); this.air.visible = !software;
  }
  /** Another mountain, or other blocks in it: 255 is rock. `detail` is how many texels a block gets. */
  setRock(rock: Uint8Array<ArrayBuffer>, w: number, h: number, detail: number): void {
    if (software) return;
    if (!this.rock || w !== this.w || h !== this.h) {
      this.rock?.dispose();
      const t = this.rock = new THREE.DataTexture(rock, w, h, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; lamplight.rockMap.value = t;
    } else this.rock.image.data = rock;
    this.rock.needsUpdate = true;
    if (w === this.w && h === this.h && detail === this.detail) return;
    this.w = w; this.h = h; this.detail = detail; this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(w * detail, h * detail, { count: 2, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    lamplight.lampColor.value = this.target.textures[0]; lamplight.lampWay.value = this.target.textures[1]; lamplight.mapSize.value.set(w, h);
    this.haze.position.set(w / 2, 0.75, h / 2); this.haze.scale.set(w, 1, h);
  }
  set dust(much: number) { this.haze.material.uniforms.much.value = much; }

  begin(): void { this.n = 0; }
  /** A lamp at x, z that reaches `r` blocks. With a `beam` (0..1) it mostly shines towards `angle`. */
  add(x: number, z: number, r: number, color: THREE.Color, power = 1, beam = 0, angle = 0): void {
    const i = this.n; if (i >= MAX || power <= 0) return; this.n++;
    this.at.setXYZW(i, x, z, r, 0); this.tint.setXYZW(i, color.r * power, color.g * power, color.b * power, beam);
    this.way.setXY(i, beam ? Math.cos(angle) : 0, beam ? Math.sin(angle) : 0);
  }
  draw(renderer: THREE.WebGLRenderer): void {
    if (software || !this.target) return;
    for (const [a, k] of [[this.at, 4], [this.tint, 4], [this.way, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; }
    this.geo.instanceCount = this.n;
    const before = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, clear = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0);
    renderer.setRenderTarget(this.target); renderer.clear(true, false, false); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before); renderer.shadowMap.autoUpdate = auto; renderer.setClearAlpha(clear);
  }
}
