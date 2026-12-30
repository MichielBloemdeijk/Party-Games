import { Predict } from "@colyseus/sdk";
import { Admin } from "../../../core/client/admin.ts";
import { colorOf } from "../../../core/client/character.ts";
import { GAMES, overview } from "../../../core/client/games.ts";
import { el, toast } from "../../../core/client/dom.ts";
import { drawing } from "../../../core/client/drawing.ts";
import { Help, type HelpPart } from "../../../core/client/help.ts";
import { Menu, type MenuContent } from "../../../core/client/menu.ts";
import { mouseLent } from "../../../core/client/mouse.ts";
import { buzz } from "../../../core/client/feel.ts";
import { hint, padOn, walkHint as steps } from "../../../core/client/pad.ts";
import { openPane } from "../../../core/client/records.ts";
import type { Pile } from "../../../core/shared/loot.ts";
import { loadModels } from "../../../core/client/models.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { Practice } from "../../../core/client/practice.ts";
import { Replay } from "../../../core/client/replay.ts";
import { Session, roundOver, save, saved, startSound, visiting } from "../../../core/client/session.ts";
import { joinNow } from "../../../core/client/games.ts";
import { deckOf, outlook, type Deck } from "../deck.ts";
import { pick, type Prey } from "../glove.ts";
import { homeAt } from "../home.ts";
import { store } from "../library.ts";
import { stepPlayer, type Mover } from "../move.ts";
import { C, isPart } from "../parts.ts";
import { pieceOf, rotate, turnOf } from "../pieces.ts";
import { PLACES } from "../places.ts";
import { lessonOf } from "../practice.ts";
import { IDLE, Input, type Command, type Fx, type Order, type Player, type Ship, type ShipState } from "../schema.ts";
import type { Content, LevelDef } from "../spec.ts";
import { highlight } from "./highlight.ts";
import { findAim, whoStuck, type Aim } from "./aim.ts";
import { Captain } from "./captain.ts";
import { DerbyView } from "./derby.ts";
import { asShip, benchView } from "./home.ts";
import { ShipHud } from "./hud.ts";
import { KEYS, OPENS } from "./keys.ts";
import { Controls, Looker, Touch } from "./input.ts";
import { LiftShow } from "./lift.ts";
import { Pads } from "./pads.ts";
import { Panels } from "./panels.ts";
import { Pictures } from "./pictures.ts";
import { initTones, note } from "./sounds.ts";
import { Tools, mayUse, type Album, type Desk } from "./tools.ts";
import { Teach } from "./teach.ts";
import { ShipView, type At, type Orbit } from "./view.ts";
import { Welcome } from "./welcome.ts";
import { calls, pretend, hear, seen, tell, war } from "./war.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement, banner = document.getElementById("banner")!;
banner.textContent = "Loading…";
/** The game where you wait for the start, when you came from its lobby. */
const from = GAMES[new URLSearchParams(location.search).get("from") ?? ""] ? new URLSearchParams(location.search).get("from")! : "";
const prizeVisit = visiting && new URLSearchParams(location.search).get("at") === "prizes";
// Every lobby member becomes a driver on start. Check before joining, even to browse.
if (prizeVisit) {
  const modes = Object.values(store.defaultContent().modes);
  for (;;) {
    const ship = (await overview())?.games.ship;
    if (ship && (ship.phase !== "lobby" || modes.some(m => m.name === ship.mode && !m.derby))) break;
    banner.replaceChildren(ship ? "Race lobby" : "Ship unavailable",
      el("small", {}, ship ? "You can browse your prizes once the race starts." : "Check the connection to your ship."));
    await new Promise<void>(resolve => {
      banner.append(el("button", { className: "main", onclick: () => resolve() }, "Try again"));
    });
    banner.textContent = "Loading…";
  }
}
await loadModels();
const session = await Session.join<ShipState, Content>("ship"), { room, state, me } = session;
const replay = new Replay(highlight, me);
session.onResume(replay.clear);
let content: Content | null = null, album: Album = { album: [], gold: [], small: [] }, aim: Aim | null = null, prey: Prey | null = null, sticker = "";
const sendOrder = (o: Order) => room.send("order", o);
// Aboard ship, "ships" opens Visit locally. On the podium it tells the server to take everybody home.
const order = (o: Order) => { if ((o as { k: string }).k === "helm") captain.helm(); else if ((o as { k: string }).k === "map") captain.map(); else if ((o as { k: string }).k === "ships") tools.set("ships"); else if ((o as { k: string }).k === "slap") teach.slap(); else sendOrder(o); };
const desk: Desk = { state, me, order, content: () => content!, album: () => album, tell: toast, may: (part) => mayUse(state, me, part, content!.world.main) };

