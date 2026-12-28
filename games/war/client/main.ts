import { Admin } from "../../../core/client/admin.ts";
import { speaker, volume } from "../../../core/client/audio.ts";
import { COLORS } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help, type HelpPart } from "../../../core/client/help.ts";
import { RoundFrame, joinToWatch } from "../../../core/client/long.ts";
import { Menu } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { face as portrait } from "../../../core/client/portraits.ts";
import { Session, giveStake, roomOf, save, saved, startSound, table } from "../../../core/client/session.ts";
import { VisitBar } from "../../../core/client/visit.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { SHIP } from "../../../core/shared/ship.ts";
import { Campaign } from "../campaign.ts";
import { battleStore, store } from "../library.ts";
import { buildMap, homeAt } from "../map.ts";
import type { Front, Fx, Mine, Order, Seen, Stage, WarRoomState } from "../schema.ts";
import { planetName, type Content, type LevelDef } from "../spec.ts";
import { BlackHoleSound, warning, type Risk, type Warning } from "./black-hole.ts";
import { badge, fleet, fleetMarks } from "./fleets.ts";
import { WarHud, gameIcon, gameName } from "./hud.ts";
import { FIND_ICONS, icon } from "./icons.ts";
import { MapMusic } from "./music.ts";
import { canWaitAboard, readyCount } from "./recap.ts";
import { battleStory, taleOf, warStory } from "./story.ts";
import { initTones, tone } from "./sounds.ts";
import { Victory } from "./victory.ts";
import { Flips } from "./flips.ts";
import { WarView } from "./view.ts";

const query = new URLSearchParams(location.search), watch = query.has("watch"), battle = table === "battle", canvas = $("game") as HTMLCanvasElement;
$("banner").textContent = "Loading…";
startSound(initTones);
const music = new MapMusic();
const holeSound = new BlackHoleSound();
let danger: Warning | null = null;
let musicOn = saved("war-music") !== "off";
document.addEventListener("visibilitychange", () => { if (document.hidden) music.quiet(); });
window.addEventListener("pagehide", () => music.quiet());
await loadModels();

const session = watch ? null : await Session.join<WarRoomState, Content>("war"), room = session?.room ?? await joinToWatch("war"), me = session?.me ?? "", state = room.state as unknown as WarRoomState;
const view = new WarView(canvas), labels = $("labels");
let content: Content | null = null, seen: Seen | null = null, front: Front | null = null, mine: Mine = { planet: -1, orders: [], goal: "", plan: "", foe: -1, charm: -1 };
/** The fleet you are sending somewhere, or -1. */
let flying = -1;
let warText = "", frontText = "", stage: Stage | "" = "", selected = -1, share = 0.5, dirty = true, whole = false, fitKey = "", lastTick = -1;
const send = (o: Order) => room.send("order", o);

const side = () => (seen ? seen.war.sides.findIndex((s) => s.people.includes(me)) : -1);
const rules = () => new Campaign(() => 0, { ...seen!.war, choices: {} });
const face = (id: string) => COLORS[(seen!.people[id]?.color ?? 0) % COLORS.length];
const colors = () => seen!.war.sides.map((s) => face(s.people[0]));
const isHost = () => !!state.players.get(me)?.host;
const small = () => Math.min(innerWidth, innerHeight) < 560;
const buzz = (ms: number) => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };
const upright = () => innerWidth <= 720 && innerHeight > innerWidth;

room.onMessage("mine", (m: Mine) => { mine = m; dirty = true; });
room.onMessage("fx", (all: Fx[]) => {
  if (!seen) return;
  // Several bots can choose in the same step. Give the group one reply.
  if (!round.frame && !document.hidden && all.some((f) => f.k === "ready" && f.id !== me)) {
    if (musicOn) music.ready();
    else tone("ready", 0.4);
  }
  for (const f of all) {
    if (f.k === "law") { tone("law", 0.7); view.ripple(f.planet, "#ff4d5e"); }
    if (f.k === "built") { tone("build", f.side === side() ? 0.5 : 0.25); view.ripple(f.planet, colors()[f.side]); }
    if (f.k === "fall") { view.ripple(f.planet, colors()[f.to]); tone("take", 0.6); }
    if (f.k === "wonder") { tone("wonder", 0.6); view.ripple(f.planet, "#ffd84d"); }
    if (f.k === "deal") tone("deal", 0.5);
    if (f.k === "send" && f.side === side()) tone("send", 0.4);
  }
});
room.onStateChange(() => { dirty = true; });
send({ k: "sync" });

