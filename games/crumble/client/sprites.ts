import { gunKind, type GunKind } from "../../../core/client/look.ts";
import type { Painter } from "../../../core/client/preview.ts";
import type { SkinDef } from "../../../core/shared/common.ts";

/** All pixel art of the retro look is drawn here in code, one pixel at a time. */
type RGB = [number, number, number];
const INK: RGB = [27, 24, 46], GLASS: RGB = [24, 26, 52], LIT: RGB = [214, 247, 255], STEEL: RGB[] = [[46, 50, 78], [78, 86, 122], [140, 150, 184]];
const hex = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k)) as RGB;
/** Dark to light. Shadows lean purple and highlights lean yellow, as in hand-made palettes. */
const ramp = (c: string): RGB[] => { const m = hex(c); return [mix(m, [44, 22, 78], 0.52), mix(m, [58, 30, 96], 0.2), m, mix(m, [255, 250, 205], 0.5)]; };

export class Px {
  readonly d: Uint8ClampedArray<ArrayBuffer>;
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  has(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0; }
  set(x: number, y: number, c: RGB, a = 255): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d.set([c[0], c[1], c[2], a], (y * this.w + x) * 4);
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(Math.round(x) + i, Math.round(y) + j, c); }
  /** Filled shape with light from the top left. `power` 2 is round, higher is squarer. */
  blob(cx: number, cy: number, rx: number, ry: number, r: RGB[], power = 2): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const u = (x - cx) / (rx + 0.35), v = (y - cy) / (ry + 0.35);
      if (Math.abs(u) ** power + Math.abs(v) ** power > 1) continue;
      const l = -u * 0.55 - v * 0.8;
      this.set(x, y, r[l > 0.62 ? 3 : l > -0.18 ? 2 : l > -0.62 ? 1 : 0]);
    }
  }
  outline(c: RGB): void {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.has(x, y) && (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1))) edge.push([x, y]);
    for (const [x, y] of edge) this.set(x, y, c);
  }
  whiten(): void { for (let i = 0; i < this.d.length; i += 4) if (this.d[i + 3] && !(this.d[i] === INK[0] && this.d[i + 2] === INK[2])) this.d.fill(255, i, i + 3); }
  canvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w; c.height = this.h;
    c.getContext("2d")!.putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    return c;
  }
}

const cache = new Map<string, HTMLCanvasElement>();
function cached(key: string, make: () => Px): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 6000) cache.clear();
    cache.set(key, (c = make().canvas()));
  }
  return c;
}

export const HERO = 46, HERO_FEET = 41;
export const DIRS = 16;
export interface HeroPose { dir: number; frame: number; mode: "idle" | "run" | "dash" | "fall" | "cheer"; kick: boolean; flash: boolean; reload: boolean; throwing: boolean; gun: GunKind; gunColor: string }

export function hero(color: string, skin: SkinDef, p: HeroPose): HTMLCanvasElement {
  return cached(JSON.stringify([color, skin.shape, skin.face, skin.hat, skin.accent, skin.suit, skin.cape, skin.metal, p]), () => drawHero(color, skin, p));
}

