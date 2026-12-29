import "./title.css";
import type { GameInfo, Overview } from "../shared/game.ts";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { mixed } from "../shared/outfit.ts";
import { nameKey, PIN } from "../shared/login.ts";
import { whatIs } from "../shared/loot.ts";
import { backCloses, wasOpen } from "./back.ts";
import { Browser, type Pick } from "./browse.ts";
import { Records, openPane } from "./records.ts";
import { COLORS } from "./character.ts";
import { go, pilot, raise } from "./curtain.ts";
import { $, el, setText, toast } from "./dom.ts";
import { GAMES, count, overview, OWN } from "./games.ts";
import { askLoot } from "./loot.ts";
import { accelerationHint, graphicsSettings } from "./hint.ts";
import { cableButton } from "./pad-usb.ts";
import { invite, invited, uninvite } from "./invite.ts";
import { onLevels } from "./levels.ts";
import { menuSounds, tune, wake } from "./menu-sounds.ts";
import { soundSettings } from "./sound-settings.ts";
import { nightButton } from "./night.ts";
import type { Place } from "./party-planet.ts";
import { askLogin, closeLogin, knowMe, loginOpen, pinField } from "./login.ts";
import { loggedIn, logout, newPin, save, saved, whoAmI } from "./player.ts";
import { steer } from "./steer.ts";
import { TitleScene } from "./title-scene.ts";
import { Wardrobe, icon, LEFT, RIGHT } from "./wardrobe.ts";

const blank = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def]));
const skins = Object.fromEntries(Object.entries(SKINS).map(([id, s]) => [id, { ...blank, ...s } as SkinDef]));
const wears = (id: string): SkinDef | null => skins[id] ?? mixed(id);
const me = { name: saved("name"), color: saved("color") ? Number(saved("color")) % COLORS.length : [0, 1, 2, 3, 4, 5, 6, 7, 9][Math.floor(Math.random() * 9)], skin: wears(saved("skin")) ? saved("skin") : "rookie" };
/** Everybody gets a name by themselves, so that says nothing. */
let newHere = !saved("skin") && !saved("color") && !saved("last");
const session = { get: (k: string) => { try { return sessionStorage.getItem(k) ?? ""; } catch { return ""; } }, set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* private browsing */ } } };

