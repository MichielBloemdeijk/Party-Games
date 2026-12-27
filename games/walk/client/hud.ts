import { colorOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { offer, LABEL, type Offer } from "../acts.ts";
import { TITLE, choices, finish, spot, within } from "../road.ts";
import { CAR, FAN, type Fx, type Player, type WalkState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { View } from "./view.ts";

const mark = (p: Player) => { const i = el("i"); i.style.background = colorOf(p); return i; };
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const svg = (path: string, cls: string) => { const s = el("span", { className: `ico ${cls}` }); s.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg>`; return s; };
const ICON = {
  heart: () => svg('<path d="M12 21C4 15 2 11 2 7.500A5.200 5.200 0 0 1 12 5.500 5.200 5.200 0 0 1 22 7.500C22 11 20 15 12 21z"/>', "heart"),
  card: () => svg('<rect x="5" y="2" width="14" height="20" rx="2.500"/>', "card"),
  snake: () => svg('<path d="M20 5c0 2-1.500 3-4 3H9a2 2 0 0 0 0 4h6a5 5 0 0 1 0 10H4v-3h11a2 2 0 0 0 0-4H9A5 5 0 0 1 9 5h5c0-2 1.500-3 3.500-3S20 3.500 20 5z"/>', "snake"),
  w: () => svg('<path d="M9 1h6v4l2 4v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-4z"/>', "water"),
  f: () => svg('<path d="M2 11C2 6 6 4 12 4s10 2 10 7zM2 13h20v2H2zM3 17h18v1a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/>', "food"),
};
export const HELP = (touch: boolean): [string, string[]][] => [
  ["Walk home", ["You missed the last bus with room for everybody. It drives behind you, and it never gets tired.", "Is the bus at your heels? Then you get a <b>warning</b> and a push. With your third warning you have to get on.", "The last one who still walks <b>wins</b>. Are there more of you at the end? Then it is a race to the snack bar."]],
  ["Walking", [touch ? "<b>Left thumb</b>: up is faster, down is slower, and left and right is steering. Let go and you stroll along by yourself, a bit slower than the bus." : "<b>WASD or arrows</b>: up is faster, down is slower. Let go and you stroll along by yourself, a bit slower than the bus.", "Tired legs sway. Do you lean over? <b>Step to that side</b>, where the arrow points.", `Press <b>${touch ? "Step" : "Space or click"}</b> when the ring reaches your feet. Every good step in a row makes walking cheaper.`, "Close to others walking costs half as much. All alone in front it costs the most."]],
  ["Each other", [`<b>${touch ? "Arm in arm" : "E or middle click"}</b>: the strong one pulls the tired one along, and you share what you drink. But when one falls, so may the other.`, "Help somebody up, pull or carry them, or push the piano: that is a <b>heart</b>. With a heart the driver looks away once.", `<b>${touch ? "Push" : "Shift or right click"}</b>: give somebody a push. Arm in arm it is a trip, and that always works. What was in their pockets is on the road then.`, "But everybody sees it. You lose a heart, and for a while nobody takes your arm."]],
  ["On the bus", ["Then you come back as a crow. Drop a bottle for a friend, or a peel for somebody else.", "Change into a car that drives by, or into a fan next to the road with a high five and a garden hose.", "At a bus stop, whoever did the most from the bus may get off and walk again."]],
];

/** Everything on the screen that is not the world. */
export class Hud {
  private plates = new Map<string, { e: HTMLElement; key: string }>();
  private keys: Record<string, string> = {};
  private talk = new Map<string, { e: HTMLElement; t: number }>();
  private news = { t: 0 };
  labels: [string, string, string] = ["", "", ""];
  offer: Offer | null = null;

  constructor(onMenu: () => void, help: HTMLElement) { $("info").append(el("button", { onclick: onMenu }, "Menu"), help); }

  private once(id: string, key: string, build: () => (Node | string)[]): void {
    if (this.keys[id] === key) return;
    this.keys[id] = key;
    $(id).replaceChildren(...build());
  }
  private feed(...what: (Node | string)[]): void {
    const line = el("div", {}, ...what);
    $("feed").prepend(line);
    while ($("feed").children.length > 4) $("feed").lastChild!.remove();
    setTimeout(() => line.remove(), 6000);
  }

  event(f: Fx, state: WalkState): void {
    const name = (id: string) => state.players.get(id)?.name ?? "Somebody";
    if (f.k === "news") { $("news").replaceChildren(el("b", {}, f.text), el("small", {}, f.sub)); $("news").className = f.good ? "" : "bad"; this.news.t = 3.6; }
    if (f.k === "say") { const old = this.talk.get(f.id); old?.e.remove(); const e = el("div", { className: "talk" }, f.text); $("plates").append(e); this.talk.set(f.id, { e, t: 2.6 }); }
    if (f.k === "card") this.feed(ICON.card(), `${name(f.id)} has ${f.n} ${f.n > 1 ? "warnings" : "warning"}`);
    if (f.k === "out") this.feed(`${name(f.id)} is on the bus`);
    if (f.k === "spared") this.feed(ICON.heart(), `The driver looked away for ${name(f.id)}`);
    if (f.k === "betray") this.feed(ICON.snake(), `${name(f.id)} did that to ${name(f.to)}`);
    if (f.k === "do" && f.what === "up") this.feed(ICON.heart(), `${name(f.id)} helped ${name(f.to)} up`);
  }

  update(state: WalkState, content: Content, me: string, view: View, touch: boolean, own: { legs: number; groove: number } | null, dt: number): void {
    const self = state.players.get(me), W = content.world.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], live = state.phase === "playing", walking = !!self?.inGame && self.alive, out = !!self?.inGame && !self.alive && self.form > 0;
    const o = (this.offer = self?.inGame ? offer(state, me, self, W) : null);
    this.labels = o && live ? [LABEL[o.a] ?? "", LABEL[o.b] ?? "", LABEL[o.c] ?? ""] : ["", "", ""];

    $("intro").hidden = state.phase !== "countdown";
    if (state.phase === "countdown") this.once("intro", [state.mode, touch].join(), () => [
      el("h1", {}, mode.name), el("p", {}, `Stay in front of the bus. ${mode.warnings} warnings and you have to get on.`),
      el("div", { className: "how" }, ...([[touch ? "Left thumb" : "WASD", "Walk"], [touch ? "Step" : "Space", "When the ring reaches your feet"], [touch ? "Push" : "Shift", touch ? "Somebody has to be last" : "Push"], [touch ? "Arm in arm" : "E", touch ? "Pull each other along" : "Arm in arm"]] as const).map(([k, l]) => el("span", {}, el("kbd", {}, k), l))),
    ]);

    // ---- the middle of the screen
    const here = self ? spot(state.route, W, self.x) : null, gap = self ? self.x - state.bus : 99;
    const big = state.phase === "countdown" ? String(Math.max(1, Math.ceil(state.timer))) : state.phase === "results" ? (self?.place === 1 ? "You win!" : self?.place ? `You are ${nth(self.place)}` : state.winner) : live && state.timer < 0.9 ? "Walk!" : "";
    let sub = "";
    if (live && walking) {
      const p = self!;
      if (p.by) sub = `${state.players.get(p.by)?.name} carries you`;
      else if (gap < 6 && p.safe <= 0) sub = "The bus is behind you!";
      else if (within(here!, "fork", W)) { const l = [...state.players.values()].filter((q) => q.inGame && q.alive), n = l.filter((q) => q.y < 0).length, [a, b] = choices(content.levels[state.level] ?? Object.values(content.levels)[0], state.seed, here!.part); sub = `${TITLE[a][0]} ${n}  ·  ${l.length - n} ${TITLE[b][0]}`; }
      else if (state.gust) sub = state.gust < 0 ? "Wind from the right!" : "Wind from the left!";
      else if (here!.kind === "piano" && [...state.things.values()].some((t) => t.kind === "piano" && t.n > 0 && t.n < 3)) sub = "The piano needs more people";
      else if (p.legs < 14) sub = "Your legs are gone";
      else if (within(here!, "stop", W)) sub = "Stand still to rest";
    } else if (live && out) sub = self!.form === CAR ? "You drive a car. Honk when you are behind somebody" : self!.form === FAN ? "Wait for them, with a high five or the hose" : "You are a crow. Help them, or don't";
    this.once("banner", big + "|" + sub, () => [big, el("small", { className: gap < 6 && walking ? "danger" : "" }, sub)]);
    this.news.t -= dt;
    $("news").style.opacity = live && !big ? String(Math.min(1, Math.max(0, this.news.t * 2))) : "0";

    // ---- the road as a line: the bus, everybody, and what is next
    $("line").hidden = !live;
    if (live) this.drawLine(state, content, me);

    // ---- your own legs, warnings, hearts and pockets
    $("self").hidden = !live || !walking;
    if (live && walking && own) {
      const p = self!, legs = Math.ceil(own.legs / 2) * 2;
      this.once("self", [legs, p.cards, p.hearts, p.bag, own.groove, Math.ceil(p.snake) > 0, mode.warnings].join(), () => {
        const bar = el("div", { className: `legs${legs < 25 ? " low" : legs < 50 ? " mid" : ""}` }, el("i"), el("b", {}, "Legs"));
        (bar.firstElementChild as HTMLElement).style.width = `${legs}%`;
        const pips = el("div", { className: "pips" }, ...Array.from({ length: 5 }, (_, i) => el("i", { className: i < own.groove ? "on" : "" })));
        const cards = Array.from({ length: mode.warnings }, (_, i) => { const c = ICON.card(); if (i >= p.cards) c.classList.add("empty"); return c; });
        return [bar, pips, el("div", { className: "own" }, ...cards, ...Array.from({ length: p.hearts }, () => ICON.heart()), ...(p.snake > 0 ? [ICON.snake()] : []), el("span", { className: "gap" }), ...[...p.bag].map((b) => ICON[b as "w" | "f"]()))];
      });
    }
    this.once("keys", touch || !live ? "" : this.labels.join(), () => (touch || !live ? [] : this.labels.flatMap((l, i) => l ? [el("span", {}, el("kbd", {}, ["Space", "Shift", "E"][i]), l)] : [])));

    // ---- the final order
    $("order").hidden = state.phase !== "results";
    if (state.phase === "results") {
      const rows = [...state.players.values()].filter((p) => p.inGame && p.place).sort((a, b) => a.place - b.place);
      this.once("order", rows.map((p) => [p.place, p.name, p.color].join()).join("|"), () => rows.map((p) => el("div", { className: p === self ? "me" : "" }, el("b", {}, nth(p.place)), mark(p), el("span", {}, p.name), el("em", {}, `${p.kos} m`))));
    }

    // ---- names
    for (const [id, e] of this.plates) if (!state.players.has(id)) { e.e.remove(); this.plates.delete(id); }
    for (const [id, p] of state.players) {
      let e = this.plates.get(id);
      if (!e) { this.plates.set(id, (e = { e: el("div", { className: "plate" }), key: "" })); $("plates").append(e.e); }
      const at = view.spots.get(id);
      e.e.style.display = at ? "" : "none";
      if (at) {
        e.e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
        const legs = p.legs < 25 ? 2 : p.legs < 50 ? 1 : 0, key = [p.name, p.cards, p.hearts, p.snake > 0, p.bag, legs, p.alive, live, id === me, o?.aTo === id || o?.cTo === id].join();
        if (key !== e.key) {
          e.key = key;
          const tags = live && p.alive ? [...Array.from({ length: p.cards }, () => ICON.card()), ...Array.from({ length: p.hearts }, () => ICON.heart()), ...(p.snake > 0 ? [ICON.snake()] : []), ...[...p.bag].map((b) => ICON[b as "w" | "f"]())] : [];
          const pin = el("i", { className: "pin" }); pin.style.borderTopColor = colorOf(p);
          e.e.className = `plate legs${legs}${p.alive ? "" : " away"}`;
          e.e.replaceChildren(id === me && live ? pin : el("span", {}, p.name), el("div", { className: "tags" }, ...(id === me ? [] : tags)));
        }
      }
      const talk = this.talk.get(id);
      if (talk) { talk.t -= dt; talk.e.style.display = at ? "" : "none"; if (at) talk.e.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y - 26).toFixed(1)}px) translate(-50%, -100%)`; if (talk.t <= 0) { talk.e.remove(); this.talk.delete(id); } }
    }
    for (const [id, t] of this.talk) if (!state.players.has(id)) { t.e.remove(); this.talk.delete(id); }
  }

  /** Who is how far, from the bus on the left to the first one on the right. Below it the parts of the road. */
  private dots = new Map<string, HTMLElement>();
  private drawLine(state: WalkState, content: Content, me: string): void {
    const box = $("line"), W = content.world.main, mode = content.modes[state.mode], up = [...state.players].filter(([, p]) => p.inGame && p.alive), front = Math.max(state.bus + 26, ...up.map(([, p]) => p.x)), end = finish(state.route, W, mode);
    if (!box.firstChild) box.append(el("div", { className: "track" }, el("b", { className: "bus" })), el("div", { className: "way" }, el("i"), el("span")));
    const track = box.firstElementChild!, way = box.lastElementChild!;
    for (const [id, d] of this.dots) if (!up.some(([i]) => i === id)) { d.remove(); this.dots.delete(id); }
    for (const [id, p] of up) {
      let d = this.dots.get(id);
      if (!d) { this.dots.set(id, (d = el("i"))); track.append(d); }
      d.style.background = colorOf(p); d.className = id === me ? "me" : "";
      d.style.left = `${(8 + ((p.x - state.bus) / (front - state.bus)) * 89).toFixed(1)}%`;
    }
    const done = Math.min(1, Math.max(0, front / end));
    (way.firstElementChild as HTMLElement).style.width = `${(done * 100).toFixed(1)}%`;
    setText(way.lastElementChild!, `${Math.max(0, Math.round((end - (state.players.get(me)?.alive ? state.players.get(me)!.x : front)) / 10) * 10)} m · ${up.length} walking`);
  }
}
