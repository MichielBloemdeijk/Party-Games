import { el, setText } from "../../../core/client/dom.ts";
import { emblem } from "./emblems.ts";
import type { Grip } from "./grip.ts";
import "./omen.css";

/** Big words over the battle for the few moments that matter, and the last seconds inside the black hole. It never takes a tap. */
export class Omen {
  /** Where words of this size cover the least of the map, as their middle and their top. */
  room: ((w: number, h: number) => { x: number; y: number }) | null = null;
  private put(e: HTMLElement): void { const at = this.room?.(e.offsetWidth, e.offsetHeight); if (at) { e.style.left = `${Math.round(at.x)}px`; e.style.top = `${Math.round(at.y)}px`; } }
  private title = el("b"); private sub = el("span"); private words = el("p", { className: "omen", hidden: true }, this.title, this.sub);
  private digit = el("b", { className: "omen-count", hidden: true });
  private holder = el("b"); private task = el("span"); private extra = el("em"); private hold = el("p", { className: "omen grip", hidden: true }, this.holder, this.task, this.extra);
  private ring = el("i", { className: "grip-ring", hidden: true }); private edge = el("i", { className: "grip-edge", hidden: true }); private held = -1; private placed = ""; private small = false; private settle = 0; private beside = { x: 0, y: 0, r: 16 }; private layer = el("div", { className: "in-hole" }, this.ring, this.digit);
  private until = 0; private next: (() => void) | null = null; private count_ = -1;
  constructor(parent: HTMLElement) { parent.prepend(this.edge); parent.append(this.words, this.hold);
    // While somebody holds everything the number is under the names of the planets, so it never hides how many ships there are or how long a flight takes.
    document.getElementById("labels")!.before(this.layer);
    addEventListener("resize", () => { if (!this.words.hidden) this.put(this.words); });
  }
  /** Says something for so many seconds. `then` runs right after it. */
  say(title: string, sub: string, seconds: number, kind: "" | "hole" | "next" = "", then: (() => void) | null = null): void {
    setText(this.title, title); setText(this.sub, sub); this.sub.hidden = !sub; this.words.className = `omen ${kind}`; this.words.hidden = true; void this.words.offsetWidth; this.words.hidden = false; this.put(this.words);
    this.until = performance.now() + seconds * 1000; this.next = then;
  }
  get on(): boolean { return !this.words.hidden; }
  update(now: number): void {
    if (this.words.hidden || now < this.until) return;
    this.words.hidden = true; const next = this.next; this.next = null; next?.();
  }
  /** The last seconds: a number in the middle of the black hole, or nothing below zero. True when it is a new number. */
  count(n: number, at: { x: number; y: number; r: number } | null, last = false, least = 42): boolean {
    const show = n > 0 && !!at; if (this.digit.hidden === show) this.digit.hidden = !show;
    if (!show) { this.count_ = -1; return false; }
    const fresh = n !== this.count_;
    if (fresh) { this.count_ = n; setText(this.digit, String(n)); this.digit.className = `omen-count${last ? " last" : ""}`; this.digit.style.animation = "none"; void this.digit.offsetWidth; this.digit.style.animation = ""; }
    this.digit.style.translate = `calc(${at!.x.toFixed(1)}px - 50%) calc(${at!.y.toFixed(1)}px - 52%)`; const size = `${Math.round(Math.max(least, at!.r * 1.75))}px`; if (this.digit.style.fontSize !== size) this.digit.style.fontSize = size;
    return fresh;
  }
  /** Somebody holds every planet: who, what to do about it, and how long that still takes. Null takes it away. True for every new second. */
  grip(g: Grip | null, say: { title: string; task: string; extra: string; color: string } | null, most: number, at: { x: number; y: number; r: number }): boolean {
    if (!g || !say) { if (this.held >= 0) { this.held = -1; this.placed = ""; this.settle = 0; this.layer.style.visibility = ""; this.layer.className = "in-hole"; this.hold.hidden = this.ring.hidden = this.edge.hidden = this.digit.hidden = true; this.digit.classList.remove("grip"); this.count_ = -1; } return false; }
    if (this.held !== g.side) { this.held = g.side; this.words.hidden = true; this.next = null; for (const e of [this.hold, this.ring, this.edge, this.digit]) e.style.setProperty("--c", say.color); this.holder.replaceChildren(emblem(say.color), say.title); this.hold.hidden = this.ring.hidden = this.edge.hidden = false; }
    // On a small map the number would sit on the planets, so there it stands next to the words.
    const view = `${g.side} ${innerWidth} ${innerHeight}`, moved = view !== this.placed, now = performance.now(); this.placed = view;
    setText(this.task, say.task); setText(this.extra, say.extra); this.hold.classList.toggle("near", g.left <= 5);
    // The map makes room for the card of your ship first, so the words come when it is still. Then they stay where they are.
    if (moved) { this.settle = now + 520; this.hold.style.visibility = this.layer.style.visibility = "hidden"; }
    if (this.settle && now > this.settle) {
      this.settle = 0; this.small = at.r < 14; this.hold.classList.toggle("small", this.small); this.layer.className = `in-hole ${this.small ? "small" : "under"}`; this.put(this.hold);
      this.beside.x = this.hold.offsetLeft - this.hold.offsetWidth / 2 + this.task.offsetLeft - 32; this.beside.y = this.hold.offsetTop + this.task.offsetTop + this.task.offsetHeight / 2;
      this.hold.style.visibility = this.layer.style.visibility = ""; this.hold.style.animation = "none"; void this.hold.offsetWidth; this.hold.style.animation = "";
    }
    // Also when somebody looks at another part of the map the number stays on the screen.
    const small = this.small, r = small ? 27 : Math.max(34, at.r * 1.4), p = small ? this.beside : { x: Math.min(innerWidth - r - 8, Math.max(r + 8, at.x)), y: Math.min(innerHeight - r - 8, Math.max(r + 60, at.y)), r: Math.max(24, at.r) }, k = Math.max(0, Math.min(1, g.left / most)).toFixed(3), fresh = this.count(Math.max(1, Math.ceil(g.left)), p, false, small ? 28 : 42);
    if (fresh) this.digit.classList.add("grip");
    if (this.ring.style.getPropertyValue("--k") !== k) for (const e of [this.ring, this.edge]) e.style.setProperty("--k", k);
    const size = `${Math.round(r * 2)}px`; if (this.ring.style.width !== size) this.ring.style.width = this.ring.style.height = size;
    this.ring.style.translate = `calc(${p.x.toFixed(1)}px - 50%) calc(${p.y.toFixed(1)}px - 50%)`;
    return fresh;
  }
  stop(): void { this.grip(null, null, 1, { x: 0, y: 0, r: 0 }); this.words.hidden = this.digit.hidden = true; this.next = null; this.count_ = -1; }
}
