import * as THREE from "three";

export type WipeStyle = "snow" | "cloth" | "drape";
// Everything in `p`: x from -1 to 1 times the aspect, y from -1 to 1. `k` goes from 0 (open) over 1 (closed) to 2 (open again).
const LOOK: Record<WipeStyle, string> = {
  // A gust full of flakes comes down over the picture, and falls out of it below.
  snow: `float n = noise(vec2(p.x * 2.2, k * 3.)) * .5 + noise(vec2(p.x * 7., 4. + k * 5.)) * .22, top = 1.7 - k * 3.4 + n, bottom = top + 3.4 - .4 * n;
    float a = smoothstep(top - .06, top + .3, p.y) * smoothstep(bottom + .06, bottom - .3, p.y); vec3 c = mix(vec3(.045, .065, .2), vec3(.1, .14, .36), noise(p * 1.6 + vec2(0., k * 4.)));
    for (int i = 0; i < 3; i++) { float s = 5. + float(i) * 4.; vec2 q = p * s + vec2(sin(k * 3. + float(i)) * 1.2, k * (16. - float(i) * 3.)), g = floor(q), f = fract(q) - .5; float h = hash(g + float(i) * 7.); c += vec3(.62, .7, .92) * smoothstep(.34 * h, .1 * h, length(f - (vec2(hash(g + 3.), hash(g + 9.)) - .5) * .5)) * step(.35, h); }`,
  // A patchwork quilt is pulled up over your head, and off again.
  cloth: `float wave = sin(p.x * 3.1 + k * 4.) * .07 + sin(p.x * 7.3 - k * 3.) * .03, top = -1.2 + k * 2.4 + wave, bottom = top - 2.4 - wave * .4;
    float a = step(p.y, top) * step(bottom, p.y); vec2 q = vec2(p.x, p.y - k * 1.2) * 2.4 + 40.; vec2 g = floor(q), f = fract(q); float h = hash(g);
    vec3 c = h < .2 ? vec3(.42, .1, .16) : h < .4 ? vec3(.1, .24, .4) : h < .6 ? vec3(.5, .3, .08) : h < .8 ? vec3(.12, .32, .27) : vec3(.36, .28, .4);
    float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)); if (mod(g.x + g.y, 2.) < 1.) c *= .82 + .3 * step(.5, fract((f.x + f.y) * 4.)); else c *= .85 + .25 * step(.24, length(fract(f * 3.) - .5));
    c *= .55 + .55 * smoothstep(0., .16, e); c = mix(c, vec3(.75, .68, .5), step(abs(e - .07), .012) * step(.4, fract((abs(f.x - .5) > abs(f.y - .5) ? f.y : f.x) * 9.)));
    float hem = min(top - p.y, p.y - bottom); c = mix(vec3(.5, .13, .18), c, smoothstep(.075, .085, hem)); c *= .72 + .28 * sin(p.x * 4. + p.y * 1.3 + k * 5.) ;`,
  // Red velvet from both sides, with gold along the edge.
  drape: `float open = k < 1. ? 1. - k : k - 1., x = abs(p.x), edge = open * (wide + .25) + sin(p.y * 2.4 + k * 6.) * .05 * open; float a = step(edge, x); float d = x - edge, fold = sin((d * 7. + sin(p.y * .9) * .3) * 3.1);
    vec3 c = mix(vec3(.13, .012, .035), vec3(.42, .05, .09), .5 + .5 * fold) * (.72 + .28 * p.y); float hem = smoothstep(.07, .06, abs(d - .09)); c = mix(c, vec3(.62, .42, .12) * (.7 + .3 * sin(p.y * 90.)), hem);`,
};
/** Covers the whole picture for a moment, so that the scene behind it can change. Never bright, and one draw call. */
export class Wipe {
  readonly obj: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(style: WipeStyle) {
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, wide: { value: 1.7 } },
      vertexShader: "varying vec2 u; void main() { u = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `varying vec2 u; uniform float k, wide; float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
        void main() { vec2 p = vec2(u.x * wide, u.y); ${LOOK[style]} if (a < .004) discard; gl_FragColor = vec4(c, a); }` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 999; this.obj.visible = false; this.obj.userData.free = () => { this.obj.geometry.dispose(); this.obj.material.dispose(); };
  }
  /** 0 is open, 1 is closed, 2 is open again. */
  set(k: number): void { this.obj.visible = k > 0 && k < 2; const u = this.obj.material.uniforms; u.k.value = k; u.wide.value = innerWidth / Math.max(1, innerHeight); }
}