function drawHero(color: string, skin: SkinDef, p: HeroPose): Px {
  const g = new Px(HERO, HERO), cx = HERO / 2, a = (p.dir / DIRS) * Math.PI * 2, fx = Math.cos(a), fy = Math.sin(a);
  const suit = ramp(color), accent = ramp(skin.accent), limb = ramp(color).map((c) => mix(c, [30, 28, 58], 0.62));
  if (skin.metal) suit[3] = [255, 255, 255];
  const f = p.frame & 3, run = p.mode === "run", bob = run ? (f & 1 ? -2 : 0) : p.mode === "cheer" ? (f & 1 ? -4 : 0) : p.mode === "idle" ? (f > 1 ? 1 : 0) : 0;
  const lean = p.mode === "dash" ? 4 : 0, bx = cx + fx * lean, by = HERO_FEET - 10 + bob, hx = cx + fx * lean * 1.6, hy = by - 11 + (p.mode === "dash" ? 2 : 0);

  // Legs
  const lift = run ? [[3, 0], [0, 0], [0, 3], [0, 0]][f] : p.mode === "cheer" && f & 1 ? [2, 2] : [0, 0], step = run ? [2, 0, -2, 0][f] : 0;
  for (const s of [-1, 1]) {
    const x = cx + s * 4 - 2 + fx * step * s * -1 - (p.mode === "dash" ? fx * (s > 0 ? 6 : 2) : 0), y = HERO_FEET - lift[s < 0 ? 0 : 1] + fy * step * s * -0.5;
    g.rect(x, y - 6, 4, 4, limb[2]);
    g.rect(x - (fx < -0.4 ? 1 : 0), y - 2, 5, 2, limb[0]);
  }

  const gun = () => {
    const raised = p.mode === "cheer", ga = raised ? -Math.PI / 2 + 0.3 : p.reload ? a - (fx < 0 ? -0.7 : 0.7) : a, c = Math.cos(ga), s = Math.sin(ga) * 0.85, back = p.kick ? 3 : 0;
    const ox = bx + (raised ? 8 : fx * (6 - back)), oy = by - (raised ? 5 : 0) + fy * (3 - back * 0.7), w = ramp(p.gunColor);
    const [len, wide] = { blaster: [12, 2], minigun: [13, 3], sniper: [18, 1.5], shotgun: [12, 2.6], launcher: [14, 3.4] }[p.gun];
    for (let y = 0; y < HERO; y++) for (let x = 0; x < HERO; x++) {
      const dx = x - ox, dy = y - oy, u = dx * c + dy * s, v = -dx * s + dy * c;
      if (u < -3 || u > len) continue;
      const body = u < len * 0.5, t = body ? wide : p.gun === "sniper" ? 0.8 : p.gun === "launcher" ? wide : wide * 0.72;
      if (Math.abs(v) > t) continue;
      const tip = u > len - 2.4, band = p.gun === "launcher" ? u > len * 0.45 && u < len * 0.65 : body && Math.abs(v) < 0.8 && u > 0, gap = (p.gun === "shotgun" || p.gun === "minigun") && !body && Math.abs(v) < 0.5;
      g.set(x, y, gap ? INK : tip || band ? w[v < 0 ? 3 : 2] : STEEL[v < -t * 0.3 ? 2 : v < t * 0.4 ? 1 : 0]);
    }
    g.rect(ox + c * 1 - 1, oy + s * 1 - 1, 3, 3, limb[3]);
    const hand = p.throwing ? [bx + fx * 11 - fy * 4, by - 3 + fy * 7] : [ox + c * 6 - 1, oy + s * 6];
    g.rect(hand[0] - 1, hand[1] - 1, 3, 3, limb[3]);
  };
  const cape = () => {
    const sway = run ? (f & 1 ? 1 : 0) : 0;
    for (let y = 0; y < 13; y++) { const w = 5 + y * 0.35, ox = bx - fx * (3 + y * 0.35); for (let x = -Math.floor(w); x <= w; x++) g.set(ox + x, by - 5 + y + (y > 10 ? sway : 0), accent[x < -w * 0.4 ? 3 : (x + y) % 5 === 0 ? 1 : 2]); }
  };
  const body = () => {
    if (skin.suit === "mage") { g.blob(bx, by, 6, 5.5, suit); for (let y = 0; y < 6; y++) g.rect(bx - 5 - y * 0.4, by + 1 + y, 11 + y * 0.8, 1, suit[y > 4 ? 0 : y > 2 ? 1 : 2]); }
    else g.blob(bx, by, skin.suit === "barbarian" ? 7.5 : 6.5, 6, suit, 2.4);
    if (skin.suit === "knight") for (const s of [-1, 1]) g.blob(bx + s * 7, by - 3, 2.6, 2.4, STEEL.concat([[214, 222, 240]]));
    if (skin.suit === "barbarian") for (let i = -5; i <= 5; i++) { g.set(bx + i, by - i * 0.7, limb[0]); g.set(bx + i, by - i * 0.7 + 1, limb[1]); }
    g.rect(bx - 5, by + 4, 11, 1, limb[0]);
    if (fy > 0) g.rect(bx - 1 + fx * 3, by + 4, 2, 1, accent[3]);
  };
  const head = () => {
    const [rx, ry, pow] = { capsule: [9, 8, 2.3], box: [8.5, 7.5, 7], cone: [7.5, 9, 2.1], ball: [10.5, 8, 2.1] }[skin.shape], top = hy - ry;
    const inside = (x: number, y: number) => Math.abs((x - hx) / (rx - 0.6)) ** pow + Math.abs((y - hy) / (ry - 0.6)) ** pow <= 1;
    const ears = skin.hat === "bunny" || skin.hat === "bear";
    if (ears) drawHat(top, rx);
    g.blob(hx, hy, rx, ry, suit, pow);
    if (fy > -0.6) {
      const px = hx + fx * rx * 0.5, py = hy + 1 + fy * 1.6, w = rx * (0.78 - 0.18 * Math.abs(fx)), h = 4.4;
      for (let y = -6; y <= 6; y++) for (let x = -10; x <= 10; x++) if ((x / w) ** 2 + (y / h) ** 2 <= 1 && inside(px + x, py + y)) g.set(px + x, py + y, y < -h * 0.4 && x < 0 ? [58, 64, 112] : GLASS);
      const e = (x: number, y: number, c = LIT) => { const X = Math.round(px + fx * 1.5 + x), Y = Math.round(py + y); if (inside(X, Y)) g.set(X, Y, c); };
      const gap = 1.6 + 2 * Math.max(0, fy) + 0.6 * (1 - Math.abs(fx));
      if (skin.face === "visor") for (let x = -4; x <= 4; x++) for (const y of [0, 1]) e(x, y, y ? [120, 200, 235] : LIT);
      else if (skin.face === "cyclops") for (let y = -1; y <= 2; y++) for (let x = -1; x <= 2; x++) { if ((x === -1 || x === 2) && (y === -1 || y === 2)) continue; e(x, y); }
      else for (const s of [-1, 1]) for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) {
        if (skin.face === "angry" && y === 0 && (s < 0 ? x === 1 : x === 0)) continue;
        e(s * gap + x - (s < 0 ? 1 : 0), y - 1);
      }
    }
    if (!ears) drawHat(top, rx);
  };
  const drawHat = (top: number, rx: number) => {
    const x = hx, A = accent;
    switch (skin.hat) {
      case "cap": g.blob(x, top + 2, rx - 1, 3.6, A); if (fy > -0.5) g.rect(x + fx * 7 - 5, top + 4 + fy * 1.5, 10, 2, A[1]); break;
      case "tophat": g.rect(x - 8, top + 1, 17, 2, A[2]); g.rect(x - 5, top - 7, 11, 8, A[1]); g.rect(x - 4, top - 7, 2, 7, A[3]); g.rect(x - 5, top - 1, 11, 2, suit[3]); break;
      case "crown": g.rect(x - 6, top - 1, 13, 4, A[2]); g.rect(x - 6, top + 2, 13, 1, A[0]); for (const i of [-6, -1, 4]) { g.rect(x + i, top - 4, 3, 3, A[2]); g.set(x + i + 1, top - 5, A[3]); } g.set(x, top + 1, [255, 70, 90]); break;
      case "horns": for (const s of [-1, 1]) for (let i = 0; i < 7; i++) g.rect(x + s * (rx - 1 + Math.sin(i / 2.6) * 3) - 1, top + 5 - i * 1.4, i > 4 ? 1 : 3, 2, A[i > 4 ? 3 : i > 2 ? 2 : 1]); break;
      case "antenna": g.rect(x, top - 5, 1, 6, STEEL[2]); g.blob(x, top - 6, 1.6, 1.6, A); break;
      case "mohawk": for (let i = -4; i <= 4; i++) g.rect(x + i - fx * 2, top - 5 + Math.abs(i) * 0.8, 1, 7 - Math.abs(i) * 0.6, A[i & 1 ? 2 : i < 0 ? 3 : 1]); break;
      case "party": for (let y = 0; y < 10; y++) g.rect(x - y * 0.5, top + 1 - 9 + y, y + 1, 1, y % 4 < 2 ? A[2] : suit[3]); g.rect(x - 1, top - 10, 3, 2, [255, 255, 255]); break;
      case "halo": for (let i = 0; i < 40; i++) { const t = (i / 40) * 6.283; g.set(x + Math.cos(t) * 7, top - 4 + Math.sin(t) * 2, A[Math.sin(t) > 0 ? 2 : 3]); } break;
      case "bunny": for (const s of [-1, 1]) { g.blob(x + s * 4, top - 3, 1.9, 6, A); g.rect(x + s * 4, top - 6, 1, 6, [255, 160, 190]); } break;
      case "wizard": for (let y = 0; y < 12; y++) g.rect(x - y * 0.45 + (y < 4 ? 2 : 0), top - 10 + y, y * 0.9 + 1, 1, A[y % 5 === 4 ? 3 : 2]); g.blob(x, top + 2, rx + 3, 1.8, A); g.rect(x - 5, top - 1, 11, 2, [255, 210, 80]); break;
      case "bear": for (const s of [-1, 1]) { g.blob(x + s * 7, top + 1, 3, 3, A); g.rect(x + s * 7 - 1, top + 1, 2, 2, A[0]); } break;
      case "helmet": g.blob(x, top + 3, rx, 5, A); g.rect(x - rx + 1, top + 7, rx * 2 - 1, 1, A[0]); for (let i = 0; i < 7; i++) g.rect(x - 1 - fx * i, top - 4 + i * 0.6, 3, 3, suit[i & 1 ? 1 : 2]); break;
    }
    if (skin.hat === "bear") g.blob(x, top + 3, rx - 1, 4, A);
  };

  if (skin.cape && fy > -0.2) cape();
  const behind = fy < -0.15 && p.mode !== "cheer";
  if (behind) gun();
  body();
  if (skin.cape && fy <= -0.2) cape();
  head();
  if (!behind) gun();
  if (p.flash) g.whiten();
  g.outline(INK);
  return g;
}

