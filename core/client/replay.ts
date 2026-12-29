import { Vector3, type Camera, type WebGLRenderer } from "three";
import { el } from "./dom.ts";
import { earnedRoom } from "./earned.ts";
import { sign } from "./game-signs.ts";
import { hint, padOn } from "./pad.ts";
import { ReplayFilm } from "./replay-film.ts";
import "./replay.css";

export interface Highlight {
  /** Who was hit, or who did it if there's nobody else. */
  id: string; by?: string; title: string;
  /** 1 is a fallback for results, 2 and 3 can also go on TV at once. */
  rank: 1 | 2 | 3;
  /** Where it happened. Leave out for the player's position, "all" for a camera that sees the whole arena. */
  at?: { x: number; y: number; z?: number } | "all";
}
interface State { phase: string; timer?: number; players: { get(id: string): { name: string; x?: number; y?: number; z?: number } | undefined } }

/** One per game page. A player can choose to watch after the finish. A TV gets a small inset over live play. */
export class Replay<F, S extends State = State> {
  private film: ReplayFilm | null = null;
  private camera: Camera | null = null;
  private state: S | null = null;
  private phase = "";
  private since = 0;
  private elapsed = 0;
  private live = false;
  private started: number | null = null;
  private cooldown = 0;
  private shown = -1;
  private finished = false;
  private readonly tv: boolean;
  private readonly button = el("button", { className: "reel-open", type: "button", onclick: () => this.play() }, sign("turn"), "Replay");
  /** The button of a controller for both, only while somebody plays with one. */
  private readonly pads = [el("kbd", { hidden: true }), el("kbd", { hidden: true })];
  private readonly progress = el("i");
  private readonly impact = el("b");
  private readonly title = el("b");
  private readonly who = el("span");
  private readonly screen: HTMLElement;
  private readonly highlight: (fx: F, state: S) => Highlight | undefined;
  private readonly me?: string;

  constructor(highlight: (fx: F, state: S) => Highlight | undefined, me?: string) {
    this.highlight = highlight; this.me = me;
    this.tv = !me && new URLSearchParams(location.search).has("watch");
    const skip = el("button", { type: "button", ariaLabel: "Skip replay", onclick: () => this.stop() }, "Skip", sign("dash"), this.pads[1]);
    this.button.append(this.pads[0]);
    // The same button that starts practising on the card. Otherwise it opens the menu, which the other one still does.
    if (!this.tv) addEventListener("pad-practise", (e) => { if (this.started !== null) this.stop(); else if (this.offered) this.play(); else return; e.preventDefault(); });
    this.screen = el("div", { className: this.tv ? "reel inset" : "reel" },
      el("div", { className: "reel-flag" }, sign("turn"), "Replay", el("b", {}, "½×")), skip,
      el("div", { className: "reel-caption", role: "status" }, this.title, this.who),
      el("div", { className: "reel-track" }, this.progress, this.impact));
    for (const e of [this.screen, this.button]) e.onpointerdown = ev => ev.stopPropagation();
  }
  /** An effect from the room, never from a practice lesson. */
  event(fx: F): void {
    if (!this.live || !this.state || !this.camera || !this.film || this.started !== null) return;
    const mark = this.highlight(fx, this.state);
    if (!mark) return;
    const p = this.state.players.get(mark.id), by = mark.by && mark.by !== mark.id ? this.state.players.get(mark.by) : undefined;
    if (!p) return;
    let right = false;
    if (mark.at !== "all") {
      const spot = mark.at ?? p;
      if (spot.x === undefined || spot.y === undefined) return;
      const v = new Vector3(spot.x, (spot.z ?? 0) + (mark.at?.z === undefined ? 1 : 0), spot.y).project(this.camera);
      const visible = Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && Math.abs(v.z) <= 1;
      // The camera itself can be in the first person. Keep the caption away from the hit.
      if (!visible && mark.id !== this.me) return;
      right = visible && v.x < 0 && v.y < -0.15;
    }
    const mine = this.me && (mark.id === this.me || mark.by === this.me);
    const time = performance.now();
    this.film.tape.mark({ time, right, title: mark.title, who: by ? `${by.name}  ›  ${p.name}` : p.name, score: mark.rank + (mine ? 2 : 0) }, this.tv && time >= this.cooldown);
  }

