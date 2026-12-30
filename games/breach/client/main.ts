import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { volume } from "../../../core/client/audio.ts";
import { COLORS, TEAM_COLORS, colorOf, skinOf as clothesOf } from "../../../core/client/character.ts";
import { TEAM_NAMES } from "../../../core/shared/config.ts";
import { el, setText } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { pointed } from "../../../core/client/frame.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu, type MenuContent, type MenuOptions } from "../../../core/client/menu.ts";
import { padOn, stick } from "../../../core/client/pad.ts";
import { roundMusic } from "../../../core/client/round-music.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { Session, lightAt, mirror, save, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { BLOCKS, CELL, buildCave, built, fallen, freeWay, inTheWay, isSafe, passable, rolls, teamOf, whyNotHere } from "../cave.ts";
import { heldByWall } from "../events.ts";
import { store } from "../library.ts";
import { RADIUS, openSwing, seatFor, stepPlayer, swingBlock, type Mover, type MoveWorld, type Track } from "../move.ts";
import { lessonOf } from "../practice.ts";
import { railsOf, type Rail } from "../rails.ts";
import { IDLE, Input, PREDICTED, SPIRIT, SYNC, bagOf, type BreachState, type CellsMessage, type Command, type Fx, type Player } from "../schema.ts";
import { KINDS, bagSize, isBuild, type Build, type Content, type Kind, type LevelDef } from "../spec.ts";
import { padAim } from "./controls.ts";
import { highlight } from "./highlight.ts";
import { BreachHud } from "./hud.ts";
import { impact } from "./impact.ts";
import { BreachMusic, moodOf } from "./music.ts";
import { RideSign } from "./ride.ts";
import { rulesOf } from "./rules.ts";
import { SKINS, SKIN_CHOICES, dress, say as sayIn, skinOf } from "./skins.ts";
import { teamsIn } from "../../../core/shared/split.ts";
import { initTones, setTones, tone } from "./sounds.ts";
import { Spirits } from "./spirits.ts";
import { Touch } from "./touch.ts";
import { BreachView, type Known } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
await loadModels();
const session = await Session.join<BreachState, Content>("breach"), { room, me } = session, match = session.state;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
const view = new BreachView(canvas); let thud = 0;
view.clack = (x, y) => { const p = state.players.get(me); if (p) tone("clack", 0.5 * Math.max(0, 1 - Math.hypot(p.x - x, p.y - y) / 14)); };
view.thud = (near) => { const t = performance.now(); if (t > thud) { thud = t + 90; tone("knock", 0.25 + near * 0.45); } };
/** The settings as the skin of this match shows them, and as they are. The numbers are the same. */
let dressed: Content | null = null, raw: Content | null = null;
/** What you know of the mountain of the match. */
let own: Known | null = null;
/** What is on the screen now: the match, or in practice the lesson. */
let state = match, content: Content | null = null, known: Known | null = null, last = performance.now();
const self = () => state.players.get(me)!;
const live = () => !menu.visible && state.phase !== "lobby" && !!self()?.inGame;
const levelOf = () => content!.levels[state.level] ?? Object.values(content!.levels)[0];
const cellAt = (x: number, y: number) => (!known || x < 0 || y < 0 || x >= known.w || y >= known.h ? CELL.BEDROCK : known.cells[Math.floor(y) * known.w + Math.floor(x)]);
const sees = (x: number, y: number) => cellAt(x, y) !== CELL.UNKNOWN;
/** What stops an arrow of yours, and what stops a bomb. */
const STOPS = {
  shoot: (x: number, y: number) => !passable(cellAt(x, y)),
  bomb: (x: number, y: number) => ([CELL.WALL, CELL.BEDROCK] as number[]).includes(cellAt(x, y)),
};
const say = (text: string) => (content ? sayIn(skinOf(content), text) : text);

// ---------------------------------------------------------------- what the server tells

