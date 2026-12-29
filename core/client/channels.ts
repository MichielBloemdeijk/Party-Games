import "./channels.css";
import type { GameInfo } from "../shared/game.ts";
import { AutoTV, available, type Picture } from "./auto-tv.ts";
import { el, setText } from "./dom.ts";
import { GAMES, count, overview } from "./games.ts";
import { qrImage } from "./qr.ts";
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
const covers = Array.from({ length: 3 }, () => el("img", { alt: "", draggable: false }));
const auto = el("button", { className: "tv-auto", ariaLabel: "Watch Auto TV", onclick: () => select("auto") },
  el("span", { className: "tv-signal" }, el("i")),
  el("span", {}, el("strong", {}, "Auto TV"), el("small", {}, "Follow the action across live games. We switch channels for you.")),
  el("span", { className: "tv-covers" }, ...covers), el("b", {}, "Watch"));
const guide = el("main", { className: "tv-guide" },
  el("header", {}, el("div", {}, el("h1", {}, "Party Games ", el("em", {}, "TV")), note), fullscreen, home), auto, listing);
const back = el("button", { className: "change-channel", onclick: () => openGuide() }, "Channels");
const hold = el("button", { className: "tv-stay", onclick: () => pin() });
const next = el("button", { className: "tv-next", onclick: () => direct(true) }, "Next");
const remote = el("nav", { className: "tv-remote", ariaLabel: "TV controls", hidden: true }, hold, next, back);
const title = el("strong"), subtitle = el("span"), join = el("aside", { hidden: true });
const slate = el("section", { className: "tv-tuning", role: "status", hidden: true },
  el("div", {}, el("b", {}, "Auto TV"), title, subtitle), join);
document.title = "Party Games TV";
document.body.replaceChildren(guide, slate, remote);
let screen: HTMLIFrameElement | null = null, channel = "", tour: AutoTV | undefined, started = 0;
let games: Record<string, GameInfo> = {}, connected = false, address = "";
const cards = new Map<string, { button: HTMLButtonElement; line: HTMLElement; tag: HTMLElement }>();
const now = () => performance.now() / 1000;
const known = (id: string) => Object.hasOwn(GAMES, id) && !GAMES[id].hidden;

function controls() {
  const running = !!tour;
  remote.hidden = !screen && !running;
  hold.hidden = !screen;
  setText(hold, running ? "Stay here" : "Auto TV");
  next.hidden = !running || !screen || !Object.keys(games).some(id => id !== channel && available(games[id]));
  remote.classList.toggle("auto", running);
}

/** Keep the screen awake on browsers that support it. An HTTP LAN address may not allow this. */
let wake: WakeLockSentinel | undefined, requesting = false;
async function awake() {
  if (!tour || document.hidden) { void wake?.release(); wake = undefined; return; }
  if (!navigator.wakeLock || requesting || (wake && !wake.released)) return;
  requesting = true;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (tour && !document.hidden) wake = lock; else void lock.release();
  } catch { /* The display's power settings still apply. */ }
  finally { requesting = false; }
}

function waiting() {
  slate.classList.remove("leaving");
  slate.style.removeProperty("--cover");
  setText(title, connected ? "Waiting for a match" : "Finding games…");
  setText(subtitle, "The next game will start here automatically.");
  join.hidden = !connected || !address;
  slate.hidden = false;
}
function ready(doc?: Document | null): boolean {
  return !!doc?.body?.classList.contains("watch") && !doc.getElementById("banner")?.textContent && !doc.querySelector(".tv-show.holding.standby");
}
// An interrupted navigation has no game code to reconnect itself.
function startedViewer(frame: HTMLIFrameElement) {
  return !!frame.contentDocument?.querySelector("body.watch, .tv-show");
}

/** Cover a cut with the game's artwork until its viewer can draw. Only one WebGL game loads at a time. */
function tuneIn(frame: HTMLIFrameElement, game: typeof GAMES[string]) {
  join.hidden = true;
  slate.style.setProperty("--cover", 'url("' + game.image + '")');
  setText(title, game.name);
  const info = games[channel];
  setText(subtitle, info ? [info.mode !== game.name ? info.mode : "", count(info.people)].filter(Boolean).join(" · ") : "");
  slate.classList.remove("leaving");
  slate.hidden = false;
  const check = () => {
    if (screen !== frame || !tour) return;
    const age = now() - started;
    if (age < 8 && (age < .65 || !ready(frame.contentDocument))) { setTimeout(check, 100); return; }
    if (!startedViewer(frame)) { setText(subtitle, "Reconnecting…"); setTimeout(check, 1000); return; }
    slate.classList.add("leaving");
    setTimeout(() => { if (screen === frame) slate.hidden = true; }, 280);
  };
  setTimeout(check, 650);
}

