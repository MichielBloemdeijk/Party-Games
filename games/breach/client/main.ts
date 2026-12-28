import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { volume } from "../../../core/client/audio.ts";
import { COLORS, TEAM_COLORS, colorOf } from "../../../core/client/character.ts";
import { el, setText, toast } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help } from "../../../core/client/help.ts";
import { Menu, type MenuContent, type MenuOptions } from "../../../core/client/menu.ts";
import { loadModels } from "../../../core/client/models.ts";
import { Session, lightAt, mirror, saved, showLaws, startSound } from "../../../core/client/session.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { BLOCKS, CELL, buildCave, freeWay, passable, teamOf } from "../cave.ts";
import { store } from "../library.ts";
import { stepPlayer, type Mover, type MoveWorld } from "../move.ts";
import { IDLE, Input, PREDICTED, SPIRIT, SYNC, type BreachState, type CellsMessage, type Command, type Fx, type Player } from "../schema.ts";
import { KINDS, MATERIALS, isBuild, type Build, type Content, type Kind, type LevelDef } from "../spec.ts";
import { BreachHud } from "./hud.ts";
import { rulesOf } from "./rules.ts";
import { SKINS, SKIN_CHOICES, dress, say as sayIn, skinOf } from "./skins.ts";
import { initTones, setTones, tone } from "./sounds.ts";
import { Spirits } from "./spirits.ts";
import { Touch } from "./touch.ts";
import { BreachView, type Known } from "./view.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
await loadModels();
const session = await Session.join<BreachState, Content>("breach"), { room, state, me } = session;
const view = new BreachView(canvas);
/** The settings as the skin of this match shows them, and as they are. The numbers are the same. */
let content: Content | null = null, raw: Content | null = null, known: Known | null = null, last = performance.now();
const self = () => state.players.get(me)!;
const live = () => !menu.visible && state.phase !== "lobby" && !!self()?.inGame;
const levelOf = () => content!.levels[state.level] ?? Object.values(content!.levels)[0];
const cellAt = (x: number, y: number) => (!known || x < 0 || y < 0 || x >= known.w || y >= known.h ? CELL.BEDROCK : known.cells[Math.floor(y) * known.w + Math.floor(x)]);
const sees = (x: number, y: number) => cellAt(x, y) !== CELL.UNKNOWN;
/** What stops an arrow of yours, and what stops a bomb. */
const STOPS = {
  shoot: (x: number, y: number) => !passable(cellAt(x, y), self().team),
  bomb: (x: number, y: number) => ([CELL.WALL, CELL.BEDROCK] as number[]).includes(cellAt(x, y)),
};
const nearMe = (x: number, y: number) => { const p = self(); return p ? Math.max(0, 1 - Math.hypot(p.x - x, p.y - y) / 18) : 0; };

const say = (text: string) => (content ? sayIn(skinOf(content), text) : text), colors = () => SKINS[skinOf(content!)].colors;

// ---------------------------------------------------------------- what the server tells

