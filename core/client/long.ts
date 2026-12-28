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
/** What you do in it, in one line. */
export const gameAbout = (game: string): string => roundOf(game)?.about ?? GAMES[game.split("/")[0]]?.about ?? "";
export const gameIcon = (game: string): HTMLElement => el("i", { className: "sign", innerHTML: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${roundOf(game)?.icon ?? '<circle cx="12" cy="12" r="9"/>'}</svg>` });

/** One round of another game, or the normal room of one to visit, on top of this page. */
export class RoundFrame {
  frame: HTMLIFrameElement | null = null;
  /** The game that you visit, or "". */
  visiting = "";
  /** Where you want to be in there, when that game knows places. It finds this in its address as "at". */
  at = "";
  private shown = "";
  private finished = "";
  private readonly changed: () => void;
  /** `changed` is called when the round comes and goes. */
  constructor(changed: () => void) {
    this.changed = changed;
    addEventListener("message", (e) => { if (e.origin === location.origin && e.data === ROUND_OVER && e.source === this.frame?.contentWindow) this.leave(); });
  }
  /** Back to this page, from a round that is over or from a visit. */
  leave(): void { if (this.visiting) this.visiting = ""; else this.finished = this.shown; this.show(null); focus(); }
  /** Shows this round, or nothing. Call it as often as you like. */
  show(r: Trip | null): void {
    const on = !!r?.room && r.id !== this.finished, want = on ? r!.id : this.visiting && `visit ${this.visiting} ${this.at}`;
    if (want === this.shown) return;
    this.shown = want;
    this.frame?.remove(); this.frame = null;
    document.body.classList.toggle("playing", !!want);
    if (want) {
      const q = new URLSearchParams(on ? { round: r!.room } : { visit: "1" }), as = new URLSearchParams(location.search).get("as");
      if (on && r!.laws.length) q.set("laws", r!.laws.join());
      if (!on && this.at) q.set("at", this.at);
      if (as) q.set("as", as);
      const f = el("iframe", { id: "round", title: on ? gameName(r!.game) : GAMES[this.visiting]?.name ?? "", allow: "autoplay; fullscreen; gamepad" });
      f.onload = () => f.contentWindow?.focus();
      f.src = `/${on ? r!.game.split("/")[0] : this.visiting}?${q}`;
      document.body.append(f);
      this.frame = f; f.focus();
    }
    this.changed();
  }
}
