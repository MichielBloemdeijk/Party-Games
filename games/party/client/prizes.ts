import { TEAM_COLORS } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { again, head, type Someone } from "../../../core/client/game-bits.ts";
import { Triumph, type Shot } from "../../../core/client/game-hero.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { sounds } from "../../../core/client/game-sounds.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import type { Tournament } from "../tournament.ts";

/** Somebody with what they collected. */
export interface Star extends Someone { members?: Someone[]; points: number; won: number; /** What decided it when somebody has just as many points. */ why: string }
/** One moment of the ceremony: a drum roll in the dark, and then who it is. 1 is the winner, 0 the whole order. */
interface Beat { at: number; place: number; lit: boolean }

/** Seconds: the drum before third and second, how long you look at them, and the same for the winner. */
const ROLL = 0.95, LOOK = 1.9, LAST = 1.9, SHINE = 4.4;

/** The end of a whole party. The lights go out, then third, second, and the winner with the cup and fireworks. Only after that the order, and the buttons. */
export class Prizes {
  tournament?: Tournament;
  readonly root = el("div", { className: "gh-end prizes", hidden: true });
  private triumph: Triumph | null = null;
  private readonly words = el("div", { className: "gh-name" });
  private readonly shot: Shot = { left: 0, right: 1, top: 0, feet: 1 };
  private beats: Beat[] = []; private beat = -1; private t = 0; private next = 0;
  constructor() { this.root.addEventListener("pointerdown", () => this.skip()); }

  get on(): boolean { return !this.root.hidden; }
  /** Everybody has seen who won, so there may be buttons. */
  get done(): boolean { return this.on && this.beats[this.beat]?.place === 0; }
  clear(): void { if (this.on) { this.root.hidden = true; this.triumph?.paper.clear(); this.root.replaceChildren(); } }
  start(people: number): void {
    people = this.tournament?.scores.length || people;
    this.triumph ??= new Triumph(); this.triumph.dark();
    this.root.className = "gh-end prizes"; this.words.replaceChildren(); this.root.replaceChildren(this.triumph.root, this.words); this.root.hidden = false;
    this.t = 0; this.beat = -1; this.beats = [];
    let at = 0.5;
    for (const place of [3, 2]) if (people >= place) { this.beats.push({ at, place, lit: false }, { at: at + ROLL, place, lit: true }); at += ROLL + LOOK; }
    this.beats.push({ at, place: 1, lit: false }, { at: at + LAST, place: 1, lit: true }, { at: at + LAST + SHINE, place: 0, lit: true });
  }
  /** To the next face, for whoever can't wait. */
  skip(): void { const n = this.beats.find((b, i) => i > this.beat && b.lit); if (n && this.t < n.at) this.t = n.at; }

