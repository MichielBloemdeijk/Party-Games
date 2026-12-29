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
import { musicLeft, themes } from "./music.ts";
import type { View } from "./view.ts";

/** What to do, how in at most nine words, and the film that shows it. The start card and the practice both say this. */
const WORDS: Record<MiniId, [goal: string, tip: string, film: Demo]> = {
  rocket: ["Get rid of your rocket!", "Run into somebody to pass it on.", "pass"],
  bitterbal: ["Eat the ripe snacks!", "Green ring? Hold to eat.", "grab"],
  magnets: ["Fling them off the edge!", "Gold arrow? Flip to match their colour.", "push"],
  sheep: ["Get a sheep to shoot them!", "Shout Boo! behind one with a green ring.", "scare"],
  airlock: ["Hang on when the door opens!", "Hold on to a bar until it shuts.", "hold"],
  chairs: ["Race your chair around!", "Hold to spray. That pushes you forwards.", "race"],
  chute: ["Open late, land on the target!", "Open your chute when your ring turns red.", "chute"],
  blanket: ["Keep the blanket on you!", "Pull when the ring meets your star.", "pull"],
  cheers: ["Have a full glass at the toast!", "Run into rivals at taps. Uncover to toast.", "fill"],
  tiles: ["Friends see your trap. You don't!", "A face is missing on a tile? Don't step there.", "floor"],
  behind: ["Bring gold to the chest!", "Walk over a coin. Look back for the ghost.", "look"],
  midnight: ["Point the rockets at them!", "Hold next to a rocket to turn it away.", "aim"],
  walkies: ["Get their dog to pull them in!", "Throw a sausage across the hole.", "pull"],
  shade: ["Stay out of the sun!", "Stand in the shadow of a parasol.", "shade"],
  swapshot: ["Shoot to trade places!", "Falling? Shoot, and they fall instead.", "swap"],
  photo: ["Do what the photographer asks!", "Be ready in the frame at the flash.", "pose"],
  lift: ["Ride up for points!", "Step in before the bell. Too heavy? It drops!", "ride"],
  tooslow: ["Give somebody a high five!", "Hold your hand up and run to theirs.", "five"],
};

/** These stages draw their own clock and hints. */
const OWN = new Set<MiniId>(["lift", "photo", "cheers", "tooslow"]);

/** What the minigames say on the screen of core/client/game-hud.ts, and the texts that float up from the floor. */
export class Hud {
  readonly kit: GameHud;
  labels: [string, string] = ["", ""]; how: [string, string] = ["", ""];
  private texts: { e: HTMLElement; x: number; y: number; t: number }[] = [];
  /** How long you are a ghost already. */
  private ghost = 0;
  private cursor = new Ghost();
  private limitKey = ""; private limit = 0;
  private ran = false;
  private card: Card | null = null; private cardKey = "";
  private people: Someone[] = [];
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
    if (key !== this.cardKey) { this.cardKey = key; this.card = { name: m.name, icon: GAMES.minigames.rounds?.[m.game]?.icon ?? '<circle cx="12" cy="12" r="9"/>', goal: WORDS[m.game][0], about: m.about, tip: WORDS[m.game][1], demo: WORDS[m.game][2], colors: colorsOf(m.floorColor, m.edgeColor, m.skyColor) }; }
    return this.card!;
  }

  update(state: PartyState, content: Content, me: string, view: View, touch: boolean, down: (k: "a" | "b") => boolean, ready: [number, number], dt: number): void {
    const { phase } = state;
    const self = state.players.get(me), stage = view.stage!, live = phase === "playing", haunting = !!self?.ghost && self.inGame && live;
    this.ghost = haunting ? this.ghost + dt : 0;
    const labels: [string, string] = haunting ? [content.world.main.ghostPush > 0 ? stage.haunt()[0] : "", ""] : self ? stage.buttons(self) : ["", ""];
    this.labels = labels;
    const how = this.how = self ? stage.how(self) : labels, before = phase === "countdown";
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
      { label: labels[0], key: "Space", how: how[0], ready: ready[0], down: down("a") },
      { label: labels[1], key: "Shift", how: how[1], ready: ready[1], down: down("b") },
    ];
    const clock = live && this.lasts(state, content) ? this.limit - state.timer : null;
    this.kit.update({
      phase, timer: state.timer, me, touch, card: this.cardOf(state, content), people: this.people, actions, heads: view.spots, own: OWN.has(game) && !haunting, hold: view.finale.busy, tie: game === "shade" ? "cover" : undefined,
      clock, music: live && { theme: themes[game], left: musicLeft(game, state, content, clock) },
      line: !live ? "" : haunting ? (this.ghost < 6 || this.cursor.aimed ? hint : "") : stage.status(self),
      badge: (id) => { const p = state.players.get(id); return p ? stage.plate(p) : ""; },
    }, dt);
    view.free = this.kit.free; view.covered = this.kit.covers; view.safe = this.kit.safe;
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
