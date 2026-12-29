import { expect, test } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { transform } from "lightningcss";

const files = ["core", "games"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts")).map((f) => join(d, f).replaceAll("\\", "/")));
/** Every import between files of this project. */
const imports = files.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/(?:from|import\(|import)\s*"(\.[^"]+)"/g)]
  .map((m) => ({ file, to: normalize(join(dirname(file), m[1])).replaceAll("\\", "/") })));
const gameOf = (f: string) => /^games\/([^/]+)\//.exec(f)?.[1];
const broken = (rule: (i: { file: string; to: string }) => boolean) => imports.filter(rule).map((i) => `${i.file} imports ${i.to}`);

test("core never depends on a game", () => {
  expect(imports.length).toBeGreaterThan(100);
  expect(broken((i) => i.file.startsWith("core/") && !!gameOf(i.to))).toEqual([]);
});
test("games never depend on each other", () => {
  expect(broken((i) => !!gameOf(i.file) && !!gameOf(i.to) && gameOf(i.file) !== gameOf(i.to))).toEqual([]);
});
test("browsers are only opened with openBrowser, which leaves the real mouse alone", () => {
  const code = ["core", "games", "tests", "scripts"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.(ts|mjs|js)$/.test(f)).map((f) => join(d, f).replaceAll("\\", "/")));
  expect(code.filter((f) => /\b(chromium|firefox|webkit)\s*\.\s*launch/.test(readFileSync(f, "utf8")))).toEqual(["scripts/browser.ts"]);
});
test("rules and settings run without graphics or networking", () => {
  const rules = (f: string) => f.startsWith("core/shared/") || /^games\/[^/]+\/[^/]+\.ts$/.test(f);
  expect(broken((i) => rules(i.file) && (/\/(client|server)\//.test(i.to)))).toEqual([]);
});

test("styles avoid mixing transform with individual transforms in one rule", () => {
  // The minifier can drop individual transforms when it also sees transform in the same rule.
  const mixed: string[] = [];
  for (const dir of ["core", "games"]) {
    for (const name of readdirSync(dir, { recursive: true }) as string[]) {
      if (!name.endsWith(".css")) continue;
      const file = join(dir, name);
      const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (/(?:^|;)\s*transform\s*:/.test(body) && /(?:^|;)\s*(?:translate|rotate|scale)\s*:/.test(body)) {
          mixed.push(file + " " + selector.trim());
        }
      }
    }
  }
  expect(mixed).toEqual([]);
});

test("every style sheet can be built", () => {
  // The dev server and a browser skip a broken rule, but the build that people play stops at it. This is what that build uses.
  const broken: string[] = [];
  for (const dir of ["core", "games", "phone"]) for (const name of readdirSync(dir, { recursive: true }) as string[]) {
    if (!name.endsWith(".css")) continue;
    try { transform({ filename: name, code: readFileSync(join(dir, name)), minify: true }); } catch (e) { broken.push(`${join(dir, name)}: ${(e as Error).message}`); }
  }
  expect(broken).toEqual([]);
});
