import { speedOf, lapAt } from "./drive.ts";
import type { RaceSim } from "./sim.ts";
import type { Player } from "./schema.ts";
import { ahead } from "./track.ts";

// Who is where: laps, sectors, places, gaps in seconds, slipstream and the wing.

/** Metres between two moments that are remembered of everybody, to know the gaps in seconds. */
const MARK = 10;
/** Seconds that somebody has to stay in front before everybody hears that they went past. */
const CLEAR = 0.25;
/** What the race remembers of one car. */
export class Run {
  /** Metres since the start line, all laps together. Below 0 on the grid. */
  far = 0; last = 0;
  /** Seconds of the race at every MARK metres. */
  readonly marks: number[] = [];
  lapFrom = 0; sectorFrom = 0; sector = 0;
  /** Whether this lap and this sector were driven from their beginning. Whoever comes in halfway has no time yet. */
  wholeLap = true; wholeSector = true;
  bestSectors = [Infinity, Infinity, Infinity];
  finished = 0; passed = -9;
  /** Whom this one just went past, and when. Only when it lasts is it news. */
  over = ""; overAt = 0;
  pulled = false; seen = 0; quiet = 0;
}
const mark = (r: Run, far: number): number => {
  const k = far / MARK, i = Math.floor(k), a = r.marks[i], b = r.marks[i + 1];
  return a === undefined ? NaN : b === undefined ? a : a + (b - a) * (k - i);
};

export class Order {
  readonly runs = new Map<string, Run>();
  /** Seconds since the lights went out. */
  time = 0;
  /** Best first. */
  list: string[] = [];
  /** Who finished, in order. */
  done: string[] = [];
  leads = 0; passes = 0;
  private bestSectors = [Infinity, Infinity, Infinity]; private beat = 0;
  private sim: RaceSim;
  constructor(sim: RaceSim) { this.sim = sim; }

  add(id: string, p: Player, far: number): void {
    const r = new Run(), was = this.runs.get(id);
    r.wholeLap = r.wholeSector = far <= 0 && this.time <= 0;
    // Somebody who was here before in this race.
    if (was) { r.bestSectors = was.bestSectors; r.finished = was.finished; }
    r.far = p.far = far; r.last = lapAt(this.sim.track, p); r.lapFrom = r.sectorFrom = this.time; r.sector = Math.max(0, Math.floor((far / this.sim.track.length) * 3)); r.quiet = 0;
    this.runs.set(id, r); if (!this.list.includes(id)) this.list.push(id);
  }
  /** Somebody left. With `all` they do not come back. */
  drop(id: string, all: boolean): void {
    this.list = this.list.filter((o) => o !== id);
    if (all) { this.runs.delete(id); this.done = this.done.filter((o) => o !== id); }
  }
  get goal(): number { return this.sim.state.laps * this.sim.track.length; }
  run(id: string): Run { return this.runs.get(id)!; }
  /** Seconds that `a` is behind `b`. */
  between(a: string, b: string): number {
    const ra = this.runs.get(a), rb = this.runs.get(b);
    if (!ra || !rb) return 0;
    const at = mark(rb, Math.max(0, ra.far));
    return Number.isNaN(at) ? 0 : Math.max(0, this.time - at);
  }

  /** Call after everybody moved. */
  tick(dt: number): void {
    const sim = this.sim, s = sim.state, t = sim.track, L = t.length, goal = this.goal, endless = sim.mode.winBy === "none";
    this.time += dt;
    const there: { id: string; p: Player; at: number }[] = [];
    for (const [id, p] of s.players) {
      const r = this.runs.get(id);
      if (!r || !p.inGame) continue;
      const now = lapAt(t, p), step = ahead(t, r.last, now), before = r.far, v = Math.max(1, speedOf(p));
      r.far += step; r.last = now; p.far = r.far;
      if (p.time) continue;
      for (let k = r.marks.length; k * MARK <= r.far; k++) r.marks[k] = this.time - Math.min(dt, (r.far - k * MARK) / v);
      const lap = Math.max(1, Math.floor(r.far / L) + 1);
      // Sectors, also over the line.
      while (r.far >= ((r.sector + 1) * L) / 3 && before < r.far) {
        const at = this.time - Math.min(dt, (r.far - ((r.sector + 1) * L) / 3) / v), n = r.sector % 3, took = at - r.sectorFrom, best = !r.wholeSector ? 0 : took < this.bestSectors[n] ? 2 : took < r.bestSectors[n] ? 1 : 0;
        if (r.wholeSector) { r.bestSectors[n] = Math.min(took, r.bestSectors[n]); this.bestSectors[n] = Math.min(took, this.bestSectors[n]); sim.emit({ k: "sector", id, n, t: took, best }); }
        r.sectorFrom = at; r.sector++; r.wholeSector = true;
        if (n === 2) {
          const all = at - r.lapFrom, whole = r.wholeLap, mine = whole && (!p.best || all < p.best), record = whole && (!s.record || all < s.record);
          if (mine) p.best = all;
          if (record) { s.record = all; s.recordBy = id; }
          r.lapFrom = at; r.wholeLap = true;
          if (whole) sim.emit({ k: "lap", id, n: lap - 1, t: all, best: record ? 2 : mine ? 1 : 0 });
          if (!endless && r.far >= goal && !r.finished) { r.finished = p.time = at; there.push({ id, p, at }); }
          }
        // A race of one lap has a finale too: the last third.
        if (!endless && !s.final && !r.finished && (s.laps > 1 ? lap === s.laps && n === 2 : r.sector === 2)) { s.final = true; sim.emit({ k: "last", id }); }
      }
      p.lap = endless ? Math.min(250, lap) : Math.min(s.laps, lap); p.lapTime = this.time - r.lapFrom;
    }
    // Two in the same step: whoever was there first, to the thousandth.
    for (const { id } of there.sort((a, b) => a.at - b.at)) { this.done.push(id); sim.finished(id, this.done.length); }
    this.sort(dt);
  }
  /** The race is over, and somebody is still on the way: they get the time that they were going to have. */
  close(): void {
    const { players } = this.sim.state; let last = 0;
    for (const id of this.list) {
      const p = players.get(id), r = this.runs.get(id);
      if (!p || !r) continue;
      if (!p.time) { p.came = -1; p.time = Math.max(last + 0.01, this.time + Math.max(0, this.goal - r.far) / Math.max(20, Math.min(50, (r.far + 30) / Math.max(1, this.time)))); p.gap = p.time - (players.get(this.list[0])!.time || p.time); }
      last = p.time;
    }
  }