type Page = "title" | "home" | "you" | "free";
interface Choice { id: Place; name: string; say: string; color: string; art: string; act(): void }
const enter = (id: string, live = false) => { menuSounds.launch(); go(GAMES[id].href + (live ? "#join" : ""), GAMES[id].name, GAMES[id].image); };
/** The big ways to go. The planet has a place for each. */
const CHOICES: Choice[] = [
  { id: "war", name: "War", say: "Win games. Take planets. Rule the galaxy.", color: "#ff7a2f", act: () => enterIf("war"),
    art: '<circle cx="28" cy="37" r="18" fill="#45c8ff"/><path d="M14 29c6-3 11 2 16-1s7-7 12-6a18 18 0 0 1 3 9c-6 2-8 7-14 6s-8 4-15 7a18 18 0 0 1-2-15z" fill="#5fe08a"/><path d="M4 45c9 8 40-6 50-22" fill="none" stroke="#fff3d8" stroke-width="4" stroke-linecap="round"/><path d="M59 5c-9-1-16 4-20 13l7 7c9-4 14-11 13-20z" fill="#fff"/><path d="M39 18l-8 1 5 3zM46 25l-1 8-3-5z" fill="#ff4f5f"/><circle cx="50" cy="14" r="3.600" fill="#3b2f78"/>' },
  { id: "party", name: "Party", say: "Vote each round or build a tournament.", color: "#ff4f86", act: chooseParty,
    art: '<path d="M18 10h28v13c0 9-5 16-14 17-9-1-14-8-14-17z" fill="#ffd23f"/><path d="M18 14H8c0 9 3 15 11 16M46 14h10c0 9-3 15-11 16" fill="none" stroke="#ffd23f" stroke-width="5"/><path d="M28 39h8v8h-8z" fill="#f29a1c"/><path d="M19 47h26v8H19z" fill="#fff3d8"/><path d="M32 14l2.700 5.500 6 .9-4.300 4.200 1 6L32 27.800l-5.400 2.800 1-6-4.300-4.200 6-.9z" fill="#fff"/>' },
  { id: "arcade", name: "One game", say: "Big games and minigames, just the one you want.", color: "#3f8cff", act: () => show("free"),
    art: '<rect x="8" y="40" width="48" height="16" rx="5" fill="#fff3d8"/><path d="M8 48h48v3a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" fill="#c9bff2"/><path d="M24 22h6v20h-6z" fill="#3b2f78"/><circle cx="27" cy="16" r="11" fill="#ff4f5f"/><circle cx="23" cy="12" r="3" fill="#fff" opacity=".8"/><circle cx="42" cy="38" r="5" fill="#ffd23f"/><circle cx="51" cy="37" r="4" fill="#4fe08a"/>' },
  // Your ship is not a game that starts: you walk straight in.
  { id: "ship", name: "My ship", say: "Build it, decorate it, visit your friends.", color: "#12ab9b", act: () => enterIf("ship"),
    art: '<path d="M44 20c3-1 7-10 13-11 3 0 3 3 2 5l-3 12z" fill="#ff4f5f"/><path d="M8 42h40c4 0 7 3 7 6s-3 6-7 6H18C10 54 4 51 3 48c1-3 2-5 5-6z" fill="#ff4f5f"/><path d="M18 42h30c4 0 7 3 7 6s-3 6-7 6H18z" fill="#fff3d8"/><rect x="18" y="20" width="38" height="22" rx="5" fill="#ffd23f"/><rect x="16" y="17" width="42" height="6" rx="3" fill="#fff3d8"/><path d="M19 24v18H7c0-10 4-17 12-18z" fill="#a8efff"/><circle cx="29" cy="32" r="5" fill="#45b8ff"/><path d="M39 42V31a4 4 0 0 1 8 0v11z" fill="#8a4f22"/>' },
  { id: "mirror", name: "My look", say: "Hats, faces and a lot of paint.", color: "#9a5bff", act: () => show("you"),
    art: '<path d="M14 40c0-18 6-30 18-30s18 12 18 30z" fill="#ff7ab4"/><path d="M15 32h34l1 8H14z" fill="#ffd23f"/><path d="M4 42c8-4 48-4 56 0 0 7-9 10-28 10S4 49 4 42z" fill="#ff4f86"/><path d="M32 3l2 4.500 5 .6-3.700 3.300 1 5L32 13.900l-4.300 2.500 1-5L25 8.100l5-.6z" fill="#fff"/>' },
];
const way = (id: Place): Choice => CHOICES.find((c) => c.id === id)!;
/** What stands behind One game: everything without a button of its own. */
const ONE = Object.keys(GAMES).filter((id) => !OWN.includes(id) && !GAMES[id].hidden);
const drawn = (art: string) => { const s = icon(art); s.setAttribute("viewBox", "0 0 64 64"); return s; };

// ---------------------------------------------------------------- the scene
let scene: TitleScene | null = null;
const back = session.get("in") && !newHere, first = CHOICES.find((c) => c.id === session.get("place")) ?? CHOICES[0];
try { scene = new TitleScene($("scene") as HTMLCanvasElement, back ? first.id : "sign"); } catch (e) { console.warn("No 3D here", e); }
const wardrobe = new Wardrobe((p) => {
  for (const k of ["name", "color", "skin"] as const) if (p[k] !== undefined) { Object.assign(me, { [k]: p[k] }); save(k, String(p[k])); }
  dress();
}, () => { settle(); menuSounds.ready(); show("home"); });
/** From now on this is how you look, and the dressing room is only one of the ways to go. */
function settle(): void { for (const k of ["name", "color", "skin"] as const) save(k, String(me[k])); void whoAmI(me.name); if (newHere) chosen = CHOICES[0]; newHere = false; }
if (scene) scene.onTouch = (t) => { if (page === "you") wardrobe.touched(t); };
wardrobe.onTab = (tab, coat) => scene?.choose(tab, coat);
function dress(): void { const s = wears(me.skin)!; wardrobe.show(me, skins, s); scene?.wear(COLORS[me.color], s); pilot(COLORS[me.color], s); }

