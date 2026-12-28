import { el, setText } from "../../../core/client/dom.ts";
import "./omen.css";

/** Big words over the battle for the few moments that matter, and the last seconds inside the black hole. It never takes a tap. */
export class Omen {
  private title = el("b"); private sub = el("span"); private words = el("p", { className: "omen", hidden: true }, this.title, this.sub);
  private digit = el("b", { className: "omen-count", hidden: true });
  private until = 0; private next: (() => void) | null = null; private count_ = -1;
  constructor(parent: HTMLElement) { parent.append(this.words, this.digit); }
  /** Says something for so many seconds. `then` runs right after it. */
  say(title: string, sub: string, seconds: number, kind: "" | "hole" | "next" = "", then: (() => void) | null = null): void {
    setText(this.title, title); setText(this.sub, sub); this.sub.hidden = !sub; this.words.className = `omen ${kind}`; this.words.hidden = true; void this.words.offsetWidth; this.words.hidden = false;
    this.until = performance.now() + seconds * 1000; this.next = then;
  }
  get on(): boolean { return !this.words.hidden; }
  update(now: number): void {
    if (this.words.hidden || now < this.until) return;
    this.words.hidden = true; const next = this.next; this.next = null; next?.();
  }
  /** The last seconds: a number in the middle of the black hole, or nothing below zero. True when it is a new number. */
  count(n: number, at: { x: number; y: number; r: number } | null, last = false): boolean {
    const show = n > 0 && !!at; if (this.digit.hidden === show) this.digit.hidden = !show;
    if (!show) { this.count_ = -1; return false; }
    const fresh = n !== this.count_;
    if (fresh) { this.count_ = n; setText(this.digit, String(n)); this.digit.className = `omen-count${last ? " last" : ""}`; this.digit.style.animation = "none"; void this.digit.offsetWidth; this.digit.style.animation = ""; }
    this.digit.style.translate = `calc(${at!.x.toFixed(1)}px - 50%) calc(${at!.y.toFixed(1)}px - 52%)`; const size = `${Math.round(Math.max(42, at!.r * 1.75))}px`; if (this.digit.style.fontSize !== size) this.digit.style.fontSize = size;
    return fresh;
  }
  stop(): void { this.words.hidden = this.digit.hidden = true; this.next = null; this.count_ = -1; }
}
