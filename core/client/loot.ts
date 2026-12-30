import { OPENED, PRIZES, readOpened, whatIs, type LootAsk, type Opened, type Pile } from "../shared/loot.ts";
import { SHIP } from "../shared/ship.ts";
import { ROUND_OVER } from "../shared/round.ts";
import { bag, chest } from "./chest.ts";
import { $, el, setText } from "./dom.ts";
import { GAMES } from "./games.ts";
import { menuSounds, tune } from "./menu-sounds.ts";
import { playerCode } from "./player.ts";
import "./loot.css";

/** Asks the ship what you can open, and opens it. Null when the ship does not answer. */
export async function askLoot(ask: LootAsk = {}): Promise<Opened | null> {
  try {
    const res = await fetch("/loot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: playerCode, ...ask }) });
    return res.ok ? readOpened(await res.json()) : null;
  } catch { return null; }
}

/** Other pages of the same person, in a frame on top of this one. */
const mine = (path: string): string => { const as = new URLSearchParams(location.search).get("as"); return as ? `${path}${path.includes("?") ? "&" : "?"}as=${encodeURIComponent(as)}` : path; };
const framed = (src: string, title: string): HTMLIFrameElement => { const f = el("iframe", { className: "over-lobby", ariaLabel: title, allow: "autoplay; fullscreen; gamepad" }); f.src = mine(src); f.onload = () => f.contentWindow?.focus(); return f; };

/** Seconds after the end of a match that the winner is alone on the screen, and when to ask what you got. The ship may hear about it a moment later. */
const ALONE = 3.2, ASK = [0.6, 1.8, 3.1];
/** Tries again after so many seconds when the ship does not answer. */
const AGAIN = 5;

/** On a phone that stands upright, the button lies on the stage above the ticket. */
const UPRIGHT = matchMedia("(max-width: 899px) and (min-height: 521px)");
/**
 * The bags and boxes that wait for you, on the results and in the lobby of every game: a chest with how many there are.
 * It opens them over the page, and from there or from the lobby you can go to your ship. When a match starts both go away, and nothing is lost.
 */
export class LootSign {
  private pile: Pile | null = null;
  private revision = 0;
  private stale = false;
  /** How many boxes there were before this match, to say that you got one. */
  private before = 0;
  private phase = "";
  private since = 0;
  private asked = 0;
  private next = 0;
  private shown = "";
  private art = el("div");
  private count = el("b");
  private says = el("span");
  private button = el("button", { id: "loot", hidden: true, onclick: () => this.open() }, this.art, el("i"), el("div", {}, this.count, this.says));
  private frame: HTMLIFrameElement | null = null;
  private bar: HTMLElement | null = null;
  private readonly game: string;
  /** Where it may be, for a game where that is not only the results and the lobby. */
  where: ((phase: string) => boolean) | null = null;
  /** Shows your prizes. Elsewhere that is a visit to your ship. */
  prizes: () => void = () => this.visit(true);

  constructor(game: string) {
    this.game = game;
    document.body.append(this.button);
    addEventListener("message", (e) => {
      if (e.origin !== location.origin || !this.frame || e.source !== this.frame.contentWindow) return;
      if (e.data === ROUND_OVER || e.data === OPENED) this.close();
      if (e.data === PRIZES) { this.close(); this.prizes(); }
    });
  }

  /** Something of yours lies over this page. */
  get covers(): boolean { return !!this.frame; }
  get total(): number { return !this.stale && this.pile ? this.pile.bags + this.pile.boxes : 0; }
  /** The ship answered, so there is one to go to. */
  get ship(): boolean { return !!this.pile; }
  /** The ship tells it by itself while you are there. */
  heard(p: Pile): void { this.revision++; this.pile = p; this.stale = false; }

  private async ask(): Promise<void> {
    this.next = performance.now() + AGAIN * 1000;
    const request = ++this.revision, p = await askLoot();
    if (p && request === this.revision) { this.heard(p); this.next = Infinity; }
  }

  /** Call every frame. */
  update(phase: string): void {
    const now = performance.now(), here = this.where ? this.where(phase) : phase === "lobby" || phase === "results";
    if (phase !== this.phase) {
      if (phase === "results") { this.before = this.pile?.boxes ?? 0; this.asked = 0; this.next = Infinity; }
      else this.next = 0;
      this.phase = phase; this.since = now;
    }
    if (!here) { if (this.frame) this.close(); this.show(""); return; }
    const t = (now - this.since) / 1000;
    if (phase === "results" && this.asked < ASK.length && t > ASK[this.asked]) { this.asked++; void this.ask(); }
    else if (now > this.next && !document.hidden) void this.ask();
    this.show(!this.total || this.frame || (phase === "results" && t < ALONE) ? "" : phase === "results" || phase === "lobby" ? phase : "aboard");
  }
  private show(how: string): void {
    const p = this.pile, key = how && `${how} ${UPRIGHT.matches} ${p!.bags} ${p!.boxes}`;
    if (key === this.shown) return;
    const came = !this.shown; this.shown = key;
    this.button.hidden = !how;
    if (!how) return;
    // In the lobby it is one of the buttons that keys and a controller can reach.
    const menu = $("menu"), home = how !== "lobby" ? document.body : UPRIGHT.matches ? menu.querySelector<HTMLElement>(".go") ?? menu : menu;
    if (this.button.parentElement !== home) home.append(this.button);
    this.button.className = how + (p!.boxes ? " box" : "");
    this.art.replaceChildren(p!.boxes ? chest() : bag());
    setText(this.button.querySelector("i")!, String(this.total));
    setText(this.count, how === "results" && p!.boxes > this.before ? "You got a loot box!" : `Open ${this.total > 1 ? `all ${this.total}` : p!.boxes ? "your loot box" : "your bag"}`);
    setText(this.says, this.total > 1 || how === "results" && p!.boxes > this.before ? whatIs(p!).replace(/^./, (c) => c.toUpperCase()) : "See what is in it");
    this.button.ariaLabel = `Open ${whatIs(p!)}`;
    if (came && how === "results") menuSounds.ready();
  }

  /** Opens everything, over this page. */
  open(): void {
    if (this.frame) return;
    menuSounds.press();
    if (document.pointerLockElement) document.exitPointerLock();
    this.frame = framed(`/games/${SHIP}/open.html`, "Your bags and loot boxes");
    this.frame.classList.add("opens");
    document.body.append(this.frame); document.body.classList.add("covered");
    this.show("");
  }
  /** Goes aboard your own ship, while this game waits. */
  visit(prizes = false): void {
    if (this.frame) return;
    menuSounds.launch(); tune.stop();
    this.frame = framed(`/${SHIP}?visit=1&from=${this.game}${prizes ? "&at=prizes" : ""}`, "Your ship");
    this.bar = el("div", { className: "over-lobby-bar" }, el("span", {}, "Your ship"), el("button", { className: "candy", onclick: () => { menuSounds.back(); this.close(); } }, `Back to ${GAMES[this.game].name}`));
    document.body.append(this.frame, this.bar); document.body.classList.add("covered", "aboard-ship");
    this.show("");
  }
  /** Back to this page. */
  close(): void {
    const f = this.frame; if (!f) return;
    // You may have opened everything. Keep the ship available while we check the new count.
    this.revision++; this.stale = true;
    f.contentDocument?.exitPointerLock?.();
    f.remove(); this.bar?.remove(); this.frame = this.bar = null;
    if (document.body.classList.contains("aboard-ship") && this.phase === "lobby") tune.play(0.8);
    document.body.classList.remove("covered", "aboard-ship");
    this.next = 0; focus(); $("menu")?.querySelector<HTMLElement>(".start .big")?.focus({ preventScroll: true });
  }
}
