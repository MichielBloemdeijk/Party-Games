import { TEAM_COLORS, colorOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import type { Ground } from "../ground.ts";
import { doorAt } from "../ground.ts";
import { DOOR } from "../place.ts";
import { FLY, type Fx, type HeistState, type Player } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Three } from "./controls.ts";
import type { View } from "./view.ts";

const mark = (color: string) => { const i = el("i"); i.style.background = color; return i; };
const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
export const money = (n: number) => `$${Math.round(n)}k`;
const time = (s: number) => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
const CREWS = ["", "Red", "Blue", "Green", "Yellow"];
const DOES: Record<string, string> = { grab: "Grab", drop: "Let go", give: "Give", free: "Free", sit: "Get in", pull: "Pull out", out: "Get out", steal: "Steal", open: "Pick lock", phone: "Call guards", fuse: "Lights out", wriggle: "Wriggle", cling: "Hold on", cone: "Throw" };
const ENDS: Record<string, string> = { seat: "in a seat", bumper: "on the bumper", left: "left behind" };

/** What the buttons do for this person right now. An empty text hides the button. */
export function labelsOf(p: Player, state: HeistState, content: Content): Three<string> {
  if (state.phase !== "playing" || state.stage === "tally" || state.stage === "plan") return ["", "", ""];
  if (p.cuffs > 0) return ["Wriggle", "", ""];
  const big = (content.loot[state.loot.get(p.hold)?.kind ?? ""]?.people ?? 1) > 1;
  return [DOES[p.can] ?? "", p.bumper ? "" : p.seat ? "Kick" : p.hold ? (big ? "Heave" : "Throw") : "Dash", p.bumper ? "" : p.seat ? "Honk" : "Whistle"];
}

/** The clock, the crews, names, what things are worth, and the order after it. */
export class Hud {
  labels: Three<string> = ["", "", ""];
  private plates = new Map<string, HTMLElement>();
  private keys: Record<string, string> = {};
  private texts: { e: HTMLElement; x: number; y: number; t: number; n: number }[] = [];
  private tags: HTMLElement[] = [];
  private news = { text: "", left: 0 };

  constructor(onMenu: () => void, help: HTMLElement) { $("info").append(el("button", { onclick: onMenu }, "Menu (Esc)"), " ", help); }

  private once(id: string, key: string, build: () => (Node | string)[]): void {
    if (this.keys[id] === key) return;
    this.keys[id] = key;
    $(id).replaceChildren(...build());
  }
  private tell(text: string, seconds = 2.6): void { this.news = { text, left: seconds }; }
  private line(...kids: (Node | string)[]): void {
    const line = el("div", {}, ...kids);
    $("feed").prepend(line);
    while ($("feed").children.length > 4) $("feed").lastChild!.remove();
    setTimeout(() => line.remove(), 5000);
  }

  event(f: Fx, state: HeistState, me: string): void {
    const self = state.players.get(me), who = state.players.get(f.id), name = who?.name ?? "";
    if (f.k === "say") {
      const e = el("div", { className: `say ${f.good ? "good" : "bad"}${f.id === me ? " mine" : ""}` }, f.text);
      $("plates").append(e);
      // Texts at the same spot go on top of each other.
      this.texts.push({ e, x: f.x, y: f.y, t: 0, n: this.texts.filter((t) => t.t < 0.7 && Math.hypot(t.x - f.x, t.y - f.y) < 1.5).length });
    }
    if (f.k === "alarm") this.tell("Alarm!", 3);
    if (f.k === "caught" && who) { if (f.id === me) this.tell("Caught! Wriggle!"); else this.line(`${name} is caught`); }
    if (f.k === "phone" && who) this.line(f.n ? `${name} sends the guards to the ${CREWS[f.n]} crew` : `${name} calls the guards`);
    if (f.k === "dark" && who) this.line(`${name} turns off the lights`);
    if (f.k === "steal" && f.n === 1) { if (self && f.id === String(self.team)) this.tell("Thief at your car!"); else this.line(`Somebody robs the ${CREWS[Number(f.id)]} crew`); }
    if (f.k === "pull" && who) { if (f.id === me) this.tell("Pulled out!"); else this.line(`${name} loses a seat`); }
    if (f.k === "fall" && who) { if (f.id === me) this.tell("You fell off! Now you are a guard"); else this.line(`${name} falls off the bumper`); }
    if (f.k === "cling" && f.id === me) this.news.left = 0;
    if (f.k === "wake") this.line("The guard on the sofa wakes up");
    if (f.k === "go" && self && f.id === String(self.team) && !self.seat && !self.bumper) this.tell("They left without you!", 3);
  }

