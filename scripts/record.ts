// npm run record [game]: records the reference matches again, after a deliberate change to the rules.
import { writeFileSync } from "node:fs";
import { pick } from "../core/server/games.ts";
import { record } from "../core/shared/reference.ts";
for (const id of pick(process.argv.slice(2))) {
  const [def, port] = await Promise.all(["game", "port"].map(async (f) => (await import(`../games/${id}/${f}.ts`)).default));
  const ref = record(def, port), rows = (list: unknown[]) => `[\n${list.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
  // One line per moment, so changes are easy to read.
  writeFileSync(`games/${id}/tests/reference.json`, `{\n${Object.entries(ref).map(([k, v]) => `"${k}": ${Array.isArray(v) ? rows(v) : JSON.stringify(v)}`).join(",\n")}\n}\n`);
  console.log(`${id}: ${ref.inputs.length} inputs, ${ref.effects.length} effects, ${ref.states.length} states`);
}
