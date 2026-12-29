import * as THREE from "three";
import { colourTarget, software } from "../../../core/client/device.ts";
import { ADD, SHARED, clock, shared } from "./look.ts";
import { release } from "./models.ts";
import type { Skin } from "./skins/skin.ts";

const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < OCTAVES; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
float ridge(vec3 p) { float v = 0., k = .5; for (int i = 0; i < 5; i++) { float n = 1. - abs(noise(p) * 2. - 1.); v += k * n * n; p = p * 2.1 + 3.7; k *= .5; } return v; }`;

/**
 * Space all around the galaxy, made once. Everything in it follows from the direction you look in, in three dimensions, so there is no
 * place where the picture begins or ends, however the camera turns. Low above the map it glows, so that battles have something behind them.
 */
export class Sky {
  readonly obj = new THREE.Group();
  private readonly target: THREE.WebGLCubeRenderTarget;
  get background(): THREE.Texture { return this.target.texture; }
  release(): void { release(this.obj); this.target.dispose(); }
  dispose(): void {
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.paint);
    this.obj.removeFromParent(); this.release();
  }
  /** The cube is painted on the GPU. Its pixels disappear with the context, even on Low. */
  private paint = (): void => {
    const { renderer, skin, target } = this;
    const ball = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, toneMapped: false, uniforms: shared(), defines: { OCTAVES: software ? 4 : 7 },
      vertexShader: "varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: skin ? `varying vec3 way; ${SHARED} ${NOISE} ${skin.sky} void main() { gl_FragColor = vec4(max(sky(normalize(way)), 0.), 1.); }` : `varying vec3 way; ${NOISE}
        void main() {
          vec3 d = normalize(way), s = d + 5.3;
          vec3 warp = vec3(fbm(s * 1.5), fbm(s * 1.5 + 5.2), fbm(s * 1.5 + 9.7)) - .5, w2 = vec3(fbm(s * 3.1 + warp * 2.), fbm(s * 3.1 + warp * 2. + 8.3), 0.) - .5;
          // Two rivers of gas: one low around the galaxy, and one that stands up across the sky.
          float low = exp(-pow(d.y * 2.3 - .22 + warp.x * .9, 2.) * 2.2), high = exp(-pow(dot(d, normalize(vec3(.78, .3, -.55))) * 2.2 + warp.y * 1.3, 2.) * 2.), band = clamp(low * .8 + high * .75, 0., 1.);
          float gas = fbm(s * 2.1 + warp * 2.6), fine = ridge(s * 3.4 + warp * 1.6 + w2), wisp = ridge(s * 7. + w2 * 2.4), dust = smoothstep(.45, .7, fbm(s * 3.6 + warp * 3.2 + 20.)), hue = fbm(s * 1.15 + 31. + warp * 1.2);
          float body = smoothstep(.3, .78, gas), vein = pow(clamp(fine, 0., 1.), 2.6);
          vec3 teal = vec3(.02, .24, .34), blue = vec3(.05, .1, .42), rose = vec3(.52, .07, .3), ember = vec3(.85, .24, .06);
          vec3 c = mix(mix(blue, teal, smoothstep(.36, .5, hue)), mix(rose, ember, smoothstep(.6, .74, hue) * .8), smoothstep(.45, .6, hue));
          vec3 col = vec3(.004, .006, .017) + mix(blue, teal, smoothstep(.3, .7, gas)) * .035;
          col += c * body * (.1 + band) * .52;
          col += mix(c, vec3(1., .86, .74), .42) * vein * body * band * .75 + c * pow(clamp(wisp, 0., 1.), 4.) * body * band * .8;
          col += mix(c, vec3(1., .9, .8), .6) * pow(clamp(body * band * vein * 1.35, 0., 1.), 3.) * 2.4;
          // Dark dust in front, with an edge that catches the light.
          float edge = smoothstep(.0, .5, dust) * smoothstep(1., .5, dust); col *= 1. - dust * .82 * (.35 + .65 * band); col += c * edge * vein * band * .3;
          for (int k = 0; k < 4; k++) {
            float n = 80. + float(k) * 85.; vec3 q = d * n, i = floor(q); float h = hash(i + float(k) * 13. + 5.);
            if (h > .974 - band * .03) { float r = length(fract(q) - .5 - (vec3(hash(i + 1.), hash(i + 2.), hash(i + 4.)) - .5) * .5), t = hash(i + 3.); col += mix(vec3(.62, .74, 1.), vec3(1., .8, .6), t * t) * smoothstep(.22, 0., r) * (.14 + 1.7 * pow(hash(i + 9.), 5.)) * (1. - dust * .7 * band); }
          }
          gl_FragColor = vec4(max(col, 0.), 1.);
        }`,
    }));
    ball.frustumCulled = false;
    const scene = new THREE.Scene(), eye = new THREE.CubeCamera(0.1, 100, target); scene.add(ball); eye.update(renderer, scene);
    ball.geometry.dispose(); ball.material.dispose();
  };
  private stars: THREE.Points;
  constructor(private renderer: THREE.WebGLRenderer, private skin: Skin | null = null) {
    const size = software ? 256 : renderer.capabilities.maxTextureSize >= 8192 && matchMedia("(pointer: fine)").matches ? 1024 : 640;
    this.target = new THREE.WebGLCubeRenderTarget(size, { type: colourTarget, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    renderer.domElement.addEventListener("webglcontextrestored", this.paint);
    if (!renderer.getContext().isContextLost()) this.paint();

    // Loose stars between here and there, so that everything shifts when the camera moves.
    const count = software ? 160 : 700, at = new Float32Array(count * 3), tint = new Float32Array(count * 3), big = new Float32Array(count * 2), c = new THREE.Color();
    let n = 4711; const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.283, y = rnd() * 2 - 1, r = Math.sqrt(1 - y * y), far = 70 + 190 * rnd(); at.set([Math.cos(a) * r * far, y * far, Math.sin(a) * r * far], i * 3);
      c.setHSL(rnd() < 0.6 ? 0.6 : 0.09, 0.5 * rnd(), 0.75).toArray(tint, i * 3); big[i * 2] = 0.12 + 0.5 * rnd() ** 6; big[i * 2 + 1] = rnd() * 6.283;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(at, 3)); geo.setAttribute("tint", new THREE.BufferAttribute(tint, 3)); geo.setAttribute("size", new THREE.BufferAttribute(big, 2));
    this.stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      ...ADD, uniforms: { t: clock, k: this.k },
      vertexShader: "attribute vec3 tint; attribute vec2 size; uniform float t, k; varying vec4 c; void main() { vec4 m = modelViewMatrix * vec4(position, 1.); float s = size.x * k * 6. / -m.z; c = vec4(tint, min(1., s / 2.) * (.75 + .25 * sin(t * (1. + size.x) + size.y))); gl_PointSize = max(2., s); gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec4 c; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p), core = smoothstep(.22, 0., r), glow = exp(-r * 5.) * .5, ray = max(0., 1. - abs(p.x) * 16.) * max(0., 1. - abs(p.y)) + max(0., 1. - abs(p.y) * 16.) * max(0., 1. - abs(p.x)); gl_FragColor = vec4(c.rgb * (core + glow + ray * ray * .5) * smoothstep(1., .7, r) * 1.6, c.a); }",
    }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -8; if (!skin) this.obj.add(this.stars);
  }
  private k = { value: 1 };
  /** `height` is how many pixels the picture is high. */
  update(camera: THREE.PerspectiveCamera, height: number): void { this.k.value = height / Math.tan((camera.fov * Math.PI) / 360) / 12; }
}