function show(id: string, retry = false) {
  if (channel === id && screen && !retry) { controls(); return; }
  screen?.remove(); screen = null; channel = id; started = now();
  slate.hidden = true;
  if (known(id)) {
    const game = GAMES[id], source = new URL(game.path, location.origin);
    source.searchParams.set("watch", "");
    screen = el("iframe", { className: "channel-screen", src: source.href, ariaLabel: game.name, allow: "autoplay; fullscreen" });
    document.body.append(screen);
    if (tour) tuneIn(screen, game);
  } else if (tour) waiting();
  controls();
}

function picture(): Picture {
  const doc = screen?.contentDocument, round = doc?.querySelector<HTMLIFrameElement>("#round");
  const visible = round?.contentDocument ?? doc;
  return {
    round: !!round,
    hold: !slate.hidden || !!visible?.body?.matches(".tv-hold,.fl-film"),
    stalled: now() - started > 15 && !round && !ready(doc),
  };
}
function direct(skip = false) {
  if (!tour || !connected) return;
  const view = picture(), id = tour.pick(games, now(), view, skip);
  show(id, !!(view.stalled && screen && channel === id && !startedViewer(screen)));
}
function pin() {
  if (!screen) return;
  tour = tour ? undefined : new AutoTV(channel, now());
  history.replaceState(history.state, "", "/?watch=" + encodeURIComponent(tour ? "auto" : channel));
  slate.hidden = true;
  controls(); void awake(); void refresh();
}

function tune() {
  const id = new URLSearchParams(location.search).get("watch") ?? "";
  const previous = tour ? auto : cards.get(channel)?.button;
  tour = id === "auto" ? new AutoTV() : undefined;
  guide.hidden = !!tour || known(id);
  show(known(id) ? id : "");
  if (guide.hidden) back.focus({ preventScroll: true }); else previous?.focus();
  void awake(); void refresh();
}
function select(id: string) {
  history.pushState({ fromGuide: true }, "", "/?watch=" + encodeURIComponent(id));
  tune();
}
function openGuide() {
  if (history.state?.fromGuide) history.back();
  else { history.replaceState(null, "", "/?watch"); tune(); }
}
addEventListener("message", event => {
  if (event.origin !== location.origin || event.data !== "tv-channels" || !screen || document.fullscreenElement) return;
  if (event.source === screen.contentWindow || event.source === screen.contentDocument?.querySelector<HTMLIFrameElement>("#round")?.contentWindow) openGuide();
});

function update(games: Record<string, GameInfo>) {
  let live = 0;
  const choices = Object.keys(games).sort((a, b) => Number(available(games[b])) - Number(available(games[a])));
  covers.forEach((img, i) => {
    const art = GAMES[choices[i]]?.image;
    img.hidden = !art;
    if (art && img.getAttribute("src") !== art) img.src = art;
  });
  for (const [id, card] of cards) card.button.hidden = !games[id];
  for (const [id, game] of Object.entries(GAMES)) {
    const info = games[id];
    if (!info || game.hidden) continue;
    const on = available(info);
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
    setText(tag, on ? "Live" : !info.people ? "Standby" : info.phase === "results" ? "Results" : "Lobby");
    const mode = info.mode;
    setText(line, info.people ? [on && mode !== game.name ? mode : "", count(info.people)].filter(Boolean).join(" · ") : "");
  }
  setText(note, live ? live + (live === 1 ? " game on air" : " games on air") + " · Pick a channel" : "Pick a channel before the match starts");
}
let checking = false;
async function refresh() {
  if (checking || (!tour && guide.hidden) || document.hidden) return;
  checking = true;
  try {
    const info = await overview();
    if (document.hidden || (!tour && guide.hidden)) return;
    connected = !!info && Object.keys(info.games).length > 0;
    if (info && connected) {
      // Only local catalogue paths can be watched, including the separate Last Battle table.
      games = Object.fromEntries(Object.entries(info.games).filter(([id]) => known(id)));
      if (address !== (info.joinUrl || "")) {
        address = info.joinUrl || "";
        const code = address && qrImage(address);
        join.replaceChildren(...(code ? [code] : []), el("div", {}, "Friends join at", el("strong", {}, address.replace(/^https?:\/\//, ""))));
      }
      if (tour) direct(); else update(games);
    } else if (!guide.hidden) setText(note, "Looking for the server…");
    else if (!screen) waiting();
  } finally { checking = false; }
}
tune();
setInterval(refresh, 2000);
addEventListener("popstate", tune);
document.addEventListener("visibilitychange", () => { void awake(); void refresh(); });
addEventListener("keydown", event => { if (event.key === "Escape" && guide.hidden && !document.fullscreenElement) openGuide(); });
steer({ root: () => guide.hidden ? remote : guide, first: () => guide.hidden ? back : auto, back: () => { if (guide.hidden) openGuide(); else home.click(); } });
