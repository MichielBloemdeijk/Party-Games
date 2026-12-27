import { colorOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { LIT } from "../rules/rocket.ts";
import type { Fx, PartyState, Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Ghost } from "./ghost.ts";
import type { View } from "./view.ts";

const mark = (p: Player) => { const i = el("i"); i.style.background = colorOf(p); return i; };
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** Names, scores, the explanation before a round and the order after it. */
export class Hud {
  private plates = new Map<string, HTMLElement>();
  private keys: Record<string, string> = {};
  private texts: { e: HTMLElement; x: number; y: number; t: number }[] = [];

  constructor(onMenu: () => void) { $("info").append(el("button", { onclick: onMenu }, "Menu (Esc)")); }

  private once(id: string, key: string, build: () => (Node | string)[]): void {
    if (this.keys[id] === key) return;
    this.keys[id] = key;
    $(id).replaceChildren(...build());
  }

  /** The last seconds before the time is up. */
  private hurry = { n: 0, t: 0 };
  /** How long you are a ghost already. */
  private ghost = 0;
  private cursor = new Ghost();

  private feed(line: HTMLElement, ms: number): void {
    const feed = $("feed");
    feed.prepend(line);
    while (feed.children.length > 5) feed.lastChild!.remove();
    setTimeout(() => line.remove(), ms);
  }

  event(f: Fx, state: PartyState, me: string): void {
    if (f.k === "do" && f.what === "hurry") this.hurry = { n: f.n, t: 0.95 };
    if (f.k === "say") {
      const e = el("div", { className: `say ${f.good ? "good" : "bad"}${f.id === me ? " mine" : ""}` }, f.text);
      $("plates").append(e);
      this.texts.push({ e, x: f.x, y: f.y, t: 0 });
    }
    if (f.k === "boo") {
      this.cursor.event(f, state, me);
      if (f.targets.includes(me)) this.feed(el("div", { className: "push" }, state.players.get(f.id)?.name ?? "A ghost", " pushed you!"), 1500);
    }
    if (f.k === "out" && f.left === 0) {
      const p = state.players.get(f.id), by = state.players.get(f.by);
      if (!p) return;
      const line = by ? el("div", {}, by.name, " ▸ ", p.name) : el("div", {}, `${p.name} is out`);
      this.feed(line, 5000);
    }
  }

  update(state: PartyState, content: Content, me: string, view: View, touch: boolean, dt: number): void {
    this.hurry.t -= dt;
    const self = state.players.get(me), mode = content.modes[state.mode], stage = view.stage!, live = state.phase === "playing", left = self?.ghost && self.inGame && live;
    this.ghost = left ? this.ghost + dt : 0;
    const labels: [string, string] = left ? [content.world.main.ghostPush > 0 ? stage.haunt()[0] : "", ""] : self ? stage.buttons(self) : ["", ""];

    // The explanation before the start
    const intro = state.phase === "countdown";
    $("intro").hidden = !intro;
    const how = self ? stage.how(self) : labels;
    if (intro) this.once("intro", [state.mode, touch, how].join(), () => [
      el("h1", {}, mode.name), el("p", {}, mode.about),
      el("div", { className: "how" }, el("span", {}, el("kbd", {}, touch ? "Left thumb" : "WASD"), "Move"), ...how.map((l, i) => l ? el("span", {}, el("kbd", {}, touch ? `Button ${i + 1}` : i ? "Shift / right click" : "Space / click"), l) : "")),
    ]);

    const big = intro ? String(Math.max(1, Math.ceil(state.timer))) : state.phase === "results" ? view.finale.busy ? "" : (self?.place === 1 ? "You win!" : self?.place ? `You are ${nth(self.place)}` : state.winner) : live && state.timer < 0.8 ? "Go!" : this.hurry.t > 0 ? String(this.hurry.n) : left && this.ghost < 3.5 ? "You are a ghost" : "";
    const hint = this.cursor.update(left ? self : undefined, view, dt);
    $("banner").classList.toggle("haunting", !!left && this.hurry.t <= 0);
    $("banner").classList.toggle("aimed", this.cursor.aimed);
    const rocket = live && mode.game === "rocket" && !!self?.alive;
    $("banner").classList.toggle("rocket", rocket);
    $("banner").classList.toggle("steering", rocket && self.tag >= LIT);
    const sub = live ? (left ? hint : stage.status(self)) : "";
    this.once("banner", big + sub, () => [big, el("small", {}, sub)]);

    // The final order
    $("order").hidden = state.phase !== "results" || view.finale.busy;
    const all = [...state.players.values()].filter((p) => p.inGame);
    if (state.phase === "results") {
      const rows = all.filter((p) => p.place).sort((a, b) => a.place - b.place);
      this.once("order", rows.map((p) => [p.place, p.name, p.color].join()).join("|"), () => rows.map((p) => el("div", { className: p === self ? "me" : "" }, el("b", {}, nth(p.place)), mark(p), el("span", {}, p.name))));
    }

    // Everybody's lives or points
    $("scores").hidden = state.phase !== "playing";
    const rows = live ? all.map((p) => ({ p, s: stage.score(p) })).sort((a, b) => b.p.score - a.p.score || b.p.lives - a.p.lives) : [];
    this.once("scores", rows.map(({ p, s }) => [p.name, p.color, p.lives > 0, s].join()).join("|"), () => rows.map(({ p, s }) => el("div", { className: `${p.lives > 0 ? "" : "out"}${p === self ? " me" : ""}` }, mark(p), el("span", {}, p.name), el("span", {}, s))));

    this.once("keys", touch || !live ? "" : labels.join(), () => touch || !live ? [] : labels.flatMap((l, i) => l ? [el("span", {}, el("kbd", {}, i ? "Shift" : "Space"), l)] : []));

    // Names
    for (const [id, e] of this.plates) if (!state.players.has(id)) { e.remove(); this.plates.delete(id); }
    for (const [id, p] of state.players) {
      let e = this.plates.get(id);
      if (!e) { this.plates.set(id, (e = el("div", { className: "plate" }, el("b"), el("span")))); $("plates").append(e); }
      const at = view.spots.get(id);
      e.style.display = at ? "" : "none";
      if (!at) continue;
      e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      const label = live ? stage.plate(p) : "";
      setText(e.firstElementChild!, label);
      if (label) e.style.setProperty("--spot-x", `${at.x.toFixed(1)}px`);
      setText(e.lastElementChild!, id === me && state.phase !== "lobby" ? "" : p.name);
    }
    this.texts = this.texts.filter((x) => {
      x.t += dt;
      if (x.t > 1.3) { x.e.remove(); return false; }
      const [tx, up, ty] = stage.textAt(x.x, x.y), s = view.toScreen(tx, up + x.t * 1.4, ty);
      x.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.5 + x.t * 5)})`;
      x.e.style.opacity = String(Math.min(1, (1.3 - x.t) * 3));
      return true;
    });
    this.labels = labels;
  }
  labels: [string, string] = ["", ""];
}
