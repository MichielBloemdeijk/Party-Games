import * as THREE from "three";
import { software } from "./device.ts";
import { clock } from "./shade.ts";

const MAX = 160, RING = 0, LINE = 1, SPOT = 2;
interface MarkLook {
  /** Width of the line in metres. */ width?: number;
  /** 0..1, how strong. */ alpha?: number;
  /** Height of the floor there. */ y?: number;
  /** 0..1: near 1 it gets wider and beats, for the last moment before something happens. */ urgent?: number;
}
/**
 * Marks on the floor that you can always read: the ring below yourself, aim lines, and places where something is going to land.
 * Grass, puddles and pools of light never cover them, but characters stand in front of them. All together one draw call.
 *
 *     const marks = new Marks(scene);
 *     // every frame, for as long as it has to be there, and `draw` once at the end:
 *     marks.ring(x, z, 0.7, "#ffffff");
 *     marks.line(x, z, toX, toZ, "#ff4d4d", { urgent: 1 - timeLeft / 0.5 });
 *     marks.spot(x, z, 2, "#ff4d4d", 1 - timeLeft / 1.5);
 *     marks.draw();
 */
export class Marks {
  private data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * 12), 12);
  private geo = new THREE.InstancedBufferGeometry(); private mesh: THREE.Mesh; private n = 0; private c = new THREE.Color();
  constructor(scene: THREE.Object3D) {
    const g = this.geo, quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); g.instanceCount = 0; this.data.setUsage(THREE.DynamicDrawUsage);
    (["at", "tint", "look"] as const).forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, uniforms: { time: clock }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      // at: middle and kind. tint: colour and strength. look: half length and turn, or radius, half width, urgent or how full.
      vertexShader: `attribute vec4 at, tint, look; varying vec2 p; varying vec4 c; varying vec4 k; varying float kind; uniform float time;
        void main() { kind = at.w; k = look; c = tint; float edge = look.z * 2.6 + .1; vec2 size = kind > .5 && kind < 1.5 ? vec2(look.x + edge, look.z * 2.4 + .1) : vec2(look.x + edge);
          p = position.xy * size; float s = sin(look.y), o = cos(look.y); vec4 m = viewMatrix * vec4(at.x + p.x * o - p.y * s, at.y + .03, at.z + p.x * s + p.y * o, 1.);
          gl_Position = projectionMatrix * m;
          // Judged as if it is half a metre closer by: in front of grass, and still behind who stands on it.
          m.xyz *= 1. - ${software ? ".12" : ".5"} / max(1., length(m.xyz)); vec4 f = projectionMatrix * m; gl_Position.z = f.z / f.w * gl_Position.w; }`,
      fragmentShader: `varying vec2 p; varying vec4 c; varying vec4 k; varying float kind; uniform float time;
        void main() { float w = k.z, a = 0., dark = 0.; vec3 l = c.rgb; float soft = fwidth(p.x) + fwidth(p.y), beat = kind > 1.5 ? 0. : k.w * (.5 + .5 * sin(time * 38.));
          if (kind < .5) { float d = abs(length(p) - k.x); w *= 1. + beat * .7; a = smoothstep(w + soft, w - soft, d); dark = smoothstep(w * 2.1 + .03 + soft, w, d) * .55; l *= 1. + beat; }
          else if (kind < 1.5) {
            // From -x to +x, with a head like an arrow, and bright pieces that run to where it goes.
            float along = p.x + k.x, len = k.x * 2.; w *= 1. + beat * .6 + k.w * .35; float head = w * 3.4, h = len - along, wide = h < head ? h * .62 : w; wide = min(wide, h < head ? head * .62 : w);
            float d = max(abs(p.y) - wide, max(-along, along - len)); a = smoothstep(soft, -soft, d); dark = smoothstep(.07 + w * .5 + soft, 0., d) * .55;
            float run = fract(along * .55 - time * (1.6 + k.w * 2.4)), piece = smoothstep(.45, .6, run) * smoothstep(1., .9, run); l *= .72 + piece * (.95 + k.w) + beat * .8; a *= .72 + .28 * piece; a *= smoothstep(0., .7, along); dark *= smoothstep(0., .7, along);
          } else {
            // A disc that fills up from the middle, for where something lands.
            float r = length(p), d = abs(r - k.x), full = k.w * k.x; a = smoothstep(w + soft, w - soft, d); dark = smoothstep(w * 2.1 + .03 + soft, w, d) * .5;
            float in_ = smoothstep(k.x + soft, k.x - soft, r), stripes = smoothstep(.44, .56, abs(fract((p.x + p.y) * .9 - time * .5) - .5) * 2.); a = max(a, in_ * (.1 + .12 * stripes + .3 * smoothstep(full + soft, full - soft, r)));
          }
          a *= c.a; dark = max(a, dark * c.a); if (dark < .004) discard;
          gl_FragColor = vec4(l * a, dark);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; scene.add(this.mesh);
  }
  private put(kind: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, alpha: number, a: number, b: number, width: number, last: number): void {
    if (this.n >= MAX) return;
    const d = this.data.array as Float32Array, o = this.n++ * 12, c = this.c.set(color);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = kind; d[o + 4] = c.r; d[o + 5] = c.g; d[o + 6] = c.b; d[o + 7] = alpha; d[o + 8] = a; d[o + 9] = b; d[o + 10] = width / 2; d[o + 11] = Math.max(0, Math.min(1, last));
  }
  ring(x: number, z: number, r: number, color: THREE.ColorRepresentation, o: MarkLook = {}): void { this.put(RING, x, o.y ?? 0, z, color, o.alpha ?? 0.95, r, 0, o.width ?? 0.11, o.urgent ?? 0); }
  /** An arrow from one place to another. */
  line(x: number, z: number, toX: number, toZ: number, color: THREE.ColorRepresentation, o: MarkLook = {}): void {
    const dx = toX - x, dz = toZ - z; this.put(LINE, (x + toX) / 2, o.y ?? 0, (z + toZ) / 2, color, o.alpha ?? 0.95, Math.hypot(dx, dz) / 2, Math.atan2(dz, dx), o.width ?? 0.2, o.urgent ?? 0);
  }
  /** Where something lands or goes off. `full` goes from 0 to 1 until it does. */
  spot(x: number, z: number, r: number, color: THREE.ColorRepresentation, full = 0, o: MarkLook = {}): void { this.put(SPOT, x, o.y ?? 0, z, color, o.alpha ?? 0.95, r, 0, o.width ?? 0.12, full); }
  /** Once a frame, when all marks are set. They are gone in the next one unless you set them again. */
  draw(): void {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.data.clearUpdateRanges(); this.data.addUpdateRange(0, this.n * 12); this.data.needsUpdate = true; }
    this.n = 0;
  }
  dispose(): void { this.mesh.removeFromParent(); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
