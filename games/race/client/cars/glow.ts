import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, noiseUniform } from "../../../../core/client/shade.ts";

// Light in the air and on the road: lamps, trails, wind, flames behind a car, and the dark spot below it. Two draw calls for all of it.
//
// Say every frame what is there, and then `draw`. It is gone in the next frame, unless you say it again.

const AIR = software ? 420 : 1100, ROAD = 192, SIZE = 16;
const DOT = 0, LINE = 1, JET = 2, SPIKE = 3, POP = 4;

class Pool {
  readonly mesh: THREE.Mesh; n = 0; readonly data: Float32Array; private buf: THREE.InstancedInterleavedBuffer; private geo = new THREE.InstancedBufferGeometry(); private most: number;
  constructor(most: number, material: THREE.ShaderMaterial, order: number) {
    this.most = most; const quad = new THREE.PlaneGeometry(2, 2), g = this.geo; g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); g.instanceCount = 0;
    this.data = new Float32Array(most * SIZE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, SIZE); this.buf.setUsage(THREE.DynamicDrawUsage);
    (["at", "tint", "one", "two"] as const).forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
  }
  add(...v: number[]): void { if (this.n < this.most) this.data.set(v, this.n++ * SIZE); }
  draw(): void { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * SIZE); this.buf.needsUpdate = true; } this.n = 0; }
}
const mixing = { transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

export class Glow {
  private c = new THREE.Color(); private memo = new Map<string, [number, number, number]>();
  private air = new Pool(AIR, new THREE.ShaderMaterial({ ...mixing, uniforms: { time: clock, noise: noiseUniform },
    // at: where, and what kind. tint: colour, and how much of what is behind it disappears. one: the other end and the width, or the size. two: how strong at both ends.
    vertexShader: `attribute vec4 at, tint, one, two; varying vec2 p; varying vec4 c, k; varying float kind;
      void main() { p = position.xy; c = tint; k = two; kind = at.w; vec4 m = viewMatrix * vec4(at.xyz, 1.);
        if (kind < .5 || kind > 3.5) { float co = cos(two.y), si = sin(two.y); m.xy += (kind > 3.5 ? mat2(co, si, -si, co) * p : p) * one.w; gl_Position = projectionMatrix * m; vec4 f = projectionMatrix * vec4(m.xy, min(-.3, m.z + one.w * .9), 1.); gl_Position.z = f.z / f.w * gl_Position.w; }
        else { vec4 e = viewMatrix * vec4(one.xyz, 1.); vec3 way = m.xyz - e.xyz; float l = length(way), t = p.x * .5 + .5; way = l > .0001 ? way / l : vec3(1., 0., 0.);
          vec3 q = mix(e.xyz, m.xyz, t), s = cross(way, normalize(-q)); float n = length(s); s = n > .02 ? s / n : vec3(0.);
          // Never thinner than a pixel, only fainter: thin lines that come and go hurt your eyes.
          float w = one.w * mix(two.z, 1., t), least = -q.z * .0011; k.w = min(1., w / max(least, .0001)); w = max(w, least);
          gl_Position = projectionMatrix * vec4(q + s * p.y * w, 1.); } }`,
    fragmentShader: `uniform float time; uniform sampler2D noise; varying vec2 p; varying vec4 c, k; varying float kind;
      void main() { float a, t = p.x * .5 + .5; vec3 l = c.rgb;
        if (kind < .5) { float r = length(p); a = pow(max(0., 1. - r), 2.4) * k.x; l = mix(l, vec3(max(l.r, max(l.g, l.b))), smoothstep(.45, 0., r) * .6); }
        else if (kind < 1.5) { float e = abs(p.y); a = smoothstep(1., .15, e) * mix(k.y, k.x, t) * k.w; }
        else if (kind < 2.5) { float e = abs(p.y), n = texture2D(noise, vec2(t * .5 + time * 2.6 + k.y, p.y * .16 + k.y)).r, body = smoothstep(1., 0., e / (.25 + .75 * t)) * smoothstep(0., .75, t + (n - .5) * .7); a = body * k.x; l = mix(l, vec3(max(l.r, max(l.g, l.b)) * 1.15), smoothstep(.45, .05, e) * smoothstep(.35, 1., t) * .85); }
        // A hot needle: white inside, then its colour, and a thin dark line around it. Then you see it on every ground.
        else if (kind < 3.5) { float e = abs(p.y) / (.12 + .88 * smoothstep(0., .8, t) * smoothstep(1.02, .86, t)); a = smoothstep(1., .82, e) * smoothstep(0., .12, t) * k.x; l = mix(mix(vec3(max(l.r, max(l.g, l.b)) * 1.5), l * 1.5, smoothstep(.2, .42, e)), l * .1, smoothstep(.66, .8, e)); }
        // The star of a new stage: four long points and four short ones.
        else { float r = length(p), f = abs(fract((atan(p.y, p.x) / 6.2832) * 4.) - .5) * 2., g = abs(fract((atan(p.y, p.x) / 6.2832) * 4. + .5) - .5) * 2., far = max(.2 + .8 * pow(f, 5.), .2 + .38 * pow(g, 4.)), e = r / far; a = smoothstep(1., .86, e) * k.x; l = mix(mix(vec3(max(l.r, max(l.g, l.b)) * 1.6), l * 1.4, smoothstep(.3, .55, e)), l * .12, smoothstep(.74, .86, e)); }
        ${software ? "if (kind < 2.5) a *= .6;" : ""} gl_FragColor = vec4(l * a, a * c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }), 6);
  private road = new Pool(ROAD, new THREE.ShaderMaterial({ ...mixing, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    // A bit closer to the eye than it is, or a road that bends cuts it off.
    // one: half of its length, as a direction over the road, and the shape. two: half of its width, and how strong.
    vertexShader: "attribute vec4 at, tint, one, two; varying vec2 p; varying vec4 c; varying float kind, k; void main() { p = position.xy; c = tint; kind = at.w; k = two.w; vec4 m = viewMatrix * vec4(at.xyz + one.xyz * p.x + two.xyz * p.y, 1.); m.xyz *= 1. - (kind > .5 ? .34 : .12) / max(1., length(m.xyz)); gl_Position = projectionMatrix * m; }",
    fragmentShader: `varying vec2 p; varying vec4 c; varying float kind, k;
      void main() { float a; if (kind < .5) { vec2 q = max(abs(p) - vec2(.42, .3), 0.) / vec2(.58, .7); a = 1. - smoothstep(0., 1., length(q)); a *= a; }
        // A ring of light around a car, with nothing in the middle, so that the car stands in its own dark spot.
        else if (kind > 1.5) { vec2 q = p * p * p * p; float d = sqrt(sqrt(q.x + q.y)); a = smoothstep(.42, .66, d) * smoothstep(1., .62, d); a *= a * 1.35; }
        else { float t = p.x * .5 + .5, w = .22 + .78 * t; a = smoothstep(1., 0., abs(p.y) / w) * smoothstep(0., .16, t) * pow(max(0., 1. - t), 1.4) * 1.9; }
        a *= k; ${software ? "a *= mix(.45, 1., c.a);" : ""} gl_FragColor = vec4(c.rgb * a, a * c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }), 1);
  constructor(scene: THREE.Object3D) { scene.add(this.road.mesh, this.air.mesh); }

  private rgb(color: string): [number, number, number] { let v = this.memo.get(color); if (!v) { this.c.set(color); this.memo.set(color, (v = [this.c.r, this.c.g, this.c.b])); } return v; }
  /** A lamp in the air. */
  dot(x: number, y: number, z: number, size: number, color: string, power = 1): void { const [r, g, b] = this.rgb(color); this.air.add(x, y, z, DOT, r, g, b, 0, 0, 0, 0, size, power, 0, 0, 0); }
  /** A line of light. `a0` is how strong it is at its head and `a1` at its tail, and `thin` how wide the tail is next to the head. `hide` 1 makes it paint instead of light. */
  line(x: number, y: number, z: number, x1: number, y1: number, z1: number, width: number, color: string, a0: number, a1 = 0, thin = 1, hide = 0): void { const [r, g, b] = this.rgb(color); this.air.add(x, y, z, LINE, r, g, b, hide, x1, y1, z1, width, a0, a1, thin, 0); }
  /** A flame that starts at the first place. */
  jet(x: number, y: number, z: number, x1: number, y1: number, z1: number, width: number, color: string, power: number, seed: number): void { const [r, g, b] = this.rgb(color); this.air.add(x, y, z, JET, r, g, b, 0, x1, y1, z1, width, power, seed, 1, 0); }
  /** A solid spark, from its head to its tail. */
  spike(x: number, y: number, z: number, x1: number, y1: number, z1: number, width: number, color: string): void { const [r, g, b] = this.rgb(color); this.air.add(x, y, z, SPIKE, r, g, b, 1, x1, y1, z1, width, 1, 0, 1, 0); }
  /** A star with eight points that is there for a moment. */
  pop(x: number, y: number, z: number, size: number, color: string, power: number, turn: number): void { const [r, g, b] = this.rgb(color); this.air.add(x, y, z, POP, r, g, b, 1, 0, 0, 0, size, power, turn, 0, 0); }
  /** Light on the road, or with `dark` a shadow. `f` is half its length along the road, and `s` half its width. */
  spot(x: number, y: number, z: number, f: THREE.Vector3, s: THREE.Vector3, color: string, power: number, dark = 0, shape: "spot" | "beam" | "ring" = "spot"): void { const [r, g, b] = this.rgb(color); this.road.add(x, y, z, shape === "ring" ? 2 : shape === "beam" ? 1 : 0, r, g, b, dark, f.x, f.y, f.z, 0, s.x, s.y, s.z, power); }
  draw(): void { this.air.draw(); this.road.draw(); }
}
