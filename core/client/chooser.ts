import type { GameInfo, Overview } from "../shared/game.ts";
import { GAMES, count, overview } from "./games.ts";
import { $, el, setText, toast } from "./dom.ts";
import { save, saved } from "./player.ts";

const ids = Object.keys(GAMES);
const live = (g: GameInfo) => g.phase === "playing" || g.phase === "countdown";

/** Prefer the main event, then a game in progress, then a lobby with friends. */
function featured(games: Overview["games"]): string | undefined {
  const available = ids.filter((id) => games[id]);
  const busy = available.filter((id) => games[id].people).sort((a, b) => games[b].people - games[a].people);
  const playing = busy.filter((id) => live(games[id]));
  return playing.find((id) => GAMES[id].main) ?? playing[0] ?? busy[0] ?? available[0];
}

const name = el("input", { ariaLabel: "Your name", maxLength: 14, value: saved("name"), autocomplete: "off", spellcheck: false });
name.onfocus = () => name.select();
name.oninput = () => { if (name.value.trim()) save("name", name.value.trim()); };
name.onblur = () => { name.value = saved("name"); };
name.onkeydown = (e) => { if (e.key === "Enter") name.blur(); };

const statuses: Record<string, HTMLElement> = {};
const cards = ids.map((id) => {
  const g = GAMES[id];
  statuses[id] = el("span", { className: "status" });
  return el("a", { href: g.href }, el("img", { src: g.image, alt: "" }), el("b", {}, g.name), el("span", {}, g.about), statuses[id]);
});
const gallery = el("dialog", { ariaLabel: "All games" },
  el("header", {}, el("h2", {}, "All games"), el("button", { onclick: () => gallery.close() }, "Back")),
  el("div", { className: "cards" }, ...cards));

// A short rising fifth on opening the list, reversed on the way back.
let audio: AudioContext | undefined;
function chime(open: boolean): void {
  try {
    const c = audio ??= new AudioContext();
    (open ? [392, 587] : [587, 392]).forEach((hz, i) => {
      const o = c.createOscillator(), gain = c.createGain(), t = c.currentTime + i * 0.06;
      o.frequency.value = hz;
      gain.gain.setValueAtTime(0, t).linearRampToValueAtTime(0.08, t + 0.005).exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(gain).connect(c.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch { /* No audio device. */ }
}
gallery.onclose = () => chime(false);

const art = el("img", { alt: "", className: "cover", src: GAMES[ids[0]].image });
const title = el("h1"), about = el("p"), status = el("div", { className: "status", role: "status" });
const join = el("button", { className: "play", disabled: true }, "Connecting…");
const share = el("div", { className: "share" });
$("chooser").append(art,
  el("header", {}, el("strong", {}, "Party Games"), el("label", {}, "Your name", name)),
  el("section", {}, status, title, about, join),
  el("footer", {}, el("button", { onclick: () => { gallery.showModal(); chime(true); } }, "All games"),
    el("button", { onclick: () => { location.href = "/looks"; } }, "Looks"), share), gallery);

let address = "";
function show(now: Overview | null): void {
  const games = now?.games ?? {};
  for (const id of ids) {
    const g = games[id];
    statuses[id].classList.toggle("busy", !!g?.people);
    setText(statuses[id], !now ? "Connecting…" : !g ? "Not running" : !g.people ? "Nobody here yet"
      : count(g.people) + (g.phase === "lobby" ? " in the lobby" : " · " + g.mode));
  }
  const id = featured(games);
  join.disabled = !id;
  if (id) {
    const game = GAMES[id], g = games[id], enter = live(g);
    if (art.getAttribute("src") !== game.image) art.src = game.image;
    setText(title, game.name);
    title.classList.toggle("long", game.name.length > 8);
    setText(about, game.about);
    status.classList.toggle("busy", !!g.people);
    setText(status, [g.mode, g.people ? count(g.people) : "", enter ? "Live" : g.phase === "lobby" ? "Lobby open" : "Results"].filter(Boolean).join(" · "));
    setText(join, enter ? "Join match" : g.phase === "lobby" ? "Open lobby" : "Open game");
    join.onclick = () => { location.href = game.href + (enter ? "#join" : ""); };
  } else {
    status.classList.remove("busy");
    setText(status, now ? "Waiting for a game…" : "Looking for the server…");
    setText(join, "Connecting…");
  }
  if (now?.joinUrl && now.joinUrl !== address) {
    address = now.joinUrl;
    const url = el("strong", {}, address);
    share.replaceChildren(url, el("button", { onclick: async () => {
      try { await navigator.clipboard.writeText(address); toast("Link copied"); }
      catch { getSelection()?.selectAllChildren(url); toast("Select Copy to share the link"); }
    } }, "Copy link"));
  }
}

async function refresh(): Promise<void> {
  if (!document.hidden) show(await overview());
  setTimeout(refresh, 2000);
}
void refresh();