  private sort(dt: number): void {
    const s = this.sim.state, here = (id: string) => { const p = s.players.get(id); return !!p?.inGame && this.runs.has(id); };
    const rank = (id: string) => { const n = this.done.indexOf(id); return n >= 0 ? 1e6 - n : this.runs.get(id)?.far ?? -1e6; }, was = this.list[0];
    this.list = this.list.filter(here).sort((a, b) => rank(b) - rank(a));
    const lead = this.runs.get(this.list[0])?.far ?? 0;
    if (was && was !== this.list[0] && this.time > 3) this.leads++;
    this.beat -= dt; const count = this.beat <= 0; if (count) this.beat = 0.1;
    this.list.forEach((id, n) => {
      const p = s.players.get(id)!, r = this.runs.get(id)!;
      if (p.place && n + 1 < p.place && this.time > 3 && !p.time) { this.passes += p.place - n - 1; r.over = this.list[n + 1] ?? ""; r.overAt = this.time; }
      if (r.over) {
        // Two cars side by side change places many times. That is one pass: when it is clear, or after a moment.
        const q = this.runs.get(r.over); if (!q || p.time || q.far > r.far || s.players.get(r.over)?.time) r.over = "";
        else if (this.time - r.overAt > CLEAR || r.far - q.far > 2) { if (this.time - r.passed > 1) { r.passed = this.time; this.sim.emit({ k: "pass", id, of: r.over, n: n + 1 }); } r.over = ""; }
      }
      if (p.place !== n + 1) p.place = n + 1;
      p.help = this.help(lead - r.far, n ? this.runs.get(this.list[n - 1])!.far - r.far : 0);
      if (!count) return;
      p.gap = p.time ? p.time - (s.players.get(this.list[0])!.time || p.time) : n ? this.between(id, this.list[0]) : 0;
      p.ahead = n ? (p.time ? p.time - (s.players.get(this.list[n - 1])?.time ?? 0) : this.between(id, this.list[n - 1])) : 0;
    });
    this.tow(dt);
  }

  /** The help for whoever is behind. With few cars nobody else brings you back, so then it is stronger, but it stops just before you are there: the last bit is yours. */
  private help(behind: number, next: number): number {
    const R = this.sim.rules, few = this.list.length <= 4, more = (few ? R.fewHelp : 1) * (this.sim.state.final ? R.lastHelp : 1), k = Math.max(0, Math.min(1, behind / (few ? R.fewGap : R.catchGap)));
    // Alone on the road is no fun, so the way back to the others is a bit shorter.
    const lone = this.time > 5 ? R.loneHelp * Math.max(0, Math.min(1, next / R.loneFrom - 1)) : 0;
    return (more > 1 ? more * Math.min(k, Math.max(0, (next - 8) / 24)) : k) + lone;
  }

  /** Slipstream and wing. */
  private tow(dt: number): void {
    // With two or three cars nobody else keeps you in the race, so the air helps from further away.
    const { sim } = this, s = sim.state, R = sim.content.drive.main, t = sim.track, long = R.draftLong * (this.list.length <= 3 ? sim.rules.fewDraft : 1) * (s.final ? sim.rules.lastDraft : 1);
    for (const id of this.list) {
      const p = s.players.get(id)!, c = Math.cos(p.aim), n = Math.sin(p.aim), v = speedOf(p);
      let most = 0;
      if (v > 25 && !p.time) for (const o of this.list) {
        if (o === id) continue;
        const q = s.players.get(o)!, dx = q.x - p.x, dy = q.y - p.y, f = dx * c + dy * n;
        if (f < 3 || f > long || Math.abs(q.z - p.z) > 3 || q.ghost > 0 || speedOf(q) < 20) continue;
        const side = Math.abs(dy * c - dx * n);
        if (side < R.draftWide) most = Math.max(most, Math.min(1, 1.35 * (1 - f / long)) * Math.min(1, 1.6 * (1 - side / R.draftWide)));
      }
      p.draft += (most - p.draft) * Math.min(1, dt * 6); if (p.draft < 0.01) p.draft = 0;
      const now = lapAt(t, p), zone = !p.path && t.wings.some((w) => ahead(t, w.from, now) >= 0 && ahead(t, now, w.to) > 0);
      const open = zone && !p.time && this.time > 6 && p.place > 1 && (p.wing || (p.ahead > 0 && p.ahead < R.wingGap));
      if (open && !p.wing) sim.emit({ k: "wing", id });
      if (p.wing !== open) p.wing = open;
    }
  }
}
