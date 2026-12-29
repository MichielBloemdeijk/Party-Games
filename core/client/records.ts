import "./records.css";
import { BoardsPane } from "./boards.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { Lessons } from "./lessons.ts";
import { AchievementList } from "./list.ts";
import { menuSounds } from "./menu-sounds.ts";
import { explain } from "./tooltip.ts";

/** Keyboard and controller input stays inside the window that is on top. */
export const openPane = (): HTMLElement | null => document.querySelector(".pane:not([hidden])");

/** The same buttons in the main menu, the lobby and the pause menu. */
export class Records {
  readonly root: HTMLElement;
  readonly list: AchievementList;
  constructor(game = "") {
    const boards = new BoardsPane(game), lessons = new Lessons(game);
    this.list = new AchievementList(game, GAMES[game]?.name);
    for (const [button, title, text] of [
      [boards.button, "Leaderboards", "Compare scores, stats and awards."],
      [this.list.button, "Achievements", "See what you’ve earned and what to try next."],
      [lessons.button, "Practice", "Choose which games to practise again."],
    ] as const) {
      button.className = "candy small";
      button.dataset.kind = title.toLowerCase();
      explain(button, { name: title, text });
      button.addEventListener("click", () => menuSounds.press());
    }
    this.root = el("div", { className: "records" }, boards.button, this.list.button, lessons.button);
  }
}
