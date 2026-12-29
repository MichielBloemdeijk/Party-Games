import * as THREE from "three";
import { GRADES, type Grade, type Mood } from "../../../core/client/film.ts";
import { LOOKS, type Look } from "../../../core/client/light.ts";
import type { Studio } from "../../../core/client/studio.ts";

/** One moment: its light, and how dark it is (0 to 1, for windows and lamps), how wet, how it rains, and how much it snows on the mountain. */
interface Moment { mood: Mood; look: Partial<Look>; night: number; wet: number; grade?: Partial<Grade> }
const GOLD: Moment = { mood: "dusk", night: 0.28, wet: 0, look: { hazeFrom: 130, hazeTo: 760, key: "#ffd6a0", power: 4.2, from: [-0.68, 0.46, 0.5], fill: 1.35, sky: "#b4ccfa", ground: "#8a8a72", top: "#3f74cc", mid: "#d8a0ac", horizon: "#ffd9a0", haze: "#f2c6aa", low: "#d99a86", clouds: 0.75, stars: 0, edge: "#ffd0a0" } };
const PINK: Moment = { mood: "dusk", night: 0.62, wet: 0, look: { hazeFrom: 110, hazeTo: 680, key: "#ffb088", power: 3.6, from: [-0.78, 0.33, 0.5], fill: 1.4, sky: "#a9a4f2", ground: "#80606e", top: "#38418f", mid: "#c0669a", horizon: "#ffac72", haze: "#dd8c90", low: "#b06a82", clouds: 0.8, stars: 0.25, edge: "#ffae8c" } };
const BLUE: Moment = { mood: "dusk", night: 0.92, wet: 0, look: { hazeFrom: 90, hazeTo: 600, key: "#d8b0c8", power: 2.2, from: [-0.7, 0.45, 0.5], fill: 1.35, sky: "#8a9cf0", ground: "#5a5070", top: "#1a2c6c", mid: "#4f569e", horizon: "#e08a8c", haze: "#7f709e", low: "#544c78", clouds: 0.7, stars: 0.7, edge: "#c8a0e0" } };
const NIGHT: Moment = { mood: "night", night: 1, wet: 0, grade: { saturation: 0.9 }, look: { hazeFrom: 80, hazeTo: 560, key: "#b4c6ff", power: 1.9, from: [-0.5, 0.72, 0.4], fill: 1.05, sky: "#7086ea", ground: "#33305c", top: "#0d1544", mid: "#2b3a80", horizon: "#6d66b4", haze: "#4a4c92", low: "#2a2858", clouds: 0.35, stars: 1, moon: 1 } };
const LATE: Moment = { mood: "night", night: 1, wet: 0, grade: { saturation: 0.9 }, look: { ...NIGHT.look, key: "#c4d2ff", from: [0.1, 0.8, 0.5], top: "#0b1038", mid: "#27327a", horizon: "#7a5fae", haze: "#4c4690", aurora: 0.55 } };
const STORM: Moment = { mood: "night", night: 0.9, wet: 1, grade: { saturation: 0.8, contrast: 1.12, exposure: 1 }, look: { hazeFrom: 30, hazeTo: 330, key: "#bccbe4", power: 1.4, from: [-0.4, 0.85, 0.3], fill: 1.4, sky: "#8496bc", ground: "#4a4658", stars: 0, moon: 0, clouds: 1, top: "#2c3750", mid: "#4d5a72", horizon: "#8490a4", low: "#3c4658", haze: "#6a768c", edge: "#c4d4ea" } };
const DAWN: Moment = { mood: "dusk", night: 0.45, wet: 0.25, look: { hazeFrom: 90, hazeTo: 700, key: "#ffb884", power: 3.8, from: [0.74, 0.4, 0.4], fill: 1.4, sky: "#a8c0fa", ground: "#86766e", top: "#4a78cc", mid: "#e8a0ac", horizon: "#ffd49a", haze: "#f4c0a8", low: "#d6a094", clouds: 0.6, stars: 0.1, edge: "#ffd4b0" } };
const MORNING: Moment = { mood: "day", night: 0.12, wet: 0, look: { hazeFrom: 150, hazeTo: 900, key: "#ffe6bc", power: 4.4, from: [0.62, 0.62, 0.4], fill: 1.1, top: "#3f86dc", mid: "#8ec2f0", horizon: "#ffe6c4", haze: "#e2e2de", low: "#c4d2d4", clouds: 0.6 } };
/** What a shift looks like while it goes on: at the start, halfway and at the end. */
const SHIFTS: Record<string, Moment[]> = { dusk: [GOLD, PINK, BLUE], night: [NIGHT, NIGHT, LATE], storm: [STORM, STORM, STORM], rush: [DAWN, MORNING, MORNING] };
const COLORS = ["key", "sky", "ground", "edge", "top", "mid", "horizon", "low", "haze"] as const, NUMBERS = ["power", "fill", "shine", "edgePower", "clouds", "stars", "aurora", "moon", "hazeFrom", "hazeTo"] as const;
interface Full { look: Look; grade: Grade; night: number; wet: number }
const full = (m: Moment): Full => ({ look: { ...LOOKS[m.mood], ...m.look }, grade: { ...GRADES[m.mood](), tilt: 0, ...m.grade }, night: m.night, wet: m.wet });
const A = new THREE.Color(), B = new THREE.Color();
function between(a: Full, b: Full, k: number): Full {
  if (k <= 0) return a; if (k >= 1) return b;
  const look = { ...a.look } as Look, mix = (p = 0, q = 0) => p + (q - p) * k;
  for (const c of COLORS) look[c] = `#${A.set(a.look[c] ?? a.look.horizon).lerp(B.set(b.look[c] ?? b.look.horizon), k).getHexString()}`;
  for (const n of NUMBERS) look[n] = mix(a.look[n], b.look[n]);
  look.from = a.look.from.map((v, i) => mix(v, b.look.from[i])) as Look["from"];
  const grade = { ...a.grade };
  for (const n of Object.keys(grade) as (keyof Grade)[]) { const p = a.grade[n], q = b.grade[n]; if (p instanceof THREE.Color) (grade as unknown as Record<string, unknown>)[n] = p.clone().lerp(q as THREE.Color, k); else (grade as unknown as Record<string, unknown>)[n] = mix(p as number, q as number); }
  return { look, grade, night: mix(a.night, b.night), wet: mix(a.wet, b.wet) };
}

