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
