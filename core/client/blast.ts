/**
 * Computes the heavy Modern sounds sample by sample: guns, hits, explosions and the dash.
 * Pure number crunching without browser parts, so it can be tested and drawn outside the game.
 */
export interface Blast {
  /** Seconds. */
  length: number;
  /** Sharp first instant: level and how fast it dies out. */
  crack: [level: number, decay: number];
  /** Noise that gets darker: level, decay, and brightness from-to in Hz. */
  blast: [level: number, decay: number, from: number, to: number];
  /** Deep punch: level, decay, and pitch from-to in Hz. */
  punch: [level: number, decay: number, from: number, to: number];
  /** Falling laser tone: level, decay, pitch from-to in Hz, and how fast it falls. */
  laser?: [level: number, decay: number, from: number, to: number, fall: number];
  /** Rush of air that swells and passes: level, moment of the peak, width, and pitch start-peak-end in Hz. */
  whoosh?: [level: number, peak: number, width: number, start: number, top: number, end: number];
  /** Echo off distant walls. */
  echo: number;
  /** Overdrive. Higher is denser and louder. */
  drive: number;
}

export const BLASTS = {
  blaster: { length: 0.36, crack: [0.94, 0.004], blast: [0.97, 0.036, 7300, 1900], punch: [0.89, 0.045, 260, 75], laser: [0.64, 0.056, 2690, 344, 0.026], echo: 0.19, drive: 1.94 },
  minigun: { length: 0.2, crack: [0.92, 0.003], blast: [0.89, 0.022, 6700, 2100], punch: [0.72, 0.028, 290, 95], laser: [0.54, 0.028, 2210, 463, 0.014], echo: 0.12, drive: 1.93 },
  sniper: { length: 0.85, crack: [1.24, 0.006], blast: [1.14, 0.075, 9300, 1300], punch: [0.95, 0.08, 280, 55], laser: [0.8, 0.131, 4520, 240, 0.047], echo: 0.33, drive: 2.2 },
  shotgun: { length: 0.6, crack: [1.6, 0.008], blast: [1.7, 0.075, 11000, 1200], punch: [0.9, 0.07, 220, 55], laser: [0.45, 0.06, 2600, 200, 0.03], echo: 0.34, drive: 2.6 },
  launcher: { length: 0.6, crack: [1, 0.007], blast: [0.9, 0.06, 7000, 1000], punch: [0.9, 0.09, 190, 52], laser: [0.6, 0.12, 1500, 160, 0.07], whoosh: [1.1, 0.11, 0.09, 700, 3400, 1100], echo: 0.24, drive: 2.2 },
  hit: { length: 0.26, crack: [1.3, 0.005], blast: [1.6, 0.03, 10000, 2400], punch: [0.95, 0.05, 260, 80], echo: 0.12, drive: 2.3 },
  boom: { length: 1.5, crack: [1.4, 0.014], blast: [2, 0.28, 10000, 420], punch: [1, 0.22, 140, 38], echo: 0.45, drive: 2.6 },
  dash: { length: 0.42, crack: [0.2, 0.004], blast: [0.3, 0.03, 2500, 500], punch: [1.1, 0.07, 185, 52], whoosh: [1.3, 0.08, 0.07, 600, 3800, 700], echo: 0.12, drive: 1.7 },
} satisfies Record<string, Blast>;
export type BlastName = keyof typeof BLASTS;

export function renderBlast(b: Blast, rate: number): Float32Array<ArrayBuffer> {
  const n = Math.floor(b.length * rate), out = new Float32Array(n), dt = 1 / rate;
  const noise = () => Math.random() * 2 - 1, sweep = (from: number, to: number, t: number, fall: number) => to + (from - to) * Math.exp(-t / fall);
  let dark = 0, dark2 = 0, punchAt = 0, laserAt = 0, low = 0, band = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    let v = noise() * b.crack[0] * Math.exp(-t / b.crack[1]);

    // Two filters in a row, closing over time.
    const k = 1 - Math.exp(-2 * Math.PI * sweep(b.blast[2], b.blast[3], t, b.blast[1] * 1.2) * dt);
    dark += (noise() - dark) * k; dark2 += (dark - dark2) * k;
    // Darker noise is also quieter, so make up for that.
    v += (dark2 / Math.sqrt(Math.max(0.05, k))) * b.blast[0] * Math.exp(-t / b.blast[1]);

    punchAt += sweep(b.punch[2], b.punch[3], t, b.punch[1] * 0.35) * dt;
    v += Math.sin(punchAt * 2 * Math.PI) * b.punch[0] * Math.exp(-t / b.punch[1]);

    if (b.laser) {
      laserAt += sweep(b.laser[2], b.laser[3], t, b.laser[4]) * dt;
      // A tone that wobbles its own pitch has the metallic edge of a laser.
      v += Math.sin(laserAt * 2 * Math.PI + 1.8 * Math.sin(laserAt * 3.01 * Math.PI)) * b.laser[0] * Math.exp(-t / b.laser[1]);
    }
    if (b.whoosh) {
      const [level, peak, width, start, top, end] = b.whoosh, near = Math.exp(-(((t - peak) / (t < peak ? width * 0.6 : width * 1.5)) ** 2));
      const f = 2 * Math.sin(Math.PI * Math.min(0.2, ((t < peak ? start : end) + (top - (t < peak ? start : end)) * near) * dt));
      low += f * band;
      band += f * (noise() - low - 0.7 * band);
      v += band * 1.6 * level * near;
    }
    out[i] = v;
  }
  // Early reflections, each one duller than the last.
  const dry = out.slice();
  [0.023, 0.041, 0.067, 0.104, 0.151].forEach((s, e) => {
    const d = Math.floor(s * rate), soft = 0.5 / (e + 1);
    let mem = 0;
    for (let i = d; i < n; i++) { mem += (dry[i - d] - mem) * soft; out[i] += mem * b.echo * 1.6 * (1 - e * 0.14); }
  });
  let top = 0;
  for (let i = 0; i < n; i++) { out[i] = Math.tanh(out[i] * b.drive * 0.6); top = Math.max(top, Math.abs(out[i])); }
  const fade = Math.floor(n * 0.25);
  for (let i = 0; i < n; i++) out[i] *= (0.95 / top) * Math.min(1, i / (rate * 0.0006), (n - 1 - i) / fade);
  return out;
}
