import "./title.css";
import type { GameInfo, Overview } from "../shared/game.ts";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { mixed } from "../shared/outfit.ts";
import { backCloses, wasOpen } from "./back.ts";
import { Records, openPane } from "./records.ts";
import { COLORS } from "./character.ts";
import { go, pilot, raise } from "./curtain.ts";
import { $, el, setText, toast } from "./dom.ts";
import { GAMES, count, overview } from "./games.ts";
import { accelerationHint, graphicsSettings } from "./hint.ts";
import { invite, invited, uninvite } from "./invite.ts";
import { menuSounds, tune, wake } from "./menu-sounds.ts";
import type { Place } from "./party-planet.ts";
import { becomePlayer, playerCode, save, saved } from "./player.ts";
import { MACHINES } from "./places.ts";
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
  { id: "party", name: "Party", say: "Vote, play, collect points. One winner.", color: "#ff4f86", act: () => enterIf("party"),
    art: '<path d="M18 10h28v13c0 9-5 16-14 17-9-1-14-8-14-17z" fill="#ffd23f"/><path d="M18 14H8c0 9 3 15 11 16M46 14h10c0 9-3 15-11 16" fill="none" stroke="#ffd23f" stroke-width="5"/><path d="M28 39h8v8h-8z" fill="#f29a1c"/><path d="M19 47h26v8H19z" fill="#fff3d8"/><path d="M32 14l2.700 5.500 6 .9-4.300 4.200 1 6L32 27.800l-5.400 2.800 1-6-4.300-4.200 6-.9z" fill="#fff"/>' },
  { id: "war", name: "War", say: "Your ship. Your friends. The whole galaxy.", color: "#ff7a2f", act: () => enterIf("war"),
    art: '<circle cx="28" cy="37" r="18" fill="#45c8ff"/><path d="M14 29c6-3 11 2 16-1s7-7 12-6a18 18 0 0 1 3 9c-6 2-8 7-14 6s-8 4-15 7a18 18 0 0 1-2-15z" fill="#5fe08a"/><path d="M4 45c9 8 40-6 50-22" fill="none" stroke="#fff3d8" stroke-width="4" stroke-linecap="round"/><path d="M59 5c-9-1-16 4-20 13l7 7c9-4 14-11 13-20z" fill="#fff"/><path d="M39 18l-8 1 5 3zM46 25l-1 8-3-5z" fill="#ff4f5f"/><circle cx="50" cy="14" r="3.600" fill="#3b2f78"/>' },
  { id: "arcade", name: "One game", say: "Pick a machine and play.", color: "#3f8cff", act: () => show("free"),
    art: '<rect x="8" y="40" width="48" height="16" rx="5" fill="#fff3d8"/><path d="M8 48h48v3a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" fill="#c9bff2"/><path d="M24 22h6v20h-6z" fill="#3b2f78"/><circle cx="27" cy="16" r="11" fill="#ff4f5f"/><circle cx="23" cy="12" r="3" fill="#fff" opacity=".8"/><circle cx="42" cy="38" r="5" fill="#ffd23f"/><circle cx="51" cy="37" r="4" fill="#4fe08a"/>' },
  // Your ship is not a game that starts: you walk straight in.
  { id: "ship", name: "My ship", say: "Build it, decorate it, visit your friends.", color: "#12ab9b", act: () => enterIf("ship"),
    art: '<path d="M44 20c3-1 7-10 13-11 3 0 3 3 2 5l-3 12z" fill="#ff4f5f"/><path d="M8 42h40c4 0 7 3 7 6s-3 6-7 6H18C10 54 4 51 3 48c1-3 2-5 5-6z" fill="#ff4f5f"/><path d="M18 42h30c4 0 7 3 7 6s-3 6-7 6H18z" fill="#fff3d8"/><rect x="18" y="20" width="38" height="22" rx="5" fill="#ffd23f"/><rect x="16" y="17" width="42" height="6" rx="3" fill="#fff3d8"/><path d="M19 24v18H7c0-10 4-17 12-18z" fill="#a8efff"/><circle cx="29" cy="32" r="5" fill="#45b8ff"/><path d="M39 42V31a4 4 0 0 1 8 0v11z" fill="#8a4f22"/>' },
  { id: "mirror", name: "My look", say: "Hats, faces and a lot of paint.", color: "#9a5bff", act: () => show("you"),
    art: '<path d="M14 40c0-18 6-30 18-30s18 12 18 30z" fill="#ff7ab4"/><path d="M15 32h34l1 8H14z" fill="#ffd23f"/><path d="M4 42c8-4 48-4 56 0 0 7-9 10-28 10S4 49 4 42z" fill="#ff4f86"/><path d="M32 3l2 4.500 5 .6-3.700 3.300 1 5L32 13.900l-4.300 2.500 1-5L25 8.100l5-.6z" fill="#fff"/>' },
];
const way = (id: Place): Choice => CHOICES.find((c) => c.id === id)!;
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
function settle(): void { for (const k of ["name", "color", "skin"] as const) save(k, String(me[k])); if (newHere) chosen = CHOICES[0]; newHere = false; }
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
  b.style.setProperty("--c", c.color);
  b.onpointerenter = (e) => { if (e.pointerType === "mouse") choose(c); };
  b.onfocus = () => { if (document.body.classList.contains("steered")) choose(c); };
  return b;
});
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
  setText(busy, chosen.id === "arcade" || chosen.id === "mirror" || chosen.id === onward.dataset.game ? "" : !now ? "" : !g ? "Not running on this computer" : g.people ? `${count(g.people)} ${chosen.id === "ship" ? "aboard now" : live(g) ? "playing now" : "in the lobby"}` : "");
}
const records = new Records();
const cover = el("img", { alt: "" }), action = el("b"), playing = el("small");
const onward = el("button", { className: "candy gold onward", hidden: true }, cover, el("span", {}, action, playing), icon(RIGHT));
const share = el("div", { className: "friends" });
const gear = icon('<path fill-rule="evenodd" d="M10 0h4l.700 3.200 2.300 1 2.800-1.800 2.800 2.800-1.800 2.800 1 2.300L24 11v4l-3.200.700-1 2.300 1.800 2.800-2.800 2.800-2.800-1.800-2.300 1L13 24h-3l-.700-3.200-2.300-1-2.800 1.800-2.800-2.800 1.800-2.800-1-2.300L0 13V10l3.200-.700 1-2.300L2.400 4.200l2.800-2.800L8 3.200l1.300-.500zM12 7.500a4.500 4.500 0 1 0 0 9a4.500 4.500 0 1 0 0-9z"/>');
const cog = el("button", { className: "candy round", ariaLabel: "Settings", onclick: () => { menuSounds.press(); more(true); } }, gear);