  update(state: HeistState, content: Content, ground: Ground, me: string, view: View, touch: boolean, dt: number, wide: boolean): void {
    const self = state.players.get(me), mode = content.modes[state.mode] ?? Object.values(content.modes)[0], live = state.phase === "playing", all = [...state.players].filter(([, p]) => p.inGame).map(([, p]) => p), level = content.levels[state.building], car = self && state.cars[self.team - 1];
    this.labels = self?.inGame ? labelsOf(self, state, content) : ["", "", ""];
    this.news.left -= dt;

    // Before a robbery: where, with whom, and how
    const intro = state.phase === "countdown" || (live && state.stage === "plan"), crew = self ? all.filter((p) => p.team === self.team && p !== self).map((p) => p.name) : [];
    $("intro").hidden = !intro;
    if (intro) this.once("intro", [state.building, state.heist, touch, self?.team, crew].join(), () => {
      const team = el("b", {}, `${CREWS[self?.team ?? 0]} crew`); team.style.color = TEAM_COLORS[self?.team ?? 0];
      return [
        el("h1", {}, mode.heists > 1 ? `${state.heist}. ${level?.name ?? ""}` : level?.name ?? ""),
        self?.inGame ? el("p", {}, "You are in the ", team, crew.length ? ` with ${crew.join(" and ")}` : "") : "",
        el("div", { className: "how" }, ...(state.heist === 1 ? [["Move", touch ? "Left thumb" : "WASD"], ["Grab, open, get in", touch ? "Big button" : "Space"], ["Dash or throw", touch ? "Second button" : "Shift"], ["Whistle", "Q"]].slice(0, touch ? 3 : 4).map(([l, k]) => el("span", {}, el("kbd", {}, k), l)) : [el("span", {}, "New crew, new building. Your money stays with you.")])),
      ];
    });

    // The building goes above the text.
    view.below = intro ? ($("intro").offsetHeight + 20) / innerHeight : 0;

    // One large line with the clock, and what to do about it below
    let big = "", sub = "", hot = false;
    if (state.phase === "countdown") big = String(Math.max(1, Math.ceil(state.timer)));
    else if (state.phase === "results") big = self?.inGame && all.every((p) => p === self || p.kos < self.kos) ? "You win!" : state.winner;
    else if (live) {
      const s = state.stage, free = car ? car.seats - all.filter((p) => p.seat === self!.team).length : 0;
      big = s === "tally" ? "The loot" : s === "chase" ? (self?.seat ? "Go go go!" : self?.bumper ? "Hold on!" : "You're a guard") : s === "plan" ? String(Math.ceil(state.clock)) : time(state.clock);
      hot = s === "alarm" || ((s === "quiet") && state.clock < 10);
      sub = s === "quiet" ? (state.clock < 10 ? "The alarm goes off soon" : "until the alarm")
        : s === "alarm" ? (self?.seat ? "Stay in. You can kick" : free > 0 ? `Get in! ${free === 1 ? "1 seat" : `${free} seats`} left in your car` : "Your car is full. Pull somebody out")
        : s === "chase" ? (self?.seat ? "Kick whoever is on the back" : self?.bumper ? "Lean left and right, away from the bins" : "Throw cones, or grab a bumper that comes by") : "";
      if (this.news.left > 0 && s !== "tally") sub = this.news.text;
    }
    this.once("banner", big + sub, () => [big, el("small", {}, sub)]);
    $("banner").classList.toggle("hot", hot); $("banner").classList.toggle("news", live && this.news.left > 0);
    $("noise").hidden = !(live && state.stage === "quiet");
    const heat = Math.min(1, state.heat);
    ($("noise").firstElementChild as HTMLElement).style.width = `${(heat * 100).toFixed(1)}%`;
    $("noise").classList.toggle("loud", heat > 0.66);
    setText($("noise").lastElementChild!, heat > 0.66 ? "Too loud!" : "Noise");

    // The crews with what is in their car
    $("scores").hidden = !live || state.stage === "tally";
    const cars = [...state.cars], late = state.stage === "alarm" || state.stage === "chase";
    if (live) this.once("scores", cars.map((c, i) => [Math.round(c.total), late && all.filter((p) => p.seat === i + 1).length, c.seats].join()).join("|") + [self?.team, self?.kos, late].join(), () => [
      ...cars.map((c, i) => el("div", { className: i + 1 === self?.team ? "me" : "" }, mark(TEAM_COLORS[i + 1]), el("span", { className: "crew" }, `${CREWS[i + 1]} car`), el("span", {}, late ? `${all.filter((p) => p.seat === i + 1).length}/${c.seats}` : ""), el("span", {}, money(c.total)))),
      ...(self?.inGame && mode.heists > 1 ? [el("div", { className: "own" }, el("i"), el("span", {}, "You"), el("span"), el("span", {}, money(self.kos)))] : []),
    ]);

    // Who got what
    const list = state.phase === "results" || (live && state.stage === "tally");
    $("order").hidden = !list;
    if (list) {
      const rows = [...all].sort((a, b) => b.kos - a.kos || b.take - a.take);
      this.once("order", rows.map((p) => [p.name, p.kos, p.take, p.end, p.color].join()).join("|"), () => rows.map((p, i) => el("div", { className: p === self ? "me" : "" }, el("b", {}, nth(i + 1)), mark(colorOf(p)), el("span", {}, p.name, el("small", {}, ENDS[p.end] ?? "")), el("em", {}, mode.heists > 1 ? `+${money(p.take)}` : ""), el("strong", {}, money(p.kos)))));
    }

    this.once("keys", touch || !live ? "" : this.labels.join(), () => touch || !live ? [] : this.labels.flatMap((l, i) => l ? [el("span", {}, el("kbd", {}, ["Space", "Shift", "Q"][i]), l)] : []));
    this.names(state, view, me, live);
    this.things(state, content, ground, self, view, live, wide);

    this.texts = this.texts.filter((x) => {
      x.t += dt;
      if (x.t > 1.4) { x.e.remove(); return false; }
      const s = view.toScreen(x.x, x.y, 1.7 + x.t * 1.3 + x.n * 0.7);
      x.e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%) scale(${Math.min(1, 0.5 + x.t * 5)})`;
      x.e.style.opacity = String(Math.min(1, (1.4 - x.t) * 3));
      return true;
    });
  }

  private names(state: HeistState, view: View, me: string, live: boolean): void {
    for (const [id, e] of this.plates) if (!state.players.has(id)) { e.remove(); this.plates.delete(id); }
    for (const [id, p] of state.players) {
      let e = this.plates.get(id);
      if (!e) { this.plates.set(id, (e = el("div", { className: "plate" }, el("b"), el("span"), el("u", {}, el("i"))))); $("plates").append(e); }
      const at = view.spots.get(id);
      e.style.display = at ? "" : "none";
      if (!at) continue;
      e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      setText(e.firstElementChild!, live && p.cuffs > 0 ? String(Math.ceil(p.cuffs)) : "");
      setText(e.children[1], id === me && state.phase !== "lobby" ? "" : p.name);
      const busy = live && p.busy > 0;
      e.lastElementChild!.classList.toggle("on", busy);
      if (busy) (e.lastElementChild!.firstElementChild as HTMLElement).style.width = `${Math.round(p.busy * 100)}%`;
    }
  }

  /** What the first button is about, what that is worth, and where your car is. */
  private things(state: HeistState, content: Content, ground: Ground, self: Player | undefined, view: View, live: boolean, wide: boolean): void {
    let n = 0;
    const tag = (x: number, y: number, up: number, text: string, more = "", color = "") => {
      let e = this.tags[n++];
      if (!e) { this.tags.push((e = el("div", { className: "tag" }, el("b"), el("span")))); $("plates").append(e); }
      const s = view.toScreen(x, y, up);
      e.hidden = false; setText(e.firstElementChild!, text); setText(e.lastElementChild!, more); e.style.color = color;
      e.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    };
    const place = ground.place, arrow = $("arrow");
    let point: { x: number; y: number; r: number } | null = null;
    arrow.hidden = true;
    if (wide && state.phase !== "lobby" && state.phase !== "results" && state.stage !== "tally") {
      const v = place.rooms.find((r) => r.vault);
      if (self?.inGame && place.cars[self.team - 1]) tag(place.cars[self.team - 1].x, place.cars[self.team - 1].y, 1.4, "Your car", "", TEAM_COLORS[self.team]);
      if (v) tag(v.x + v.w / 2, v.y + v.h / 2 + 0.6, 0.6, "Vault");
      tag(place.phone.x, place.phone.y, 1.1, "Telephone"); tag(place.fuse.x, place.fuse.y, 1.1, "Fuse box");
    } else if (live && self?.inGame && !self.seat && !self.bumper && self.cuffs <= 0 && state.stage !== "tally") {
      const held = self.hold ? state.loot.get(self.hold) : undefined, dist = (x: number, y: number) => Math.hypot(x - self.x, y - self.y);
      if (held) {
        const d = content.loot[held.kind], at = view.lootAt(self.hold), hands = [...state.players.values()].filter((p) => p.hold === self.hold).length;
        if (d && at) tag(at.x, at.y, d.people > 1 ? 1.9 : 2.4, money(held.value), d.people > hands ? (d.people - hands === 1 ? "Needs 1 more" : `Needs ${d.people - hands} more`) : "");
      } else if (self.can === "grab") {
        let best = "", near = 9;
        for (const [id, l] of state.loot) { const d = content.loot[l.kind]; if (!d || l.state === FLY) continue; const c = Math.cos(l.a), s = Math.sin(l.a), dx = self.x - l.x, dy = self.y - l.y, r = Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - d.long / 2), Math.max(0, Math.abs(dy * c - dx * s) - d.wide / 2)); if (r < near) { near = r; best = id; } }
        const l = state.loot.get(best), d = l && content.loot[l.kind];
        if (l && d) { tag(l.x, l.y, d.people > 1 ? 1.5 : 1, `${d.name.split(",")[0]} ${money(l.value)}`, d.people > 1 ? `${d.people} people` : ""); point = { x: l.x, y: l.y, r: Math.max(d.long, d.wide) / 2 + 0.25 }; }
      } else if (self.can === "open") {
        const i = place.doors.map((d, n) => ({ n, r: state.locks[n] > 0 ? dist(doorAt(d).x, doorAt(d).y) : 99 })).sort((a, b) => a.r - b.r)[0], d = place.doors[i?.n];
        if (d) { tag(doorAt(d).x, doorAt(d).y, 1.5, d.kind === DOOR.VAULT ? "Vault" : "Locked"); point = { ...doorAt(d), r: 1.15 }; }
      } else if (self.can === "phone") { tag(place.phone.x, place.phone.y, 1.4, "Telephone", "Sends guards to the richest crew"); point = { x: place.phone.x, y: place.phone.y, r: 0.6 }; }
      else if (self.can === "fuse") { tag(place.fuse.x, place.fuse.y, 1.4, "Fuse box", "Cameras off, guards see less"); point = { x: place.fuse.x, y: place.fuse.y, r: 0.6 }; }
      // Which way the car is, when it is off the screen
      if ((state.stage === "quiet" || state.stage === "alarm") && place.cars[self.team - 1]) {
        const c = view.carAt(self.team - 1), s = view.toScreen(c.x, c.y, 0.5), W = innerWidth, H = innerHeight, side = 46, top = W < 560 ? 172 : 118, low = touchBelow() ? 60 : 70;
        if (s.x < 10 || s.x > W - 10 || s.y < 60 || s.y > H - 10) {
          const x = Math.max(side, Math.min(W - side, s.x)), y = Math.max(top, Math.min(H - low, s.y));
          arrow.hidden = false; arrow.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; arrow.style.color = TEAM_COLORS[self.team];
          (arrow.firstElementChild as HTMLElement).style.rotate = `${Math.atan2(s.y - y, s.x - x)}rad`;
          setText(arrow.lastElementChild!, "Car");
        } else if (state.stage === "alarm") tag(c.x, c.y, 1.7, "Your car", "", TEAM_COLORS[self.team]);
      }
    }
    view.point(point);
    for (let i = n; i < this.tags.length; i++) this.tags[i].hidden = true;
  }
}
const touchBelow = () => document.body.classList.contains("touch");
