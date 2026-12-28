import "./records.css";
import { BoardsPane } from "./boards.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { Lessons } from "./lessons.ts";
import { AchievementList } from "./list.ts";
import { menuSounds } from "./menu-sounds.ts";

/** Keyboard and controller input stays inside the window that is on top. */
export const openPane = (): HTMLElement | null => document.querySelector(".pane:not([hidden])");

/** The same buttons in the main menu, the lobby and the pause menu. */
export class Records {
  readonly root: HTMLElement;
  readonly list: AchievementList;
  constructor(game = "") {
    const boards = new BoardsPane(game), lessons = new Lessons(game);
    this.list = new AchievementList(game, GAMES[game]?.name);
    for (const [button, title] of [[boards.button, "Leaderboards"], [this.list.button, "Achievements"], [lessons.button, "Practice"]] as const) {
      button.className = "candy small";
      button.dataset.kind = title.toLowerCase();
      button.title = title;
      button.addEventListener("click", () => menuSounds.press());
    }
    this.root = el("div", { className: "records" }, boards.button, this.list.button, lessons.button);
  }
}
