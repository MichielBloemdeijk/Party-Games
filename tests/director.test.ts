import { expect, test } from "vitest";
import { Director } from "../core/client/director.ts";

const field = ["Ann", "Bob", "Cam", "Dee"].map((id, i) => ({ id, score: 8 - i, eligible: true }));

test("automatic shots follow public action without instant cuts or replaying old events", () => {
  const tv = new Director();
  expect(tv.pick(field, 200)).toBe("Ann");
  tv.action("Bob", 1100);
  expect(tv.pick(field, 1700)).toBe("Ann");
  expect(tv.pick(field, 2400)).toBe("Bob");
  tv.action("Dee", 2600);
  expect(tv.pick(field, 5000)).toBe("Bob");
  expect(tv.pick(field, 9400)).toBe("Cam");
  expect(tv.pick(field, 17000)).toBe("Ann");
});

test("players leaving and hidden subjects never hold the camera", () => {
  const tv = new Director();
  tv.pin("Cam");
  tv.action("Bob", 1000);
  expect(tv.pick(field, 1100)).toBe("Cam");
  expect(tv.pick(field.filter(p => p.id !== "Cam"), 1400)).toBe("Ann");
  expect(tv.lock).toBe("");
  const out = field.map((p, i) => ({ ...p, eligible: i > 0 }));
  expect(tv.pick(out, 1500)).toBe("Bob");
  tv.action("Ann", 3900);
  expect(tv.pick(out, 3950)).toBe("Bob");
  expect(tv.pick([], 4100)).toBe("");
  tv.pin("Dee"); tv.reset();
  expect(tv.pick(field, 4300)).toBe("Ann");
});

test("a quiet match visits all twelve players and returns to the leader", () => {
  const tv = new Director();
  const players = Array.from({ length: 12 }, (_, i) => ({ id: "" + (i + 1), score: 12 - i, eligible: true }));
  const shown = Array.from({ length: 22 }, (_, i) => tv.pick(players, i * 7000));
  expect(new Set(shown).size).toBe(12);
  expect(shown.filter(id => id === "1").length).toBeGreaterThan(3);
});
