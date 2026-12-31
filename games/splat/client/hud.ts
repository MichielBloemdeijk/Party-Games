import { TEAM_COLORS, colorOf, skinOf, teams } from "../../../core/client/character.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { ABILITY_HINTS, ABILITY_NAMES, abilityOf } from "../abilities.ts";
import { SICK, classFor, comesBack, pointsOf, refills } from "../goals.ts";
import { HELI_TALL, RIDE, eyeOf, tallness } from "../move.ts";
import { Marks, announce } from "./marks.ts";
import type { Fx, Heli, PaintState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { HELD, REWARD_NAMES, bitOf, canExitHeli, ladder, magazineOf, overtime, type Reward } from "../streaks.ts";
import type { NukeStage } from "./nuke.ts";
import { playTune } from "./sounds.ts";
import type { PaintView, Place } from "./view.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { save, saved } from "../../../core/client/session.ts";
import { GameHud, type Action, type Someone } from "../../../core/client/game-hud.ts";
import { sign, type Sign } from "../../../core/client/game-signs.ts";
import { GAMES } from "../../../core/client/games.ts";
import { hint, hintsNow, padOn } from "../../../core/client/pad.ts";
import { face } from "../../../core/client/portraits.ts";
import { practising } from "../../../core/client/practice.ts";
import { FILMS, filmOf } from "./films.ts";
import { SIGN } from "./gifts.ts";
import { best, type Touch } from "./touch.ts";
import { goo, gooOn } from "./goo.ts";
import { TRICK, TRICK_KEY } from "./tricks.ts";
import { BLOCKS_AT, SLOW } from "./podium.ts";

const $ = (id: string) => document.getElementById(id)!;
const again = (e: HTMLElement, name: string) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };
const DROP = '<path d="M12 1c4 6 7.500 9.500 7.500 14a7.500 7.500 0 0 1-15 0C4.500 10.500 8 7 12 1z"/>';
const SKIP = '<path d="M2 4 11 12 2 20ZM11 4 20 12 11 20ZM19 4H22.500V20H19Z"/>';
const TAKE = ["Z", "X", "G", "B", "N"];
/** The key for this reward. A controller has one button for whatever is best. */
const takes = (i: number): string => (padOn() ? hint("U") : TAKE[i] ?? "");
/** What you hear when you get somebody again before the last one is back. */
/** In the names of the health bars: this one is about the helicopter of somebody. */
const SKY = "heli ";
const COMBO = ["", "Splat!", "Double!", "Triple!", "Quad!", "Paint party!"];
/** What the card before the start says. # is the number that a mode asks for. */
const GOAL: Record<string, [string, string]> = {
  ladder: ["Go through all the guns!", "Every splat gives you the next gun. Whoever dashes into you sets you back one."],
  lastball: ["One ball, three lives!", "Each splat earns a ball. If you miss, dash into a rival to get one back."],
  infected: ["Don't get infected!", "Whoever is caught joins the other side. Can anybody stay clean until the end?"],
  zones: ["First to # points, as a team!", "Stand on a checkpoint to paint it. Every one you have gives points."],
  hill: ["First to # points, as a team!", "Stand on the hot spot, alone or together. It moves."],
  flags: ["Bring in their flag # times!", "Get their flag and run home with it. Your own flag has to be there."],
  tags: ["First to # blots, as a team!", "Everybody you splat leaves a blot. Pick it up, or it does not count."],
  battle: ["Take the field!", "Every splat costs a ticket, and so does having fewer checkpoints. No tickets left is losing."],
};
/** The one thing you have to know, in at most eight words. The little film of films.ts shows the same. */
const TIP: Record<string, string> = {
  ladder: "Every splat gives you the next gun.", lastball: "Missed? Dash into someone for another ball.", sticks: "Your can takes all of somebody's points.",
  infected: "Run! Shoot them before they touch you.", zones: "Stand on a checkpoint until it is yours.", hill: "Stand on the star. It moves.",
  flags: "Grab their flag and run home with it.", tags: "Pick up the blot that they leave.", battle: "Stand on a checkpoint until it is yours.",
};
/** More people than this don't fit in a list, or around the blocks. */
const MOST = 12;
/** Seconds between two for a combo. */
const QUICK = 4.5;
/** Seconds after you are out before you can skip, so that nobody does it by accident in the middle of a fight. */
const SETTLE = 1;

