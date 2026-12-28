import { LOOK_NAMES, USUAL, isLook, type LookId } from "../../shared/looks.ts";
import { $, el, toast } from "../dom.ts";
import { GAMES } from "../games.ts";
import { loadLooks, pick, pickedFor } from "./picked.ts";

/** The page /looks: every game in its three best looks and the one it was made with, to pick from. `npm run looks` takes the pictures. */
interface Thing { key: string; name: string; looks: LookId[]; play: string }
const things: Thing[] = Object.entries(GAMES).flatMap(([id, g]) => {
  const own = g.looks?.filter(isLook), rounds = Object.entries(g.rounds ?? {});
  if (own) return [{ key: id, name: g.name, looks: own, play: `/${id}?` }];
  return rounds.map(([mode, r]) => ({ key: `${id}/${mode}`, name: r.name, looks: r.looks?.filter(isLook) ?? USUAL, play: `/${id}?play=${mode}&` }));
});
const NOW = { name: "As it was made", about: "How it looks today" };
const nameOf = (l: LookId | "") => (l ? LOOK_NAMES[l] : NOW);
const picture = (key: string, l: LookId | "") => `/looks/${key.replace("/", "-")}-${l || "now"}.webp`;
/** What you decided on this device, so that you can go on later where you stopped. */
const seen = new Set<string>((() => { try { return JSON.parse(localStorage.getItem("looks-seen") ?? "[]"); } catch { return []; } })());

/** Also when it was picked on another device or at another address. */
const decided = (key: string): boolean => seen.has(key) || !!pickedFor(key);

const updates: (() => void)[] = [], progress = el("b");
function show(): void {
  for (const f of updates) f();
  const done = things.filter((t) => decided(t.key)).length;
  progress.textContent = done === things.length ? "All done. You can still change everything" : `${done} of ${things.length} chosen`;
}
async function choose(t: Thing, l: LookId | "", go: boolean): Promise<void> {
  const sorry = await pick(t.key, l);
  if (sorry) return toast(sorry);
  seen.add(t.key);
  try { localStorage.setItem("looks-seen", JSON.stringify([...seen])); } catch { /* private browsing */ }
  show();
  toast(`${t.name}: ${nameOf(l).name}`);
  // Straight on to the next one that is still open.
  const next = things.slice(things.indexOf(t) + 1).find((x) => !decided(x.key));
  if (go && next) setTimeout(() => document.getElementById(next.key)?.scrollIntoView({ behavior: "smooth", block: "start" }), 450);
}

/** One picture on the whole screen. Tap the sides or swipe for the next look, so that you see exactly what changes. */
function open(t: Thing, at: number): void {
  const all: (LookId | "")[] = [...t.looks, ""], img = el("img", { alt: "" }), title = el("b"), about = el("span"), take = el("button", { className: "take" }), live = el("a", { target: "_blank" }, "Try it live");
  const turn = (by: number) => { at = (at + by + all.length) % all.length; const l = all[at]; img.src = picture(t.key, l); title.textContent = `${t.name}: ${nameOf(l).name}`; about.textContent = nameOf(l).about; live.href = `${t.play}look=${l || "now"}`; take.textContent = pickedFor(t.key) === l ? "Picked" : "Pick this one"; };
  const close = () => { big.remove(); removeEventListener("keydown", keys); }, keys = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowLeft") turn(-1); if (e.key === "ArrowRight") turn(1); };
  take.onclick = () => { close(); void choose(t, all[at], true); };
  let from = 0, moved = false;
  img.draggable = false;
  img.onpointerdown = (e) => { from = e.clientX; moved = false; };
  img.onpointerup = (e) => { const d = e.clientX - from; if (Math.abs(d) > 40) { moved = true; turn(d < 0 ? 1 : -1); } };
  img.onclick = (e) => { if (!moved) turn(e.clientX < innerWidth / 2 ? -1 : 1); };
  const big = el("div", { className: "big-look", role: "dialog", ariaLabel: t.name }, img, el("div", { className: "bar" }, el("button", { onclick: () => turn(-1), ariaLabel: "The look before" }, "‹"), el("p", {}, title, about), el("button", { onclick: () => turn(1), ariaLabel: "The next look" }, "›")), el("div", { className: "bar" }, el("button", { onclick: close }, "Close"), live, take));
  addEventListener("keydown", keys);
  turn(0);
  document.body.append(big);
  for (const l of all) new Image().src = picture(t.key, l);
}

$("looks").append(
  el("header", {}, el("a", { href: "/" }, "‹ Games"), progress),
  el("h1", {}, "How should it look?"),
  el("p", { className: "intro" }, "Every game can be drawn in other ways. Tap a picture to see it big and to compare, and press Pick. Everybody gets what you pick, at once, and the rules stay the same."),
  ...things.map((t) => {
    const cards = ([...t.looks, ""] as (LookId | "")[]).map((l, i) => {
      const button = el("button", { onclick: () => void choose(t, l, true) }), card = el("div", { className: "look" },
        el("button", { className: "shot", onclick: () => open(t, i), ariaLabel: `${nameOf(l).name}, bigger` }, el("img", { src: picture(t.key, l), alt: "", loading: "lazy", onerror: (e: Event | string) => { ((e as Event).target as HTMLElement).replaceWith(el("i", {}, "No picture yet. Open it big, and try it live")); } })),
        el("b", {}, nameOf(l).name), el("span", {}, nameOf(l).about), button);
      updates.push(() => { const on = pickedFor(t.key) === l; card.classList.toggle("on", on); card.classList.toggle("sure", on && decided(t.key)); button.textContent = !on ? "Pick" : decided(t.key) ? "Picked" : "Keep this"; button.ariaPressed = String(on); });
      return card;
    });
    return el("section", { id: t.key }, el("h2", {}, t.name), el("div", { className: "row4" }, ...cards));
  }),
  el("p", { className: "intro" }, "There are more looks than these. In a game, the row Look in the console (T, or the button in the menu) has all of them."),
);
await loadLooks();
show();
if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
setInterval(async () => { if (document.hidden) return; await loadLooks(); show(); }, 4000);
