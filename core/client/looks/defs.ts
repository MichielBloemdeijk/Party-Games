import type { LookId } from "../../shared/looks.ts";
import type { Finish } from "./screen.ts";
import type { Surface } from "./surface.ts";

export interface LookDef { surface: Surface; finish: Finish }

/**
 * How every look is drawn. Their names are in core/shared/looks.ts. The numbers in here are what makes it look like something, so change them while you compare on /looks.
 * All colours are light, not what a colour picker shows: 0.5 on the screen is about 0.21 here.
 */
export const LOOKS: Record<LookId, LookDef> = {
  haze: {
    surface: { pattern: "clay", code: `
      float lkRamp(float d) { return smoothstep(-0.45, 0.95, d); }
      void lkPaint(inout vec3 c, inout vec3 n) {
        vec3 t = lkTri(0.42), f = lkTri(1.7);
        n = lkBump(n, t.r * 0.5 + f.r * 0.05, 0.42);
        c = lkFull(c, 1.08) * (0.86 + 0.22 * t.g + 0.08 * f.b);
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        vec3 shade = c * mix(vec3(0.42, 0.36, 0.72), vec3(0.72, 0.62, 0.86), n.y * 0.5 + 0.5) * (0.35 + sky);
        vec3 lit = c * key * vec3(1.16, 0.98, 0.82) * 1.05;
        #ifdef HERO
          shade += c * 0.1; lit *= 1.1;
        #endif
        return shade + lit + glow * 1.4;
      }` },
    finish: { pattern: "clay", sky: true, soft: true, code: `
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb, p = place(uv), ray = normalize(p - eye); float d = min(deep(uv), 200.0), base = length(eye - focus); bool isAir = isSky(uv);
        vec3 hsky = sky / max(0.02, max(sky.r, max(sky.g, sky.b)));
        // Two colours: that of the sky, and one that glows from below, as if a town or a sunset is in the mist.
        vec3 cold = mix(hsky, vec3(0.42, 0.34, 1.0), 0.35) * mix(0.16, 0.62, smoothstep(0.02, 0.5, grey(sky))), warm = mix(vec3(1.0, 0.36, 0.34), vec3(1.0, 0.62, 0.38), smoothstep(0.02, 0.5, grey(sky))) * mix(0.5, 0.95, smoothstep(0.02, 0.5, grey(sky)));
        float up = eyes > 0.5 ? smoothstep(-0.25, 0.35, ray.y) : smoothstep(0.0, 1.0, uv.y);
        vec2 w = p.xz * 0.018 * min(1.0, 45.0 / d); float wisp = texture2D(tLook, w + vec2(time * 0.006, time * 0.0025)).r * 0.6 + texture2D(tLook, w * 2.3 - vec2(time * 0.009, 0.0)).r * 0.4;
        if (isAir) wisp = texture2D(tLook, uv * vec2(res.x / res.y, 1.0) * 0.6 + vec2(time * 0.006, 0.0)).r;
        vec3 mist = mix(warm, cold, clamp(up + (wisp - 0.5) * 0.9, 0.0, 1.0));
        float under = 1.0 - exp(-max(0.0, -p.y - 0.4 + (wisp - 0.5) * 3.0) * 0.17), away = 1.0 - exp(-max(0.0, d - base * 1.08) * (eyes > 0.5 ? 0.03 : 0.055)), side = smoothstep(9.0, 20.0, length(p.xz - focus.xz) + (wisp - 0.5) * 6.0) * 0.5;
        float k = isAir ? 1.0 : d > 190.0 ? 0.98 : clamp(max(under, away) + side * (1.0 - under), 0.0, 0.96);
        // A thin sheet that drifts over everything.
        k = max(k, smoothstep(0.5, 0.78, wisp) * 0.15);
        c = isAir ? air(uv, mist) : mix(c, mist, k);
        c += max(vec3(0.0), texture2D(tWide, uv).rgb - 0.35) * 0.35 + texture2D(tWide, uv).rgb * 0.06;
        return toScreen(full(tone(c * 1.12), 1.1) * vignette(uv, 0.22));
      }` },
  },
  torch: {
    surface: { pattern: "dirt", code: `
      float lkRamp(float d) { return smoothstep(-0.1, 0.9, d); }
      void lkPaint(inout vec3 c, inout vec3 n) {
        vec3 t = lkOne(0.23);
        #ifdef HERO
          c = lkFull(c, 1.1) * (0.92 + 0.1 * t.b);
        #else
          c = lkFull(c, 0.62) * mix(1.0, 0.5, t.r * 0.8) * mix(1.0, 0.7, t.g) * (0.75 + 0.4 * t.b);
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        float rim = pow(1.0 - saturate(n.y * 0.5 + 0.5), 1.5);
        vec3 r = c * (key * 0.85 + sky * vec3(0.75, 0.85, 1.0) * 0.8);
        #ifdef HERO
          r += c * 0.18;
        #else
          r *= 1.0 - rim * 0.5;
        #endif
        return r + glow * 2.0;
      }` },
    finish: { pattern: "clay", sky: true, soft: true, lines: 330, code: `
      vec3 look(vec2 uv) {
        // The picture bends a little, as through an old camera.
        vec2 q = uv - 0.5; uv = 0.5 + q * (1.0 + dot(q, q) * 0.045 - 0.012);
        float shift = 0.0016 * (1.0 + 6.0 * dot(q, q)); vec4 mid = texture2D(tColor, uv);
        vec3 c = vec3(texture2D(tColor, uv + vec2(shift, 0.0)).r, mid.g, texture2D(tColor, uv - vec2(shift, 0.0)).b), p = place(uv), ray = normalize(p - eye); float d = min(deep(uv), 120.0); bool isAir = isSky(uv);
        float torch, mist = texture2D(tLook, p.xz * 0.05 + time * vec2(0.012, 0.007)).r, dust = texture2D(tLook, uv * vec2(1.4, 0.8) + time * vec2(0.008, 0.004)).r;
        if (eyes > 0.5) { vec2 a = (uv - 0.5) * res / min(res.x, res.y); torch = smoothstep(0.62, 0.18, length(a)) * (1.7 / (1.0 + d * d * 0.018)) * (0.5 + 0.5 * smoothstep(0.5, 3.5, d)) + 0.14 / (1.0 + d * 0.2); }
        else {
          vec2 to = p.xz - me.xz; float l = length(to), turn = abs(atan(sin(atan(to.y, to.x) - me.w), cos(atan(to.y, to.x) - me.w)));
          float pool = smoothstep(3.6, 0.6, l), cone = eyes < -0.5 ? smoothstep(12.0, 2.0, l) : smoothstep(0.62, 0.36, turn + 0.25 / (l + 0.5)) * smoothstep(12.5, 3.0, l) * smoothstep(0.2, 1.1, l);
          torch = max(pool * 0.75, cone * 1.45) * step(-6.0, p.y);
        }
        torch *= 0.96 + 0.04 * sin(time * 23.0) * sin(time * 7.3);
        vec3 warm = vec3(1.25, 1.0, 0.66), dark = vec3(0.2, 0.27, 0.34);
        vec2 e = lines(uv, 1.0); float grime = max(e.x, e.y * 0.6);
        // What glows is still bright in the dark.
        float own = smoothstep(0.7, 1.6, max(c.r, max(c.g, c.b)));
        vec3 r = isAir ? air(uv, vec3(0.006, 0.009, 0.013)) * 0.8 : c * mix(dark, vec3(1.0), own) + c * warm * torch * 1.5;
        r *= 1.0 - grime * 0.6;
        // The beam itself, in the dust.
        r += vec3(0.2, 0.19, 0.12) * torch * (0.1 + 0.35 * dust * dust) * (eyes > 0.5 ? 0.35 : 0.42) + vec3(0.012, 0.018, 0.022) * mist;
        r += max(vec3(0.0), texture2D(tWide, uv).rgb - 0.55) * 0.5;
        r = tone(r * 1.25) * vignette(uv, 0.72);
        float grain = rnd(floor(uv * res) + fract(time) * 91.0) - 0.5;
        vec3 s = toScreen(r); s = mix(vec3(grey(s)), s, 0.94) + grain * 0.085;
        s += vec3(0.0, 0.012, 0.008) * (1.0 - grey(s));
        s = floor(s * 26.0 + 0.5 + (rnd(floor(uv * res)) - 0.5) * 0.7) / 26.0;
        return s * (0.965 + 0.035 * sin(uv.y * res.y * 3.14159));
      }` },
  },
  felt: {
    surface: { pattern: "cloth", code: `
      float lkRamp(float d) { return smoothstep(-0.2, 1.0, d) * 1.05; }
      float lkHash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23)) + lkSeed * 3.0) * 4375.5); }
      void lkPaint(inout vec3 c, inout vec3 n) {
        vec3 f = lkNear(7.0); float fine = lkS;
        #ifdef HERO
          vec3 k = lkTri(0.62); float h = k.r; n = lkBump(n, h * 0.055 + f.b * 0.02 / fine, 1.0);
          c = lkFull(c, 0.98) * (0.42 + 0.72 * h) + 0.012;
        #else
          // A quilt: every patch is cut from another cloth, and sewn on with thick thread.
          vec3 a = abs(vLkO); vec2 q = (a.y > max(a.x, a.z) ? vLkP.xz : a.x > a.z ? vLkP.zy : vLkP.xy) / (lkBig ? 4.2 : 1.9) + 0.5, cell = floor(q), at = fract(q) - 0.5;
          float pick = lkHash(cell), tint = lkHash(cell + 7.3), edge = 0.5 - max(abs(at.x), abs(at.y)); bool side = abs(at.x) > abs(at.y);
          vec3 wide = lkTri(0.27); float rib = 0.5 + 0.5 * sin((pick > 0.8 ? q.x : q.y) * (lkBig ? 138.0 : 62.8)), cord = step(0.62, pick), px = fwidth(edge) + 1e-5;
          rib = mix(rib, 0.5, smoothstep(0.02, 0.05, px));
          float cloth = mix(f.b, rib, cord * 0.75), sunk = smoothstep(0.0, lkBig ? 0.022 : 0.045, edge), even = smoothstep(0.93, 0.985, max(a.x, max(a.y, a.z)) / length(vLkO));
          // Round things are made from one piece.
          sunk = mix(1.0, sunk, even);
          n = lkBump(n, f.b * 0.013 / fine + rib * cord * 0.022 + sunk * 0.05, 0.9);
          c = lkFull(c, 0.94) * (0.86 + 0.26 * tint) * (0.72 + 0.44 * cloth) * mix(0.55, 1.0, sunk);
          c = mix(c, c.gbr, 0.07 * (tint - 0.3));
          // The thread. Far away it would only flicker.
          float big = lkBig ? 0.45 : 1.0, along = (side ? at.y : at.x) * 11.0 / big, dash = step(0.3, fract(along)) * (1.0 - smoothstep(0.012 * big, 0.012 * big + px, abs(edge - 0.085 * big)));
          c = mix(c, vec3(0.92, 0.82, 0.62), dash * even * 0.6 * (1.0 - smoothstep(0.008, 0.02, px)));
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        // Loose fibres catch the light along the edge.
        float fuzz = pow(lkEdge, 2.6);
        vec3 r = c * (key * vec3(1.3, 1.06, 0.76) * 1.1 + sky * vec3(0.62, 0.6, 0.78) * 0.72);
        return r + (c * 0.7 + 0.05) * fuzz * (0.35 + key) * 0.8 + glow * 0.9;
      }
      ` },
    finish: { pattern: "cloth", soft: true, code: `
      vec3 look(vec2 uv) {
        float d = deep(uv), sharp = eyes > 0.5 ? min(d, 3.2) : length(eye - focus), off = isSky(uv) ? 1.0 : clamp(max(d - sharp, (sharp - d) * 0.8) / (eyes > 0.5 ? 11.0 : sharp * 0.62), 0.0, 1.0);
        // A lens this close to small things is only sharp in one strip.
        float blur = eyes > 0.5 ? smoothstep(0.12, 0.9, off) : max(smoothstep(0.34, 0.95, off), smoothstep(0.33, 0.56, abs(uv.y - 0.47)) * 0.7);
        vec3 c = texture2D(tColor, uv).rgb, s = texture2D(tSoft, uv).rgb, w = texture2D(tWide, uv).rgb;
        if (effort > 0.0) c = blur < 0.5 ? mix(c, s, blur * 2.0) : mix(s, w, blur * 2.0 - 1.0);
        float ao = effort > 1.0 && blur < 0.6 && !isSky(uv) ? corners(uv, 0.5) : 1.0;
        c *= mix(vec3(0.3, 0.2, 0.22), vec3(1.0), ao);
        // One warm lamp from above, as on a small stage.
        float lamp = 1.0 - smoothstep(0.1, 0.85, length((uv - vec2(0.5, 0.56)) * vec2(1.05, 1.0)));
        c *= mix(vec3(0.34, 0.28, 0.42), vec3(1.2, 1.08, 0.92), lamp);
        c += max(vec3(0.0), w - 0.5) * 0.4;
        return toScreen(tone(c * 1.18)) + (rnd(uv * res + fract(time)) - 0.5) * 0.018;
      }` },
  },
  grime: {
    surface: { pattern: "dirt", code: `
      float lkRamp(float d) { return floor(smoothstep(-0.05, 0.95, d) * 5.0 + 0.5) / 5.0; }
      void lkPaint(inout vec3 c, inout vec3 n) {
        // Few points per unit, as in textures of long ago.
        vec3 a = lkOne(0.11), b = lkOne(0.37);
        #ifdef HERO
          c = lkFull(c, 1.02) * (0.72 + 0.36 * b.b) * mix(1.0, 0.72, b.r * 0.6);
        #else
          float stain = a.r * 0.75 + b.g * 0.5; vec3 rust = vec3(0.2, 0.05, 0.022);
          c = mix(lkFull(c, 0.5) * vec3(0.92, 0.66, 0.5), rust, 0.3) * (0.4 + 0.9 * b.b);
          c *= mix(1.0, 0.3, saturate(stain));
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        vec3 r = c * (key * vec3(1.5, 1.12, 0.72) * 1.25 + sky * vec3(0.5, 0.26, 0.24)) + pow(shine, 24.0) * key * 0.12;
        #ifdef HERO
          r += c * 0.12;
        #endif
        return r + glow * 1.3;
      }` },
    finish: { pattern: "dirt", sky: true, soft: true, lines: 400, code: `
      vec3 look(vec2 uv) {
        vec2 q = uv - 0.5; float shift = 0.0012 + 0.006 * dot(q, q);
        vec3 c = vec3(texture2D(tColor, uv + q * shift * 2.0).r, texture2D(tColor, uv).g, texture2D(tColor, uv - q * shift * 2.0).b), p = place(uv); float d = deep(uv); bool isAir = isSky(uv);
        // A lamp hangs over the middle. Behind it there is nothing.
        float l = eyes > 0.5 ? d * 0.9 : length(p.xz - focus.xz * 0.35), lamp = 1.0 / (1.0 + pow(l / 7.2, 4.0)); lamp *= 0.97 + 0.03 * sin(time * 11.0) * sin(time * 3.7);
        c *= mix(vec3(0.3, 0.12, 0.1), vec3(1.1, 1.0, 0.86), lamp);
        if (isAir) { float w = texture2D(tLook, uv * vec2(1.7, 1.0) * 0.7).b; c = air(uv, vec3(0.045, 0.012, 0.01) * (0.35 + w) * (0.5 + lamp)); }
        else c = mix(c, vec3(0.03, 0.007, 0.006), 1.0 - exp(-max(0.0, -p.y - 0.8) * 0.4));
        c += max(vec3(0.0), texture2D(tWide, uv).rgb - 0.45) * vec3(0.6, 0.35, 0.2);
        c = tone(c * 1.3); c = mix(c, c * c * 1.5 + c * 0.25, 0.45) * vignette(uv, 0.8);
        vec3 s = toScreen(c); s = mix(s, s * vec3(1.06, 0.98, 0.86), 0.7);
        vec2 at = floor(uv * res); float bayer = fract(dot(at, vec2(0.5, 0.25)) + 0.5 * fract(at.y * 0.5)) - 0.375, grain = rnd(at + fract(time) * 77.0) - 0.5;
        s = floor(s * 20.0 + 0.5 + bayer * 0.9 + grain * 0.8) / 20.0;
        return s;
      }` },
  },
  flat: {
    surface: { pattern: "clay", code: `
      float lkRamp(float d) { return smoothstep(0.06, 0.1, d); }
      void lkPaint(inout vec3 c, inout vec3 n) {
        // Quiet colours that are close together.
        vec3 own = c; c = lkFull(c, 1.02) * (0.84 + 0.3 * lkSeed); c = mix(c, vec3(0.62, 0.5, 0.26), 0.1);
        #ifdef HERO
          c = mix(c, own, 0.7);
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        float lit = saturate(lkGrey(key) * 1.5), top = smoothstep(0.55, 0.75, n.y), east = step(0.25, n.x) * 0.07;
        vec3 shade = c * mix(vec3(0.36, 0.45, 0.56), vec3(0.42, 0.52, 0.58), top);
        return mix(shade, c * mix(0.92 - east, 1.06, top) * vec3(1.05, 1.02, 0.93), lit) + glow * 0.8;
      }` },
    finish: { pattern: "clay", sky: true, code: `
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb, s = mix(vec3(0.86, 0.8, 0.66), full(sky / max(0.02, max(sky.r, max(sky.g, sky.b))), 0.8), 0.5) * 0.72;
        if (isSky(uv)) c = air(uv, mix(s * 1.02, s * 0.88, step(0.5, 1.0 - uv.y + 0.03 * sin(uv.x * 9.0))));
        else if (eyes > 0.5) c = mix(c, s, floor(smoothstep(24.0, 160.0, deep(uv)) * 4.0) / 8.0);
        c = tone(c * 1.16);
        vec3 r = toScreen(c); r = mix(r, r * r * (3.0 - 2.0 * r), 0.4) * 0.95 + 0.03;
        return r + (rnd(uv * res) - 0.5) * 0.008;
      }` },
  },
  pastel: {
    surface: { pattern: "clay", code: `
      float lkRamp(float d) { return smoothstep(-0.25, 0.7, d); }
      void lkPaint(inout vec3 c, inout vec3 n) { float was = lkGrey(c); c = pow(max(c, vec3(0.0)), vec3(0.8)); c = lkFull(c, 1.3); c = mix(c, vec3(1.0, 0.86, 0.8), 0.13 * smoothstep(0.02, 0.3, was)); }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        vec3 r = c * (min(key, vec3(1.0)) * vec3(0.86, 0.76, 0.6) + mix(vec3(0.56, 0.4, 0.42), vec3(0.62, 0.64, 0.74), n.y * 0.5 + 0.5));
        float rim = pow(lkEdge, 3.0);
        return r + smoothstep(0.955, 0.985, shine) * 0.34 * min(1.0, lkGrey(key) * 2.0) + rim * (c * 0.4 + vec3(0.08, 0.07, 0.12)) + glow;
      }` },
    finish: { pattern: "clay", sky: true, soft: true, code: `
      vec3 candy() { vec3 h = full(sky / max(0.02, max(sky.r, max(sky.g, sky.b))), 0.9); return mix(vec3(1.0, 0.86, 0.84), h, 0.42) * 0.8; }
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb; bool isAir = isSky(uv); vec2 e = lines(uv, 1.3);
        if (isAir) { vec3 s = candy(); c = air(uv, mix(s * 0.8, s * 1.1, uv.y)); }
        else {
          // Round edges that catch the light make everything look thick and soft.
          c = mix(c, c * 1.35 + 0.1, e.y * (1.0 - e.x) * 0.75);
          float ao = effort > 1.0 ? corners(uv, 1.1) : 1.0; c *= mix(vec3(0.42, 0.3, 0.5), vec3(1.0), ao);
          if (eyes < 0.5) c = mix(c, candy() * 0.85, 0.2 - 0.2 * exp(-max(0.0, -place(uv).y - 4.0) * 0.05));
        }
        vec3 w = texture2D(tWide, uv).rgb; c += max(vec3(0.0), w - 0.6) * 0.45;
        c = tone(c * 1.1); vec3 r = toScreen(full(c, 1.1)); return mix(r, r * r * (3.0 - 2.0 * r), 0.3);
      }` },
  },
  rubber: {
    surface: { pattern: "stone", code: `
      float lkRamp(float d) { 
        #ifdef HERO
          return smoothstep(-0.15, 0.6, d);
        #else
          return smoothstep(0.0, 0.35, d);
        #endif
      }
      void lkPaint(inout vec3 c, inout vec3 n) {
        #ifdef HERO
          c = lkFull(c, 1.3);
        #else
          vec3 a = lkTri(0.16), b = lkTri(0.8);
          n = lkBump(n, a.r * 0.25 + b.b * 0.012 - b.g * 0.012, 0.55);
          c = lkFull(c, 0.66) * (0.55 + 0.62 * a.r) * (0.86 + 0.24 * b.b) * (1.0 - 0.16 * a.g) * (1.0 - 0.1 * b.g);
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        vec3 sun = min(key, vec3(1.0)) * vec3(1.55, 1.3, 0.96);
        #ifdef HERO
          // Light goes into it a little, and it is wet on the outside.
          float edge = lkEdge;
          vec3 r = c * (sun * 0.9 + vec3(0.26, 0.28, 0.4)) + c * c * edge * 0.55;
          r += (smoothstep(0.93, 0.975, shine) * 0.75 + pow(shine, 14.0) * 0.16) * min(1.0, lkGrey(sun)) + pow(edge, 4.0) * vec3(0.36, 0.42, 0.55) * (0.4 + 0.6 * saturate(n.y + 0.4));
        #else
          vec3 r = c * (sun * 1.05 + sky * vec3(0.34, 0.42, 0.68) * 0.62);
        #endif
        return r + glow;
      }` },
    finish: { pattern: "stone", sky: true, soft: true, code: `
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb, w = texture2D(tWide, uv).rgb;
        vec3 haze = mix(full(sky, 0.75), vec3(0.9, 0.74, 0.55), 0.45) * mix(0.5, 1.05, smoothstep(0.02, 0.3, grey(sky)));
        if (isSky(uv)) c = air(uv, mix(haze * 0.72, haze * 1.15, uv.y));
        else { float ao = effort > 1.0 ? corners(uv, 0.9) : 1.0; c *= mix(vec3(0.24, 0.24, 0.34), vec3(1.0), ao); if (eyes < 0.5) c = mix(c, haze * 0.8, 1.0 - exp(-max(0.0, -place(uv).y - 1.5) * 0.06)); else c = mix(c, haze, 1.0 - exp(-max(0.0, deep(uv) - 14.0) * 0.012)); }
        c += max(vec3(0.0), w - 0.62) * vec3(0.7, 0.6, 0.45);
        c = tone(c * 1.12); vec3 s = toScreen(c); s = mix(s, s * s * (3.0 - 2.0 * s), 0.45);
        return s * vignette(uv, 0.16) + (rnd(uv * res + fract(time)) - 0.5) * 0.022;
      }` },
  },
  ink: {
    surface: { pattern: "strokes", code: `
      float lkRamp(float d) { return smoothstep(-0.02, 0.1, d) * 0.45 + smoothstep(0.4, 0.55, d) * 0.55; }
      void lkPaint(inout vec3 c, inout vec3 n) {
        vec3 b = lkTri(0.21), f = lkNear(5.0);
        c = lkFull(c, 1.18);
        #ifdef HERO
          c *= 1.0 - 0.22 * f.b;
        #else
          c *= mix(vec3(1.0), vec3(0.62, 0.55, 0.56), b.b * 0.7); c = mix(c, c * 1.35 + 0.02, (1.0 - b.b) * f.r * 0.25);
          // Loose lines of ink that belong to the surface.
          c *= 1.0 - 0.5 * smoothstep(0.55, 0.9, f.r) * smoothstep(0.82, 1.0, b.b);
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        float lit = saturate(lkGrey(key) * 1.1 + lkGrey(sky) * 0.5); vec3 f = lkNear(4.0);
        vec3 r = c * (key * vec3(1.12, 1.0, 0.84) + sky * vec3(0.72, 0.7, 0.95) * 0.95 + 0.05);
        float dark = 1.0 - lit, one = smoothstep(0.4, 0.8, dark) * f.r, two = smoothstep(0.84, 1.0, dark) * f.g;
        #ifdef HERO
          one *= 0.7; two *= 0.4;
        #endif
        return r * (1.0 - 0.7 * one) * (1.0 - 0.6 * two) + smoothstep(0.96, 0.98, shine) * lit * 0.22 + glow;
      }` },
    finish: { pattern: "strokes", sky: true, code: `
      vec3 look(vec2 uv) {
        // The pen trembles, and presses harder in some places.
        vec2 wob = (texture2D(tLook, uv * vec2(res.x / res.y, 1.0) * 0.9).bb - 0.5) * 1.6 / vec2(1280.0, 720.0);
        float press = 0.75 + texture2D(tLook, uv * 1.3).b * 1.0; vec2 e = lines(uv + wob, 1.25 * press); vec3 c = texture2D(tColor, uv).rgb;
        if (isSky(uv)) { float s = texture2D(tLook, uv * vec2(res.x / res.y, 1.0) * vec2(0.9, 0.5)).b, h = texture2D(tLook, uv.yx * vec2(1.0, res.x / res.y) * 1.6).r; vec3 k = full(sky, 1.15); c = mix(k * 1.25, k * 0.72, 1.0 - uv.y) * (1.0 - 0.24 * s) * (1.0 - 0.3 * h * s); c = air(uv, c); }
        else if (eyes > 0.5) c = mix(c, full(sky, 1.1), smoothstep(30.0, 160.0, deep(uv)) * 0.6);
        c = mix(c, c * 0.02, max(e.x, e.y * 0.85));
        vec3 r = toScreen(full(tone(c * 1.2), 1.12)); r = mix(r, r * r * (3.0 - 2.0 * r), 0.35);
        return r * vignette(uv, 0.24);
      }` },
  },
  print: {
    surface: { pattern: "clay", code: `
      float lkRamp(float d) { return smoothstep(0.1, 0.13, d) * 0.7 + smoothstep(0.1, 0.8, d) * 0.3; }
      void lkPaint(inout vec3 c, inout vec3 n) { c = lkFull(pow(max(c, vec3(0.0)), vec3(0.9)), 1.32); }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        float k = lkGrey(key), much = saturate(k * 1.35);
        // The dots of a printed page, only where light turns into shadow.
        float s = max(3.5, float(textureSize(tLook, 0).x) * 0.0 + 6.0); vec2 q = mat2(0.707, 0.707, -0.707, 0.707) * gl_FragCoord.xy / s, i = fract(q) - 0.5;
        float dot2 = length(i), tone2 = smoothstep(0.0, 0.7, much), lit = step(0.5, much);
        float ring = mix(1.0 - step(dot2, (1.0 - tone2) * 0.62), 1.0, lit);
        vec3 dark = c * vec3(0.4, 0.3, 0.62) + vec3(0.012, 0.0, 0.03), light = c * vec3(1.06, 1.0, 0.94) + 0.01;
        vec3 r = mix(dark, light, max(lit, ring * step(0.02, much)));
        r = mix(r, min(light * 1.25 + 0.1, vec3(1.3)), step(0.968, shine) * lit);
        return r + glow * 0.9;
      }` },
    finish: { pattern: "clay", sky: true, code: `
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb; vec2 e = lines(uv, 1.1), at = uv * res;
        if (isSky(uv)) {
          // Rays from the middle, and dots that get bigger towards the bottom.
          vec3 k = full(pow(sky, vec3(0.85)), 1.4); vec2 q = (uv - vec2(0.5, 0.45)) * vec2(res.x / res.y, 1.0); float a = atan(q.y, q.x) / 6.2832 * 18.0;
          float s = 9.0 * unit; vec2 i = fract(mat2(0.707, 0.707, -0.707, 0.707) * at / s) - 0.5;
          c = mix(k, k * 0.8, step(0.5, fract(a))); c = mix(c, k * 1.7 + 0.03, step(length(i), 0.52 * smoothstep(0.75, 0.0, uv.y))); c = air(uv, c);
        }
        else if (eyes > 0.5) c = mix(c, full(sky, 1.2), step(0.5, smoothstep(30.0, 200.0, deep(uv))) * 0.35);
        c = mix(c, vec3(0.012, 0.008, 0.024), max(e.x, e.y * 0.7));
        return toScreen(full(tone(c * 1.12), 1.1));
      }` },
  },
  pixel: {
    surface: { pattern: "blocks", code: `
      float lkRamp(float d) { return floor(smoothstep(-0.1, 0.9, d) * 4.0 + 0.5) / 4.0; }
      void lkPaint(inout vec3 c, inout vec3 n) {
        #ifndef HERO
          vec3 t = lkOne(0.25), g = lkOne(0.0625);
          c = lkFull(c, 1.25) * (0.5 + 0.72 * t.r) * (1.0 - 0.22 * t.g) * (0.82 + 0.3 * g.b);
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        vec3 r = c * (key * vec3(1.32, 1.1, 0.82) * 1.15 + sky * vec3(0.36, 0.42, 0.8) * 0.75);
        #ifdef HERO
          r += c * 0.15;
        #endif
        return r + glow * 1.6;
      }` },
    finish: { pattern: "clay", soft: true, code: `
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb, s = texture2D(tSoft, uv).rgb, w = texture2D(tWide, uv).rgb; bool isAir = isSky(uv); float strip = abs(uv.y - 0.46), blur = eyes > 0.5 ? 0.0 : smoothstep(0.24, 0.52, strip); if (isAir) blur = max(blur, 0.6);
        if (effort > 0.0) c = blur < 0.5 ? mix(c, s, blur * 2.0) : mix(s, w, blur * 2.0 - 1.0);
        // Light falls in through a window that nobody sees.
        vec2 q = uv * vec2(res.x / res.y, 1.0); float ray = texture2D(tLook, vec2(dot(q, vec2(0.62, -0.42)) * 0.55 + time * 0.003, 0.3)).r; ray = smoothstep(0.42, 0.68, ray) * smoothstep(0.1, 1.0, uv.y) * 0.3;
        c += vec3(1.0, 0.74, 0.42) * ray * 0.42 + max(vec3(0.0), w - 0.3) * vec3(0.7, 0.55, 0.42) + w * 0.05;
        c *= mix(vec3(0.46, 0.42, 0.62), vec3(1.1, 1.04, 0.94), 1.0 - smoothstep(0.12, 0.8, length((uv - 0.5) * vec2(1.1, 1.0))));
        vec3 r = toScreen(tone(c * 1.12)); return mix(r, r * r * (3.0 - 2.0 * r), 0.25);
      }` },
  },
  line: {
    surface: { pattern: "strokes", code: `
      float lkRamp(float d) { return step(0.08, d); }
      void lkPaint(inout vec3 c, inout vec3 n) {
        vec3 own = c; c = lkFull(c, 1.18); c = mix(c, vec3(0.95, 0.62, 0.4), 0.13);
        #ifdef HERO
          c = lkFull(own, 1.12);
        #endif
      }
      vec3 lkLight(vec3 c, vec3 key, vec3 sky, float shine, vec3 n, vec3 v, vec3 glow) {
        float lit = step(0.18, lkGrey(key));
        vec3 dark = mix(c, vec3(0.13, 0.12, 0.36), 0.42) * 0.7;
        #ifdef HERO
          dark = mix(c, vec3(0.16, 0.12, 0.3), 0.25) * 0.8;
        #endif
        return mix(dark, c * 1.12 + 0.02, lit) + glow * 0.8;
      }` },
    finish: { pattern: "strokes", sky: true, code: `
      vec3 look(vec2 uv) {
        vec3 c = texture2D(tColor, uv).rgb; vec2 e = lines(uv, 0.62); float d = deep(uv);
        vec3 s = full(sky, 1.05), top = mix(s, vec3(0.16, 0.36, 0.52), 0.35), low = mix(s, vec3(1.0, 0.6, 0.36), 0.6);
        if (isSky(uv)) {
          // Light that shines in the dark would be lost on a pale sky, so here it is coloured ink.
          float m = max(c.r, max(c.g, c.b)), k = min(1.0, m * 2.6); c = mix(mix(low, top, smoothstep(0.0, 0.9, uv.y)), full(c / max(m, 0.001), 1.5) * 0.5, k);
        }
        else if (eyes > 0.5) c = mix(c, low, floor(smoothstep(14.0, 160.0, d) * 5.0) / 6.0);
        c = mix(c, vec3(0.03, 0.022, 0.05), max(e.x, e.y * 0.85) * (eyes > 0.5 ? smoothstep(140.0, 40.0, d) : 1.0));
        return mix(toScreen(tone(c * 1.12)), vec3(0.97, 0.9, 0.78), 0.05);
      }` },
  },
};
