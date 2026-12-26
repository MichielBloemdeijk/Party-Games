import { el } from "../../client/hud.ts";
import { LAND } from "../map.ts";
import { BUILDABLES, budget, costOf, defence, powered, sectorYield, shielded, shipDef, type Buildable, type World } from "../rules.ts";
import type { FlareState, Fx } from "../schema.ts";

const $ = (id: string) => document.getElementById(id)!;
const DIRS = ["right", "lower right", "lower left", "left", "upper left", "upper right"];
const NAMES: Record<string, string> = { extractor: "Extractor", shield: "Shield", gate: "Jumpgate" };
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

export interface HudActions { menu(): void; choose(what: Buildable): void; undo(): void; end(): void; find(id: string): void }

export class FlareHud {
  private keys: Record<string, string> = {};
  private act: HudActions;
  constructor(act: HudActions) {
    this.act = act;
    $("info").append(el("button", { onclick: act.menu }, "Menu (Esc)"), el("button", { onclick: () => this.toggleHelp() }, "How to play (H)"));
    $("help").append(el("h2", {}, "How to play"), el("ul", {},
      ...["Every sector connected to your Core earns energy each turn. Ships, shields and gates cost upkeep.",
        "Click a ship, then a marked sector. Ships cross your own space and can take one sector beyond it.",
        "A ship protects its own sector and the ones around it. You need a stronger ship to break through. A Dreadnought breaks through anything.",
        "Fly two ships together to join them: strengths add up, to at most 4.",
        "Sectors cut off from the Core earn nothing, and ships there lose 1 strength per turn. The same happens to all your ships when your energy runs out.",
        "Capture a Core and that whole empire collapses.",
        "The star erupts in the marked direction. Ships there lose 1 strength unless a powered shield is next to them. After that, those sectors earn extra for a round.",
        "Ships fly between any two of your jumpgates, and gates carry power to each other.",
        "Fly over wrecks to salvage energy."].map((t) => el("li", {}, t))),
      el("p", {}, "Drag to move the view, scroll or pinch to zoom. 1 to 7 build, Z undo, Enter end turn, Space next ship, right mouse button or X cancel."),
      el("button", { onclick: () => this.toggleHelp() }, "Got it"));
  }
  toggleHelp(on = $("help").hidden): void { $("help").hidden = !on; }

  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const k = JSON.stringify(key);
    if (this.keys[id] === k) return;
    this.keys[id] = k;
    $(id).replaceChildren(...build());
  }

  update(s: FlareState, w: World, me: number, color: (o: number) => string, chosen: Buildable | null, fresh: number): void {
    const now = s.players.get(s.seats[s.turn]), mine = me > 0 && s.turn === me - 1, self = me ? s.players.get(s.seats[me - 1]) : undefined, playing = s.phase === "playing", mode = w.content.modes[s.mode];
    const title = s.phase === "results" ? s.winner : s.phase === "countdown" ? String(Math.max(1, Math.ceil(s.timer))) : mine ? "Your turn" : `${now?.name ?? "…"} is moving`;
    const flare = !s.flareIn ? "" : s.flareIn === 1 ? `Flare at the end of this round: ${DIRS[s.flareDir]}` : `Flare in ${s.flareIn} rounds: ${DIRS[s.flareDir]}`;
    const clock = playing && mode?.turnTime && now && !now.bot ? `${s.clock}s` : "";
    this.part("turn", [title, flare, clock, s.round, s.turn], () => {
      const b = el("b", {}, title);
      if (playing) b.style.color = color(s.turn + 1);
      return [b, el("span", {}, [`Round ${s.round}`, clock].filter(Boolean).join(" · ")), el("small", { className: s.flareIn === 1 ? "soon" : "" }, flare)];
    });
    $("turn").classList.toggle("mine", mine && playing);
    $("turn").classList.toggle("hurry", mine && playing && !!mode?.turnTime && s.clock <= 10);

    const rows = [...s.seats].map((id, n) => ({ id, n, p: s.players.get(id) })).filter((r) => r.p);
    this.part("scores", rows.map((r) => [r.p!.name, r.p!.kos, r.p!.alive, r.p!.energy, r.n === s.turn, color(r.n + 1), r.p!.bot]), () => rows.map(({ id, n, p }) => {
      const dot = el("i"), row = el("button", { className: [p!.alive ? "" : "out", n === s.turn ? "now" : "", n === me - 1 ? "me" : ""].join(" "), title: "Show this empire", onclick: () => this.act.find(id) }, dot, el("span", {}, p!.name), el("span", {}, p!.alive ? `${p!.kos}%` : "fallen"));
      dot.style.background = color(n + 1);
      return row;
    }));

    const active = mine && playing && !!self?.alive;
    $("bar").hidden = !self?.alive || s.phase === "lobby";
    if (!self?.alive) return;
    const power = powered(w, me), money = budget(w, me, power), costs = BUILDABLES.map((b) => costOf(w, me, b));
    this.part("bar", [active, self.energy, money, costs, chosen, s.canUndo, fresh, w.content.ships], () => {
      const wallet = el("div", { className: "wallet" + (self.energy + money.net < 0 ? " low" : "") }, el("b", {}, `${self.energy}`), el("span", {}, `${signed(money.net)} per turn`), el("small", {}, self.energy + money.net < 0 ? "Not enough for upkeep!" : `${money.income} earned, ${money.upkeep} upkeep`));
      const items = BUILDABLES.map((b, i) => {
        const strength = b.startsWith("ship") ? Number(b[4]) : 0, def = strength ? shipDef(w.content, strength) : null, r = w.content.world.main;
        const note = def ? `Strength ${strength}, range ${def.range}, upkeep ${def.upkeep}` : b === "extractor" ? `Earns ${r.extractorYield} per turn` : b === "shield" ? `Protects the sectors around it with ${r.shieldDefence} and stops flares, upkeep ${r.shieldUpkeep}` : `Ships fly between your gates, upkeep ${r.gateUpkeep}`;
        return el("button", { className: "item" + (b === chosen ? " on" : ""), disabled: !active || self.energy < costs[i], title: `${note} (${i + 1})`, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); this.act.choose(b); } },
          el("em", {}, strength ? "▲".repeat(strength) : b === "extractor" ? "◆" : b === "shield" ? "◎" : "❂"), el("b", {}, def?.name ?? NAMES[b]), el("span", {}, String(costs[i])));
      });
      const button = (label: string, className: string, disabled: boolean, go: () => void) => el("button", { className, disabled, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); go(); } }, label);
      return [wallet, el("div", { className: "items" }, ...items), el("div", { className: "acts" }, button("Undo", "", !active || !s.canUndo, this.act.undo), button(active && fresh ? `End turn (${fresh} left)` : "End turn", "end" + (active && !fresh ? " on" : ""), !active, this.act.end))];
    });
  }

  /** What is in the sector under the mouse. */
  tip(s: FlareState, w: World, i: number, x: number, y: number): void {
    const box = $("tip");
    box.hidden = i < 0;
    if (i < 0) return;
    const o = s.owners[i], power = powered(w, o), p = o ? s.players.get(s.seats[o - 1]) : undefined, land = s.land[i];
    const lines = [s.ships[i] ? `${shipDef(w.content, s.ships[i]).name}, strength ${s.ships[i]}` : "", s.builds[i] ? ["", "Core", "Extractor", "Shield", "Jumpgate"][s.builds[i]] : "", s.wrecks[i] ? `Wreck: ${w.content.world.main.salvage} energy to salvage` : "",
      land === LAND.ASTEROIDS ? "Asteroids: no energy, easier to defend" : land === LAND.NEBULA ? "Nebula: rich in energy" : "",
      o && !power.has(i) ? "Cut off from its Core" : `${sectorYield(w, i)} energy per turn`, o ? `Protection ${defence(w, i, power)}${shielded(w, i, power) ? ", safe from flares" : ""}` : ""].filter(Boolean);
    this.part("tip", [p?.name, lines], () => [el("b", {}, p?.name ?? "Unclaimed"), ...lines.map((l) => el("div", {}, l))]);
    box.style.left = `${Math.min(innerWidth - 230, x + 18)}px`;
    box.style.top = `${Math.min(innerHeight - 150, y + 18)}px`;
  }

  event(f: Fx, s: FlareState): void {
    const text = f.k === "fall" ? `${s.players.get(f.by)?.name ?? "Somebody"} captured the Core of ${s.players.get(f.id)?.name ?? "an empire"}` : f.k === "flare" ? "The star erupts!" : "";
    if (!text) return;
    const line = el("div", {}, text);
    $("feed").append(line);
    setTimeout(() => line.remove(), 6000);
  }
}