room.onMessage("cells", (m: CellsMessage) => {
  own = learn(own, m, !lesson);
  if (!lesson) known = own;
});
/** A map with what is new in it, also in the picture when that is where you are. */
function learn(k: Known | null, m: CellsMessage, seen = true): Known | null {
  if ("all" in m) { k = { w: m.w, h: m.h, cells: Uint8Array.from(m.all), rails: m.rails }; if (seen && content) view.setMap(k, levelOf(), content); }
  else if (k) { m.at.forEach((i, n) => { k!.cells[i] = m.to[n]; }); if (seen) view.changed(m.at); }
  return k;
}
// Ask for the full team map again after missing tile changes.
session.onResume(() => { own = null; if (!lesson) known = null; });
let peek = 0;
/** The last knockout. When the match ends right after it, everybody gets to see it again from close by. */
let blow: { x: number; y: number; at: number } | null = null;
function show(f: Fx): void {
  if (f.k === "ko") blow = { x: f.x, y: f.y, at: performance.now() };
  if (f.k === "spirit") spirits.event(f, state, me);
  if (f.k === "peek") peek = performance.now() + (Object.values(content!.goods).find((g) => g.kind === "peek")?.power ?? 5) * 1000;
  if (!known) return;
  impact(f, { view, state, content: content!, known, me });
  hud.event(f, { state, content: content!, me, view, known });
}
room.onMessage("fx", (list: Fx[]) => { if (content && !lesson) for (const f of list) { if ("x" in f && sees(f.x, f.y)) replay.event(f); show(f); } });

// The room owns the clock and who is ready. Only this browser sees the practice game.
let lesson: ReturnType<typeof lessonOf> | null = null;
/** Nobody holds anything, and nothing is being made. */
const drop = (): void => { held.clear(); tapped.clear(); acts.length = 0; building = null; lastAct = 0; touch.release(); hud.reset(); blow = null; };
const practice = new Practice(() => { drop(); return lessonOf(match, dressed!, me, show, (m) => { if ("all" in m) view.sweep(); known = learn(known, m); }); }, () => { drop(); known = own; if (own) view.setMap(own, levelOf(), dressed!); });

// ---------------------------------------------------------------- controls

const KEYS: Record<string, string> = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", Space: "dash", KeyQ: "bomb", MouseLeft: "use", MouseRight: "shoot" };
const held = new Set<string>(), tapped = new Set<string>(), touch = new Touch(), down = (k: string) => (touch.active ? touch.down(k) : held.has(k) || tapped.has(k));
let mouse = { x: innerWidth / 2, y: innerHeight / 2 }, building: Build | null = null, aimAt = { x: 0, y: 0 };
/** Where an arrow goes. With a controller right at somebody close to that line, like with a thumb on a phone. */
let arrowAt = aimAt;
/** Orders for the forge that still have to be sent. Each takes one step, with an empty one after it. */
const acts: { act: number; at?: { x: number; y: number } }[] = [];
const spirits = new Spirits((color) => acts.push({ act: SPIRIT + color }));
const press = (k: string) => { held.add(k); tapped.add(k); };

