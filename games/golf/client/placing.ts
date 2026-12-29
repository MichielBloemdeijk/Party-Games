import { play } from "../../../core/client/audio.ts";
import { colorOf } from "../../../core/client/character.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";
import { unit } from "../../../core/client/game-bits.ts";
import { hint, padOn } from "../../../core/client/pad.ts";
import type { Free } from "../../../core/client/game-hud.ts";
import type { Hand } from "../sabotage.ts";
import { STAGE, type Command, type Fx, type GolfState } from "../schema.ts";
import { holeOf } from "../sim.ts";
import type { Content } from "../spec.ts";
import { KINDS, distance, drag, near, read, sensible, shapeOf, type Kind, type Thing } from "../things.ts";
import type { View } from "./view.ts";

// Before a hole of Sabotage: three cards to choose from, and one thing that you drag over the hole. It always lies where it fits,
// so there is nothing to explain. After that everybody sees who put what where.

/** A finger hides what is below it, so the thing hangs this many pixels above. */
const LIFT = 62;
/** Further than this from where you started it is dragging, and not a tap. */
const TAP = 8;
/** How fast the stick and the keys move it, in metres per second. */
const WALK = 9;
/** Drawings of 48 by 48. */
const ART: Record<Kind, string> = {
  fan: '<path d="M20 34h8v9h-8z" fill="#262d42"/><path d="M13 42h22v4H13z" fill="#fff"/><circle cx="24" cy="20" r="15" fill="#eaf6ff" stroke="#0b1030" stroke-width="3"/><g fill="#39b6e8"><path d="M24 20c-6-3-7-9-2-12 5 1 5 7 2 12z"/><path d="M24 20c6-3 11 0 11 6-4 3-9-1-11-6z"/><path d="M24 20c0 7-5 10-10 7 0-5 5-7 10-7z"/></g><circle cx="24" cy="20" r="3" fill="#ef476f"/>',
  bumper: '<ellipse cx="24" cy="31" rx="18" ry="12" fill="#b9245a" stroke="#0b1030" stroke-width="3"/><ellipse cx="24" cy="23" rx="18" ry="12" fill="#ff4f86" stroke="#0b1030" stroke-width="3"/><ellipse cx="24" cy="23" rx="11" ry="7" fill="none" stroke="#fff3b0" stroke-width="3.500"/>',
  mill: '<path d="M18 22h12l4 23H14z" fill="#fff8ee" stroke="#0b1030" stroke-width="3"/><g stroke="#0b1030" stroke-width="2.500" fill="#ef476f"><path d="M24 20L8 6l5-3 13 14z"/><path d="M24 20L40 6l3 5-15 11z"/><path d="M24 20l16 14-5 3-13-14z"/><path d="M24 20L8 34l-3-5 15-11z"/></g><circle cx="24" cy="20" r="3.500" fill="#fff"/>',
  sand: '<path d="M4 34c2-9 9-8 13-14 4-6 11-5 14 1 3 5 11 5 13 13 1 6-8 8-20 8S3 40 4 34z" fill="#ecd59a" stroke="#0b1030" stroke-width="3"/><g fill="#b98f45"><circle cx="17" cy="32" r="1.800"/><circle cx="25" cy="27" r="1.800"/><circle cx="32" cy="34" r="1.800"/><circle cx="24" cy="37" r="1.800"/></g>',
  ice: '<path d="M8 15l18-8 15 9 1 17-16 9-18-8z" fill="#bfeeff" stroke="#0b1030" stroke-width="3" stroke-linejoin="round"/><path d="M8 15l17 8 16-7M25 23l1 19" stroke="#6fc4e6" stroke-width="2.500" fill="none"/><path d="M14 23v6M18 25v4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  boost: '<rect x="4" y="9" width="40" height="30" rx="7" fill="#3b2f6b" stroke="#0b1030" stroke-width="3"/><path d="M11 15h7l8 9-8 9h-7l8-9zM24 15h7l8 9-8 9h-7l8-9z" fill="#ffe45c"/>',
  wall: '<rect x="4" y="13" width="40" height="24" rx="3" fill="#d9694f" stroke="#0b1030" stroke-width="3"/><path d="M4 21h40M4 29h40M16 13v8M31 13v8M10 21v8M24 21v8M38 21v8M16 29v8M31 29v8" stroke="#ffe3d3" stroke-width="2.200"/>',
  block: '<path d="M2 42h44M7 38l-5 4 5 4M41 38l5 4-5 4" stroke="#0b1030" stroke-width="3" fill="none"/><rect x="10" y="6" width="28" height="28" rx="5" fill="#ffb703" stroke="#0b1030" stroke-width="3"/><circle cx="19" cy="18" r="5" fill="#fff"/><circle cx="30" cy="18" r="5" fill="#fff"/><circle cx="21" cy="19" r="2.300"/><circle cx="32" cy="19" r="2.300"/>',
};
const TURN = '<path d="M38 24a14 14 0 1 1-5-10.700" fill="none" stroke="currentColor" stroke-width="6"/><path d="M27 15h14V2z" fill="currentColor"/>';
const picture = (inside: string) => { const i = el("i", { className: "pic" }); i.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${inside}</svg>`; return i; };

/** `offX`, `offY`: where the thing is from your finger. `far`: you are really dragging. `moved`: since the last picture. */
interface Drag { id: number; x: number; y: number; fromX: number; fromY: number; offX: number; offY: number; lift: number; far: boolean; card: boolean; moved: boolean }

/** After a click the button would keep the focus, and then Space presses it once more. */
const leave = (e: MouseEvent): void => { if (e.detail) (e.currentTarget as HTMLElement).blur(); };

export class Placer {
  /** What you are putting down, or null when there is nothing to do. */
  thing: Thing | null = null;
  private hand: Hand | null = null; private last: Hand | null = null; private slot = 0; private done = false; private me = "";
  /** The buttons of a controller: to turn it, for ready, and for another card. */
  private keys = [el("kbd"), el("kbd"), el("kbd")];
  private name = el("b"); private about = el("span");
  private cards: HTMLButtonElement[] = []; private row = el("div", { className: "gp-cards" });
  private turner = el("button", { type: "button", className: "gp-turn", ariaLabel: "Turn", onclick: (e: MouseEvent) => { leave(e); this.turn(); } }, picture(TURN), el("span", {}, "Turn"), this.keys[0]);
  private word = el("b"); private time = el("small");
  private ready = el("button", { type: "button", className: "gp-ready", onclick: (e: MouseEvent) => { leave(e); this.finish(); } }, this.word, this.time, this.keys[1]);
  private panel = el("section", { className: "gp-panel", hidden: true, ariaLabel: "Place something" }, el("p", {}, this.name, this.about, this.keys[2]), this.row, el("div", { className: "gp-keys" }, this.turner, this.ready));
  private tags = el("div", { className: "gp-tags" }); private said = ""; private names: { t: Thing; e: HTMLElement; line: HTMLElement }[] = [];
  private drag: Drag | null = null;
  /** Where the stick or the keys want it. */
  private walk: { x: number; y: number } | null = null;
  /** Where your finger wants it, and where it is in the picture: that follows smoothly when it has to jump. */
  private want: { x: number; y: number } | null = null; private seen: { x: number; y: number } | null = null; private then = 0;
  private view: View; private hole: ReturnType<typeof holeOf> | null = null;
  /** Who already ran into your thing on this hole. */
  private caught = new Set<string>();
  /** Your thing got somebody. */
  onCaught: (id: string, what: string) => void = () => {};

  constructor(canvas: HTMLElement, view: View) {
    this.view = view;
    document.getElementById("hud")!.append(this.panel); document.getElementById("plates")!.append(this.tags);
    canvas.addEventListener("pointerdown", (e) => { if (e.button === 2) this.turn(); else this.grab(e, false); });
    addEventListener("pointermove", (e) => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const p = pointed(e), first = !d.far; d.x = p.x; d.y = p.y; d.far ||= Math.hypot(d.x - d.fromX, d.y - d.fromY) > TAP;
      if (!d.far) return;
      // From a card it jumps to the finger. A thing that you hold slowly moves out from under it.
      if (first && d.card) { d.offX = 0; d.offY = -d.lift; } else { d.offX *= 0.92; d.offY += (-d.lift - d.offY) * 0.08; }
      d.moved = true;
    });
    const drop = (e: PointerEvent, tap: boolean) => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      this.follow(); this.drag = null;
      if (d.far) play("wall", 0.6, 0.6); else if (tap && !d.card) this.turn();
    };
    addEventListener("pointerup", (e) => drop(e, true)); addEventListener("pointercancel", (e) => drop(e, false));
  }
  /** Can you change something now? */
  private get free(): boolean { return !!this.thing && !this.done && !this.panel.hidden; }
  private grab(e: PointerEvent, card: boolean): void {
    if (!this.free || this.drag || e.button > 0) return;
    const p = pointed(e), t = this.view.toScreen(this.thing!.x, 0.3, this.thing!.y), lift = e.pointerType === "mouse" ? 0 : LIFT, on = Math.hypot(t.x - p.x, t.y - p.y) < 55, jump = !card && !on;
    this.drag = { id: e.pointerId, ...p, fromX: p.x, fromY: p.y, offX: on ? t.x - p.x : 0, offY: on ? t.y - p.y : -lift, lift, far: jump, card, moved: jump };
  }
  /** The thing goes where your finger is, or to the closest place where it fits. */
  private follow(): void {
    const d = this.drag; if (!d?.moved || !this.free) return;
    d.moved = false; const at = this.view.ground(d.x + d.offX, d.y + d.offY); if (at && this.hole) { this.thing = drag(this.hole, this.thing!, at); this.want = at; }
  }
  /** With a stick or the keys. It goes on from where it really is after you let go. */
  steer(way: { x: number; y: number } | null, dt: number): void {
    if (!way || !this.free || this.drag || !this.hole) { this.walk = null; return; }
    const t = this.thing!, h = this.hole, w = (this.walk ??= { x: t.x, y: t.y });
    w.x = Math.min(h.w, Math.max(0, w.x + way.x * WALK * dt)); w.y = Math.min(h.h, Math.max(0, w.y + way.y * WALK * dt));
    this.thing = drag(h, t, w);
  }
  finish(): void { if (this.panel.hidden || !this.thing) return; this.done = !this.done; play(this.done ? "earned" : "wall", 0.5); }
  /** The card after this one. */
  another(): void { if (!this.free) return; this.choose((this.slot + 1) % this.cards.length); play("wall", 0.6, 0.7); }
  /** Is this the stage in which these keys do something? */
  get open(): boolean { return !this.panel.hidden; }
  turn(): void {
    const t = this.thing; if (!t || !this.free || KINDS[t.kind].turns < 2) return;
    this.move({ ...t, turn: (t.turn + 1) % KINDS[t.kind].turns }); play("wall", 0.6, 0.9);
  }
  private move(t: Thing): void { if (this.hole) this.thing = near(this.hole, [], t) ?? this.thing; }
  private choose(slot: number): void {
    const kind = this.hand?.kinds[slot]; if (!kind || !this.hole || this.done) return;
    this.slot = slot; const t = this.thing;
    // The first one lies somewhere sensible, for whoever does nothing. Another one takes its place.
    this.thing = t ? near(this.hole, [], { ...t, kind, turn: t.turn % KINDS[kind].turns }) : sensible(this.hole, kind, this.me, Math.random);
    this.cards.forEach((c, i) => c.classList.toggle("on", i === slot));
    setText(this.name, KINDS[kind].name); setText(this.about, KINDS[kind].about); this.turner.hidden = KINDS[kind].turns < 2;
  }
  /** The server says what you can choose from. It says so again and again, for a page that opened in the middle of it. */
  hear(hand: Hand): void { this.last = hand; }
  private deal(hand: Hand, state: GolfState): void {
    this.hand = hand; this.done = false; this.thing = null;
    this.cards = hand.kinds.map((k, i) => {
      const c = el("button", { type: "button", className: "gp-card" }, picture(ART[k]), el("span", {}, KINDS[k].name)), take = () => { if (this.slot !== i && !this.done) { this.choose(i); play("wall", 0.6, 0.7); } };
      c.addEventListener("pointerdown", (e) => { if (e.button > 0) return; take(); this.grab(e, true); });
      c.addEventListener("click", (e) => { leave(e); take(); });
      return c;
    });
    this.row.replaceChildren(...this.cards);
    const mine = hand.mine; this.choose(mine ? Math.max(0, hand.kinds.indexOf(mine.kind)) : 0);
    if (mine) { this.thing = { ...mine, by: this.me }; this.done = !!state.players.get(this.me)?.set; }
  }
  /** Tells the server what you have now. Nobody else hears it. */
  fill(d: Command): void {
    const t = this.thing;
    d.pick = t ? this.slot + 1 : 0; d.x = Math.fround(t?.x ?? 0); d.y = Math.fround(t?.y ?? 0); d.turn = t?.turn ?? 0; d.done = !!t && this.done;
  }

  /** `playing`: this is the match itself, and one of the two stages before a hole. `busy`: the menu is open. */
  update(state: GolfState, content: Content, me: string, playing: boolean, busy: boolean): void {
    const on = playing && state.stage === STAGE.place && !!state.players.get(me)?.inGame, show = playing && state.stage === STAGE.show; this.me = me;
    if (!on && this.hand) { this.hand = this.last = this.thing = this.drag = null; this.done = false; }
    if (on) {
      this.caught.clear(); this.hole = holeOf(content, { course: state.course, hole: state.hole });
      if (!this.hand && this.last?.hole === state.hole) this.deal(this.last, state);
    }
    const open = on && !!this.hand && !busy; if (this.panel.hidden === open) this.panel.hidden = !open;
    if (busy) this.drag = null;
    if (open && padOn()) ["R", "Space", "C"].forEach((k, i) => setText(this.keys[i], i === 2 ? `${hint(k)}: another one` : hint(k)));
    this.follow();
    if (open) {
      const wait = [...state.players.values()].filter((p) => p.inGame && !p.bot && !p.set).length;
      setText(this.word, this.done ? "Change it" : "Ready!"); setText(this.time, this.done && wait ? `Waiting for ${wait}` : `${Math.ceil(state.left)} s`);
      this.panel.classList.toggle("done", this.done); this.panel.classList.toggle("late", state.left < 5 && !this.done);
    }
    this.view.placing = this.smooth(on ? this.thing : null); this.view.wanted = this.drag?.far ? this.want : this.walk; this.view.held = !!this.drag?.far || !!this.walk; this.view.box = on || show ? this.room(open) : null;
    this.label(state, me, show);
  }
  private smooth(t: Thing | null): Thing | null {
    const now = performance.now(), dt = Math.min(0.1, (now - this.then) / 1000); this.then = now;
    if (!t) { this.seen = null; return null; }
    const s = (this.seen ??= { x: t.x, y: t.y }), k = 1 - Math.exp(-dt * 28);
    s.x += (t.x - s.x) * k; s.y += (t.y - s.y) * k; if (Math.hypot(t.x - s.x, t.y - s.y) < 0.02) { s.x = t.x; s.y = t.y; }
    return { ...t, x: s.x, y: s.y };
  }
  /** The part of the screen that nothing covers. */
  private room(open: boolean): Free {
    const W = innerWidth, H = innerHeight, tall = W < H, u = unit(), top = ((tall ? 78 : 66) * u) / H, r = open ? this.panel.getBoundingClientRect() : null, board = !tall && H >= 520 ? (190 * u) / W : 0;
    if (!r) { const line = top + ((tall ? 74 : 54) * u) / H; return { x: board, y: line, w: 1 - board * 2, h: 0.97 - line }; }
    if (tall) return { x: 0, y: top, w: 1, h: r.top / H - top - 0.01 };
    return board ? { x: r.right / W, y: 0.03, w: 1 - board - r.right / W, h: 0.94 } : { x: 0, y: top, w: r.left / W, h: 0.98 - top };
  }
  /** Names at everything, once everybody may see it. */
  private label(state: GolfState, me: string, show: boolean): void {
    const key = show ? state.things : "";
    if (key !== this.said) {
      this.said = key;
      this.names = read(key).map((t) => {
        const p = state.players.get(t.by), mine = t.by === me, e = el("span", { className: mine ? "mine" : "" }, mine ? "You" : p?.name ?? "?"), line = el("i", { className: mine ? "mine" : "" });
        if (p) for (const one of [e, line]) one.style.setProperty("--c", colorOf(p));
        return { t, e, line };
      });
      this.tags.replaceChildren(...this.names.map((n) => n.line), ...this.names.map((n) => n.e)); if (key) play("throw", 0.7);
    }
    if (!this.names.length) return;
    const all = this.names.map((n) => ({ ...n, at: this.view.toScreen(n.t.x, 0.6, n.t.y), w: n.e.offsetWidth + 3, h: n.e.offsetHeight + 3 }));
    const put = (e: HTMLElement, x: number, y: number, way: string) => { e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${way}`; };
    if (innerWidth < innerHeight) {
      const taken: { x: number; y: number; w: number }[] = [];
      for (const { e, line, at, w, h } of all) {
        line.hidden = true; const x = Math.min(innerWidth - w / 2 - 2, Math.max(w / 2 + 2, at.x)); let y = at.y - 8;
        for (let n = 0; n < 6 && taken.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < h); n++) y -= h;
        taken.push({ x, y, w }); put(e, x, y, "translate(-50%, -100%)");
      }
      return;
    }
    // The hole is small there and there is room next to it, so the names stand at both sides, each with a line to its thing.
    const h = this.view.corners(), left = Math.min(...h.map((p) => p.x)) - 26, right = Math.max(...h.map((p) => p.x)) + 26, sorted = all.sort((a, b) => a.at.x - b.at.x), half = Math.ceil(sorted.length / 2), top = this.view.box!.y * innerHeight;
    for (const [side, x] of [[sorted.slice(0, half), left], [sorted.slice(half), right]] as const) {
      const high = side[0]?.h ?? 0, ys = side.sort((a, b) => a.at.y - b.at.y).map((o) => o.at.y);
      ys.forEach((y, i) => { ys[i] = Math.max(y, i ? ys[i - 1] + high : top + high / 2); });
      for (let i = ys.length - 1, low = innerHeight - high / 2 - 4; i >= 0; i--, low -= high) ys[i] = Math.min(ys[i], low);
      side.forEach(({ e, line, at }, i) => {
        put(e, x, ys[i], x === left ? "translate(-100%, -50%)" : "translate(0, -50%)");
        const dx = at.x - x, dy = at.y - ys[i]; line.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`; put(line, x, ys[i] - 1.5, `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`);
      });
    }
  }
  /** Tells you once for everybody who runs into your thing. */
  event(f: Fx, state: GolfState, me: string): void {
    if (!state.things || (f.k !== "wall" && f.k !== "bumper" && f.k !== "boost") || f.id === me || this.caught.has(f.id)) return;
    const mine = read(state.things).find((t) => t.by === me);
    if (!mine || distance(f.x, f.y, shapeOf(mine)) > 0.6) return;
    this.caught.add(f.id); this.onCaught(f.id, KINDS[mine.kind].name.toLowerCase());
  }
}
