import { expect, test, vi } from "vitest";
import { defaultContent } from "../library.ts";

// Just enough of a page for the sheet that the cards read, so that this needs no browser.
const sheet = { textContent: "", isConnected: true, append: () => {} };
vi.stubGlobal("document", { createElement: () => sheet, body: { classList: { toggle: () => {} } } });
const { withCups } = await import("../client/hud/cups.ts");

test("a Grand Prix has a card for every cup, and one race has a card for every track", () => {
  const c = defaultContent(), cups = withCups(c, "grandprix", "canyon").levels;
  expect(Object.values(cups).map((l) => l.name)).toEqual(["One Day Cup", "Wild Cup", "Shrunk Cup", "Make-Believe Cup"]);
  // The chosen level keeps its card, or the menu would not know what is chosen.
  expect(Object.keys(cups)).toEqual(["canyon", "snow", "aisle", "funfair"]);
  expect((cups.canyon as { about?: string }).about).toBe("4 races in this order: Gate Crash, Siesta, Red Canyon and Harbour Lights.");
  expect(Object.keys(withCups(c, "quick", "canyon").levels)).toEqual(Object.keys(c.levels));
});
test("the cards say what a match really drives, also with another number of races", () => {
  const c = defaultContent(); c.modes.grandprix.races = 2;
  expect((withCups(c, "pure", "snow").levels.snow as { about?: string }).about).toMatch(/^4 races/);
  expect((withCups(c, "grandprix", "snow").levels.snow as { about?: string }).about).toBe("2 races in this order: Frostbite Pass and Jungle Temple.");
  expect(sheet.textContent).toContain("1  Frostbite Pass\\a 2  Jungle Temple\"");
});
