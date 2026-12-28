import "./title.css";
import type { GameInfo, Overview } from "../shared/game.ts";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { BoardsPane } from "./boards.ts";
import { COLORS } from "./character.ts";
import { chime } from "./chime.ts";
import { go, raise } from "./curtain.ts";
import { $, el, setText, toast } from "./dom.ts";
import { GAMES, count, overview } from "./games.ts";
import { accelerationHint } from "./hint.ts";
import { AchievementList } from "./list.ts";
import { becomePlayer, playerCode, save, saved } from "./player.ts";
import { TitleScene } from "./title-scene.ts";
import { Wardrobe } from "./wardrobe.ts";

const blank = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def]));
const skins = Object.fromEntries(Object.entries(SKINS).map(([id, s]) => [id, { ...blank, ...s } as SkinDef]));
const me = { name: saved("name"), color: saved("color") ? Number(saved("color")) % COLORS.length : Math.floor(Math.random() * COLORS.length), skin: skins[saved("skin")] ? saved("skin") : "rookie" };
/** Everybody gets a name by themselves, so that says nothing. */
const newHere = !saved("skin") && !saved("color") && !saved("last");

// ---------------------------------------------------------------- the scene
let scene: TitleScene | null = null;
try { scene = new TitleScene($("scene") as HTMLCanvasElement); } catch (e) { console.warn("No 3D here", e); }
const wardrobe = new Wardrobe((p) => {
  for (const k of ["name", "color", "skin"] as const) if (p[k] !== undefined) { Object.assign(me, { [k]: p[k] }); save(k, String(p[k])); }
  dress();
});
function dress(): void {
  wardrobe.show(me, skins);
  scene?.wear(COLORS[me.color], skins[me.skin]);
  setText(who, me.name);
}

// ---------------------------------------------------------------- the screens
type Page = "home" | "you" | "free" | "settings";
const who = el("b");
interface Entry { root: HTMLButtonElement; title: HTMLElement; note: HTMLElement; tag: HTMLElement }
function entry(title: string, note: string, act: () => void, className = ""): Entry {
  const parts = { title: el("b", {}, title), note: el("span", {}, note), tag: el("i") };
  return { ...parts, root: el("button", { className: `entry ${className}`, onclick: () => { chime(true); act(); } }, parts.title, parts.note, parts.tag) };
}
const enter = (id: string, live = false) => go(GAMES[id].href + (live ? "#join" : ""), GAMES[id].name);
const onward = entry("Continue", "", () => {}, "main"), war = entry("War", "Conquer the galaxy from your own ship", () => enter("war")), party = entry("Party", "Rounds from every game, one winner", () => enter("party"));
onward.root.hidden = true;
const small = (label: string, page: Page) => el("button", { className: "small", onclick: () => { chime(true); show(page); } }, label);
const boards = new BoardsPane(), earnable = new AchievementList();
for (const b of [boards.button, earnable.button]) { b.classList.add("small"); b.addEventListener("click", () => chime(true)); }
const share = el("div", { className: "share" });

const statuses: Record<string, HTMLElement> = {};
/** The war and the party are made of the other games, so they have buttons of their own. */
const single = Object.keys(GAMES).filter((id) => id !== "war" && id !== "party");
const cards = single.map((id) => el("a", { href: GAMES[id].href, onclick: (e: MouseEvent) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); enter(id); } }, el("img", { src: GAMES[id].image, alt: "" }), el("b", {}, GAMES[id].name), el("span", {}, GAMES[id].about), (statuses[id] = el("i"))));

const code = el("input", { value: playerCode, maxLength: 14, ariaLabel: "Player code", spellcheck: false, autocomplete: "off" }), said = el("p", { className: "note" });
const use = async () => { said.textContent = await becomePlayer(code.value); };
code.onfocus = () => code.select();
code.onkeydown = (e) => { if (e.key === "Enter") void use(); };
const full = el("button", { onclick: () => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => toast("This browser can't do that")); } }, "Full screen");

