import "./records.css";
import { BoardsPane } from "./boards.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { Lessons } from "./lessons.ts";
import { AchievementList } from "./list.ts";
import { menuSounds } from "./menu-sounds.ts";
import { nightPane } from "./night.ts";
import { Pane } from "./pane.ts";
import { icon } from "./wardrobe.ts";

/** Keyboard and controller input stays inside the window that is on top. */
export const openPane = (): HTMLElement | null => document.querySelector(".pane:not([hidden])");
const CUP = '<path fill-rule="evenodd" d="M6 1.500h12V4h4.500v3.500c0 3.300-2.300 5.600-5.300 6-.900 1.500-2.100 2.500-3.700 2.900V19H17a1.500 1.500 0 0 1 1.500 1.500V23h-13v-2.500A1.500 1.500 0 0 1 7 19h3.500v-2.600c-1.600-.400-2.800-1.400-3.700-2.900-3-.400-5.300-2.700-5.300-6V4H6zM6 6.500H4v1c0 1.500.800 2.700 2.200 3.200A13 13 0 0 1 6 8.500zM18 6.500v2c0 .800-.100 1.500-.200 2.200 1.400-.500 2.200-1.700 2.200-3.200v-1z"/>';

/** One cup in the main menu, the lobby and the pause menu, for everything that people did: the leaderboards, the achievements, practice and tonight. */
export class Records {
  readonly root: HTMLElement;
  readonly list: AchievementList;
  constructor(game = "") {
    const boards = new BoardsPane(game), lessons = new Lessons(game);
    this.list = new AchievementList(game, GAMES[game]?.name);
    const all: [name: string, pane: () => Pane][] = [["Leaderboards", () => boards], ["Achievements", () => this.list], ["Practice", () => lessons], ["Tonight", nightPane]];
    Pane.tabs = (now) => [el("nav", { className: "kinds-of pad-tabs" }, ...all.map(([name, pane]) => {
      const on = pane === nightPane ? now.id === "night" : pane() === now;
      return el("button", { className: "candy small" + (on ? " on" : ""), ariaPressed: String(on), onclick: () => { if (on) return; menuSounds.press(); const next = pane(); next.toggle(true); now.toggle(false); next.focusTab(); } }, name);
    }))];
    this.root = el("div", { className: "records" }, el("button", { className: "candy round cup", ariaLabel: "Leaderboards and achievements", tip: { name: "Leaderboards and achievements", text: "Compare scores, see what you’ve earned, practise again, and look back at tonight." }, onclick: () => { menuSounds.press(); boards.toggle(true); } }, icon(CUP), el("span", {}, "Records")));
  }
}
