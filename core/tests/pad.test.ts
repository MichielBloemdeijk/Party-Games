import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { findPad } from "../client/pad.ts";

test("understands a Switch 2 Pro Controller on a cable, next to one that is not there any more", () => {
  const one = (index: number, axes: number[], down: number[]) => ({ id: "Switch 2 Pro Controller (Vendor: 057e Product: 2069)", index, connected: true, mapping: "", axes, buttons: Array.from({ length: 21 }, (_, i) => ({ pressed: down.includes(i), value: 0 })) }) as unknown as Gamepad;
  const look = (axes: number[], down: number[]) => {
    Object.assign(navigator, { getGamepads: () => [one(0, [0, 0, 0, 0, 0, 0], []), one(1, axes, down)] });
    const p = findPad()!;
    return { index: p.index, x: p.x, y: p.y, down: p.buttons.flatMap((b, i) => (b ? [i] : [])) };
  };
  expect(look([0, 0.75, 0, 0, 0, 0], [])).toMatchObject({ index: 1, y: -1, down: [] });
  // The plus, and then the left trigger with the cross up.
  expect(look([0.05, 0.09, 0, 0, 0, 0], [6])).toMatchObject({ index: 1, down: [9] });
  expect(look([0, 0, 0, 0, 0, 0], [11, 13])).toMatchObject({ index: 1, down: [6, 12] });
});

test("a game that you can play with a controller never names a key itself, because yours can be another one", () => {
  const fixed = /(?<!\[)WASD|W A S D|<(kbd|b)>(?!H<)[A-Z]<|\b(Space|SPACE|Shift) (or|and|drops|is boost)\b|"Shift:|<(kbd|b)>(Space|Shift|Esc)\b|\b([Pp]ress|[Hh]old) (<\w+>)?(Space|SPACE|Shift|Enter|[B-HJ-Z])\b|content: "[^"]*\b[A-Z]:|el\("kbd", *\{[^}]*\}, *"(?!H")\w/;
  const wrong: string[] = [];
  for (const game of readdirSync("games")) {
    const files = (readdirSync(join("games", game), { recursive: true }) as string[]).filter((f) => /client.*\.(ts|css)$/.test(f)).map((f) => join("games", game, f));
    if (!files.some((f) => readFileSync(f, "utf8").includes("padKeys("))) continue;
    for (const f of files) readFileSync(f, "utf8").split("\n").forEach((line, i) => { const m = !/^\s*(\/\/|\/?\*)/.test(line) && fixed.exec(line); if (m) wrong.push(`${f}:${i + 1} ${m[0]}: use hint() of core/client/pad.ts`); });
  }
  expect(wrong).toEqual([]);
});

test("the right stick of a Switch 2 Pro Controller on a cable has its own numbers, and up is minus", async () => {
  const { findPad } = await import("../client/pad.ts");
  const pad = { id: "Switch 2 Pro Controller (Vendor: 057e Product: 2069)", index: 1, connected: true, mapping: "", axes: [0, 0, 0, 0.75, 0, 0.375], buttons: [] };
  Object.defineProperty(navigator, "getGamepads", { value: () => [pad], configurable: true });
  expect(findPad()).toMatchObject({ x: 0, aimX: 1, aimY: -0.5 });
  Object.assign(pad, { id: "Xbox", mapping: "standard", axes: [0, 0, 0.5, -1] });
  expect(findPad()).toMatchObject({ aimX: 0.5, aimY: -1 });
});