const statuses: Record<string, HTMLElement> = {};
const single = MACHINES;
const cards = single.map((id) => {
  const a = el("a", { className: "game", href: GAMES[id].href, onclick: (e: MouseEvent) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); enter(id); } }, el("img", { src: GAMES[id].image, alt: "" }), (statuses[id] = el("i")), el("b", {}, GAMES[id].name), el("span", {}, GAMES[id].about));
  a.onpointerenter = (e) => { if (e.pointerType === "mouse") menuSounds.hover(single.indexOf(id)); };
  return a;
});
/** One machine after the other: the name and what it is, large, next to the machine. */
let at = Math.max(0, single.indexOf(saved("machine"))), wall = !scene;
const title1 = el("h1"), about1 = el("p"), busy1 = el("p", { className: "busy" }), play = el("a", { className: "candy gold play", onclick: (e: MouseEvent) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); enterIf(single[at]); } }, "Play");
const side = (d: number) => el("button", { className: "candy round", ariaLabel: d < 0 ? "Previous game" : "Next game", onclick: () => machine(at + d) }, icon(d < 0 ? LEFT : RIGHT));
const dots = el("div", { className: "dots" }, ...single.map(() => el("i")));
const GRID = '<path d="M3 1h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zM15 1h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2zM3 13h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM15 13h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z"/>';
const all = el("button", { className: "candy round all", ariaLabel: "All games", title: "All games", hidden: !scene, onclick: () => { menuSounds.press(); overviewOf(!wall); } }, icon(GRID));
const shelf = el("div", { className: "cards" }, ...cards), stand = el("div", { className: "machine" }, el("div", { className: "about" }, title1, about1, busy1), el("div", { className: "ways" }, side(-1), play, side(1)), dots);
function machine(i: number, quiet = false): void {
  const next = ((i % single.length) + single.length) % single.length, other = next !== at || !title1.textContent; at = next; save("machine", single[at]); scene?.pick(at, quiet); if (!quiet && other) menuSounds.hover(at % 8);
  if (!other) return; const g = GAMES[single[at]]; setText(title1, g.name); setText(about1, g.about); play.href = g.href; [...dots.children].forEach((d, k) => d.classList.toggle("on", k === at)); state();
  if (!quiet) for (const e of [title1, about1]) { e.getAnimations().forEach((a) => a.cancel()); e.animate([{ opacity: 0, transform: "translateX(-34px) skewX(8deg)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.5,.4,1)" }); }
}
const state = () => { const g = now?.games[single[at]]; setText(busy1, !now ? "" : !g ? "Not running on this computer" : g.people ? `${count(g.people)} ${live(g) ? "playing now" : "in the lobby"}` : ""); };
/** All of them at once, in rows that are always full. */
function overviewOf(on: boolean): void { wall = on; shelf.hidden = !on; stand.hidden = on; pages.free.classList.toggle("wall", on); all.classList.toggle("on", on); if (on) { pave(); cards[at].focus({ preventScroll: true }); } else play.focus({ preventScroll: true }); }
function pave(): void {
  const w = shelf.clientWidth - 20, h = shelf.clientHeight - 24, n = single.length, gap = Math.min(24, innerWidth * 0.02); if (w < 50) return; let best = [2, 0];
  for (let c = 2; c <= 6; c++) { const rows = Math.ceil(n / c), cw = (w - gap * (c - 1)) / c, ch = Math.min(cw / 1.25, (h - gap * (rows - 1)) / rows), fit = cw / ch > 3.2 || cw < 104 ? 0 : cw * ch * (n % c ? 0.6 : 1); if (fit > best[1]) best = [c, fit, ch]; }
  const c = best[0], rest = n % c; shelf.style.cssText = `--gap: ${gap}px; grid-template-columns: repeat(${c * Math.max(1, rest)}, 1fr); grid-auto-rows: ${best[2] ? Math.floor(best[2]) : 120}px`; cards.forEach((a, i) => { a.style.gridColumn = `span ${rest && i >= n - rest ? c : Math.max(1, rest)}`; });
}
addEventListener("resize", () => { if (!shelf.hidden) pave(); });
if (scene) scene.onMachine = (i, go) => { if (go) enterIf(single[i]); else machine(i); };
const arrow = (label: string) => el("button", { className: "candy round back", ariaLabel: label, onclick: () => { menuSounds.back(); show("home"); } }, icon(LEFT));

// Only what you need once in a long time: behind the small wheel.
const code = el("input", { type: "password", value: playerCode, maxLength: 14, ariaLabel: "Player code", spellcheck: false, autocomplete: "off" }), said = el("p", { className: "note2" });
const reveal = el("button", { className: "candy small", onclick: () => { menuSounds.press(); showCode(code.type === "password"); } }, "Show code");
function showCode(show: boolean): void {
  code.type = show ? "text" : "password";
  setText(reveal, show ? "Hide code" : "Show code");
  if (show) code.scrollIntoView({ block: "nearest" });
}
const use = async () => {
  const typed = code.value, message = await becomePlayer(typed);
  if (full && typed === code.value) said.textContent = message;
};
code.oninput = () => { said.textContent = ""; };
code.onfocus = () => code.select();
code.onkeydown = (e) => { if (e.key === "Enter") void use(); };
const screen = el("button", { className: "candy", onclick: () => { menuSounds.press(); if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast("This browser can't do that")); } }, "Full screen");
const music = el("button", { className: "candy", onclick: () => { tune.toggle(); menuSounds.press(); setText(music, tune.on ? "Music on" : "Music off"); } }, tune.on ? "Music on" : "Music off");
const box = el("div", { className: "scrim", hidden: true, onclick: (e) => { if (e.target === box) more(false); } }, el("div", { className: "plate2 box" },
  el("div", { className: "two" }, screen, music), graphicsSettings(true), ...accelerationHint(),
  el("div", { className: "device" }, el("h2", { className: "fat" }, "Another device"), reveal), el("p", { className: "note2" }, "The same code makes you the same player there. Keep it to yourself."), el("div", { className: "code" }, code, el("button", { className: "candy", onclick: () => void use() }, "Use")), said,
  el("button", { className: "candy gold", onclick: () => { menuSounds.back(); more(false); } }, "Close")));
