import { Client, type Room } from "@colyseus/sdk";
import type { Earned } from "../shared/achievements.ts";
import type { MatchMode, MatchPlayer, MatchState, Profile } from "../shared/match.ts";
import type { SkinDef } from "../shared/common.ts";
import type { RivalNews } from "../shared/rivals.ts";
import type { SignedLaw } from "../shared/laws.ts";
import { DOZED, REPLACED, RESUME_SECONDS, TICK_RATE } from "../shared/config.ts";
import { withMixes } from "../shared/outfit.ts";
import { ROUND_OVER, type RoundRanks, type Stake } from "../shared/round.ts";
import { SHIP } from "../shared/ship.ts";
import type { ContentOp } from "../shared/store.ts";
import type { Admin } from "./admin.ts";
import type { Camera } from "three";
import { initAudio, play, speaker, unlockAudio, volume } from "./audio.ts";
import { sayAwake, tellAround } from "./awake.ts";
import { teams } from "./character.ts";
import { raise } from "./curtain.ts";
import { failed, loadingWas, patience } from "./download.ts";
import { GAMES, OWN, overview } from "./games.ts";
import { rivalNotice } from "./rivals.ts";
import { $, el, toast } from "./dom.ts";
import { EarnedCard, EarnedPopup } from "./earned.ts";
import { LootSign } from "./loot.ts";
import type { MenuActions } from "./menu.ts";
import { joinInTime, roundGone, STUCK } from "./join.ts";
import { LawScreen, quiet, type Where } from "./laws.ts";
import { knowMe } from "./login.ts";
import { playerCode, save, saved } from "./player.ts";
import { cameWith } from "./choose.ts";
import { keepDiary } from "./trouble.ts";
import { teamsSeen } from "../shared/split.ts";
import "./zoom.ts";

export { save, saved };

/** This page shows one round inside the page of another game. See core/shared/round.ts. */
const round = new URLSearchParams(location.search).get("round");
/** This page is open inside the page of another game, as a place to visit. Your own room, but the other game has the menu. */
export const visiting = !round && parent !== window && new URLSearchParams(location.search).has("visit");
if (round || visiting) document.body.classList.add("round");
/** Another room of the same game, like the battle of the war. A round or a visit never has one. */
export const table = round || visiting ? "" : new URLSearchParams(location.search).get("table") ?? "";
/** The name of the room that this page is for. */
export const roomOf = (game: string): string => (table ? `${game}-${table}` : game);
/** The laws of this round that only change what you see and how you steer. The others are in the settings. */
const laws = (round && new URLSearchParams(location.search).get("laws") || "").split(",");
if (laws.includes("dark")) document.body.classList.add("dark");
/** While the lights are out, only this place on the screen has light. */
export function lightAt(at: { x: number; y: number }): void {
  if (!laws.includes("dark")) return;
  document.body.style.setProperty("--light", `${Math.round(at.x)}px ${Math.round(at.y)}px`);
}
/** Multiply sideways steering with this: -1 while left and right are swapped. */
export const mirror = laws.includes("wrong") ? -1 : 1;
let screen: LawScreen | null = null;
/** Shows the laws of this round on top of the picture. Call it every frame after drawing, with the camera, where everybody is, and how high their heads are. */
export const showLaws = (camera: Camera, where: Where, tall?: number): void => { screen?.look(camera, where, tall); };
/** For the game that asks for rounds: what the round on top of this page is about. */
export const giveStake = (s: Stake | null | undefined): void => { (window as { partyStake?: Stake | null }).partyStake = s ?? null; };
/** For the game that is played: what this round is about, or null. The page around this one knows. */
export function stakeOf(): Stake | null {
  if (!round || parent === window) return null;
  try { return (parent as unknown as { partyStake?: Stake | null }).partyStake ?? null; } catch { return null; }
}
let current: { room: Room; state: AnyState; me: string; skins?: Record<string, SkinDef> } | null = null;
/** A borrowed game shares only its public order with the page around it. */
let lastRanks = "", ranks: RoundRanks | null = null;
export function ranksOf(frame?: HTMLIFrameElement): RoundRanks | null {
  if (frame) {
    try { return (frame.contentWindow as { partyRanks?: RoundRanks } | null)?.partyRanks ?? null; } catch { return null; }
  }
  const next = current?.state.roundRanks;
  if (!next) return null;
  if (next !== lastRanks) { ranks = JSON.parse(next); lastRanks = next; }
  return ranks;
}
if (round) Object.defineProperty(window, "partyRanks", { get: () => ranksOf() });
/** The match itself, for the parts of the screen that are about everybody, also while you practise. */
export const now = (): Readonly<NonNullable<typeof current>> | null => current;
/** Before the start: you have read it, and want to begin. The match starts as soon as everybody said so. */
export const sayReady = (ready = true): void => { current?.room.send("profile", { ready } satisfies Profile); };
/** Is somebody ready to begin? Computer players always are. */
export const isReady = (id: string): boolean => { const p = current?.state.players.get(id); return !!p && (p.bot || p.ready); };
/** The laws of this round with who wrote them, as soon as the server told. They are in LAWS of core/shared/laws.ts. */
export const lawsNow = (): readonly SignedLaw[] => screen?.written ?? [];
/** The page around this one takes over again. */
export const roundOver = (): void => { parent.postMessage(ROUND_OVER, location.origin); };

