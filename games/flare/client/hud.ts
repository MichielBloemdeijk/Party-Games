import { LAND, LAND_NAMES, PLANETS, systemName } from "../map.ts";
import { BIT, BUILD, BUILDABLES, budget, costOf, defence, freePlanets, isShip, isStorm, powered, shielded, shipDef, systemYield, type Buildable, type Improvement, type World } from "../rules.ts";
import type { FlareState, Fx } from "../schema.ts";
import type { Kind } from "../spec.ts";
import { el } from "../../../core/client/dom.ts";
import { Help, type HelpPart } from "../../../core/client/help.ts";

const $ = (id: string) => document.getElementById(id)!;
const DIRS = ["right", "lower right", "lower left", "left", "upper left", "upper right"];
const NAMES: Record<Improvement, string> = { mine: "Mining world", shield: "Shield world", fort: "Fortress world", gate: "Hypergate" }, ICONS: Record<Improvement, string> = { mine: "◆", shield: "◎", fort: "⬢", gate: "❂" };
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

export interface HudActions { menu(): void; choose(what: Buildable, note: string): void; undo(): void; end(): void; find(id: string): void; next(): void; overview(): void; wonder(): void }
/** What you are doing. `energy` is what your plan leaves. */
export interface You { owner: number; planning: boolean; locked: boolean; energy: number; canUndo: boolean; chosen: Buildable | null; fresh: number }

/** What a campaign shows in other places than the other modes. */
export interface Campaigning {
  head: { title: string; sub: string; small: string; hurry: boolean }; planning: boolean; goods: { purse: Record<Kind, number>; yields: Record<Kind, number>; science: boolean };
  score(seat: number): string; note(seat: number): string;
  wonder: { cost: Record<Kind, number>; can: boolean; on: boolean } | null;
}

export const HELP: HelpPart[] = [
  ["How to play", [
    "Every hexagon is a star system. Fleets, supplies and protection only travel along the hyperspace lanes between them.",
    "Systems connected to your Capital earn energy each round. Fleets, shields and gates cost upkeep.",
    "Click or tap a fleet, then a marked system. Fleets cross your own space and can enter one new system.",
    "Fly two fleets together to join them, to at most strength 4.",
    "Each planet has room for one improvement. Mining worlds earn energy, and each one makes the next more expensive. They need a lane to your Capital or to another mining world. Shield and fortress worlds protect their own system and the ones around it.",
    "Capture a Capital and that empire loses all its energy. Its Capital moves to a random system. An empire without two connected systems is out.",
    "Hypergates are expensive, but fleets fly from your gate to any other gate in one step. Whoever captures a gate can use the network too, so protect them.",
  ]],
  ["Everybody moves at once", [
    "You plan in secret. When everybody is done, all plans happen at the same moment, so being fast does not help.",
    "Several fleets enter the same system: the strongest gets it. Equal ones go back and both lose 1 strength.",
    "A fleet protects its own system and the ones linked to it. You need more strength than that, counted after everybody has moved. A Dreadnought breaks through anything.",
    "A fleet that has to go back is lost if its own system was taken meanwhile.",
  ]],
  ["Watch out", [
    "If your energy runs out, you lose all your fleets. Strong ones cost much more upkeep than weak ones.",
    "Fleets without a connection to your Capital lose 1 strength each round.",
    "Storms make a system worthless, and spread to empty systems. Fly a fleet in to clear one, for a little energy. Wrecks turn into storms after a round.",
    "In the mode Black Hole Flares, the black hole flares in the marked direction. Fleets there lose 1 strength unless a shield or fortress world covers them. Afterwards those systems earn extra for a round.",
    "After the final round only the largest empire survives.",
  ]],
  ["Controls", [
    `<span class="finger">Drag to move the view, and pinch to zoom. Tap a system to see what is there. Tap an empty place to cancel.</span><span class="key">Drag to move the view, scroll or pinch to zoom, C whole galaxy. 1 to 8 build, Z undo, Space next fleet, Enter done, V another look, right mouse button or X cancel.</span>`,
  ]],
];

