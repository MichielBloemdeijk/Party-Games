import { COLORS as PLAYER_COLORS, colorOf, skinOf as clothesOf, TEAM_COLORS } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { series } from "../../../core/client/game-bits.ts";
import { pointed } from "../../../core/client/frame.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import { GAMES } from "../../../core/client/games.ts";
import { hint, padOn, walkHint } from "../../../core/client/pad.ts";
import { practising } from "../../../core/client/practice.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { CELL, built, isBuilt, isSafe, teamOf } from "../cave.ts";
import { offer, pay, pileOf } from "../forge.ts";
import { BAG, bagOf, loadOf, type BreachState, type Fx, type Player } from "../schema.ts";
import { KINDS, MATERIALS, bagSize, goodOf, isBuild, isGear, type Build, type Content, type Kind, type Material } from "../spec.ts";
import { BAG_ICON, BOW, CORE_ICON, HAMMER, goodIcon, materialIcon } from "./icons.ts";
import { bowHint, digHint } from "./controls.ts";
import { Faces, type Person } from "./faces.ts";
import { Pointers } from "./pointers.ts";
import { SKINS, say as say_, skinOf } from "./skins.ts";
import { tone } from "./sounds.ts";
import { teamsIn } from "../../../core/shared/split.ts";
import type { Next } from "../practice.ts";
import { Guide } from "./guide.ts";
import type { BreachView, Known } from "./view.ts";
import { Wheel, type Slice } from "./wheel.ts";

/** Everything the screen needs to know of this moment. */
export interface Now {
  state: BreachState; content: Content; me: string; known: Known; view: BreachView;
  pos: (p: Player) => { x: number; y: number }; sees: (x: number, y: number) => boolean;
  building: Build | null; atForge: boolean;
  /** The match is over, but you are still looking at the last blow. */
  final: boolean;
  /** In practice: what comes next, and where. */
  step: Next | null; touch: boolean; down: (k: string) => boolean;
}
type Spot = { x: number; y: number };
interface Bar { root: HTMLElement; now: HTMLElement; late: HTMLElement; hp: number; was: number; at: number }
/** The damage of a blow of yours, above whoever took it. */
interface Dealt extends Spot { e: HTMLElement; id: string; t: number }
/** How many seconds it stays. The animation in style.css takes as long. */
const DEALT = 0.8;
/** Something that flies from the mountain to its place on the screen. */
interface Flier { e: HTMLElement; x: number; y: number; to: HTMLElement; t: number; wait: number; bend: number }

const again = (e: HTMLElement, name: string) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };
const COLORS: Record<string, [string, string, string]> = { dwarves: ["#e2752a", "#8a3412", "#ffd23f"], penguins: ["#2f9fe0", "#17518f", "#ffb84a"], astronauts: ["#7a4be0", "#3a2190", "#7feaff"] };

export class BreachHud {
  readonly kit: GameHud;
  readonly wheel: Wheel;
  private people: Someone[] = [];
  private heads = new Map<string, Spot>(); private spots = new Map<string, Spot>();
  private crests = [1, 2, 3, 4].map((team) => { const fill = el("u"), icon = el("i", { innerHTML: CORE_ICON }), won = el("span", { className: "won" }), root = el("div", { className: "crest", hidden: true }, icon, el("div", {}, fill), won); root.style.setProperty("--c", TEAM_COLORS[team]); $("crests").append(root); return { root, fill, won, key: "", hp: -1 }; });
  private chips = new Map<Material, { root: HTMLElement; much: HTMLElement; icon: HTMLElement; had: number; key: string }>();
  private bag = { root: el("div", { className: "bag" }), fill: el("u"), text: el("b"), key: "" };
  private pointers = new Pointers(); private guide = new Guide();
  private bars = new Map<string, Bar>();
  private fliers: Flier[] = []; private dealt: Dealt[] = []; private side = 1;
  private small = $("small") as HTMLCanvasElement; private smallAt = 0; private wasAlive = false; private backAt = -99;
  private slices: Slice[] | null = null; private slicesAt = 0; private pay = false;
  /** The best thing you can make right now, and until when the screen says so. */
  private best = null as { kind: Kind; name: string; icon: string } | null; private offered = ""; private offerUntil = -1;
  private card: Card | null = null; private cardKey = "";
  private icons = { key: "", of: {} as Record<Material, string> };
  /** In practice: until when the picture belongs to the news that you got it. */
  private quiet = -1; private beat = false;
  private say = (t: string): string => t; private skin: ReturnType<typeof skinOf> = "dwarves";
  private faces: Faces | null = null; private folk: Person[] = []; private folkAt = 0;
  private t = 0;
  /** When what happened, in seconds of this page. */
  private at = { alarm: -99, core: -99, full: -99, bought: -99, cave: -99, open: -99, vein: -99, robbed: -99 };
  /** Where a vein just appeared. */
  vein: { i: number; until: number } | null = null;
  /** What you did already, so that the hints for it stay away. */
  private did = { dig: false, bank: false, forge: false, send: false, ride: 0 };
  /** What stands above a cart: how much is in it. */
  private tags = new Map<number, HTMLElement>();
  /** Rounds that are over in this match. A draw counts too, and nobody wins that one. */
  private rounds = { over: 0, phase: "", last: false };
  private refusal = { text: "", until: -1 }; private lackUntil = -1;

