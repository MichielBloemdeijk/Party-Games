import * as THREE from "three";
import { SHARED } from "./look.ts";

/** How things burst in a skin that is under water: no fire and no smoke, but foam, steam and bubbles. Only the first moment is warm. */
export const FOAM = new THREE.Color("#9fe9ee");

/** Sparks are bubbles. */
export const BEADS = `varying vec3 c; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard; float a = smoothstep(1., .8, r);
  gl_FragColor = vec4((c * (.16 + .75 * pow(r, 4.)) + (c * .5 + .3) * smoothstep(.36, .08, length(p - vec2(-.32, -.36))) * min(1., c.g * 2.)) * a, 1.); }`;

/** The cards of effects.ts. Kinds: 0 a flash, 1 a ball of foam that falls apart, 2 a shield that is hit, 3 a jump, 4 a puff of steam. */
export const cards = (dry: string): string => dry.replace("if (k.y < .5) {", `if (k.y < .5) {
            float g = r - (.15 + .75 * sqrt(f)), ray = pow(n4(vec2(a * .8 + k.z, k.z)).b, 2.); vec3 warm = mix(c.rgb, vec3(1., .72, .42), smoothstep(.4, .0, f) * .8);
            o = (mix(warm, vec3(1., .98, .93), exp(-r * 6.)) * (exp(-r * (6. + 9. * f)) * 2. + ray * exp(-r * 4.) * .5) + vec3(.35, .85, .9) * exp(-g * g * 260.) * .2) * (1. - f) * (1. - f) * 1.5; }
          else if (k.y < 1.5 || k.y > 3.5) {
            float puff = step(3.5, k.y); vec2 q = p * .3 / (.4 + f) + k.z; q.y -= f * .06; vec4 m = n4(q + n4(q * 2.).rg * .16), h = n4(q * 2.6 + k.z);
            float edge = mix(.4 + .55 * (1. - (1. - f) * (1. - f)), .45 + .4 * f, puff), body = smoothstep(edge, edge - .3, r + (m.r - .5) * (.7 + .5 * f)) * smoothstep(f * 1.25 - .5, f * 1.25 - .12, m.g * .6 + h.r * .5);
            float top = clamp(.55 + .5 * p.y + (m.r - .5) * 1.1, 0., 1.); vec3 wet = mix(vec3(.02, .17, .23), vec3(.62, .9, .9), top * (.35 + .65 * h.b)) * (1. - .45 * puff);
            dark = body * smoothstep(1., .55, f) * mix(.86, .42, puff); o = wet * dark + vec3(1.5, .62, .2) * exp(-r * r * 9.) * pow(max(0., 1. - f * 4.5), 2.) * (1. - puff); }
          else if (k.y < .5) {`);

/** The front of a burst: a wall of foam that rolls over the map. */
export const SURGE = `varying vec2 p; varying vec4 k; varying float age; ${SHARED}
        void main() {
          float s = k.z * 13.7; vec2 c = vec2(p.x * 2., (p.y - .5) * 2.); float back = k.w;
          vec4 a = n4(c * .16 + vec2(s, s * .37 - t * mix(.16, .05, back))), b = n4(c * .42 + vec2(-s, t * -.12)); float n = a.r * .7 + b.g * .4, d = length(c), v = smoothstep(1., .3, d + (.55 - n) * .95) * smoothstep(1., .8, d);
          float al = v * k.y * smoothstep(0., .18, age) * smoothstep(1., .5, age) * mix(.86, .6, back), top = clamp(.45 + .45 * c.y + (n - .55) * 1.6, 0., 1.);
          vec3 col = mix(vec3(.012, .11, .16), mix(vec3(.6, .92, .92), vec3(.16, .46, .5), back), top * (.3 + .8 * b.b)); col += vec3(.5, .8, .8) * smoothstep(.62, .85, b.b) * top * (1. - back) * .5;
          // Where it touches the ground it is still hot.
          col += vec3(1., .34, .08) * smoothstep(-.1, -.8, c.y) * (1. - back) * .3;
          gl_FragColor = vec4(col * al, al);
        }`;
