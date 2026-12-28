import "./goal.css";
import { el, setText } from "../../../core/client/dom.ts";
import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";
import { goalOf, nth, task, winning, type Goal } from "./aim.ts";
import { art } from "./cards.ts";
import { icon } from "./icons.ts";

/** What the page of the other game says about one player, best first. */
interface Row { name: string; me: boolean; out: boolean; value: string; root: HTMLElement }
const SWORDS = `<svg viewBox="0 0 24 24"><path d="M3 2l5 1 13 13-3 3L5 6zM21 2l-5 1L3 16l3 3L19 6z" fill="#ff5d5d" stroke="#0b1030" stroke-width="1.600" stroke-linejoin="round"/><path d="M2 21l5-5M22 21l-5-5" stroke="#ffd34d" stroke-width="3.400" stroke-linecap="round"/></svg>`;
/** The board of the kit slides its rows with a transform: that is the only place where the order can be read. */
function read(d: Document): Row[] {
  const rows = [...d.querySelectorAll<HTMLElement>(".gh-board .gh-row")].map((root) => { const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(root.style.transform); return { root, x: m ? +m[1] : 0, y: m ? +m[2] : 0, me: root.classList.contains("me"), out: root.classList.contains("out"), name: root.querySelector(".name")?.textContent ?? "", value: `${root.querySelector(".value")?.textContent ?? ""}/${root.querySelectorAll(".hearts > :not(.lost)").length}` }; });
  return rows.sort((a, b) => a.y - b.y || b.x - a.x);
}