  constructor(onMenu: () => void, pick: (k: Kind) => void) {
    this.kit = new GameHud({ menu: onMenu });
    const chips = $("chips");
    this.bag.root.append(el("i", { innerHTML: BAG_ICON }), el("div", {}, this.bag.fill), this.bag.text);
    chips.append(this.bag.root);
    for (const m of MATERIALS) { const much = el("b", {}, "0"), icon = el("i"), root = el("div", { className: "chip" }, icon, much); chips.append(root); this.chips.set(m, { root, much, icon, had: 0, key: "" }); }
    this.wheel = new Wheel($("round"), pick, () => {}, (n) => { tone("clink", 0.35); this.short(n); });
  }

  private look(content: Content): void {
    const skin = skinOf(content), key = [skin, ...MATERIALS.map((m) => content.blocks[m]?.blockColor)].join();
    if (key === this.icons.key) return;
    this.icons.key = key;
    this.say = (t) => say_(skin, t); this.skin = skin;
    for (const m of MATERIALS) { this.icons.of[m] = materialIcon(m, content.blocks[m].blockColor, skin); this.chips.get(m)!.icon.innerHTML = this.icons.of[m]; }
  }

  /** What the wheel shows, and whether something new can be made right now. */
  private offers(n: Now): void {
    const { state, content, me, atForge } = n, self = state.players.get(me)!, pile = pileOf(content, state, self), skin = skinOf(content);
    this.pay = false; this.best = null;
    this.slices = KINDS.map((k): Slice => {
      const next = offer(content, state, self, k), had = isGear(k) ? self[k] : 0, good = goodOf(content, k, isGear(k) ? had + 1 : 1) ?? (isGear(k) ? goodOf(content, k, had) : undefined), paid = next && pay(pile, next.cost, content.world.main.swap);
      const price = paid ?? next?.cost, reason = !next ? "Best gear" : k === "peek" && state.open ? "Wall is down" : k === "bomb" && self.bombs >= 9 ? "Bombs full" : "";
      const far = !isBuild(k) && !atForge;
      if (paid && isGear(k)) { this.pay = true; if (!this.best) this.best = { kind: k, name: good!.name, icon: goodIcon(k, had + 1, skin) }; }
      return { icon: goodIcon(k, isGear(k) ? (next ? had + 1 : had) : 1, skin), name: good?.name ?? k, level: isGear(k) ? had : 0, have: k === "bomb" ? self.bombs : 0, reason,
        price: price ? MATERIALS.flatMap((m, i) => (price[i] ? [{ material: m, icon: this.icons.of[m], much: price[i], short: Math.max(0, price[i] - pile[i]) }] : [])) : [],
        can: !!paid && !far && !reason, far };
    });
    // Something new can be made: say so for a moment, with a picture, and not again for the same thing.
    const best = this.best as { name: string; icon: string } | null, key = best ? best.name : "";
    if (key !== this.offered) { this.offered = key; if (best) { this.offerUntil = this.t + 6; this.kit.root.style.setProperty("--pic", `url("data:image/svg+xml,${encodeURIComponent(best.icon.includes("xmlns") ? best.icon : best.icon.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'))}")`); } }
  }

  update(n: Now, dt: number): void {
    const { state, content, me, known, view, pos, sees, building, atForge, touch } = n;
    this.t += dt; this.look(content); this.meet(n);
    const self = state.players.get(me)!, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], R = content.world.main, live = state.phase === "playing", say = this.say, teams = teamsIn(mode, state.split);
    const wall = mode.prepare - state.timer, cave = wall + mode.fight, playing = live && self.inGame, alive = playing && self.alive;

    if (state.phase !== this.rounds.phase) {
      if (state.phase === "lobby" || (this.rounds.phase === "results" && this.rounds.last)) this.rounds.over = 0;
      if (state.phase === "results") { this.rounds.over++; this.rounds.last = state.winner !== "Draw" && !state.winner.endsWith("round"); }
      this.rounds.phase = state.phase;
    }

    // ---- people
    let i = 0;
    this.heads.clear();
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: clothesOf(content as never, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = clothesOf(content as never, p); s.points = p.kos; s.text = state.phase === "results" ? `${p.kos} ${p.kos === 1 ? "KO" : "KOs"}` : undefined; s.place = state.phase === "results" ? (state.winner === "Draw" || state.winner.startsWith(TEAM_NAMES[p.team]) ? 1 : 2) : undefined; s.out = live && !p.alive && !(state.cores[p.team] > 0) && !(p.lives > 0) && state.open; s.hearts = live && state.open && (state.safe < 1 || !(state.cores[p.team] > 0)) ? p.lives + Number(p.alive) : undefined;
      const at = pos(p);
      if (!p.alive || state.phase === "lobby" || !sees(at.x, at.y)) { this.bar(id, false, 0, "", false); continue; }
      const up = view.toScreen(at.x, at.y, 1.8), spot = this.spots.get(id) ?? { x: 0, y: 0 }; this.spots.set(id, spot); spot.x = up.x; spot.y = up.y;
      const hurt = live && (p.hp < R.health - 0.5 || (id === me && state.open));
      if (hurt) spot.y -= 13;
      const visible = spot.x > -20 && spot.x < innerWidth + 20 && spot.y > 0 && spot.y < innerHeight + 30 && (p.team === self.team || view.since > 1.9 || practising());
      this.bar(id, visible && hurt, Math.max(0, p.hp / R.health), s.color, id === me);
      if (visible) this.heads.set(id, spot);
    }
    this.people.length = i;
    // Friends who stand in each other: their names go on top of each other, and yours stays where it is.
    const tags = [...this.heads].sort((a, b) => b[1].y - a[1].y);
    tags.forEach(([id, a], n) => { if (id === me) return; for (let k = 0; k < tags.length; k++) { const b = tags[k][1]; if ((k < n || tags[k][0] === me) && a !== b && Math.abs(a.x - b.x) < 58 && Math.abs(a.y - b.y) < 19) a.y = b.y - 19; } });
    // A health bar moves with its name. Otherwise one blow can hide another player's remaining health.
    for (const [id, at] of tags) {
      const bar = this.bars.get(id);
      if (bar && !bar.root.hidden) bar.root.style.translate = `calc(${at.x.toFixed(1)}px - 50%) calc(${(at.y + 13).toFixed(1)}px - 50%)`;
    }
    for (const id of this.bars.keys()) if (!state.players.has(id)) { this.bars.get(id)!.root.remove(); this.bars.delete(id); }