/**
 * A crate, rock and so on, with the middle of its foot in the middle of the picture. `r` is its radius and `h` its height
 * in pixels on the screen, `flat` how much circles on the ground are flattened, and `worn` 0-2 how cracked it is.
 */
export function obstacleSprite(look: string, color: string, r: number, h: number, flat: number, worn: number, white: boolean): HTMLCanvasElement {
  return cached(`obstacle${[look, color, r, h, flat, worn, white]}`, () => {
    const S = 2 * (Math.max(r, h + Math.ceil(r * flat)) + 3), g = new Px(S, S), m = S / 2, c = ramp(color), f = Math.round(r * flat);
    /** An upright cylinder with its own shading, from `y0` to `y1` pixels above the ground. */
    const drum = (rad: number, y0: number, y1: number, col: RGB[], top = col[3]) => {
      const e = Math.round(rad * flat);
      for (let x = -rad; x <= rad; x++) {
        const dip = Math.round(e * Math.sqrt(Math.max(0, 1 - (x / (rad + 0.4)) ** 2))), u = x / rad;
        for (let y = m - y1; y <= m - y0 + dip; y++) g.set(m + x, y, col[u < -0.55 ? 2 : u < -0.2 ? 3 : u < 0.45 ? 2 : u < 0.8 ? 1 : 0]);
        for (let y = -dip; y <= dip; y++) g.set(m + x, m - y1 + y, top);
      }
    };
    if (look === "crate") {
      const w = Math.round(r * 0.82), d = Math.round(w * flat), top = m - d - h, front = m + d - h;
      g.rect(m - w, top, w * 2, d * 2, c[2]);
      for (let y = 3; y < d * 2; y += 5) g.rect(m - w, top + y, w * 2, 1, c[1]);
      g.rect(m - w, front, w * 2, h, c[1]);
      for (let i = 0; i < d * 2; i++) g.rect(m - w + Math.round((i / (d * 2)) * w * 2) - 1, top + i, 3, 1, c[3]);
      for (const x of [m - w, m + w - 2]) { g.rect(x, top, 2, d * 2, c[3]); g.rect(x, front, 2, h, c[2]); }
      for (const y of [top, front - 2]) g.rect(m - w, y, w * 2, 2, c[3]);
      g.rect(m - w, front, w * 2, 1, c[0]);
      g.rect(m - w, front + h - 2, w * 2, 2, c[0]);
      g.rect(m - w + 3, front + Math.floor(h / 2), w * 2 - 6, 1, c[0]);
    } else if (look === "barrel") {
      drum(r, 0, h, c);
      const band = (y: number, col: RGB) => { for (let x = -r; x <= r; x++) g.set(m + x, m - y + Math.round(f * Math.sqrt(Math.max(0, 1 - (x / (r + 0.4)) ** 2))), col); };
      for (const k of [0.15, 0.85]) band(Math.round(h * k), c[0]);
      for (let i = 0; i < Math.max(2, Math.round(h * 0.25)); i++) band(Math.round(h * 0.42) + i, [255, 214, 90]);
      g.blob(m, m - h, r * 0.6, f * 0.6, [c[0], c[1], c[1], c[2]]);
      g.blob(m, m - h, r * 0.28, f * 0.28, [[214, 150, 40], [255, 214, 90], [255, 214, 90], [255, 246, 180]]);
    } else if (look === "pillar") {
      const base = Math.max(3, Math.round(h * 0.26));
      drum(r, 0, base, [c[0], c[1], c[1], c[2]]);
      drum(Math.round(r * 0.72), base, h - base, [c[0], c[1], c[1], c[2]]);
      for (const x of [-0.45, 0, 0.45]) g.rect(m + Math.round(x * r), m - h + base, 1, h - base * 2 + f - 1, c[0]);
      drum(r, h - base, h, [c[0], c[1], c[1], c[1]], c[3]);
      g.blob(m, m - h, r * 0.7, f * 0.7, [c[1], c[2], c[2], c[2]]);
    } else if (look === "hedge") {
      const w = Math.round(r * 0.9);
      g.blob(m, m, w, f * 0.9 + 1, [c[0], c[0], c[1], c[1]], 5);
      g.blob(m, m - h, w, f * 0.9, [c[1], c[1], c[2], c[2]], 5);
      for (let y = m - h - f; y <= m + f; y++) for (let x = m - w; x <= m + w; x++) {
        if (!g.has(x, y)) continue;
        const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, k = n - Math.floor(n), up = y < m - h + f * 0.7;
        if (k > 0.86) g.set(x, y, up ? c[3] : c[2]); else if (k < 0.12) g.set(x, y, up ? c[1] : c[0]);
      }
    } else {
      g.blob(m, m - h * 0.35, r, f + h * 0.35, c, 2.6);
      g.blob(m - r * 0.2, m - h * 0.75, r * 0.55, f * 0.5, [c[2], c[2], c[3], c[3]], 2.4);
      for (const [x, y, n] of [[0.35, 0, 5], [-0.45, 0.2, 4], [0.1, -0.5, 4]]) for (let i = 0; i < n; i++) g.set(m + x * r + i * 0.7, m + y * f + i, c[0]);
    }
    for (let i = 0; i < worn * 3; i++) {
      let a = i * 2.4 + 0.5, x = m, y = m - h * 0.7;
      for (let k = 0; k < r * 0.9; k++) { if (k % 4 === 3) a += Math.sin(i * 9.1 + k * 2.3); x += Math.cos(a); y += Math.sin(a) * flat; if (g.has(Math.round(x), Math.round(y))) g.set(x, y, INK); }
    }
    if (white) g.whiten();
    g.outline(INK);
    return g;
  });
}

