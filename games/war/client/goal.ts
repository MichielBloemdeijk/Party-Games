import "./goal.css";
import { el, setText } from "../../../core/client/dom.ts";
import { ranksOf } from "../../../core/client/session.ts";
import type { Seen } from "../schema.ts";
import { PLANS } from "../deck.ts";
import { planetName } from "../spec.ts";
import { dutiesOf, tacticNow, type Duty } from "./aim.ts";
import { atTheBell, preview } from "./preview.ts";
import { art } from "./cards.ts";
import { icon } from "./icons.ts";

interface Row { id: string; place: number; root: HTMLElement }
const SWORDS = `<svg viewBox="0 0 24 24"><path d="M3 2l5 1 13 13-3 3L5 6zM21 2l-5 1L3 16l3 3L19 6z" fill="#ff5d5d" stroke="#0b1030" stroke-width="1.600" stroke-linejoin="round"/><path d="M2 21l5-5M22 21l-5-5" stroke="#ffd34d" stroke-width="3.400" stroke-linecap="round"/></svg>`;
/** Phones pin your row beside the leader. The board keeps the real places, including ties. */
function read(d: Document): Row[] {
  return [...d.querySelectorAll<HTMLElement>(".gh-board .gh-row[data-id][data-place]")].map((root) => ({ root, id: root.dataset.id!, place: Number(root.dataset.place) }));
}