/** What Splat says on the screen of core/client/game-hud.ts, and what only a shooter needs: the crosshair, your health, your paint and what you earned. */
export class PaintHud {
  readonly kit: GameHud;
  private seen = new Map<string, boolean>();
  /** Behind a wall. */
  hides(id: string): boolean { return !this.seen.get(id); }
  /** Paint over your whole screen, and in which colour it comes. */
  private faceful = el("div", { id: "faceful", hidden: true }); private faceColor = "#ffffff";
  private heads = new Map<string, { x: number; y: number }>();
  private people: Someone[] = [];
  /** What the mode is about, on the screen. */
  private marks!: Marks;
  private bars = new Map<string, { root: HTMLElement; until: number }>();
  private tick = 0; private frames = 0; private since = performance.now(); private now = 0;
  private killer = ""; private outAt = 0;
  private combo = 0; private comboAt = -9;
  /** Who got you last, and how many splats the one in front still needs. */
  private grudge = ""; private near = 99;
  private cross = $("cross"); private goggles = $("goggles");
  private impact = el("em");
  private damage = 0; private lastTarget = ""; private lastHit = -1;
  private directions = new Map<string, { arrow: HTMLElement; angle: number; at: number }>();
  // You: your head, your health and the way to the next reward.
  private pic = el("i", { className: "pic" }); private hp = el("b"); private bar = el("div", { className: "bar" }, el("u"), el("i")); private lead = el("div", { className: "lead" });
  private me = el("div", { id: "me", hidden: true }, this.lead, this.pic, el("div", { className: "body" }, this.bar, this.hp));
  // Your paint: a jar that gets empty.
  private count = el("b"); private jar = el("div", { id: "jar", hidden: true }, el("i"), this.count, el("small"));
  private sides = el("div", { id: "sides", hidden: true });
  private fell = el("div", { id: "fell", hidden: true });
  /** What you steer, how long it still flies, and what the keys do now. */
  private craft = el("div", { id: "craft", hidden: true }, el("b"), el("i"), el("small")); private blip = 99;
  private skip = el("button", { className: "skip", hidden: true }, sign(SKIP), el("b", {}, "Skip round"), el("kbd", { className: "gh-key" }));
  /** Hides the bots while they play the rest of the round much too fast. */
  private rush = el("div", { id: "rush", role: "status", hidden: true }, sign(SKIP), el("b", {}, "Skipping…"));
  /** The button to skip the rest of the round is there. */
  get canSkip(): boolean { return !this.fell.hidden && !this.skip.hidden; }
  /** The cards with what you come back as are there. */
  get choosing(): boolean { const c = this.fell.querySelector<HTMLElement>(".cards"); return !this.fell.hidden && !!c && !c.hidden; }
  private keys: Record<string, string> = {};
  private crowned = false; private extra = false;
  // ---- one at a time in the middle. Whoever was just splatted first sees by whom.
  private show: GameHud["call"] = () => {};
  /** What you have not done yet. It is explained when you need it, a few seconds at a time, until you do it once. */
  private lessons = { jump: !saved("splat-jumped"), aim: !saved("splat-aimed") }; private stuck = 0; private teach = { text: "", until: 0, next: 0 }; private stood = { x: 0, y: 0 };
  private lesson(self: Player, at: Place, foe: boolean, zooms: boolean, down: (k: string) => boolean, touch: boolean, dt: number): string {
    const L = this.lessons, T = this.teach; if (!L.jump && !L.aim) return "";
    if (L.jump && down("jump")) { L.jump = false; save("splat-jumped", "yes"); T.until = 0; }
    if (L.aim && zooms && down("zoom")) { L.aim = false; save("splat-aimed", "yes"); T.until = 0; }
    const moved = Math.hypot(at.x - this.stood.x, at.y - this.stood.y); this.stood.x = at.x; this.stood.y = at.y;
    this.stuck = down("move") && moved < dt * 1.2 ? this.stuck + dt : Math.max(0, this.stuck - dt * 3);
    if (this.now < T.until) return T.text; if (this.now < T.next || !self.alive) return "";
    T.text = L.jump && this.stuck > 0.35 ? (touch ? "Tap Jump to get on top" : `Press ${hint("Space")} to jump`) : L.aim && foe && zooms ? (touch ? "Far away? Tap Aim" : `Far away? Hold ${padOn() ? hint("Right click") : "right click"} to aim`) : "";
    if (T.text) { T.until = this.now + 4; T.next = this.now + 12; } return this.now < T.until ? T.text : "";
  }
  private queue: { text: string; o: NonNullable<Parameters<GameHud["call"]>[1]>; rank: number; till: number; about: string }[] = []; private free = 0; private rank = 0;
  /** What the word that is on the screen now is about, and whether your hands are full. */
  private about = ""; private busy = false;
  /** How important: what you just earned goes first, then your own splats, then what everybody has to know, then the rest. `about` is for unsay. */
  private say(text: string, o: NonNullable<Parameters<GameHud["call"]>[1]> = {}, rank = 1, about = ""): void { this.queue.push({ text, o, rank, till: this.now + (rank === 4 ? 1.6 : 3.5), about }); if (this.queue.length > 4) this.queue.splice(this.queue.findIndex((q) => q.rank === Math.min(...this.queue.map((x) => x.rank))), 1); }
  /** It is no longer true, so nobody has to read it: also when it is on the screen already. */
  private unsay(about: string): void { this.queue = this.queue.filter((q) => q.about !== about); if (this.about === about) this.hush(); }
  private hush(): void { this.kit.root.querySelector(".gh-calls > .gh-call")?.remove(); this.about = ""; this.free = 0; this.rank = 0; }
  private speak(): void {
    if (!this.queue.length) return;
    const wait = this.outAt ? (performance.now() - this.outAt) / 1000 < 0.8 : false; this.queue = this.queue.filter((q) => q.till > this.now);
    // Nothing big in the middle while you steer a missile: that is where you look.
    if (wait || this.busy || !this.queue.length) return;
    // On a low screen the card with who got you is in the same place.
    if (this.outAt && innerHeight < 560) return;
    const best = this.queue.reduce((a, b) => (b.rank > a.rank ? b : a)); if (this.now < this.free && best.rank <= this.rank) return;
    this.queue.splice(this.queue.indexOf(best), 1); this.rank = best.rank; this.about = best.about; this.free = this.now + (best.o.seconds ?? 1.3) + 0.1; this.show(best.text, best.o);
  }

