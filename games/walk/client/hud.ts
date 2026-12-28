import { colorOf, skinOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { GameHud, type Action, type Card, type Someone } from "../../../core/client/game-hud.ts";
import type { Sign } from "../../../core/client/game-signs.ts";
import { GAMES } from "../../../core/client/games.ts";
import { offer, LABEL, type Offer } from "../acts.ts";
import { TITLE, choices, finish, parts, spot, within } from "../road.ts";
import { CAR, FAN, type Fx, type Player, type WalkState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { View } from "./view.ts";

export const HELP = (touch: boolean): [string, string[]][] => [
  ["Walk home", ["You missed the last bus with room for everybody. It drives behind you, and it never gets tired.", "Is the bus at your heels? Then you get a push, and you lose a <b>heart</b>. Without hearts you have to get on.", "The last one who still walks <b>wins</b>. Are there more of you at the end? Then it is a race to the snack bar."]],
  ["Walking", [touch ? "<b>Left thumb</b>: up is faster, down is slower, and left and right is steering. Let go and you stroll along by yourself, a bit slower than the bus." : "<b>WASD or arrows</b>: up is faster, down is slower. Let go and you stroll along by yourself, a bit slower than the bus.", "Tired legs sway. Do you lean over? <b>Step to that side</b>, where the arrow points.", `Press <b>${touch ? "Step" : "Space or click"}</b> when the ring reaches your feet: free speed. Five in a row and you fly.`, "With people around you walking costs half as much. Alone in front you catch all the wind."]],
  ["Each other", [`<b>${touch ? "Arm in arm" : "E or middle click"}</b>: the strong one pulls the tired one along, and you share what you drink. But when one falls, so may the other.`, "Help somebody up, pull or carry them, or push the piano: that is an extra <b>heart</b>. The driver likes nice people.", `<b>${touch ? "Push" : "Shift or right click"}</b>: give somebody a push. Arm in arm it is a trip. And whoever you carry, you can throw to the bus. Everybody sees it.`]],
  ["On the way", ["<b>Coffee</b> at the petrol station and a <b>kebab</b> from the van give you new legs. Will you stop for it?", "At the <b>level crossing</b> the bells ring first. Then the gate closes, and the bus does not wait.", "It rains harder than you think. Share the <b>umbrella</b>. And a friend on a bicycle has room for one."]],
  ["On the bus", ["Then you come back as a crow. Drop a bottle for a friend, or a peel for somebody else.", "Change into a car that drives by, or into a fan next to the road with a high five and a garden hose.", "At a bus stop, whoever did the most from the bus may get off and walk again."]],
];

const FOOT = '<path d="M8.500 23c-3 0-4.500-2-4.500-4.800 0-3 1.500-4.200 1.500-7C5.500 8.500 7.500 7 10.500 7c4 0 6 2.600 6 6.500 0 5-3.500 9.500-8 9.500z"/><circle cx="6.500" cy="4.500" r="2.900"/><circle cx="11.700" cy="3" r="2.100"/><circle cx="15.600" cy="4.300" r="1.800"/><circle cx="18.300" cy="7" r="1.600"/>';
const PLASTER = '<g transform="rotate(-32 11 14)"><rect x="4" y="11.300" width="14" height="5.600" rx="2.800" fill="#ffd9b0" stroke="#0b1030" stroke-width="1.200"/><rect x="8.600" y="11.300" width="4.800" height="5.600" fill="#ffb98a"/></g>';
const ARMS = '<circle cx="6" cy="5" r="4"/><circle cx="18" cy="5" r="4"/><path d="M1 23V14.500A4.500 4.500 0 0 1 5.500 10h1c2.500 0 4 1.500 5.500 3.500 1.500-2 3-3.500 5.500-3.500h1a4.500 4.500 0 0 1 4.500 4.500V23h-7v-5.500L12 20.500l-4-3V23z"/>';
const DROP = '<path d="M9 0h6v4l3 5v12.500a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 6 21.500V9l3-5z" fill="#6fd0ff"/>', BUN = '<path d="M1.500 11C1.500 5 6 3 12 3s10.500 2 10.500 8zM1.500 13h21v3h-21zM2.500 17.500h19v1a3.500 3.500 0 0 1-3.500 3.500H6a3.500 3.500 0 0 1-3.500-3.500z" fill="#f6b45c"/>';
const SNAKE = '<path d="M21 5c0 2.500-2 4-4.500 4H9.500a1.500 1.500 0 0 0 0 3H15a5.500 5.500 0 0 1 0 11H3v-4h12a1.500 1.500 0 0 0 0-3H9.500a5.500 5.500 0 0 1 0-11H14c0-2 1.500-4 3.500-4S21 3 21 5z" fill="#7fe05a"/>';
const BIKE = '<path fill-rule="evenodd" d="M5.500 11a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zm0 3a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM18.500 11a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zm0 3a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z"/><path d="M8 6h7l3.500 10-2.500.9L13.500 9H9.500l-3 8-2.500-1zM5.500 4h5v2.500h-5zM13 3h5v2.500h-5z"/>';
const BROLLY = '<path d="M12 1c6.500 0 11 4.500 11.500 10.500C21 9.500 18.500 9.500 16 11.500c-2.500-2-5.500-2-8 0-2.500-2-5-2-7.500 0C1 5.500 5.500 1 12 1z"/><path d="M10.800 10h2.700v9.500a3.700 3.700 0 0 1-7.400 0h2.600a1.100 1.100 0 0 0 2.100 0z"/>';
/** The symbols that the kit does not have. */
/** What does not fit on a round button. */
const SHORT: Record<string, string> = { "Arm in arm": "Arm", Umbrella: "Take" };
const SIGN: Record<string, string> = { Step: FOOT, "Arm in arm": ARMS, "Let go": ARMS, "Hop on": BIKE, Umbrella: BROLLY, Carry: "pull", "Help up": "five", "Shake!": "turn", "Shoo!": "boo", Trip: "kick", Honk: '<path d="M1 8h6L17 2v20L7 16H1z"/><path d="M19 7.500a6 6 0 0 1 0 9zM19 2.500a10 10 0 0 1 0 19v-3a7 7 0 0 0 0-13z"/>', Bottle: DROP.replace(' fill="#6fd0ff"', ""), Change: "swap", "Take lamp": "star", "Jump off": "jump", "Put down": "wait", Peel: "sausage", Hose: "spray" };
const pic = (inside: string, cls = "") => el("i", { className: `pic ${cls}`, innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>` });

/** What the walk says on the screen of core/client/game-hud.ts, with your legs and the bus behind you added to it. */
export class Hud {
  readonly kit: GameHud;
  labels: [string, string, string] = ["", "", ""];
  offer: Offer | null = null;
  private keys: Record<string, string> = {};
  private talk = new Map<string, { e: HTMLElement; t: number }>();
  private people: Someone[] = [];
  private card: Card = { name: "Should've Taken the Bus", icon: GAMES.walk.rounds!.dash!.icon ?? "", goal: "Don't end up on the bus!", about: "It drives right behind you and never gets tired. Stay together to save your legs. Be the last one who still walks.", colors: ["#e8622c", "#8c2350", "#ffd34d"] };
  private legs = { box: el("div", { id: "legs", hidden: true }), fill: el("i"), word: el("span"), foot: pic(FOOT + PLASTER, "foot"), beat: el("div", { className: "beat" }), bag: el("div", { className: "bag" }), was: 100, rate: 0 };
  private dots = new Map<string, HTMLElement>();

  constructor(onMenu: () => void) {
    this.kit = new GameHud({ menu: onMenu });
    const L = this.legs;
    L.box.append(L.beat, el("div", { className: "row" }, L.foot, el("div", { className: "bar" }, L.fill, el("em"), el("em"), el("em")), L.bag), L.word);
    $("hud").append(L.box);
  }

  private once(id: string, key: string, build: () => (Node | string)[]): void {
    if (this.keys[id] === key) return;
    this.keys[id] = key;
    $(id).replaceChildren(...build());
  }

  event(f: Fx, state: WalkState, me: string): void {
    if (f.k === "news") this.kit.call(f.text, { small: f.sub, color: f.good ? "#ffd34d" : "#ff6b4a", seconds: 2.3 });
    if (f.k === "say") { const old = this.talk.get(f.id); old?.e.remove(); const e = el("div", { className: "talk" }, f.text); $("plates").append(e); this.talk.set(f.id, { e, t: 2.4 }); }
    if (f.k === "card") {
      const left = (this.people.find((p) => p.id === f.id)?.hearts ?? 1) - 0;
      if (f.id === me) this.kit.call("Too slow!", { small: left > 1 ? `${left} hearts left` : "One heart left", color: "#ff5a4f", seconds: 1.5 }); else this.kit.tell(f.id, "is too slow");
    }
    if (f.k === "spared") { if (f.id === me) this.kit.call("Lucky!", { small: "The driver looked away", color: "#ff8fb0", seconds: 1.4 }); else this.kit.tell(f.id, "got lucky"); }
    if (f.k === "back") this.kit.tell(f.id, "walks again!");
    if (f.k === "betray") { this.kit.by(f.to, f.id); if (f.to === me) this.kit.call("Betrayed!", { small: `by ${state.players.get(f.id)?.name ?? "a friend"}`, color: "#7fe05a", seconds: 1.5 }); else this.kit.tell(f.id, "betrayed", f.to); }
    if (f.k === "do" && f.what === "up" && f.id !== f.to) this.kit.tell(f.id, "helped", f.to);
  }

  /** One line for what matters most at this moment. */
  private line(state: WalkState, content: Content, self: Player, gap: number): [string, boolean] {
    const W = content.world.main, here = spot(state.route, W, self.x), p = self;
    if (!p.alive) return [p.form === CAR ? "You are a car. Honk behind somebody!" : p.form === FAN ? "Wait for them with a high five, or the hose" : "You are a crow. Help them, or don't", false];
    if (state.things.has(p.by)) return ["Enjoy the ride!", false];
    if (p.by) return [`${state.players.get(p.by)?.name} carries you`, false];
    if (gap < 6 && p.safe <= 0) return ["The bus is behind you! Walk!", true];
    if (p.down > 0) return ["", false];
    const train = [...state.things.values()].find((t) => t.kind === "train" && t.n && t.x > p.x - 1 && t.x - p.x < 45);
    if (train) return [train.n === 1 ? "Get across before it closes!" : "Wait for the train...", train.n === 1];
    if (within(here, "fork", W)) { const l = [...state.players.values()].filter((q) => q.inGame && q.alive), n = l.filter((q) => q.y < 0).length, [a, b] = choices(content.levels[state.level] ?? Object.values(content.levels)[0], state.seed, here.part); return [`${TITLE[a][0]} ${n}  or  ${l.length - n} ${TITLE[b][0]}`, false]; }
    if (state.gust) return [state.gust < 0 ? "Wind from the right!" : "Wind from the left!", true];
    if (here.kind === "piano" && [...state.things.values()].some((t) => t.kind === "piano" && t.n > 0 && t.n < 3)) return ["The piano needs more people", false];
    if (within(here, "station", W) && p.y < 3) return ["Free coffee on the right", false];
    if (p.legs < 14) return ["Your legs are gone. Take somebody's arm!", true];
    if (within(here, "stop", W)) return ["Stand still to rest", false];
    return ["", false];
  }

  update(state: WalkState, content: Content, me: string, view: View, touch: boolean, own: { legs: number; groove: number } | null, down: (k: "a" | "b" | "c") => boolean, ready: [number, number, number], dt: number): void {
    const self = state.players.get(me), W = content.world.main, mode = content.modes[state.mode] ?? Object.values(content.modes)[0], live = state.phase === "playing", walking = !!self?.inGame && self.alive;
    const o = (this.offer = self?.inGame ? offer(state, me, self, W) : null);
    this.labels = o && live ? [LABEL[o.a] ?? "", LABEL[o.b] ?? "", LABEL[o.c] ?? ""] : ["", "", ""];

    let i = 0; const last = (parts(state.route).length - 1) * W.part;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = (this.people[i++] ??= { id: "", name: "", color: "", skin: skinOf(content, p) });
      s.id = id; s.name = p.name; s.color = colorOf(p); s.skin = skinOf(content, p); s.out = !p.alive; s.place = p.place; s.hearts = p.alive ? Math.max(1, mode.warnings - p.cards) + p.hearts : 0; s.text = `${p.kos} m`;
    }
    this.people.length = i;
    const how = ["Step", "Push", "Arm in arm"], tips = ["Step on the beat", "Push", "Arm in arm"], actions: Action[] = (["a", "b", "c"] as const).map((k, n) => {
      const word = live ? this.labels[n] : how[n];
      return { label: word, key: ["Space", "Shift", "E"][n], how: live ? undefined : tips[n], ready: ready[n], down: down(k), sign: SIGN[word] as Sign | undefined };
    });
    this.kit.update({
      phase: state.phase, timer: state.timer, me, touch, card: this.card, people: this.people, actions, heads: view.spots, own: true, hold: view.busy, winner: undefined,
      badge: (id) => { const p = state.players.get(id); return !p?.alive || id === me ? "" : p.down > 0 ? "Help!" : p.snake > 0 ? "Snake" : p.legs < 16 ? "Tired" : ""; },
    }, dt);
    if (touch) document.querySelectorAll<HTMLElement>("#touch .act").forEach((b, n) => { if (this.labels[n]) this.kit.dress(b, SHORT[this.labels[n]] ?? this.labels[n], SIGN[this.labels[n]] as Sign | undefined); });

    // ---- below the mirror: the bus, everybody in front of it, and how far it still is
    $("road").hidden = !live;
    if (live) this.drawRoad(state, content, me);
    const gap = self ? self.x - state.bus : 99, [text, bad] = live && self?.inGame ? this.line(state, content, self, gap) : ["", false];
    $("tip").hidden = !text; $("tip").classList.toggle("bad", bad);
    this.once("tip", text, () => { const e = $("tip"); e.classList.remove("new"); void e.offsetWidth; e.classList.add("new"); return [el("span", {}, text)]; });
    document.body.classList.toggle("chased", live && walking && gap < 6 && self!.safe <= 0);
    document.body.classList.toggle("final", live && !!self && self.x > last);

    this.drawLegs(self, live && walking && !!own, own, dt);

    for (const [id, t] of this.talk) {
      const at = view.spots.get(id); t.t -= dt;
      t.e.style.display = at ? "" : "none";
      if (at) t.e.style.transform = `translate(${at.x.toFixed(1)}px, ${(at.y - 24).toFixed(1)}px) translate(-50%, -100%)`;
      if (t.t <= 0 || !state.players.has(id)) { t.e.remove(); this.talk.delete(id); }
    }
  }

  /** Your legs, what they cost right now and why. */
  private drawLegs(self: Player | undefined, on: boolean, own: { legs: number; groove: number } | null, dt: number): void {
    const L = this.legs; if (L.box.hidden !== !on) L.box.hidden = !on;
    if (!on || !own || !self) { L.was = own?.legs ?? 100; L.rate = 0; return; }
    const change = (own.legs - L.was) / Math.max(dt, 0.004); L.was = own.legs;
    L.rate += (Math.max(-9, Math.min(9, change)) - L.rate) * Math.min(1, dt * 2.5);
    const legs = Math.ceil(own.legs), alone = self.lead > 8, easy = self.near > 1, state = L.rate > 0.35 ? "up" : alone ? "hard" : easy ? "easy" : "";
    const key = [legs, own.groove, state, self.bag, self.snake > 0, Math.round(L.rate)].join();
    if (this.keys.legs === key) return;
    this.keys.legs = key;
    L.fill.style.width = `${legs}%`;
    L.box.className = `${legs < 25 ? "low" : legs < 50 ? "mid" : ""} ${state}`;
    L.box.style.setProperty("--fast", `${Math.max(0.35, 1.5 - Math.abs(L.rate) * 0.35).toFixed(2)}s`);
    setText(L.word, state === "up" ? "New legs!" : legs < 25 && !easy ? "Slow down!" : alone ? "All the wind is yours" : easy ? "Out of the wind" : "Walk with others");
    const pips = String(own.groove); if (L.beat.dataset.n !== pips) { L.beat.dataset.n = pips; L.beat.replaceChildren(...Array.from({ length: 5 }, (_, n) => { const e = pic(FOOT, n < own.groove ? "on" : ""); if (n % 2) e.classList.add("other"); return e; })); }
    const bag = self.bag + (self.snake > 0 ? "s" : ""); if (L.bag.dataset.n !== bag) { L.bag.dataset.n = bag; L.bag.replaceChildren(...[...bag].map((b) => pic(b === "w" ? DROP : b === "f" ? BUN : SNAKE))); }
  }

  private drawRoad(state: WalkState, content: Content, me: string): void {
    const box = $("road"), W = content.world.main, mode = content.modes[state.mode];
    if (!box.firstChild) box.append(el("div", { className: "track" }, el("b", { className: "bus" })), el("div", { className: "far" }, pic('<path d="M3 1h3v22.500H3z"/><path d="M7.500 2c5-2 8 3 14.500.5v11C15.500 16 12.500 11 7.500 13z"/>'), el("span")));
    const track = box.firstElementChild!; let front = state.bus + 26;
    for (const p of state.players.values()) if (p.inGame && p.alive) front = Math.max(front, p.x);
    for (const [id, d] of this.dots) { const p = state.players.get(id); if (!p?.inGame || !p.alive) { d.remove(); this.dots.delete(id); } }
    for (const [id, p] of state.players) {
      if (!p.inGame || !p.alive) continue;
      let d = this.dots.get(id);
      if (!d) { this.dots.set(id, (d = el("i"))); track.append(d); }
      const c = colorOf(p); if (d.dataset.c !== c) { d.dataset.c = c; d.style.background = c; }
      const cls = id === me ? "me" : ""; if (d.className !== cls) d.className = cls;
      const left = `${(11 + ((p.x - state.bus) / (front - state.bus)) * 85).toFixed(1)}%`; if (d.style.left !== left) d.style.left = left;
    }
    const self = state.players.get(me);
    setText(box.lastElementChild!.lastElementChild!, `${Math.max(0, Math.round((finish(state.route, W, mode) - (self?.alive ? self.x : front)) / 5) * 5)} m`);
  }
}
