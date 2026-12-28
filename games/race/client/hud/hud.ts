import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { el, setText } from "../../../../core/client/dom.ts";
import { head, nth } from "../../../../core/client/game-bits.ts";
import { GameHud, type Card, type Someone } from "../../../../core/client/game-hud.ts";
import type { HelpPart } from "../../../../core/client/help.ts";
import { stageOf } from "../../drive.ts";
import { ITEMS, type Item } from "../../items.ts";
import type { Fx, Player, RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import { SPARKS } from "../cars/index.ts";
import type { Seen } from "../seen.ts";
import type { View } from "../view.ts";
import type { Key } from "./controls.ts";
import { MiniMap } from "./map.ts";

/** What the speed on the screen is, for one metre per second. A little more than real, because that is more fun. */
const SHOWN = 6.4;
export const clockOf = (t: number): string => `${t >= 60 ? `${Math.floor(t / 60)}:` : ""}${(t % 60).toFixed(2).padStart(t >= 60 ? 5 : 1, "0")}`;
const gapOf = (t: number): string => `+${t.toFixed(t < 10 ? 1 : 0)}`;
const ICONS: Record<Item, string> = {
  juice: '<path d="M7 5h10l1.500 4v11a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3V9zM14 0l3 1-1.500 4h-3z"/><path fill="#fff" d="M13 9l-5 7h3l-1 5 5-7h-3z"/>', cone: '<path d="M10 1h4l6 18h3v4H1v-4h3z"/><path fill="#fff" d="M8.700 7h6.600l1 3H7.700zM6.700 13h10.600l1 3H5.700z"/>',
  toy: '<path d="M2 11l4-6h9l4 6h3v7H1v-7zM8 7l-2 4h5V7zm5 0v4h4l-2-4z"/><circle cx="6.500" cy="19" r="3.500"/><circle cx="17.500" cy="19" r="3.500"/><path d="M16 1h3v4h-3z"/>', bag: '<path d="M12 1a11 11 0 0 1 0 22 11 11 0 0 1 0-22z" opacity=".55"/><path d="M12 5a7 7 0 0 1 7 7h-3a4 4 0 0 0-4-4z" fill="#fff"/>',
  safety: '<path d="M1 12l4-1 4-5h7l4 5 3 1v7H1zM10 8l-2 3h4V8zm4 0v3h3l-2-3z"/><circle cx="6.500" cy="19" r="3"/><circle cx="17.500" cy="19" r="3"/><path d="M8 2h8v3H8z" fill="#ffd23d"/>',
};
const icon = (i: string) => { const e = el("i"); e.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[i as Item] ?? ""}</svg>`; return e; };

export function rulesText(content: Content, state: RaceState, touch: boolean): HelpPart[] {
  const m = content.modes[state.mode], items = m?.items && content.items.main.on;
  const rules: HelpPart = ["How to play", [
    `${state.races > 1 ? `${state.races} races, with points for every place. Most points wins.` : `${state.laps} laps. First over the line wins.`} The gas goes by itself.`,
    "Hold <b>Drift</b> while you steer into a corner. The longer and tighter you drift, the better the sparks: blue, orange, pink. Let go for a push and for battery.",
    "Your <b>battery</b> also fills when you brake late, and when you drive right behind somebody. <b>Boost</b> spends it.",
    "Close behind somebody on a straight with green lines? Your <b>wing</b> opens and you are faster.",
    "Drive over the pink arrows next to the road for <b>Surge</b>: you lose a moment, but your boost is stronger and cheaper for a while.",
    ...(items ? ["Yellow boxes hold an item. Whoever is behind gets better ones."] : []),
    "Press Boost the moment the lights go out. Too early costs you.",
  ]];
  return touch ? [["Controls", ["Left thumb: steer. Pull it down to brake.", "Buttons on the right: drift, boost and item."]], rules]
    : [rules, ["Controls", ["<kbd>A</kbd> <kbd>D</kbd> or arrows: steer. <kbd>S</kbd> brake.", "<kbd>Space</kbd> drift. <kbd>Shift</kbd> boost. <kbd>E</kbd> or click: item.", "<kbd>H</kbd> this window, <kbd>Esc</kbd> menu."]]];
}

export class Hud {
  readonly kit: GameHud;
  private place = el("b"); private of = el("span"); private lap = el("div", { className: "race-lap" }); private speed = el("b"); private bar = el("i"); private battery = el("div", { className: "race-battery" }, this.bar, el("span"));
  private item = el("div", { className: "race-slot" }); private tower = el("div", { className: "race-tower" }); private lamps = el("div", { className: "race-lights" }, ...[0, 1, 2, 3, 4].map(() => el("i"))); private note = el("div", { className: "race-note" }); private table = el("div", { className: "race-table" });
  private map = new MiniMap(); private root = el("div", { className: "race-hud" }, el("div", { className: "race-place" }, this.place, this.of), this.lap, this.map.root, this.tower, this.item, el("div", { className: "race-dash" }, el("div", { className: "race-speed" }, this.speed, el("span", {}, "km/h")), this.battery), this.lamps, this.note, this.table);
  private rows = new Map<string, { row: HTMLElement; n: HTMLElement; gap: HTMLElement; key: string }>(); private slot = ""; private people: Someone[] = []; private heads = new Map<string, { x: number; y: number }>(); private flash = 0; private words = ""; private spin = 0; private tableKey = "";
  private card: Card = { name: "Whoosh", icon: '<path d="M1 14l6-2 4-5h6l3 5 3 2v4H1z"/><circle cx="6.500" cy="18.500" r="3.200"/><circle cx="17.500" cy="18.500" r="3.200"/>', goal: "Get there first!", tip: "Drift to fill your battery.", about: "", colors: ["#7a3df0", "#2a1a66", "#4dffc3"] };

  constructor(onMenu: () => void, buttons: Record<"drift" | "boost" | "item", HTMLElement>) {
    this.kit = new GameHud({ menu: onMenu }); this.kit.root.prepend(this.root);
    this.kit.dress(buttons.drift, "Drift", "turn"); this.kit.dress(buttons.boost, "Boost", "launch"); this.kit.dress(buttons.item, "Item", "star");
  }
  say(text: string, seconds = 1.6): void { this.words = text; this.flash = seconds; }

  update(o: { state: RaceState; content: Content; me: string; view: View; list: readonly Seen[]; own: Pick<Player, "power" | "spark" | "boosting" | "surge" | "drift">; touch: boolean; down: (k: Key) => boolean; dt: number }): void {
    const { state: s, content, me, view, list, own, dt } = o, self = s.players.get(me)!, playing = s.phase === "playing", waiting = playing && (s.stage === "intro" || s.stage === "lights"), racing = playing && !waiting && s.stage !== "table";
    this.people.length = 0; this.heads.clear();
    for (const [id, p] of s.players) if (p.inGame) this.people.push({ id, name: p.name, color: colorOf(p), skin: skinOf(content, p), points: p.kos, place: s.phase === "results" ? p.place : undefined });
    for (const q of list) { const at = view.toScreen(q.x, q.y, q.z + 1.9); if (!at.behind && (q.mine || Math.hypot(q.x - (view.camera.position.x), q.y - view.camera.position.z) < 75)) this.heads.set(q.id, at); }
    if (!waiting && racing) this.heads.delete(me);
    // The numbers of the kit would run at the same time as the lights, so it stops at the number that takes the card away.
    const first = waiting && s.race === 0 && content.modes[s.mode]?.countdown > 0;
    this.card.name = content.levels[s.level]?.name ?? "Whoosh"; this.card.about = `${s.races > 1 ? `${s.races} races. ` : ""}Most points wins.`;
    this.kit.update({
      phase: first ? "countdown" : s.phase, timer: first ? 3 : Math.max(s.timer, s.phase === "countdown" ? 3 : 0), me, touch: o.touch, card: this.card, people: this.people, heads: this.heads, own: true, clock: null,
      actions: [{ label: "Boost", key: "Shift", how: "Boost on the straights", sign: "launch", ready: own.power / 100, down: o.down("boost") }, { label: "Drift", key: "Space", how: "Drift for sparks", sign: "turn", down: o.down("drift") }, { label: "Item", key: "E", how: "Use what you found", sign: "star", ready: self.item && !self.roll ? 1 : 0, down: o.down("item") }],
      winner: s.winner.split(" wins")[0], verb: s.races > 1 ? "the Grand Prix" : "the race",
    }, dt);

    this.root.classList.toggle("on", playing || (s.phase === "countdown" && s.lights > 0)); this.root.classList.toggle("racing", racing); this.root.classList.toggle("tabled", playing && s.stage === "table");
    if (racing || waiting) {
      const count = this.people.length; setText(this.place, String(self.place || count)); setText(this.of, `${nth(self.place || count).replace(/\d+/, "")} / ${count}`);
      setText(this.lap, self.time ? "Finished" : `Lap ${self.lap}/${s.laps}`); setText(this.speed, String(Math.round((list.find((q) => q.mine)?.speed ?? 0) * SHOWN)));
      this.map.draw(view.track, list); this.towers(s, me);
    }
    this.bar.style.width = `${own.power.toFixed(1)}%`; const stage = stageOf(content.drive.main, own.spark); this.battery.style.setProperty("--spark", own.drift && stage ? SPARKS[stage] : "transparent"); this.battery.classList.toggle("boosting", own.boosting); this.battery.classList.toggle("surge", own.surge > 0); this.battery.classList.toggle("low", own.power < 8);
    this.spin += dt; const rolling = self.roll > 0, show = rolling ? Object.keys(ITEMS)[Math.floor(this.spin * 14) % 5] : self.item;
    if (show !== this.slot) { this.slot = show; this.item.replaceChildren(...(show ? [icon(show), el("span", {}, rolling ? "" : ITEMS[show as Item]?.name ?? "")] : [])); this.item.dataset.item = show; }
    this.item.classList.toggle("rolling", rolling); this.item.classList.toggle("got", !!self.item && !rolling);
    const on = s.phase === "countdown" ? s.lights : waiting ? s.lights : 0, green = s.stage === "race" && s.clock < 1.2 && playing; this.lamps.classList.toggle("on", on > 0 || green || (waiting && s.stage === "lights")); this.lamps.classList.toggle("go", green); [...this.lamps.children].forEach((l, i) => l.classList.toggle("lit", on > i));
    this.flash -= dt; const line = this.flash > 0 ? this.words : s.stage === "intro" && playing ? `Race ${s.race + 1} of ${s.races}: ${content.levels[s.track]?.name}` : racing && s.stage === "flag" && !self.time ? `${Math.ceil(s.left)} seconds left` : racing && self.wing ? "Wing open" : racing && self.draft > 0.45 ? "Slipstream" : "";
    setText(this.note, line); this.note.classList.toggle("on", !!line);
    if (playing && s.stage === "table") this.points(s, content);
  }

  private towers(s: RaceState, me: string): void {
    for (const [id, r] of this.rows) if (!s.players.get(id)?.inGame) { r.row.remove(); this.rows.delete(id); }
    for (const p of this.people) {
      const q = s.players.get(p.id)!, key = p.name + p.color + JSON.stringify(p.skin); let r = this.rows.get(p.id);
      if (r?.key !== key) { r?.row.remove(); const n = el("b"), gap = el("em"), row = el("div", { className: p.id === me ? "mine" : "" }, n, head(p), el("span", {}, p.name), gap); row.style.setProperty("--c", p.color); this.tower.append(row); this.rows.set(p.id, (r = { row, n, gap, key })); }
      setText(r.n, String(q.place)); setText(r.gap, q.time ? (q.place === 1 ? clockOf(q.time) : gapOf(q.gap)) : q.place === 1 ? "Leader" : gapOf(q.gap)); r.row.style.setProperty("--n", String(q.place - 1));
    }
    this.tower.style.setProperty("--count", String(this.people.length));
  }
  private points(s: RaceState, content: Content): void {
    const list = this.people.map((p) => ({ p, q: s.players.get(p.id)! })).sort((a, b) => b.q.kos - a.q.kos || a.q.place - b.q.place), key = `${s.race}|${list.map(({ p, q }) => p.id + q.kos).join()}`;
    if (key === this.tableKey) return; this.tableKey = key;
    this.table.replaceChildren(el("h2", {}, s.races > 1 ? `After race ${s.race + 1} of ${s.races}` : content.levels[s.track]?.name ?? ""), ...list.map(({ p, q }, i) => { const r = el("div", {}, el("b", {}, String(i + 1)), head(p), el("span", {}, p.name), el("em", {}, `+${q.got}`), el("strong", {}, String(q.kos))); r.style.setProperty("--c", p.color); return r; }));
  }

  event(f: Fx, s: RaceState, me: string): void {
    const name = (id: string) => s.players.get(id)?.name ?? "";
    if (f.k === "go" && s.race > 0) this.kit.call("Go!", { seconds: 0.8, color: "#35ff6e" });
    if (f.k === "points" || !("id" in f)) return;
    if (f.k === "start" && f.id === me) this.kit.call(f.t < 0 ? "Too early!" : f.t < 0.22 ? "Perfect start!" : "Good start!", { small: f.t > 0 ? `${f.t.toFixed(2)} seconds` : "", color: f.t < 0 ? "#ff5a4f" : "#4dffc3", seconds: 1.1 });
    if (f.k === "surge" && f.id === me) this.kit.call("Surge!", { small: "Stronger boost", color: "#ff5cf0", seconds: 1 });
    if (f.k === "lap" && f.id === me && f.n < s.laps) this.say(`${clockOf(f.t)}${f.best === 2 ? ", fastest lap!" : f.best ? ", your best" : ""}`, 2.4);
    if (f.k === "last") this.kit.call("Last lap!", { seconds: 1.1, color: "#ffd23d" });
    if (f.k === "finish" && f.id === me) this.kit.call(f.n === 1 ? "You win!" : `${nth(f.n)}!`, { small: clockOf(f.t), seconds: 2.4, color: "#ffd23d" });
    if (f.k === "hit") { if (f.id === me) this.say(`${name(f.by) || "Something"} got you`, 1.2); else if (f.by === me) this.kit.tell(me, `hit ${name(f.id)}`, f.id); }
    if (f.k === "saved" && f.id === me) this.say("Airbag!", 1);
    if (f.k === "safety") { if (f.id === me) this.kit.call("Safety Car!", { small: `Sent by ${name(f.by)}`, color: "#ffb020", seconds: 1.6 }); else this.kit.tell(f.by, "sent the Safety Car to", f.id); }
  }
}