// ---------------------------------------------------------------- what lies over it
let now: Overview | null = null, page: Page | "" = "", chosen = back ? first : CHOICES[0], full = false;
const live = (g?: GameInfo) => g?.phase === "playing" || g?.phase === "countdown";
function enterIf(id: string): void { if (now && !now.games[id]) { toast("Not running on this computer"); return; } enter(id, id === "ship"); }

const name = el("h1"), say = el("p"), busy = el("p", { className: "busy" });
const tiles = CHOICES.map((c) => {
  const b = el("button", { className: "tile", onclick: () => { menuSounds.press(); if (chosen === c && !scene?.world.moving) c.act(); else { choose(c, true); scene ? scene.to(c.id, () => c.act()) : c.act(); } } }, el("i"), drawn(c.art), el("b", {}, c.name));
  b.style.setProperty("--c", c.color); b.dataset.place = c.id;
  b.onpointerenter = (e) => { if (e.pointerType === "mouse") choose(c); };
  b.onfocus = () => { if (document.body.classList.contains("steered")) choose(c); };
  return b;
});
/** Bags and loot boxes that wait in your ship, in words. */
let waits = "", asked = 0;
const toOpen = el("em", { hidden: true });
tiles[CHOICES.findIndex((c) => c.id === "ship")].append(toOpen);
async function look(): Promise<void> {
  const p = document.hidden ? null : await askLoot();
  if (p) { const n = p.bags + p.boxes; waits = n ? whatIs(p) : ""; toOpen.hidden = !n; setText(toOpen, `Open ${n}`); words(); }
  setTimeout(look, p || ++asked > 10 ? 20000 : 3000);
}
/** The planet turns to this place. */
function choose(c: Choice, quiet = false): void {
  if (c === chosen && page === "home" && name.textContent) return;
  chosen = c; session.set("place", c.id);
  if (!quiet) menuSounds.hover(CHOICES.indexOf(c));
  if (page === "home" && !quiet) scene?.to(c.id);
  words();
}
function words(): void {
  tiles.forEach((t, i) => t.classList.toggle("on", CHOICES[i] === chosen));
  if (name.textContent !== chosen.name) { setText(name, chosen.name); setText(say, chosen.say); for (const e of [name, say]) { e.getAnimations().forEach((a) => a.cancel()); e.animate([{ opacity: 0, transform: "translateX(-34px) skewX(8deg)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.5,.4,1)" }); } }
  const g = now?.games[chosen.id];
  if (chosen.id === "ship") setText(say, waits ? `${waits.replace(/^./, (c) => c.toUpperCase())} to open.` : chosen.say);
  if (chosen.id === "party") {
    const format = g?.mode === "Tournament" ? "tournament" : "party";
    setText(say, g?.people ? live(g) ? `Join the ${format} in progress.` : `Join your friends in the ${format} lobby.` : chosen.say);
  }
  setText(busy, chosen.id === "arcade" || chosen.id === "mirror" || chosen.id === onward.dataset.game ? "" : !now ? "" : !g ? "Not running on this computer" : g.people ? `${count(g.people)} ${chosen.id === "ship" ? "aboard now" : live(g) ? "playing now" : "in the lobby"}` : "");
}
const records = new Records(), recap = nightButton();
recap.classList.add("candy", "small");
records.root.append(recap);
const cover = el("img", { alt: "" }), action = el("b"), playing = el("small");
const onward = el("button", { className: "candy gold onward", hidden: true }, cover, el("span", {}, action, playing), icon(RIGHT));
const share = el("div", { className: "friends" });
const gear = icon('<path fill-rule="evenodd" d="M10 0h4l.700 3.200 2.300 1 2.800-1.800 2.800 2.800-1.800 2.800 1 2.300L24 11v4l-3.200.700-1 2.300 1.800 2.800-2.800 2.800-2.800-1.800-2.300 1L13 24h-3l-.700-3.200-2.300-1-2.800 1.800-2.800-2.800 1.800-2.800-1-2.300L0 13V10l3.200-.700 1-2.300L2.400 4.200l2.800-2.800L8 3.200l1.300-.500zM12 7.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 1 0 0-9z"/>');
const cog = el("button", { className: "candy round", ariaLabel: "Settings", tip: "Settings", onclick: () => { menuSounds.press(); more(true); } }, gear);

/** Every game at once, next to its machine. */
const watchChannel = { className: "candy round tv", ariaLabel: "Watch on TV", tip: "Watch on TV", onclick: () => { location.assign("/?watch"); } };
const tv = el("button", watchChannel,
  icon('<path fill-rule="evenodd" d="M5 4h14a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-5v1h3v2H7v-2h3v-1H5a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Zm0 3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H5Zm5 1 6 3.5-6 3.5Z"/>'));
const browser = new Browser({ show: (list, i, at) => scene?.pick(list, i, at), enter: enterPick, back: () => { menuSounds.back(); show("home"); } });
function enterPick(p: Pick): void { if (now && !now.games[p.room]) { toast("Not running on this computer"); return; } menuSounds.launch(); go(p.href, p.name, p.image); }
if (scene) scene.onMachine = (steps, go) => browser.step(steps, go); else browser.root.classList.add("flat");

// Only what you need once in a long time: behind the small wheel.
const account = el("div", { className: "account" }), pin = pinField("New PIN"), said = el("p", { className: "note2", role: "status" });
const change = async () => { if (!PIN.test(pin.value)) { setText(said, "A PIN is four digits."); return pin.focus(); } setText(said, await newPin(pin.value) ? "From now on this is your PIN." : "That did not work. Try again."); pin.value = ""; };
pin.oninput = () => setText(said, "");
pin.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") void change(); };
/** Under which name you log in on another device. Not known until the server has answered. */
let known: string | undefined;
function accountRow(): void {
  const enter = el("button", { className: "candy gold", onclick: () => { menuSounds.press(); void who(); } }, "Log in");
  account.replaceChildren(...(loggedIn() ? [
    el("div", { className: "device" }, el("h2", { className: "fat" }, me.name), el("button", { className: "candy small", tip: "Somebody else can log in on this device. Your things stay with your name.", onclick: () => { menuSounds.back(); logout(); location.reload(); } }, "Log out")),
    el("p", { className: "note2" }, known && known !== nameKey(me.name) ? `Somebody else is called ${me.name} too. On another device you log in as ${known}, with your PIN.` : "On another device you log in with this name and your PIN."),
    el("div", { className: "code" }, pin, el("button", { className: "candy", onclick: () => { menuSounds.press(); void change(); } }, "Change PIN")), said,
  ] : [el("div", { className: "device" }, el("h2", { className: "fat" }, "Your account"), enter), el("p", { className: "note2" }, "With a name and a PIN you keep everything, on every device.")]));
}
/** Asks who you are. Somebody from before gets their own look, so then everything starts again. */
async function who(): Promise<void> {
  const how = await askLogin();
  if (how === "old") { location.reload(); return; }
  if (how === "new") { me.name = saved("name"); dress(); toast(`Hello ${me.name}!`); }
  signIn.hidden = loggedIn(); keep();
  // It came on top of the settings.
  if (full) { accountRow(); account.querySelector("button")?.focus({ preventScroll: true }); }
}
const signIn = el("button", { className: "candy gold small sign-in", hidden: true, ariaLabel: "Log in", onclick: () => { menuSounds.press(); void who(); } }, icon('<path d="M12 1a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM1 23c0-6 5-8.500 11-8.500S23 17 23 23z"/>'), el("span", {}, "Log in"));
const screen = el("button", { className: "candy", onclick: () => { menuSounds.press(); if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast("This browser can't do that")); } }, "Full screen");
const music = el("button", { className: "candy", onclick: () => { tune.toggle(); menuSounds.press(); } });
const sayMusic = () => setText(music, tune.shown() ? "Music on" : "Music off");
sayMusic(); onLevels(sayMusic);
const box = el("div", { className: "scrim", hidden: true, onclick: (e) => { if (e.target === box) more(false); } }, el("div", { className: "plate2 box" },
  el("div", { className: "two" }, screen, music), soundSettings(), graphicsSettings(true), ...cableButton(), ...accelerationHint(),
  account,
  el("button", { className: "candy gold", onclick: () => { menuSounds.back(); more(false); } }, "Close")));
