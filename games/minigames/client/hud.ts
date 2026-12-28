import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import type { Demo } from "../../../core/client/game-demos.ts";
import { GAMES } from "../../../core/client/games.ts";
import { LIT } from "../rules/rocket.ts";
import { MINIS } from "../rules/index.ts";
import type { Fx, PartyState } from "../schema.ts";
import type { PartySim } from "../sim.ts";
import type { Content, MiniId } from "../spec.ts";
import { Ghost } from "./ghost.ts";
import type { View } from "./view.ts";

/** What to do, in a few words that everybody gets at once. */
const GOALS: Record<MiniId, string> = {
  rocket: "Get rid of your rocket!", bitterbal: "Wait... then grab it!", magnets: "Sling them into the shredder!", sheep: "Scare a sheep at them!", airlock: "Hold on tight!", chairs: "Spray to race!",
  chute: "Open as late as you dare!", blanket: "Keep yourself warm!", cheers: "Fill it, then cover it!", tiles: "Don't trust your floor!", behind: "Look behind you!", midnight: "Aim the rockets at them!",
  walkies: "Pull them into a hole!", shade: "Stay out of the sun!", swapshot: "Shoot to swap places!", photo: "Get in the picture!", lift: "Not one too many!", tooslow: "High five, or fake it!",
};

/** The one thing you have to know, in at most eight words, and the film that shows it. */
const TIPS: Record<MiniId, [string, Demo]> = {
  rocket: ["Touch somebody to pass it on.", "pass"], bitterbal: ["Two hands at once burn both of you.", "grab"], magnets: ["Flip, and the same push becomes a pull.", "push"], sheep: ["It shoots whoever it is looking at.", "scare"], airlock: ["Hold a bar when the door opens.", "hold"], chairs: ["Spray backwards to go forwards.", "race"],
  chute: ["Late is worth more. Too late is nothing.", "chute"], blanket: ["Pull, but lie still when the door creaks.", "pull"], cheers: ["Cover your glass before somebody shares it.", "fill"], tiles: ["Others see which of your tiles are fake.", "floor"], behind: ["Everybody sees your ghost, except you.", "look"], midnight: ["Turn them away before the clock strikes.", "aim"],
  walkies: ["Your sausage pulls the dogs of the others.", "pull"], shade: ["Any shadow will do, also a person's.", "shade"], swapshot: ["Falling? Shoot, and somebody else falls.", "swap"], photo: ["Climb on friends for more points.", "pose"], lift: ["Too many people, and it drops.", "ride"], tooslow: ["Pull back at the last moment to trick.", "five"],
};

/** These have a panel of their own, and "side" goes to the left because the middle is where it happens. */
const OWN: Partial<Record<MiniId, string>> = { lift: "", photo: "", cheers: "", tooslow: "side" };

/** What the minigames say on the screen of core/client/game-hud.ts, and the texts that float up from the floor. */
export class Hud {
  readonly kit: GameHud;
  labels: [string, string] = ["", ""];
  private texts: { e: HTMLElement; x: number; y: number; t: number }[] = [];
  /** How long you are a ghost already. */
  private ghost = 0;
  private cursor = new Ghost();
  private limitKey = ""; private limit = 0;
  private ran = false;
  private card: Card | null = null; private cardKey = "";
  private people: Someone[] = [];
  private slot: unknown = null;
  /** By id: why they came before somebody with the same score. */
  private why = new Map<string, string>();
  private none = new Set<string>();

  constructor(onMenu: () => void) { this.kit = new GameHud({ menu: onMenu }); }

  event(f: Fx, state: PartyState, me: string): void {
    if (f.k === "say") {
      const e = el("div", { className: `say ${f.good ? "good" : "bad"}${f.id === me ? " mine" : ""}` }, f.text);
      document.getElementById("plates")!.append(e);
      this.texts.push({ e, x: f.x, y: f.y, t: 0 });
    }
    if (f.k === "boo") {
      this.cursor.event(f, state, me);
      if (f.targets.includes(me)) this.kit.tell(f.id, "pushed you!");
    }
    if (f.k === "out") this.kit.by(f.id, f.by);
    if (f.k === "do" && f.what === "sudden") { this.limit = state.timer + f.n; if (f.a) this.kit.call("One more!", { small: "First place is still open", color: "#ffc94d", seconds: 1.8 }); else this.kit.sudden(); }
    if (f.k === "do" && f.what === "none") this.none.add(f.id);
    if (f.k === "do" && f.what === "tie") this.why.set(f.id, "Got there first");
  }