  /** After drawing the game. Use the actual match state, also while practising. */
  frame(state: S, camera: Camera, renderer: WebGLRenderer): void {
    const time = performance.now(), playing = state.phase === "playing", over = state.phase === "results";
    // A suspended page can miss the whole countdown. During play the match clock only counts up.
    if (document.hidden) return this.clear();
    if (playing && this.phase === "playing" && state.timer !== undefined && state.timer < this.elapsed) this.clear();
    this.elapsed = state.timer ?? 0;
    if (state.phase !== this.phase) {
      if (!over) this.clear();
      this.phase = state.phase; this.since = time;
    }
    this.live = false;
    if (!playing && !over) return;
    if (this.film && this.film.renderer !== renderer) this.clear();
    const body = document.body.classList;
    // Some laws mask the canvas in CSS. The whole canvas would show more than the player can see.
    const canvas = renderer.domElement, hidden = body.contains("dark") || body.contains("in-menu") || body.contains("console");
    if (hidden || canvas.id !== "game" || renderer.getRenderTarget() || !canvas.width || !canvas.height || renderer.getContext().isContextLost()) {
      this.stop(); this.button.remove(); this.film?.tape.interrupt(); return;
    }
    if (playing && !this.film) {
      this.film = new ReplayFilm(renderer);
      canvas.addEventListener("webglcontextlost", this.clear);
      document.addEventListener("visibilitychange", this.clear);
      addEventListener("resize", this.turn);
    }
    const film = this.film;
    if (!film) return;
    this.state = state; this.camera = camera;
    // The effect can reach the browser just after the state patch that ends the match.
    this.live = playing || time - this.since < 150;
    const done = (this.live || film.tape.finishing) && film.record(time);
    if (!this.live && !film.tape.finishing && !this.finished) { film.finish(); this.finished = true; }
    const clip = film.tape.clip;
    if (clip && this.tv && clip.time > this.shown && this.started === null && time >= this.cooldown && ((playing && done && clip.score >= 2) || this.finished)) this.play(time);
    if (this.offered || this.started !== null) for (const k of this.pads) { k.hidden = !padOn(); const name = hint("P"); if (k.textContent !== name) k.textContent = name; }
    if (clip && !this.tv && over && time - this.since >= 1000) {
      this.button.style.setProperty("--below", earnedRoom() + "px");
      if (this.started === null && this.left < 1400) this.button.remove();
      else if (!this.offered) document.body.append(this.button);
    }
    if (this.started !== null) {
      const progress = film.draw(time - this.started, this.tv, this.screen);
      if (progress === undefined) this.stop();
      else this.progress.style.transform = `scaleX(${progress})`;
    }
  }

  get offered(): boolean { return this.button.isConnected; }
  /** Keep a TV tuned in through the last frames of a hit and the replay itself. */
  get busy(): boolean { return this.started !== null || !!this.film?.tape.finishing; }
  private get left(): number { return this.phase === "results" ? (this.state?.timer ?? Infinity) * 1000 : Infinity; }
  private play(time = performance.now()): void {
    const clip = this.film?.tape.clip;
    if (!clip || this.started !== null || this.left < 1400 || (this.phase !== "results" && !this.tv)) return;
    // A late tap should still see the hit before the next countdown.
    const start = clip.shots[0].time, length = clip.shots.at(-1)!.time - start;
    this.started = time - Math.max(0, length * 2 - this.left + 100);
    this.shown = clip.time;
    this.impact.style.left = `${100 * (clip.time - start) / length}%`;
    this.cooldown = this.phase === "results" ? Infinity : time + 20_000;
    this.title.textContent = clip.title; this.who.textContent = clip.who;
    this.screen.classList.toggle("right", !!clip.right);
    document.body.classList.toggle("show-reel", !this.tv);
    document.body.append(this.screen);
    if (!this.tv) this.screen.querySelector("button")!.focus({ preventScroll: true });
    addEventListener("keydown", this.skip, true);
  }
  private skip = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.stop(); }
  };
  private stop(): void {
    if (this.started === null) return;
    this.started = null;
    this.screen.remove(); document.body.classList.remove("show-reel");
    removeEventListener("keydown", this.skip, true);
  }
  private turn = () => this.film?.tape.interrupt();
  /** Also used if the page switches to a different camera or game. */
  clear = (): void => {
    if (!this.film) return;
    this.stop(); this.button.remove(); this.cooldown = 0; this.shown = -1; this.live = this.finished = false;
    this.film.renderer.domElement.removeEventListener("webglcontextlost", this.clear);
    this.film.dispose(); this.film = null; this.camera = null; this.state = null;
    document.removeEventListener("visibilitychange", this.clear);
    removeEventListener("resize", this.turn);
  };
}
