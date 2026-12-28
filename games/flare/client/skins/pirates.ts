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
  // Two layers of clouds, round on top with dark seams between them, and lit from the side of the sunset. In the gaps it is deep blue.
  ground: `float puff(vec2 p) { vec4 a = n4(p), b = n4(mat2(.8, .6, -.6, .8) * p * 2.8 + a.rg * .2); return a.r * .55 + a.g * .2 + (1. - b.b) * .3; }
    vec3 ground(vec2 p, vec2 slope, float r) {
      vec2 a = mat2(.83, -.56, .56, .83) * (p + slope * 15.) * .024 + t * vec2(.0011, .0005), b = mat2(.54, .84, -.84, .54) * (p + slope * 7.) * .037 + t * vec2(.002, .0008) + .37;
      vec3 col = mix(vec3(.006, .011, .042), vec3(.02, .02, .07), n4(a * .7 + .2).g);
      float n = puff(a), l = n - puff(a + vec2(.011, -.012)), k = smoothstep(.42, .66, n);
      col = mix(col, mix(vec3(.022, .02, .075), vec3(.105, .058, .135), clamp(.4 + l * 3.6, 0., 1.)), k);
      n = puff(b); l = n - puff(b + vec2(.012, .012)); k = smoothstep(.56, .72, n);
      col *= 1. - .3 * smoothstep(.5, .64, n) * (1. - k);
      col = mix(col, mix(vec3(.036, .027, .1), vec3(.2, .1, .165), clamp(.36 + l * 3.6, 0., 1.)), k * .85);
      return col * (1.05 - .3 * smoothstep(.2, 1.4, r));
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