function more(on: boolean): void {
  full = on; box.hidden = !on;
  if (on) { accountRow(); void whoAmI().then((n) => { known = n; if (full) accountRow(); }); } else { pin.value = ""; setText(said, ""); }
  (on ? screen : cog).focus({ preventScroll: true });
  keep();
}

// Voting and a planned tournament share one lobby. Friends follow the host's choice.
function chooseParty(): void {
  const g = now?.games.party;
  if (now && !g) return toast("Not running on this computer");
  if (live(g) || g?.people) enter("party", live(g));
  else partyOptions(true);
}
function startParty(tournament: boolean): void {
  const g = now?.games.party;
  if (now && !g) return toast("Not running on this computer");
  if (!tournament || live(g) || g?.people) return enter("party", live(g));
  menuSounds.launch();
  go(GAMES.party.href + "#tournament", "Tournament", GAMES.party.image);
}
const vote = el("button", { className: "candy vote", onclick: () => startParty(false) },
  el("span", {}, "Vote each round"), el("small", {}, "Pick a game together. The wheel decides."));
const tournament = el("button", { className: "candy gold", onclick: () => startParty(true) },
  el("span", {}, "Tournament"), el("small", {}, "The host picks the games, maps and rules."));
const routes = el("div", { className: "scrim party-options", hidden: true, role: "dialog", ariaLabel: "How do we play?", ariaModal: "true",
  onclick: (e) => { if (e.target === routes) leave(); } },
  el("div", { className: "plate2" }, el("h2", { className: "fat" }, "How do we play?"), vote, tournament,
    el("button", { className: "candy small", onclick: () => leave() }, "Back")));