/** A bedsheet ghost. `frame` 0-3 waves the hem, 4 is the boo. */
export function ghostSprite(color: string, dir: number, frame: number): HTMLCanvasElement {
  return cached(`ghost${color}${dir}:${frame}`, () => {
    const g = new Px(HERO, HERO), cx = HERO / 2, boo = frame === 4, a = (dir / DIRS) * Math.PI * 2, fx = Math.cos(a), fy = Math.sin(a), R = boo ? 11 : 9, top = boo ? 7 : 10;
    const r = ramp(color).map((c, i) => mix(c, [255, 255, 255], [0.15, 0.35, 0.55, 0.85][i]));
    g.blob(cx, top + R, R, R, r);
    for (let y = top + R; y < 38; y++) for (let x = -R; x <= R; x++) {
      const hem = 34 + Math.round(1.8 * Math.sin((x + frame * 2.2) * 0.95));
      if (y <= hem) g.set(cx + x, y, r[x < -R * 0.45 ? 3 : x < R * 0.4 ? 2 : x < R * 0.8 ? 1 : 0]);
    }
    if (boo) for (const s of [-1, 1]) g.blob(cx + s * 13, top + 9, 3, 3, r);
    if (fy > -0.6) {
      const x = cx + fx * 4, y = top + R + fy * 1.5;
      for (const s of [-1, 1]) g.rect(x + s * 3 - 1, y - 3, 2, 4, INK);
      g.rect(x - (boo ? 2 : 1), y + 4, boo ? 4 : 2, boo ? 5 : 2, INK);
    }
    g.outline(INK);
    return g;
  });
}

