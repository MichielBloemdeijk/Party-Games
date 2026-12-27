import { LAND, LAND_NAMES, PLANETS, systemName } from "../map.ts";
import { BIT, BUILD, BUILDABLES, budget, costOf, defence, freePlanets, isShip, isStorm, powered, shielded, shipDef, systemYield, type Buildable, type Improvement, type World } from "../rules.ts";
import type { FlareState, Fx } from "../schema.ts";
import { el } from "../../../core/client/dom.ts";

const $ = (id: string) => document.getElementById(id)!;
const DIRS = ["right", "lower right", "lower left", "left", "upper left", "upper right"];
const NAMES: Record<Improvement, string> = { mine: "Mining world", shield: "Shield world", fort: "Fortress world", gate: "Hypergate" }, ICONS: Record<Improvement, string> = { mine: "◆", shield: "◎", fort: "⬢", gate: "❂" };
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

export interface HudActions { menu(): void; choose(what: Buildable, note: string): void; undo(): void; end(): void; find(id: string): void; next(): void; overview(): void }
/** What you are doing. `energy` is what your plan leaves. */
export interface You { owner: number; planning: boolean; locked: boolean; energy: number; canUndo: boolean; chosen: Buildable | null; fresh: number }

export class FlareHud {
  private keys: Record<string, string> = {};
  private act: HudActions;
  constructor(act: HudActions) {
    this.act = act;
    const key = (k: string) => el("span", { className: "key" }, ` (${k})`);
    $("info").append(el("button", { onclick: act.menu }, "Menu", key("Esc")), el("button", { onclick: () => this.toggleHelp() }, "How to play", key("H")), el("button", { className: "finger", onclick: act.overview }, "Whole galaxy"));
    const list = (...items: string[]) => el("ul", {}, ...items.map((t) => el("li", {}, t)));
    $("help").append(el("h2", {}, "How to play"),
      list("Every hexagon is a star system. Fleets, supplies and protection only travel along the hyperspace lanes between them.",
        "Systems connected to your Capital earn energy each round. Fleets, shields and gates cost upkeep.",
        "Click or tap a fleet, then a marked system. Fleets cross your own space and can enter one new system.",
        "Fly two fleets together to join them, to at most strength 4.",
        "Each planet has room for one improvement. Mining worlds earn energy, and each one makes the next more expensive. They need a lane to your Capital or to another mining world. Shield and fortress worlds protect their own system and the ones around it.",
        "Capture a Capital and that empire loses all its energy. Its Capital moves to a random system. An empire without two connected systems is out.",
        "Hypergates are expensive, but fleets fly from your gate to any other gate in one step. Whoever captures a gate can use the network too, so protect them."),
      el("h2", {}, "Everybody moves at once"),
      list("You plan in secret. When everybody is done, all plans happen at the same moment, so being fast does not help.",
        "Several fleets enter the same system: the strongest gets it. Equal ones go back and both lose 1 strength.",
        "A fleet protects its own system and the ones linked to it. You need more strength than that, counted after everybody has moved. A Dreadnought breaks through anything.",
        "A fleet that has to go back is lost if its own system was taken meanwhile."),
      el("h2", {}, "Watch out"),
      list("If your energy runs out, you lose all your fleets. Strong ones cost much more upkeep than weak ones.",
        "Fleets without a connection to your Capital lose 1 strength each round.",
        "Storms make a system worthless, and spread to empty systems. Fly a fleet in to clear one, for a little energy. Wrecks turn into storms after a round.",
        "In the mode Black Hole Flares, the black hole flares in the marked direction. Fleets there lose 1 strength unless a shield or fortress world covers them. Afterwards those systems earn extra for a round.",
        "After the final round only the largest empire survives."),
      el("p", { className: "finger" }, "Drag to move the view, and pinch to zoom. Tap a system to see what is there. Tap an empty place to cancel."),
      el("p", { className: "key" }, "Drag to move the view, scroll or pinch to zoom, C whole galaxy. 1 to 8 build, Z undo, Space next fleet, Enter done, V another look, right mouse button or X cancel."),
      el("button", { className: "close", onclick: () => this.toggleHelp() }, "Got it"));
  }
  toggleHelp(on = $("help").hidden): void { $("help").hidden = !on; }

  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const k = JSON.stringify(key);
    if (this.keys[id] === k) return;
    this.keys[id] = k;
    $(id).replaceChildren(...build());
  }

  update(s: FlareState, w: World, you: You, color: (o: number) => string): void {
    const mode = w.content.modes[s.mode], playing = s.phase === "playing", together = !!mode?.together, me = you.owner, self = me ? s.players.get(s.seats[me - 1]) : undefined, now = s.players.get(s.seats[s.turn]);
    const waiting = [...s.seats].map((id) => s.players.get(id)).filter((p) => p?.alive && !p.locked).map((p) => p!.name);
    const title = s.phase === "results" ? s.winner : s.phase === "countdown" ? String(Math.max(1, Math.ceil(s.timer))) : you.planning ? "Plan your round" : !together ? `${now?.name ?? "…"} is planning`
      : !waiting.length ? "Here we go" : `Waiting for ${waiting.length > 2 ? `${waiting.length} others` : waiting.join(" and ")}`;
    const last = Math.round(mode?.finalRound ?? 0), final = last > 0 && s.round >= last;
    const flare = final ? "Final round: only the largest empire survives" : !s.flareIn ? "" : s.flareIn === 1 ? `Flare after this round: ${DIRS[s.flareDir]}` : `Flare in ${s.flareIn} rounds: ${DIRS[s.flareDir]}`;
    const clock = playing && mode?.turnTime ? `${s.clock}s` : "", lead = together ? me : s.turn + 1;
    this.part("turn", [title, flare, clock, s.round, lead, last], () => {
      const b = el("b", {}, title);
      if (playing && lead) b.style.color = color(lead);
      return [b, el("span", {}, [`Round ${s.round}${last ? ` of ${last}` : ""}`, clock].filter(Boolean).join(" · ")), el("small", { className: s.flareIn === 1 || final ? "soon" : "" }, flare)];
    });
    $("turn").classList.toggle("mine", you.planning);
    $("turn").classList.toggle("hurry", you.planning && !!mode?.turnTime && s.clock <= 10);

    const rows = [...s.seats].map((id, n) => ({ id, n, p: s.players.get(id) })).filter((r) => r.p);
    this.part("scores", rows.map((r) => [r.p!.name, r.p!.kos, r.p!.alive, r.p!.locked, !together && r.n === s.turn, color(r.n + 1)]), () => rows.map(({ id, n, p }) => {
      const dot = el("i"), row = el("button", { className: [p!.alive ? "" : "out", !together && n === s.turn ? "now" : "", n === me - 1 ? "me" : ""].join(" "), title: "Show this empire", onclick: () => this.act.find(id) }, dot, el("span", {}, p!.name), el("span", { className: "ok" }, p!.alive && p!.locked ? "✓" : ""), el("span", {}, p!.alive ? `${p!.kos}%` : "fallen"));
      dot.style.background = color(n + 1);
      return row;
    }));

    $("bar").hidden = !self?.alive || s.phase === "lobby";
    if (!self?.alive) return;
    const active = you.planning, money = budget(w, me, powered(w, me)), costs = BUILDABLES.map((b) => costOf(w, me, b)), left = you.energy + money.net;
    this.part("bar", [active, you, money, costs, together, w.content.ships], () => {
      const wallet = el("div", { className: "wallet" + (left < 0 ? " low" : "") }, el("b", {}, `${you.energy}`), el("span", {}, `${signed(money.net)} next round`), el("small", {}, left < 0 ? "You will lose all your fleets!" : `${money.income} earned, ${money.upkeep} upkeep`));
      const r = w.content.world.main;
      const area = r.shieldReach > 1 ? `your systems up to ${r.shieldReach} lanes away` : "linked systems";
      const items = BUILDABLES.map((b, i) => {
        const strength = isShip(b) ? Number(b[4]) : 0, def = strength ? shipDef(w.content, strength) : null;
        const note = def ? `Strength ${strength}, range ${def.range}, upkeep ${def.upkeep}` : b === "mine" ? `Earns ${r.mineYield} per round. Needs a lane to your Capital or another mining world` : b === "shield" ? `Protects ${area} with ${r.shieldDefence} against fleets, upkeep ${r.shieldUpkeep}` : b === "fort" ? `Protects ${area} with ${r.fortDefence}, upkeep ${r.fortUpkeep}. Can replace a shield world` : `Fleets jump to any other gate, also those of enemies, and they to yours. Supplies jump between your own. Upkeep ${r.gateUpkeep}`;
        return el("button", { className: "item" + (b === you.chosen ? " on" : ""), disabled: !active || you.energy < costs[i], title: `${note} (${i + 1})`, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); this.act.choose(b, note); } },
          el("em", {}, strength ? "▲".repeat(strength) : ICONS[b as Improvement]), el("b", {}, def?.name ?? NAMES[b as Improvement]), el("span", {}, String(costs[i])));
      });
      const button = (label: string, className: string, disabled: boolean, go: () => void) => el("button", { className, disabled, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); go(); } }, label);
      return [wallet, el("div", { className: "items" }, ...items), el("div", { className: "acts" }, button("Next fleet", "finger", !active || !you.fresh, this.act.next), button("Undo", "", !active || !you.canUndo, this.act.undo),
        you.locked ? button("Change plan", "", !playing, this.act.end) : button(active && you.fresh ? `Done (${you.fresh} left)` : "Done", "end" + (active && !you.fresh ? " on" : ""), !active, this.act.end))];
    });
  }

  /** What is in the system under the mouse. */
  tip(s: FlareState, w: World, i: number, x: number, y: number): void {
    const box = $("tip");
    box.hidden = i < 0;
    if (i < 0) return;
    const b = w.board, o = b.owner[i], power = powered(w, o), p = o ? s.players.get(s.seats[o - 1]) : undefined, land = b.land[i], n = PLANETS[land], free = freePlanets(b, i);
    const lines = [p ? `Belongs to ${p.name}` : "Unclaimed", `${LAND_NAMES[land]}, ${n} ${n === 1 ? "planet" : "planets"}${free < n ? ` (${free} free)` : ""}`, b.ship[i] ? `${shipDef(w.content, b.ship[i]).name}, strength ${b.ship[i]}` : "",
      [b.build[i] & BUILD.CORE ? "Capital" : "", ...(Object.keys(BIT) as Improvement[]).map((k) => (b.build[i] & BIT[k] ? NAMES[k] : ""))].filter(Boolean).join(", "), isStorm(b.wreck[i]) ? `Storm: earns nothing. ${w.content.world.main.stormReward} energy for clearing it` : b.wreck[i] ? "Wreck: becomes a storm after this round" : "", land === LAND.NEBULA ? "Easier to defend" : "",
      o && !power.has(i) ? "Cut off from its Capital" : `${systemYield(w, i)} energy per round`, o ? `Protection ${defence(w, i, power)}${s.flareIn && shielded(w, i, power) ? ", safe from flares" : ""}` : ""].filter(Boolean);
    this.part("tip", [i, lines], () => [el("b", {}, systemName(i)), ...lines.map((l) => el("div", {}, l))]);
    box.style.left = `${Math.min(innerWidth - 230, x + 18)}px`;
    // Not over the buttons, and not under a finger.
    const space = $("bar").hidden ? innerHeight : $("bar").getBoundingClientRect().top, h = box.offsetHeight;
    box.style.top = `${y + 18 + h < space && !document.body.classList.contains("touch") ? y + 18 : Math.max(8, Math.min(space, y - 18) - h)}px`;
  }

  event(f: Fx, s: FlareState): void {
    const text = f.k === "fall" ? `${s.players.get(f.by)?.name ?? "Somebody"} captured the Capital of ${s.players.get(f.id)?.name ?? "an empire"}${f.out ? ", which is now gone" : ""}` : f.k === "broke" ? `${s.players.get(f.id)?.name ?? "Somebody"} ran out of energy and lost all fleets` : f.k === "flare" ? "The black hole flares!" : f.k === "clash" ? `Clash at ${systemName(f.at)}` : f.k === "end" ? "The black hole swallows the galaxy" : "";
    if (!text) return;
    const line = el("div", {}, text);
    $("feed").append(line);
    while ($("feed").children.length > 5) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 5000);
  }
}