function partyOptions(open: boolean): void {
  routes.hidden = !open; pages.home.inert = open;
  (open ? vote : tiles[CHOICES.indexOf(way("party"))]).focus({ preventScroll: true });
  keep();
}

const pages: Record<Page, HTMLElement> = {
  title: el("section", { className: "start" }, el("button", { className: "press", onclick: () => begin() }, el("span", {}, matchMedia("(pointer: coarse)").matches ? "Tap to start" : "Press to start"))),
  home: el("section", { className: "home" }, el("div", { className: "words" }, name, say, busy), onward, el("nav", { className: "dock" }, ...tiles), share, el("div", { className: "corner" }, signIn, records.root, tv, cog)),
  you: el("section", { className: "you" }, wardrobe.root),
  free: browser.root,
};
$("title").append(...Object.values(pages), box, routes);
/** Closes what is on top: a window, the settings, or a page over the main menu. */
function close(): void { if (loginOpen()) return closeLogin(); const p = openPane(); if (p) p.querySelector<HTMLElement>(".close")?.click(); else leave(); }
const over = () => page === "free" || page === "you", before = wasOpen();
const keep = backCloses({ deep: () => Number(over()) + Number(full) + Number(!routes.hidden) + Number(!!openPane()) + Number(!!invited()) + Number(!!loginOpen()), close: () => { if (!loginOpen() && newHere) settle(); close(); }, name: () => routes.hidden ? page : "routes" });
addEventListener("layer", keep);
function show(next: Page, restoreRoutes = false): void {
  if (next === page) return;
  page = next;
  for (const [id, p] of Object.entries(pages)) p.hidden = id !== next;
  document.body.dataset.page = next;
  if (next === "home") { words(); scene?.to(chosen.id); tiles[CHOICES.indexOf(chosen)].focus({ preventScroll: true }); }
  if (next === "you") { chosen = way("mirror"); scene?.to("mirror"); }
  scene?.browse(next === "free");
  if (next === "free") { chosen = way("arcade"); scene?.to("arcade"); browser.open(); }
  if (restoreRoutes) partyOptions(true); else keep();
}
/** The first press: sound, confetti, and off to the planet. */
let begun = false;
function begin(): void {
  if (begun || page !== "title") return;
  begun = true; wake(); session.set("in", "yes"); pages.title.classList.add("gone");
  // The first sound comes a moment after the device woke up.
  setTimeout(() => { scene?.start(); tune.play(); }, 40);
  setTimeout(async () => {
    const how = await knowMe();
    if (how === "old") { location.reload(); return; }
    if (how === "new") { me.name = saved("name"); dress(); }
    signIn.hidden = loggedIn(); show(newHere ? "you" : "home");
  }, scene ? 950 : 0);
}
for (const type of ["pointerdown", "keydown", "pointerup"]) addEventListener(type, () => { wake(); if (begun) tune.play(); });
addEventListener("pad", () => { wake(); begin(); });
$("scene").addEventListener("pointerup", () => begin());
addEventListener("keydown", (e) => {
  if (page === "title" && !e.repeat && !e.metaKey && !e.ctrlKey && !["Tab", "Shift", "Alt"].includes(e.key)) { e.preventDefault(); begin(); return; }
  if (e.key === "Escape") leave();
});
function leave(): void {
  if (loginOpen()) closeLogin();
  else if (uninvite()) menuSounds.back();
  else if (!routes.hidden) { menuSounds.back(); partyOptions(false); }
  else if (full) { menuSounds.back(); more(false); }
  else if (page === "free" || (page === "you" && !newHere)) { menuSounds.back(); show("home"); }
}
/** The games are what the keys steer now, and nothing is on top of them. */
const onGames = () => page === "free" && !full && !invited() && !openPane();
steer({
  root: () => loginOpen() ?? openPane() ?? invited() ?? (!routes.hidden ? routes : full ? box : page ? pages[page] : null),
  first: () => loginOpen()?.querySelector<HTMLElement>("button") ?? openPane()?.querySelector<HTMLElement>(".close") ?? (!routes.hidden ? vote : page === "home" ? tiles[CHOICES.indexOf(chosen)] : page === "free" ? browser.first : page === "you" ? pages.you.querySelector<HTMLElement>(".look.on") ?? pages.you.querySelector<HTMLElement>(".look") : null),
  back: close, way: (w) => onGames() && browser.way(w),
});
dress();
if (back) { begun = true; tune.play(); void whoAmI().then(() => { signIn.hidden = loggedIn(); }); }
show(back ? before === "free" || before === "you" ? before : "home" : "title", !!back && before === "routes");