    // ---- the wheel, and what your clan has
    if (alive && (this.wheel.open || this.t > this.slicesAt)) { this.slicesAt = this.t + 0.2; this.offers(n); }
    this.wheel.update(alive ? this.slices : null, say, atForge);
    const low = playing;
    $("chips").hidden = $("small").hidden = !low;
    if (low) this.pile(n, self);
    if (low && this.t - this.smallAt > 0.15) { this.smallAt = this.t; this.drawSmall(n, self); }

    $("hud").classList.toggle("down", live && self.inGame && !self.alive);
    // ---- the clans, and how many rounds each of them has
    const goal = document.body.classList.contains("round") ? 1 : Math.floor(mode.winsNeeded);
    this.crests.forEach((c, k) => {
      const team = k + 1, shown = live && team <= teams && state.safe >= 1, hp = !shown ? -1 : team !== self.team && !state.open ? 1 : Math.max(0, state.cores[team] / R.coreHealth);
      if (c.root.hidden === shown) c.root.hidden = !shown;
      const key = goal > 1 && goal < 6 && shown ? `${state.teamWins[team] ?? 0} ${goal}` : "";
      if (key !== c.key) { c.key = key; c.won.replaceChildren(...(key ? Array.from({ length: goal }, (_, i) => el("i", { className: i < (state.teamWins[team] ?? 0) ? "on" : "" })) : [])); }
      if (!shown || hp === c.hp) { c.hp = hp; return; }
      if (c.hp > hp && c.hp >= 0) again(c.root, hp > 0 ? "hit" : "gone");
      c.hp = hp; c.root.classList.toggle("dead", hp <= 0); c.root.classList.toggle("own", team === self.team); c.fill.style.transform = `scaleX(${hp.toFixed(3)})`;
    });

    // ---- one thing to do at a time
    const ride = self.riding, cart = view.carts.find((c) => c.team === self.team), load = state.carts.get(String(self.team)), byCart = cart && !ride ? Math.hypot(cart.x - self.x, cart.y - self.y) : Infinity;
    if (this.lackUntil > 0 && this.t > this.lackUntil) this.enough();
    const bag = bagOf(self) / bagSize(R, self.pick), digging = live && wall > 0, since = (k: keyof typeof this.at) => this.t - this.at[k], core = this.find(known, built(self.team, "core")), forge = this.find(known, built(self.team, "forge"));
    const alarm = state.open && !!core && state.cores[self.team] > 0 && since("alarm") < 3;
    const home = digging && (bag >= 1 || (bag > 0.45 && !this.did.bank));
    // The cart takes it too, when it waits closer by and has room.
    const hall = forge ?? core, toCart = home && bag >= 1 && !!cart && !!load && !load.home && loadOf(load) < R.cartLoad && !!hall && byCart < Math.hypot(hall.x - self.x, hall.y - self.y) * 0.7;
    const makeNow = digging && this.pay && (!this.did.forge || this.t < this.offerUntil);
    const vein = digging && this.vein && performance.now() < this.vein.until ? this.vein : null;
    const steer = ride && this.did.ride < 5 ? "Steer along the rails. Dash to jump out" : "", buried = state.safe < 1 && !!known && !isSafe(self.x, self.y, known.w, known.h, state.safe - 0.04);
    let line = "", pic = false;
    if (live && !self.alive) line = (state.cores[self.team] > 0 || self.lives > 0) && self.inGame ? `Back in ${Math.max(1, Math.ceil(self.back))}` : "";
    else if (alive && buried) line = "Run to the middle!";
    else if (alive && this.t < this.refusal.until) line = this.refusal.text;
    else if (alive && building) line = touch ? "Tap where it goes" : padOn() ? `Aim and press ${digHint()}. ${bowHint()} to stop` : "Click where it goes. Right click to stop";
    else if (alive && state.safe < 1 && since("cave") < 7) line = "The cave comes down. Run to the middle!";
    else if (alive && digging) {
      if (wall <= 10) line = "The wall is about to fall!";
      else if (ride) line = steer;
      else if (this.did.bank && !home && !makeNow && byCart < 2.2 && load && loadOf(load) && !load.home && !this.did.send) line = "Walk the cart home, or dash in to ride";
      else if (home) line = bag < 1 ? "Bring your haul home" : toCart ? "Bag full! Put it in the cart" : "Bag full! Bring it home";
      else if (makeNow && this.best) {
        pic = true;
        line = atForge ? (touch ? "Tap the hammer to make gear" : `Press ${hint("E")} to make gear`) : "Go to your forge";
      } else if (!this.did.dig) line = touch ? "At rock, push the right stick" : `Walk to rock and hold ${digHint()}`;
      else if (vein) line = "Gems! First come, first served";
      else if (!this.did.bank) line = bag ? "Take supplies to your forge" : "Dig for wood and stone";
    }
    else if (alive && alarm) line = "Your core is under attack!";
    else if (alive && steer) line = steer;
    else if (alive && since("robbed") < 3) line = "They robbed your cart!";
    else if (alive && since("open") < 6) line = teams > 2 ? "Break their cores!" : "Break their core!";
    else if (alive && !(state.cores[self.team] > 0) && since("core") < 6) line = "Your core is gone. Fight for your life!";
    if (steer && line === steer) this.did.ride += dt;

