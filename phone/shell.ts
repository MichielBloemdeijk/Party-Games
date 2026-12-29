// The page around the games. It stays while the games change inside it, so whoever hosts keeps everybody.
import "./shell.css";
import { $, el } from "../core/client/dom.ts";
import { qrImage } from "../core/client/qr.ts";
import type { LinkNews } from "./net.ts";
import "../core/client/zoom.ts";

const q = new URLSearchParams(location.search), hosting = q.has("host"), joining = q.get("join") ?? "", as = q.get("as");
const own = window as { partyGo?: (to: string) => void; partyAddress?: string; partyNet?: { up(): Promise<unknown> }; partyNews?: LinkNews[] };
/** Also hears what happened before this page was ready. */
const hear = (f: (n: LinkNews) => void): void => { own.partyNews?.forEach(f); addEventListener("party-link", (e) => f((e as CustomEvent<LinkNews>).detail)); };
const root = $("shell"), CODE = /^[A-Z2-9]{6}$/;

/** The games themselves. Every page in here uses our connection, see net.ts. */
let games: HTMLIFrameElement | null = null;
const inMenu = (path: string) => /^\/(menu\.html|index\.html)?(\?|$)/.test(path);
const big = (text: string, press: () => void, gold = false) => el("button", { className: `candy${gold ? " gold" : ""}`, type: "button", onclick: press }, text);

// A game that goes back to the menu opens the first page, and inside of us that is the menu.
if (window.parent !== window && (window.parent as typeof own).partyNet) location.replace(`/menu.html${location.search}`);
else if (hosting) host(); else if (joining) guest(); else front();

function go(change: Record<string, string>): void {
  const next = new URLSearchParams(as ? { as, ...change } : change);
  location.href = `/?${next}`;
}
function show(wide: boolean, ...what: (Element | null)[]): void { root.hidden = false; root.classList.toggle("wide", wide); root.replaceChildren(...what.filter((e) => !!e)); }

function front(): void {
  show(false, el("h1", { className: "fat" }, "Party Games"), el("p", {}, "One phone has the game. Everybody else plays along in their browser."),
    el("div", { className: "row" }, big("Host", () => go({ host: "" }), true), big("Join", ask)),
    el("p", {}, "Whoever hosts keeps this page open and the screen on."));
}
function ask(): void {
  const input = el("input", { maxLength: 6, ariaLabel: "The code of the host", autocomplete: "off", spellcheck: false }), wrong = el("p", { role: "status" }, "Ask the host for the code, or scan the square on their phone.");
  input.autocapitalize = "characters";
  const send = () => { const code = input.value.toUpperCase().replace(/\s/g, ""); if (CODE.test(code)) go({ join: code }); else { wrong.textContent = "A code has six letters or numbers, like KPR4XM."; input.focus(); } };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  show(false, el("h2", { className: "fat" }, "Which code?"), input, wrong, el("div", { className: "row" }, big("Back", front), big("Join", send, true)));
  input.focus();
}

function open(path: string, arrived?: (path: string) => void): void {
  root.hidden = true;
  const to = path + (as ? `${path.includes("?") ? "&" : "?"}as=${encodeURIComponent(as)}` : "");
  if (!games) {
    games = el("iframe", { id: "games", title: "Party Games", allow: "autoplay; fullscreen; gamepad; clipboard-write; screen-wake-lock" });
    games.onload = () => { games?.contentWindow?.focus(); const at = where(); if (at) arrived?.(at); };
    games.src = to;
    document.body.append(games);
  } else games.contentWindow!.location.href = to;
}
/** Where the page inside is, without what is only for this person. */
function where(): string {
  try {
    const { pathname, search } = games!.contentWindow!.location, s = new URLSearchParams(search);
    if (!pathname.startsWith("/")) return "";
    s.delete("as");
    return pathname + (s.size ? `?${s}` : "");
  } catch { return ""; }
}

function host(): void {
  let ready = false;
  const friends = el("p", { role: "status" }, "Nobody is here yet.");
  show(false, el("h2", { className: "fat" }, "Getting ready…"));
  hear((n) => {
    if (n.guests !== undefined) friends.textContent = n.guests ? `${n.guests} ${n.guests === 1 ? "friend is" : "friends are"} here.` : "Nobody is here yet.";
    if (n.up === false && !ready) show(false, el("h2", { className: "fat" }, "This does not work here"), el("p", {}, n.why ?? ""), big("Back", () => go({})));
    if (!n.up || ready) return;
    ready = true;
    const code = new URLSearchParams(location.search).get("host")!, url = `${own.partyAddress ?? location.origin}/j/${code}`, square = qrImage(url);
    square?.classList.add("qr");
    show(true, square, el("h2", { className: "fat" }, "Friends join here"), el("div", { className: "code" }, code), el("p", {}, `Scan it, or open ${new URL(url).host} and type the code.`), friends,
      el("div", { className: "row" }, big("Pick a game", () => open("/menu.html", (at) => own.partyGo?.(inMenu(at) ? "" : at)), true)));
  });
  // Leaving this page ends the game for everybody.
  addEventListener("beforeunload", (e) => { if (games) e.preventDefault(); });
}

function guest(): void {
  let place = "";
  const lost = el("div", { id: "lost", role: "status", hidden: true }, "Looking for the host…");
  document.body.append(lost);
  const wait = (title: string, about: string) => show(false, el("h2", { className: "fat" }, title), el("p", {}, about), big("Leave", () => go({})));
  wait("Looking for the host…", `Code ${joining}`);
  let again = 0;
  hear((n) => {
    if (n.up) { lost.hidden = true; clearTimeout(again); if (!place) wait("You are in!", "The host picks a game."); }
    if (n.up === false) {
      if (place) lost.hidden = false; else wait("Looking for the host…", `Code ${joining}: ${n.why ?? ""}. Trying again.`);
      clearTimeout(again); again = window.setTimeout(() => void own.partyNet!.up().catch(() => {}), 2000);
    }
    if (n.go === undefined || n.go === place && (games || !place)) return;
    place = n.go;
    if (!/^\/[a-z]+(\?|$)/.test(place)) { place = ""; games?.remove(); games = null; wait("You are in!", "The host picks a game."); }
    else if (!games || where() !== place) open(place);
  });
}