// ---------------------------------------------------------------- who is playing what
let address = "";
function news(next: Overview | null): void {
  now = next; browser.news(now);
  const games = now?.games ?? {};
  CHOICES.forEach((c, i) => { const n = c.id === "arcade" ? ONE.reduce((a, id) => a + (games[id]?.people ?? 0), 0) : games[c.id]?.people ?? 0, t = tiles[i].querySelector("i")!; setText(t, n ? String(n) : ""); });
  // Where you were, as long as it goes on. Otherwise the busiest game that others play.
  const last = saved("last"), on = live(games[last]) && GAMES[last] ? last : ["party", "war", ...ONE].filter((id) => live(games[id]) && games[id].people).sort((a, b) => games[b].people - games[a].people)[0] ?? "";
  onward.hidden = !on;
  if (on) {
    if (onward.dataset.game !== on) cover.src = GAMES[on].image;
    const label = on === "party" && games[on].mode === "Tournament" ? "Tournament" : GAMES[on].name;
    setText(action, on === "ship" ? "Back to my ship" : `${on === last ? "Continue" : "Join"} ${label}`);
    setText(playing, `Live · ${count(games[on].people)}`);
    onward.onclick = () => enter(on, true);
  }
  onward.dataset.game = on;
  words();
  if (now?.joinUrl && now.joinUrl !== address) {
    address = now.joinUrl; share.replaceChildren(invite(address));
  }
}
async function refresh(): Promise<void> {
  if (!document.hidden) {
    news(await overview());
    // Only when the games have started, there is something to earn.
    if (records.list.button.hidden) void records.list.refresh();
  }
  setTimeout(refresh, 2000);
}
void refresh(); void look();
(function frame() { requestAnimationFrame(frame); if (!document.hidden) scene?.draw(); })();
// The curtain goes up when everybody is there. Then the name falls out of the sky.
void Promise.race([scene?.ready, new Promise((r) => setTimeout(r, 5000))]).finally(() => { raise(); if (!back) setTimeout(() => scene?.open(), 200); });