/** A small sign on top of the game that everybody plays: your planet, and your number against theirs if it would end now. */
export class GoalSign {
  private title = el("b"); private text = el("span"); private view = el("i", { className: "wg-view" }); private bet = el("p", { hidden: true });
  private status = el("small", { hidden: true });
  private root = el("div", { id: "war-goal", hidden: true }, this.view, el("div", {}, this.title, this.text, this.status), this.bet);
  private goal: Duty | null = null; private against: string[] = []; private key = ""; private looked = 0; private since = 0; private state = ""; private late = false; private low = 0; private stood = new Map<Element, string>();
  constructor() { document.body.append(this.root); }
  update(seen: Seen | null, me: string, frame: HTMLIFrameElement | null, now: number): void {
    const key = seen && frame?.id === "round" && seen.stage === "play" && !seen.round?.finale ? `${seen.round?.id}` : "";
    if (key === this.key && (!this.goal || now - this.looked < 250)) return;
    if (seen?.round?.seats) seen = atTheBell(seen);
    if (key !== this.key) { this.key = key; this.goal = (key && seen!.choices[me] !== undefined && dutiesOf(seen!, me)[0]) || null; this.since = 0; this.state = ""; this.late = false; this.low = 0; this.stood.clear(); this.root.hidden = true; if (this.goal) this.build(seen!, this.goal, me); }
    if (!this.goal || !seen || now - this.looked < 250) return; this.looked = now;
    let d: Document | null = null; try { d = frame!.contentDocument; } catch { /* a page from elsewhere */ } if (!d) return;
    const ranked = !!seen.round?.stake?.individual, ranks = ranked ? ranksOf(frame!) : null;
    // Keep the settled numbers through the finish animation, until the results take over.
    const chip = d.querySelector<HTMLElement>(".gh-stake"), rows = read(d);
    const on = ranks?.final ? !d.querySelector(".gh-end.listed") : chip ? !chip.hidden && chip.childElementCount > 0 : !!d.querySelector("canvas") && !d.querySelector("#menu:not([hidden])");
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
    if (rows.length) this.mark(d, rows);
    // The board can be animated, truncated or grouped by team. Only older rooms have to read its rows.
    const g = this.goal, order = ranked ? ranks?.order ?? [] : rows;
    const { count: current, won, tie, place, known } = preview(seen, me, ranks?.drawOnly ? [] : order, ranks?.final);
    const count = g.how === "rest" || g.how === "calm" ? null : current, state = !count ? "wait" : won ? "good" : "bad";
    this.root.classList.toggle("counts", !!count);
    const level = ranks?.drawOnly && g.how !== "rest" && g.how !== "calm";
    this.status.hidden = !ranked || (!count && !level);
    if (level) setText(this.status, "All tied");
    else if (!this.status.hidden) {
      const when = ranks?.final ? "Final" : "Now", result = tie ? (won ? "Tie · yours" : "Tie · theirs") : ranks?.final ? (won ? "Won" : "Lost") : won ? "Ahead" : "Behind";
      setText(this.status, `${when} · ${result}`);
    }
    const score = count ? (ranked ? `${ranks?.teams ? `War #${place(me)} · ` : ""}${count.mine} vs ${count.theirs}` : `${count.mine} against ${count.theirs}`) : "";
    setText(this.text, score || (g.how === "rest" ? "Your day off" : g.how === "calm" ? "It is safe" : g.how === "defend" ? "Defend it" : "Take it"));
    // Your tactic hangs under it, with its own colour.
    const names = (k: number) => seen.war.sides[k].people.map((id) => seen.people[id]?.name ?? "").join(" and "), bet = tacticNow(seen, me, known ? place : () => Infinity, names);
    this.bet.hidden = !bet; if (bet) { setText(this.bet, `${PLANS[bet.plan].name}: ${bet.text}`); this.bet.className = bet.ok === null ? "" : bet.ok ? "good" : "bad"; }
    if (state !== this.state) { const old = this.state; this.state = state; this.root.classList.remove("good", "bad", "wait", "turned"); this.root.classList.add(state); if (old && old !== "wait") { void this.root.offsetWidth; this.root.classList.add("turned"); } }
    const late = !ranks?.final && !!d.querySelector(".gh-clock.late"); if (late !== this.late) { this.late = late; this.root.classList.toggle("late", late); }
  }
  /** How far down it has to go to leave the panels of the game itself free. Only things that stand still count, and it never goes back up in the same round. */
  private below(d: Document, from: number): number {
    const x = this.root.offsetLeft, w = this.root.offsetWidth, h = this.root.offsetHeight + (this.bet.hidden ? 0 : this.bet.offsetHeight + 4), most = innerHeight * 0.32, was = this.stood, boxes: DOMRect[] = []; this.stood = new Map();
    for (const e of d.body.querySelectorAll<HTMLElement>("div, p, span, b, button")) {
      const r = e.getBoundingClientRect(); if (!r.width || r.height < 8 || r.height > 130 || r.top > most || r.left > x + w || r.right < x || e.closest(".gh-stake, .gh-feed, .gh-calls, .gh-count, .gh-card, .gh-end, .gh-tag") || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const at = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.bottom)}`; this.stood.set(e, at); if (was.get(e) === at && (e.textContent || getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)")) boxes.push(r);
    }
    let top = from + this.low; for (const r of boxes.sort((a, b) => a.top - b.top)) if (r.bottom > top + 1 && r.top < top + h) top = r.bottom + 6;
    if (top <= most) this.low = top - from;
    return this.low;
  }
  private build(seen: Seen, g: Duty, me: string): void {
    const p = seen.war.planets[g.planet], mine = seen.war.sides.findIndex((s) => s.people.includes(me)), came = g.raids.filter((r) => r.side !== mine).flatMap((r) => seen.war.sides[r.side].people.filter((id) => seen.choices[id] === g.planet));
    this.view.replaceChildren(seen.war.rules.economy ? art(p.guest && p.owner < 0 && !p.hidden ? p.guest : p.great || p.building || p.kind, "") : icon("planet"));
    this.against = g.how === "rest" ? [] : g.how === "take" ? [...g.home, ...came] : came;
    setText(this.title, planetName(g.planet));
  }
  /** Crossed swords at the names of the people that you fight. */
  private mark(d: Document, rows: Row[]): void {
    const against = new Set(this.against);
    if (!d.getElementById("war-marks")) { const s = d.createElement("style"); s.id = "war-marks"; s.textContent = `.war-mark { position: absolute; left: calc(-24 * var(--u)); top: 50%; width: calc(26 * var(--u)); height: calc(26 * var(--u)); translate: 0 -50%; z-index: 3; animation: war-mark 1.2s 3 ease-in-out; } .war-mark svg { display: block; width: 100%; height: 100%; } .gh-board.small .war-mark { left: calc(-9 * var(--u)); top: 10%; width: calc(17 * var(--u)); height: calc(17 * var(--u)); } @keyframes war-mark { 50% { transform: scale(1.5) rotate(12deg); } }`; d.head.append(s); }
    for (const r of rows) if (against.has(r.id) && !r.root.querySelector(".war-mark")) { const i = d.createElement("i"); i.className = "war-mark"; i.innerHTML = SWORDS; r.root.append(i); }
  }
}
