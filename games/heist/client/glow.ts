import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { clock, patch } from "../../../core/client/shade.ts";
import { CELL, type Place } from "../place.ts";

/** One lamp that lights the rooms: it shines through doors and windows, and not through walls. */
export interface Light { x: number; y: number; color: string; reach: number; power: number; /** Has its own power, so it stays on when the fuse is out. */ own?: boolean }

const blank = (v: number[]) => { const t = new THREE.DataTexture(new Float32Array(v), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
/** What the whole picture is lit by. All materials share these. */
export const place = {
  lamps: { value: blank([1, 1, 1, 1]) as THREE.Texture }, beacons: { value: blank([0, 0, 0, 0]) as THREE.Texture }, scale: { value: new THREE.Vector2(1, 1) },
  /** A lamp on the scene around one car: x, z, how strong and how wide. */
  spot: { value: new THREE.Vector4(0, 0, 0, 4) },
  /** Is there electricity, and how loud is the alarm? 0..1 */
  mains: { value: 1 }, alarm: { value: 0 },
  night: { value: new THREE.Color("#6677ab") }, turn: { value: 0 },
  /** Police: where, how strong, and which colour is on. */
  cops: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  /** Around whom the walls sink into the floor: x, z, on or off, and how far to the south. And how high walls are. */
  me: { value: new THREE.Vector4(0, 0, 0, 4.4) }, high: { value: 1 },
  /** Where you are as the camera sees it. What is above you gets holes, so that nobody gets lost below a tree. */
  eye: { value: new THREE.Vector4(0, 0, 0, 0) },
  time: clock,
};
export const WALL = 2.15, SUNK = 0.62;

const CUT = `float cutaway(vec3 w) { float dx = abs(w.x - me.x), dz = w.z - me.y; return me.z * smoothstep(4.6, 3., dx) * smoothstep(-.35, .35, dz) * smoothstep(me.w, me.w - 1., dz); }`;
/** Walls between you and the camera get low, with whatever hangs on them. `how`: walls get shorter, other things go down. */
export function sinks<M extends THREE.Material>(m: M, wall = false): M {
  return patch(m, {
    key: `sinks${wall}`, uniforms: { me: place.me, high: place.high }, head: `uniform vec4 me; uniform float high; ${CUT}`, attributes: wall ? "attribute float across;" : "",
    move: `vec4 w_ = modelMatrix * vec4(transformed, 1.); float k_ = cutaway(w_.xyz)${wall ? " * across" : ""}; ${wall ? `transformed.y *= mix(high, ${(SUNK / WALL).toFixed(3)}, k_);` : `transformed.y -= (${WALL.toFixed(2)} * high - ${SUNK.toFixed(2)}) * k_ + ${WALL.toFixed(2)} * (1. - high);`}`,
  });
}

/** Things above head height let you through when they are in front of you. */
export function clears<M extends THREE.Material>(m: M): M {
  return patch(m, {
    key: "clears", uniforms: { seeEye: place.eye }, head: "varying float vHigh; varying vec3 vSee; uniform vec4 seeEye;",
    vertex: `vec4 hi_ = vec4(transformed, 1.);
#ifdef USE_INSTANCING
hi_ = instanceMatrix * hi_;
#endif
hi_ = modelMatrix * hi_; vHigh = hi_.y; vSee = (viewMatrix * hi_).xyz;`,
    color: `if (seeEye.w > 0. && vHigh > 1.15) { vec3 q = vSee; float d = length(q - seeEye.xyz * (dot(q, seeEye.xyz) / dot(seeEye.xyz, seeEye.xyz))), k = smoothstep(seeEye.w, seeEye.w * .45, d) * step(length(q), length(seeEye.xyz) - (seeEye.w > 2.5 ? 3.4 : .4)) * (seeEye.w > 2.5 ? 1.2 : .86); vec2 g = floor(mod(gl_FragCoord.xy, 4.)); float b = fract((g.x * 5. + g.y * 7. + g.x * g.y * 3.) / 16.); if (k > b + .03) discard; }`,
  });
}

/** The light of the building on a material. Multiplies what the studio light made of it, so shadows and shine stay. */
export function lit<M extends THREE.Material>(m: M, o: { glow?: string; lift?: number } = {}): M {
  return patch(m, {
    key: `lit${o.glow ?? ""}${o.lift ?? 0}`, uniforms: { lmLamps: place.lamps, lmBeacons: place.beacons, lmScale: place.scale, lmMains: place.mains, lmAlarm: place.alarm, lmNight: place.night, lmTurn: place.turn, lmCops: place.cops, lmSpot: place.spot },
    head: `varying vec3 lmAt, lmUp; const float EDGE_ = ${EDGE}.; uniform sampler2D lmLamps, lmBeacons; uniform vec2 lmScale; uniform float lmMains, lmAlarm, lmTurn; uniform vec3 lmNight; uniform vec4 lmCops[3], lmSpot;
      vec3 lmLight(vec3 at, vec3 up) {
        vec2 uv = (at.xz + up.xz * .34 + EDGE_) * lmScale; vec4 L = texture2D(lmLamps, uv), B = texture2D(lmBeacons, uv);
        vec3 c = lmNight * (1. - L.a * .62) + L.rgb * mix(.05, 1., lmMains) * (1. - lmAlarm * .5 * L.a);
        // In every room a red lamp turns around.
        vec2 d = B.xy; float s = max(0., dot(d, vec2(cos(lmTurn), sin(lmTurn)))); s = pow(s, 5.) + pow(max(0., -dot(d, vec2(cos(lmTurn), sin(lmTurn)))), 5.);
        c += vec3(1.7, .13, .1) * lmAlarm * B.z * (s * 1.9 + .2);
        for (int i = 0; i < 3; i++) { vec4 p = lmCops[i]; if (p.z <= 0.) continue; vec2 q = at.xz - p.xy; float f = p.z / (1. + dot(q, q) * .04) * (1. - L.a * .72); f *= .55 + .45 * dot(normalize(vec3(-q.x, 3., -q.y)), up); c += (p.w > .5 ? vec3(.12, .32, 1.9) : vec3(1.8, .1, .16)) * f; }
        if (lmSpot.z > 0.) { vec2 q = at.xz - lmSpot.xy; float r = length(q) / lmSpot.w; c *= mix(1., .55, lmSpot.z * smoothstep(.8, 1.6, r)); c += vec3(.95, .74, .54) * lmSpot.z * smoothstep(1.25, .35, r) * (.5 + .5 * dot(normalize(vec3(-q.x * .4 - 1.2, 2.6, -q.y * .4 + 1.6)), up)); }
        return c;
      }`,
    vertex: `vec4 lm_ = vec4(transformed, 1.); vec3 lu_ = objectNormal;
#ifdef USE_INSTANCING
lm_ = instanceMatrix * lm_; lu_ = mat3(instanceMatrix) * lu_;
#endif
lmAt = (modelMatrix * lm_).xyz; lmUp = normalize(mat3(modelMatrix) * lu_);`,
    end: `vec3 ll = lmLight(lmAt, normalize(lmUp)); ${o.lift ? `ll += ${o.lift.toFixed(2)};` : ""} outgoingLight = ${o.glow ? `(outgoingLight - totalEmissiveRadiance) * ll + totalEmissiveRadiance` : "outgoingLight * ll"};`,
  });
}

const S = software ? 2 : 4;
/** How far the light goes on outside the place. */
const EDGE = 7;
/** Works out how light it is everywhere, once for each building. */
export function shine(p: Place, lights: Light[], beacons: { x: number; y: number }[], open: Set<number>): () => void {
  const pw = p.w + EDGE * 2, ph = p.h + EDGE * 2, W = pw * S, H = ph * S, lamp = new Float32Array(W * H * 4), turn = new Float32Array(W * H * 4), wall = new Uint8Array(pw * ph), cells = new Uint8Array(pw * ph), c = new THREE.Color();
  lights = lights.map((l) => ({ ...l, x: l.x + EDGE, y: l.y + EDGE })); beacons = beacons.map((b) => ({ x: b.x + EDGE, y: b.y + EDGE }));
  for (let i = 0; i < p.cells.length; i++) { const j = (Math.floor(i / p.w) + EDGE) * pw + i % p.w + EDGE; cells[j] = p.cells[i]; wall[j] = p.cells[i] === CELL.WALL && !open.has(i) ? 1 : 0; }
  const shut = (x: number, y: number) => x < 0 || y < 0 || x >= pw || y >= ph || wall[Math.floor(y) * pw + Math.floor(x)] > 0;
  const sees = (ax: number, ay: number, bx: number, by: number) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.24); for (let i = 1; i < n; i++) if (shut(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true; };
  const each = (l: { x: number; y: number }, reach: number, on: (i: number, d: number, dx: number, dy: number) => void) => {
    for (let y = Math.max(0, Math.floor((l.y - reach) * S)); y < Math.min(H, (l.y + reach) * S); y++) for (let x = Math.max(0, Math.floor((l.x - reach) * S)); x < Math.min(W, (l.x + reach) * S); x++) {
      const X = (x + 0.5) / S, Y = (y + 0.5) / S, d = Math.hypot(X - l.x, Y - l.y);
      if (d < reach && !shut(X, Y) && sees(l.x, l.y, X, Y)) on(y * W + x, d, X - l.x, Y - l.y);
    }
  };
  // Inside there is a bit of light everywhere.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const cell = cells[Math.floor(y / S) * pw + Math.floor(x / S)]; if (cell >= CELL.FLOOR) lamp[(y * W + x) * 4 + 3] = 1; }
  for (const l of lights) { c.set(l.color); each(l, l.reach, (i, d) => { const f = (1 - (d / l.reach) ** 2) ** 2 / (1 + d * d * 0.1) * l.power; lamp[i * 4] += c.r * f; lamp[i * 4 + 1] += c.g * f; lamp[i * 4 + 2] += c.b * f; }); }
  for (const b of beacons) each(b, 9, (i, d, dx, dy) => { const f = 1 / (1 + d * d * 0.05); if (f > turn[i * 4 + 2]) { turn[i * 4] = dx / (d || 1); turn[i * 4 + 1] = dy / (d || 1); turn[i * 4 + 2] = f; } });
  // Walls take the light of what is next to them, and everything gets soft edges.
  const smooth = (a: Float32Array, solid: (i: number) => boolean) => { const from = a.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; let n = 0; const sum = [0, 0, 0, 0]; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const j = i + v * W + u; if (solid(j)) continue; n++; for (let k = 0; k < 4; k++) sum[k] += from[j * 4 + k]; } if (n) for (let k = 0; k < 4; k++) a[i * 4 + k] = sum[k] / n; } };
  const stone = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) stone[i] = wall[Math.floor(Math.floor(i / W) / S) * pw + Math.floor((i % W) / S)];
  const at = (i: number) => stone[i] > 0;
  for (let n = 0; n < 2; n++) { smooth(lamp, at); smooth(turn, at); }
  const texture = (a: Float32Array) => { const half = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) half[i] = THREE.DataUtils.toHalfFloat(a[i]); const t = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const a = texture(lamp), b = texture(turn);
  place.lamps.value = a; place.beacons.value = b; place.scale.value.set(1 / pw, 1 / ph);
  return () => { a.dispose(); b.dispose(); };
}
