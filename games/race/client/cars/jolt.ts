import type { Item } from "../../items.ts";

// What a knock does to a car and to whoever sits in it. The rules only know how fast a car goes; this is how it looks.
//
// A knock is a push on a few loose springs, so two knocks on top of each other just add up, and everything comes to rest by itself.

/** Something heavy on something soft: it goes too far, and comes back. */
export class Spring {
  v = 0; x = 0; private stiff: number; private slow: number;
  constructor(stiff: number, slow: number) { this.stiff = stiff; this.slow = slow; }
  step(to: number, dt: number): number { for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += ((to - this.x) * this.stiff - this.v * this.slow) * h; this.x += this.v * h; } return this.x; }
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wave = (u: number) => Math.sin(clamp(u, 0, 1) * Math.PI);
/** How far the wheels are from the middle: a car that leans stands on these. */
const WIDE = 0.82, LONG = 1.35;
/** Metres that a car may stay behind in that moment. The camera drives on, so more than this and it jumps into your face. */
const MOST = 0.8;
/** A hop falls faster than real, or it looks like the moon. */
const FALLS = 34;

export class Jolt {
  /** The car leans to the right, its nose goes up, and it turns away from where it drives. */
  roll = new Spring(215, 9.5); pitch = new Spring(240, 12); yaw = new Spring(170, 12);
  /** Shorter from nose to tail, or longer below zero. */
  crush = new Spring(430, 17);
  hop = 0; private hopV = 0;
  /** The picture stands still for a moment at a hard knock, and this many metres have to be made up for. */
  behind = 0; private hold = 0;
  /** The head of the driver is thrown to the right, and forward. */
  tip = new Spring(190, 10); nod = new Spring(210, 11);
  /** Seconds that the driver looks at somebody, and who that is. */
  stare = 0; who = ""; private late = 0;
  /** Seconds of a fist or a wave, and with which hand: 1 is the right one. */
  fist = 0; hand = 1; happy = false;
  /** Seconds of stars around the head, of a cone on top of it, and of smoke. */
  stars = 0; hat = 0; smoke = 0;
  /** What made it spin, and which way it goes over. */
  item: Item | "" = ""; way = 1; private spinning = false;
  /** Seconds that it still sits down before it shoots away, and how hard that will be. */
  private wind = 0; private power = 0;
  /** How it lies in the air during a spin. */ up = 0; over = 0; round = 0; dive = 0;

  get busy(): boolean { return Math.abs(this.roll.x) + Math.abs(this.pitch.x) + this.hop > 0.01; }

  /** Into a wall. `side` 1 is on the right, `p` how hard, 0..1. */
  wall(p: number, side: number, mine: boolean): void {
    const k = 0.25 + p * 0.75; this.roll.v -= side * 7.2 * k; this.pitch.v -= 4.4 * k; this.yaw.v += side * 2.2 * k; this.crush.v += 5.6 * k; this.jump(1.1 + 3.4 * k); this.tip.v += side * 9 * k; this.nod.v += 7 * k;
    if (p > 0.45) this.freeze(p, mine);
  }
  /** Against another car. `side` 1 has them on the right, `front` 1 right in front of you. */
  bump(p: number, side: number, front: number, id: string, mine: boolean, calm = false): void {
    const k = 0.3 + p * 0.7; this.roll.v -= side * 6.4 * k; this.pitch.v -= front * 4 * k; this.yaw.v += side * 1.6 * k * (front < 0 ? -1 : 1); this.crush.v += Math.abs(front) * 3.6 * k; this.jump(1 + 2.9 * k); this.tip.v += side * 8 * k; this.nod.v += front * 5 * k;
    if (p > 0.55) this.freeze(p * 0.8, mine);
    this.look(id, 0.9, 0.1); if (p > 0.4 && !calm) { this.fist = 0.95; this.hand = side < 0 ? -1 : 1; this.happy = false; }
  }
  /** Something from a box got you. */
  hit(item: Item, way: number, mine: boolean): void { this.item = item; this.way = way; this.stars = 2; this.fist = 0; this.nod.v += 6; if (item === "toy") this.smoke = 1.7; else if (item === "cone") this.hat = 1.9; this.freeze(1, mine); }
  /** Like a cat: first down at the back of its spring, then off. `k` 1 is the best there is. */
  launch(k: number): void { this.wind = 0.055; this.power = k; this.crush.v += 3.4 * k; this.pitch.v -= 2 * k; }
  look(id: string, seconds: number, late = 0): void { if (this.stare > 0.3 && this.who !== id) return; this.who = id; this.stare = seconds; this.late = late; }
  /** A hand in the air for somebody: friendly, or not at all. */
  sign(seconds: number, hand: number, happy: boolean): void { this.fist = seconds; this.hand = hand; this.happy = happy; }
  jump(v: number): void { this.hopV = Math.max(this.hopV, v); }
  private freeze(p: number, mine: boolean): void { this.hold = Math.max(this.hold, (mine ? 0.052 : 0.035) * Math.min(1, p)); }

