// The page around the games. It stays while the games change inside it, so whoever hosts keeps everybody.
import "./shell.css";
import { $, el } from "../core/client/dom.ts";
import { qrImage } from "../core/client/qr.ts";
import type { LinkNews } from "./net.ts";
import "../core/client/zoom.ts";
import { tellSafe } from "./safe.ts";

const q = new URLSearchParams(location.search), hosting = q.has("host"), joining = q.get("join") ?? "", as = q.get("as");
const own = window as { partyGo?: (to: string) => void; partyAddress?: string; partyNet?: { up(): Promise<unknown> }; partyNews?: LinkNews[] };
/** Also hears what happened before this page was ready. */
const hear = (f: (n: LinkNews) => void): void => { own.partyNews?.forEach(f); addEventListener("party-link", (e) => f((e as CustomEvent<LinkNews>).detail)); };
/** The last evening that this phone hosted, to go on with after the page was closed or loaded again. */
interface Last { code: string; place: string; at: number }
const last = (): Last | null => { try { const l = JSON.parse(localStorage.getItem("party-last") ?? "null") as Last | null; return l && Date.now() - l.at < 2 * 3600_000 ? l : null; } catch { return null; } };
const remember = (code: string, place: string): void => { try { localStorage.setItem("party-last", JSON.stringify({ code, place, at: Date.now() } satisfies Last)); } catch { /* private browsing */ } };
tellSafe();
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
    last() && big("Go on with your last game", () => go({ host: last()!.code })),
    el("p", {}, "Whoever hosts keeps this page open and the screen on."),
    full(front));
}
/** Only for somebody in the browser of an iPhone. */
function full(back: () => void): HTMLElement | null { return /iPhone|iPod/.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone ? big("Full screen", () => icon(back)) : null; }
/** Safari on an iPhone has no full screen for websites, but an icon on the home screen opens without its bars. */
function icon(back: () => void): void {
  show(false, el("h2", { className: "fat" }, "Full screen on an iPhone"), el("ol", {}, el("li", {}, "Tap the share button of Safari: the square with an arrow. It can be behind the three dots."), el("li", {}, "Choose “Add to Home Screen”, and tap Add."), el("li", {}, "Open Party Games with the new icon. Your name and achievements come along.")), big("Back", back, true));
}
/** Games that somebody hosts on this network, so that nobody has to type a code. */
function near(): Element {
  const list = el("div", { className: "near", role: "status" });
  const look = async () => {
    try {
      const all = await (await fetch("/near")).json() as { code: string; name: string }[];
      const text = all.map((g) => g.code + g.name).join(); if (list.dataset.is !== text) { list.dataset.is = text; list.replaceChildren(...all.map((g) => big(g.name ? `Join ${g.name}` : g.code, () => go({ join: g.code }), true))); }
    } catch { /* Then there is still the code. */ }
    if (list.isConnected) setTimeout(look, 2500);
  };
  setTimeout(look); return list;
}
function ask(): void {
  const input = el("input", { maxLength: 6, ariaLabel: "The code of the host", autocomplete: "off", spellcheck: false }), wrong = el("p", { role: "status" }, "Ask the host for the code, or scan the square on their phone.");
  input.autocapitalize = "characters";
  const send = () => { const code = input.value.toUpperCase().replace(/\s/g, ""); if (CODE.test(code)) go({ join: code }); else { wrong.textContent = "A code has six letters or numbers, like KPR4XM."; input.focus(); } };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
  show(false, near(), el("h2", { className: "fat" }, "Which code?"), input, wrong, el("div", { className: "row" }, big("Back", front), big("Join", send, true)));
  // On a phone the keyboard would cover the games in the list.
  if (!matchMedia("(pointer: coarse)").matches) input.focus();
}

/** People wait for a game anyway, so in the meantime get what every game needs. */
let warmed = false;
async function warm(): Promise<void> {
  if (warmed) return;
  warmed = true;
  for (const f of (window as { partyWarm?: string[] }).partyWarm ?? []) { if (games) return; try { await (await fetch(f)).arrayBuffer(); } catch { return; } }
}

