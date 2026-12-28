import { PROPELLERS, airship, clod, isle, post, volcano } from "./pirates-models.ts";
import { SHANTY } from "./pirates-music.ts";
import type { Skin } from "./skin.ts";

/** Sky pirates: wooden airships between floating islands, high above a sea of clouds at dusk. */
export const pirates: Skin = {
  name: "Sky pirates",
  ship: airship, engines: PROPELLERS, flame: 0.22,
  place: isle, hot: volcano, building: post, spot: clod,
  // The sun has just gone under, on one side. There it is gold and rose, and on the other side the night begins.
  sky: `vec3 sky(vec3 d) {
    float up = d.y, west = .5 + .5 * dot(normalize(d.xz + 1e-4), normalize(vec2(.55, -.83)));
    vec3 low = mix(vec3(.2, .1, .26), vec3(.95, .5, .3), west * west), high = mix(vec3(.02, .025, .1), vec3(.07, .06, .2), west), mid = mix(vec3(.09, .06, .21), vec3(.42, .16, .3), west);
    vec3 col = mix(mix(low, mid, smoothstep(-.02, .2, up)), high, smoothstep(.12, .62, up));
    col += vec3(1., .62, .3) * exp(-length(d - normalize(vec3(.55, .03, -.83))) * 5.) * .9;
    // Long clouds, lit from below.
    vec3 q = vec3(d.x, d.y * 4.2, d.z) * 2.3 + vec3(13.7, 4.1, 29.3); float n = fbm(q + fbm(q * 1.7) * .8), under = fbm(q + vec3(0., .16, 0.) + fbm(q * 1.7) * .8), c = smoothstep(.47, .68, n) * smoothstep(-.12, .1, up) * smoothstep(.95, .4, up);
    vec3 lit = mix(vec3(.12, .08, .24), mix(vec3(.4, .2, .4), vec3(1.15, .56, .4), west), clamp((n - under) * 5. + .42, 0., 1.));
    col = mix(col, lit * (.55 + .5 * west), c * .8);
    // The first stars.
    vec3 s = d * 95., i = floor(s); float h = hash(i + 5.); col += vec3(.8, .85, 1.) * step(.985, h) * smoothstep(.2, 0., length(fract(s) - .5)) * smoothstep(.2, .6, up) * (1. - c) * hash(i + 9.) * 1.2;
    // Below the edge of the world: the sea of clouds.
    return mix(col, mix(vec3(.05, .035, .11), vec3(.2, .1, .17), west) * (.7 + .6 * n), smoothstep(.0, -.16, up));
  }`,
  // A soft carpet of haze far below, and on it heaps of cloud: every cell holds one round puff, and where they touch they melt together.
  // They are lit from the side of the sunset, and in the gaps it is deep blue.
  ground: `vec3 heap(vec2 p) { vec2 i = floor(p), f = p - i; vec3 sum = vec3(0.); float all = 0.;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(x, y); float a = h1(dot(i + c, vec2(1.31, 7.17))), b = h1(a * 13.7 + .3); vec2 o = (f - c - vec2(a, b)) / (.55 + .5 * h1(a * 5.1 + b)); float h = 1. - dot(o, o), w = exp(h * 3.2); sum += vec3(o, h) * w; all += w; }
      return sum / all; }
    vec3 ground(vec2 p, vec2 slope, float r) {
      vec2 go = t * vec2(.03, .012), a = p + slope * 15. + go, b = p + slope * 7. + go * 1.8, sun = normalize(vec2(.55, -.83));
      vec4 far = n4(mat2(.83, -.56, .56, .83) * a * .017), wide = n4(mat2(.54, .84, -.84, .54) * b * .013 + .37), fine = n4(b * .06);
      vec3 col = mix(vec3(.008, .012, .046), vec3(.05, .032, .1), smoothstep(.3, .75, far.r));
      vec2 q = b + (fine.rg - .5) * 2.4; mat2 m = mat2(.6, .8, -.8, .6); vec3 big = heap(q * .3), small = heap(m * q * .78 + 5.3); small.xy = small.xy * m;
      float n = big.z * .6 + small.z * .26 + (wide.r - .5) * 2.6 + (fine.b - .4) * .35, k = smoothstep(-.1, .75, n), lit = clamp(.36 + dot(big.xy * .34 + small.xy * .15, sun) + .24 * n + (fine.g - .5) * .3, 0., 1.);
      col = mix(col, mix(vec3(.034, .026, .098), mix(vec3(.12, .07, .155), vec3(.27, .145, .2), lit), smoothstep(.1, .75, lit)), k * .88);
      return col * (1.02 - .3 * smoothstep(.2, 1.4, r));
    }`,
  // A maelstrom: arms of heavy cloud that run into a dark eye, with lightning deep inside.
  middle: `vec4 middle(vec2 p) {
      float r = length(p), turn = log(r + .1) * 2.7 + t * .16, s = sin(turn), c = cos(turn); vec2 q = mat2(c, s, -s, c) * p, w = q / (r + .3);
      vec4 a = n4(q * .33 + .3), b = n4(q * .8 + a.rg * .3 + .6);
      float u = w.x / (length(w) + .001), arm = 2. * u * u - 1., puffs = 1. - b.b, n = a.r * .34 + puffs * .5 + arm * .15 + .16, body = smoothstep(.36, .62, n), wall = smoothstep(.12, .45, r);
      // The side towards the sunset is lit, and so is the edge of every puff.
      float lit = .5 + .5 * dot(p / (r + .001), normalize(vec2(.55, -.83))), top = smoothstep(.5, .95, n);
      vec3 col = mix(vec3(.02, .018, .07), mix(vec3(.075, .06, .19), vec3(.27, .13, .22), lit), body);
      col = mix(col, mix(vec3(.2, .16, .4), vec3(.66, .36, .42), lit), top * .75) * (.22 + .72 * wall);
      col = mix(vec3(.002, .002, .012), col, smoothstep(.08, .26, r + (n - .5) * .12));
      float beat = floor(t * 6.), on = step(.86, h1(beat)) * step(.4, h1(floor(t * .7))); col += vec3(.5, .6, 1.) * on * exp(-length(p - (vec2(h1(beat + 3.), h1(beat + 7.)) - .5) * .9) * 5.) * (.35 + body);
      return vec4(col, smoothstep(.98, .72, r + (.55 - n) * .7));
    }`,
  light: { all: [0.3, 0.28, 0.42], key: [1.02, 0.86, 0.68] }, close: { seams: true, windows: false },
  music: SHANTY,
};