/** A small sign on top of the game that everybody plays: what you fight for, and whether you have it right now. */
export class GoalSign {
  private title = el("b"); private text = el("span"); private place = el("em"); private view = el("i", { className: "wg-view" }); private plan = el("i", { className: "wg-plan" });
  private root = el("div", { id: "war-goal", hidden: true }, this.view, el("div", {}, this.title, this.text), this.plan, this.place);
  private goal: Goal | null = null; private key = ""; private looked = 0; private since = 0; private state = ""; private marked: Document | null = null; private late = false; private low = 0; private stood = new Map<Element, string>();
  constructor() { document.body.append(this.root); }
  update(seen: Seen | null, me: string, frame: HTMLIFrameElement | null, now: number): void {
    const key = seen && frame?.id === "round" && seen.stage === "play" && !seen.round?.finale ? `${seen.round?.id}` : "";
    if (key !== this.key) { this.key = key; this.goal = key ? goalOf(seen!, me) : null; this.since = 0; this.state = ""; this.marked = null; this.late = false; this.low = 0; this.stood.clear(); this.root.hidden = true; if (this.goal) this.build(seen!, this.goal, me); }
    if (!this.goal || !seen || now - this.looked < 250) return; this.looked = now;
    let d: Document | null = null; try { d = frame!.contentDocument; } catch { /* a page from elsewhere */ } if (!d) return;
    // While the game explains itself, and after it, it says the same with large words.
    const chip = d.querySelector<HTMLElement>(".gh-stake"), rows = read(d), kit = !!chip, on = kit ? !chip.hidden && chip.childElementCount > 0 : !!d.querySelector("canvas") && !d.querySelector("#menu:not([hidden])");
    if (on && this.root.hidden) { this.since = now; this.root.classList.add("new"); setTimeout(() => this.root.classList.remove("new"), 3200); }
    this.root.hidden = !on; if (!on) return;
    // Games that do not have the kit yet have a box with their buttons and keys there: under it when it is wide, else next to it.
    const r = (chip ?? d.getElementById("info") ?? [...d.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.trim() === "Menu"))?.getBoundingClientRect();
    if (chip) chip.style.visibility = "hidden";
    if (r?.width && r.top < 200) {
      const under = !chip && r.width > 170, top = under ? r.bottom + 8 : r.top;
      this.root.style.left = `${chip || under ? r.left : r.right + 8}px`;
      this.root.style.top = `${top + this.below(d, top)}px`;
    }
    if (this.marked !== d && rows.length) this.mark(d, rows, seen);
    const g = this.goal, id = (r: Row) => (r.me ? me : Object.keys(seen.people).find((k) => seen.people[k].name === r.name) ?? r.name), order = rows.map(id), at = order.indexOf(me), open = rows.length > 0 && at >= 0 && new Set(rows.map((r) => r.value)).size > 1;
    // Who has the same number shares a place, for now.
    const place = (k: string) => { let i = order.indexOf(k); if (i < 0) return g.count + 1; while (i > 0 && !rows[i].out && rows[i - 1].value === rows[i].value) i--; return i + 1; };
    const good = open && winning(g, me, place) && g.foes.every((f) => place(f) > place(me)), state = !open ? "wait" : good ? "good" : "bad";
    setText(this.place, open ? nth(place(me)) : "");
    if (state !== this.state) { const old = this.state; this.state = state; this.root.classList.remove("good", "bad", "wait", "turned"); this.root.classList.add(state); if (old && old !== "wait") { void this.root.offsetWidth; this.root.classList.add("turned"); } }
    const late = !!d.querySelector(".gh-clock.late"); if (late !== this.late) { this.late = late; this.root.classList.toggle("late", late); }
  }
  /** How far down it has to go to leave the panels of the game itself free. Only things that stand still count, and it never goes back up in the same round. */
  private below(d: Document, from: number): number {
    const x = this.root.offsetLeft, w = this.root.offsetWidth, h = this.root.offsetHeight, most = innerHeight * 0.32, was = this.stood, boxes: DOMRect[] = []; this.stood = new Map();
    for (const e of d.body.querySelectorAll<HTMLElement>("div, p, span, b, button")) {
      const r = e.getBoundingClientRect(); if (!r.width || r.height < 8 || r.height > 130 || r.top > most || r.left > x + w || r.right < x || e.closest(".gh-stake, .gh-feed, .gh-calls, .gh-count, .gh-card, .gh-end, .gh-tag") || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const at = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.bottom)}`; this.stood.set(e, at); if (was.get(e) === at && (e.textContent || getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)")) boxes.push(r);
    }
    let top = from + this.low; for (const r of boxes.sort((a, b) => a.top - b.top)) if (r.bottom > top + 1 && r.top < top + h) top = r.bottom + 6;
    if (top <= most) this.low = top - from;
    return this.low;
  }
  private build(seen: Seen, g: Goal, me: string): void {
    const p = seen.war.planets[g.planet], eco = seen.war.rules.economy;
    this.view.replaceChildren(eco ? art(p.guest && p.owner < 0 && !p.hidden ? p.guest : p.great || p.building || p.kind, "") : icon("planet")); this.plan.replaceChildren(...(g.plan ? [art(g.plan, "")] : [])); this.plan.hidden = !g.plan;
    setText(this.title, planetName(g.planet)); setText(this.text, task(g, (id) => (id === me ? "you" : seen.people[id]?.name ?? "them")));
  }
  /** Crossed swords at the names of the people that you fight. */
  private mark(d: Document, rows: Row[], seen: Seen): void {
    this.marked = d; const g = this.goal!, against = new Set([...g.rivals, ...g.foes].map((id) => seen.people[id]?.name));
    if (!d.getElementById("war-marks")) { const s = d.createElement("style"); s.id = "war-marks"; s.textContent = `.war-mark { position: absolute; left: calc(-24 * var(--u)); top: 50%; width: calc(26 * var(--u)); height: calc(26 * var(--u)); translate: 0 -50%; z-index: 3; animation: war-mark 1.2s 3 ease-in-out; } .war-mark svg { display: block; width: 100%; height: 100%; } .gh-board.small .war-mark { left: calc(-9 * var(--u)); top: 10%; width: calc(17 * var(--u)); height: calc(17 * var(--u)); } @keyframes war-mark { 50% { transform: scale(1.5) rotate(12deg); } }`; d.head.append(s); }
    for (const r of rows) if (!r.me && against.has(r.name) && !r.root.querySelector(".war-mark")) { const i = d.createElement("i"); i.className = "war-mark"; i.innerHTML = SWORDS; r.root.append(i); }
  }
}
