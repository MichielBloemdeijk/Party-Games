import { Client, type Room } from "@colyseus/sdk";
import { ROUND_OVER } from "../shared/round.ts";
import type { Trip } from "../shared/trip.ts";
import { $, el } from "./dom.ts";
import { GAMES, overview } from "./games.ts";
import { joinInTime, roundGone } from "./join.ts";
import { roomOf, roundOver } from "./session.ts";

// For the pages of long games, which play rounds of other games and can be shown on a big screen.

// A nested round can own keyboard focus. Let its replay or camera picker consume Escape first.
if (parent !== window && new URLSearchParams(location.search).has("watch")) addEventListener("keydown", event => {
  if (event.key === "Escape") setTimeout(() => { if (!event.defaultPrevented) top?.postMessage("tv-channels", location.origin); }, 0);
});

/** Joins only to look, for a big screen that everybody can see. Keeps trying, and loads the page again after a restart. */
export async function joinToWatch(game: string): Promise<Room> {
  document.body.classList.add("watch");
  const round = new URLSearchParams(location.search).get("round");
  const client = new Client(`${location.origin.replace(/^http/, "ws")}/play/${game}?tv=1`);
  for (;;) {
    try {
      const display = { uid: "", watch: true };
      const room = await joinInTime(round ? client.joinById(round, display) : client.join(roomOf(game), display));
      room.reconnection.enabled = false;
      room.onMessage("*", () => {});
      let over = false;
      if (round) room.onMessage("over", () => { over = true; roundOver(); });
      room.onLeave(() => {
        if (over) return;
        if (!document.body.classList.contains("on-air")) {
          // The parent will load the round again. Stop its sound, camera and second reconnect screen.
          document.getElementById("round")?.remove();
          document.body.append(el("div", { className: "notice tv-wait", role: "status" },
            el("strong", {}, GAMES[roomOf(game)].name), el("span", {}, "Reconnecting…")));
        }
        const back = setInterval(async () => { if ((await overview())?.games[roomOf(game)]) { clearInterval(back); location.reload(); } }, 1000);
      });
      $("banner").textContent = "";
      return room;
    } catch (e) {
      if (round && roundGone(e)) {
        if (parent !== window) roundOver();
        else $("banner").textContent = "This round is over";
        return new Promise(() => {});
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

const roundOf = (game: string) => { const [id, mode] = game.split("/"); return GAMES[id]?.rounds?.[mode]; };
/** The name of a round like "crumble/korace". */
export const gameName = (game: string): string => roundOf(game)?.name ?? "A surprise";
/** What you do in it, in one line. */
export const gameAbout = (game: string): string => roundOf(game)?.about ?? GAMES[game.split("/")[0]]?.about ?? "";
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
  /** The colour you have on this page, so that you look the same on the page that you visit. */
  tint: () => number | undefined = () => undefined;
  /** With this a page that you visited goes to sleep instead of away, so the next visit starts at once. */
  keep = false;
  /** Decides when another page comes into view, and when it goes. Each calls `now` at a moment that nobody sees the change. `round` is a game, and not a visit. */
  gate: { come(now: () => void, round: boolean): void; go(now: () => void, round: boolean): void } | null = null;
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
  get covers(): boolean { return !!this.frame && ((this.frame === this.guest ? !this.keep : !this.gate) || (this.frame.classList.contains("in") && performance.now() - this.since > 650)); }
  /** A game is there but not in view yet: it still loads. */
  get waits(): boolean { return !!this.frame && this.frame !== this.guest && !!this.gate && !this.frame.classList.contains("in"); }
  /** Back to this page, from a round that is over or from a visit. */
  leave(): void { if (this.visiting) this.visiting = ""; else this.finished = this.shown; this.show(null); focus(); }
  /** Loads a page to visit before anybody asks for it. */
  prepare(game: string): void { if (this.keep && !this.guest && !this.frame && !small) this.invite(game, ""); }
  private make(src: string, title: string): HTMLIFrameElement {
    const f = el("iframe", { ariaLabel: title, allow: "autoplay; fullscreen; gamepad" }), as = new URLSearchParams(location.search).get("as");
    f.src = as ? `${src}&as=${encodeURIComponent(as)}` : src;
    return f;
  }
  private invite(game: string, at: string): void {
    this.dismiss();
    const tint = this.tint();
    const f = this.guest = this.make(`/${game}?visit=1${at ? `&at=${encodeURIComponent(at)}` : ""}${tint === undefined ? "" : `&tint=${tint}`}`, GAMES[game]?.name ?? "");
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
    if (this.gate) this.gate.come(now, false); else now();
  }
  /** Shows a game when it has something to show: it is in its room, and has drawn a few pictures. */
  private drawn(f: HTMLIFrameElement): void {
    const from = performance.now(); let n = 0;
    const now = () => { if (this.frame !== f) return; this.since = performance.now(); f.classList.add("in"); this.covering(); f.contentWindow?.focus(); };
    const look = () => {
      if (this.frame !== f) return;
      const d = f.contentDocument, w = f.contentWindow, there = !!d && d.readyState === "complete" && !!d.querySelector("canvas") && !d.getElementById("banner")?.textContent;
      if ((there && ++n > 6) || performance.now() - from > 12000) { this.gate!.come(now, true); return; }
      if (there && w) w.requestAnimationFrame(look); else setTimeout(look, 60);
    };
    look();
  }
  /** The menus of this page go when another one covers it. */
  private covering(): void { document.body.classList.toggle("playing", !!this.frame && !this.waits); }
  private dismiss(): void { this.guest?.remove(); this.guest = null; this.guestKey = ""; }
  /** Shows this round, or nothing. Call it as often as you like. */
  show(r: Trip | null): void {
    const on = !!r?.room && r.id !== this.finished, want = on ? r!.id : this.visiting && `visit ${this.visiting} ${this.at}`;
    if (want === this.shown) return;
    this.shown = want;
    const old = this.frame, guest = this.guest;
    this.frame = null;
    if (old && old !== guest) { if (this.gate && old.classList.contains("in")) this.gate.go(() => old.remove(), true); else old.remove(); }
    if (old && old === guest) {
      // A page that nobody sees may not keep the mouse, or nothing on this page could be clicked any more.
      old.contentDocument?.exitPointerLock?.(); old.blur();
      if (!this.keep || (on && small)) this.dismiss();
      else {
        const away = () => { if (this.frame === old) return; old.id = ""; old.classList.remove("in"); setTimeout(() => { if (this.guest === old && this.frame !== old && old.contentWindow) sleep(old.contentWindow); }, 500); };
        if (this.gate && !on) this.gate.go(away, false); else away();
      }
    }
    if (on) {
      if (small) this.dismiss();
      const q = new URLSearchParams({ round: r!.room }); if (r!.laws.length) q.set("laws", r!.laws.join());
      // The display follows the same room, without joining the roster or bringing a profile.
      if (new URLSearchParams(location.search).has("watch")) q.set("watch", "");
      const f = this.frame = this.make(`/${r!.game.split("/")[0]}?${q}`, gameName(r!.game));
      f.id = "round"; f.onload = () => f.contentWindow?.focus();
      if (this.gate) f.className = "comes";
      document.body.append(f); if (this.gate) this.drawn(f); else f.focus();
    } else if (want) {
      const key = `${this.visiting} ${this.at}`, ready = this.guest && this.guestKey === key;
      if (!ready) this.invite(this.visiting, this.at);
      const f = this.frame = this.guest!; f.id = "round"; this.since = performance.now();
      if (f.contentWindow) wake(f.contentWindow);
      if (ready && this.loaded) setTimeout(() => { if (this.frame === f) this.arrive(); }, this.keep && !this.gate ? 380 : 0);
      f.focus();
    }
    this.covering(); this.changed();
  }
}