    const here = pos(self), mid = view.toScreen(here.x, here.y, 0.7), block = Math.hypot(view.toScreen(here.x + 1, here.y, 0.7).x - mid.x, 0), free = alive && !this.wheel.open && !practising();
    this.lead(n, say); this.cartTags(n, self, free);
    this.pointers.root.hidden = !playing || !!document.querySelector("#menu:not([hidden])");
    this.pointers.begin(free ? mid : null, block, dt, state.open);
    const to = (k: number, at: Spot | null, icon: string, word: string, color: string, big = 0): void => this.pointers.point(k, at && free ? view.toScreen(at.x, at.y, at === core ? 1.5 : 1.2) : null, icon, word, color, big);
    const foe = alive && state.open && state.safe >= 1 ? this.foe(known, state, self, here) : null, fresh = view.since - R.wallAfter - 0.4;
    // The fight starts as soon as you see your own dwarf again. So it lands at the edge with a bounce, and never stands in the middle.
    const big = fresh > 0 && fresh < 1.4 ? (1 - fresh / 1.4) ** 2 * (0.75 + 0.25 * Math.cos(fresh * 14)) : 0;
    const back = toCart ? { x: cart!.x, y: cart!.y } : home ? forge ?? core : alarm ? core : null, crafting = !home && makeNow && !atForge ? forge : null;
    to(0, back, alarm ? CORE_ICON : BAG_ICON, alarm ? "Help!" : toCart ? "Cart" : "Home", TEAM_COLORS[self.team]);
    to(1, foe && !alarm && fresh > 0 ? foe.at : null, CORE_ICON, "", foe ? TEAM_COLORS[foe.team] : "#fff", big);
    to(2, crafting, `<svg viewBox="0 0 24 24" fill="#12183e">${HAMMER}</svg>`, say("Forge"), "#ffc94d");
    to(3, vein && !home && !crafting ? { x: vein.i % known.w + 0.5, y: Math.floor(vein.i / known.w) + 0.5 } : null, this.icons.of.gem, say("Gems!"), "#5cf2d6");
    // Match the route to the arrow. A full bag never sounds a false alarm in a fight.
    if (self.alive !== this.wasAlive) { this.wasAlive = self.alive; if (self.alive) this.backAt = this.t; }
    const attack = foe && fresh > 0 && (fresh < 11 || this.t - this.backAt < 5) ? foe.at : null;
    view.trail(free ? back ?? crafting ?? attack : null, here, back ? TEAM_COLORS[self.team] : crafting ? "#ffc94d" : foe ? TEAM_COLORS[foe.team] : "#ffffff");

