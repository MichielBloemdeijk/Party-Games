import { GAMES, count, overview } from "./games.ts";
import { el, toast } from "./dom.ts";

/** The first page: pick a game, and see where the others are. */
const status = {} as Record<string, HTMLElement>;
const cards = Object.keys(GAMES).map((id) => {
  const g = GAMES[id];
  status[id] = el("span", { className: "status" });
  return el("a", { href: g.href, className: g.main ? "main" : "" }, el("img", { src: g.image, alt: "" }), el("b", {}, g.name), el("span", {}, g.about), status[id]);
});
const share = el("p", { className: "share" });
document.getElementById("chooser")!.append(el("h1", {}, "Party Games"), ...cards.filter((c) => c.className), share, el("h2", {}, "Or play one game"), el("div", { className: "cards" }, ...cards.filter((c) => !c.className)), el("p", { className: "share" }, el("button", { onclick: () => { location.href = "/looks"; } }, "Pick how every game looks")));

let address = "";
async function refresh(): Promise<void> {
  const now = document.hidden ? undefined : await overview();
  if (now !== undefined) for (const id of Object.keys(GAMES)) {
    const g = now?.games[id];
    status[id].classList.toggle("busy", !!g?.people);
    status[id].textContent = !now ? "Looking for the server…" : !g ? "Not running" : !g.people ? "Nobody here yet"
      : `${count(g.people)} ${g.phase === "lobby" ? "in the lobby" : `playing ${g.mode}`}`;
  }
  if (now?.joinUrl && now.joinUrl !== address) {
    address = now.joinUrl;
    const url = el("strong", {}, address);
    share.replaceChildren("Friends on this network open ", url, " ", el("button", { onclick: async () => {
      try { await navigator.clipboard.writeText(address); toast("Link copied"); }
      catch { getSelection()?.selectAllChildren(url); toast("Press Ctrl+C to copy"); }
    } }, "Copy link"));
  }
  setTimeout(refresh, 2000);
}
void refresh();