// ---------------------------------------------------------------- one round of another game, on top of the map

const round = new RoundFrame(() => { fitKey = ""; dirty = true; });
/** There is time to walk around in the ship. */
const breather = (): boolean => stage === "chapter" || stage === "wait";
function showRound(): void {
  // The map takes over again when the war goes on.
  if (round.visiting && (side() < 0 || !seen || (!breather() && !canWaitAboard(seen, me, state.clock)))) round.visiting = "";
  if (!breather() && stage !== "finale" && seen && selected >= seen.war.planets.length) { selected = -1; dirty = true; }
  giveStake(seen?.round?.stake);
  round.show(!watch && stage === "play" && seen!.here.includes(me) && seen!.round?.invited?.includes(me) ? seen!.round : null);
}
const visit = new VisitBar(round, "war");
const waitingFor = el("b"), returnWhen = el("span");
const shortVisit = el("div", { className: "short-visit", hidden: true }, waitingFor, returnWhen);
$("visit").prepend(shortVisit);
const aboardReady = el("button", { className: "main aboard-ready", hidden: true, onclick: () => {
  if (stage === "chapter" && round.visiting) send({ k: "go" });
} });
$("visit").append(aboardReady);

// ---------------------------------------------------------------- taps

const targets = (): Set<number> => new Set(front && selected >= 0 && front.nodes[selected]?.armies[side()] ? front.nodes[selected].next.filter((i) => !front!.nodes[i].gone && (!front!.nodes[i].home || front!.nodes[i].owner === side())) : []);
const canChoose = () => stage === "choose" && side() >= 0;
function select(i: number): void { selected = i; dirty = true; }
function tap(i: number): void {
  if (!seen || watch) return;
  hud.panel = "";
  if (front && stage === "finale") {
    if (i >= 0 && i !== selected && targets().has(i)) { send({ k: "send", from: selected, to: i, share }); return; }
    tone("select"); return select(i === selected ? -1 : i);
  }
  if (canChoose() && flying >= 0) {
    // The next tap is for the fleet. A tap next to everything lets go of it, and one on your own ship calls it home.
    const fleet = flying, home = i >= seen.war.planets.length;
    flying = -1; dirty = true;
    if (home || rules().reach(side()).includes(i)) { send({ k: "fly", fleet, to: home ? -1 : i }); tone("send", 0.5); buzz(20); return; }
  }
  if (i >= seen.war.planets.length && canChoose()) return;
  if (i >= 0 && canChoose() && mine.planet < 0 && rules().reach(side()).includes(i)) { send({ k: "choose", planet: i }); tone("choose"); buzz(20); return select(i); }
  if (i >= 0) tone("select");
  select(i);
}
const fingers = new Map<number, { x: number; y: number }>();
let moved = 0, multi = false, from = -1;
canvas.addEventListener("pointerdown", (e) => {
  (document.activeElement as HTMLElement | null)?.blur?.();
  if (!fingers.size) { moved = 0; multi = false; from = front && stage === "finale" ? view.pick(e.clientX, e.clientY, true) : -1; if (from >= 0 && !front!.nodes[from]?.armies[side()]) from = -1; }
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size > 1) { multi = true; from = -1; }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
});
canvas.addEventListener("pointermove", (e) => {
  const old = fingers.get(e.pointerId);
  if (!old) return;
  moved += Math.hypot(e.clientX - old.x, e.clientY - old.y);
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
    if (before > 10 && after > 10) view.zoom(before / after);
    view.drag((old.x + other.x) / 2, (old.y + other.y) / 2, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
  } else if (moved > 8 && from < 0) view.drag(old.x, old.y, e.clientX, e.clientY);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
});
const up = (e: PointerEvent, ok: boolean) => {
  if (!fingers.delete(e.pointerId) || !ok || multi) return;
  // Homes can be tapped too when there is time for a visit.
  const to = view.pick(e.clientX, e.clientY, breather() || flying >= 0 || (!!front && stage === "finale"));
  // In the finale you can also drag ships from one planet to the next.
  if (moved > 8) { if (from >= 0 && to >= 0 && to !== from) { selected = from; if (targets().has(to)) send({ k: "send", from, to, share }); dirty = true; } return; }
  tap(to);
};
canvas.addEventListener("pointerup", (e) => up(e, true));
canvas.addEventListener("pointercancel", (e) => up(e, false));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0012)); }, { passive: false });
const touching = (on: boolean) => { document.body.classList.toggle("touch", on); };
touching(matchMedia("(pointer: coarse)").matches);
addEventListener("pointerdown", (e) => touching(e.pointerType !== "mouse"), true);
addEventListener("click", (e) => { if (document.body.classList.contains("touch") && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, true);
// The windows and buttons keep a few things to themselves.
addEventListener("click", () => { dirty = true; });
addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || !menu || round.frame) return;
  if (hud.panel && !menu.open) hud.panel = ""; else menu.open = !menu.open;
  dirty = true;
});
addEventListener("resize", () => { fitKey = ""; dirty = true; });