    const before = state.phase === "countdown" || practising(), make = say("Forge"), actions: Action[] = [
      { label: "Dash", key: "Space", ready: 1 - self.dashCd / R.dashCooldown, down: n.down("dash"), how: before ? "Dash" : undefined },
      { label: before || playing ? make : "", key: "E", sign: HAMMER, how: before ? say("Forge and build") : undefined, down: this.wheel.open },
      { label: before ? "Dig and fight" : self.bow ? say("Bow") : "", key: padOn() ? hint(before ? "Left click" : "Right click") : before ? "Mouse" : "Right mouse", sign: before ? "hit" : BOW, down: n.down("shoot"), how: before ? "Dig and fight" : undefined },
      { label: !before && self.bombs ? `${say("Bomb")} ×${self.bombs}` : "", key: "Q", sign: "bomb", down: n.down("bomb") },
    ];
    this.kit.update({
      phase: n.final ? "playing" : state.phase, timer: state.timer, me, touch, card: this.cardOf(content, state, goal, teams), people: state.phase === "results" ? [...this.people].sort((a, b) => a.place! - b.place! || (b.points ?? 0) - (a.points ?? 0)) : this.people, actions, heads: this.heads,
      clock: !live ? null : wall > 0 ? wall : cave > 0 ? cave : null, line: say(line),
      winner: state.winner.replace(/ wins the .*/, "").replace(/team$/, "clan"), ...series(state, mode, TEAM_NAMES),
    }, dt);
    this.kit.root.classList.toggle("gear-offer", pic && !!line);
    this.kit.root.classList.toggle("ready", this.pay && atForge && !this.wheel.open && alive);
    if (touch) for (const [k, word, s] of [["dash", "Dash", "dash"], ["shoot", "Bow", BOW], ["bomb", "Bomb", "bomb"], ["make", make, HAMMER]] as const) { const b = document.querySelector<HTMLElement>(`#touch .act.${k}`); if (b) { this.kit.dress(b, word, s as never); if (k === "make") b.classList.toggle("ready", this.pay && atForge && alive); } }
    document.body.classList.toggle("placing", !!building); document.body.classList.toggle("show", view.show > 0.2);
    this.fly(dt); this.rise(n, dt);
  }
  /** In practice: a balloon at the next thing to do, and the button for it lights up. */
  private lead({ step, view, touch }: Now, say: (t: string) => string): void {
    // What you just made is in the middle of the picture for a moment.
    const now = !step || this.wheel.open || this.t - this.at.bought < 0.9 || this.t < this.quiet ? "" : step.near ? step.what : "walk";
    if (document.body.dataset.step !== now) document.body.dataset.step = now;
    if (!step || !now) { this.guide.show(null, 0, "", "", "", ""); return; }
    const [icon, word, color, up, lift] = ({ dig: [goodIcon("pick", 1, this.skin), "Dig", "#ffc94d", 0.9, 92], forge: [goodIcon("sword", 2, this.skin), "Make a sword", "#ffc94d", 1.25, 14], fight: [goodIcon("sword", 2, this.skin), "Fight!", "#ff6a5c", 2.3, 22], core: [CORE_ICON, "Break their core", "#ff6a5c", 1.7, 14] } as const)[step.what];
    const how = now === "walk" ? (touch ? "Walk there: left stick" : `Walk there: ${walkHint()}`) : now === "forge" ? (touch ? "Tap the hammer" : `Press ${hint("E")}`) : touch ? "Push the right stick" : `Hold ${digHint()}`;
    this.guide.show(view.toScreen(step.x, step.y, up), lift, icon, say(word), how, color);
  }
  /** Everybody looks in the lists and in the lobby like they do in the cave. */
  private meet({ state, content, view }: Now): void {
    if (this.t < this.folkAt) return; this.folkAt = this.t + 0.25;
    this.faces ??= new Faces((...a) => view.mug(...a)); this.folk = [];
    for (const [id, p] of state.players) this.folk.push({ id, color: colorOf(p), own: PLAYER_COLORS[p.color % PLAYER_COLORS.length], skin: clothesOf(content as never, p), happy: p.ready && !p.host && !p.bot });
    this.faces.set(this.folk, skinOf(content));
  }
  private cardOf(content: Content, state: BreachState, goal: number, teams: number): Card {
    const skin = skinOf(content), won = Array.from({ length: teams }, (_, i) => state.teamWins[i + 1] ?? 0), lesson = practising(), round = Math.max(won.reduce((a, b) => a + b, 0), this.rounds.over) + 1, key = [skin, goal, lesson, round, ...won].join();
    if (key !== this.cardKey) {
      this.cardKey = key; const say = this.say; this.card = { name: "Breach", icon: GAMES.breach?.rounds?.quick?.icon ?? HAMMER, goal: say("Dig, make gear, then fight!"), about: say("Soon the wall falls. Break their core to stop them coming back."), colors: COLORS[skin] };
      if (lesson) this.card.tip = say("Break the other clan's core to win.");
      else if (goal > 1 && round > 1) { this.card.goal = `Round ${round}`; this.card.tip = `${won.map((n, i) => `${TEAM_NAMES[i + 1]} ${n}`).join(", ")}. First to ${goal} wins`; }
      else if (goal > 1) this.card.tip = `First to ${goal} rounds wins the match`;
    }
    return this.card!;
  }

  // ---------------------------------------------------------------- the pile and the bag

  private pile(n: Now, self: Player): void {
    const { state, content } = n, pile = pileOf(content, state, self), R = content.world.main;
    MATERIALS.forEach((m, k) => {
      const c = this.chips.get(m)!, key = `${pile[k]} ${self[BAG[k]]}`;
      if (key === c.key) return;
      if (pile[k] !== c.had && c.key) again(c.root, pile[k] > c.had ? "more" : "less");
      c.key = key; c.had = pile[k]; setText(c.much, String(pile[k]));
      c.root.dataset.bag = self[BAG[k]] ? `+${self[BAG[k]]}` : "";
    });
    const has = bagOf(self), size = bagSize(R, self.pick), key = `${has} ${size}`;
    if (key === this.bag.key) return;
    this.bag.key = key; this.bag.fill.style.transform = `scaleY(${Math.min(1, has / size).toFixed(3)})`; setText(this.bag.text, has >= size ? "Full" : String(has));
    this.bag.root.classList.toggle("full", has >= size); if (has) again(this.bag.root, "more");
  }
  /** What you just got flies to your bag, or from your bag to the pile. */
  private send(from: Spot, m: Material, much: number, to: HTMLElement, wait: number): void {
    if (this.fliers.length > 26) return;
    const e = el("div", { className: "flier" }, el("i", { innerHTML: this.icons.of[m] }), ...(much > 1 ? [el("b", {}, `+${much}`)] : []));
    $("plates").append(e);
    this.fliers.push({ e, x: from.x, y: from.y, to, t: 0, wait, bend: (Math.random() - 0.5) * 160 });
  }
  /** Only for your own blows, so a crowd stays easy to read. The next one goes to the other side, because swords are fast. */
  private count(id: string, at: Spot, damage: number): void {
    if (this.dealt.length > 11) this.dealt.shift()!.e.remove();
    const e = el("div", { className: "dealt", hidden: true }, el("b", {}, String(Math.max(1, Math.round(damage)))));
    this.side = -this.side; e.style.setProperty("--side", String(this.side));
    $("plates").append(e); this.dealt.push({ e, id, x: at.x, y: at.y, t: 0 });
  }
  /** They stay with whoever was hit, and where they went down when it was the last blow. */
  private rise({ state, view, pos, sees }: Now, dt: number): void {
    this.dealt = this.dealt.filter((d) => {
      if ((d.t += dt) > DEALT) { d.e.remove(); return false; }
      const p = state.players.get(d.id); if (p?.alive) { const at = pos(p); d.x = at.x; d.y = at.y; }
      const s = view.toScreen(d.x, d.y, 1.8); d.e.hidden = !sees(d.x, d.y);
      d.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      return true;
    });
  }
  private fly(dt: number): void {
    if (!this.fliers.length) return;
    this.fliers = this.fliers.filter((f) => {
      f.t += dt;
      const t = f.t - f.wait;
      if (t < 0) { f.e.style.opacity = "0"; return true; }
      const pop = 0.32, box = f.to.getBoundingClientRect(), left = pointed({ clientX: box.left, clientY: box.top }), r = { left: left.x, top: left.y, width: box.width, height: box.height }, k = Math.max(0, Math.min(1, (t - pop) / 0.42)), e = k * k * (3 - 2 * k), up = Math.min(1, t / pop), x0 = f.x, y0 = f.y - 46 * (1 - (1 - up) ** 3);
      if (k >= 1) { f.e.remove(); again(f.to, "more"); return false; }
      const x = x0 + (r.left + r.width / 2 - x0) * e + Math.sin(e * Math.PI) * f.bend, y = y0 + (r.top + r.height / 2 - y0) * e;
      f.e.style.opacity = "1"; f.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${((up < 1 ? 0.3 + 0.9 * up : 1.2) * (1 - e * 0.45)).toFixed(3)})`;
      return true;
    });
  }

  // ---------------------------------------------------------------- arrows and bars

  private cells = new Map<string, number>();
  /** The middle of a building on the map as you know it. The core takes two by two. */
  private find(known: Known, k: number): Spot | null {
    const key = `${k} ${known.w}`, was = this.cells.get(key);
    const i = was !== undefined && known.cells[was] === k ? was : known.cells.indexOf(k);
    if (i < 0) { this.cells.delete(key); return null; }
    this.cells.set(key, i);
    const two = isBuilt(k, "core") ? 1 : 0.5;
    return { x: i % known.w + two, y: Math.floor(i / known.w) + two };
  }
  private foe(known: Known, state: BreachState, self: Player, from: Spot): { at: Spot; team: number } | null {
    let best: { at: Spot; team: number } | null = null, near = Infinity;
    for (let team = 1; team <= 4; team++) {
      if (team === self.team || !(state.cores[team] > 0)) continue;
      const at = this.find(known, built(team, "core")), d = at ? Math.hypot(at.x - from.x, at.y - from.y) : Infinity;
      if (at && d < near) { near = d; best = { at, team }; }
    }
    return best;
  }
  private bar(id: string, visible: boolean, hp: number, color: string, mine: boolean): void {
    let b = this.bars.get(id);
    if (!visible) { if (b && !b.root.hidden) b.root.hidden = true; return; }
    if (!b) { const now = el("u"), late = el("s"); b = { root: el("div", { className: "hp" }, late, now), now, late, hp: 1, was: 1, at: 0 }; $("plates").append(b.root); this.bars.set(id, b); }
    if (b.root.hidden) b.root.hidden = false;
    if (Math.abs(hp - b.hp) > 0.001) { if (hp < b.hp - 0.01) { b.at = this.t + 0.35; again(b.root, "hit"); } b.hp = hp; b.now.style.transform = `scaleX(${hp.toFixed(3)})`; b.root.classList.toggle("low", hp < 0.35); }
    if (b.was < hp) b.was = hp; else if (b.was > hp && this.t > b.at) { b.was = Math.max(hp, b.was - 0.03); b.late.style.transform = `scaleX(${b.was.toFixed(3)})`; }
    if (b.root.dataset.c !== color) { b.root.dataset.c = color; b.root.style.setProperty("--c", color); b.root.classList.toggle("mine", mine); }

  }

  /** How much is in a cart that is close, or that is on its way to you. */
  private cartTags({ state, content, view }: Now, self: Player, on: boolean): void {
    for (let team = 1; team <= 4; team++) {
      const at = on ? view.carts.find((c) => c.team === team) : undefined, cart = state.carts.get(String(team)), load = at && cart ? loadOf(cart) : 0, much = content.world.main.cartLoad;
      let tag = this.tags.get(team);
      if (!load || !at || Math.hypot(at.x - self.x, at.y - self.y) > 7) { if (tag && !tag.hidden) tag.hidden = true; continue; }
      if (!tag) { tag = el("div", { className: "cart-tag" }); tag.style.setProperty("--c", TEAM_COLORS[team]); $("plates").append(tag); this.tags.set(team, tag); }
      tag.hidden = false; setText(tag, load >= much ? "Full" : `${load}/${much}`);
      // Above it, or under it when somebody's head is there.
      const taken = [...state.players.values()].some((q) => q.riding && q.alive && q.team === team), p = view.toScreen(at.x, at.y + (taken ? 0.85 : 0), taken ? 0 : 1.15); tag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }

  // ---------------------------------------------------------------- the small map

  private drawSmall({ state, content, known, sees, view }: Now, self: Player): void {
    const { w, h, cells } = known, P = 5, c = this.small, g = c.getContext("2d")!, now = performance.now();
    if (c.width !== w * P) { c.width = w * P; c.height = h * P; document.documentElement.style.setProperty("--shape", String(w / h)); }
    const map = SKINS[skinOf(content)].colors.map, own = (k: string) => content.blocks[k].blockColor;
    g.fillStyle = "#141a3d"; g.fillRect(0, 0, c.width, c.height);
    const color = (k: number) => (teamOf(k) ? TEAM_COLORS[teamOf(k)] : k === CELL.FLOOR ? map.floor : k === CELL.WALL ? map.wall : k === CELL.HAZARD ? SKINS[skinOf(content)].hazard.map : k === CELL.GEM ? own("gem") : k === CELL.IRON ? own("iron") : k === CELL.CHEST ? "#ffd23f" : k === CELL.KEG ? "#ff5a3c" : k === CELL.WOOD ? own("wood") : k === CELL.UNKNOWN || k === CELL.BEDROCK ? "" : "#3a3f63");
    for (let i = 0; i < cells.length; i++) { const f = color(cells[i]); if (f) { g.fillStyle = f; g.fillRect(i % w * P, Math.floor(i / w) * P, P, P); } }
    const v = this.vein;
    if (v && now < v.until) { g.strokeStyle = "#fff"; g.lineWidth = 4; g.beginPath(); g.arc((v.i % w + 0.5) * P, (Math.floor(v.i / w) + 0.5) * P, 9 + now / 50 % 18, 0, 7); g.stroke(); }
    if (state.safe < 1) { g.fillStyle = "#070814e0"; const x = w * P / 2 * (1 - state.safe), y = h * P / 2 * (1 - state.safe), W = w * P, H = h * P; g.fillRect(0, 0, W, y); g.fillRect(0, H - y, W, y); g.fillRect(0, y, x, H - 2 * y); g.fillRect(W - x, y, x, H - 2 * y);  g.strokeStyle = "#ff8a3a"; g.lineWidth = 4; g.strokeRect(x, y, W - 2 * x, H - 2 * y); }
    for (const o of view.carts) { g.fillStyle = "#ffd58a"; g.strokeStyle = TEAM_COLORS[o.team]; g.lineWidth = 3; g.fillRect(o.x * P - 6, o.y * P - 5, 12, 10); g.strokeRect(o.x * P - 6, o.y * P - 5, 12, 10); }
    for (const p of state.players.values()) {
      if (!p.alive || !p.inGame || (p.team !== self.team && !sees(p.x, p.y))) continue;
      const r = p === self ? 8 : 6; g.fillStyle = p === self ? "#fff" : colorOf(p); g.strokeStyle = "#0b1030"; g.lineWidth = 3; g.beginPath(); g.arc(p.x * P, p.y * P, r, 0, 7); g.fill(); g.stroke();
    }
  }

  // ---------------------------------------------------------------- what happens

  event(f: Fx, n: Pick<Now, "state" | "content" | "me" | "view" | "known">): void {
    const { state, content, me, view, known } = n, self = state.players.get(me), R = content.world.main, say = this.say, clan = (t: number) => `${TEAM_NAMES[t]} ${say("clan")}`;
    this.look(content);
    switch (f.k) {
      case "gone": {
        if (f.id !== me) break;
        if (!practising()) this.did.dig = true;
        const from = view.toScreen(f.i % known.w + 0.5, Math.floor(f.i / known.w) + 0.5, 0.9);
        f.got.forEach((much, k) => { if (much) this.send({ ...from }, MATERIALS[k], much, practising() ? this.chips.get(MATERIALS[k])!.root : this.bag.root, k * 0.05); });
        break;
      }
      case "hit": if (f.by === me && f.id !== me) this.count(f.id, f, f.much); break;
      case "bank": {
        if (f.id !== me || !self) break;
        // There is no bag in the small window, so it went to the pile already.
        if (practising()) break;
        this.did.bank = true;
        const from = view.toScreen(self.x, self.y, 1); let w = 0;
        f.got.forEach((much, k) => { for (let j = 0; j < Math.min(5, Math.ceil(much / 4)); j++) this.send({ x: from.x + (Math.random() - 0.5) * 50, y: from.y + (Math.random() - 0.5) * 30 }, MATERIALS[k], 1, this.chips.get(MATERIALS[k])!.root, (w++) * 0.045); });
        break;
      }
      case "load": if (f.id === me) this.did.bank = true; break;
      case "roll": if (f.team === self?.team && self && Math.hypot(self.x - f.x, self.y - f.y) < 1.6) this.did.send = true; break;
      case "unload": {
        if (f.team !== self?.team || practising()) break;
        const from = view.toScreen(f.x, f.y, 0.8); let w = 0;
        f.got.forEach((much, k) => { for (let j = 0; j < Math.min(4, Math.ceil(much / 6)); j++) this.send({ x: from.x + (Math.random() - 0.5) * 50, y: from.y + (Math.random() - 0.5) * 30 }, MATERIALS[k], 1, this.chips.get(MATERIALS[k])!.root, (w++) * 0.045); });
        break;
      }
      case "rob": {
        if (f.team === self?.team) this.at.robbed = this.t;
        if (f.id !== me) break;
        const from = view.toScreen(f.x, f.y, 0.8);
        f.got.forEach((much, k) => { if (much) this.send({ ...from }, MATERIALS[k], much, this.bag.root, k * 0.05); });
        this.kit.call("Cart robbed!", { small: "Bring it home", seconds: 1 });
        break;
      }
      case "no": if (f.id !== me) break; tone("clink", 0.35); this.wheel.no(f.what); this.short(f.what);
        this.refusal = { text: ({ best: "Already at the top level", full: "No room for more bombs", open: "Wall is down", looking: "Already looking", pay: "Gather more materials", forge: "Go to your forge", far: "Move closer", room: "Pick an empty space", track: "Not on the rails", taken: "Somebody is there" })[f.why], until: this.t + 1.6 };
        // Too far away: the arrow shows where the forge is.
        if (f.why === "forge" && this.best) this.offerUntil = this.t + 4; break;
      case "full": if (f.id === me && this.t - this.at.full > 6 && (view.since < -3 || view.since > 3)) { this.at.full = this.t; this.kit.call("Bag full!", { small: state.carts.size ? "Home, or in the cart" : "Bring it home", seconds: 1 }); } break;
      case "ko": this.kit.by(f.id, f.by); if (practising()) { if (f.by === me && !this.beat) { this.beat = true; this.quiet = this.t + 1.7; } } else if (f.by === me && f.id !== me) this.kit.call("Got one!", { color: colorOf(self), seconds: 0.8 }); if (!f.by) this.alone(f.id, known && state.safe < 1 && !isSafe(f.x, f.y, known.w, known.h, state.safe), f.id === me); else if (f.by !== f.id) this.kit.tell(f.by, f.by === me ? "you got" : "got", f.id); else this.kit.tell(f.id, "went boom!"); break;
      case "bought": { const name = goodOf(content, KINDS[f.what], f.level)?.name ?? ""; if (f.id === me) { this.wheel.made(name); this.refusal.until = -1; if (practising()) this.wheel.close(); else this.did.forge = true; this.at.bought = this.t; this.kit.call(name, { small: "Made it!", color: ["#cdd5e6", "#cdd5e6", "#ffb066", "#5cf2d6"][f.level] ?? "#ffc94d", seconds: 1 }); } else this.kit.tell(f.id, `made ${name}`); break; }
      case "alarm": if (f.team === self?.team) { if (this.t - this.at.alarm > 8) again(this.kit.root, "hurt"); this.at.alarm = this.t; } break;
      case "core": this.at.core = this.t; this.kit.call(f.team === self?.team ? say("Your core is gone!") : say("Core down!"), { small: practising() ? "They stay down now" : f.team === self?.team ? `You come back ${R.lastLives} more times` : f.by === self?.team && R.coreLives >= 1 ? `${Math.floor(R.coreLives) === 1 ? "An extra life" : `${Math.floor(R.coreLives)} extra lives`} for your clan in the last stand` : `${clan(f.team)} has few lives left`, color: TEAM_COLORS[f.team], seconds: 2 }); break;
      case "open": this.at.open = this.t; this.wheel.close(); this.kit.call(say("The wall falls!"), { color: "#ffd23f", seconds: 1.7 }); break;
      case "cave": this.at.cave = this.t;
        // The news comes a moment before the number of lives does.
        setTimeout(() => { const n = self ? self.lives + Number(self.alive) : 0; this.kit.call("Last stand!", { small: n > 1 ? `You have ${n} lives` : n ? "This is your last life" : "", color: "#ff5a3c", seconds: 1.8 }); }, 120); break;
      case "crack": { const mine = f.team === self?.team; if (f.left < 1 || practising()) break; this.kit.call(mine ? say("Your core cracks!") : say("Core cracked!"), { small: mine ? `${f.left} of 3 parts left` : f.by === self?.team ? "Your clan heals, and there is loot" : `${clan(f.team)}: ${f.left} of 3 parts left`, color: TEAM_COLORS[f.team], seconds: 1.3 }); break; }
      case "quake": this.kit.call(say("Earthquake!"), { small: "New tunnels", seconds: 1.2 }); break;
      case "vein": this.vein = { i: f.i, until: performance.now() + 12000 }; this.kit.call(say("Gems!"), { small: "Follow the arrow", color: "#5cf2d6", seconds: 1.2 }); break;
      case "peek": if (f.team === self?.team) this.kit.call(say("You see them!"), { seconds: 1 }); break;
    }
  }
  /** Nobody did it: the falling cave, or lava. */
  private alone(id: string, buried: boolean, mine: boolean): void {
    this.kit.tell(id, this.say(buried ? "got buried" : "fell in the lava"));
    if (buried && mine && !practising()) this.kit.call("Buried!", { small: "Stay close to the middle", color: "#ff5a3c", seconds: 1.4 });
  }
  /** What is missing for this shakes in the pile, and stays red as long as the line that says so. */
  private short(n: number): void { this.enough(); this.lackUntil = this.t + 1.6; this.slices?.[n]?.price.forEach((p) => { if (p.short) again(this.chips.get(p.material)!.root, "lack"); }); }
  private enough(): void { this.lackUntil = -1; for (const c of this.chips.values()) c.root.classList.remove("lack"); }
  /** Somebody else's round: forget what was going on. */
  reset(): void { for (const f of [...this.fliers, ...this.dealt]) f.e.remove(); this.fliers = []; this.dealt = []; this.vein = null; this.refusal.until = -1; this.enough(); this.offered = ""; this.quiet = -1; this.beat = false; this.slicesAt = 0; this.cells.clear(); this.wheel.close(); for (const k of Object.keys(this.at) as (keyof typeof this.at)[]) this.at[k] = -99; }
}