/** Asks to put what you are building on the block at this point. */
function place(at: { x: number; y: number }): void { if (building && live()) acts.push({ act: KINDS.indexOf(building) + 1, at: { x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5 } }); }
touch.onTap = (x, y) => place(view.pointAt(x, y));
touch.onPlace = () => place(aimAt);
touch.onStop = () => { building = null; };
touch.onMake = () => { if (live() && self().alive && state.phase === "playing") hud.wheel.toggle(); };
function choose(k: Kind): void {
  if (!live() || !self().alive || state.phase !== "playing") return;
  if (isBuild(k)) { building = building === k ? null : k; hud.wheel.close(); return; }
  building = null;
  acts.push({ act: KINDS.indexOf(k) + 1 });
}
addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).matches?.("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (building && e.code === "MouseLeft") return place(aimAt);
  if (building && e.code === "MouseRight") { building = null; return; }
  const k = KEYS[e.code];
  if (k) { e.preventDefault(); if (!e.repeat) press(k); return; }
  if (e.repeat) return;
  if (e.code === "KeyZ") view.zoom = view.zoom < 14 ? 15 : view.zoom < 21 ? 22 : content?.view.main.zoom ?? 9.6;
  if (e.code === "KeyT") admin.toggle();
  if (e.code === "KeyE" || e.code === "Tab") { e.preventDefault(); touch.onMake(); }
  if (e.code === "Escape") { if (hud.wheel.open) hud.wheel.close(); else if (building) building = null; else menu.open = !menu.open; }
  if (e.code.startsWith("Digit")) { const g = KINDS[Number(e.code.slice(5)) - 1]; if (g) choose(g); }
});
addEventListener("keyup", (e) => { held.delete(KEYS[e.code]); });
addEventListener("blur", () => { held.clear(); tapped.clear(); });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointermove", (e) => { mouse = pointed(e); });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom = Math.max(9, Math.min(30, view.zoom * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002))); }, { passive: false });
canvas.addEventListener("pointerdown", (e) => {
  (document.activeElement as HTMLElement | null)?.blur();
  mouse = pointed(e);
  if (building) {
    if (e.button === 0) place(view.pointAt(mouse.x, mouse.y));
    else building = null;
    return;
  }
  press(e.button === 2 || e.ctrlKey ? "shoot" : "use");
});
addEventListener("pointerup", (e) => { if (e.button === 2) held.delete("shoot"); else { held.delete("use"); held.delete("shoot"); } });
startSound(initTones);
const music = new BreachMusic();
roundMusic.own(() => music.quiet());
/** The lobby has its own tune, and Musical Statues its own march that everybody has to hear stop. */
const musical = () => self().inGame && roundMusic.allowed();
addEventListener("click", (e) => { if (touch.active && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, true);

// ---------------------------------------------------------------- menu

/** What a mountain may look like. Every round digs a new one. */
const teamsNow = () => teamsIn(dressed!.modes[match.mode] ?? Object.values(dressed!.modes)[0], match.split);
const levelMap = (l: LevelDef, c: Content): SVGSVGElement => drawing(JSON.stringify([l, c.blocks, teamsNow(), skinOf(c)]), () => {
  const { colors: { map }, hazard } = SKINS[skinOf(c)];
  const cave = buildCave(l, rngFrom(3), teamsNow()), color = (k: number) => (teamOf(k) ? TEAM_COLORS[teamOf(k)] : k === CELL.WALL ? map.wall : k === CELL.FLOOR ? map.floor : k === CELL.HAZARD ? hazard.map : k === CELL.IRON || k === CELL.GEM || k === CELL.STONE || k === CELL.WOOD ? c.blocks[BLOCKS[k]].blockColor : "");
  return { viewBox: `0 0 ${cave.w} ${cave.h}`, svg: `<rect width="${cave.w}" height="${cave.h}" fill="${map.rock ?? l.floorColor}"/>` + [...cave.cells].map((k, i) => (color(k) ? `<rect x="${i % cave.w}" y="${Math.floor(i / cave.w)}" width="1.05" height="1.05" fill="${color(k)}"/>` : "")).join("") };
});
// The menu itself plays how the game goes, so the text does not open by itself.
save("breach-help", "seen");
const help = new Help("breach");
/** The three plays, in the window with the explanation. The text comes out when you ask for it. */
const PLAYS = ["Dig and carry it home", "Make better gear", "Break their core"], cards = [0, 1, 2].map(() => { const c = el("canvas", {}), b = el("b", {}); return { c, b, root: el("div", { className: "card" }, el("i", {}), c, b) }; });
const helpBox = document.getElementById("help")!, plays = el("div", { className: "plays" }, ...cards.map((c) => c.root)), more = el("button", { className: "more", onclick: () => { const on = helpBox.classList.toggle("all"); more.textContent = on ? "Less" : "More"; } }, "More");
let helped = false;
/** The play in the menu, and the three in the explanation, with your own character. */
function playStory(p: Player, now: number): void {
  if (!plays.isConnected) helpBox.prepend(plays, more);
  const open = !helpBox.hidden; if (!open && !menu.visible) { helped = false; return; }
  const c = clothesOf(dressed as never, p), who = { coat: colorOf(p), own: COLORS[p.color % COLORS.length], hat: c.hat, accent: c.accent, foe: p.team === 1 ? 2 : 1, gem: dressed!.blocks.gem.blockColor };
  const part = view.story(open ? cards.map((k) => k.c) : [portrait], who, now, open !== helped); helped = open;
  cards.forEach((k, n) => { setText(k.b, say(PLAYS[n])); k.root.classList.toggle("on", n === part); });
  setText(caption, `${part + 1}. ${say(PLAYS[part])}`);
}
/** Settings that change how a clan works together. Like all settings of the match, only the host can change them. */
interface Choice { title: string; note: () => string; now: () => unknown; options: [string, unknown][]; set: (v: unknown) => void }
const main = (key: string) => (value: unknown) => room.send("content", { op: "set", group: "world", id: "main", key, value });
const CHOICES: Choice[] = [
  { title: "Skin", note: () => "How everything looks, sounds and is called. The rules stay the same.", now: () => skinOf(dressed!), options: SKIN_CHOICES, set: main("skin") },
  { title: "Materials", note: () => (dressed!.world.main.materials === "shared" ? "One pile for the whole clan." : "What you dig up is yours."), now: () => dressed!.world.main.materials, options: [["Shared", "shared"], ["Personal", "personal"]], set: main("materials") },
  { title: "Gear", note: () => (dressed!.world.main.gear === "shared" ? "Forge something, and your whole clan gets it. It costs more in a bigger clan." : "What you forge is only for you."), now: () => dressed!.world.main.gear, options: [["Shared", "shared"], ["Personal", "personal"]], set: main("gear") },
  { title: "Surprises", note: () => ({ both: "Before the wall falls, the ground may shake and gems may appear. The same for every clan.", quake: "Earthquakes open new tunnels before the wall falls.", vein: "Gem veins appear before the wall falls.", off: "Nothing happens before the wall falls." })[dressed!.world.main.events], now: () => dressed!.world.main.events, options: [["Both", "both"], ["Earthquakes", "quake"], ["Gem veins", "vein"], ["Off", "off"]], set: main("events") },
];
const choices = CHOICES.map((c) => ({ c, title: el("h2", {}, c.title), note: el("p", { className: "note" }), buttons: c.options.map(([label, v]) => el("button", { onclick: () => c.set(v) }, label)) }));
function showChoices(may: boolean): void {
  for (const { c, title, note, buttons } of choices) {
    const now = c.now(), text = say(c.note());
    setText(title, say(c.title));
    if (note.textContent !== text) note.textContent = text;
    buttons.forEach((b, i) => { b.disabled = !may; b.classList.toggle("on", c.options[i][1] === now); });
  }
}
const hud = new BreachHud(() => { menu.open = true; }, choose);
const menuOptions: MenuOptions = { game: "breach", store, points: "knockouts", minutes: (m: Content["modes"][string]) => (m.prepare + m.fight + m.collapse / 2) * (3 * m.winsNeeded - 1) / 120, classes: "Clan member", map: levelMap as never, mapNeeds: (c: Content) => [c.blocks, teamsNow(), skinOf(c)], extra: [...choices.flatMap(({ title, note, buttons }) => [title, el("div", { className: "chips" }, ...buttons), note])], help: () => help.toggle(true) };
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, menuOptions);
// In place of the character of the other games.
const portrait = el("canvas", { className: "portrait" });
const caption = el("b", {}), show3 = el("button", { className: "story", onclick: () => help.toggle(true) }, portrait, caption);
// Upright it comes first, because the rest of that column is far down.
const tall = matchMedia("(max-width: 1000px) and (min-height: 521px)"), putStory = (): void => { document.querySelector(tall.matches ? "#menu .mid, #menu .stage" : "#menu .you")!.prepend(show3); };
tall.addEventListener("change", putStory); putStory();
const admin = new Admin({ store, ...session.console, content: () => raw! });

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], snap: 3 });
const input = (room as any).input({ type: Input });
const world: MoveWorld = {
  get rules() { return dressed!.world.main; },
  get frozen() { return match.phase === "countdown" || match.phase === "lobby" || heldByWall(match, prepare(), dressed!.world.main); },
  get self() { return match.players.get(me)!; }, get team() { return match.players.get(me)!.team; }, bow: () => match.players.get(me)!.bow > 0, others: () => match.players.values() as never, track: trackNow,
  solid: (x, y) => !passable(cellAt(x, y)) || (free && fallen(x, y, known!.w, known!.h, state.safe)),
  hazard: (x, y) => cellAt(x, y) === CELL.HAZARD,
};
let rails: Rail[] = [], railsFrom: number[] | null = null;
/** The rails of your own clan, as the server has them. */
function trackNow(): Track | null {
  const p = match.players.get(me)!, cart = match.carts.get(String(p.team)), steps = own?.rails[p.team];
  if (!cart || !own || !steps || match.safe < 1) return null;
  if (steps !== railsFrom) { railsFrom = steps; rails = railsOf(steps, own.w); }
  const { cells } = own;
  return { rails, free: (n) => n >= 0 && n < rails.length - 1 && rolls(cells[rails[n].i], p.team), cart: () => ([...match.players.values()].some((o) => o !== p && o.riding && o.alive && o.inGame && o.team === p.team) ? null : cart.s) };
}
const rideSign = new RideSign(() => touch.dash());
/** The cart, when a dash takes you into it right now. */
const seatNow = () => {
  if (lesson || !mine || building || state.phase !== "playing" || !live() || !self().alive || match.carts.get(String(self().team))?.home) return null;
  const { x, y } = touch.active ? touch.heading() : keysWay();
  return seatFor(mine.state as Mover, x * mirror, y, world);
};
const keysWay = () => stick() ?? ({ x: Number(down("right")) - Number(down("left")), y: Number(down("down")) - Number(down("up")) });
/** Do you stand in the part of the cave that is still there? */
let free = false;
const prepare = () => (content!.modes[state.mode] ?? Object.values(content!.modes)[0]).prepare;
let mine: any = null, asked = 0, lastAct = 0, tremor = 0;
function pos(p: Player): { x: number; y: number; aim: number } {
  const { x, y } = lesson ? practice.at([...state.players].find(([, q]) => q === p)![0], p) : { x: predict.value(p, "x"), y: predict.value(p, "y") };
  return { x, y, aim: p === self() && p.alive && live() ? Math.atan2(aimAt.y - y, aimAt.x - x) : p.aim };
}
const atForge = () => {
  const p = self();
  if (!known) return false;
  const f = known.cells.indexOf(built(p.team, "forge"));
  return f >= 0 && Math.hypot(f % known.w + 0.5 - p.x, Math.floor(f / known.w) + 0.5 - p.y) <= content!.world.main.forgeReach;
};