/** The time of the day. A shift begins in the light of one hour and ends in that of another, and nothing ever jumps. */
export class Daylight {
  /** How dark it is, how wet the road is, and the light right now. */
  night = 0.28; wet = 0; look: Look = full(GOLD).look;
  exposure = 1;
  /** Goes up by one with every new light, so that others know when to change with it. */
  turn = 0;
  private all: Record<string, Full[]>; private now: Full; private wait = 0; private mirror = ""; private first = true;
  constructor(private studio: Studio) { this.all = Object.fromEntries(Object.entries(SHIFTS).map(([k, l]) => [k, l.map(full)])); this.now = this.all.dusk[0]; }
  static get start(): Look { return full(GOLD).look; }
  private at(weather: string, part: number): Full { const l = this.all[weather] ?? this.all.dusk, k = Math.max(0, Math.min(0.999, part || 0)) * (l.length - 1), i = Math.floor(k); return between(l[i], l[i + 1], k - i); }
  /** `part` is how much of the shift is over. In the rest it is `rest`, 0 to 1, on the way to the next shift. */
  update(weather: string, part: number, next: string, rest: number, dt: number): void {
    this.wait -= dt;
    if (this.wait > 0 && !this.first) return;
    this.wait = rest > 0 ? 0.05 : 0.4;
    const key = `${weather}${rest > 0.5 ? next : ""}`, aim = rest > 0 ? between(this.at(weather, 1), this.at(next, 0), rest * rest * (3 - 2 * rest)) : this.at(weather, part), jump = this.first || (rest <= 0 && this.mirror !== "" && !this.mirror.endsWith(weather));
    this.now = aim; this.night = aim.night; this.wet = aim.wet; this.look = aim.look; this.exposure = aim.grade.exposure; this.turn++; this.first = false;
    this.studio.film.set({ ...aim.grade }); this.studio.sky.set(aim.look);
    // The reflections cost a moment, so they only change now and then.
    this.studio.rig.set(aim.look, jump || key !== this.mirror); this.mirror = key;
  }
}