const back = (label = "Back") => el("button", { className: "back", onclick: () => { chime(false); show("home"); } }, label);
const done = el("button", { className: "big", onclick: () => { for (const k of ["name", "color", "skin"] as const) save(k, String(me[k])); chime(true); show("home"); } }, "Done");
const pages: Record<Page, HTMLElement> = {
  home: el("section", { className: "home" },
    el("h1", { className: "logo" }, el("span", {}, "Party"), el("span", {}, "Games")),
    el("nav", {}, onward.root, war.root, party.root, el("div", { className: "row" }, small("Character", "you"), small("Free play", "free"), small("Settings", "settings")), el("div", { className: "row won" }, boards.button, earnable.button)),
    ...accelerationHint()),
  you: el("section", { className: "sheet you" }, el("h2", {}, newHere ? "Who are you?" : "Your character"), wardrobe.root, done),
  free: el("section", { className: "sheet free" }, el("header", {}, el("h2", {}, "Free play"), back()), el("p", { className: "note" }, "Any game by itself, to practise or just for fun."), el("div", { className: "cards" }, ...cards)),
  settings: el("section", { className: "sheet settings" }, el("header", {}, el("h2", {}, "Settings"), back()),
    el("h3", {}, "Screen"), full,
    el("h3", {}, "Play on another device"), el("p", { className: "note" }, "Type this code there to be the same player, or type the code of your other device here. Keep it to yourself."), el("div", { className: "code" }, code, el("button", { onclick: () => void use() }, "Use")), said),
};
$("title").append(...Object.values(pages), el("footer", {}, el("button", { className: "me", ariaLabel: "Your character", onclick: () => show("you") }, who), share));
let page: Page = "home";
function show(next: Page): void {
  page = next;
  for (const [id, box] of Object.entries(pages)) box.hidden = id !== next;
  document.body.dataset.page = next;
  if (scene) scene.close = next === "you";
}
addEventListener("keydown", (e) => { if (e.key === "Escape" && page !== "home" && !newHere) { chime(false); show("home"); } });
dress();
show(newHere ? "you" : "home");

// ---------------------------------------------------------------- who is playing what
const live = (g?: GameInfo) => g?.phase === "playing" || g?.phase === "countdown";
let address = "";
function news(now: Overview | null): void {
  const games = now?.games ?? {};
  const tell = (id: string, e: Entry, about: string) => {
    const g = games[id];
    e.root.disabled = !g;
    setText(e.tag, !now ? "Looking for the server…" : !g ? "Not running" : live(g) ? (g.people ? `${count(g.people)} playing now` : "Still going on") : g.people ? `${count(g.people)} in the lobby` : "Create a lobby");
    e.tag.classList.toggle("busy", !!g?.people);
    setText(e.note, about);
  };
  tell("war", war, "Conquer the galaxy from your own ship");
  tell("party", party, "Rounds from every game, one winner");
  // Where you were, as long as it goes on. Otherwise the busiest game that others play.
  const last = saved("last"), on = live(games[last]) && GAMES[last] ? last : ["war", "party"].find((id) => live(games[id]) && games[id].people) ?? "";
  onward.root.hidden = !on;
  if (on) {
    setText(onward.title, on === last ? "Continue" : "Join"); setText(onward.note, `${GAMES[on].name} · ${games[on].mode}`);
    setText(onward.tag, games[on].people ? `${count(games[on].people)} playing now` : "Waiting for you"); onward.tag.classList.toggle("busy", !!games[on].people);
    onward.root.onclick = () => { chime(true); enter(on, true); };
  }
  for (const id of single) { const g = games[id]; setText(statuses[id], !now ? "" : !g ? "Not running" : g.people ? `${count(g.people)}${live(g) ? " playing" : " in the lobby"}` : ""); }
  if (now?.joinUrl && now.joinUrl !== address) {
    address = now.joinUrl;
    const url = el("strong", {}, address.replace(/^https?:\/\//, ""));
    share.replaceChildren(el("span", {}, "Friends join at"), url, el("button", { onclick: async () => {
      try { await navigator.clipboard.writeText(address); toast("Link copied"); }
      catch { getSelection()?.selectAllChildren(url); toast("Select Copy to share the link"); }
    } }, "Copy"));
  }
}
async function refresh(): Promise<void> {
  if (!document.hidden) {
    news(await overview());
    // Only when the games have started, there is something to earn.
    if (earnable.button.hidden) void earnable.refresh();
  }
  setTimeout(refresh, 2000);
}
void refresh();
(function frame() { requestAnimationFrame(frame); if (!document.hidden) scene?.draw(); })();
raise();