export const BOMB = 20;
export function bombSprite(color: string, hot: boolean, spark: number): HTMLCanvasElement {
  return cached(`bomb${color}${hot}${spark}`, () => {
    const g = new Px(BOMB, BOMB), c = ramp(color);
    g.blob(10, 12, 5, 5, hot ? [[150, 20, 40], [230, 50, 50], [255, 110, 70], [255, 240, 200]] : [[32, 30, 58], [48, 48, 84], [66, 70, 112], [210, 220, 245]]);
    g.rect(5, 12, 11, 2, c[2]);
    g.rect(9, 5, 3, 2, STEEL[2]);
    g.outline(INK);
    g.set(11, 3, STEEL[2]); g.set(12, 2, STEEL[2]);
    for (const [x, y] of spark ? [[13, 1], [12, 0], [14, 2]] : [[13, 0], [14, 1], [12, 1]]) g.set(x, y, spark ? [255, 240, 150] : [255, 150, 60]);
    return g;
  });
}

/** A glowing bolt pointing along `dir`. */
export function boltSprite(color: string, length: number, radius: number, dir: number): HTMLCanvasElement {
  return cached(`bolt${color}${length}${radius}${dir}`, () => {
    const S = 2 * Math.ceil(length / 2 + radius + 2), g = new Px(S, S), a = (dir / DIRS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = ramp(color);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - S / 2, dy = y + 0.5 - S / 2, u = Math.max(0, Math.abs(dx * c + dy * s) - length / 2), v = -dx * s + dy * c, d = Math.hypot(u, v);
      if (d <= radius) g.set(x, y, d < radius * 0.5 ? [255, 255, 255] : d < radius * 0.8 ? r[3] : r[2]);
    }
    g.outline(r[0]);
    return g;
  });
}

