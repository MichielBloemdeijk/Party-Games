import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { GameInfo } from "../shared/game.ts";
import { isLook, type Picked } from "../shared/looks.ts";

/** Remembers which look was picked for which game, for everybody. This is not a setting of the game: it changes nothing about the rules or the results. */
export class LookStore {
  private file: string;
  private games: readonly string[];
  readonly picked: Picked = {};

  constructor(file: string, games: readonly string[]) {
    this.file = file; this.games = games;
    try { if (existsSync(file)) for (const [key, look] of Object.entries(JSON.parse(readFileSync(file, "utf8")))) if (this.known(key) && (look === "now" || isLook(look))) this.picked[key] = look; }
    catch (e) { console.warn("Could not read which looks were picked:", e); }
  }
  /** The game, and for minigames also which one. */
  private known(key: string): boolean { return /^[a-z0-9-]{1,40}(\/[A-Za-z0-9_-]{1,40})?$/.test(key) && this.games.includes(key.split("/")[0]); }

  /** An empty look clears the override. "now" explicitly requests the original drawing. */
  set(key: unknown, look: unknown): boolean {
    if (typeof key !== "string" || !this.known(key) || (look !== "" && look !== "now" && !isLook(look))) return false;
    // Modes can have any name, so this list must not grow forever.
    if (look && !(key in this.picked) && Object.keys(this.picked).length >= 200) return false;
    if (look) this.picked[key] = look; else delete this.picked[key];
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.picked, null, 2));
    renameSync(`${this.file}.tmp`, this.file);
    return true;
  }
}

/** The host of a game picks its look, and everybody can while nobody is in there. Whoever sits at the PC that runs the games always can. */
export const mayPick = (info: GameInfo | undefined, player: string, thisPc: boolean): boolean => thisPc || !info || !info.people || !!info.openAdmin || (!!player && info.host === player);