  // ---- the end: the last splat slowly, "Finish!", and then the blocks.
  private stagePanel = el("div", { id: "stage", hidden: true });
  /** Seconds since the last splat, or -1. */
  ending = -1; private grand = false;
  /** The best first, for the blocks. */
  order: string[] = [];
  private finale(state: PaintState, content: Content, me: string, view: PaintView, dt: number): void {
    if (state.phase !== "results") { if (this.ending >= 0) { this.ending = -1; this.order = []; this.stagePanel.hidden = true; document.body.classList.remove("finale", "blocks"); } return; }
    const mode = content.modes[state.mode];
    if (this.ending < 0) { view.again = view.justSplatted; this.ending = view.again ? 0 : SLOW; this.grand = state.timer > (mode?.resultsTime ?? 3) * 1.5 && !state.nukeBy; this.queue = []; $("alarm").replaceChildren(); this.goggles.replaceChildren(); document.body.classList.add("finale"); }
    const was = this.ending; this.ending += dt;
    if (!this.grand || this.ending < BLOCKS_AT || was >= BLOCKS_AT) return;
    // Whoever shares your place stands behind you, so that "You came 2nd" is about the block you stand on.
    const list = this.count12(state, content, me).slice().sort((a, b) => a.place! - b.place! || (b.points ?? 0) - (a.points ?? 0) || Number(b.id === me) - Number(a.id === me)), first = list[0], sick = mode?.goal === "infected", win = teams.count ? this.team(state, content) : first?.name ?? "";
    this.order = list.map((p) => p.id); document.body.classList.add("blocks"); playTune("win"); this.stagePanel.hidden = false;
    const all = [...state.players.values()].filter((p) => p.inGame), most = (of: (p: Player) => number) => all.reduce<Player | null>((a, p) => (of(p) > (a ? of(a) : 0) ? p : a), null), titles: [string, Player | null, (p: Player) => string][] = [["Most paint", most((p) => p.painted), (p) => `${p.painted} splats`], ["Longest shot", most((p) => p.far), (p) => `${p.far} m`], ["Most own paint", most((p) => p.own), (p) => (p.own ? "on themselves" : "")]];
    const own = list.find((p) => p.id === me), nobody = state.winner === "Draw";
    const head = (p: Player) => { const i = el("i", { className: "gh-head" }, face(colorOf(p), skinOf(content, p))); i.style.setProperty("--c", colorOf(p)); return i; };
    this.stagePanel.style.setProperty("--c", teams.count ? TEAM_COLORS[state.players.get(first?.id ?? "")?.team ?? 1] ?? "#ffc94d" : first?.color ?? "#ffc94d");
    this.stagePanel.replaceChildren(el("div", { className: "won" }, el("b", { className: win.length > 11 ? "long" : "" }, nobody ? "A draw!" : sick ? `${win} win!` : `${win} wins!`), ...(own && own.place! > 1 && (!teams.count || sick) ? [el("span", {}, `You came ${own.place}${["", "st", "nd", "rd"][own.place!] ?? "th"}`)] : own ? [el("span", {}, own.place === 1 ? "Well played!" : "Next time!")] : [])),
      el("div", { className: "prizes" }, ...titles.filter(([, p]) => p).map(([what, p, how], i) => { const e = el("div", {}, head(p!), el("div", {}, el("small", {}, what), el("b", {}, p!.name), el("em", {}, how(p!)))); e.style.setProperty("--c", colorOf(p!)); e.style.animationDelay = `${1 + i * 0.45}s`; return e; })));
    // Names and points above everybody, in the picture.
    this.labels = list.map((p, i) => { const e = el("div", { className: `label${i < 3 ? ` top n${i + 1}` : ""}` }, el("b", {}, p.name), el("em", {}, String(p.points ?? 0))); e.style.setProperty("--c", p.color); this.stagePanel.append(e); return e; });
  }
  private labels: HTMLElement[] = [];
  private placeLabels(view: PaintView): void {
    if (this.stagePanel.hidden) return;
    this.labels.forEach((e, i) => { const at = view.head(this.order[i]), s = at && view.toScreen(at.x, at.y, at.z + (i < 3 ? 0.42 : 0.3)); e.style.display = s ? "" : "none"; if (s) e.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - (i < 3 ? 0 : ((i - 3) >> 1) * 19)).toFixed(1)}px) translate(-50%, -100%)`; });
  }


  constructor(onMenu: () => void, onSkip: () => void) {
    this.skip.onclick = () => { onSkip(); this.skip.blur(); };
    this.cross.append(this.impact, el("span", { className: "refill" }));
    this.kit = new GameHud({ menu: onMenu });
    // Everything in the middle of the screen waits for its turn, also what the kit itself wants to say there.
    const now = this.kit.call.bind(this.kit); this.show = now; this.kit.call = (text: string, o: NonNullable<Parameters<GameHud["call"]>[1]> = {}) => { if (text !== "You lead!" || !this.crowned) this.say(text, o); };
    $("hud").append(this.stagePanel);
    this.marks = new Marks($("plates"));
    this.kit.root.append(this.sides, this.marks.row);
    $("hud").append(this.craft, this.me, this.jar, this.fell);
    // Below the board and the menu button.
    this.kit.root.before(this.rush);
  }
  /** Call every frame. Shows the average of the last half second. */
  countFrame(now: number, show: boolean): void {
    $("fps").hidden = !show;
    this.frames++;
    if (now - this.since < 500) return;
    setText($("fps"), String(Math.round((this.frames * 1000) / (now - this.since))));
    this.frames = 0;
    this.since = now;
  }

  private pings = new Map<string, { root: HTMLElement; x: number; y: number; z: number }>();
  private looked = -99;
  /** With a UAV the whole team sees where enemies were a moment ago, through walls. It goes on while you or whoever called it are out. */
  private drawPings(state: PaintState, content: Content, me: string, view: PaintView, pos: (id: string, p: Player) => Place): void {
    const self = state.players.get(me), mate = (p: Player) => p === self || (teams.count > 0 && p.team === self?.team), S = content.streaks.main, now = performance.now() / 1000;
    let on = false;
    if (self?.inGame && state.phase === "playing") for (const p of state.players.values()) if (p.uav > 0 && mate(p)) { on = true; break; }
    // From a missile you see all of them, all the time. From a heli only whoever has nothing above their head.
    const flies = state.phase === "playing" && !!self?.alive && self.ride === RIDE.heli, steers = flies || state.phase === "playing" && !!self?.alive && self.ride === RIDE.missile; on ||= steers;
    if (!on) this.looked = -99;
    else if (now - this.looked >= (steers ? 0.4 : S.uavEvery)) {
      this.looked = now;
      for (const v of this.pings.values()) v.root.remove();
      this.pings.clear();
      for (const [id, p] of state.players) if (p.alive && p.inGame && !mate(p)) {
        const at = pos(id, p), root = el("div", { className: "ping" });
        root.style.color = colorOf(p);
        $("plates").append(root);
        this.pings.set(id, { root, x: at.x, y: at.y, z: at.z + 0.9 });
      }
    }
    for (const [id, v] of this.pings) {
      if (!on) { v.root.remove(); this.pings.delete(id); continue; }
      const who = steers ? state.players.get(id) : undefined; if (who) { const at = pos(id, who); v.x = at.x; v.y = at.y; v.z = at.z + (flies ? tallness(who) + 0.7 : 0.9); }
      const s = state.players.get(id)?.alive && (!flies || this.seen.get(id)) ? view.toScreen(v.x, v.y, v.z) : null;
      v.root.style.display = s ? "" : "none";
      if (s) v.root.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      v.root.style.opacity = steers ? "1" : String(Math.max(0.35, 1 - (now - this.looked) / Math.max(0.1, S.uavEvery)));
    }
    // The label would cover who splatted you.
    const label = on && !!self?.alive && !self.ride;
    if ($("uav").hidden === label) $("uav").hidden = !label;
  }

  private stage: NukeStage = "";
  private left = -1;
  /** The alarm, the flash and the paint on the screen. The rest is drawn in the world. */
  nuke(state: PaintState, content: Content, stage: NukeStage, soft: boolean): void {
    const delay = content.streaks.main.nukeDelay, left = Math.ceil(delay - state.nukeT), color = colorOf(state.players.get(state.nukeBy)), by = state.players.get(state.nukeBy)?.name ?? "", box = $("alarm");
    if (stage === "falling" && left !== this.left) {
      if (left <= 5 && left > 0) playTune("alarm");
      if (left === 3 && this.stage === "falling") playTune("incoming");
      this.left = left;
      box.replaceChildren(el("b", {}, left > 5 ? "Nuke incoming!" : String(Math.max(1, left))), el("span", {}, left > 5 ? `${by} called it. Say goodbye!` : `Thank ${by} for this`));
      again(box, "beat");
    }
    if (stage === this.stage) return;
    const before = this.stage;
    this.stage = stage;
    document.body.classList.toggle("nuke", stage === "falling");
    document.body.classList.toggle("film", stage === "cloud" || stage === "winner");
    if (stage === "falling") playTune("siren");
    if (stage === "winner") { box.replaceChildren(el("b", {}, "Nuke victory!"), el("span", {}, state.phase === "results" ? state.winner : `${by} wins... in a real match`)); again(box, "beat"); }
    else if (stage !== "falling") box.replaceChildren();
    if (stage === "blast" && before === "falling") {
      playTune("nuke");
      const flash = el("div", { className: "whiteout" });
      flash.style.background = soft ? color : "#fff";
      flash.style.setProperty("--most", soft ? "0.35" : "1");
      $("hud").append(flash);
      setTimeout(() => flash.remove(), 2200);
      for (let i = 0; i < 26; i++) {
        const drip = el("div", { className: "drip" }), wide = 14 + Math.random() * 46;
        drip.style.cssText = `left:${(i / 26) * 100 + Math.random() * 3}%;width:${wide}px;background:${color};--long:${(6 + Math.random() * 22) * (0.5 + Math.abs(i - 12.5) / 8)}vh;animation-delay:${Math.random() * 0.7}s`;
        const size = 120 + Math.random() * 220, blot = gooOn(color, size);
        blot.classList.add("slow"); blot.style.left = `${Math.random() * 100}%`; blot.style.top = `${Math.random() * 100}%`;
        $("drips").append(drip, ...(i % 2 ? [blot] : []));
      }
    }
    if (stage === "winner" || !stage) $("drips").replaceChildren();
  }

  /** The way to the next reward: a drop for everybody you still have to get. */
  private drawStreak(state: PaintState, content: Content, self: Player): void {
    const S = content.streaks.main, show = S.on && !!content.modes[state.mode]?.streaks, n = self.streak;
    const key = `${show}${n}${state.content.length}`;
    if (key === this.keys.streak) return;
    this.keys.streak = key;
    this.lead.hidden = !show;
    if (!show) return;
    const all = ladder(S), next = all.find((r) => r.at > n), from = all.findLast((r) => r.at <= n)?.at ?? 0;
    this.lead.replaceChildren(...(next ? [sign(SIGN[next.reward]), el("span", {}, REWARD_NAMES[next.reward]), ...Array.from({ length: next.at - from }, (_, i) => sign(DROP, i < n - from ? "full" : "")) ] : [sign("crown"), el("span", {}, `${n} in a row!`)]));
    this.lead.classList.toggle("big", next?.reward === "nuke");
    if (n) again(this.lead, "up");
  }

  private drawCraft(state: PaintState, content: Content, me: string, self: Player | undefined, view: PaintView, show: boolean, touch: boolean): void {
    const ride = show && self ? self.ride : RIDE.none, heli = ride === RIDE.heli, S = content.streaks.main, m = state.missiles.get(me), [name, bar, tip] = [...this.craft.children] as HTMLElement[];
    if (this.craft.hidden === !!ride) this.craft.hidden = !ride;
    if (document.body.classList.contains("rides") !== !!ride) document.body.classList.toggle("rides", !!ride);
    if (document.body.classList.contains("steers") !== (ride === RIDE.missile)) document.body.classList.toggle("steers", ride === RIDE.missile);
    if (!ride || !self) return;
    const h = state.helis.get(me), left = heli ? h?.left ?? 0 : m?.z ?? 0, n = Math.ceil(left);
    this.set(this.craft, "--left", `${Math.round(Math.min(1, heli ? (h?.hp ?? 0) / (h?.maxHp || 1) : left / Math.max(0.1, S.missileHeight)) * 100)}%`); this.set(this.craft, "--c", colorOf(self));
    setText(name, heli ? `${n} s` : `${n} m`); bar.hidden = false;
    setText(tip, heli ? (touch || !canExitHeli(h, S) ? "Shoot them from above" : `${takes(HELD.indexOf("heli"))}: get out`) : touch ? "Hold Faster to dive" : `Hold ${padOn() ? hint("Left click") : "click"} to dive`);
    this.craft.classList.toggle("soon", heli && left < 5);
    // The number is the time that is left, the bar how much it can still take.
    // A missile beeps faster the closer it comes.
    if (!heli && Math.floor(left / 8) < this.blip) playTune("tick", 0.6, 1.2); this.blip = heli ? 99 : Math.floor(left / 8);
  }

  /** The match that you play, or that you practise for. */
  match: Content | null = null;
  private card(state: PaintState, content: Content, aimOnly = false) {
    content = this.match ?? content;
    const mode = content.modes[state.mode], level = content.levels[state.level], team = (mode?.teams ?? 0) > 1;
    const aim = mode && !["splats", "sticks"].includes(mode.goal) ? GOAL[mode.goal] : undefined, name = mode?.winBy === "none" ? "Splat" : mode?.name ?? "Splat", look = { icon: GAMES.splat.rounds?.splatrace.icon ?? DROP, colors: ["#f0438c", "#7a2bb8", "#38e0c0"] as [string, string, string] };
    // In practice you only learn to shoot, so there it says that.
    const tip = !practising() && TIP[mode?.goal ?? ""] || (aimOnly ? "Drag to aim. Your gun fires when you line up a rival." : mode?.oneHit ? "Aim at somebody and shoot. One hit is enough." : "Aim at somebody and keep shooting.");
    if (aim) return { ...look, name, goal: aim[0].replace("#", String(mode!.koTarget)), about: `${level?.name ?? ""}. ${aim[1]}`, tip };
    if (mode?.goal === "sticks") return { ...look, name, goal: `First to ${mode.koTarget} points!`, about: `${level?.name ?? ""}. A bow, and a can to throw. The can takes all of somebody's points.`, tip };
    if (mode?.winBy === "last" && !mode.respawn) {
      const goal = mode.oneHit ? "One hit knocks you out!" : team ? "Be the last team standing!" : "Be the last one standing!";
      const tie = team ? "Surviving team with most splats wins at timeout." : "Survivor with most splats wins at timeout.";
      return { ...look, name, goal, about: level?.name ?? "", tip: !practising() && mode.timeLimit ? tie : tip };
    }
    const goal = mode?.winBy === "kos" ? `First to ${mode.koTarget} splats!` : "Paint everything!";
    const about = mode?.oneHit && mode.winBy === "kos" ? "One ball is enough. Aim well, and don't stand still." : mode?.streaks ? "Splat them in a row without being hit, and you get something big." : "Paint hurts. Hide behind something, and shoot from where they don't look.";
    return { ...look, name, goal: team ? `${goal.slice(0, -1)}, as a team!` : goal, about: `${level?.name ?? ""}. ${about}`, tip };
  }

  /** The card of the kit has a film for every kind of button. A kind of round with its own goal gets its own. */
  private film(goal: string, color: string): void {
    const film = FILMS[goal] && this.kit.root.querySelector(".gh-screen .gh-film:not(.own)"); if (film) film.replaceWith(filmOf(goal, color));
  }

  /** Who is in it, for the board and for the end. */
  private count12(state: PaintState, content: Content, me: string): Someone[] {
    const mode = content.modes[state.mode], lives = mode?.goal === "lastball", last = mode?.winBy === "last" && !lives, sick = mode?.goal === "infected", n = sick ? 0 : teams.count, out = this.people, over = state.phase === "results";
    let i = 0;
    const points = pointsOf(state, mode), kos = (t: number) => points.get(t) ?? 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (out[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p);
      // In a round without coming back, it is about who is still there.
      s.hearts = last ? Number(p.alive) : undefined; s.points = last ? p.wins : p.kos; s.out = last && !p.alive; s.text = undefined;
      if (lives) { s.hearts = p.lives; s.out = !p.alive && !p.lives; }
      s.place = undefined;
    }
    out.length = i;
    if (over) {
      const side = (s: Someone) => { const p = state.players.get(s.id)!; return n ? (last ? state.teamWins[p.team] * 1000 + ([...state.players.values()].some((q) => q.inGame && q.alive && q.team === p.team) ? 1 : 0) : kos(p.team)) : last ? p.wins * 1000 + Number(p.alive) : lives ? p.wins * 1e6 + p.lives * 1000 + p.kos : p.kos; };
      const worth = new Map(out.map((s) => [s.id, side(s)]));
      for (const s of out) { let place = 1; for (const q of out) if (worth.get(q.id)! > worth.get(s.id)! && (!n || state.players.get(q.id)!.team !== state.players.get(s.id)!.team)) place++; s.place = place; }
      if (n) { const best = Math.min(...out.map((s) => s.place!)); for (const s of out) s.place = s.place === best ? 1 : 2; }
    }
    return out.length > MOST ? this.shorten(out, state, me, over) : out;
  }
  /** Nobody can read a list of fifty. The best, you, and whoever just got you. At the end everybody who fits around the blocks. */
  private shorten(all: Someone[], state: PaintState, me: string, over: boolean): Someone[] {
    const own = state.players.get(me)?.team ?? 0, rank = [...all].sort((a, b) => (a.place ?? 0) - (b.place ?? 0) || (b.points ?? 0) - (a.points ?? 0));
    // In a battle the list is about your own team. The score of the others is next to the clock.
    const list = over || !teams.count ? rank : rank.filter((s) => state.players.get(s.id)?.team === own), top = new Set(list.slice(0, over ? MOST : 6).map((s) => s.id));
    if (state.players.get(me)?.inGame) top.add(me);
    if (!over && this.killer) top.add(this.killer);
    return rank.filter((s) => top.has(s.id));
  }

  /** Who gets infected changes colour, also in the list. */
  private recolor(state: PaintState, content: Content): void {
    for (const row of this.kit.root.querySelectorAll<HTMLElement>(".gh-row[data-id]")) {
      const p = state.players.get(row.dataset.id!), c = p ? colorOf(p) : "";
      if (!p || row.dataset.c === c) continue;
      row.dataset.c = c; row.style.setProperty("--c", c); row.querySelector(".pic")?.replaceChildren(face(c, skinOf(content, p)));
    }
  }

  /** Splatted: by whom, how long, and what you come back as. */
  private drawFell(state: PaintState, content: Content, self: Player, view: PaintView, pick: (cls: string) => void): void {
    const mode = content.modes[state.mode], out = !self.alive && self.inGame && state.phase === "playing" && state.skip !== "on" && !this.stage;
    if (this.fell.hidden === out) { this.fell.hidden = !out; if (out) { this.keys.fell = ""; again(this.fell, "in"); } }
    if (!out) return;
    const back = comesBack(mode, self), by = state.players.get(this.killer), sick = mode?.goal === "infected" && self.team === SICK, key = [this.killer, self.cls, self.kit, sick, back, view.pictures.length, hintsNow()].join();
    if (key !== this.keys.fell) {
      this.keys.fell = key; setText(this.skip.lastElementChild!, hint("Enter"));
      const c = by ? colorOf(by) : "#8fa0d8"; this.fell.style.setProperty("--c", c);
      const head = el("i", { className: "gh-head" }, by ? face(c, skinOf(content, by)) : "");
      this.fell.replaceChildren(
        el("div", { className: "who" }, head, el("div", {}, el("small", {}, by ? "Splatted by" : "Oops!"), el("b", {}, by ? by.name : "Your own paint"))),
        ...(back ? [el("div", { className: "cards", hidden: !!mode?.kit || sick }, ...Object.entries(content.classes).map(([id, k], i) => {
          const b = el("button", { className: id === self.cls ? "on" : "", onclick: (e: Event) => { pick(id); (e.currentTarget as HTMLElement).blur(); } }, el("i"), el("b", {}, k.name), el("kbd", { className: "gh-key" }, padOn() ? (id === self.cls ? "◀ ▶" : "") : String(i + 1)));
          (b.firstElementChild as HTMLElement).style.backgroundImage = `url(${view.pictures[i] ?? ""})`;
          return b;
        })), el("p", {}, el("b"), el("i"))] : [el("p", {}, el("b")), this.skip]));
    }
    if (mode && back) {
      const all = mode.respawnDelay || content.world.main.respawnDelay, left = Math.max(0, all - (performance.now() - this.outAt) / 1000), p = this.fell.lastElementChild as HTMLElement;
      setText(p.firstElementChild!, `Back in ${Math.max(1, Math.ceil(left))}`); p.style.setProperty("--w", `${Math.round((1 - left / all) * 100)}%`);
    } else {
      setText(this.fell.querySelector("p b")!, view.watching ? `Watching ${view.watching}` : mode?.goal === "lastball" ? "No lives left" : "Back next round");
      const wait = state.skip !== "can" || performance.now() - this.outAt < SETTLE * 1000;
      if (this.skip.hidden !== wait) this.skip.hidden = wait;
    }
  }

  /** What each side has, next to the clock. */
  private drawSides(state: PaintState, content: Content): void {
    const n = state.phase === "playing" ? teams.count : 0, mode = content.modes[state.mode], last = mode?.winBy === "last", sick = mode?.goal === "infected", points = pointsOf(state, mode); let key = String(n);
    for (let t = 1; t <= n; t++) { let k = 0; if (last) k = state.teamWins[t] ?? 0; else if (sick) { for (const p of state.players.values()) if (p.inGame && p.team === t) k++; } else k = points.get(t) ?? 0; key += `,${k}`; }
    if (key === this.keys.sides) return;
    this.keys.sides = key; this.sides.hidden = !n;
    this.sides.replaceChildren(...key.split(",").slice(1).map((k, i) => { const b = el("b", { tip: TEAM_NAMES[i + 1] }, k); b.style.setProperty("--c", TEAM_COLORS[i + 1]); return b; }));
  }

  update(state: PaintState, content: Content, me: string, view: PaintView, pos: (id: string, p: Player) => Place, sky: (id: string, h: Heli) => Place, pick: (cls: string) => void, needsClick: boolean, phone: Touch, down: (k: string) => boolean, dt: number): void {
    const touch = phone.active, aimOnly = touch && phone.aimOnly;
    const self = state.players.get(me), mode = content.modes[state.mode], playing = state.phase === "playing", M = content.world.main;
    const busy = playing && !!self?.alive && self.ride === RIDE.missile; if (busy && !this.busy) this.hush(); this.busy = busy;
    this.now += dt; this.crowned = !!state.leader; this.speak(); this.finale(state, content, me, view, dt); view.ending = this.ending; view.order = this.order; this.placeLabels(view);
    document.body.classList.toggle("soon", state.phase === "countdown" && state.timer < 1.15);
    document.body.classList.toggle("sides", teams.count > 0);
    document.body.classList.toggle("replay", view.replaying);
    const rushing = state.skip === "on" && playing;
    if (this.rush.hidden === rushing) { this.rush.hidden = !rushing; document.body.classList.toggle("rushing", rushing); }
    this.drawPings(state, content, me, view, pos);
    this.drawSides(state, content);
    this.marks.update(state, content, me, view, pos, playing && !this.stage && !rushing);
    for (const [id, cue] of this.directions) {
      if (!playing || !self?.alive || this.now - cue.at >= 0.9) {
        cue.arrow.remove();
        this.directions.delete(id);
      } else cue.arrow.style.rotate = `${cue.angle - view.aim.yaw}rad`;
    }
    // The message about the hit can arrive before you are marked as out, so only clear it when you really come back.
    if (self?.alive) { if (this.outAt) this.killer = ""; this.outAt = 0; } else this.outAt ||= performance.now();
    if ($("hint").hidden === needsClick) $("hint").hidden = !needsClick;

    // Names: teammates always, others only when you can see them, so nobody is given away.
    const check = this.tick++ % 6 === 0; let friend = false, foe = false;
    for (const id of this.seen.keys()) if (!state.players.has(id)) { this.seen.delete(id); this.heads.delete(id); }
    for (const [id, p] of state.players) {
      const at = pos(id, p), top = at.z + tallness(p), head = eyeOf({ ...at, duck: p.duck }), mate = teams.count > 0 && self?.team === p.team;
      const body = view.toScreen(at.x, at.y, at.z + 0.9), near = !!body && Math.hypot(body.x - innerWidth / 2, body.y - innerHeight / 2) < Math.max(70, 900 / Math.max(3, Math.hypot(at.x - view.camera.position.x, at.y - view.camera.position.z))); if (near && mate && id !== me && this.seen.get(id) && p.alive) friend = true;
      if (check || this.bars.has(id) || !this.seen.has(id)) this.seen.set(id, mate || (!(p.barrel > 0) && view.sees(head.x, head.y, top - 0.2)));
      const s = this.seen.get(id) && p.alive && p.inGame && (id !== me || (view.third && !!self?.alive)) && state.phase !== "lobby" && self?.inGame && !this.stage ? view.toScreen(head.x, head.y, top + 0.3) : null;
      // An enemy only gets a name when you point at them, or when they wear the crown: that keeps the picture clear.
      const away = Math.hypot(at.x - view.camera.position.x, at.y - view.camera.position.z), close = away < 15; if (s && !mate && id !== me && away > 14 && s.x > 0 && s.x < innerWidth) foe = true;
      if (s && s.x > -6 && s.x < innerWidth + 6 && (mate || (near && close) || id === me || id === state.leader)) this.heads.set(id, { x: Math.min(innerWidth - 24, Math.max(24, s.x)), y: s.y }); else this.heads.delete(id);
      const b = this.bars.get(id);
      if (!b) continue;
      if (this.now > b.until || !p.alive) { b.root.remove(); this.bars.delete(id); continue; }
      b.root.style.display = s ? "" : "none";
      if (s) { b.root.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, 0)`; b.root.style.setProperty("--hp", `${Math.round((p.hp / p.maxHp) * 100)}%`); }
    }

    // A helicopter only shows how much it can still take, right after you hit it.
    for (const [key, b] of this.bars) if (key.startsWith(SKY)) {
      const id = key.slice(SKY.length), h = state.helis.get(id), at = h && sky(id, h), s = at && !this.stage ? view.toScreen(at.x, at.y, at.z + HELI_TALL + 0.5) : null;
      if (!h || this.now > b.until) { b.root.remove(); this.bars.delete(key); continue; }
      b.root.style.display = s ? "" : "none";
      if (s) { b.root.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, 0)`; b.root.style.setProperty("--hp", `${Math.round((h.hp / h.maxHp) * 100)}%`); }
    }

    this.cross.classList.toggle("friend", friend);
    const C = self ? classFor(content, self) : undefined, cd = M.cooldownScale, w = self ? content.weapons[self.alive && self.ride === RIDE.heli ? "heli" : self.a.weapon] : undefined, second = self ? content.weapons[self.b.weapon] : undefined;
    const live = !!self?.alive && playing, before = state.phase === "countdown" || practising();
    // Not before the goal is gone: that has the same line. Practice has every key on its card, and what you do there counts.
    const lesson = self && live && state.timer >= 6 ? this.lesson(self, pos(me, self), foe, (w?.zoom ?? 1) > 1, down, touch, dt) : "";
    // Whoever steers something has their hands full.
    const rides = live && !!self?.ride, flies = live && self?.ride === RIDE.heli, free = live && !rides;
    const trick = self ? abilityOf(self.ability) : undefined, potato = live ? [...state.things.values()].find((t) => t.kind === "potato" && t.on === me) : undefined;
    const empty = live && mode?.goal === "lastball" && !self.a.ammo && !refills(content, self);
    const task = potato ? `Hot potato! Run into somebody: ${Math.max(1, Math.ceil(potato.left))}` : live && self!.barrel > 0 ? "You are a barrel. Stand still" : empty ? "Dash into a rival to get a ball." : "";
    this.smother(live ? self!.blind : 0);
    // The card has room for four. The rest is below its own button as soon as it starts.
    const cans = mode?.goal === "sticks", rest = practising(), aims = (w?.zoom ?? 1) > 1 && !cans;
    const actions: Action[] = !self ? [] : [
      { label: rides ? (flies ? "Shoot" : "Faster") : "", key: padOn() ? "Left click" : "Click", how: before && !aimOnly ? "Shoot" : "", sign: rides && !flies ? "launch" : "shoot", down: rides && down("a") },
      { label: flies ? "Aim" : "", key: "Right click", how: before && (rest ? (w?.zoom ?? 1) > 1 : aims) ? "Aim" : "", sign: "aim", down: flies && down("zoom") },
      { label: "", key: "Space", how: rest || before && !aims && !cans ? "Jump" : "", sign: "jump" },
      { label: free ? "Dash" : "", key: "Shift", how: before ? "Dash" : "", ready: 1 - self.dashCd / Math.max(0.01, (C?.dashCooldown ?? 1) * cd), sign: "dash", down: down("dash") },
      { label: free && second ? second.name : "", key: "Q", how: before && second && (rest || cans) ? second.name : "", ready: self.extra ? 1 : 1 - self.b.cd / Math.max(0.01, cd / (second?.fireRate || 1)), sign: "bomb", down: down("b") },
      { label: free && C?.barrierMax ? "Bunker" : "", key: "E", how: rest && C?.barrierMax ? "Bunker" : "", ready: 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd), sign: "cover", down: down("barrier") },
      ...HELD.map((r, i): Action => ({ label: flies && r === "heli" && canExitHeli(state.helis.get(me), content.streaks.main) ? "Get out" : free && self.held & bitOf(r) && (!padOn() || i + 1 === best(self.held)) ? REWARD_NAMES[r].replace(" Strike", "") : "", key: padOn() ? "U" : TAKE[i], how: "", sign: SIGN[r] as Sign, down: down(padOn() ? "use" : `use${i + 1}`) })),
      { label: free && trick ? ABILITY_NAMES[trick] : "", key: TRICK_KEY, how: "", sign: (trick ? TRICK[trick] : "star") as Sign, down: down("trick") },
    ];
    const extra = overtime(state, mode as Content["modes"][string]); if (extra && !this.extra) { this.say(!mode || ["splats", "ladder", "sticks"].includes(mode.goal) ? "Next splat wins!" : "Next point wins!", { small: "Time is up, and it is a tie", color: "#ffc94d", seconds: 2 }, 3); playTune("warning"); } this.extra = extra;
    // The board waits too, or everybody goes out at once, with all the sounds.
    if (!rushing) this.kit.update({
      phase: state.phase === "results" && this.ending < SLOW && !this.stage ? "playing" : state.phase, timer: state.timer, me, touch, badge: (id) => (id === state.leader && playing ? "Crown: worth 2" : ""), card: this.card(state, content, aimOnly), people: this.count12(state, content, me), actions, heads: this.heads,
      music: !!mode && mode.winBy !== "none" && (!this.stage || this.stage === "falling") && { theme: "drive", left: this.stage === "falling" ? content.streaks.main.nukeDelay - state.nukeT : undefined },
      clock: playing && mode?.timeLimit ? Math.max(0, mode.timeLimit - state.timer) : null, hold: state.phase === "results" && (!!this.stage || this.grand || this.ending < 2.2),
      line: !playing || rides || practising() || this.stage || !self?.inGame ? "" : task ? task : extra ? "A tie! The next one wins" : state.timer > 1.3 && state.timer < 6 ? this.card(state, content).goal : lesson,
      winner: teams.count && state.phase === "results" ? this.team(state, content) : undefined,
    }, dt);

    if (state.phase === "countdown") this.film(mode?.goal ?? "", self ? colorOf(self) : "#ffc94d");
    if (mode?.goal === "infected" && playing) this.recolor(state, content);
    this.closing(state, content, me);
    const show = !!self?.alive && playing && !this.stage.match(/cloud|winner/), left = state.phase === "results";
    if (left) this.cross.hidden = true;
    if (this.cross.hidden === show) this.cross.hidden = this.me.hidden = this.jar.hidden = !show;
    if (!self) return;
    this.drawFell(state, content, self, view, pick);
    this.drawCraft(state, content, me, self, view, show, touch);
    this.jar.hidden = !show || rides || view.away; this.cross.hidden = !show || view.away && !self.ride;
    if (!show) {
      this.lastTarget = "";
      this.cross.classList.remove("hit", "kill", "head", "blocked");
      return;
    }
    this.drawStreak(state, content, self);
    this.cross.classList.toggle("scope", view.scoped);
    // Only the marker in your hands has sights that take the place of the crosshair.
    this.cross.classList.toggle("sights", !rides && view.aiming > 0.6 && !view.scoped && !view.third);
    this.cross.classList.toggle("ring", self.ride === RIDE.missile || (w?.pellets ?? 1) > 1 || (w?.blastRadius ?? 0) > 0);
    this.set(this.cross, "--gap", `${Math.round(6 + (w?.spread ?? 0) * (1 - (1 - M.zoomSpread) * (self.ride ? view.aiming : self.zoom)) * 260 * view.zoom)}px`);
    // Health
    const hp = self.hp / self.maxHp, safe = self.shield > 0 && playing, text = safe ? "Safe" : mode?.oneHit ? "" : String(Math.ceil(self.hp)), look = `${colorOf(self)}${self.skin}`;
    if (look !== this.keys.look) { this.keys.look = look; this.pic.replaceChildren(face(colorOf(self), skinOf(content, self))); this.me.style.setProperty("--c", colorOf(self)); this.jar.style.setProperty("--c", colorOf(self)); }
    if (text !== this.keys.hp) { if (Number(text) < Number(this.keys.hp)) again(this.me, "hurt"); this.keys.hp = text; setText(this.hp, text); }
    if (safe) this.set(this.me, "--shield", `${Math.ceil(self.shield / Math.max(0.01, M.spawnShield) * 100)}%`);
    this.set(this.me, "--hp", `${Math.round(hp * 100)}%`);
    this.me.classList.toggle("low", hp < 0.35 && !mode?.oneHit); this.me.classList.toggle("safe", safe); this.me.classList.toggle("bare", !!mode?.oneHit && !safe);
    document.body.classList.toggle("hurting", hp < 0.35 && live);
    // Paint
    const s = self.a, size = w ? magazineOf(self, w, second, content.streaks.main) : 1, load = s.reload > 0 && w ? 1 - s.reload / Math.max(0.01, w.reload * cd * (self.boost ? content.streaks.main.goldReload : 1)) : w?.magazine ? s.ammo / size : 1, ammo = w?.magazine ? String(s.ammo) : "";
    if (ammo !== this.keys.ammo) { if (Number(ammo) < Number(this.keys.ammo)) again(this.jar, "pop"); this.keys.ammo = ammo; setText(this.count, ammo); }
    this.cross.classList.toggle("loading", !rides && s.reload > 0);
    if (!rides && s.reload > 0) this.set(this.cross, "--fill", `${Math.max(0, Math.round(load * 100))}%`);
    this.set(this.jar, "--fill", `${Math.round(load * 100)}%`);
    this.jar.classList.toggle("load", s.reload > 0); this.jar.classList.toggle("low", !!w?.magazine && s.reload <= 0 && s.ammo <= size * 0.25); this.jar.classList.toggle("gold", self.gold);
    setText(this.jar.lastElementChild!, s.reload > 0 ? "Reload" : !refills(content, self) ? (s.ammo ? w?.name ?? "" : "Dash!") : w?.magazine && s.ammo <= size * 0.25 && !touch ? `Press ${hint("R")}` : w?.name ?? "");
  }
  /** Paint in your face: big lumps that cover nearly everything, and get thin at the end. */
  private smother(left: number): void {
    if (this.faceful.hidden !== !(left > 0)) {
      this.faceful.hidden = !(left > 0);
      if (!this.faceful.isConnected) this.goggles.append(this.faceful);
      this.faceful.replaceChildren(...(left > 0 ? [[50, 48, 120], [22, 30, 90], [78, 34, 92], [30, 76, 88], [74, 78, 94]].map(([x, y, size], i) => { const c = goo(this.faceColor, i); c.style.cssText = `left:${x}%;top:${y}%;width:${size}vmin;height:${size}vmin;rotate:${i * 71}deg`; return c; }) : []));
    }
    if (left > 0) this.faceful.style.opacity = String(Math.min(1, left / 1.2));
  }
  private set(e: HTMLElement, k: string, v: string): void { if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v); }
  /** Everybody hears it when the end is near. */
  private closing(state: PaintState, content: Content, me: string): void {
    const mode = content.modes[state.mode]; if (state.phase !== "playing" || mode?.winBy !== "kos" || !mode.koTarget) { this.near = 99; return; }
    let best = 0, who = ""; const points = pointsOf(state, mode);
    if (mode.goal === "infected") return;
    if (mode.goal === "battle") return this.tickets(state, points, state.players.get(me)?.team ?? 0);
    for (const [id, p] of state.players) { if (!p.inGame) continue; const n = points.get(teams.count ? p.team : id) ?? 0; if (n > best) { best = n; who = id; } }
    const left = mode.koTarget - best, was = this.near; this.near = left;
    if (left >= was || left < 1 || was === 99 || !(left === 3 || left === 1) || mode.koTarget < 6 || state.nukeBy) return;
    const p = state.players.get(who)!, mine = teams.count ? p.team === state.players.get(me)?.team : who === me, name = teams.count ? (mine ? "Your team needs" : "They need") : mine ? "You need" : `${p.name} needs`;
    this.say(left === 1 && ["splats", "sticks"].includes(mode.goal) ? "Last splat!" : "Almost!", { small: `${name} ${left} more`, color: mine ? "#ffc94d" : "#ff6b5e", seconds: 1.6 }, 2); playTune("warning");
  }
  /** In a big battle the numbers go down. */
  private tickets(state: PaintState, points: Map<string | number, number>, own: number): void {
    const low = [...points].reduce((a, b) => (b[1] < a[1] ? b : a), [0, Infinity] as [string | number, number]), was = this.near, left = (this.near = low[1]), at = [100, 25].find((n) => was > n && left <= n);
    if (!at || was === 99 || !left) return;
    this.say(`${at} tickets left!`, { small: low[0] === own ? "Your team is losing. Take the checkpoints!" : "They are losing. Keep going!", color: low[0] === own ? "#ff6b5e" : "#ffc94d", seconds: 2 }, 3); playTune("warning");
  }
  private team(state: PaintState, content: Content): string { if (content.modes[state.mode]?.goal === "infected" && state.winner !== "Draw") return state.winner.startsWith(TEAM_NAMES[1]) ? "The infected" : "The survivors"; const t = /^(\w+)/.exec(state.winner)?.[1] ?? ""; return state.winner === "Draw" ? "Nobody" : `Team ${t}`; }

  event(f: Fx, state: PaintState, content: Content, me: string, yaw: number): void {
    const kit = this.kit, mode = content.modes[state.mode], respawns = (mode?.respawn ?? true) && mode?.goal !== "lastball";
    const tune = announce(f, state, content, me, (text, o, rank) => this.say(text, o, rank), (who, text, other) => kit.tell(who, text, other)); if (tune) playTune(tune, 0.7);
    if (f.k === "blocked" && f.by === me) {
      if (this.now - this.lastHit > 0.18) {
        setText(this.impact, "Shield");
        this.cross.classList.remove("kill", "hit", "head");
        again(this.cross, "blocked");
      }
    }
    if (f.k === "hit" && f.by === me && f.id !== me) {
      // Count a burst once, even when several pellets arrive in the same frame.
      const pellet = this.lastHit === this.now && this.lastTarget === f.id;
      if (this.lastTarget !== f.id || this.now - this.lastHit > 0.32) this.damage = 0;
      this.damage += f.damage;
      this.lastHit = this.now;
      this.lastTarget = f.id;
      setText(this.impact, String(Math.round(this.damage)));
      this.cross.classList.remove("kill", "blocked");
      if (!pellet || f.head) this.cross.classList.toggle("head", f.head);
      if (!pellet) again(this.cross, "hit");
      const bar = f.air ? SKY + f.id : f.id; let b = this.bars.get(bar);
      if (!b) { b = { root: el("div", { className: "hp" }), until: 0 }; b.root.style.display = "none"; b.root.style.setProperty("--c", colorOf(state.players.get(f.id))); $("plates").append(b.root); this.bars.set(bar, b); }
      b.until = this.now + 2.2; if (!pellet) again(b.root, "hit");
    }
    if (f.k === "hit" && f.id === me) {
      // One arrow per attacker. Turn it with the camera, but keep the paint stuck to the glass.
      const color = colorOf(state.players.get(f.by)), angle = f.a + Math.PI, way = angle - yaw;
      const cue = this.directions.get(f.by);
      if (!cue || this.now - cue.at > 0.08) {
        cue?.arrow.remove();
        const arrow = el("div", { className: "from" });
        arrow.style.color = color;
        this.directions.set(f.by, { arrow, angle, at: this.now });
        const size = Math.min(innerWidth, innerHeight) * (0.18 + Math.min(0.19, f.damage / 260) + Math.random() * 0.06);
        const blot = gooOn(color, size), side = Math.sin(way) + (Math.random() - 0.5) * 0.36;
        blot.style.left = `${50 + Math.sign(side || 1) * Math.max(31 + Math.random() * 10, side * side * 37)}%`;
        blot.style.top = `${46 - Math.cos(way) * 26 + (Math.random() - 0.5) * 26}%`;
        // Only what hits your own body gets on your glass.
        this.goggles.append(...(f.air ? [arrow] : [blot, arrow]));
        if (this.goggles.childElementCount > 10) this.goggles.querySelector(".goo")?.remove();
        setTimeout(() => blot.remove(), 2400);
      }
    }
    const id = "id" in f ? f.id : "", own = id === me, touch = document.body.classList.contains("touch");
    if (f.k === "streak") { if (f.left === 2) { kit.tell(id, "2 more for a NUKE!"); playTune("warning"); } else if (!own) kit.tell(id, `${f.n} in a row!`); }
    if (f.k === "shutdown") kit.tell(id, `stopped a streak: +${f.bonus}`);
    if (f.k === "earned" && own) { this.say(`${REWARD_NAMES[f.r]}!`, { small: touch ? "Tap it to use it" : `Press ${takes(HELD.indexOf(f.r as (typeof HELD)[number]))} to use it`, color: "#ffc94d", seconds: 1.8 }, 5, `use ${f.r}`); playTune("reward"); }
    if (f.k === "called" && own) this.unsay(`use ${f.r}`);
    if (f.k === "denied" && own) kit.call(f.why === "flag" ? "Not with a flag" : f.why === "sky" ? "The sky is full" : "No room here", { seconds: 0.9, color: "#ff8a72" });
    if (f.k === "pickup" && !f.by) { if (own) this.say("Golden marker!", { small: "You shoot much faster", color: "#ffc94d", seconds: 1.8 }, 3); else kit.tell(id, "has the golden marker!"); }
    else if (f.k === "pickup") kit.tell(id, id === f.by ? "opened a Paint Drop" : "stole a Paint Drop");
    if (f.k === "crash") { if (own) this.say("Your heli is down!", { small: "You are back on your feet", color: "#ff8a72", seconds: 1.6 }, 3); else if (f.by === me) this.say("Heli down!", { small: state.players.get(id)?.name ?? "", color: "#ffc94d", seconds: 1.6 }, 3); else kit.tell(f.by, "shot down the heli of", id); }
    // Whoever has to look up hears it, and how to get rid of it.
    if (f.k === "called" && !own && (f.r === "missile" || f.r === "heli") && !(teams.count > 0 && state.players.get(id)?.team === state.players.get(me)?.team)) { this.say(f.r === "heli" ? "Enemy heli!" : "Missile!", { small: f.r === "heli" ? "Shoot it down together" : "Get under something", color: "#ff6b5e", seconds: 1.8 }, 2); playTune("warning"); }
    if (f.k === "prize") this.say("Golden marker!", { small: "It lands in the middle. Get it!", color: "#ffc94d", seconds: 2.2 }, 2);
    if (f.k === "took" && own) { const a = abilityOf(f.what); if (a) this.say(`${ABILITY_NAMES[a]}!`, { small: ABILITY_HINTS[a] + (touch ? "" : ` (${hint(TRICK_KEY)})`), color: "#ffc94d", seconds: 1.8 }, 5, "trick"); }
    if (f.k === "trick") {
      const a = abilityOf(f.what); if (own) this.unsay("trick");
      if (a === "face") this.faceColor = colorOf(state.players.get(id));
      if (f.to === me && a === "swap") this.say("Swapped!", { small: `${state.players.get(id)?.name ?? ""} is where you were`, color: "#54d6ff", seconds: 1.4 }, 5);
      if (f.to === me && a === "potato") { this.say("Hot potato!", { small: "Run into somebody to pass it on", color: "#ff7b3a", seconds: 1.8 }, 5); playTune("warning"); }
    }
    if (f.k === "passed" && own) this.say("Hot potato!", { small: "Run into somebody to pass it on", color: "#ff7b3a", seconds: 1.6 }, 5);
    if (f.k === "passed" && f.by === me) kit.call("Passed on!", { seconds: 0.9, color: "#7dff8f" });
    if (f.k === "nope" && own) { const a = abilityOf(f.what); kit.call(a === "hook" ? "Aim at a wall" : a === "face" ? "Nobody looks at you" : a === "barrel" ? "Not with a flag" : "Aim at somebody", { seconds: 0.9, color: "#ff8a72" }); }
    if (f.k === "crown") { if (own) this.say("You wear the crown!", { small: "Watch out: you are worth 2", color: "#ffc94d", seconds: 1.8 }, 2); else kit.tell(id, "wears the crown: worth 2"); }
    // The small ones only matter to whoever called them.
    // A UAV is for the whole team, so all of them hear about it.
    if (f.k === "called" && f.r === "uav" && !own && teams.count > 0 && state.players.get(id)?.team === state.players.get(me)?.team) {
      kit.call("UAV!", { small: `${state.players.get(id)?.name ?? "Your team"} called it: you see everybody`, color: "#ffc94d", seconds: 1.8 });
      playTune("reward", 0.6);
    } else if (f.k === "called" && f.r !== "nuke" && (own || !["uav", "drop"].includes(f.r))) {
      if (own && ["uav", "rain", "gold"].includes(f.r)) kit.call(`${REWARD_NAMES[f.r]}!`, { small: f.r === "uav" ? "You see everybody" : f.r === "gold" ? "You shoot much faster" : "Look at the sky", color: "#ffc94d", seconds: 1.8 });
      else kit.tell(id, `${REWARD_NAMES[f.r]}!`);
      if (own || (f.r !== "missile" && f.r !== "heli")) playTune(own ? "reward" : f.r === "strike" || f.r === "rain" ? "warning" : "tick", own ? 1 : 0.6);
    }
    if (f.k !== "out") return;
    const by = state.players.get(f.by), self = f.id === f.by || !by;
    if (own) { if (!self) this.grudge = f.by; this.killer = self ? "" : f.by; this.combo = 0; }
    if (!respawns) kit.by(f.id, f.by);
    if (f.by === me && !own) {
      this.combo = this.now - this.comboAt < QUICK ? this.combo + 1 : 1; this.comboAt = this.now;
      this.lastTarget = "";
      this.cross.classList.remove("hit", "blocked", "head");
      again(this.cross, "kill");
      const who = state.players.get(f.id);
      const back = this.grudge === f.id && this.combo === 1; if (back) this.grudge = "";
      this.say(back ? "Revenge!" : COMBO[Math.min(this.combo, COMBO.length - 1)], { small: who?.name ?? "", color: this.combo > 1 ? "#ffc94d" : colorOf(who), seconds: this.combo > 1 || back ? 1.4 : 0.9 }, 4);
      if (this.combo > 1 || back) playTune("reward", 0.6);
    } else if (respawns) kit.tell(self ? f.id : f.by, self ? "splatted themselves" : own ? "got you!" : "got", self || own ? "" : f.id);
  }
}