async function connect(game: string, client: Client): Promise<Room> {
  const color = saved("color"), tint = new URLSearchParams(location.search).get("tint"), sides = round || visiting ? null : cameWith(roomOf(game));
  for (;;) {
    const me = { uid: playerCode, name: saved("name"), cls: saved(`${game}-class`), skin: saved("skin"), color: color ? Number(color) : undefined, tint: tint ? Number(tint) : undefined, ...sides };
    try { return await joinInTime(round ? client.joinById(round, me) : client.join(roomOf(game), me)); }
    catch (e) {
      // It is over already.
      if (round && roundGone(e)) { roundOver(); return new Promise(() => {}); }
      console.warn("Could not join", e);
      if (!/full|locked/i.test(String(e))) failed(e instanceof Error ? e.message : "joining failed");
      raise();
      $("banner").textContent = /full|locked/i.test(String(e)) ? "The game is full, waiting for a spot…" : "Looking for the game…";
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

/** Covers everything, also the menu. */
function notice(...text: (string | Node)[]): void {
  raise();
  document.querySelector(".notice")?.remove();
  document.body.append(el("div", { className: "notice", role: "alert" }, ...text));
}
/** Lost the connection. Waits until the game answers again, because reloading without a network shows an error page that stays. */
async function comeBack(game: string, client: Client): Promise<void> {
  notice(el("b", {}, "Reconnecting…"));
  for (;;) {
    // The game list can arrive on an old HTTP connection while new sockets still fail.
    if ((await overview())?.games[game] && await client.getLatency().then(() => true, () => false)) return location.reload();
    await new Promise((r) => setTimeout(r, 500));
  }
}
/** Another game needs you back: shows it on top of this one. */
function listen(game: string, me: string): void {
  const strip = el("a", { className: "call" });
  setInterval(async () => {
    const games = document.hidden ? null : (await overview())?.games, id = Object.keys(games ?? {}).find((g) => g !== game && games![g].call?.who.includes(me));
    if (!id) return strip.remove();
    strip.href = GAMES[id].href;
    strip.replaceChildren(el("b", {}, GAMES[id].name), ` ${games![id].call!.text}`);
    if (!strip.isConnected) document.body.append(strip);
  }, 3000);
}
/** The same person opened this game in another tab or on another device. */
function elsewhere(): void {
  notice(el("b", {}, "You are playing somewhere else"), el("button", { onclick: () => location.reload() }, "Play here"));
}

/** Nobody was here for a while, so the others went on without waiting. */
function dozed(): void {
  notice(el("b", {}, "You were away for a while"), el("button", { onclick: () => location.reload() }, "I'm back"));
  // Whoever left the page comes back by looking at it again.
  if (document.hidden) document.addEventListener("visibilitychange", () => { if (!document.hidden) location.reload(); });
}

/** One person in the lobby: walks to a place on the floor, does something, or (only the host) takes everybody to another game. */
export interface Lounge { x?: number; z?: number; /** Where they stand at this moment, for somebody who comes in later. */ now?: boolean; act?: string; go?: string }
type AnyState = MatchState<MatchPlayer> & { botMode: string; botLevel?: string; openAdmin: boolean };
interface AnyContent { skins?: Record<string, SkinDef>; modes: Record<string, MatchMode>; view: Record<string, { volume: number }> }
export interface SessionEvents<C> {
  /** The content arrived, or somebody edited it. */
  content(c: C): void;
  /** The match went to another phase. */
  phase?(now: string, before: string): void;
}

/** Your connection to one game, and everything about it that works the same in all games. */
export class Session<S extends object, C extends object> {
  readonly room: Room;
  readonly state: S;
  /** Your own player id. */
  readonly me: string;
  private game: string;
  private text = "";
  private match = "";
  private phase = "";
  private earned = new EarnedCard();
  private popup = new EarnedPopup();
  /** The bags and boxes that wait for you. A round inside another game has none: that game is what brings them. */
  readonly loot: LootSign | null;

  /** Waits until there is a place in the game. The name of a game is the name of its folder. */
  static async join<S extends object, C extends object>(game: string): Promise<Session<S, C>> {
    // Name, skin and colour are the same in all games. Classes differ, so each game remembers its own.
    // A friend who scanned the code comes in here and not through the main menu. A page inside another page has asked already.
    if (!round && !visiting) {
      const how = await knowMe(true);
      if (how === "old" || how === "new") { location.reload(); await new Promise(() => {}); }
    }
    const client = new Client(`${location.origin.replace(/^http/, "ws")}/play/${game}`);
    const done = patience("Joining the game"), room = await connect(game, client);
    // Updates follow the simulation directly, so the handshake has no separate patch interval.
    room.clock.setPatchInterval?.(1000 / TICK_RATE);
    // Until we know our player id, a lost hello needs a fresh join.
    room.reconnection.enabled = false;
    let over = false;
    if (round) room.onMessage("over", () => { over = true; roundOver(); });
    // No answer on a socket that is open: start again.
    const deaf = setTimeout(() => void comeBack(roomOf(game), client), STUCK);
    room.onLeave((code) => {
      // A newer tab may have taken over before we heard who we are.
      clearTimeout(deaf); done();
      if (over) return;
      if (code === REPLACED) elsewhere(); else if (code === DOZED) dozed(); else void comeBack(roomOf(game), client);
    });
    const me = await new Promise<string>((done) => { room.onMessage("you", done); room.send("hello"); });
    clearTimeout(deaf); done();
    $("banner").textContent = "";
    // The main menu offers to go on here.
    if (!round && !visiting) { save("last", roomOf(game)); if (!OWN.includes(roomOf(game))) save("machine", roomOf(game)); listen(roomOf(game), me); }
    return new Session<S, C>(game, room, me);
  }

  private constructor(game: string, room: Room, me: string) {
    this.game = game;
    this.loot = round || visiting && game !== SHIP ? null : new LootSign(roomOf(game));
    if (this.loot && game !== SHIP) this.actions.ship = { there: () => this.loot!.ship, visit: () => this.loot!.visit() };
    this.room = room;
    this.state = room.state as unknown as S;
    this.me = me;
    current = { room, state: this.any, me };
    // Retry an interrupted socket in place. Never queue old orders for the next connection.
    Object.assign(room.reconnection, { enabled: true, minUptime: 0, maxRetries: 8, delay: 75, maxDelay: 1000, maxEnqueuedMessages: 0 });
    let warning: number, deadline: number;
    const stop = () => { clearTimeout(warning); clearTimeout(deadline); };
    room.onLeave(stop);
    room.onDrop(() => {
      if (this.recovering) return;
      this.recovering = true;
      warning = window.setTimeout(() => notice(el("b", {}, "Reconnecting…")), 400);
      // A socket stuck opening never consumes a retry. Fall back to a fresh join.
      deadline = window.setTimeout(() => {
        if (room.reconnection.isReconnecting) void room.leave();
        else room.connection.close(1000); // Joined, but the snapshot never arrived.
      }, RESUME_SECONDS * 1000);
    });
    room.onReconnect(() => room.onStateChange.once(() => {
      if (!this.recovering) return;
      stop();
      this.recovering = false;
      document.querySelector(".notice")?.remove();
      for (const refresh of this.refreshers) refresh();
    }));
    if (laws.some((l) => l)) {
      screen = new LawScreen(room, me, laws);
      this.onResume(() => room.send("law", {}));
    }
    keepDiary(room, round ?? roomOf(game), loadingWas());
    if (round || visiting) { if (parent !== window) tellAround(); } else sayAwake(room);
    room.onMessage("toast", (t: string) => toast(t));
    room.onMessage("popup", (title: string) => this.popup.show(title));
    room.onMessage("rival", (n: RivalNews) => {
      const other = this.any.players?.get(n.by === me ? n.id : n.by);
      if (other) this.popup.rival(rivalNotice(n, me, other.name));
    });
    room.onMessage("earned", (list: Earned[]) => this.earned.show(list, me));
  }

  private recovering = false;
  private refreshers: (() => void)[] = [];
  /** Request private information again after the room's fresh snapshot. */
  onResume(refresh: () => void): void { this.refreshers.push(refresh); }

  private get any() { return this.state as unknown as AnyState; }
  isHost = (): boolean => !!this.any.players.get(this.me)?.host;
  /** Changes your name, class and so on, and remembers it for next time. */
  profile = (p: Profile): void => {
    if (p.name !== undefined) save("name", p.name);
    if (p.cls !== undefined) save(`${this.game}-class`, p.cls);
    if (p.skin !== undefined) save("skin", p.skin);
    if (p.color !== undefined) save("color", String(p.color));
    this.room.send("profile", p);
  };
  /** What the menu can do in any game. */
  readonly actions = {
    /** Your ship, while you wait in the lobby. Only when it runs on this computer. */
    ship: undefined as MenuActions["ship"],
    profile: this.profile,
    match: (m: object) => this.room.send("match", m),
    enter: () => this.room.send("enter"),
    leave: () => this.room.send("leave"),
    claim: () => this.room.send("claim"),
    /** Where you stand in the lobby and what you do there, for the others to see. */
    lobby: (m: Lounge) => this.room.send("lobby", m),
    onLobby: (f: (id: string, m: Lounge) => void) => { this.room.onMessage("lobby", ([id, m]: [string, Lounge]) => f(id, m)); },
  };
  /** What the console needs from any game, except its store and content. */
  readonly console = {
    state: () => this.any,
    me: () => this.me,
    isHost: this.isHost,
    edit: (op: ContentOp) => this.room.send("content", op),
    match: this.actions.match,
  };

  /** Call every frame, before drawing. Returns false as long as the game has not arrived yet. */
  update(admin: Admin, on: SessionEvents<C>): boolean {
    const s = this.any;
    if (this.recovering || !s.players?.get(this.me) || !s.content || s.content === "{}") return false;
    if (s.content !== this.text) {
      this.text = s.content;
      const c = JSON.parse(s.content) as C & AnyContent;
      // Outfits that people put together themselves are not in the list.
      if (c.skins) c.skins = withMixes(c.skins);
      if (current) current.skins = c.skins;
      volume.value = quiet(laws) ? 0 : c.view.main.volume;
      speaker.volume = c.view.main.volume;
      this.modes = c.modes;
      on.content(c);
      admin.refresh();
      raise();
    }
    const match = [s.mode, s.level, s.split, s.botCount, s.botMode, s.botLevel, s.openAdmin, this.isHost()].join();
    if (match !== this.match) { this.match = match; admin.refresh(); }
    teams.count = teamsSeen(this.modes[s.mode], s);
    if (s.phase !== this.phase) {
      const before = this.phase;
      this.phase = s.phase;
      if (s.phase === "results" && before) play("win");
      // The next round starts with its own title, in the same corner.
      if (s.phase !== "results") this.earned.hide();
      if (s.phase === "results") this.popup.end();
      if (s.phase === "lobby" || s.phase === "countdown") this.popup.clear();
      on.phase?.(s.phase, before);
    }
    this.earned.place();
    this.loot?.update(s.phase);
    return true;
  }
  private modes: Record<string, MatchMode> = {};
}

/** Prepares the sounds. Browsers only allow them after the first key press, click or tap. */
export function startSound(...more: (() => void)[]): void {
  try { initAudio(); for (const f of more) f(); } catch (e) { console.warn("No sound on this device", e); }
  // On touch screens only the end of a tap counts.
  for (const type of ["pointerdown", "keydown", "pointerup"]) addEventListener(type, unlockAudio);
}
