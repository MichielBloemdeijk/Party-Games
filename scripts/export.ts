// npm run export [game]: writes the settings, levels and network format of the games as JSON for other engines.
import { mkdirSync, writeFileSync } from "node:fs";
import { pick } from "../core/server/games.ts";
import { MAX_PLAYERS, NUM_COLORS, TICK_RATE } from "../core/shared/config.ts";
import type { GameDef } from "../core/shared/game.ts";
import type { PortDef } from "../core/shared/reference.ts";

type Kind = string | { map: Kind } | { array: Kind } | (new () => object);
/** Every synced type with its fields, in the order in which they are numbered on the network. */
function types(root: any): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  const name = (t: Kind): string => {
    if (typeof t === "string") return t;
    if (typeof t === "function") { visit(t); return t.name; }
    return "map" in t ? `map of ${name(t.map)}` : "array" in t ? `array of ${name(t.array)}` : JSON.stringify(t);
  };
  const visit = (type: any) => {
    if (out[type.name]) return;
    const fields = out[type.name] = {} as Record<string, string>, meta = type[Symbol.metadata];
    for (const f of Object.values(meta) as { type: Kind; name: string }[]) if (f?.name) fields[f.name] = name(f.type);
  };
  visit(root);
  return out;
}

for (const id of pick(process.argv.slice(2))) {
  const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, port = (await import(`../games/${id}/port.ts`)).default as PortDef<any>;
  const content = def.store.defaultContent(), dir = `export/${id}`, state = def.create({ content, emit: () => {}, tell: () => {} }).state;
  const files = {
    "settings.json": { content, fields: Object.fromEntries(Object.keys(content).map((g) => [g, def.store.fieldsOf(g)])) },
    "levels.json": port.levels(content),
    "network.json": { room: id, tickRate: TICK_RATE, maxPlayers: MAX_PLAYERS, colors: NUM_COLORS, input: types(def.input), limits: def.sanitize, state: types(state.constructor) },
  };
  mkdirSync(dir, { recursive: true });
  for (const [file, data] of Object.entries(files)) writeFileSync(`${dir}/${file}`, JSON.stringify(data, null, 1));
  console.log(`${dir}: ${Object.keys(files).join(", ")}`);
}
