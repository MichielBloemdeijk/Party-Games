import { expect, test } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const files = ["core", "games"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts")).map((f) => join(d, f).replaceAll("\\", "/")));
/** Every import between files of this project. */
const imports = files.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/(?:from|import\(|import)\s*"(\.[^"]+)"/g)]
  .map((m) => ({ file, to: normalize(join(dirname(file), m[1])).replaceAll("\\", "/") })));
const gameOf = (f: string) => /^games\/([^/]+)\//.exec(f)?.[1];
const broken = (rule: (i: { file: string; to: string }) => boolean) => imports.filter(rule).map((i) => `${i.file} imports ${i.to}`);

test("core never depends on a game", () => {
  expect(imports.length).toBeGreaterThan(100);
  expect(broken((i) => i.file.startsWith("core/") && !!gameOf(i.to) && i.file !== "core/server/games.ts")).toEqual([]);
});
test("games never depend on each other", () => {
  expect(broken((i) => !!gameOf(i.file) && !!gameOf(i.to) && gameOf(i.file) !== gameOf(i.to))).toEqual([]);
});
test("rules and settings run without graphics or networking", () => {
  const rules = (f: string) => f.startsWith("core/shared/") || /^games\/[^/]+\/[^/]+\.ts$/.test(f);
  expect(broken((i) => rules(i.file) && (/\/(client|server)\//.test(i.to)))).toEqual([]);
});