// The server only knows the words of the dwarves. The core has just shown this one.
room.onMessage("toast", (t: string) => { const now = say(t); if (now !== t) toast(now); });
room.onMessage("cells", (m: CellsMessage) => {
  if ("all" in m) { known = { w: m.w, h: m.h, cells: Uint8Array.from(m.all) }; if (content) view.setMap(known, levelOf(), content); }
  else if (known) { m.at.forEach((i, n) => { known!.cells[i] = m.to[n]; }); view.changed(m.at); }
});
let peek = 0;
function show(f: Fx): void {
  const place = "i" in f && known ? { x: f.i % known.w + 0.5, y: Math.floor(f.i / known.w) + 0.5 } : "x" in f ? f : { x: 0, y: 0 }, near = nearMe(place.x, place.y);
  const colorAt = (c: number) => content!.blocks[BLOCKS[c] ?? ""]?.blockColor ?? "#8a5c33";
  switch (f.k) {
    case "spirit": spirits.event(f, state, me); break;
    case "chip": view.chip(f.i, f.left); view.fx.burst(place.x, 0.8, place.y, 4, colorAt(cellAt(place.x, place.y)), { speed: 2, up: 3, size: 0.11 }); tone("dig", 0.5 * near); break;
    case "gone": {
      view.fx.burst(place.x, 0.5, place.y, 14, colorAt(f.was), { speed: 3, up: 4, size: 0.2 });
      tone("gone", 0.5 * near);
      const loot = content!.blocks[BLOCKS[f.was] ?? ""], got = loot ? MATERIALS.filter((m) => loot[m]).map((m) => `+${loot[m]} ${say(m === "gem" && loot[m] > 1 ? "gems" : m)}`).join(" ") : "";
      if (got && f.id === me) { hud.float(view, place.x, place.y, got, loot.blockColor); tone("loot", 0.35); }
      break;
    }
    case "built": view.fx.burst(place.x, 0.2, place.y, 8, colors().dust, { speed: 2.5, up: 2 }); tone("built", 0.7 * near); break;
    case "bought": tone("bought", f.id === me ? 0.7 : 0.25); break;
    case "hit": view.hit(f.id); view.fx.burst(f.x, 0.6, f.y, 6, "#ff5a4a", { speed: 3, up: 3, size: 0.12 }); tone("hit", 0.7 * near); if (f.id === me) view.fx.shake(0.28); break;
    case "clink": view.fx.burst(f.x, 0.6, f.y, 3, colors().spark, { speed: 3, up: 3, size: 0.07, life: 0.25 }); tone("clink", 0.4 * near); break;
    case "twang": tone("twang", 0.45 * near); break;
    case "boom": view.fx.flash(f.x, f.y, f.r, colors().boom[0], 0.3); view.fx.burst(f.x, 0.4, f.y, 40, colors().boom[1], { speed: 9, up: 7, size: 0.24 }); view.fx.shake(0.55 * near); tone("boom", near); break;
    case "burn": view.fx.burst(f.x, 0.3, f.y, 9, SKINS[skinOf(content!)].hazard.hot, { speed: 2, up: 5, size: 0.14 }); view.hit(f.id); tone("burn", 0.8 * near); if (f.id === me) view.fx.shake(0.2); break;
    case "quake":
      view.fx.shake(1); tone("quake", 1); hud.announce("Earthquake!", "New tunnels have opened");
      if (known) for (const i of f.at) view.fx.burst(i % known.w + 0.5, 0.6, Math.floor(i / known.w) + 0.5, 8, colors().dust, { speed: 2.5, up: 5, size: 0.3, life: 0.9 });
      break;
    case "vein": hud.vein = { i: f.i, until: performance.now() + 12000 }; tone("vein", 0.8); hud.announce("Gems!", "A new vein has appeared. Look at your map"); break;
    case "ko": view.fx.burst(f.x, 0.5, f.y, 26, colorOf(state.players.get(f.id)), { speed: 5, up: 6, size: 0.2 }); tone("ko", 0.8 * near); break;
    case "alarm": tone("alarm", f.team === self()?.team ? 0.8 : 0.3); break;
    case "core": view.fx.shake(0.8); tone("core", 1); break;
    case "knock": view.fx.burst(f.x, 1.5, f.y, 5, colors().knock, { speed: 1.5, up: 2, size: 0.12 }); tone("knock", Math.max(0.12, near) * 0.9); break;
    case "peek": peek = performance.now() + (Object.values(content!.goods).find((g) => g.kind === "peek")?.power ?? 5) * 1000; tone("peek", 0.7); break;
    case "open": {
      view.fx.shake(1); view.fall();
      tone("open", 1);
      const dust = (x: number, y: number) => view.fx.burst(x, 0.8, y, 14, colors().rubble, { speed: 5, up: 7, size: 0.36, life: 0.9 });
      if (known) for (let y = 0; y < known.h; y++) dust(known.w / 2, y + 0.5);
      if (known && teamsNow() > 2) for (let x = 0; x < known.w; x++) dust(x + 0.5, known.h / 2);
      break;
    }
    case "cave": view.fx.shake(0.8); tone("cave", 1); toast(say("The cave is coming down. To the middle!")); break;
  }
  hud.event(f, state, content!);
}
room.onMessage("fx", (list: Fx[]) => { if (content) for (const f of list) show(f); });

// ---------------------------------------------------------------- controls

const KEYS: Record<string, string> = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", Space: "dash", KeyQ: "bomb" };
const held = new Set<string>(), tapped = new Set<string>(), touch = new Touch(), down = (k: string) => (touch.active ? touch.down(k) : held.has(k) || tapped.has(k));
let mouse = { x: innerWidth / 2, y: innerHeight / 2 }, building: Build | null = null, aimAt = { x: 0, y: 0 };
/** Orders for the forge that still have to be sent. Each takes one step, with an empty one after it. */
const acts: { act: number; at?: { x: number; y: number } }[] = [];
const spirits = new Spirits((color) => acts.push({ act: SPIRIT + color }));
const press = (k: string) => { held.add(k); tapped.add(k); };