  /** `spin` is how far the spin is, 0..1, and below zero when there is none. Returns true in the picture in which it is back on its wheels. */
  step(dt: number, speed: number, spin: number): boolean {
    this.stare = Math.max(0, this.stare - dt); this.late = Math.max(0, this.late - dt); this.fist = Math.max(0, this.fist - dt); this.stars = Math.max(0, this.stars - dt); this.hat = Math.max(0, this.hat - dt); this.smoke = Math.max(0, this.smoke - dt);
    // At the knock itself everything keeps the shape that it has for three pictures, only a bit crushed. After that it goes twice as fast to catch up.
    if (this.hold > 0) { this.hold -= dt; this.behind = Math.min(MOST, this.behind + speed * dt); dt *= 0.25; } else this.behind *= Math.exp(-dt * 13);
    let down = false; if (this.hop > 0 || this.hopV > 0) { this.hopV -= FALLS * dt; this.hop += this.hopV * dt; if (this.hop <= 0) { this.hop = 0; this.hopV = 0; down = true; } }
    if (this.wind > 0 && (this.wind -= dt) <= 0) { const k = this.power; this.pitch.v += 5.2 * k + 0.8; this.crush.v -= 7 * k; this.nod.v -= 7.5 * k; if (k > 0.9) this.jump(1.5); }
    if (spin >= 0) {
      this.spinning = true; const t = spin, soft = 1 - (1 - t) ** 1.6, w = this.way;
      // Quickly up, a long look around at the top, and down.
      if (this.item === "toy") { this.up = 1.1 * wave(t ** 0.72); this.over = w * Math.PI * 2 * (t * t * (3 - 2 * t)); this.up += 0.95 * Math.sin(this.over / 2) ** 2; this.round = w * Math.PI * 2 * soft; this.dive = 0.3 * wave(t * 1.4); }
      else { this.up = 0.85 * wave(t ** 0.75); this.over = w * 0.5 * wave(t); this.round = w * Math.PI * 2 * soft; this.dive = -0.42 * wave(t * 2.1) + 0.24 * wave((t - 0.45) * 1.8); }
    } else if (this.spinning) {
      // It comes down on two wheels, and rocks until it lies.
      this.spinning = false; this.up = this.over = this.round = this.dive = 0; this.roll.x = this.way * 0.36; this.roll.v = this.way * 0.6; this.pitch.v -= 1.6; down = true;
    }
    this.roll.step(0, dt); this.pitch.step(0, dt); this.yaw.step(0, dt); this.crush.step(0, dt); this.tip.step(0, dt); this.nod.step(0, dt); this.roll.x = clamp(this.roll.x, -0.6, 0.6); this.pitch.x = clamp(this.pitch.x, -0.4, 0.4); this.crush.x = clamp(this.crush.x, -0.16, 0.2); this.tip.x = clamp(this.tip.x, -0.75, 0.75); this.nod.x = clamp(this.nod.x, -0.5, 0.6);
    return down;
  }
  /** Metres that the middle goes up because the car stands on two of its wheels. */
  get lift(): number { return Math.abs(Math.sin(this.roll.x)) * WIDE + Math.abs(Math.sin(this.pitch.x)) * LONG; }
  get looks(): boolean { return this.stare > 0 && this.late <= 0; }
}