  /** `all` is everybody, the best first. */
  draw(dt: number, all: Star[], me: string): void {
    if (!this.on || !all.length) return;
    const t = this.tournament;
    if (t?.teams) all = t.scores.map((s, i) => {
      const members = all.filter((p) => t.sides[p.id] === s.team).map((p) => ({ ...p, place: i + 1 }));
      const next = t.scores[i + 1], why = s.points !== next?.points ? "" : s.won !== next.won ? "Won more rounds" : s.gain !== next.gain ? "Better final" : "Won the coin toss";
      return { id: `team${s.team}`, name: `${TEAM_NAMES[s.team]} team`, members, color: TEAM_COLORS[s.team], skin: members[0].skin, points: s.points, won: s.won, place: i + 1, why };
    });
    this.t += dt;
    let n = this.beat; while (n + 1 < this.beats.length && this.t >= this.beats[n + 1].at) n++;
    if (n !== this.beat) { this.beat = n; this.turn(this.beats[n], all, me); }
    const b = this.beats[this.beat], W = innerWidth, H = innerHeight, up = W < H, s = this.shot, T = this.triumph!, first = all[0];
    const place = b?.place ?? 3, list = place === 0, high = H * (list ? up ? 0.36 : 0.425 : place > 1 ? 0.44 : H < 520 ? 0.36 : 0.42);
    s.only = b?.lit ? Math.max(1, place) : 9; s.cup = place < 2; s.left = 0; s.right = list && !up ? W * 0.52 : W; s.hang = list && up;
    // The cup is above the winner, so they start lower. Next to the list their name is below them, and the number on the step stays free.
    s.top = H * (list ? up ? 0.13 : 0.155 : place > 1 ? 0.11 : up ? 0.19 : 0.155); s.feet = s.top + high;
    // Nobody is on the stand while the drum rolls.
    T.draw(b?.lit && place < 2 ? first.members ?? [first] : [], b?.lit ? all.slice(1, 3).filter((p) => place < 2 || p.place === place).flatMap((p) => p.members ?? [p]) : [], first.color, s, dt);
    if (b?.lit && place < 2 && this.t > this.next && this.t < this.beats.at(-1)!.at + 7) {
      this.next = this.t + 0.3 + Math.random() * 0.45;
      // Never in front of their face.
      const x = W * (0.06 + Math.random() * (list && !up ? 0.42 : 0.88)), d = x - T.winner.head.x, off = Math.min(W * 0.3, H * 0.2);
      T.paper.burst(Math.abs(d) < off ? T.winner.head.x + Math.sign(d || 1) * off * 1.3 : x, H * (0.07 + Math.random() * 0.3), ["#ffd34d", first.color, "#ff5a8a", "#4cc9f0", "#7dff8f"][Math.floor(Math.random() * 5)]);
      sounds.burst();
    }
  }
  private turn(b: Beat, all: Star[], me: string): void {
    const p = all[Math.max(0, b.place - 1)], who = p.id === me ? "You" : p.name, wide = who.length > 14 ? "long" : who.length > 8 ? "mid" : "";
    const sum = el("p", { className: "gh-spoils" }, sign("star"), `${p.points} ${p.points === 1 ? "point" : "points"}`, el("small", {}, p.why || `${p.won} ${p.won === 1 ? "game" : "games"} won`));
    if (b.place === 0) return this.list(all, me);
    if (!b.lit) {
      this.triumph!.dark(); sounds.roll(b.place === 1 ? LAST : ROLL);
      this.words.replaceChildren(el("em", { className: "wait" }, ...(b.place === 1 ? [el("span", {}, "And the winner"), el("i", {}, "is…")] : [el("span", {}, b.place === 2 ? "Second place" : "Third place")])));
      return;
    }
    if (b.place > 1) {
      this.triumph!.root.classList.add("lit"); this.triumph!.root.style.setProperty("--glow", p.color); sounds.stamp(); sounds.up();
      this.words.replaceChildren(el("b", { className: wide }, who), sum);
    } else {
      this.triumph!.begin(p.color, true); sounds.fanfare(); sounds.go(); this.next = this.t + 0.5;
      this.words.replaceChildren(el("b", { className: wide }, who), el("em", {}, `${p.id === me ? "win" : "wins"} the ${this.tournament ? "cup" : "party"}!`), sum);
    }
    again(this.root, "in");
  }
  private list(all: Star[], me: string): void {
    const most = Math.max(1, all[0].points);
    const rows = all.map((p, i) => {
      const mine = p.id === me || p.members?.some((q) => q.id === me);
      const faces = p.members ? el("div", { className: "team-heads" }, ...p.members.map(head)) : head(p);
      const e = el("div", { className: `gh-line-up${mine ? " me" : ""}${i ? "" : " first"}` }, el("b", { className: "nr" }, String(p.place)), faces, el("div", { className: "bar" }, el("i"), el("span", {}, p.id === me ? "You" : p.name, ...(p.why ? [el("small", {}, p.why)] : []))), el("b", { className: "how" }, String(p.points)));
      e.style.setProperty("--c", p.color); e.style.setProperty("--i", String(all.length - i)); e.style.setProperty("--w", String(Math.max(0.03, p.points / most)));
      return e;
    });
    const box = el("div", { className: "gh-order" }, ...rows);
    this.root.style.setProperty("--n", String(all.length)); box.style.setProperty("--room", "1.5");
    this.triumph!.paper.calm(); this.root.classList.add("listed"); this.root.append(box);
    rows.slice(0, 7).forEach((_, i) => setTimeout(() => { if (this.done) sounds.row(i); }, 80 + i * 60));
  }
}
