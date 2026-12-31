import type { Room } from "@colyseus/sdk";
import type { Camera, WebGLRenderer } from "three";
import type { SkinDef } from "../shared/common.ts";
import type { MatchState, MatchPlayer } from "../shared/match.ts";
import { withMixes } from "../shared/outfit.ts";
import { speaker, volume } from "./audio.ts";
import { COLORS, TEAM_COLORS, teams } from "./character.ts";
import { raise } from "./curtain.ts";
import { noGraphics } from "./device.ts";
import { Director, previousPin } from "./director.ts";
import { $ } from "./dom.ts";
import { GAMES } from "./games.ts";
import { joinToWatch } from "./long.ts";
import { loadModels } from "./models.ts";
import { Replay, type Highlight } from "./replay.ts";
import { startSound } from "./session.ts";
import { ScoreStrip } from "./score-strip.ts";
import { teamsSeen } from "../shared/split.ts";

type Field = MatchState<MatchPlayer>;
type Person<S extends Field> = NonNullable<ReturnType<S["players"]["get"]>>;
interface Library {
  modes: Record<string, { name?: string; teams: number; timeLimit: number; winBy?: string }>;
  view: { main: { volume: number } }; skins?: Record<string, SkinDef>;
}

/** Each game supplies just the camera and its own public scoring rules. A TV never creates player input. */
interface Shot<S extends Field, C, F> {
  connected?(room: Room): void;
  readonly camera?: Camera;
  readonly renderer?: WebGLRenderer;
  draw(state: S, content: C, focus: string, dt: number, now: number): void;
  highlight?(fx: F, state: S): Highlight | undefined;
  /** A game can draw a holding shot before it is safe to show a replay. */
  record?(state: S, content: C): boolean;
  /** A new heat starts fresh even when the match, cameras and player pins continue. */
  heat?(state: S): number;
  event?(fx: F, state: S, content: C, focus: string): void;
  extra?(data: unknown, state: S): void;
  sound?(): void;
  pause?(): void;
  score?(player: Person<S>, id: string, state: S, content: C): number;
  label?(player: Person<S>, id: string, state: S, content: C): string;
  visible?(player: Person<S>, id: string, state: S, content: C): boolean;
  eligible?(player: Person<S>, id: string, state: S, content: C): boolean;
  subject?(fx: F, state: S, content: C): string | undefined;
  /** Crews can change mid-match, independently of the teams in the lobby. */
  group?(player: Person<S>, id: string, state: S, content: C): number;
  team?(team: number, state: S, content: C): number;
  private?(state: S, content: C): string | undefined;
  track?(state: S, content: C): boolean;
  social?(state: S, content: C): boolean;
  remaining?(state: S, content: C): number | undefined;
  caption?(state: S, content: C): string;
}

