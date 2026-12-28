/**
 * The same noise twice: for the graphics card, which paints the planets, and here, to know where there is land to build on.
 * It counts with whole numbers, so both always agree.
 */
export const NOISE3 = `
uint mash(ivec3 i, int s) { uint n = uint(i.x) * 1597334677u ^ uint(i.y) * 3812015801u ^ uint(i.z) * 2798796415u ^ uint(s) * 1103515245u; n = (n ^ (n >> 15)) * 2246822519u; n = (n ^ (n >> 13)) * 3266489917u; return n ^ (n >> 16); }
float rnd(ivec3 i, int s) { return float(mash(i, s) & 0xffffu) / 65535.; }
float slope(uint h, vec3 p) { uint k = h & 15u; float u = k < 8u ? p.x : p.y, v = k < 4u ? p.y : (k == 12u || k == 14u ? p.x : p.z); return ((k & 1u) == 0u ? u : -u) + ((k & 2u) == 0u ? v : -v); }
float gn(vec3 x) { vec3 fl = floor(x), f = x - fl, u = f * f * f * (f * (f * 6. - 15.) + 10.); ivec3 i = ivec3(fl);
  return mix(mix(mix(slope(mash(i, 0), f), slope(mash(i + ivec3(1,0,0), 0), f - vec3(1,0,0)), u.x), mix(slope(mash(i + ivec3(0,1,0), 0), f - vec3(0,1,0)), slope(mash(i + ivec3(1,1,0), 0), f - vec3(1,1,0)), u.x), u.y),
    mix(mix(slope(mash(i + ivec3(0,0,1), 0), f - vec3(0,0,1)), slope(mash(i + ivec3(1,0,1), 0), f - vec3(1,0,1)), u.x), mix(slope(mash(i + ivec3(0,1,1), 0), f - vec3(0,1,1)), slope(mash(i + ivec3(1,1,1), 0), f - vec3(1,1,1)), u.x), u.y), u.z); }
float fbm(vec3 p, int n) { float v = 0., a = .5; for (int i = 0; i < n; i++) { v += a * gn(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
float ridge(vec3 p, int n) { float v = 0., a = .5, w = 1.; for (int i = 0; i < n; i++) { float r = 1. - abs(gn(p)); r *= r; v += a * r * w; w = clamp(r * 1.6, 0., 1.); p = p * 2.07 + 3.7; a *= .5; } return v; }
float crater(vec3 p, int s) { vec3 fl = floor(p); ivec3 c = ivec3(fl); float h = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { ivec3 i = c + ivec3(x, y, z); if (rnd(i, s) < .5) continue;
    vec3 at = vec3(i) + .5 + (vec3(rnd(i, s + 1), rnd(i, s + 2), rnd(i, s + 3)) - .5) * .7; float r = .2 + .32 * rnd(i, s + 4), t = length(p - at) / r; if (t > 1.7) continue;
    float e = (t - 1.) / .2; h += r * (.42 * exp(-e * e) - .62 * max(0., 1. - t * t)); } return h; }`;

const mash = (x: number, y: number, z: number, s: number): number => {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ Math.imul(z, 2798796415) ^ Math.imul(s, 1103515245);
  n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917);
  return (n ^ (n >>> 16)) >>> 0;
};
export const rnd = (x: number, y: number, z: number, s: number): number => (mash(x, y, z, s) & 0xffff) / 65535;
const slope = (h: number, x: number, y: number, z: number): number => { const k = h & 15, u = k < 8 ? x : y, v = k < 4 ? y : k === 12 || k === 14 ? x : z; return (k & 1 ? -u : u) + (k & 2 ? -v : v); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (f: number) => f * f * f * (f * (f * 6 - 15) + 10);
export function gn(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k, u = ease(fx), v = ease(fy), w = ease(fz);
  const at = (a: number, b: number, c: number) => slope(mash(i + a, j + b, k + c, 0), fx - a, fy - b, fz - c);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
export function fbm(x: number, y: number, z: number, n: number): number {
  let v = 0, a = 0.5;
  for (let i = 0; i < n; i++) { v += a * gn(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 7.1; z = z * 2.03 + 7.1; a *= 0.5; }
  return v;
}
export function ridge(x: number, y: number, z: number, n: number): number {
  let v = 0, a = 0.5, w = 1;
  for (let i = 0; i < n; i++) { let r = 1 - Math.abs(gn(x, y, z)); r *= r; v += a * r * w; w = Math.min(1, Math.max(0, r * 1.6)); x = x * 2.07 + 3.7; y = y * 2.07 + 3.7; z = z * 2.07 + 3.7; a *= 0.5; }
  return v;
}
export function crater(x: number, y: number, z: number, s: number): number {
  const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
  let h = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const i = cx + a, j = cy + b, k = cz + c;
    if (rnd(i, j, k, s) < 0.5) continue;
    const r = 0.2 + 0.32 * rnd(i, j, k, s + 4), t = Math.hypot(x - i - 0.5 - (rnd(i, j, k, s + 1) - 0.5) * 0.7, y - j - 0.5 - (rnd(i, j, k, s + 2) - 0.5) * 0.7, z - k - 0.5 - (rnd(i, j, k, s + 3) - 0.5) * 0.7) / r;
    if (t > 1.7) continue;
    const e = (t - 1) / 0.2;
    h += r * (0.42 * Math.exp(-e * e) - 0.62 * Math.max(0, 1 - t * t));
  }
  return h;
}