  /** Seconds that this minigame lasts at most. The rules know, and need nothing but the settings to say so. */
  private lasts(state: PartyState, content: Content): number {
    const mode = content.modes[state.mode], key = state.mode + state.content.length + mode.timeLimit;
    if (key !== this.limitKey) {
      this.limitKey = key; this.limit = 0;
      try { const most = new MINIS[mode.game].rules({ content, state } as unknown as PartySim).limit; this.limit = mode.timeLimit > 0 ? Math.min(mode.timeLimit, most) : most; } catch { /* no clock then */ }
    }
    return this.limit;
  }
  private cardOf(state: PartyState, content: Content): Card {
    const m = content.modes[state.mode], key = [state.mode, m.name, m.floorColor, m.edgeColor].join();
    if (key !== this.cardKey) { this.cardKey = key; this.card = { name: m.name, icon: GAMES.minigames.rounds?.[m.game]?.icon ?? '<circle cx="12" cy="12" r="9"/>', goal: GOALS[m.game], about: m.about, tip: TIPS[m.game][0], demo: TIPS[m.game][1], colors: colorsOf(m.floorColor, m.edgeColor, m.skyColor) }; }
    return this.card!;
  }

  update(state: PartyState, content: Content, me: string, view: View, touch: boolean, down: (k: "a" | "b") => boolean, ready: [number, number], dt: number): void {
    const self = state.players.get(me), stage = view.stage!, live = state.phase === "playing", haunting = !!self?.ghost && self.inGame && live;
    this.ghost = haunting ? this.ghost + dt : 0;
    const labels: [string, string] = haunting ? [content.world.main.ghostPush > 0 ? stage.haunt()[0] : "", ""] : self ? stage.buttons(self) : ["", ""];
    this.labels = labels;
    const how = self ? stage.how(self) : labels, before = state.phase === "countdown";
    const hint = this.cursor.update(haunting ? self : undefined, view, dt);

    if (before) { this.why.clear(); this.none.clear(); if (this.ran) { this.ran = false; this.limitKey = ""; } } else this.ran ||= live;
    const game = content.modes[state.mode].game, n = state.players.size;
    if (this.people.length > n) this.people.length = 0;
    let i = 0, hearts = false;
    for (const p of state.players.values()) if (p.inGame) hearts ||= stage.score(p).startsWith("♥");
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      const score = stage.score(p), out = p.lives <= 0;
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.out = out; s.place = p.place; s.why = p.place ? this.why.get(id) : undefined; s.none = this.none.has(id);
      s.hearts = hearts ? p.lives : undefined; s.points = game === "shade" ? Math.round(100 - p.meter * 100) : p.score; s.text = hearts || /^\d+$/.test(score) ? undefined : score;
    }
    this.people.length = i;

    const steering = live && game === "rocket" && !!self?.alive && self.tag >= LIT, actions: Action[] = [
      { label: labels[0], key: "Space", how: before ? how[0] : undefined, ready: ready[0], down: down("a") },
      { label: labels[1], key: "Shift", how: before ? how[1] : undefined, ready: ready[1], down: down("b") },
    ];
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.cardOf(state, content), people: this.people, actions, heads: view.spots, own: game in OWN && !haunting, hold: view.finale.busy, tie: game === "shade" ? "cover" : undefined,
      clock: live && this.lasts(state, content) ? this.limit - state.timer : null,
      line: !live ? "" : haunting ? (this.ghost < 6 || this.cursor.aimed ? hint : "") : stage.status(self),
      badge: (id) => { const p = state.players.get(id); return p ? stage.plate(p) : ""; },
    }, dt);
    view.free = this.kit.free; view.covered = this.kit.covers; view.safe = this.kit.safe;
    if (this.slot !== stage) { this.slot = stage; if (game in OWN) for (const id of ["lift", "photo", "cheers", "five"]) { const e = document.getElementById(`${id}-board`); if (e) e.className = `${e.className} gh-own ${OWN[game]}`.trim(); } }
    this.kit.root.classList.toggle("steering", steering);
    this.kit.root.classList.toggle("aimed", this.cursor.aimed);
    if (touch) { const [a, b] = document.querySelectorAll<HTMLElement>("#touch .act"); if (labels[0]) this.kit.dress(a, labels[0]); if (labels[1]) this.kit.dress(b, labels[1]); }

    this.texts = this.texts.filter((x) => {
      x.t += dt;
      if (x.t > 1.3) { x.e.remove(); return false; }
      const [tx, up, ty] = stage.textAt(x.x, x.y), s = view.toScreen(tx, up + x.t * 1.4, ty);
      x.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.5 + x.t * 5)})`;
      x.e.style.opacity = String(Math.min(1, (1.3 - x.t) * 3));
      return true;
    });
  }
}

/** Three colours for the card out of those of the arena: strong enough for white letters, and one that jumps out. */
function colorsOf(floor: string, edge: string, sky: string): [string, string, string] {
  const hsl = (hex: string) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2; return { h: !d ? 230 : 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4), s: !d ? 0 : d / (1 - Math.abs(2 * l - 1)), l }; };
  const [a, b, c] = [floor, edge, sky].map(hsl), main = [a, c, b].sort((x, y) => y.s - x.s)[0], h = Math.round(main.h);
  return [`hsl(${h} 78% 52%)`, `hsl(${h - 14} 74% 34%)`, `hsl(${(h + 165) % 360} 88% 58%)`];
}