// ---------------------------------------------------------------- menu

// The battle counts homes after the planets. The map counts them from -1 down.
function mapIndex(i: number): number {
  const count = seen!.war.planets.length;
  return i < count ? i : count - 1 - i;
}
/** Find only selects the fleet. Its commander still picks how many ships leave and where they go. */
function findFleet(risk: Risk): void {
  if (!seen || !front) return;
  select(risk.at);
  const routes = risk.exits.length ? risk.exits : [...targets()];
  view.show([risk.at, ...routes.map(mapIndex)]);
  tone("select");
}
const hud = new WarHud({ send, select, findFleet, share: (n) => { share = n; dirty = true; }, whole: () => { whole = !whole; fitKey = ""; dirty = true; }, menu: () => { if (menu) menu.open = true; }, help: () => help?.toggle(), focus: (s) => { view.show(s === side() && canChoose() ? [-1 - s, ...rules().owned(s), ...rules().reach(s)] : [-1 - s, ...rules().owned(s)]); }, pickFleet: (i) => { flying = i; selected = -1; dirty = true; if (i >= 0) { tone("select"); view.show([-1 - side(), ...rules().owned(side()), ...rules().reach(side())]); } }, board: (at = "") => { tone("select"); round.visiting = SHIP; round.at = at; showRound(); }, winners: () => victory.show() });
const story = battle ? battleStory(() => session?.room.send("match", { restart: true })) : warStory(() => session?.room.send("match", { lobby: true }));
const flips = new Flips();
const victory = new Victory((page) => story.show(page), () => view.show(), () => session?.room.send("match", { restart: true }));
const partners = el("div", { className: "partners" }), revive = el("div"), screen_ = el("p", { className: "note" }, "For a big screen that everybody can see: ", el("a", { href: battle ? "/war?table=battle&watch" : "/war?watch", target: "_blank" }, "open the map without buttons"), ".");
const musicButton = el("button", { className: "line music", onclick: () => {
  musicOn = !musicOn;
  save("war-music", musicOn ? "on" : "off");
  showMusic();
} });
function showMusic(): void {
  musicButton.classList.toggle("on", musicOn);
  musicButton.setAttribute("aria-pressed", String(musicOn));
  musicButton.replaceChildren(el("b", {}, musicOn ? "Music on" : "Music off"), el("span", {}, "Only on this device. The bell still rings."));
}
showMusic();
const levelMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => {
  const n = 6, map = buildMap(n, rngFrom(3)), hue = ["#4cc9f0", "#ff6b6b", "#ffd166", "#80ed99", "#c77dff", "#ff9f1c"];
  return { viewBox: "-4 -4 8 8", svg: map.flatMap((p, i) => p.next.filter((j) => j > i).map((j) => `<path d="M${p.x} ${p.y}L${map[j].x} ${map[j].y}" stroke="#55608a" stroke-width=".08"/>`)).join("") + `<circle r=".4" fill="#ff9a4d"/><circle r=".28" fill="#000"/>` + map.map((p) => `<circle cx="${p.x}" cy="${p.y}" r=".36" fill="#8a97bd"/>`).join("")
    + Array.from({ length: n }, (_, i) => { const h = homeAt(i, n); return (l.pairs ? [-0.27, 0.27] : [0]).map((d) => `<circle cx="${h.x + d}" cy="${h.y}" r=".3" fill="${hue[i]}"/>`).join(""); }).join("") };
});
const menu = session && new Menu(saved("name"), { ...session.actions, console: () => admin!.toggle() }, { game: roomOf("war"), points: battle ? "crowns" : "stars", help: () => help?.toggle(true), extra: [partners, revive, ...(battle ? [] : [musicButton]), screen_], map: levelMap as (l: never) => SVGSVGElement });
const admin = session && new Admin({ store: battle ? battleStore : store, behaviour: false, ...session.console, content: () => content! });
const help = watch ? null : new Help(roomOf("war"));
function explain(eco: boolean, pairs: boolean): HelpPart[] {
  if (battle) return [["The idea", ["This is how every war ends, without the war before it. You start with a ship and one planet, and planets build more ships by themselves.", `Every planet you hold gives crowns all the time, more in every act. <b>The most crowns wins.</b>${pairs ? " You win and lose together with your partner." : ""}`]],
    ["Fighting", ["Tap a planet of yours and then the one next to it to send ships, or drag from one to the other.", "Darts beat bombers, bombers beat tanks, and tanks beat darts. Tap your own planet or ship to change what it builds.", "A fort helps whoever defends the planet. A shipyard builds faster."]],
    ["The black hole", ["The black hole eats the planets with red rings. When the alarm sounds, tap Find, then an EXIT to send ships away.", "Your own ship can't be taken or eaten, so you are never out."]]];
  return [["The idea", ["A war over planets, fought with all the other games. It takes as long as you like, and it is saved after every step.", `<b>Two winners:</b> whoever has the most stars after the last chapter, and whoever wins the last battle.${pairs ? " You win and lose together with your partner." : ""}`]],
    ["Every turn", ["Tap a planet next to yours. Nobody sees where the others go until the bell.", "The planet where most people go decides the game. <b>Everybody plays it, also if you went somewhere else.</b>", "Nobody lives there? The best of the people who went there gets the planet. If the owner stays to defend, you have to finish above them and in the top half.", "Finish last on the busiest planet, and you write a <b>law</b> for that planet."]],
    ...(eco ? [["Resources", ["Every planet gives energy, minerals or science every turn. Some also have something special, like star steel or old relics.", "Minerals buy buildings and fleets, science buys ideas, and energy opens gates to planets far away. You can give or trade anything with anybody.", "The big button says what you can still do. End your turn when you are done."]] as HelpPart, ["Fleets", ["Tap a fleet in the list and then a planet, or tap a planet and then + next to the fleets.", "<b>With you</b> it makes your place in the game count better, but it is lost if you fail. <b>Alone</b> it takes a planet where nobody lives, or stops a planet of somebody else from giving anything that turn. <b>On your own planet</b> it stands guard."]] as HelpPart] : []),
    ["The last battle", ["The map comes alive. Tap your planet and then the next one to send ships. The symbol beside a fleet total shows its most common ship. When space is tight you see your fleet or the largest one. Coloured dots show other fleets. Tap a planet to see them all. Darts beat bombers, bombers beat tanks, tanks beat darts.", "Planets give crowns all the time. The black hole eats planets with red rings. When the alarm sounds, tap Find and choose an EXIT."]]];
}
let menuKey = "";
function updateMenu(): void {
  const c = content!, pairs = !!c.levels[state.level]?.pairs, eco = !!c.modes[state.mode]?.economy, lobby = state.phase === "lobby", self = state.players.get(me)!, others = [...state.players].filter(([id, p]) => id !== me && !p.bot).map(([id, p]) => [id, p.name, p.partner] as const);
  const key = JSON.stringify([pairs, eco, lobby, others, self.partner, self.host, state.old]);
  if (key === menuKey) return;
  menuKey = key;
  help?.set(explain(eco, pairs));
  partners.replaceChildren(...(pairs && lobby ? [el("h2", {}, "Your partner"), el("div", { className: "chips" }, ...others.map(([id, name, wish]) => el("button", { className: self.partner === id ? "on" : "", onclick: () => send({ k: "partner", id: self.partner === id ? "" : id }) }, name, ...(wish === me ? [" ❤️"] : [])))), el("p", { className: "note" }, others.length ? "Pick each other. Whoever is left over gets somebody at random, or a bot." : "Nobody else is here yet.")] : []));
  revive.replaceChildren(...(lobby && state.old && self.host ? [el("h2", {}, "The war before this one"), el("button", { className: "line", onclick: () => send({ k: "revive" }) }, el("b", {}, "Go on with it"), el("span", {}, `Somebody stopped it in ${state.old}.`))] : []));
}

