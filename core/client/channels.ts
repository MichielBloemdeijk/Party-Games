import "./channels.css";
import type { GameInfo } from "../shared/game.ts";
import { el, setText } from "./dom.ts";
import { GAMES, count, overview } from "./games.ts";
import { steer } from "./steer.ts";

/** This page runs on the big screen, without a profile or the player's menus. */
const listing = el("div", { className: "stations" });
const note = el("p", { role: "status" }, "Finding games…");
const home = el("a", { href: "/", className: "candy" }, "Play instead");
const fullscreen = el("button", { className: "candy", onclick: async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen().catch(() => setText(note, "Full screen is unavailable here"));
} }, "Full screen");
fullscreen.hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", () => setText(fullscreen, document.fullscreenElement ? "Exit full screen" : "Full screen"));
const guide = el("main", { className: "tv-guide" },
  el("header", {}, el("div", {}, el("h1", {}, "Party Games ", el("em", {}, "TV")), note), fullscreen, home), listing);
const back = el("button", { className: "change-channel", hidden: true, onclick: () => openGuide() }, "Channels");
document.title = "Party Games TV";
document.body.replaceChildren(guide, back);
let screen: HTMLIFrameElement | null = null, channel = "";
const cards = new Map<string, { button: HTMLButtonElement; line: HTMLElement; tag: HTMLElement }>();

function switchTo(id: string): void {
  if (screen) screen.remove();
  screen = null;
  const game = Object.hasOwn(GAMES, id) && GAMES[id];
  if (!game || game.hidden) {
    back.hidden = true; guide.hidden = false;
    cards.get(channel)?.button.focus();
    channel = "";
    return;
  }
  guide.hidden = true; back.hidden = false; channel = id;
  // Only game paths from the local catalogue are allowed inside the frame.
  const source = new URL(game.path, location.origin);
  source.searchParams.set("watch", "");
  screen = el("iframe", { className: "channel-screen", src: source.href, ariaLabel: game.name, allow: "autoplay; fullscreen" });
  document.body.append(screen);
  back.focus({ preventScroll: true });
}

function openGuide() {
  if (history.state?.fromGuide) history.back();
  else { history.replaceState(null, "", "/?watch"); switchTo(""); void refresh(); }
}
addEventListener("message", event => {
  if (event.origin !== location.origin || event.data !== "tv-channels" || !screen || document.fullscreenElement) return;
  if (event.source === screen.contentWindow || event.source === screen.contentDocument?.querySelector<HTMLIFrameElement>("#round")?.contentWindow) openGuide();
});
function select(id: string) {
  history.pushState({ fromGuide: true }, "", "/?watch=" + encodeURIComponent(id));
  switchTo(id);
}
const tune = () => switchTo(new URLSearchParams(location.search).get("watch") ?? "");
addEventListener("popstate", tune);
tune();

const onAir = (g: GameInfo) => g.phase !== "lobby" && !!g.people;
function update(games: Record<string, GameInfo>) {
  let live = 0;
  for (const [id, card] of cards) card.button.hidden = !games[id];
  for (const [id, game] of Object.entries(GAMES)) {
    const info = games[id];
    if (!info || game.hidden) continue;
    const on = onAir(info);
    if (on) live++;
    let card = cards.get(id);
    if (!card) {
      const tag = el("span"), line = el("small"), picture = el("img", { alt: "", src: game.image, draggable: false });
      const button = el("button", { className: "station", onclick: () => select(id) }, picture, tag, el("strong", {}, game.name), line);
      listing.append(button); card = { button, line, tag }; cards.set(id, card);
    }
    const { button, line, tag } = card;
    button.classList.toggle("live", on);
    button.style.order = on ? "0" : info.people ? "1" : "2";
    setText(tag, on ? "Live" : info.people ? "Lobby" : "Standby");
    const mode = info.mode;
    setText(line, info.people ? [on && mode !== game.name ? mode : "", count(info.people)].filter(Boolean).join(" · ") : "");
  }
  setText(note, live ? live + (live === 1 ? " game on air" : " games on air") + " · Pick a channel" : "Pick a channel before the match starts");
}
let checking = false;
async function refresh() {
  if (checking || guide.hidden || document.hidden) return;
  checking = true;
  try {
    const info = await overview();
    if (info) update(info.games);
    else setText(note, "Looking for the server…");
  } finally { checking = false; }
}
void refresh();
setInterval(refresh, 3000);
addEventListener("popstate", refresh);
document.addEventListener("visibilitychange", refresh);
addEventListener("keydown", event => { if (event.key === "Escape" && screen && !document.fullscreenElement) openGuide(); });
steer({ root: () => screen ? document.body : guide, first: () => screen ? back : listing.querySelector<HTMLElement>(".live:not([hidden])") ?? listing.querySelector("button:not([hidden])"), back: () => { if (screen) openGuide(); else home.click(); } });
