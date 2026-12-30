import * as THREE from "three";
import { patch } from "../../../../core/client/shade.ts";
import type { Yard } from "./parts.ts";

// The road of Harbour Lights, painted over the tarmac by the shader of the road itself: timber on the quay, setts with tram rails in the streets, the concrete
// of a container yard at the docks, riveted steel up to the drawbridge with an open grate over the canal, and tiles in the tunnel. The wet film with the lamps
// in it (`wetRoad`) lies over all of it. Only for Max: `patch` does nothing on Low.

const f = (n: number) => n.toFixed(2);
/** Where one changes into the other: a corner, a corner, an arch, the arch of the bridge, the far bank, the two mouths of the tunnel, and the corner onto the quay. */
const ROAD = { town: 272, docks: 512, steel: 735, canal: 969, bank: 1092, tunnel: 1168, out: 1292, quay: 1838 } as const;

/** Where all of the road is painted here: not at the start, where the squares and the grid of the road itself stay. */
export const OWN_ROAD = "(vRoad.w < .5 || vRoad.w > 2.5) && (vRoad.x < -97. || vRoad.x > 9.)";

/** The names of the bays in the yard, as a stencil leaves them. */
function stencils(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 512, 256); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "900 150px Arial, Helvetica, sans-serif";
  ["A1", "B2", "C3", "D4"].forEach((word, i) => { g.fillText(word, i * 128 + 64, 134, 108); });
  // The bridges of a stencil: two thin gaps from top to bottom.
  g.fillStyle = "#000"; for (let i = 0; i < 4; i++) for (const x of [36, 92]) g.fillRect(i * 128 + x - 2, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export function quayRoad(y: Yard): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; const bays = { value: stencils() }; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road0"))) patch(m, {
    key: "quayroad", uniforms: { bays }, head: "uniform sampler2D bays;", rough: PAINT(y.t.length),
  }); }); });
  return mark;
}
const PAINT = (L: number) => `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, S = s < 0. ? s + ${f(L)} : s, a = abs(l); vec2 q = vec2(s, l), gx = dFdx(q), gy = dFdy(q); float es = fwidth(s) + .002, el = fwidth(l) + .002, e = es + el, close_ = 1. - smoothstep(.03, .35, e), show = 1. - smoothstep(.12, .8, e);
  bool lap = half_ > 4.6, drive = kind < .5 || kind > 2.5, verge = kind > 1.5 && kind < 2.5;
  if (drive || (verge && vMore.y < .5)) {
    vec3 was = diffuseColor.rgb, c = was; vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63);
    float off = l - vMore.x, t1 = (abs(off) - .85) / .45, worn = drive ? clamp((exp(-t1 * t1) * .5 + exp(-off * off / 9.) * .24) * (.35 + .65 * vMore.y), 0., .6) : 0., rim_ = smoothstep(.0, 1.6, half_ - a), dash = 0., shine = .6;
    bool quay = lap && (S > ${f(ROAD.quay)} || S < ${f(ROAD.town)}), docks = lap && S > ${f(ROAD.docks)} && S < ${f(ROAD.steel)}, steel = lap && S >= ${f(ROAD.steel)} && S < ${f(ROAD.tunnel)}, tiled = lap && S >= ${f(ROAD.tunnel)} && S < ${f(ROAD.out)};
    if (quay) {
      // Thick planks along the road, so that their joints stand still at speed, on beams every nine metres.
      float w = .74, b = l / w, i = floor(b), k = min(fract(b), 1. - fract(b)) * w, o = S / 9. + step(.5, fract(i * .5)) * .5, j = floor(o), end_ = min(fract(o), 1. - fract(o)) * 9.; vec2 id = vec2(i + 40., j);
      c = mix(vec3(.105, .058, .036), vec3(.235, .138, .08), mix(.5, rnd(id), .25 + .75 * show) * .65 + n.r * .35); c *= .8 + .4 * mix(.5, nz(vec2(s * .07, l * 1.9 + rnd(id))).g, close_); c = mix(c, vec3(.13, .125, .13), smoothstep(.45, .7, m.b) * .35);
      c *= 1. - .68 * smoothstep(.035 + el, .012, k) * mix(.45, 1., show); c *= 1. - .5 * smoothstep(.04 + es, .012, end_) * show;
      // Two bolts at every end.
      vec2 v = vec2(end_ - .24, k - .17); c = mix(c, vec3(.03, .03, .04), smoothstep(.05 + e * .5, .03, length(v)) * close_ * .8); c *= 1. - worn * .5; shine = .45;
    } else if (docks) {
      // Slabs of concrete with a yellow lane for the straddle carriers, and bays with a name.
      vec2 z = vec2(S / 7.5, l / 4.6 + .5), i = floor(z), k = min(fract(z), 1. - fract(z)) * vec2(7.5, 4.6); c = mix(vec3(.118, .122, .13), vec3(.215, .21, .2), n.r * .45 + m.g * .25 + mix(.5, rnd(i + 7.), .3 + .7 * show) * .3) * (.87 + .26 * mix(.5, g.g, close_));
      c *= 1. - .6 * max(smoothstep(.05 + es, .015, k.x) * show, smoothstep(.05 + el, .015, k.y) * mix(.5, 1., show)); c = mix(c, vec3(.15, .07, .035), smoothstep(.6, .75, nz(q * vec2(.03, .09) + .4).g) * .4);
      float bay = (S - ${f(ROAD.docks)} - 20.) / 40., no = floor(bay), wear = .35 + .4 * smoothstep(.3, .6, m.b * .6 + g.r * .4); vec2 u = vec2(a - 3.75, (fract(bay) - .5) * 40.), h = vec2(1.95, 7.) - abs(u); float in_ = min(h.x, h.y);
      if (no >= 0. && no < 5.) {
        // Only the corners of a bay are painted.
        float box = smoothstep(.16 + e * .5, .13, in_) * smoothstep(-e * .5 - .01, .01, in_) * step(h.x, 1.1) * step(h.y, 2.2);
        vec2 v = vec2((l > 0. ? u.x : -u.x) / 2.9 + .5, u.y / 6.4 + .5); float word = 0.; if (v.x > .02 && v.x < .98 && v.y > .02 && v.y < .98) word = textureGrad(bays, vec2((mod(no + (l > 0. ? 0. : 2.), 4.) + v.x) * .25, v.y), vec2(gx.y * .086, gx.x * .156), vec2(gy.y * .086, gy.x * .156)).r;
        c = mix(c, vec3(.4, .4, .4), max(box, word * .8) * wear); }
      c = mix(c, vec3(.42, .27, .045), smoothstep(.08 + el * .5, .05, abs(a - 1.35)) * wear * (drive ? 1. : 0.)); c *= 1. - worn * .6; shine = .5;
    } else if (steel) {
      // Painted plates with rivets along their seams. Over the canal the middle is an open grate.
      vec2 z = vec2(S / 6., l / 3.7 + .5), i = floor(z), k = min(fract(z), 1. - fract(z)) * vec2(6., 3.7); float d = min(k.x, k.y); c = mix(vec3(.04, .075, .1), vec3(.075, .125, .15), n.r * .4 + mix(.5, rnd(i + 3.), .3 + .7 * show) * .6) * (.88 + .24 * mix(.5, g.g, close_));
      float rust = smoothstep(.56, .8, m.g * .6 + n.b * .5) * .4; c = mix(c, vec3(.1, .06, .05), rust); c *= 1. + .3 * smoothstep(.34 + e, .3, d) * show; c *= 1. - .72 * max(smoothstep(.03 + es, .01, k.x) * show, smoothstep(.03 + el, .01, k.y) * mix(.5, 1., show));
      vec2 r = vec2(k.x < k.y ? k.x : k.y, k.x < k.y ? l : S) - vec2(.17, 0.); r.y = (fract(r.y / .5) - .5) * .5; c *= 1. + close_ * (.9 * smoothstep(.06 + e * .4, .035, length(r - vec2(-.01, .012))) - .45 * smoothstep(.09 + e * .4, .05, length(r + vec2(.012, -.018))));
      c = mix(c, vec3(.17, .18, .2), worn * .3);
      if (S > ${f(ROAD.canal)} && S < ${f(ROAD.bank)} && drive) { float in_ = smoothstep(-el, el, 1.8 - a), bar = abs(fract(l / .15) - .5) * .15, tie = abs(fract(S / 1.5) - .5) * 1.5; float solid_ = max(mix(.4, smoothstep(.022 - el * .5, .03 + el * .5, bar), 1. - smoothstep(.03, .12, el)), smoothstep(.05 + es, .03, tie) * show); vec3 open_ = mix(vec3(.006, .016, .035), vec3(.03, .1, .16), smoothstep(.45, .7, m.r)); c = mix(c, mix(open_, vec3(.16, .18, .21), solid_), in_); c = mix(c, vec3(.2, .22, .25), smoothstep(.1 + el * .5, .07, abs(a - 1.86))); shine = mix(.6, .25, in_); }
      else dash = 1.;
    } else if (tiled) {
      // Clean tiles with a teal band at both sides, lit by the lamps above.
      vec2 z = vec2(S, l) / 1.1, i = floor(z), k = min(fract(z), 1. - fract(z)) * 1.1; float band = smoothstep(.02 + el, 0., abs(floor((half_ - a) / 1.1) - 1.)); c = mix(vec3(.135, .13, .125), vec3(.185, .178, .165), mix(.5, rnd(i), show)) * (.92 + .16 * m.g);
      c = mix(c, vec3(.022, .125, .14) * mix(1., .85 + .3 * rnd(i + 5.), show), band); c *= 1. - .5 * max(smoothstep(.035 + el, .01, k.y) * show, smoothstep(.035 + es, .01, k.x) * close_ * .7); c *= 1. - worn * .55; dash = 1.; shine = .7;
    } else {
      // Setts, longer than wide and in rows along the road: only their short joints pass by, and those fade first.
      float w = .4, b = l / w + (n.g - .5) * .5, i = floor(b), o = S / .78 + rnd(vec2(i + 60., 2.)), j = floor(o); vec2 k = vec2(min(fract(o), 1. - fract(o)) * .78, min(fract(b), 1. - fract(b)) * w), id = vec2(j, i + 60.); float tone = rnd(id);
      c = mix(vec3(.06, .062, .078), vec3(.15, .14, .145), n.r * .45 + m.g * .3 + mix(.5, tone, .15 + .85 * close_) * .25); c = mix(c, c * vec3(1.3, .92, .8), step(.8, tone) * close_ * .6);
      float joint = max(smoothstep(.045 + es, .015, k.x) * close_ * .75, smoothstep(.045 + el, .015, k.y) * mix(.3, 1., show)); c *= 1. + .16 * smoothstep(.05, .13, min(k.x, k.y)) * close_; c = mix(c, vec3(.022, .022, .032), joint * .72); c *= 1. - worn * .4; shine = .75;
      if (lap) {
        // Two tracks of the old tram, in a bed of smooth stone. At the end of a street they turn off to the side.
        float go = max(max(smoothstep(312., 276., S), smoothstep(468., 508., S) * step(S, 600.)), max(smoothstep(1334., 1296., S) * step(1200., S), smoothstep(1796., 1834., S))), x = l - (S < 390. || S > 1500. ? 1. : -1.) * go * go * 17., t = abs(abs(x) - 2.35), bed = smoothstep(1.12 + el, 1.12 - el, t), r = abs(t - .72);
        if (bed > 0. && drive) { float p = min(fract(S / 3.2), 1. - fract(S / 3.2)) * 3.2; vec3 slab = mix(vec3(.085, .086, .1), vec3(.15, .145, .15), n.r * .5 + m.g * .5) * (.88 + .24 * mix(.5, g.g, close_)); slab *= 1. - .5 * smoothstep(.04 + es, .01, p) * show; c = mix(c, slab, bed); c *= 1. - .55 * smoothstep(.14 + el, .07, r); c = mix(c, vec3(.17, .185, .225), smoothstep(.05 + el * .5, .035 - min(el * .3, .03), r) * mix(.5, 1., show)); }
      } else { float d = abs(l); c *= 1. - .6 * smoothstep(.34 + el, .28, d); c = mix(c, vec3(.13, .14, .16), smoothstep(.03, .05 + el, abs(fract(S / .4) - .5) * .4) * smoothstep(.24 + el, .2, d) * close_ * .7); }
    }
    // A worn strip of steel where one changes into the other.
    if (lap) { float d = min(min(min(abs(S - ${f(ROAD.town)}), abs(S - ${f(ROAD.docks)})), min(abs(S - ${f(ROAD.steel)}), abs(S - ${f(ROAD.tunnel)}))), min(abs(S - ${f(ROAD.out)}), abs(S - ${f(ROAD.quay)}))); c = mix(c, vec3(.1, .105, .125) * (.8 + .4 * m.g), smoothstep(.45 + es, .4, d)); c *= 1. - .6 * smoothstep(.06 + es, .02, abs(d - .45)); }
    if (drive) {
      c *= .78 + .22 * rim_;
      // The lines at the sides stay everywhere, and the start with its grid.
      float line = smoothstep(.12 + el * .6, .1 - min(el * .4, .08), abs(a - half_ + .34)); c *= 1. - .35 * smoothstep(.34 + el, .12, abs(a - half_ + .34)); line = max(line, dash * smoothstep(.12 + el * .6, .09, a) * smoothstep(es, -es, abs(fract(s / 9.) - .5) * 9. - 1.6)); line *= .82 + .2 * m.g;
      if (s > -96. && s < 8.) line = max(line, smoothstep(.4, .6, dot(was, vec3(.3333)))); c = mix(c, lineC * .95, clamp(line, 0., 1.)); roadG = mix(roadG * shine, 0., clamp(line, 0., 1.)); if (s > -.1 && s < 2.5) c = was;
    } else { c *= .82; roadG *= shine; }
    diffuseColor.rgb = c;
  }`;