// ---------------------------------------------------------------- names and numbers on the map

interface Label { box: HTMLElement; key: string; half: number }
const marks = new Map<number, Label>();
function drawLabels(): void {
  if (!seen) { labels.replaceChildren(); marks.clear(); return; }
  const w = seen.war, big = rules().big, all = colors(), s = side(), near = canChoose() ? new Set(rules().reach(s)) : null, tight = small(), used = new Set<number>(), count = (list: Record<string, number>, i: number) => Object.values(list).filter((x) => x === i).length;
  const compact = !!front && view.laneWidth < (watch ? 116 : 90);
  const put = (i: number, key: string, build: () => (Node | string)[], cls = "", up = 0, position = i) => {
    used.add(i);
    let l = marks.get(i);
    if (!l) { l = { box: el("div"), key: "", half: 0 }; labels.append(l.box); marks.set(i, l); }
    if (l.key !== key + cls) { l.key = key + cls; l.box.className = `mark ${cls}`; l.box.replaceChildren(...build()); l.box.hidden = false; l.half = l.box.offsetWidth / 2 + 4; }
    const at = view.screen(position, up);
    l.box.style.transform = `translate(${Math.round(position === i && at.x > -30 && at.x < innerWidth + 30 ? Math.max(l.half, Math.min(innerWidth - l.half, at.x)) : at.x)}px, ${Math.round(at.y)}px) translate(-50%, 0)`;
    l.box.hidden = at.z > 1;
  };
  w.planets.forEach((p, i) => {
    const f = front?.nodes[i];
    if (f) {
      if (f.gone || stage === "over") return;
      const armies = Object.entries(f.armies).map(([k, a]) => ({ ...fleet(a), color: all[+k], mine: +k === s })).filter((a) => a.total);
      return put(i, JSON.stringify([armies, compact]), () => fleetMarks(armies, compact), "fleets", -1.45);
    }
    const open = near?.has(i) ?? false, busy = (stage === "bell" || stage === "play") && w.host === i, chosen = mine.planet === i && stage === "choose", go = stage === "choose" ? 0 : count(seen!.choices, i), full = !tight || open || busy || selected === i || chosen || watch;
    const guest = !w.rules.economy || front || p.owner >= 0 ? "" : p.hidden ? "eye" : p.guest === "natives" ? "heart" : p.guest ? "swords" : "", comet = w.comet === i && stage === "choose";
    put(i, JSON.stringify([big || p.game, full, go, p.dark, chosen, guest, comet, p.find]), () => [...(p.dark ? [el("span", {}, "closed")] : [gameIcon(big || p.game)]), ...(w.rules.economy && !front ? [icon(p.kind), ...(p.find ? [icon(FIND_ICONS[p.find])] : []), ...(guest ? [icon(guest)] : []), ...(comet ? [icon("comet")] : [])] : []), ...(full ? [el("b", {}, planetName(i))] : []), ...(chosen ? [el("em", {}, "you go here")] : []), ...(go && stage !== "result" ? [el("em", {}, full ? `${go} ${go === 1 ? "goes" : "go"} here` : `${go}×`)] : [])], `${near && !open ? "far" : ""}${busy ? " busy" : ""}${p.dark ? " dark" : ""}`, -1.55);
  });
  w.sides.forEach((x, i) => {
    const a = front?.nodes[w.planets.length + i]?.armies[i], army = a && fleet(a), name = x.people.map((id) => (id === me ? "You" : seen!.people[id].name)).join(" & ");
    if (stage === "over" && !watch) return;
    const hide = compact && i !== s && (name.length > 6 || w.sides.length > 8);
    put(-1 - i, JSON.stringify([name, army, all[i], hide]), () => {
      const b = el("b", {}, name); b.style.color = all[i];
      if (!army?.total) return hide ? [] : [b];
      return [badge(army, all[i]), ...(hide ? [] : [b])];
    }, "home", -2.1);
  });
  // Point at the actual tap targets, even when a fleet badge is offset or a planet is empty.
  const marker = (i: number, exit: boolean) => {
    const key = w.planets.length + w.sides.length + i;
    put(key, "", () => [exit ? "EXIT" : "!"], exit ? "escape" : "risk", 0.2, mapIndex(i));
  };
  for (const risk of danger?.fleets ?? []) {
    marker(risk.at, false);
    if (selected === risk.at) for (const i of risk.exits) marker(i, true);
  }
  for (const [i, l] of marks) if (!used.has(i)) { l.box.remove(); marks.delete(i); }
}

