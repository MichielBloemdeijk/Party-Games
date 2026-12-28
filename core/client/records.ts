import "./records.css";
import { BoardsPane } from "./boards.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { AchievementList } from "./list.ts";
import { menuSounds } from "./menu-sounds.ts";

/** Keyboard and controller input stays inside the window that is on top. */
export const openPane = (): HTMLElement | null => document.querySelector(".pane:not([hidden])");

/** The same two buttons in the main menu, the lobby and the pause menu. */
export class Records {
  readonly root: HTMLElement;
  readonly list: AchievementList;
  constructor(game = "") {
    const boards = new BoardsPane(game);
    this.list = new AchievementList(game, GAMES[game]?.name);
    for (const [button, title] of [[boards.button, "Leaderboards"], [this.list.button, "Achievements"]] as const) {
      button.className = "candy small";
      button.title = title;
      button.addEventListener("click", () => menuSounds.press());
    }
    this.root = el("div", { className: "records" }, boards.button, this.list.button);
  }
}