export class FlareHud {
  private keys: Record<string, string> = {};
  private act: HudActions;
  private help = new Help("flare");
  constructor(act: HudActions) {
    this.act = act;
    $("info").append(el("button", { onclick: act.menu }, "Menu", el("span", { className: "key" }, " (Esc)")), this.help.button(), el("button", { className: "finger", onclick: act.overview }, "Whole galaxy"));
    this.help.set(HELP);
  }
  explain(parts: HelpPart[]): void { this.help.set(parts); }

  private part(id: string, key: unknown, build: () => (Node | string)[]): void {
    const k = JSON.stringify(key);
    if (this.keys[id] === k) return;
    this.keys[id] = k;
    $(id).replaceChildren(...build());
  }

  update(s: FlareState, w: World, you: You, color: (o: number) => string, camp?: Campaigning): void {
    const mode = w.content.modes[s.mode], playing = s.phase === "playing", together = !!mode?.together, me = you.owner, self = me ? s.players.get(s.seats[me - 1]) : undefined, now = s.players.get(s.seats[s.turn]);
    const waiting = [...s.seats].map((id) => s.players.get(id)).filter((p) => p?.alive && !p.locked).map((p) => p!.name);
    const title = s.phase === "results" ? s.winner : s.phase === "countdown" ? String(Math.max(1, Math.ceil(s.timer))) : you.planning ? "Plan your round" : !together ? `${now?.name ?? "…"} is planning`
      : !waiting.length ? "Here we go" : `Waiting for ${waiting.length > 2 ? `${waiting.length} others` : waiting.join(" and ")}`;
    const last = Math.round(mode?.finalRound ?? 0), final = last > 0 && s.round >= last;
    const flare = final ? "Final round: only the largest empire survives" : !s.flareIn ? "" : s.flareIn === 1 ? `Flare after this round: ${DIRS[s.flareDir]}` : `Flare in ${s.flareIn} rounds: ${DIRS[s.flareDir]}`;
    const clock = playing && mode?.turnTime ? `${s.clock}s` : "", lead = together ? me : s.turn + 1;
    if (camp) this.campaignTurn(s, camp, title, flare, you);
    else this.part("turn", [title, flare, clock, s.round, lead, last], () => {
      const b = el("b", {}, title);
      if (playing && lead) b.style.color = color(lead);
      return [b, el("span", {}, [`Round ${s.round}${last ? ` of ${last}` : ""}`, clock].filter(Boolean).join(" · ")), el("small", { className: s.flareIn === 1 || final ? "soon" : "" }, flare)];
    });
    $("turn").classList.toggle("mine", you.planning);
    $("turn").classList.toggle("hurry", !!camp?.head.hurry || you.planning && !!mode?.turnTime && s.clock <= 10);

    const rows = [...s.seats].map((id, n) => ({ id, n, p: s.players.get(id) })).filter((r) => r.p);
    this.part("scores", rows.map((r) => [r.p!.name, r.p!.kos, r.p!.alive, r.p!.locked, !together && r.n === s.turn, color(r.n + 1), camp?.score(r.n), camp?.note(r.n), camp?.planning]), () => rows.map(({ id, n, p }) => {
      const dot = el("i"), row = el("button", { className: [p!.alive ? "" : "out", !together && n === s.turn ? "now" : "", n === me - 1 ? "me" : ""].join(" "), title: "Show this empire", onclick: () => this.act.find(id) }, dot, el("span", {}, p!.name), el("span", { className: "ok" }, camp?.note(n) || (p!.alive && p!.locked && (!camp || camp.planning) ? "✓" : "")), el("span", {}, camp ? camp.score(n) : p!.alive ? `${p!.kos}%` : "fallen"));
      dot.style.background = color(n + 1);
      return row;
    }));

    $("bar").hidden = !self?.alive || s.phase === "lobby" || (!!camp && !camp.planning);
    if (!self?.alive) return;
    const active = you.planning, money = budget(w, me, powered(w, me)), costs = BUILDABLES.map((b) => costOf(w, me, b)), left = you.energy + money.net;
    this.part("bar", [active, you, money, costs, together, w.content.ships, camp?.goods, camp?.wonder], () => {
      const goods = camp?.goods, amount = (icon: string, k: Kind) => el("div", {}, icon, el("b", {}, String(goods!.purse[k])), el("small", {}, signed(goods!.yields[k])));
      const wallet = goods ? el("div", { className: "wallet goods" + (left < 0 ? " low" : ""), title: `${money.income} energy earned, ${money.upkeep} upkeep` }, amount("⚡", "energy"), amount("💎", "minerals"), ...(goods.science ? [amount("🧪", "science")] : []), ...(left < 0 ? [el("small", { className: "bad" }, "You will lose all fleets!")] : [])) : el("div", { className: "wallet" + (left < 0 ? " low" : "") }, el("b", {}, `${you.energy}`), el("span", {}, `${signed(money.net)} next round`), el("small", {}, left < 0 ? "You will lose all your fleets!" : `${money.income} earned, ${money.upkeep} upkeep`));
      const r = w.content.world.main;
      const area = r.shieldReach > 1 ? `your systems up to ${r.shieldReach} lanes away` : "linked systems";
      const items = BUILDABLES.map((b, i) => {
        const strength = isShip(b) ? Number(b[4]) : 0, def = strength ? shipDef(w.content, strength) : null;
        const note = def ? `Strength ${strength}, range ${def.range}, upkeep ${def.upkeep}` : b === "mine" ? camp ? "Gives more of what its star gives. Needs a lane to your Capital or another mining world" : `Earns ${r.mineYield} per round. Needs a lane to your Capital or another mining world` : b === "shield" ? `Protects ${area} with ${r.shieldDefence} against fleets, upkeep ${r.shieldUpkeep}` : b === "fort" ? `Protects ${area} with ${r.fortDefence}, upkeep ${r.fortUpkeep}. Can replace a shield world` : `Fleets jump to any other gate, also those of enemies, and they to yours. Supplies jump between your own. Upkeep ${r.gateUpkeep}`;
        return el("button", { className: "item" + (b === you.chosen ? " on" : ""), disabled: !active || (camp && !strength ? camp.goods.purse.minerals : you.energy) < costs[i], title: `${note} (${i + 1})`, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); this.act.choose(b, note); } },
          el("em", {}, strength ? "▲".repeat(strength) : ICONS[b as Improvement]), el("b", {}, def?.name ?? NAMES[b as Improvement]), el("span", {}, camp ? `${costs[i]}${strength ? "⚡" : "💎"}` : String(costs[i])));
      });
      if (camp?.wonder) { const x = camp.wonder; items.push(el("button", { className: "item" + (x.on ? " on" : ""), disabled: !active || !x.can, title: "One part of a wonder. Every part gives stars after each chapter, to whoever has that system", onclick: (e) => { (e.currentTarget as HTMLElement).blur(); this.act.wonder(); } }, el("em", {}, "♛"), el("b", {}, "Wonder"), el("span", { className: "small" }, `${x.cost.energy}⚡${x.cost.minerals}💎${x.cost.science}🧪`))); }
      const button = (label: string, className: string, disabled: boolean, go: () => void) => el("button", { className, disabled, onclick: (e) => { (e.currentTarget as HTMLElement).blur(); go(); } }, label);
      return [wallet, el("div", { className: "items" }, ...items), el("div", { className: "acts" }, button("Next fleet", "finger", !active || !you.fresh, this.act.next), button("Undo", "", !active || !you.canUndo, this.act.undo),
        you.locked ? button("Change plan", "", !playing, this.act.end) : button(active && you.fresh ? `Done (${you.fresh} left)` : "Done", "end" + (active && !you.fresh ? " on" : ""), !active, this.act.end))];
    });
  }

  /** On a big screen while nobody plays. */
  idle(text: string): void { this.part("turn", ["idle", text], () => [el("b", {}, "Flare"), el("span", {}, text)]); }
  private campaignTurn(s: FlareState, camp: Campaigning, plan: string, flare: string, you: You): void {
    const { title, sub, small } = camp.head, text = s.phase === "playing" ? title || plan : plan, clock = s.phase === "playing" && camp.planning ? `${s.clock}s` : "", soon = camp.planning && !!flare;
    this.part("turn", [text, sub, small, clock, flare, soon, s.flareIn === 1, you.planning], () => [el("b", {}, text), el("span", {}, [small, clock].filter(Boolean).join(" · ")), el("small", { className: soon && s.flareIn === 1 ? "soon" : "" }, soon ? flare : sub)]);
  }

  /** What is in the system under the mouse. `more` is what a campaign adds. */
  tip(s: FlareState, w: World, i: number, x: number, y: number, more: string[] = []): void {
    const box = $("tip");
    box.hidden = i < 0;
    if (i < 0) return;
    const b = w.board, o = b.owner[i], power = powered(w, o), p = o ? s.players.get(s.seats[o - 1]) : undefined, land = b.land[i], n = PLANETS[land], free = freePlanets(b, i);
    const lines = [p ? `Belongs to ${p.name}` : "Unclaimed", `${LAND_NAMES[land]}, ${n} ${n === 1 ? "planet" : "planets"}${free < n ? ` (${free} free)` : ""}`, b.ship[i] ? `${shipDef(w.content, b.ship[i]).name}, strength ${b.ship[i]}` : "",
      [b.build[i] & BUILD.CORE ? "Capital" : "", ...(Object.keys(BIT) as Improvement[]).map((k) => (b.build[i] & BIT[k] ? NAMES[k] : ""))].filter(Boolean).join(", "), isStorm(b.wreck[i]) ? `Storm: earns nothing. ${w.content.world.main.stormReward} energy for clearing it` : b.wreck[i] ? "Wreck: becomes a storm after this round" : "", land === LAND.NEBULA ? "Easier to defend" : "",
      o && !power.has(i) ? "Cut off from its Capital" : `${systemYield(w, i)} energy per round`, o ? `Protection ${defence(w, i, power)}${s.flareIn && shielded(w, i, power) ? ", safe from flares" : ""}` : "", ...more].filter(Boolean);
    this.part("tip", [i, lines], () => [el("b", {}, systemName(i)), ...lines.map((l) => el("div", {}, l))]);
    box.style.left = `${Math.min(innerWidth - 230, x + 18)}px`;
    // Not over the buttons, and not under a finger.
    const space = $("bar").hidden ? innerHeight : $("bar").getBoundingClientRect().top, h = box.offsetHeight;
    box.style.top = `${y + 18 + h < space && !document.body.classList.contains("touch") ? y + 18 : Math.max(8, Math.min(space, y - 18) - h)}px`;
  }

  event(f: Fx, s: FlareState): void {
    const text = f.k === "fall" ? `${s.players.get(f.by)?.name ?? "Somebody"} captured the Capital of ${s.players.get(f.id)?.name ?? "an empire"}${f.out ? ", which is now gone" : ""}` : f.k === "broke" ? `${s.players.get(f.id)?.name ?? "Somebody"} ran out of energy and lost all fleets` : f.k === "flare" ? "The black hole flares!" : f.k === "end" ? "The black hole swallows the galaxy" : "";
    if (f.k === "clash") return this.clash(systemName(f.at));
    this.say(text);
  }
  /** Many fleets can meet in one round, and that is one line. */
  private clash(at: string): void {
    const last = $("feed").lastElementChild as HTMLElement | null, names = last?.dataset.clash ? [...last.dataset.clash.split(","), at] : [at];
    if (names.length < 2) this.say(`Clash at ${at}`);
    const line = $("feed").lastElementChild as HTMLElement, more = names.length - 3;
    line.dataset.clash = names.join();
    line.textContent = `Clash at ${names.length < 2 ? at : more > 0 ? `${names.slice(0, 3).join(", ")} and ${more} more` : `${names.slice(0, -1).join(", ")} and ${at}`}`;
  }
  say(text: string): void {
    if (!text) return;
    const line = el("div", {}, text);
    $("feed").append(line);
    while ($("feed").children.length > 5) $("feed").firstChild!.remove();
    setTimeout(() => line.remove(), 5000);
  }
}