function more(on: boolean): void {
  full = on; box.hidden = !on;
  if (!on) { showCode(false); code.value = playerCode; said.textContent = ""; }
  (on ? screen : cog).focus({ preventScroll: true });
  keep();
}
document.addEventListener("visibilitychange", () => { if (document.hidden && full) showCode(false); });

const pages: Record<Page, HTMLElement> = {
  title: el("section", { className: "start" }, el("button", { className: "press", onclick: () => begin() }, el("span", {}, matchMedia("(pointer: coarse)").matches ? "Tap to start" : "Press to start"))),
  home: el("section", { className: "home" }, el("div", { className: "words" }, name, say, busy), onward, el("nav", { className: "dock" }, ...tiles), share, el("div", { className: "corner" }, records.root, cog)),
  you: el("section", { className: "you" }, wardrobe.root),
  free: el("section", { className: "free" }, el("header", {}, arrow("Back"), el("h1", {}, "Pick a game"), all), stand, shelf),
};
$("title").append(...Object.values(pages), box);
/** Closes what is on top: a window, the settings, or a page over the main menu. */
function close(): void { const p = openPane(); if (p) p.querySelector<HTMLElement>(".close")?.click(); else leave(); }
const over = () => page === "free" || page === "you", before = wasOpen();
const keep = backCloses({ deep: () => Number(over()) + Number(full) + Number(!!openPane()) + Number(!!invited()), close: () => { if (newHere) settle(); close(); }, name: () => page });
addEventListener("layer", keep);
function show(next: Page): void {
  if (next === page) return;
  page = next;
  for (const [id, p] of Object.entries(pages)) p.hidden = id !== next;
  document.body.dataset.page = next;
  if (next === "home") { words(); scene?.to(chosen.id); tiles[CHOICES.indexOf(chosen)].focus({ preventScroll: true }); }
  if (next === "you") { chosen = way("mirror"); scene?.to("mirror"); }
  scene?.browse(next === "free");
  if (next === "free") { chosen = way("arcade"); scene?.to("arcade"); machine(at, true); overviewOf(wall); }
  keep();
}
/** The first press: sound, confetti, and off to the planet. */
let begun = false;
function begin(): void {
  if (begun || page !== "title") return;
  begun = true; wake(); session.set("in", "yes"); pages.title.classList.add("gone");
  // The first sound comes a moment after the device woke up.
  setTimeout(() => { scene?.start(); tune.play(); }, 40);
  setTimeout(() => show(newHere ? "you" : "home"), scene ? 950 : 0);
}
for (const type of ["pointerdown", "keydown", "pointerup"]) addEventListener(type, () => { wake(); if (begun) tune.play(); });
addEventListener("pad", () => { wake(); begin(); });
$("scene").addEventListener("pointerup", () => begin());
addEventListener("keydown", (e) => {
  if (page === "title" && !e.repeat && !e.metaKey && !e.ctrlKey && !["Tab", "Shift", "Alt"].includes(e.key)) { e.preventDefault(); begin(); return; }
  if (e.key === "Escape") leave();
});
function leave(): void { if (uninvite()) menuSounds.back(); else if (full) { menuSounds.back(); more(false); } else if (page === "free" || (page === "you" && !newHere)) { menuSounds.back(); show("home"); } }
steer({ root: () => openPane() ?? invited() ?? (full ? box : page && page !== "title" ? pages[page] : page === "title" ? pages.title : null), first: () => openPane()?.querySelector<HTMLElement>(".close") ?? (page === "home" ? tiles[CHOICES.indexOf(chosen)] : page === "free" ? (wall ? cards[at] : play) : page === "you" ? pages.you.querySelector<HTMLElement>(".look.on") ?? pages.you.querySelector<HTMLElement>(".look") : null), back: close, way: (w) => { if (page !== "free" || wall || full || invited() || (w !== "left" && w !== "right")) return false; machine(at + (w === "left" ? -1 : 1)); play.focus({ preventScroll: true }); return true; } });
dress();
if (back) { begun = true; tune.play(); }
show(back ? before === "free" || before === "you" ? before : "home" : "title");