let over = 0, final = 0, watched = "", watchUntil = 0, downAt = 0;
const FINAL = 1250, SETTLE = 750;
/** Whom you look at while you wait: somebody of your clan, rather in a fight. Your own place comes back in time for you. */
function company(p: Player, now: number): Player | undefined {
  if (p.alive || !p.inGame || state.phase !== "playing") { downAt = 0; watched = ""; return undefined; }
  downAt ||= now;
  if (now - downAt < 1000 || ((state.cores[p.team] > 0 || p.lives > 0) && p.back < 0.9)) return undefined;
  const good = (q: Player) => q.inGame && q.alive && (q.team === p.team || state.open);
  let best = state.players.get(watched);
  if (!best || !good(best) || now > watchUntil) {
    let low = Infinity; best = undefined;
    for (const [id, q] of state.players) {
      if (!good(q)) continue;
      let foe = 9; for (const o of state.players.values()) if (o.inGame && o.alive && o.team !== q.team) foe = Math.min(foe, Math.hypot(o.x - q.x, o.y - q.y));
      const cost = Math.hypot(q.x - p.x, q.y - p.y) + foe * 3 + (q.team === p.team ? 0 : 25); if (cost < low) { low = cost; best = q; watched = id; }
    }
    watchUntil = now + 3500;
  }
  return best;
}
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { raw = c; dressed = dress(c); if (!lesson) content = dressed; document.body.dataset.skin = skinOf(c); setTones(skinOf(c)); menuOptions.classes = say("Clan member"); view.zoom ||= c.view.main.zoom; view.shake = c.view.main.shake; if (known) view.setMap(known, levelOf(), dressed); }, phase: () => { building = null; hud.reset(); } })) return;
  lesson = practice.update();
  // In practice everything on the screen comes from the lesson, and the match only hears that you do nothing.
  state = lesson?.sim.state ?? match; content = lesson?.sim.content ?? dressed;
  const p = self(), real = match.players.get(me)!;
  const mode = content!.modes[state.mode] ?? Object.values(content!.modes)[0];
  const cave = mode.prepare + mode.fight - state.timer;
  music.update(skinOf(content!), p.inGame ? moodOf(state, mode.prepare, content!.world.main) : null, musical(), cave > 0 ? cave : cave + mode.collapse);
  mine ??= predict.reconciler(real, { input, fields: PREDICTED, step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, world, ctx.dt), smoothMs: 50, snap: 3 });

  const steps = predict.tick(now), on = live() && p.alive;
  for (let i = 0; i < steps; i++) {
    free = !lesson && state.safe < 1 && !!known && isSafe(mine.state.x, mine.state.y, known.w, known.h, state.safe);
    const s = lesson ? p : mine.state as Mover, { x, y } = touch.active ? touch.axis() : keysWay(), n = Math.max(1, Math.hypot(x, y)), d: Command = lesson ? { ...IDLE } : input.data;
    Object.assign(d, IDLE);
    if (on) Object.assign(d, { mx: Math.fround(x / n * mirror), my: Math.fround(y / n), use: !building && down("use"), shoot: down("shoot"), bomb: down("bomb"), dash: down("dash") });
    // The screen says that a dash takes you into the cart, so it goes there.
    const into = d.dash ? seatNow() : null;
    if (into && (into.dx || into.dy)) { d.mx = Math.fround(into.dx); d.my = Math.fround(into.dy); }
    // The map may have been sent before this page was listening.
    const lost = !own && now - asked > 500 && !lastAct; if (lost) asked = now;
    if (lost && !lesson) acts.unshift({ act: SYNC });
    const order = lastAct ? undefined : acts.shift(), to = order?.at ?? (d.shoot && !d.bomb ? arrowAt : aimAt);
    lastAct = d.act = order?.act ?? 0;
    d.aim = Math.fround(on ? Math.atan2(to.y - s.y, to.x - s.x) : p.aim);
    d.dist = Math.fround(Math.min(60, Math.hypot(to.x - s.x, to.y - s.y)));
    if (lesson) { practice.step(d, 1 / TICK_RATE); Object.assign(input.data, IDLE, { aim: real.aim, act: lost ? SYNC : 0 }); }
    input.send();
    tapped.clear();
  }

  help.set(rulesOf(content!, state, touch.active));
  showChoices(real.host || match.openAdmin);
  menu.update(match as never, dressed as unknown as MenuContent, me);
  document.getElementById("plates")!.hidden = menu.visible;
  if (!known) return;
  const at = pos(p), lobby = state.phase === "lobby" || !p.inGame;
  const R = content!.world.main, enemies = [...state.players.values()].filter((e) => e.inGame && e.alive && e.team !== p.team).map(pos).filter((e) => sees(e.x, e.y)).map((e) => ({ x: e.x - at.x, y: e.y - at.y }));
  const reaches = (what: "shoot" | "bomb", far: number) => enemies.filter((e) => { const d = Math.hypot(e.x, e.y); return d <= far && freeWay(at.x, at.y, Math.atan2(e.y, e.x), d, STOPS[what]) >= d; });
  const targets = { shoot: reaches("shoot", R.arrowRange), bomb: reaches("bomb", R.bombThrow) };
  const seat = on && !hud.wheel.open ? seatNow() : null;
  const to = touch.update({ enemies, targets, flying: R.arrowRange, building: !!building, reach: R.buildReach, bow: p.bow > 0, bombs: p.bombs, throwing: R.bombThrow, dashing: p.dashCd / R.dashCooldown, words: { dash: seat ? say("Ride") : "Dash", shoot: say("Bow"), bomb: say("Bomb") } }, on && state.phase !== "results");
  touch.makes(say("Forge"));
  const walk = keysWay(), pad = touch.active ? null : padAim({ x: walk.x * mirror, y: walk.y }, !!building, R.buildReach, R.bombThrow);
  const goal = touch.active ? to : pad?.to, foe = pad && touch.near(pad.to);
  aimAt = goal ? { x: at.x + goal.x, y: at.y + goal.y } : view.pointAt(mouse.x, mouse.y);
  arrowAt = foe ? { x: at.x + foe.x, y: at.y + foe.y } : aimAt;
  if (!p.alive) building = null;
  const c = { x: Math.floor(aimAt.x) + 0.5, y: Math.floor(aimAt.y) + 0.5 };
  playStory(p, now);
  if (building && on) {
    const i = Math.floor(c.y) * known.w + Math.floor(c.x);
    const ok = Math.hypot(c.x - at.x, c.y - at.y) <= R.buildReach && !whyNotHere(building, cellAt(c.x, c.y), i, known.rails[p.team])
      && ![...state.players.values()].some((q) => q.alive && q.inGame && (q.team === p.team || sees(q.x, q.y)) && inTheWay(building!, cellAt(c.x, c.y), Math.floor(c.x), Math.floor(c.y), q === p ? at : pos(q), RADIUS, q.team === p.team));
    view.setGhost({ ...c, what: building, ok }, TEAM_COLORS[p.team]);
  } else view.setGhost(null);
  const shot = touch.aiming, angle = shot ? Math.atan2(shot.to.y, shot.to.x) : 0;
  // With somebody right in front of you the mark is in the way, unless something stands between you and them.
  const pick = on && state.phase === "playing" && (lesson || !world.frozen) && !building && !hud.wheel.open && !shot && !down("shoot")
    && !enemies.some((e) => Math.hypot(e.x, e.y) < 2 && openSwing(at, { x: at.x + e.x, y: at.y + e.y }, known!.cells, known!.w));
  view.setMark(pick ? swingBlock(pos(p), p.team, R.swingReach, known.cells, known.w) : -1);
  // A controller has no cursor, so whoever aims with it sees where the arrow or the bomb goes.
  const ray = pad?.held && on && !building && !hud.wheel.open && (p.bombs || p.bow) ? pad.to : null, way = ray ? Math.atan2(ray.y, ray.x) : 0;
  if (ray) view.setAim(at, { angle: way, far: freeWay(at.x, at.y, way, p.bombs ? Math.hypot(ray.x, ray.y) : R.arrowRange, STOPS[p.bombs ? "bomb" : "shoot"]), wide: p.bombs ? R.bombRadius : 0 });
  else view.setAim(at, shot && { angle, far: freeWay(at.x, at.y, angle, Math.hypot(shot.to.x, shot.to.y), STOPS[shot.what]), wide: shot.what === "bomb" ? R.bombRadius : 0 });
  const visited = spirits.update(state, p), following = visited ?? company(p, now), home = !p.alive && !following && downAt && now - downAt > 1000 ? view.coreAt(p.team) : null;
  view.glide = !p.alive;
  view.update(state, me, pos, dt, following ? pos(following) : home ?? at, lobby || now < peek, sees, (q) => Math.min(1, bagOf(q) / bagSize(content!.world.main, q.pick)));
  replay.frame(match, view.camera, view.renderer);
  // A moment after the last blow you are in the hall of the clan that won.
  if (state.phase !== "results") over = final = 0; else if (!over) { over = now; if (blow && now - blow.at < 900) { final = now + FINAL + SETTLE; view.last(blow.x, blow.y, FINAL / 1000); } }
  view.celebrate(over && now > Math.max(over, final) + 900 && !menu.visible ? TEAM_NAMES.findIndex((n) => !!n && state.winner.startsWith(n)) : 0, state);
  document.body.classList.toggle("final", now < final);
  spirits.place(state, view, pos);
  hud.update({ state, content: content!, me, known, view, pos, sees, building, atForge: atForge(), touch: touch.active, down, final: now < final, step: lesson?.sim.step ?? null }, dt);
  rideSign.show(seat && sees(seat.x, seat.y) ? view.toScreen(seat.x, seat.y, 1.15) : null, say("Ride"));
  lightAt(view.toScreen(at.x, at.y, 0.5));
  // Not through the wall, and not where your clan has never been.
  showLaws(view.camera, (id) => { const q = state.players.get(id), o = q?.alive ? pos(q) : null; return o && (q!.team === p.team || sees(o.x, o.y)) ? o : null; }, 1.1);
  // The last seconds before the wall falls: it groans, more and more often.
  const left = state.phase === "playing" && !state.open ? (content!.modes[state.mode]?.prepare ?? 0) - state.timer : 99;
  view.strain = Math.max(0, Math.min(1, 1 - left / 12));
  // The clock of the server comes in steps, and a camera needs a smooth one.
  const t = state.phase === "playing" ? state.timer - prepare() : -99, mineT = view.since + dt; view.since = Math.abs(mineT - t) < 0.3 ? mineT + (t - mineT) * 0.08 : t;
  if (view.strain > 0 && now > tremor) { tremor = now + 1900 - view.strain * 1350; view.fx.shake(0.18 + view.strain * 0.4); tone("rumble", 0.35 + view.strain * 0.5); }
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { breach: { room, state: match, view, menu, lesson: () => lesson, fx: (f: Fx) => show(f), touch, choose, held, acts, volume, me, known: () => known, content: () => content, aim: () => aimAt, mouse: (x: number, y: number) => { mouse = { x, y }; } } });
