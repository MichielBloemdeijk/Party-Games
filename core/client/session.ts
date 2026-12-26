import { Client, type Room } from "@colyseus/sdk";
import type { MatchMode, MatchPlayer, MatchState, Profile } from "../shared/match.ts";
import type { ContentOp } from "../shared/store.ts";
import type { Admin } from "./admin.ts";
import { initAudio, play, unlockAudio, volume } from "./audio.ts";
import { teams } from "./character.ts";
import { $, toast } from "./dom.ts";

export const saved = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
export const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };

/** Survives a reload of this tab, so the server can give you your score, team and seat back. */
function tabId(): string {
  try {
    const id = sessionStorage.getItem("uid") ?? Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("uid", id);
    return id;
  } catch { return ""; }
}
const NAMES = ["Biscuit", "Comet", "Pickle", "Waffle", "Turbo", "Noodle", "Pebble", "Mango", "Sprout", "Rocket", "Badger", "Pancake"];

async function connect(game: string): Promise<Room> {
  // In development the page and the game server use different ports.
  const client = new Client(import.meta.env.DEV ? `ws://${location.hostname}:${import.meta.env.VITE_GAME_PORT ?? 2567}` : location.origin.replace(/^http/, "ws")), color = saved("color");
  for (;;) {
    try { return await client.join(game, { uid: tabId(), name: saved("name"), cls: saved(`${game}-class`), skin: saved("skin"), color: color ? Number(color) : undefined }); }
    catch (e) {
      console.warn("Could not join", e);
      $("banner").textContent = /full|locked/i.test(String(e)) ? "The game is full, waiting for a spot…" : "Looking for the game…";
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

type AnyState = MatchState<MatchPlayer> & { botMode: string; botLevel?: string; openAdmin: boolean };
interface AnyContent { modes: Record<string, MatchMode>; view: Record<string, { volume: number }> }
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

  /** Waits until there is a place in the game. The name of a game is the name of its folder. */
  static async join<S extends object, C extends object>(game: string): Promise<Session<S, C>> {
    // Name, skin and colour are the same in all games. Classes differ, so each game remembers its own.
    if (!saved("name")) save("name", NAMES[Math.floor(Math.random() * NAMES.length)]);
    const room = await connect(game);
    $("banner").textContent = "";
    return new Session<S, C>(game, room);
  }

  private constructor(game: string, room: Room) {
    this.game = game;
    this.room = room;
    this.state = room.state as unknown as S;
    this.me = room.sessionId;
    room.onMessage("toast", (t: string) => toast(t));
    // The server restarts when its code changes, so reconnect by reloading.
    room.onLeave(() => { $("banner").textContent = "Reconnecting…"; setTimeout(() => location.reload(), 1500); });
  }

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
    profile: this.profile,
    match: (m: object) => this.room.send("match", m),
    enter: () => this.room.send("enter"),
    leave: () => this.room.send("leave"),
    claim: () => this.room.send("claim"),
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
    if (!s.players?.get(this.me) || !s.content || s.content === "{}") return false;
    if (s.content !== this.text) {
      this.text = s.content;
      const c = JSON.parse(s.content) as C & AnyContent;
      volume.value = c.view.main.volume;
      this.modes = c.modes;
      on.content(c);
      admin.refresh();
    }
    const match = [s.mode, s.level, s.botCount, s.botMode, s.botLevel, s.openAdmin, this.isHost()].join();
    if (match !== this.match) { this.match = match; admin.refresh(); }
    const n = Math.floor(this.modes[s.mode]?.teams ?? 0);
    teams.count = n >= 2 ? n : 0;
    if (s.phase !== this.phase) {
      const before = this.phase;
      this.phase = s.phase;
      if (s.phase === "results" && before) play("win");
      on.phase?.(s.phase, before);
    }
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