// ---------------------------------------------------------------- who is playing what
let address = "";
function news(next: Overview | null): void {
  now = next; state();
  const games = now?.games ?? {};
  CHOICES.forEach((c, i) => { const n = c.id === "arcade" ? single.reduce((a, id) => a + (games[id]?.people ?? 0), 0) : games[c.id]?.people ?? 0, t = tiles[i].querySelector("i")!; setText(t, n ? String(n) : ""); });
  // Where you were, as long as it goes on. Otherwise the busiest game that others play.
  const last = saved("last"), on = live(games[last]) && GAMES[last] ? last : ["party", "war", ...single].filter((id) => live(games[id]) && games[id].people).sort((a, b) => games[b].people - games[a].people)[0] ?? "";
  onward.hidden = !on;
  if (on) {
    if (onward.dataset.game !== on) cover.src = GAMES[on].image;
    setText(action, on === "ship" ? "Back to my ship" : `${on === last ? "Continue" : "Join"} ${GAMES[on].name}`);
    setText(playing, `Live · ${count(games[on].people)}`);
    onward.onclick = () => enter(on, true);
  }
  onward.dataset.game = on;
  words();
  for (const id of single) { const g = games[id]; setText(statuses[id], !now ? "" : !g ? "" : g.people ? `${count(g.people)}${live(g) ? " playing" : ""}` : ""); }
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
void refresh();
(function frame() { requestAnimationFrame(frame); if (!document.hidden) scene?.draw(); })();
// The curtain goes up when everybody is there. Then the name falls out of the sky.
void Promise.race([scene?.ready, new Promise((r) => setTimeout(r, 5000))]).finally(() => { raise(); if (!back) setTimeout(() => scene?.open(), 200); });
