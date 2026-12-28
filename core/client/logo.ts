import * as THREE from "three";
import { LETTERS } from "./letters.ts";
import { Clay } from "./clay.ts";

/** How deep a letter is, in the measure of the letters: 700 is the height. */
const DEEP = 190;
const shapes = (letter: string) => {
  const [, outs, holes] = LETTERS[letter], line = (p: number[]) => { const v: THREE.Vector2[] = []; for (let i = 0; i < p.length; i += 2) v.push(new THREE.Vector2(p[i], p[i + 1])); return v; };
  return outs.map((o, i) => { const s = new THREE.Shape(line(o)); if (!i) for (const h of holes) s.holes.push(new THREE.Path(line(h))); return s; });
};
/** One heavy letter: a bright front with a lighter edge, on a dark plate that is a bit bigger. It stands on y = 0, in the middle of x. */
function letter(ch: string, low: string, high: string, plate: string, tall: number): THREE.Group {
  const k = tall / 700, clay = new Clay(), wide = LETTERS[ch][0];
  const cut = (depth: number, size: number, thick: number) => new THREE.ExtrudeGeometry(shapes(ch), { depth, bevelEnabled: true, bevelSize: size, bevelThickness: thick, bevelSegments: 3, curveSegments: 1 }).translate(-wide / 2, 0, 0).scale(k, k, k);
  const front = cut(DEEP * 0.5, -6, 22), back = cut(DEEP * 0.62, 40, 20);
  clay.add(back, plate, 0, 0, -DEEP * 0.5 * k, { top: plate });
  clay.add(front, low, 0, 0, DEEP * 0.22 * k, { top: high });
  front.dispose(); back.dispose();
  return clay.bake();
}

interface Piece { obj: THREE.Group; at: THREE.Vector3; turn: number; wait: number; y: number; v: number; tilt: number; tiltV: number; row: number }
/** The word on top, in colours, and the long one that it stands on. */
const BIG = "SWARM", LONG = "CONVERGENCE";
const BRIGHT = [["#f0304f", "#ff7d7a"], ["#f5701d", "#ffae4a"], ["#f7b412", "#ffe26b"], ["#1fae6b", "#7ce8a0"], ["#1f8fe6", "#74d2ff"]];
/** The name of the game as solid letters that stand on the planet. `reset` lets them fall from the sky, one after the other. */
export class Logo {
  readonly obj = new THREE.Group();
  private all: Piece[] = [];
  private time = 0;
  /** A letter hits the ground: where, and whether it is the last one. */
  onLand: (x: number, y: number, last: boolean) => void = () => {};

  /** `round` is the radius of the planet it stands on, so that the word follows the ground. */
  constructor(round: number) {
    const row = (word: string, tall: number, y: number, gap: number, color: (i: number) => [string, string, string]) => {
      const k = tall / 700, widths = [...word].map((c) => LETTERS[c][0] * k), kern = [...word].map((c, i) => (["WA", "AR"].includes(word[i - 1] + c) ? -0.05 * tall : 0));
      let x = -(widths.reduce((a, w, i) => a + w + kern[i], 0) + gap * (word.length - 1)) / 2;
      [...word].forEach((c, i) => {
        x += kern[i];
        const mid = x + widths[i] / 2, a = mid / (round + y), obj = letter(c, ...color(i), tall); x += widths[i] + gap;
        this.all.push({ obj, at: new THREE.Vector3(Math.sin(a) * (round + y), Math.cos(a) * (round + y) - round, 0), turn: -a, wait: 0, y: 0, v: 0, tilt: 0, tiltV: 0, row: word === BIG ? 1 : 0 });
        this.obj.add(obj);
      });
    };
    row(LONG, 1.5, 1.42, 0.17, () => ["#ffdf9e", "#fffaf0", "#3a2178"]);
    row(BIG, 2.9, 3.28, 0.3, (i) => [BRIGHT[i][0], BRIGHT[i][1], "#241653"]);
    this.reset(true);
  }
  /** Back into the sky, or on their place at once. */
  reset(done = false): void {
    this.time = 0;
    this.all.forEach((p, i) => { const n = LONG.length; p.wait = 0.25 + (i < n ? i * 0.05 : 0.68 + (i - n) * 0.14); p.y = done ? 0 : 17; p.v = 0; p.tilt = done ? 0 : (i % 2 ? 0.5 : -0.5); p.tiltV = 0; });
  }
  /** Pushes the letters, for a click or the start. */
  bounce(power = 4): void { this.all.forEach((p, i) => { if (p.y <= 0) { p.v = -power * (0.7 + 0.3 * ((i * 7) % 5) / 5); p.y = 0.001; p.tiltV += (i % 2 ? 1 : -1) * power * 0.35; } }); }
  /** The top of a letter of the first word, for somebody who sits there. */
  seat(i: number): { x: number; y: number; turn: number } { const p = this.all[LONG.length + i], up = 2.97; return { x: p.at.x - Math.sin(p.turn) * up, y: p.at.y + Math.cos(p.turn) * up + p.y, turn: p.turn + p.tilt }; }
  update(dt: number): void {
    this.time += dt;
    this.all.forEach((p, i) => {
      if (this.time > p.wait && p.y > 0) {
        p.v += 46 * dt; p.y -= p.v * dt;
        if (p.y <= 0) { p.y = 0; if (p.v > 3) { this.onLand(p.at.x, p.at.y, i === this.all.length - 1); p.y = 0.0001; p.tiltV += (i % 2 ? 2.2 : -2.2) * Math.min(1, p.v / 20); p.v *= -0.22; } else p.v = 0; }
      }
      p.tiltV += (-p.tilt * 130 - p.tiltV * 9) * dt; p.tilt += p.tiltV * dt;
      p.obj.position.set(p.at.x, p.at.y + p.y, p.row ? -0.12 : 0.12); p.obj.rotation.z = p.turn + p.tilt;
    });
  }
}
