import { Client, type Room } from "@colyseus/sdk";
import { ROUND_OVER } from "../shared/round.ts";
import type { Trip } from "../shared/trip.ts";
import { $, el } from "./dom.ts";
import { GAMES, overview } from "./games.ts";
import { roomOf } from "./session.ts";

// For the pages of long games, which play rounds of other games and can be shown on a big screen.

/** Joins only to look, for a big screen that everybody can see. Keeps trying, and loads the page again after a restart. */
export async function joinToWatch(game: string): Promise<Room> {
  document.body.classList.add("watch");
  const client = new Client(`${location.origin.replace(/^http/, "ws")}/play/${game}`);
  for (;;) {
    try {
      const room = await client.join(roomOf(game), { uid: "", watch: true });
      room.reconnection.enabled = false;
      room.onMessage("*", () => {});
      room.onLeave(() => { const back = setInterval(async () => { if ((await overview())?.games[roomOf(game)]) { clearInterval(back); location.reload(); } }, 1000); });
      $("banner").textContent = "";
      return room;
    } catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
}

const roundOf = (game: string) => { const [id, mode] = game.split("/"); return GAMES[id]?.rounds?.[mode]; };
/** The name of a round like "crumble/korace". */
export const gameName = (game: string): string => roundOf(game)?.name ?? "A surprise";
export const gameIcon = (game: string): HTMLElement => el("i", { className: "sign", innerHTML: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${roundOf(game)?.icon ?? '<circle cx="12" cy="12" r="9"/>'}</svg>` });

/** Lets the page in a frame sleep: it draws nothing and makes no sound, but it stays in its room and remembers everything. */
type Sleeper = Window & { asleep?: { list: FrameRequestCallback[]; draw: Window["requestAnimationFrame"] } };
function sleep(w: Sleeper): void {
  if (w.asleep) return;
  const list: FrameRequestCallback[] = [];
  w.asleep = { list, draw: w.requestAnimationFrame };
  w.requestAnimationFrame = (f) => list.push(f);
  Object.defineProperty(w.document, "hidden", { configurable: true, get: () => true });
  w.document.dispatchEvent(new Event("visibilitychange"));
}
function wake(w: Sleeper): void {
  if (!w.asleep) return;
  const { list, draw } = w.asleep;
  delete w.asleep; w.requestAnimationFrame = draw; delete (w.document as { hidden?: unknown }).hidden;
  w.document.dispatchEvent(new Event("visibilitychange"));
  for (const f of list) w.requestAnimationFrame(f);
}
/** Phones have little memory, so they don't keep a sleeping page next to a game. */
const small = matchMedia("(pointer: coarse)").matches;

/** One round of another game, or the normal room of one to visit, on top of this page. */
export class RoundFrame {
  /** What is on top of this page now. */
  frame: HTMLIFrameElement | null = null;
  /** The game that you visit, or "". */
  visiting = "";
  /** Where you want to be in there, when that game knows places. It finds this in its address as "at". */
  at = "";
  /** With this a page that you visited goes to sleep instead of away, so the next visit starts at once. */
  keep = false;
  /** Decides when a page that you visit comes into view, and when it goes. Each calls `now` at a moment that nobody sees the change. */
  gate: { come(now: () => void): void; go(now: () => void): void } | null = null;
  /** The page that you visit or visited, awake or asleep. */
  guest: HTMLIFrameElement | null = null;
  private guestKey = "";
  private loaded = false;
  private since = 0;
  private shown = "";
  private finished = "";
  private readonly changed: () => void;
  /** `changed` is called when the round comes and goes. */
  constructor(changed: () => void) {
    this.changed = changed;
    addEventListener("message", (e) => { if (e.origin === location.origin && e.data === ROUND_OVER && e.source === this.frame?.contentWindow) this.leave(); });
  }
  /** Nothing of this page can be seen, so it does not have to draw. A page that comes in softly leaves it visible for a moment. */
  get covers(): boolean { return !!this.frame && (this.frame !== this.guest || !this.keep || (this.guest!.classList.contains("in") && performance.now() - this.since > 650)); }
  /** Back to this page, from a round that is over or from a visit. */
  leave(): void { if (this.visiting) this.visiting = ""; else this.finished = this.shown; this.show(null); focus(); }
  /** Loads a page to visit before anybody asks for it. */
  prepare(game: string): void { if (this.keep && !this.guest && !this.frame && !small) this.invite(game, ""); }
  private make(src: string, title: string): HTMLIFrameElement {
    const f = el("iframe", { title, allow: "autoplay; fullscreen; gamepad" }), as = new URLSearchParams(location.search).get("as");
    f.src = as ? `${src}&as=${encodeURIComponent(as)}` : src;
    return f;
  }
  private invite(game: string, at: string): void {
    this.dismiss();
    const f = this.guest = this.make(`/${game}?visit=1${at ? `&at=${encodeURIComponent(at)}` : ""}`, GAMES[game]?.name ?? "");
    this.guestKey = `${game} ${at}`; this.loaded = false;
    f.className = this.keep ? "guest" : "";
    f.onload = () => {
      if (this.guest !== f) return;
      this.loaded = true;
      if (this.frame === f) { this.arrive(); return; }
      // It gets a moment to get ready before it sleeps.
      setTimeout(() => { if (this.guest === f && this.frame !== f && f.contentWindow) sleep(f.contentWindow); }, 4000);
    };
    document.body.append(f);
  }
  private arrive(): void {
    const f = this.guest!, now = () => { if (this.frame !== f) return; this.since = performance.now(); f.classList.add("in"); f.contentWindow?.focus(); };
    if (this.gate) this.gate.come(now); else now();
  }
  private dismiss(): void { this.guest?.remove(); this.guest = null; this.guestKey = ""; }
  /** Shows this round, or nothing. Call it as often as you like. */
  show(r: Trip | null): void {
    const on = !!r?.room && r.id !== this.finished, want = on ? r!.id : this.visiting && `visit ${this.visiting} ${this.at}`;
    if (want === this.shown) return;
    this.shown = want;
    const old = this.frame, guest = this.guest;
    this.frame = null;
    if (old && old !== guest) old.remove();
    if (old && old === guest) {
      if (!this.keep || (on && small)) this.dismiss();
      else {
        const away = () => { if (this.frame === old) return; old.id = ""; old.classList.remove("in"); setTimeout(() => { if (this.guest === old && this.frame !== old && old.contentWindow) sleep(old.contentWindow); }, 500); };
        if (this.gate && !on) this.gate.go(away); else away();
      }
    }
    document.body.classList.toggle("playing", !!want);
    if (on) {
      if (small) this.dismiss();
      const q = new URLSearchParams({ round: r!.room }); if (r!.laws.length) q.set("laws", r!.laws.join());
      const f = this.frame = this.make(`/${r!.game.split("/")[0]}?${q}`, gameName(r!.game));
      f.id = "round"; f.onload = () => f.contentWindow?.focus();
      document.body.append(f); f.focus();
    } else if (want) {
      const key = `${this.visiting} ${this.at}`, ready = this.guest && this.guestKey === key;
      if (!ready) this.invite(this.visiting, this.at);
      const f = this.frame = this.guest!; f.id = "round"; this.since = performance.now();
      if (f.contentWindow) wake(f.contentWindow);
      if (ready && this.loaded) setTimeout(() => { if (this.frame === f) this.arrive(); }, this.keep && !this.gate ? 380 : 0);
      f.focus();
    }
    this.changed();
  }
}