export async function broadcast<S extends Field, C, F>(game: string, make: (canvas: HTMLCanvasElement) => Shot<S, C, F>): Promise<void> {
  const blackout = new URLSearchParams(location.search).get("laws")?.split(",").includes("dark");
  const tv = new ScoreStrip(GAMES[game], (id) => { director.pin(id); refresh = 0; });
  const director = new Director();
  if (noGraphics) { tv.wait("Turn on graphics acceleration to watch"); return; }
  await loadModels();
  const shot = make($("game") as HTMLCanvasElement);
  const replay = shot.highlight && new Replay<F, S>(shot.highlight);
  const stay = (hold: boolean) => document.body.classList.toggle("tv-hold", hold);
  let heat: number | undefined, recording = false;
  const clear = () => { recording = false; replay?.clear(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(); });
  startSound(() => shot.sound?.());
  volume.value = speaker.volume = 0;
  const room = await joinToWatch(game);
  shot.connected?.(room);
  const state = room.state as S;
  let content: (C & Library) | undefined, text = "", phase = "", key = "", last = performance.now(), refresh = 0, on = false;
  // Either this round or its parent can reload. Only this tab needs the choice, once.
  const shotAt = () => ({ room: room.roomId, field: key, phase, timer: state.timer, at: Date.now() });
  const remember = () => {
    if (!director.lock || !on) return;
    try { sessionStorage.setItem("tv-follow", JSON.stringify({ ...shotAt(), id: director.lock })); } catch { /* Storage is optional. */ }
  };
  addEventListener("pagehide", remember);
  room.onMessage("fx", (list: F[]) => {
    if (!on || !content || !director.focus || state.mode + "/" + state.level !== key || state.content !== text || state.phase === "lobby" || shot.private?.(state, content)) return;
    for (const fx of list) {
      const who = shot.subject?.(fx, state, content);
      if (who) director.action(who, performance.now());
      shot.event?.(fx, state, content, director.focus);
      if (recording && shot.record?.(state, content) !== false) replay?.event(fx);
    }
  });
  if (shot.extra) {
    room.onMessage("screen", (data) => shot.extra!(data, state));
    room.send("screen");
  }
  room.onLeave(() => { remember(); clear(); stay(false); on = false; volume.value = speaker.volume = 0; tv.wait("Reconnecting…"); shot.pause?.(); });
  const draw = (now: number) => {
    if (!room.connection.isOpen) return;
    requestAnimationFrame(draw);
    const dt = Math.max(0, Math.min(0.08, (now - last) / 1000)); last = now;
    if (!state?.players || !state.content || state.content === "{}" || document.hidden) return;
    if (!content || text !== state.content) {
      clear(); text = state.content;
      content = JSON.parse(text) as C & Library;
      if (content.skins) content.skins = withMixes(content.skins);
      if (on) volume.value = speaker.volume = content.view.main.volume;
      refresh = 0; raise();
    }
    const mode = content.modes[state.mode];
    teams.count = teamsSeen(mode, state);
    const change = state.mode + "/" + state.level;
    if (change !== key || state.phase !== phase) {
      const joining = !key;
      if (change !== key || state.phase === "countdown" || state.phase === "lobby") { clear(); director.reset(); tv.reset(); }
      key = change; phase = state.phase; refresh = 0;
      if (joining) try {
        const saved = sessionStorage.getItem("tv-follow");
        sessionStorage.removeItem("tv-follow");
        director.pin(previousPin(saved, shotAt()));
      } catch { /* Without storage the director starts on Auto. */ }
    }
    const stage = shot.heat?.(state);
    if (stage !== heat) { heat = stage; clear(); tv.resetLead(); refresh = 0; }
    const hidden = blackout && phase !== "results" ? "Lights out · Follow the scores" : phase === "lobby" ? undefined : shot.private?.(state, content);
    if ((hidden && on) || refresh <= now || (director.focus && !state.players.get(director.focus)?.inGame)) {
      refresh = now + 120;
      const entries = [];
      if (phase !== "lobby") for (const [id, person] of state.players) {
        if (!person.inGame) continue;
        const p = person as Person<S>;
        if (shot.visible?.(p, id, state, content) === false) continue;
        const n = shot.score?.(p, id, state, content) ?? p.kos;
        const team = shot.group?.(p, id, state, content) ?? (teams.count ? p.team : 0);
        const color = (team && TEAM_COLORS[team]) || COLORS[p.color % COLORS.length];
        entries.push({ id, name: p.name, score: Number.isFinite(n) ? n : 0, color, team,
          label: shot.label?.(p, id, state, content) ?? String(Math.round(n)), eligible: shot.eligible?.(p, id, state, content) ?? p.alive });
      }
      entries.sort((a, b) => b.score - a.score);
      const focus = director.pick(entries, now);
      const wait = phase === "lobby" || !focus ? "Waiting for the players" : hidden;
      if (on && wait) { shot.pause?.(); volume.value = speaker.volume = 0; }
      else if (!on && !wait) volume.value = speaker.volume = content.view.main.volume;
      on = !wait;
      tv.update(entries, focus, director.lock, state, mode, wait, phase === "lobby" ? "" : shot.caption?.(state, content), phase === "lobby" || shot.social?.(state, content),
        shot.team ? n => shot.team!(n, state, content!) : undefined, phase !== "lobby" && shot.track?.(state, content) !== false,
        phase === "playing" ? shot.remaining?.(state, content) : undefined);
    }
    if (on && !hidden && director.focus) {
      shot.draw(state, content, director.focus, dt, now);
      if (replay && shot.camera && shot.renderer && mode?.winBy !== "none" && !shot.social?.(state, content) && shot.record?.(state, content) !== false) {
        recording = true;
        replay.frame(state, shot.camera, shot.renderer);
      } else if (recording) clear();
    } else if (recording) clear();
    if (parent !== window) stay(on && (!!director.lock || tv.busy || !!replay?.busy));
  };
  requestAnimationFrame(draw);
}