const look = new Looker(), view = new ShipView(canvas), pics = new Pictures(view.renderer), tools = new Tools(view, look, desk, pics), panels = new Panels(desk, tools, pics);
const controls = new Controls(canvas, look, tools), touch = new Touch(look, tools, (on) => view.setMobile(on));
look.sensitivity = Number(saved("sensitivity")) || 1;
view.setMobile(touch.active);

room.onMessage("album", (a: Album) => { album = a; });
room.onMessage("designs", (d: Panels["designs"]) => { panels.designs = d; });
view.evening.picture = (part) => (isPart(part) ? pics.part(part) : null);
room.onMessage("loot", (p: Pile) => session.loot?.heard(p));
if (session.loot) { session.loot.where = (phase) => phase === "lobby" || phase === "playing" && !derby.on && !captain.open && !tools.free && !prizeVisit; session.loot.prizes = () => panels.openPrizes(); }
order({ k: "mine" });
session.onResume(() => order({ k: "mine" }));
/** Where to go at once, for who comes from the map of a war: the planet of somebody, or with "ship:" in front of it their ship. */
const place = visiting ? new URLSearchParams(location.search).get("at") ?? "" : "", host = place.startsWith("ship:") ? place.slice(5) : "", straight = prizeVisit ? me : host || place;
let openRewards = prizeVisit, previewOnly = false;
// Says to the war around this page that the bridge is manned, and the war answers with its map. Whoever comes from there wakes up on the bridge.
let wakes = !straight;
room.onMessage("fx", (list: Fx[]) => {
  if (!content) return;
  for (const f of list) {
    // While you practise you only see your own game.
    if (!derby.lesson) { derby.event(f); if (derby.on) replay.event(f); }
    if (derby.on) continue;
    if (padOn()) shake(f);
    view.event(f, state, me);
    if (f.k === "put" && f.ship === me) tools.placed(f.id);
    if (f.k === "stick" && f.id === me) teach.learn("stick");
    // Everybody aboard hears what a thing says.
    const p = state.players.get(me)!;
    if ("say" in f && f.say && (f.k === "use" ? f.ship === p.ship && !p.on : f.on === p.on)) hud.say(f.say);
    else if (f.k === "use" && f.ship === p.ship && !p.on) { const says = pieceOf(state.ships.get(f.ship)?.pieces.get(String(f.piece))?.what ?? "").uses?.[f.n]?.says; if (says) hud.say(says[Math.min(f.v, says.length - 1)] ?? says[f.v % says.length]); }
    else if (f.k === "touch" && f.on === p.on) { const says = PLACES[f.on - 1].uses[f.n]?.says; if (says) hud.say(says[f.v % says.length]); }
    if (f.k === "home" && f.on === p.on) {
      if (f.does === "put" && f.id === me) tools.placed(f.piece);
      const home = homeAt(state, f.on), h = home && state.homes.get(home.id), use = home?.can.find((q) => q.piece === f.piece && q.n === f.n), words = h?.words.get(String(f.piece))?.split("\n");
      if (f.does === "mail") { if (f.id === me) tools.set("mail"); }
      else if (f.does === "posted" && f.id === me) toast("Postcard delivered.");
      else if (f.does === "read" && words) hud.say(`${f.id === me ? "You read" : `${state.players.get(f.id)?.name ?? "Somebody"} reads`}: "${words[0]}"${words[1] ? `. ${words[1]}` : ""}`);
      else if (f.does === "sing" && f.id !== me) hud.say(`${state.players.get(f.id)?.name ?? "Somebody"} sings. Sing along!`);
      else if (f.does === "tickle" && f.v > 1) hud.say("ACHOO!");
      else if (use?.does === f.does && use.says.length) hud.say(use.says[f.v % use.says.length]);
    }
  }
});

/** A controller shakes when something happens to you, or to the ship that you are on. */
function shake(f: Fx): void {
  const p = state.players.get(me)!, here = "ship" in f && f.ship === p.ship && !p.on;
  if (f.k === "glove" ? f.to === me : (f.k === "hurled" || f.k === "bonk") && f.id === me) buzz(f.k === "hurled" ? 90 : 50);
  else if (here && (f.k === "knock" || f.k === "thump")) buzz(120);
  else if (here && p.seat && (f.k === "bump" || f.k === "landed")) buzz(60);
}

