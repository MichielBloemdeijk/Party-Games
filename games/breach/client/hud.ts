import { colorOf, TEAM_COLORS } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { CELL, teamOf } from "../cave.ts";
import { offer, pileOf } from "../forge.ts";
import { type BreachState, type Fx, type Player } from "../schema.ts";
import { KINDS, MATERIALS, goodOf, isBuild, isGear, type Build, type Content, type Kind, type Material } from "../spec.ts";
import { SKINS, say as say_, skinOf } from "./skins.ts";
import { Strip } from "./strip.ts";
import type { BreachView, Known } from "./view.ts";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const NAMES: Record<Material, string> = { wood: "wood", stone: "stone", iron: "iron", gem: "gems" };

export class BreachHud {
  /** The words of the skin. */
  private say = (text: string): string => text;
  private help = el("div");
  private key: Record<string, string> = {};
  private plates = new Map<string, { box: HTMLElement; name: HTMLElement; bar: HTMLElement }>();
  private small = $("small") as HTMLCanvasElement;
  private smallAt = 0;
  private pick: (k: Kind) => void;
  /** Takes the place of the big buttons on touch screens, which have no room for them. */
  private strip: Strip;

  constructor(onMenu: () => void, how: Node, pick: (k: Kind) => void) {
    this.pick = pick;
    this.strip = new Strip(pick);
    $("info").append(el("button", { onclick: onMenu }, "Menu (Esc)"), " ", how, this.help);
    // An iPhone has no full screen for pages.
    if (document.fullscreenEnabled) $("info").append(el("button", { className: "full", title: "Full screen", onclick: () => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); } }, "Full screen"));
  }
  private once(id: string, key: unknown, build: () => void): void {
    const k = JSON.stringify(key);
    if (this.key[id] !== k) { this.key[id] = k; build(); }
  }

  /** `known` is the map as your clan knows it. */
  update(state: BreachState, content: Content, me: string, known: Known, view: BreachView, pos: (p: Player) => { x: number; y: number }, building: Build | null, atForge: boolean, sees: (x: number, y: number) => boolean, now: number): void {
    const self = state.players.get(me)!, mode = content.modes[state.mode], R = content.world.main, playing = state.phase === "playing", t = state.timer, teams = Math.floor(mode.teams);
    const skin = skinOf(content), say = (this.say = (text) => say_(skin, text));
    this.once("skin", skin, () => {
      this.help.innerHTML = say("<kbd>WASD</kbd> walk · <kbd>Space</kbd> dash<br><kbd>Left mouse</kbd> dig and fight<br><kbd>Right mouse</kbd> bow · <kbd>Q</kbd> bomb<br><kbd>1-6</kbd> forge · <kbd>7-9</kbd> build");
      this.key = { skin: this.key.skin };
    });
    const wall = mode.prepare - t, cave = wall + mode.fight, left = !playing ? 0 : wall > 0 ? wall : cave > 0 ? cave : 0;
    this.once("clock", [playing, Math.ceil(left), wall > 0, cave > 0], () => $("clock").replaceChildren(!playing ? "" : left ? clock(Math.ceil(left)) : "Run!", el("small", {}, !playing ? "" : say(wall > 0 ? "until the wall falls" : cave > 0 ? "until the cave comes down" : "to the middle"))));
    $("clock").hidden = !playing;
    $("clock").classList.toggle("hurry", playing && left < 15);
    const clans = document.querySelectorAll<HTMLElement>("#top .clan");
    // Two on each side of the clock, or one when there are only two clans.
    $("top").classList.toggle("many", teams > 2);
    (teams > 2 ? [1, 2, 3, 4] : [1, 0, 2, 0]).forEach((team, n) => this.once(`core${n}`, [team, teams, Math.ceil(state.cores[team]), R.coreHealth, state.open, self.team], () => {
      const c = clans[n], bar = el("u"), hidden = team !== self.team && !state.open;
      c.hidden = !team || team > teams;
      if (c.hidden) return;
      c.style.color = TEAM_COLORS[team];
      c.classList.toggle("dead", !(state.cores[team] > 0));
      bar.style.transform = `scaleX(${hidden ? 1 : Math.max(0, state.cores[team] / R.coreHealth)})`;
      c.replaceChildren(team === self.team ? say("Your core") : `${TEAM_NAMES[team]} ${say("core")}`, bar);
    }));

    const alone = self.inGame && !self.alive && playing;
    $("hud").classList.toggle("down", alone);
    const [big, small] = state.phase === "countdown" ? [String(Math.max(1, Math.ceil(t))), "Dig, forge and build. The wall falls soon enough"]
      : state.phase === "results" ? [state.winner, ""]
      : alone ? [state.cores[self.team] > 0 ? `Back in ${Math.max(1, Math.ceil(self.back))}` : "You are a ghost", "Tap a name to send your ghost"]
      : playing && wall > 0 && wall <= 10 ? [String(Math.ceil(wall)), "The wall is about to fall"]
      : playing && cave <= 0 && cave > -4 ? ["Last stand!", "Everybody is back, and all cores are out"] : now < this.newsUntil ? this.news : ["", ""];
    this.once("banner", [big, small], () => $("banner").replaceChildren(state.phase === "results" ? big : say(big), el("small", {}, say(small))));

    const rows = [...state.players.values()].filter((p) => p.inGame).sort((a, b) => a.team - b.team || b.kos - a.kos);
    this.once("scores", [rows.map((p) => [p.name, p.kos, p.team, p.wins, p.alive, p.color, p === self]), teamOf(0)], () => $("scores").replaceChildren(...rows.map((p) => {
      const dot = el("i");
      dot.style.background = colorOf(p);
      return el("div", { className: p.alive ? "" : "out" }, dot, el("span", {}, p.name + (p === self ? " (you)" : "") + " ★".repeat(Math.min(5, p.wins))), el("span", {}, String(p.kos)));
    })));

    const low = self.inGame && state.phase !== "lobby";
    $("small").hidden = !low;
    $("low").hidden = !low || alone;
    if (low && !alone) {
      const pile = pileOf(content, state, self), costs = KINDS.map((k) => offer(content, state, self, k)?.cost);
      this.once("pile", [pile, content.blocks, R.materials], () => $("pile").replaceChildren(el("small", {}, R.materials === "shared" ? say("Clan") : "Yours"), ...MATERIALS.map((m, n) => this.mat(content, m, pile[n], say(NAMES[m])))));
      ($("life").firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, self.hp / R.health).toFixed(3)})`;
      $("life").classList.toggle("low", self.hp < R.health * 0.35);
      setText($("life").lastElementChild!, String(Math.ceil(self.hp)));
      this.strip.update(playing ? { pile, atForge, colors: MATERIALS.map((m) => content.blocks[m].blockColor), words: say(atForge ? "Forge and build" : "Build"), items: KINDS.map((kind, n) => ({ kind, cost: costs[n], on: building === kind, ...this.offered(content, self, kind, costs[n], pile, atForge, state.open) })) } : null);
      this.once("goods", [pile, self.pick, self.sword, self.bow, self.armour, self.bombs, building, atForge, state.open, content.goods, costs], () => $("goods").replaceChildren(...KINDS.flatMap((k, n) => {
        const b = this.good(content, self, k, n, costs[n], pile, building, atForge, state.open);
        return n === 6 ? [el("div", { className: "gap" }), b] : [b];
      })));
    } else this.strip.update(null);

    const seen = new Set<string>();
    for (const [id, p] of state.players) {
      const at = pos(p);
      if (!p.alive || !p.inGame || state.phase === "lobby" || !sees(at.x, at.y)) continue;
      seen.add(id);
      let e = this.plates.get(id);
      if (!e) { const name = el("span"), bar = el("u"), box = el("div", { className: "plate" }, name, el("i", {}, bar)); e = { box, name, bar }; this.plates.set(id, e); $("plates").append(box); }
      const s = view.toScreen(at.x, at.y, 1.35);
      setText(e.name, p.name);
      e.name.style.color = e.bar.style.background = colorOf(p);
      e.bar.style.transform = `scaleX(${Math.max(0, p.hp / R.health).toFixed(3)})`;
      e.box.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, e] of this.plates) if (!seen.has(id)) { e.box.remove(); this.plates.delete(id); }
    if (low && now - this.smallAt > 150) { this.smallAt = now; this.drawSmall(state, content, known, self, sees); }
  }
  private mat(content: Content, m: Material, n: number, word = "", short = false): HTMLElement {
    const i = el("i");
    i.style.background = content.blocks[m].blockColor;
    return el("span", { className: "mat" + (short ? " no" : ""), title: this.say(NAMES[m]) }, i, String(n), ...(word ? [el("span", {}, word)] : []));
  }
  /** The next one to make, or the one you have when there is no better one. */
  private offered(content: Content, self: Player, k: Kind, cost: number[] | undefined, pile: number[], atForge: boolean, open: boolean): { name: string; paid: boolean; can: boolean } {
    const g = goodOf(content, k, isGear(k) ? self[k] + 1 : 1) ?? (isGear(k) ? goodOf(content, k, self[k]) : undefined), paid = !!cost && cost.every((much, i) => pile[i] >= much);
    return { name: g?.name ?? k, paid, can: paid && (isBuild(k) || atForge) && !(k === "peek" && open) };
  }
  private good(content: Content, self: Player, k: Kind, n: number, cost: number[] | undefined, pile: number[], building: Build | null, atForge: boolean, open: boolean): HTMLElement {
    const { name, can } = this.offered(content, self, k, cost, pile, atForge, open);
    const b = el("button", { className: (can ? "" : "no") + (building === k ? " on" : ""), title: !cost ? "The best there is" : isBuild(k) || atForge ? "" : this.say("Go to your forge first") },
      el("kbd", {}, String(n + 1)), el("b", {}, name, k === "bomb" && self.bombs ? ` ×${self.bombs}` : ""),
      ...(cost ? MATERIALS.flatMap((m, i) => (cost[i] ? [this.mat(content, m, cost[i], "", pile[i] < cost[i])] : [])) : ["✓ best"]));
    b.onclick = () => { b.blur(); this.pick(k); };
    return b;
  }
  private drawSmall(state: BreachState, content: Content, known: Known, self: Player, sees: (x: number, y: number) => boolean): void {
    const { w, h, cells } = known, P = 4, c = this.small, g = c.getContext("2d")!;
    if (c.width !== w * P) { c.width = w * P; c.height = h * P; }
    const level = content.levels[state.level] ?? Object.values(content.levels)[0], look = SKINS[skinOf(content)].colors, map = look.map;
    const colors: Record<number, string> = { [CELL.FLOOR]: map.floor, [CELL.DIRT]: map.rock ?? level.floorColor, [CELL.STONE]: map.stone ?? content.blocks.stone.blockColor, [CELL.WOOD]: content.blocks.wood.blockColor, [CELL.IRON]: map.iron ?? content.blocks.iron.blockColor, [CELL.GEM]: content.blocks.gem.blockColor, [CELL.CHEST]: content.blocks.chest.blockColor, [CELL.WALL]: map.wall, [CELL.BEDROCK]: look.bedrock, [CELL.UNKNOWN]: look.unknown, [CELL.HAZARD]: SKINS[skinOf(content)].hazard.map };
    cells.forEach((k, i) => { g.fillStyle = teamOf(k) ? TEAM_COLORS[teamOf(k)] : colors[k]; g.fillRect(i % w * P, Math.floor(i / w) * P, P, P); });
    this.mark(g, w, P);
    if (state.safe < 1) { g.strokeStyle = "#ff4b30"; g.lineWidth = 2; g.strokeRect(w * P / 2 * (1 - state.safe), h * P / 2 * (1 - state.safe), w * P * state.safe, h * P * state.safe); }
    for (const p of state.players.values()) {
      if (!p.alive || !p.inGame || (p.team !== self.team && !sees(p.x, p.y))) continue;
      g.fillStyle = "#000"; g.fillRect(p.x * P - 4, p.y * P - 4, 8, 8);
      g.fillStyle = p === self ? "#fff" : colorOf(p); g.fillRect(p.x * P - 3, p.y * P - 3, 6, 6);
    }
  }

  private news = ["", ""];
  private newsUntil = 0;
  announce(big: string, small: string): void { this.news = [big, small]; this.newsUntil = performance.now() + 4000; }
  /** Where a vein just appeared, for the small map. */
  vein: { i: number; until: number } | null = null;
  private mark(g: CanvasRenderingContext2D, w: number, P: number): void {
    const v = this.vein, now = performance.now();
    if (!v || now > v.until) return;
    g.strokeStyle = "#fff"; g.lineWidth = 3;
    g.beginPath(); g.arc((v.i % w + 0.5) * P, (Math.floor(v.i / w) + 0.5) * P, 8 + now / 60 % 14, 0, 7); g.stroke();
  }
  float(view: BreachView, x: number, y: number, text: string, color: string): void {
    const at = view.toScreen(x, y, 1), e = el("div", { className: "float" }, text), from = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
    e.style.color = color;
    $("plates").append(e);
    e.animate([{ transform: from, opacity: 1 }, { transform: `${from} translateY(-44px)`, opacity: 0 }], { duration: 1000, easing: "ease-out" }).onfinish = () => e.remove();
  }
  private add(...parts: (string | Node)[]): void {
    const line = el("div", {}, ...parts);
    $("feed").append(line);
    while ($("feed").children.length > 6) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 6000);
  }
  event(f: Fx, state: BreachState, content: Content): void {
    const name = (id: string) => { const p = state.players.get(id), b = el("b", {}, p?.name ?? this.say("The cave")); b.style.color = colorOf(p); return b; };
    const clan = (t: number) => { const b = el("b", {}, `${TEAM_NAMES[t]} ${this.say("clan")}`); b.style.color = TEAM_COLORS[t]; return b; };
    if (f.k === "ko") this.add(name(f.by), f.by === f.id ? " blew themselves up" : " took down ", ...(f.by === f.id ? [] : [name(f.id)]));
    if (f.k === "core") this.add(this.say("The core of the "), clan(f.team), " is gone. No more coming back!");
    if (f.k === "alarm") this.add(this.say("The core of the "), clan(f.team), " is under attack");
    if (f.k === "bought") this.add(name(f.id), ` made: ${goodOf(content, KINDS[f.what], f.level)?.name ?? "something"}${isGear(KINDS[f.what]) && content.world.main.gear === "shared" ? ", for everybody" : ""}`);
  }
}