export const BOOM_FRAMES = 8;
export function boomSprite(radius: number, frame: number): HTMLCanvasElement {
  return cached(`boom${radius}:${frame}`, () => {
    const S = 2 * Math.ceil(radius * 1.15), g = new Px(S, S), u = frame / (BOOM_FRAMES - 1), R = radius * (0.45 + 0.6 * Math.sqrt(u)), hole = Math.max(0, u - 0.3) * 1.45 * R;
    const COL: RGB[] = [[255, 255, 255], [255, 240, 150], [255, 184, 64], [240, 96, 48], [160, 44, 66], [70, 44, 84]];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - S / 2, dy = y + 0.5 - S / 2, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
      const wob = 0.93 + 0.05 * Math.sin(a * 7 + radius) + 0.05 * Math.sin(a * 12 + frame * 0.8);
      if (d > R * wob || d < hole * (1 + 0.25 * Math.sin(a * 7 + 1))) continue;
      const heat = d / (R * wob) + u * 2.6 + ((x + y) & 1 ? 0.12 : 0);
      if (u > 0.75 && (x + y * 2 + frame) % 3 === 0) continue;
      g.set(x, y, COL[Math.max(0, Math.min(5, Math.floor(heat * 1.65)))]);
    }
    return g;
  });
}

/** Grey tile top, tinted per tile. Light rim at the top left, dark at the bottom right, a few specks. */
export function tileTop(S: number): HTMLCanvasElement {
  return cached(`tile${S}`, () => {
    const g = new Px(S, S), grey = (v: number): RGB => [v, v, v];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1;
      let edge = 9, side = 0;
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, d = 0.866 - (u * Math.cos(a) + v * Math.sin(a)); if (d < edge) { edge = d; side = -Math.cos(a) * 0.5 - Math.sin(a); } }
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, speck = n - Math.floor(n);
      g.set(x, y, grey(edge < 0.1 ? (side > 0 ? 255 : 128) : edge < 0.17 ? (side > 0 ? 222 : 176) : speck > 0.97 ? 176 : speck < 0.02 ? 236 : 206));
    }
    return g;
  });
}
export function squareTop(S: number): HTMLCanvasElement {
  return cached(`square${S}`, () => {
    const g = new Px(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, speck = n - Math.floor(n), v = x === S - 1 || y === S - 1 ? 138 : x === 0 || y === 0 ? 232 : speck > 0.97 ? 180 : speck < 0.02 ? 232 : 206;
      g.set(x, y, [v, v, v]);
    }
    return g;
  });
}
export function tileSide(): HTMLCanvasElement {
  return cached("side", () => {
    const g = new Px(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = y < 2 ? 168 : y < 7 ? 122 : y < 9 ? ((x + y) & 1 ? 122 : 82) : y < 13 ? 82 : (x + y) & 1 ? 82 : 52; g.set(x, y, [v * 0.9, v * 0.86, Math.min(255, v * 1.12)]); }
    return g;
  });
}
export function crackSprite(S: number): HTMLCanvasElement {
  return cached(`crack${S}`, () => {
    const g = new Px(S, S);
    for (let i = 0; i < 5; i++) {
      let a = i * 1.2566 + 0.4, x = S / 2, y = S / 2;
      for (let k = 0; k < S * 0.42; k++) { if (k % 4 === 3) a += Math.sin(i * 9.1 + k * 2.3) * 0.9; x += Math.cos(a); y += Math.sin(a); g.set(x, y, INK); if (k < 5) g.set(x + 1, y, INK); }
    }
    return g;
  });
}
export function brick(): HTMLCanvasElement {
  return cached("brick", () => {
    const g = new Px(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = y >> 2, bx = (x + (row & 1 ? 4 : 0)) & 7, v = y % 4 === 3 || bx === 7 ? 96 : y % 4 === 0 || bx === 0 ? 255 : 205;
      g.set(x, y, [v, v, v]);
    }
    return g;
  });
}
export function stars(sky: string, floor: string): HTMLCanvasElement {
  return cached(`stars${sky}${floor}`, () => {
    const S = 128, g = new Px(S, S), base = hex(sky), tint = mix(base, hex(floor), 0.2), far = mix(base, hex(floor), 0.1);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = (v: number) => (v / S) * 6.2832, n = Math.sin(k(x) + 1.3 * Math.sin(k(y))) + Math.sin(k(y) * 2 + Math.cos(k(x))) * 0.7 + (((x & 1) * 2 + (y & 1) * 3) % 4) * 0.1;
      g.set(x, y, n > 1.15 ? tint : n > 0.7 ? far : base);
    }
    let r = 7;
    for (let i = 0; i < 46; i++) { r = (r * 16807) % 2147483647; const x = r % S, y = (r >> 9) % S, c = mix(tint, [255, 255, 255], i % 5 === 0 ? 0.8 : 0.35); g.set(x, y, c); if (i % 11 === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + dx, y + dy, mix(tint, c, 0.45)); }
    return g;
  });
}

/** The character in the menu. */
export const paintHero: Painter = (c, color, skin, weapon, now, aim) => {
  const g = c.getContext("2d")!;
  if (c.width !== 85) { c.width = 85; c.height = 50; }
  g.clearRect(0, 0, c.width, c.height);
  const dir = Math.round((aim / (Math.PI * 2)) * 16) & 15, frame = (Math.floor(now * 1.6) & 1) * 2;
  g.drawImage(hero(color, skin, { dir, frame, mode: "idle", kick: false, flash: false, reload: false, throwing: false, gun: gunKind(weapon), gunColor: weapon?.color ?? "#dddddd" }), Math.round((c.width - HERO) / 2), 2);
};
