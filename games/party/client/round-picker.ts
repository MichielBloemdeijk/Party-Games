import { el } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import { GAMES, roundImage, stillOf } from "../../../core/client/games.ts";
import { gameAbout, gameName } from "../../../core/client/long.ts";
import { menuSounds } from "../../../core/client/menu-sounds.ts";
import { entry, gameOf, mapsFor, modeOf, settingsOf, supported, type Entry, type Settings } from "../playlist.ts";
import type { Setup } from "../tournament.ts";
import "./round-picker.css";

export const roundOf = (game: string) => {
  const [id, base] = game.split("/");
  return GAMES[id]?.rounds?.[base];
};
const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
export function offeredModes(game: string, setup: Pick<Setup, "excluded">) {
  const [id] = game.split("/");
  return Object.entries(roundOf(game)?.tournament?.modes ?? {}).filter(([key]) => !setup.excluded.includes(id + "/" + key));
}

/** The same ticket in the editor, on TV and on the way into a round. */
export function ticket(item: Entry, roundSeconds?: number) {
  const game = gameOf(item), [id] = game.split("/"), round = roundOf(game), menu = round?.tournament;
  const s = settingsOf(item), mode = modeOf(item);
  const variant = menu?.modes && Object.hasOwn(menu.modes, mode) ? menu.modes[mode] : undefined, level = variant?.level ?? s?.level;
  const name = gameName(game), title = variant?.name ?? name;
  const field = level ? menu?.maps && Object.hasOwn(menu.maps, level) && menu.maps[level] : menu?.maps && "Random map";
  const seconds = s?.seconds ?? round?.big ?? roundSeconds;
  const details = [field, menu?.seconds && seconds && clock(seconds), s?.noLaw && "No law"].filter(Boolean).join(" · ");
  const image = roundImage(id + "/" + mode);
  return { name, title, about: variant?.about ?? gameAbout(game), details, image, level, teams: variant?.teams };
}

type Tab = "Mode" | "Map" | "Rules";
const button = (label: string, press: () => void, className = "") =>
  el("button", { type: "button", className, onclick: () => { menuSounds.press(); press(); } }, label);

/** The host can try choices locally. The room only changes on the big button. `laws` is off once the vote for the round is over. */
export function chooseRound(item: Entry, setup: Pick<Setup, "excluded" | "teams">, label: string, seconds: number, done: (s: Settings) => void, laws = true): HTMLDialogElement {
  const game = gameOf(item), [id, base] = game.split("/"), round = roundOf(game)!, menu = round.tournament ?? {};
  const name = gameName(game), draft = supported(item, round, setup.excluded);
  const modes = offeredModes(game, setup);
  const tabs: Tab[] = [];
  if (modes.length > 1) tabs.push("Mode");
  if (menu.maps) tabs.push("Map");
  if (menu.seconds || (laws && round.laws.length)) tabs.push("Rules");
  let tab = tabs[0];
  const preview = el("div", { className: "pick-preview" }), options = el("div", { className: "pick-options" });
  const nav = el("nav", { className: "pad-tabs", ariaLabel: "Round settings" }), summary = el("div", { ariaLive: "polite" });
  const accept = button(label, () => { root.close(); done(draft); }, "candy gold");
  const back = button("Back", () => root.close(), "candy small");
  const root = el("dialog", { className: "cup-pick", ariaLabel: name + " round settings" },
    el("header", {}, back, el("h2", {}, name), sign("flag")), preview, nav, options, el("footer", {}, summary, accept));
  root.onclose = () => root.remove();

  function pick(label: string, on: boolean, choose: () => void, image?: string, kind?: string) {
    const b = button("", () => {
      const y = options.scrollTop;
      choose(); draw(); options.scrollTop = y;
      [...options.querySelectorAll("button")].find((e) => e.ariaLabel === label)?.focus({ preventScroll: true });
    });
    b.ariaLabel = label;
    b.ariaPressed = String(on);
    if (image) b.append(el("img", { alt: "", src: image }));
    b.append(el("b", {}, label));
    if (kind) b.append(el("small", {}, kind));
    if (on) b.append(el("i", {}, "✓"));
    options.append(b);
  }

  function draw(): void {
    const current = entry(game, draft)!, t = ticket(current, seconds), mode = modeOf(current);
    const fixed = menu.modes?.[mode]?.level;
    const team = t.teams ? t.teams === setup.teams ? "Play with your tournament team" : "The game makes two teams for this round" : "";
    const photo = tab === "Map" && t.level && stillOf(id, "places", t.level);
    preview.replaceChildren(el("img", { alt: "", src: photo || t.image }), el("div", {},
      el("h3", {}, t.title), el("p", {}, t.about), ...(team ? [el("small", {}, team)] : [])));
    summary.replaceChildren(el("b", {}, t.title), el("span", {}, t.details));
    nav.replaceChildren(...tabs.map((key) => {
      const b = button(key, () => {
        if (key === tab) return;
        tab = key; draw(); options.scrollTop = 0;
        nav.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
      });
      b.ariaPressed = String(tab === key);
      return b;
    }));
    options.replaceChildren();
    options.dataset.tab = tab;
    if (tab === "Mode") {
      for (const [key, variant] of modes) pick(variant.name, key === mode, () => {
        if (key === base) delete draft.mode; else draft.mode = key;
        if (draft.level && !mapsFor(menu, key).includes(draft.level)) delete draft.level;
      }, stillOf(id, "rounds", key), variant.teams ? "2 teams" : "");
    } else if (tab === "Map") {
      if (!fixed) pick("Random map", !draft.level, () => { delete draft.level; });
      for (const key of mapsFor(menu, mode)) pick(menu.maps![key], t.level === key, () => { draft.level = key; }, stillOf(id, "places", key));
      if (fixed) options.append(el("p", {}, t.title + " always uses " + menu.maps![fixed] + "."));
    } else {
      if (menu.seconds) {
        options.append(el("h3", {}, "Time limit"));
        // A voted game already has the time that suits it.
        if (laws || !menu.usual) pick("Default · " + clock(seconds), !draft.seconds, () => { delete draft.seconds; });
        for (const limit of menu.seconds) pick(clock(limit), draft.seconds === limit, () => { draft.seconds = limit; });
      }
      if (laws && round.laws.length) {
        options.append(el("h3", {}, "Laws"), el("p", {}, "From round two, the last player can pick a twist if Party laws are on."));
        pick("Allow a law", !draft.noLaw, () => { delete draft.noLaw; });
        pick("No law", !!draft.noLaw, () => { draft.noLaw = true; });
      }
    }
  }
  document.body.append(root);
  draw();
  root.showModal();
  return root;
}