/** Asks to put what you are building on the block at this point. */
function place(at: { x: number; y: number }): void { if (building && live()) acts.push({ act: KINDS.indexOf(building) + 1, at: { x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5 } }); }
touch.onTap = (x, y) => place(view.pointAt(x, y));
touch.onPlace = () => place(aimAt);
touch.onStop = () => { building = null; };
function choose(k: Kind): void {
  if (!live() || !self().alive || state.phase !== "playing") return;
  if (isBuild(k)) { building = building === k ? null : k; return; }
  building = null;
  acts.push({ act: KINDS.indexOf(k) + 1 });
}
addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).matches?.("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = KEYS[e.code];
  if (k) { e.preventDefault(); if (!e.repeat) press(k); return; }
  if (e.repeat) return;
  if (e.code === "KeyT") admin.toggle();
  if (e.code === "Escape") { if (building) building = null; else menu.open = !menu.open; }
  if (e.code.startsWith("Digit")) { const g = KINDS[Number(e.code.slice(5)) - 1]; if (g) choose(g); }
});
addEventListener("keyup", (e) => { held.delete(KEYS[e.code]); });
addEventListener("blur", () => { held.clear(); tapped.clear(); });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointermove", (e) => { mouse = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom = Math.max(9, Math.min(30, view.zoom * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002))); }, { passive: false });
canvas.addEventListener("pointerdown", (e) => {
  (document.activeElement as HTMLElement | null)?.blur();
  mouse = { x: e.clientX, y: e.clientY };
  if (building) {
    if (e.button === 0) place(view.pointAt(mouse.x, mouse.y));
    else building = null;
    return;
  }
  press(e.button === 2 || e.ctrlKey ? "shoot" : "use");
});
addEventListener("pointerup", (e) => { if (e.button === 2) held.delete("shoot"); else { held.delete("use"); held.delete("shoot"); } });
startSound(initTones);
addEventListener("click", (e) => { if (touch.active && (e.target as HTMLElement).closest(".big") && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, true);

// ---------------------------------------------------------------- menu

/** What a mountain may look like. Every round digs a new one. */
const teamsNow = () => Math.floor((content!.modes[state.mode] ?? Object.values(content!.modes)[0]).teams);
const levelMap = (l: LevelDef, c: Content): SVGSVGElement => drawing(JSON.stringify([l, c.blocks, teamsNow(), skinOf(c)]), () => {
  const { colors: { map }, hazard } = SKINS[skinOf(c)];
  const cave = buildCave(l, rngFrom(3), teamsNow()), color = (k: number) => (teamOf(k) ? TEAM_COLORS[teamOf(k)] : k === CELL.WALL ? map.wall : k === CELL.FLOOR ? map.floor : k === CELL.HAZARD ? hazard.map : k === CELL.IRON || k === CELL.GEM || k === CELL.STONE || k === CELL.WOOD ? c.blocks[BLOCKS[k]].blockColor : "");
  return { viewBox: `0 0 ${cave.w} ${cave.h}`, svg: `<rect width="${cave.w}" height="${cave.h}" fill="${map.rock ?? l.floorColor}"/>` + [...cave.cells].map((k, i) => (color(k) ? `<rect x="${i % cave.w}" y="${Math.floor(i / cave.w)}" width="1.05" height="1.05" fill="${color(k)}"/>` : "")).join("") };
});
const help = new Help("breach");
/** Settings that change how a clan works together. Like all settings of the match, only the host can change them. */
interface Choice { title: string; note: () => string; now: () => unknown; options: [string, unknown][]; set: (v: unknown) => void }
const main = (key: string) => (value: unknown) => room.send("content", { op: "set", group: "world", id: "main", key, value });
const CHOICES: Choice[] = [
  { title: "Skin", note: () => "How everything looks, sounds and is called. The rules stay the same.", now: () => skinOf(content!), options: SKIN_CHOICES, set: main("skin") },
  { title: "Clans", note: () => (teamsNow() > 2 ? "Everybody gets a corner of the mountain." : "Each clan gets half of the mountain."), now: teamsNow, options: [["2", 2], ["3", 3], ["4", 4]], set: (value) => room.send("content", { op: "set", group: "modes", id: state.mode, key: "teams", value }) },
  { title: "Materials", note: () => (content!.world.main.materials === "shared" ? "One pile for the whole clan." : "What you dig up is yours."), now: () => content!.world.main.materials, options: [["Shared", "shared"], ["Personal", "personal"]], set: main("materials") },
  { title: "Gear", note: () => (content!.world.main.gear === "shared" ? "Forge something, and your whole clan gets it. It costs more in a bigger clan." : "What you forge is only for you."), now: () => content!.world.main.gear, options: [["Shared", "shared"], ["Personal", "personal"]], set: main("gear") },
  { title: "Surprises", note: () => ({ both: "Before the wall falls, the ground may shake and gems may appear. The same for every clan.", quake: "Earthquakes open new tunnels before the wall falls.", vein: "Gem veins appear before the wall falls.", off: "Nothing happens before the wall falls." })[content!.world.main.events], now: () => content!.world.main.events, options: [["Both", "both"], ["Earthquakes", "quake"], ["Gem veins", "vein"], ["Off", "off"]], set: main("events") },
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
const hud = new BreachHud(() => { menu.open = true; }, help.button(), choose);
const menuOptions: MenuOptions = { game: "breach", points: "knockouts", classes: "Clan member", map: levelMap as never, mapNeeds: (c: Content) => [c.blocks, teamsNow(), skinOf(c)], extra: [...choices.flatMap(({ title, note, buttons }) => [title, el("div", { className: "chips" }, ...buttons), note])], help: () => help.toggle(true) };
const menu = new Menu(saved("name"), { ...session.actions, console: () => admin.toggle() }, menuOptions);
// In place of the character of the other games.
const portrait = el("canvas", { className: "portrait" });
document.querySelector("#menu .you")!.prepend(portrait);
const admin = new Admin({ store, ...session.console, content: () => raw! });

// ---------------------------------------------------------------- prediction

const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y"], snap: 3 });
const input = (room as any).input({ type: Input });
const world: MoveWorld = {
  get rules() { return content!.world.main; },
  get frozen() { return state.phase === "countdown" || state.phase === "lobby"; },
  solid: (x, y) => !passable(cellAt(x, y), self().team),
  hazard: (x, y) => cellAt(x, y) === CELL.HAZARD,
};
let mine: any = null, asked = 0, lastAct = 0, ticked = 0;
function pos(p: Player): { x: number; y: number; aim: number } {
  const x = predict.value(p, "x"), y = predict.value(p, "y");
  return { x, y, aim: p === self() && p.alive && live() ? Math.atan2(aimAt.y - y, aimAt.x - x) : p.aim };
}
const atForge = () => {
  const p = self();
  if (!known) return false;
  const f = known.cells.indexOf(p.team * 16 + 3);
  return f >= 0 && Math.hypot(f % known.w + 0.5 - p.x, Math.floor(f / known.w) + 0.5 - p.y) <= content!.world.main.forgeReach;
};

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { raw = c; content = dress(c); document.body.dataset.skin = skinOf(c); setTones(skinOf(c)); menuOptions.classes = say("Clan member"); view.zoom ||= c.view.main.zoom; view.shake = c.view.main.shake; if (known) view.setMap(known, levelOf(), content); }, phase: () => { building = null; } })) return;
  const p = self();
  mine ??= predict.reconciler(p, { input, fields: PREDICTED, step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, world, ctx.dt), smoothMs: 50, snap: 3 });

  const steps = predict.tick(now), on = live() && p.alive;
  for (let i = 0; i < steps; i++) {
    const s = mine.state as Mover, { x, y } = touch.active ? touch.axis() : { x: Number(down("right")) - Number(down("left")), y: Number(down("down")) - Number(down("up")) }, n = Math.max(1, Math.hypot(x, y)), d: Command = input.data;
    Object.assign(d, IDLE);
    if (on) Object.assign(d, { mx: Math.fround(x / n * mirror), my: Math.fround(y / n), use: !building && down("use"), shoot: down("shoot"), bomb: down("bomb"), dash: down("dash") });
    // The map may have been sent before this page was listening.
    if (!known && now - asked > 500 && !lastAct) { asked = now; acts.unshift({ act: SYNC }); }
    const order = lastAct ? undefined : acts.shift(), to = order?.at ?? aimAt;
    lastAct = d.act = order?.act ?? 0;
    d.aim = Math.fround(on ? Math.atan2(to.y - s.y, to.x - s.x) : p.aim);
    d.dist = Math.fround(Math.min(60, Math.hypot(to.x - s.x, to.y - s.y)));
    input.send();
    tapped.clear();
  }

  help.set(rulesOf(content!, state, touch.active));
  showChoices(p.host || state.openAdmin);
  menu.update(state as never, content as unknown as MenuContent, me);
  document.getElementById("plates")!.hidden = menu.visible;
  if (!known) return;
  const at = pos(p), lobby = state.phase === "lobby" || !p.inGame;
  const R = content!.world.main, enemies = [...state.players.values()].filter((e) => e.inGame && e.alive && e.team !== p.team).map(pos).filter((e) => sees(e.x, e.y)).map((e) => ({ x: e.x - at.x, y: e.y - at.y }));
  const reaches = (what: "shoot" | "bomb", far: number) => enemies.filter((e) => { const d = Math.hypot(e.x, e.y); return d <= far && freeWay(at.x, at.y, Math.atan2(e.y, e.x), d, STOPS[what]) >= d; });
  const targets = { shoot: reaches("shoot", R.arrowRange), bomb: reaches("bomb", R.bombThrow) };
  const to = touch.update({ enemies, targets, flying: R.arrowRange, building: !!building, reach: R.buildReach, bow: p.bow > 0, bombs: p.bombs, throwing: R.bombThrow, dashing: p.dashCd / R.dashCooldown, words: { dash: "Dash", shoot: say("Bow"), bomb: say("Bomb") } }, on);
  aimAt = touch.active ? { x: at.x + to.x, y: at.y + to.y } : view.pointAt(mouse.x, mouse.y);
  if (!p.alive) building = null;
  const c = { x: Math.floor(aimAt.x) + 0.5, y: Math.floor(aimAt.y) + 0.5 };
  if (menu.visible) view.portrait(portrait, colorOf(p), COLORS[p.color % COLORS.length], now);
  view.setGhost(building && on ? { ...c, what: building, ok: (cellAt(c.x, c.y) === CELL.FLOOR || (building === "barricade" && cellAt(c.x, c.y) === CELL.HAZARD)) && Math.hypot(c.x - at.x, c.y - at.y) <= content!.world.main.buildReach } : null, TEAM_COLORS[p.team]);
  const shot = touch.aiming, angle = shot ? Math.atan2(shot.to.y, shot.to.x) : 0;
  view.setAim(at, shot && { angle, far: freeWay(at.x, at.y, angle, Math.hypot(shot.to.x, shot.to.y), STOPS[shot.what]), wide: shot.what === "bomb" ? R.bombRadius : 0 });
  const following = spirits.update(state, p);
  view.update(state, me, pos, dt, following ? pos(following) : at, lobby || now < peek || (!following && !p.alive && !(state.cores[p.team] > 0)), sees, () => 0);
  spirits.place(state, view, pos);
  if (!lobby || menu.visible) hud.update(state, content!, me, known, view, pos, building, atForge(), sees, now);
  lightAt(view.toScreen(at.x, at.y, 0.5));
  // Not through the wall, and not where your clan has never been.
  showLaws(view.camera, (id) => { const q = state.players.get(id), o = q?.alive ? pos(q) : null; return o && (q!.team === p.team || sees(o.x, o.y)) ? o : null; }, 1.1);
  // The last seconds before the wall falls
  view.strain = state.phase === "playing" && !state.open ? Math.max(0, Math.min(1, 1 - ((content!.modes[state.mode]?.prepare ?? 0) - state.timer) / 11)) : 0;
  const left = Math.ceil((content!.modes[state.mode]?.prepare ?? 0) - state.timer);
  if (state.phase === "playing" && !state.open && left !== ticked) { ticked = left; if (left <= 10 && left > 0) tone("tick", 0.6); }
}
requestAnimationFrame(frame);

// For automated tests and debugging in the browser console.
Object.assign(window, { breach: { room, state, view, menu, touch, choose, held, acts, volume, me, known: () => known, content: () => content, aim: () => aimAt, mouse: (x: number, y: number) => { mouse = { x, y }; } } });
