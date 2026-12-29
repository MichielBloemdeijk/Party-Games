// Somebody forgot their PIN: npm run forget-pin <name>. The next one to log in with that name chooses a new PIN and gets everything back.
// It works while the games are running. Matches from development are in another file, so add --dev for those.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Accounts } from "../core/server/accounts.ts";
import { ROOT } from "../core/server/games.ts";

const args = process.argv.slice(2), name = args.filter((a) => a !== "--dev").join(" "), file = join(process.env.SAVE_DIR ?? join(ROOT, "saves"), args.includes("--dev") ? "history-dev.db" : "history.db");
if (!name || !existsSync(file)) { console.log(name ? "Nobody has played here yet." : "Say who: npm run forget-pin <name>"); process.exit(1); }
const db = new DatabaseSync(file);
db.exec("PRAGMA busy_timeout = 2000");
const done = new Accounts(db).forget(name);
db.close();
console.log(done ? `${name} can choose a new PIN now.` : `Nobody logs in as ${name}.`);
process.exit(done ? 0 : 1);
