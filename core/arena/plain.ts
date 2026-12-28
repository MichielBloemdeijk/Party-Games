// Load this before a game, and its rules run without the bookkeeping that sends changes to players. Every match still ends
// exactly the same, only much sooner. The arena does this by itself. For your own script, that has no players either:
//   node --import ./core/arena/plain.ts my-script.ts
// Workers that such a script starts do the same.
import { registerHooks } from "node:module";

const url = new URL("./plain-schema.ts", import.meta.url).href;
registerHooks({ resolve: (what, from, next) => (what === "@colyseus/schema" ? { url, shortCircuit: true } : next(what, from)) });
