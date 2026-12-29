import { el, setText } from "../../../../core/client/dom.ts";
import { again, head, type Someone } from "../../../../core/client/game-bits.ts";

// Everything that a race says in words. There are three places for it, and each holds one thing at a time, so words never lie on top of each other:
// a big one at the top for what happened between people, a small line below the lap for facts and hints, and a short word above your own car for
// what you just did with it.

/** What goes first. A higher one takes the place of what is there at once. */
export const RANK = { hint: 0, pass: 1, shove: 2, first: 3, last: 4, hit: 5, safety: 5 } as const;
export type Mood = "good" | "bad" | "ouch";
export interface Big { rank: number; text: string; /** A second line. */ small?: string; color?: string; /** Whose face goes with it, and how it feels. Then it is a card instead of large letters. */ who?: Pick<Someone, "color" | "skin">; mood?: Mood; seconds?: number; /** Whom it is about, so that two things about the same person become one. */ about?: string }
export interface Small { rank: number; text: string; kind?: string; seconds?: number; /** Is it still true? Asked just before it is shown, and while it is there. */ still?: () => boolean }

/** Something just as important waits this long at most, and whatever waited longer than OLD is not news any more. */
const WAITS = 0.4, OLD = 1, HINT_OLD = 0.5;

export class Say {
  readonly big = el("div", { className: "race-say" }); readonly note = el("div", { className: "race-note" }); readonly pop = el("b", { className: "race-pop" });
  private now: Big | null = null; private left = 0; private next: Big | null = null; private age = 0;
  private line: Small | null = null; private lineLeft = 0; private lineNext: Small | null = null; private lineAge = 0;
  private popLeft = 0; private popX = 0; private popY = 0; private blocked = false;

  /** What is there now is about this person, and not long ago. */
  about(id: string): Big | null { return this.now?.about === id ? this.now : this.next?.about === id ? this.next : null; }
  show(b: Big): void {
    if (!this.blocked && (!this.now || b.rank > this.now.rank || (b.about && b.about === this.now.about))) return this.put(b);
    if (this.now && b.rank === this.now.rank) this.left = Math.min(this.left, WAITS);
    if (!this.next || b.rank >= this.next.rank) { this.next = b; this.age = 0; }
  }
  private put(b: Big): void {
    this.now = b; this.next = null; this.left = b.seconds ?? 1.1; const kids = b.who ? [head(b.who), el("b", {}, b.text)] : [el("b", {}, b.text), ...(b.small ? [el("span", {}, b.small)] : [])], e = el("div", { className: b.who ? "race-moment" : "gh-call" }, ...kids);
    if (b.who) { e.style.setProperty("--c", b.who.color); e.dataset.mood = b.mood ?? "good"; } else if (b.color) e.style.setProperty("--c", b.color);
    this.big.replaceChildren(e); this.big.classList.add("on");
  }
  get talking(): boolean { return this.left > 0; }

  tell(s: Small): void {
    if (this.line && s.rank < this.line.rank) return; if (this.line?.text === s.text) return;
    if (!this.line && !this.talking && !this.blocked) this.write(s); else { this.lineNext = s; this.lineAge = 0; if (this.line) this.lineLeft = Math.min(this.lineLeft, WAITS); }
  }
  private write(s: Small): void { this.line = s; this.lineNext = null; this.lineLeft = s.seconds ?? 1.6; setText(this.note, s.text); this.note.dataset.kind = s.kind ?? ""; }
  get quiet(): boolean { return !this.line && !this.lineNext && !this.talking && !this.blocked; }

  /** A word above your own car. */
  word(text: string, color: string, seconds = 0.6): void { setText(this.pop, text); this.pop.style.setProperty("--c", color); this.popLeft = seconds; again(this.pop, "in"); }
  /** Where your car is on the screen. */
  at(x: number, y: number): void { const far = Math.hypot(x - this.popX, y - this.popY) > 200; this.popX += (x - this.popX) * (far ? 1 : 0.3); this.popY += (y - this.popY) * (far ? 1 : 0.3); }

  clear(): void { this.now = this.next = null; this.line = this.lineNext = null; this.left = this.lineLeft = this.popLeft = 0; this.big.classList.remove("on"); this.note.classList.remove("on"); this.pop.classList.remove("on"); }
  /** `blocked`: something larger is there, such as a flag or the lamps. `rest` is the line for when there is no news. */
  update(dt: number, blocked: boolean, rest = ""): void {
    this.blocked = blocked; if (blocked && this.now) { this.now = null; this.left = 0; }
    if (this.left > 0) this.left -= dt; if (this.left <= 0) this.now = null;
    if (this.next) { this.age += dt; if (this.age > OLD) this.next = null; else if (!this.now && !blocked) this.put(this.next); }
    this.big.classList.toggle("on", !!this.now);
    // The small line waits below the big one, and a hint that is not true any more is gone at once.
    const busy = !!this.now || blocked; if (this.line && ((this.line.still && !this.line.still()) || (!busy && (this.lineLeft -= dt) <= 0))) this.line = null;
    if (this.lineNext) { const s = this.lineNext; this.lineAge += dt; if (this.lineAge > (s.still ? HINT_OLD : OLD * 2) || (s.still && !s.still())) this.lineNext = null; else if (!this.line && !busy) this.write(s); }
    if (!this.line && rest) { setText(this.note, rest); this.note.dataset.kind = ""; } this.note.classList.toggle("on", !busy && (!!this.line || !!rest));
    if (this.popLeft > 0) { this.popLeft -= dt; this.pop.style.translate = `${this.popX.toFixed(1)}px ${this.popY.toFixed(1)}px`; } this.pop.classList.toggle("on", this.popLeft > 0 && !blocked);
  }
}