// ---------------------------------------------------------------- every frame

function changed(before: Stage | ""): void {
  if (!seen) return;
  if (before === "play" && round.visiting) { round.visiting = ""; tone("reveal", 0.45); buzz(40); }
  const c = rules();
  if (stage !== "play" && stage !== "bell") view.land();
  if (stage === "choose") { selected = -1; mine = { ...mine, planet: -1, orders: [] }; flying = -1; send({ k: "sync" }); if (before) tone("reveal", 0.35); }
  if (stage === "bell" || (stage === "play" && before !== "bell")) { selected = -1; hud.panel = ""; if (!front) view.fly(seen, seen.choices, (id) => c.sideOf(id), stage === "play"); tone(stage === "bell" ? "bell" : "reveal", 0.6); }
  if (stage === "finale" || stage === "result") selected = -1;
  if (stage === "over") { hud.panel = ""; selected = -1; victory.start(); }
  else if (before === "over") victory.clear();
  if (stage === "result" && before === "play") flips.start(seen, me); else flips.stop();
  whole = false; fitKey = "";
}
/** What the camera shows: on a small screen only where you can go, until everybody has chosen. */
function aim(): void {
  // The menu hides the HUD. Its zero-sized dock would put the map above the screen.
  if (!seen || stage === "over" || menu?.visible || flips.running) return;
  const s = side(), close = small() && canChoose() && !whole, key = JSON.stringify([close, innerWidth, innerHeight, stage, front?.act, close ? [...rules().reach(s)] : 0, seen.war.planets.length]);
  if (key === fitKey) return;
  fitKey = key;
  const top = document.getElementById("top")!.getBoundingClientRect(), sides = $("sides").getBoundingClientRect(), dock = { top: innerHeight - Math.max($("dock").offsetHeight, $("turn").offsetHeight) - 12 }, flat = !upright(), wide = innerWidth >= 1000;
  view.inset = watch ? { left: 400, right: 250, top: 110, bottom: 30 } : flat ? { left: innerWidth > 1000 ? 330 : 236, right: wide ? sides.width + 24 : 130, ...(stage === "finale" && innerHeight <= 520 ? { top: 0, bottom: 6 } : { top: top.bottom - 6, bottom: innerHeight - dock.top }) } : { left: 0, right: 0, top: sides.bottom + 4, bottom: Math.max(innerHeight - dock.top + 8, stage === "choose" ? Math.min(250, innerHeight * 0.32) : Math.min(innerHeight * 0.55, innerHeight - ($("card").hidden ? dock : $("card").getBoundingClientRect()).top)) };
  // Reserve room for the fleet controls before the first tap, so targets stay put.
  if (!flat && !watch && stage === "finale") {
    view.inset.bottom = Math.min(330, Math.max(274, innerHeight * 0.43));
    $("card").style.setProperty("--fleet-space", `${view.inset.bottom}px`);
  }
  view.show(close ? [...rules().reach(s), ...rules().owned(s), -1 - s] : undefined);
}
let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  // The other game has the screen, so it also gets the graphics card.
  if (!round.frame) view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (session) { if (!session.update(admin!, { content: (c) => { content = c; dirty = true; }, phase: () => { dirty = true; } })) return; }
  else { if (!state.content || state.content === "{}") return; if (!content) { content = JSON.parse(state.content) as Content; speaker.volume = volume.value = content.view.main.volume; } }
  if (state.war !== warText) {
    warText = state.war;
    seen = warText ? JSON.parse(warText) as Seen : null;
    if (!seen) { victory.clear(); view.clear(); front = null; frontText = ""; stage = ""; hud.panel = ""; }
    dirty = true;
  }
  if (state.front !== frontText) { frontText = state.front; front = frontText ? JSON.parse(frontText) as Front : null; dirty = true; if (front && stage === "finale" && front.nodes[selected]?.gone) selected = -1; }
  const next = seen?.stage ?? "";
  if (next !== stage) { const before = stage; stage = next; changed(before); }
  showRound();
  visit.update(state.clock, 0, seen?.are ?? 0, stage === "wait" ? seen?.need : 0);
  if (round.visiting && seen) {
    shortVisit.hidden = breather();
    if (!shortVisit.hidden) {
      setText(waitingFor, stage === "choose" ? `You go to ${planetName(mine.planet)}` : gameName(seen.round?.game ?? ""));
      setText(returnWhen, stage === "choose" ? "Back at the ten-second bell" : "Back when the game ends");
    }
    aboardReady.hidden = stage !== "chapter";
    if (!aboardReady.hidden) {
      const ready = seen.go.includes(me);
      aboardReady.disabled = ready;
      setText(aboardReady, `${ready ? "Ready" : "Go on"} · ${readyCount(seen)}/${seen.are}`);
    }
  }
  if (stage === "chapter" && state.clock > 0 && state.clock <= 10 && lastTick > 10) { tone("bell", 0.6); buzz(40); }
  if (state.clock !== lastTick) { lastTick = state.clock; dirty = true; if (stage === "choose" && lastTick >= 0 && !round.frame) { tone(lastTick === content!.world.main.bell ? "bell" : "tick", 0.5); if (mine.planet < 0 && side() >= 0) buzz(40); } }
  document.body.classList.toggle("war", !!seen); document.body.classList.toggle("fight", stage === "finale");
  if (session) { updateMenu(); menu!.update(state as never, content as never, me); }
  music.update(stage === "choose", state.clock, musicOn && !document.hidden && !round.frame && !menu?.visible && !story.open, stage === "over");
  if (dirty) {
    danger = warning(stage === "finale" ? front : null, state.clock, watch ? -1 : side());
    const cue = holeSound.update(front, state.clock, danger);
    if (cue && !document.hidden && !round.frame) {
      tone(cue, cue === "tick" ? 0.46 : 0.6);
      if (cue === "alarm") buzz(70);
    }
  }
  if (round.frame) return;
  if (seen && flips.running) {
    if (flips.update(view, { color: (k) => colors()[k], name: (k) => (k === side() ? "You" : seen!.war.sides[k].people.map((id) => seen!.people[id].name).join(" and ")), head: (id) => { const e = el("i", { className: "gh-head" }, portrait(face(id), content!.skins[seen!.people[id]?.skin ?? ""])); e.style.setProperty("--c", face(id)); return e; } })) { dirty = true; fitKey = ""; }
  }
  hud.hold = flips.running;
  if (seen && dirty) {
    dirty = false;
    const s = side(), eager = canChoose();
    view.update(flips.veil(seen), front, colors(), content!.skins, Object.fromEntries(Object.keys(seen.people).map((id) => [id, face(id)])), { reach: eager ? new Set(rules().reach(s)) : new Set(), mine: eager ? mine.planet : -1, selected, targets: stage === "finale" ? targets() : new Set(), routes: eager ? [...(mine.planet >= 0 ? [{ from: -1 - s, to: mine.planet, you: true }] : []), ...seen.war.sides[s].fleets.flatMap((at, k) => { const to = mine.orders[k] ?? at; return to === at ? [] : [{ from: at < 0 ? -1 - s : at, to: to < 0 ? -1 - s : to, you: false }]; })] : [] });
    if (stage === "over" && front) victory.update(seen, front, battle, me, watch, isHost(), face, content!.skins);
    hud.update({ seen, front, mine, me, side: s, clock: state.clock, colors: colors(), selected, share, watch, battle, fleet: flying, host: isHost() }, danger);
  }
  if (seen && (stage === "over" || story.open)) story.update(taleOf({ seen, front, mine, me, side: side(), clock: state.clock, colors: colors(), selected, share, watch, battle, fleet: flying, host: isHost() }), isHost());
  else if (!seen && story.open) { story.open = false; $("story").hidden = true; document.body.classList.remove("story"); }
  if (!seen && watch) $("top").replaceChildren(el("b", {}, battle ? "Last Battle" : "War"), el("span", {}, state.winner ? `Last time: ${state.winner}` : "Nobody has started yet"));
  aim();
  if (!victory.root.hidden && !story.open && !menu?.visible) { view.render(dt, victory.podium); return; }
  view.render(dt);
  drawLabels();
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { war: { room, state, view, menu, hud, send, tap, seen: () => seen, front: () => front, mine: () => mine, side, stage: () => stage, reach: () => rules().reach(side()), round: () => round.frame } });