/** The sky of a level, small. */
const skyMap = (l: LevelDef): SVGSVGElement => drawing(JSON.stringify(l), () => ({ viewBox: "0 0 60 34", svg: `<rect width="60" height="34" fill="${l.skyColor}"/><ellipse cx="34" cy="18" rx="30" ry="9" transform="rotate(-18 34 18)" fill="${l.dustColor}" opacity=".6"/><ellipse cx="38" cy="16" rx="14" ry="4" transform="rotate(-18 38 16)" fill="${l.glowColor}" opacity=".6"/><circle cx="14" cy="24" r="5" fill="#7fb069"/><circle cx="49" cy="9" r="3" fill="#e8c547"/>${[[8, 6], [22, 9], [30, 28], [52, 27], [43, 4], [4, 15]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".6" fill="#fff"/>`).join("")}` }));

// Nobody reads a page of rules first: the ship itself teaches, see teach.ts.
const knows = !!saved("ship-help") && !saved("ship-learned"); save("ship-help", "seen");
const help = new Help("ship"), teach = new Teach(desk, view, knows || visiting);
let visitHint = visiting && !openRewards ? performance.now() + 1500 : 0;
const walkHint = () => touch.active ? "Left thumb walks, drag to look around" : padOn() ? "Left stick walks, right stick looks around" : `Click to look around, ${steps()} walks, Esc gives the mouse back`;
const message = document.getElementById("toast")!;
const key1 = (key: string) => `<b>${hint(key)}</b>`, more = () => key1("Left click");
const rules = (on: boolean, pad = !on && padOn()): HelpPart[] => [
  ["Your ship", [
    "Everybody has a ship. You come in where most people are. Tap <b>Visit</b> or a name to go to another one.",
    on ? "Walk with your left thumb and drag to look around. <b>Use</b> does what the yellow button says." : `Walk with ${pad ? "the left stick and look with the right one" : `<b>${steps()}</b> and look with the mouse`}. ${key1("E")} does what the yellow button says, ${key1("Space")} jumps.${pad ? ` ${more()} goes to the buttons on the screen: choose one with the stick.` : ""}`,
    `The giant glove grabs loose things and people: ${on ? "tap <b>Grab</b>, and then <b>Throw</b>" : `press ${key1("F")}${pad ? "" : " or the right mouse button"}, and again to throw`}. Jump three times to get out of one. Nobody can grab you while you fly or build.`,
    "Sit down in the seat to fly. Friends can come along.",
    "The <b>bridge</b> is the room with the star map. During a war, use the table to open the map, or sit in the chair to take the helm. Between wars, use the globe to visit the ship owner's planet. Look in the mirror to change how you look.",
  ]],
  ["Make it yours", [
    `Tap the bubble with <b>your face</b>${on ? "" : ` (${hint("C")})`}. Everything you can make opens around it.`,
    `<b>Stickers</b>${on || pad ? "" : " (1)"}: pick one and tap where it goes. On walls, floors, furniture, on the ships of others, and on yourself.`,
    `<b>Decorate</b>${on || pad ? "" : " (2)"} and <b>Build</b>: put anything anywhere, at any angle, inside and outside. Drag a thing to move it, and change its size, colour and material.${on ? " Pull new things out of the list to where they go. Hold a finger on a thing to pick it up, and use two fingers to turn and stretch it." : ""}`,
    "<b>This room</b>: another look in one tap, like a submarine or a jungle.",
    `<b>Rooms</b>${on || pad ? "" : " (3)"}: a new room in two taps. Tap a room and then a free square, and the giant glove lifts it there, with everybody in it. SHAKE builds a random ship. Undo takes it back.`,
    ...(on ? [] : pad ? [`While you build: ${key1("F")} chooses, picks up and puts down. The D-pad turns it and changes its size. ${key1("Delete")} takes it away, ${key1("Z")} undoes, and ${more()} has the rest.`] : ["While you build: drag to look, <b>R T G</b> turn, <b>+ −</b> change the size, " + `${key1("M")} mirrors, ${key1("C")} copies, ${key1("Z")} undoes and ${key1("X")} switches snapping.`]),
  ]],
  ["Your planet", [
    `Everybody has a small planet too. Tap <b>My planet</b>${on || pad ? "" : " (N)"} to go there, or land on it with your ship. Nobody can ever take it.`,
    "<b>Build</b> works there too: trees, a pond, a fire and everything else. <b>From above</b> shows the whole planet.",
    on || pad ? `Tap <b>${pad ? "My prizes" : "Prizes"}</b> to see what you got from bags and loot boxes.` : `Press ${key1("J")} to see your prizes.`,
    "Open <b>My prizes</b> and choose <b>Showcase</b> to see what you can earn. Pick a trophy, a chair, a companion and lights for your bridge and planet.",
    "It remembers the war: a sign for every law you wrote, a flag for every planet you took, and cups and prizes. You can move them, but not throw them away.",
    `Tap the postcard${on || pad ? "" : " (M)"} to see what they won. Quote a card or leave a sticker in the mailbox. Everyone can read it.`,
    "Sit by the fire, sing, raise your own flag, and tickle the nose.",
  ]],
  ["Out there", [
    "Fly hard into a ship to knock a room off, then fly close to it to pull it in. Is it yours? Catch it first, or go aboard, stand in it and take it back. After half an hour it comes home by itself. Land, or keep building, and nobody can take anything.", "Pick a place from the seat, or fly there yourself. Step out and look around: every small planet hides something, and it is more fun together: the campfire, the car wash, the museum of everybody who wrote a law.", "After the crates, open <b>Rooms</b> and look under <b>Your finds</b>. Only your copy is gold."]],
];

const speed = el("input", { type: "range", min: "0.2", max: "3", step: "0.05", value: String(look.sensitivity), ariaLabel: "Look speed" });
speed.oninput = () => { look.sensitivity = Number(speed.value); save("sensitivity", speed.value); };
const calm = el("input", { type: "checkbox", checked: saved("calm") === "1" });
calm.onchange = () => save("calm", calm.checked ? "1" : "");
const menu = new Menu(saved("name"), {
  ...session.actions, match: (m) => { session.actions.match(m); if ((m as { start?: boolean }).start) catchMouse(); }, enter: () => { session.actions.enter(); catchMouse(); }, console: () => admin.toggle()
}, { game: "ship", store, points: "rooms", map: skyMap as (l: never) => SVGSVGElement, help: () => help.toggle(true), ...(visiting ? { back: { label: from ? `Back to ${GAMES[from].name}` : prizeVisit ? "Back to results" : "Back to the map", act: roundOver } } : {}), extra: [el("h2", {}, "Look speed"), speed, el("label", {}, calm, " Leave me and my ship alone")] });
const admin = new Admin({ store, ...session.console, content: () => content! });
const consoleOpen = () => document.body.classList.contains("console");
function catchMouse(): void { if (!touch.active && !padOn() && !derby.on && !tools.free) controls.lock(); }
document.getElementById("menu")!.addEventListener("click", (e) => {
  if (!(e.target as HTMLElement).closest(".big")) return;
  if (touch.active) { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }
  else if (!menu.open && state.phase !== "lobby") catchMouse();
});

const derby = new DerbyView({ view, state, me, order: sendOrder, help, menu: () => { menu.open = true; }, touch: () => touch.active, visiting, round: new URLSearchParams(location.search).has("round") });

/** Before the first race and the first scrapyard. Walking around on the ship has lessons of its own, see teach.ts. */
const practice = new Practice(() => derby.practise(lessonOf(state, content!, me, (f) => derby.event(f))), () => { derby.practise(null); });

/** Your bags and boxes open on top of the ship. */
const covered = () => !!session.loot?.covers;
/** Lets go of the mouse for a panel or for building, without opening the menu. */
let closeup: { on: number; orbit: Orbit; until: number } | null = null;
let meant = false, stuck = 0;
tools.onMode = () => {
  panels.leave();
  if (tools.mode === "mail") message.classList.remove("show");
  if (tools.free || closeup) { if (controls.locked) { meant = true; controls.unlock(); } }
  else if (!touch.active && !padOn() && !menu.visible) controls.lock();
};
panels.doll = view.doll; panels.camera = view.camera;
tools.onPlus = (x, y) => panels.fill(x, y);
const lift = new LiftShow(view, look, () => tools.set(""));
panels.onLift = () => lift.watch();
const captain = new Captain(desk, view, look, session.profile, (text) => hud.say(text), (on) => { if (on && controls.locked) { meant = true; controls.unlock(); } else if (!on) catchMouse(); });
/** What the stick goes through now. The menu, the rules, the console and the bags read the controller themselves. */
const pads = new Pads(look, tools, () => {
  const panel = document.getElementById("panel")!, popit = document.getElementById("popit")!;
  if (previewOnly) return { root: panel, first: "button", back: roundOver };
  if (menu.visible || openPane() || consoleOpen() || covered()) return null;
  if (derby.on) return derby.choices ? { root: derby.choices, first: ".again, button", back: () => {} } : null;
  if (captain.open) return { root: document.getElementById("mirror")!, first: ".look.on, .look", back: () => captain.close() };
  if (tools.paper) return { root: panel, first: ".berth, .sight, .tile, .go, button:not(.close)", back: () => { tools.back(); } };
  return tools.pop.page ? { root: popit, first: ".it.on, .it", waits: true, back: () => { tools.back(); } } : undefined;
});
controls.onPad = (code) => !menu.visible && !derby.on && (pads.answer(code) || pads.arrow(code));
// A controller needs no mouse, and then nothing has to be caught.
addEventListener("pad-on", () => { if (controls.locked) { meant = true; controls.unlock(); } });
const returnButton = el("button", { className: "prize-return", onclick: () => stopCloseup() }, "Back to walking");
const stopCloseup = (e?: Event) => {
  if (!closeup || (e?.type === "pointerdown" && e.target === returnButton)) return;
  e?.stopImmediatePropagation();
  closeup = null;
  returnButton.remove();
  document.body.classList.remove("prize-shot");
};
window.addEventListener("pointerdown", stopCloseup, true);
window.addEventListener("keydown", stopCloseup, true);
panels.seeDisplay = (kind) => {
  const p = state.players.get(me)!, h = state.homes.get(me);
  if (h && homeAt(state, p.on)?.id === me) {
    closeup = { on: p.on, orbit: benchView(h), until: performance.now() + 7000 };
    tools.set("");
    document.body.classList.add("prize-shot");
    document.body.append(returnButton);
    return;
  }
  tools.set("");
  order({ k: "bridge" });
  captain.face(kind === "chair" ? "captain" : kind === "lights" ? "mirror" : "trophies");
};
const use = () => { if (!aim) { if (view.flies && hud.aims) order({ k: "go", to: hud.aims }); return; } order(aim.order); captain.use(aim.order); };
/** The giant glove: takes what is in front of you, or throws what you have. */
const glove = () => { const p = state.players.get(me)!; order(p.holds || p.grip ? { k: "throw" } : { k: "glove", id: prey?.id ?? "" }); };
controls.onUse = (b) => { if (b === 0 && aim) use(); else if (b === 2 || prey || state.players.get(me)?.holds || state.players.get(me)?.grip) glove(); };
touch.onTap = (x, y) => { if (!teach.tap(x, y)) view.touchAt(x, y); };
touch.onAct = (a) => { if (a === "use") use(); else glove(); };
const key = (code: string): void => {
  if (previewOnly) { if (code === "Escape") roundOver(); return; }
  if (covered()) return;
  if (captain.open) { if (code === "Escape" || code === "KeyE") captain.close(); return; }
  if (code === "Escape") { if (!menu.visible && tools.back()) return; menu.open = !menu.open; return; }
  if (menu.visible) { if (code === "KeyT") admin.toggle(); return; }
  if (derby.on) { if (code === "KeyT") admin.toggle(); return; }
  if (code === "KeyJ") { if (tools.mode === "prizes") tools.set(""); else panels.openPrizes(); return; }
  if (padOn()) {
    if (code === "MouseLeft") { pads.pick(); return; }
    // With something in your hand the same buttons do what building needs. The tray says so.
    if (pads.answer(code)) return;
    if (tools.free && code === "KeyC") { tools.set("pop"); return; }
    if (tools.free && (code === "KeyE" || code === "KeyF")) { pads.pull(); return; }
  }
  const mode = (/^(Digit|Tab)/.test(code) ? OPENS[code] : undefined) as Tools["mode"] | undefined, p = state.players.get(me)!;
  if (code === "Digit1" || code === "Digit2") { if (tools.mode === (code === "Digit1" ? "stick" : "inside") || (code === "Digit2" && tools.mode === "outside")) tools.set(""); else if (code === "Digit1") tools.openPage("stick", "stickers"); else tools.openPage("inside", "deco"); return; }
  if (code === "KeyC" && (!tools.free || tools.mode === "pop")) { tools.set(tools.free ? "" : "pop"); return; }
  if (mode) { tools.set(tools.mode === mode || (mode === "inside" && tools.mode === "outside") ? "" : mode); return; }
  if (tools.onKey(code)) return;
  if (code === "KeyT") { controls.unlock(); admin.toggle(); }
  if (code === "KeyV" && !p.seat && tools.own) tools.set(tools.mode === "outside" ? "" : "outside");
  if (tools.free) return;
  if (code === "KeyM") panels.openMail();
  if (code === "KeyE" && !captain.sits) use();
  if (code === "KeyF") glove();
  if (code === `Key${KEYS.map}` && captain.answer()) return;
  for (const [k, letter] of Object.entries(KEYS)) if (code === `Key${letter}` && (k === "in" ? p.on : k === "out" ? !p.on && state.ships.get(p.ship)?.at : k === "claim" ? !p.seat && !p.on : k === "helm" ? captain.sits : k === "map" ? !!war.map && captain.here : k === "answer" ? p.call : k === "stand" ? p.seat : k === "land" ? p.seat && !p.on : k === "planet" ? homeAt(state, p.on)?.id !== me : p.ship !== me && !p.on)) order((k === "planet" ? { k, id: me } : { k }) as Order);
};
controls.onKey = key;
const hud = new ShipHud(desk, view, tools, () => { menu.open = true; }, use, glove, key);
// Escape first lets go of the mouse without telling the page, so open the menu then. A picture later, because the browser may also let go and take it again at once.
controls.onLock = (on) => {
  // With the mouse caught nobody can click, so whatever needs a pointer closes or gets it back.
  if (on) { if (tools.free || captain.open || covered()) { meant = true; controls.unlock(); } else if (state.phase !== "lobby") menu.open = false; return; }
  // The page around this one takes the mouse away when you leave for the map. That is no reason to open the menu.
  const own = meant || mouseLent() || (visiting && !document.hasFocus()); meant = false;
  if (!own) requestAnimationFrame(() => { if (!controls.locked && !consoleOpen() && !document.hidden && state.phase !== "lobby" && !tools.free) menu.open = true; });
};
startSound(initTones);

// ---------------------------------------------------------------- prediction

const FIELDS = ["x", "y", "z", "vx", "vy", "vz", "ground", "fx", "fy", "fz", "on", "seat", "tumble"];
const predict = Predict.get(room as any, { mode: "lerp", delay: 50 } as any) as any;
predict.attachAll("players", { mode: "lerp", fields: ["x", "y", "z"], snap: 3 });
const input = (room as any).input({ type: Input });
let mine: any = null, last = performance.now(), was = "", beat = 0, rings = 0, boards = 0, steps60 = 0;
/** From "My ship" in the main menu you walk straight into your own ship. There is no lobby in front of your own door, unless there is a race. */
let door = joinNow && !visiting ? performance.now() + 5000 : 0, knocked = false;
const welcome = new Welcome(view, canvas);
/** The ship that you are on, for walking. Made again when something in it moved. */
let deck: Deck | null = null, deckKey = "";
function deckNow(ship: Ship | undefined): Deck | null {
  if (!ship || beat % 4) return deck;
  const key = `${ship.slot}|${ship.lift}|${[...ship.rooms.values()].map((r) => `${r.part}${r.x},${r.y}`).join()}|${[...ship.pieces.values()].filter((p) => !p.out).map((p) => [p.what, p.x, p.y, p.z, p.qx, p.qy, p.qz, p.qw, p.size, p.flip, p.on, p.air].join()).join()}`;
  if (key !== deckKey) { deckKey = key; deck = deckOf(ship); }
  return deck;
}
const at = (id: string, p: Player): At => ({ x: predict.value(p, "x"), y: predict.value(p, "y"), z: predict.value(p, "z"), aim: id === me ? look.yaw : p.aim, pitch: id === me ? look.pitch : p.pitch });

/** Looks the right way after you went somewhere else. */
function arrive(p: Player): void {
  const now = `${p.alive}${p.ship},${p.on},${p.seat}`, ship = state.ships.get(p.ship), before = was;
  if (now === was || !ship || !p.alive) return;
  was = now;
  if (controls.locked && before.split(",")[1] !== String(p.on) && homeAt(state, p.on)) { meant = true; controls.unlock(); }
  beat = 0;
  if (p.seat && p.on) { look.yaw = 0; look.pitch = -0.12; }
  else if (p.seat && ship.pieces.get(String(p.seat))?.what !== "captain") { look.yaw = Math.PI / 2; look.pitch = 0; }
  else if (p.seat) { const s = ship.pieces.get(String(p.seat)), [fx, fy] = s ? rotate(turnOf(s), [0, 1, 0]) : [0, 1]; look.yaw = Math.abs(fx) + Math.abs(fy) > 0.1 ? Math.atan2(fy, fx) : Math.PI / 2; look.pitch = -0.12; }
  else if (p.on) { look.yaw = 0; look.pitch = -0.2; }
  else if (before.split(",")[2] === "0" || !before) { const d = deckOf(ship); look.yaw = outlook(d, p.x - d.ox, p.y, [...state.players.values()].filter((q) => q !== p && q.alive && !q.on && q.ship === p.ship).map((q) => [q.x - d.ox, q.y] as const)); look.pitch = 0; }
}

/** While the war shows its own map over this page, nothing has to be drawn. It is all still here when you come back. */
let shows = true, looked = 0;
function asleep(now: number): boolean {
  if (now - looked > 180) { looked = now; const on = seen(); if (on !== shows) { shows = on; war.away = !on; if (!on) captain.sleep(); view.hush(); last = now; } }
  if (!shows && now - looked < 17) session.update(admin, { content: (c) => { content = c; } });
  return !shows;
}
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (asleep(now)) { last = now; return; }
  view.pace(now - last);
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  if (!session.update(admin, { content: (c) => { content = c; }, phase: (p) => { if (p === "lobby") { controls.unlock(); if (tools.free) tools.set(""); } } })) return;
  const self = state.players.get(me)!, ship = state.ships.get(self.ship) ?? state.ships.get(me), lobby = state.phase === "lobby" || !self.inGame, busy = menu.visible || lobby;
  if (closeup && (busy || covered() || tools.free || !self.alive || self.on !== closeup.on || derby.on || now > closeup.until)) stopCloseup();
  // Looking at the collection must not start a match or join a race in progress.
  if (prizeVisit && (previewOnly || derby.on || content?.modes[state.mode]?.derby)) {
    if (state.phase === "lobby") { roundOver(); return; }
    previewOnly = true;
    if (controls.locked) { meant = true; controls.unlock(); }
    panels.preview();
    pics.work();
    return;
  }
  // A returning visitor may still be on a planet or aboard another ship.
  if (door && (now > door || (knocked && !lobby && self.ship === me) || (content?.modes[state.mode]?.derby && [...state.players.values()].some((q) => q !== self && !q.bot)))) { door = 0; if (knocked && !lobby && self.ship === me && !self.on && !self.seat) welcome.start(self, colorOf(self)); }
  if (door) { if (!knocked) { knocked = true; order({ k: "board" }); } return; }
  if (visiting && (!boards || lobby)) {
    // A ship that nobody opened yet is not here. Then you land on the planet next to it.
    if (now > boards) { const aboard = !!host && state.ships.has(host); boards = now + 1000; order({ k: "board", ...(prizeVisit ? { prizes: true } : {}), ...(straight && !aboard ? { home: straight } : {}) }); if (aboard) order({ k: "visit", id: host }); }
  }
  else menu.update(state as never, content as unknown as MenuContent, me);
  pads.update(dt, busy || covered() || consoleOpen() || !!closeup || derby.on || captain.leaves || !!openPane());
  if (content) { derby.settings(content); practice.update(); }
  if (content && derby.frame(content, now, dt, busy)) {
    if (content.modes[state.mode]?.winBy === "none") replay.clear();
    else replay.frame(state, derby.camera, view.renderer);
    if (tools.free) tools.set("");
    if (controls.locked) { meant = true; controls.unlock(); }
    // Nothing is predicted here, so the steps have to be counted by hand.
    predict.tick(now);
    for (steps60 += dt * 60; steps60 >= 1; steps60--) {
      derby.input(input.data, busy || consoleOpen());
      // In practice your ship flies only here, and the match hears nothing.
      if (derby.lesson) { practice.step({ ...IDLE, mx: input.data.mx, my: input.data.my, jump: input.data.jump }, 1 / TICK_RATE); Object.assign(input.data, IDLE); }
      input.send();
    }
    return;
  }
  replay.clear();
  if (!ship) return;
  deck = deckNow(ship);
  arrive(self);
  if (wakes && war.map && self.alive && !lobby) { wakes = false; if (!self.on) { order({ k: "bridge" }); captain.face("holo"); } }
  beat++;
  mine ??= predict.reconciler(self, {
    input, fields: FIELDS, smoothMs: 50, snap: 3,
    step: (ctx: { dt: number }, s: Mover, cmd: Command) => stepPlayer(s, cmd, { rules: content!.world.main, frozen: state.phase === "countdown" || state.phase === "lobby", deck, perks: self.perks, held: self.held !== "", home: homeAt(state, s.on) }, ctx.dt),
  });
  const steps = predict.tick(now), source = touch.active ? touch : controls, still = !!closeup || busy || covered() || tools.round || tools.paper || captain.open || captain.leaves || pads.busy;
  for (let i = 0; i < steps; i++) {
    const { f, r } = still ? { f: 0, r: 0 } : source.axis(), c = Math.cos(look.yaw), s = Math.sin(look.yaw), d = input.data;
    // In the seat it is the ship that turns, and on a planet the ground turns with you.
    d.mx = Math.fround(self.seat ? -r : c * f - s * r);
    d.my = Math.fround(self.seat ? f : s * f + c * r);
    d.aim = Math.fround(look.yaw);
    d.pitch = Math.fround(look.pitch);
    d.jump = !still && source.down("jump");
    input.send();
    controls.used();
    touch.used();
  }
  if (lobby) view.orbit = { yaw: now / 9000, pitch: 0.42, far: innerWidth < innerHeight ? 24 : 15, x: 0, y: 0, z: innerWidth < innerHeight ? 0 : 1.6 };
  const lifts = lift.update(state, me, self, ship, dt, tools.free, busy);
  const flies = !!self.seat && !self.on && !captain.sits && !lifts;
  view.flies = flies && !lobby && !tools.round;
  view.doll.open = !lifts && !lobby && tools.mode === "plan" && !covered();
  const doll = view.doll.update(ship, view.colorOfShip(state, self.ship, ship), dt, innerHeight > innerWidth); if (!view.doll.open && tools.mode !== "plan") view.doll.close();
  const enters = welcome.update(dt, ship, !busy && !covered() && !lifts && !self.on && !self.seat && !tools.free);
  if (!lobby && !tools.round) view.orbit = closeup?.orbit ?? enters ?? lifts ?? doll ?? (flies ? view.chase.update(ship, view.where, look, dt, innerHeight > innerWidth) : null);

  help.set(rules(touch.active));
  if (beat % 3 === 0) { aim = tools.free || busy || captain.open || captain.sits || view.flies || self.grip || self.held ? null : captain.label(findAim(state, ship, self, at(me, self), calls())); if (self.seat && aim?.order.k === "use" && aim.order.id === self.seat && aim.order.n === 0) aim = null; }
  if (beat % 3 === 0 && !tools.free && !busy && !captain.open && !self.seat && !self.on) aim = teach.aim(at(me, self), ship) ?? aim;
  if (beat % 3 === 0) {
    prey = tools.free || busy || self.seat || self.holds || self.grip || self.held || self.tumble ? null : pick(state, me, { ...at(me, self), on: self.on, fx: self.fx, fy: self.fy, fz: self.fz }, deck, content!.glove.main.reach);
    const who = prey?.who ? state.players.get(prey.id) : null;
    if (who && (who.seat || who.tumble || who.held)) prey = null;
  }
  // Nobody can grab you while you build.
  if (beat % 30 === 0 && self.calm !== (calm.checked || tools.free)) order({ k: "calm", on: !self.calm });
  if (self.call && now > rings) { rings = now + 1600; for (const [hz, at] of [[880, 0], [1100, 70], [880, 140], [1100, 210]]) setTimeout(() => note(hz, 0.09, "square"), at); }
  if (beat % 9 === 0) { const h = homeAt(state, self.on); sticker = tools.free || busy || (self.on && !h) ? "" : whoStuck(state, h ? asShip(state.homes.get(h.id)!) : ship, view); }
  touch.update(!busy && !covered() && !captain.open, { walks: !tools.round && !tools.paper, jump: self.seat || tools.round || tools.paper ? "" : self.held ? "Kick" : "Jump", use: !!aim || (view.flies && hud.aims > 0), throw: tools.free ? "" : self.holds || self.grip ? "Throw" : prey ? "Grab" : "" });
  if (!busy && !covered()) tools.update(now); else document.getElementById("tray")!.hidden = true;
  if (openRewards && !busy && !covered() && state.ships.has(me)) {
    openRewards = false;
    panels.openPrizes();
  }
  panels.update(!busy && !consoleOpen() && !covered() && !captain.open && !captain.leaves);
  if (busy || covered()) document.getElementById("panel")!.hidden = true;
  if (visiting && covered()) {
    // The rewards may arrive while the hint is already on screen.
    if (message.classList.contains("show") && message.textContent === walkHint()) {
      message.classList.remove("show");
      visitHint = now;
    }
  } else if (visitHint && now >= visitHint && !busy) {
    visitHint = 0;
    if (!tools.free) toast(walkHint());
  }
  // The first thing you read aboard is how to walk. Everything else waits for that.
  document.body.classList.toggle("first-hint", visiting && (visitHint > 0 || (message.classList.contains("show") && message.textContent === walkHint())));
  // Whatever happened, nobody sits in front of a menu without a mouse.
  if (!menu.visible || !controls.locked) stuck = 0; else if ((stuck += dt) > 1.2) { stuck = 0; meant = true; controls.unlock(); }
  if (covered() && controls.locked) { meant = true; controls.unlock(); }
  view.update(state, content!, me, at, dt);
  captain.update(now, dt, !busy && !consoleOpen() && !covered() && !tools.free);
  // Grand Tour needs Visit immediately. The sticker and flying lessons resume in Hang Out.
  teach.update(dt, content?.modes[state.mode]?.winBy !== "kos" && !busy && !consoleOpen() && !covered() && !tools.free && !captain.open && !captain.leaves, touch.active, self, ship, at(me, self));
  hud.update(now, aim, prey, sticker, !covered() && !busy && !consoleOpen() && !captain.open && !captain.leaves, touch.active, controls.locked);
  pics.work();
}
requestAnimationFrame(frame);
tell("hello");

// For automated tests and debugging in the browser console.
Object.assign(window, { ship: { welcome, teach, war, hear, pretend, captain, room, state, me, view, derby, controls, look, menu, touch, tools, pads, panels, predict, order, reconciler: () => mine, content: () => content, album: () => album } });