function open(path: string, arrived?: (path: string) => void): void {
  const to = path + (as ? `${path.includes("?") ? "&" : "?"}as=${encodeURIComponent(as)}` : "");
  if (!games) {
    games = el("iframe", { id: "games", ariaLabel: "Party Games", allow: "autoplay; fullscreen; gamepad; clipboard-write; screen-wake-lock" });
    games.onload = () => { games?.contentWindow?.focus(); const at = where(); if (at) arrived?.(at); };
    games.src = to;
    document.body.append(games);
    // Nobody looks at an empty page: this one stays until the other shows something.
    const page = games, seen = () => { clearInterval(look); page.style.visibility = ""; if (games === page) root.hidden = true; };
    page.style.visibility = "hidden"; root.querySelectorAll("button").forEach((b) => { b.disabled = true; }); root.querySelector("h2")?.replaceChildren("Here we go…");
    const look = setInterval(() => { if (games !== page) return clearInterval(look); try { if (page.contentDocument?.getElementById("curtain")) seen(); } catch { seen(); } }, 50);
    page.addEventListener("load", seen, { once: true });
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

/** A line on top of the game, which covers nothing that matters. */
function strip(): (text: string) => void {
  const line = el("div", { id: "lost", role: "status", hidden: true });
  document.body.append(line);
  return (text) => { line.textContent = text; line.hidden = !text; };
}

function host(): void {
  let ready = false, again = false;
  const tell = strip();
  const friends = el("p", { role: "status" }, "Nobody is here yet.");
  show(false, el("h2", { className: "fat" }, "Getting ready…"));
  hear((n) => {
    if (n.again) again = true;
    if (n.wait !== undefined) tell(n.wait === 2 ? "Waiting until everybody is back…" : "");
    if (n.guests !== undefined) friends.textContent = n.guests ? `${n.guests} ${n.guests === 1 ? "friend is" : "friends are"} here.` : "Nobody is here yet.";
    if (n.up === false && !ready) show(false, el("h2", { className: "fat" }, "This does not work here"), el("p", {}, n.why ?? ""), big("Back", () => go({})));
    if (!n.up || ready) return;
    ready = true;
    const code = new URLSearchParams(location.search).get("host")!, url = `${own.partyAddress ?? location.origin}/j/${code}`, square = qrImage(url);
    square?.classList.add("qr");
    show(true, square, el("h2", { className: "fat" }, "Friends join here"), el("div", { className: "code" }, code), el("p", {}, `Scan it, or open ${new URL(url).host} and type the code.`), friends,
      el("div", { className: "row" }, big("Pick a game", () => play("/menu.html"), true)));
    const before = last();
    // Back to where everybody was.
    if (again && before?.code === code) play(before.place || "/menu.html");
    function play(path: string) { open(path, (at) => { const place = inMenu(at) ? "" : at; remember(code, place); own.partyGo?.(place); }); }
    if (!games) void warm();
  });
  // Leaving this page ends the game for everybody.
  addEventListener("beforeunload", (e) => { if (games) e.preventDefault(); });
}

function guest(): void {
  let place = "", run = "", waits = 0, linked = false;
  const line = strip(), tell = () => line(!place ? "" : !linked ? "Looking for the host…" : waits === 1 ? "The host is away for a moment. The game waits." : waits === 2 ? "Waiting until everybody is back…" : "");
  const wait = (title: string, about: string): void => show(false, el("h2", { className: "fat" }, title), el("p", {}, about), el("div", { className: "row" }, ...[big("Leave", () => go({})), linked ? full(() => wait(title, about)) : null].filter((e) => !!e)));
  wait("Looking for the host…", `Code ${joining}`);
  let again = 0;
  hear((n) => {
    if (n.wait !== undefined) { waits = n.wait; tell(); }
    if (n.up) { linked = true; tell(); clearTimeout(again); if (!place) { wait("You are in!", "The host picks a game."); setTimeout(() => { if (!place) void warm(); }, 500); } }
    if (n.up === false) {
      linked = false; tell();
      if (!place) wait("Looking for the host…", `Code ${joining}: ${n.why ?? ""}. Trying again.`);
      clearTimeout(again); again = window.setTimeout(() => void own.partyNet!.up().catch(() => {}), 2000);
    }
    if (n.go === undefined) return;
    // The host loaded the page again, so the old connection of our game means nothing any more.
    const fresh = !!run && run !== n.run;
    run = n.run ?? "";
    if (n.go === place && !fresh && (games || !place)) return;
    place = n.go; tell();
    if (!/^\/[a-z]+(\?|$)/.test(place)) { place = ""; games?.remove(); games = null; wait("You are in!", "The host picks a game."); }
    else if (fresh && games) games.contentWindow!.location.replace(place + (as ? `${place.includes("?") ? "&" : "?"}as=${encodeURIComponent(as)}` : ""));
    else if (!games || where() !== place) open(place);
  });
}
