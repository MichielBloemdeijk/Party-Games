// The bar lines meet the clock twice. Ten bars at 120 beats per minute bring us to
// ten seconds left. Six at 144 take us home, with the last three in double time.
export type Theme = "swing" | "bounce" | "chase" | "drive";
type Voice = "bass" | "keys" | "wood" | "pluck" | "kick" | "clap" | "shake";
export interface Note { left: number; voice: Voice; pitch: number; duration: number; gain: number }

/** On the clock: plain, red, flashing. */
export function urgency(left: number): 0 | 1 | 2 { return left > 0 && left <= 10 ? left <= 5 ? 2 : 1 : 0; }

// Roots in steps of the scale. In the tune, 0 is the root, 2 the third, 4 the fifth.
// Each character lasts an eighth. A dash gives the note room to ring.
const major = [0, 2, 4, 5, 7, 9, 11], minor = [0, 2, 3, 5, 7, 8, 10], dorian = [0, 2, 3, 5, 7, 9, 10];
const BAND = {
  swing: { bass: "0--4-7--", run: "42024124", key: 43, scale: dorian, swing: 0.045, roots: [0, 3, 0, 6, 2, 3, 5, 4], tune: ["4--20-4-", "-2-47---", "4--20-1-", "2-4--0--"] },
  bounce: { bass: "0--7-4--", run: "02472478", key: 41, scale: major, swing: 0.024, roots: [0, 3, 5, 4, 0, 1, 3, 4], tune: ["-2-4--7-", "4-2-0---", "-2-4-7-8", "7--4-2--"] },
  chase: { bass: "0-4--0--", run: "00240427", key: 45, scale: minor, swing: 0.036, roots: [0, 0, 5, 4, 0, 6, 3, 4], tune: ["0--201--", "---4-72-", "4--204--", "-4-2-1--"] },
  drive: { bass: "0--4--0-", run: "40742479", key: 40, scale: dorian, swing: 0, roots: [0, 2, 3, 6, 0, 3, 6, 4], tune: ["4-7--42-", "0--24---", "4-7--74-", "7--4-20-"] },
};

/** Time runs backwards on the page so joining late lands on the same beat. */
export function score(theme: Theme, low: boolean, from = 30): Note[] {
  const B = BAND[theme], notes: Note[] = [];
  for (let bar = -Math.ceil((Math.max(10, from) - 10) / 2); bar < 6; bar++) {
    const fast = bar >= 0, last = bar >= 3, eighth = fast ? 5 / 24 : 1 / 4, start = 10 - bar * 8 * eighth;
    const i = ((bar % 8) + 8) % 8, root = last ? [3, 5, 4][bar - 3] : B.roots[i], line = B.tune[i % 4];
    const pitch = (n: number) => B.key + B.scale[(root + n) % 7] + 12 * Math.floor((root + n) / 7);
    const add = (voice: Voice, at: number, pitch: number, length: number, gain: number) => {
      const left = start - at * eighth - (at % 2 === 1 && !last ? B.swing : 0);
      // A breath before the whistle, including all the tails.
      const duration = Math.min(eighth * length, left - 0.18);
      if (duration > 0.04 && left <= from) notes.push({ left, voice, pitch, duration, gain });
    };
    const lowNote = pitch(0) - (pitch(0) > 48 ? 12 : 0);
    for (let e = 0; e < 8; e++) {
      if (!(e % (fast ? 2 : 4))) add("kick", e, 0, 1.12, fast ? 0.19 : 0.14);
      // Crumble's heartbeat: a softer stroke just behind the main one.
      if (theme === "drive" && fast && e % 4 === 0) add("kick", e + 0.75, 0, 0.83, 0.112);
      if (e % 4 === 2) add("clap", e, 0, 0.56, 0.095);
      if (!low && (fast || e % 2)) add("shake", e, 0, 0.31, e % 2 ? 0.044 : 0.022);
      const bass = B.bass[e];
      if (bass !== "-") add("bass", e, lowNote + pitch(+bass) - pitch(0), e === 0 ? 1.9 : 0.88, e === 0 ? 0.16 : 0.13);
      else if (fast && (e === 2 || e === 7)) add("bass", e, lowNote + (e === 7 ? 12 : 0), 0.73, 0.1);
      if (!low && (e === 1 || e === 6)) {
        for (const n of [2, 4]) add("keys", e, pitch(n) + 12, 1.6, 0.038);
      }
      if (last) {
        // The small answer becomes a rising run in the last five seconds.
        const step = bar === 5 ? [0, 2, 0, 4, 2, 4, 7, 7][e] : +B.run[e];
        add(theme === "swing" || theme === "bounce" ? "wood" : "pluck", e, pitch(step) + 12, 1.19, 0.087);
        if (e % 2 || (!low && e === 6)) add("pluck", e + 0.5, pitch(e % 2 ? 2 : 4) + 12, 0.57, 0.066);
      } else if (line[e] !== "-" && (fast || bar >= -4 || i % 4 < 2)) {
        add(theme === "drive" || theme === "chase" ? "pluck" : "wood", e, pitch(+line[e]) + 12, line[e + 1] === "-" ? 2.2 : 1.1, fast ? 0.106 : 0.091);
      }
    }
    if (bar === -1 || bar === 2 || bar === 5) for (const e of [6.5, 7, 7.5]) add("clap", e, 0, 0.42, 0.04 + (e - 6) * 0.034);
  }
  return notes.sort((a, b) => b.left - a.left);
}

/** Only plan the next few notes. A late picture skips notes, a new deadline cancels them. */
export class Conductor {
  private end = -1;
  private left = -1;
  private index = 0;

  reset(): void { this.end = this.left = -1; this.index = 0; }

  update(now: number, left: number, notes: Note[], fade: () => void, play: (n: Note, at: number) => void): void {
    const delta = now + left - this.end;
    // An open socket can miss a whole second. Do not finish the tune on a frozen clock.
    if (left === this.left && delta > 0.28) return;
    if (left !== this.left) {
      if (this.end < 0 || Math.abs(delta) > 0.28) {
        if (this.end >= 0) fade();
        this.index = 0;
        this.end = now + left;
      } else this.end += delta * 0.12;
      this.left = left;
    }
    while (this.index < notes.length) {
      const n = notes[this.index], at = this.end - n.left;
      if (at > now + 0.2) return;
      this.index++;
      if (at >= now - 0.045) play(n, Math.max(at, now));
    }
  }
}
