import { afterEach, expect, it, vi } from "vitest";
import { Controls } from "../client/controls.ts";

afterEach(() => vi.unstubAllGlobals());

function mouse() {
  const page = new EventTarget(), canvas = new EventTarget();
  const element = () => Object.assign(new EventTarget(), { append() {}, classList: { remove() {} } });
  vi.stubGlobal("document", { createElement: element, getElementById: element });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  const controls = new Controls(canvas as HTMLElement, () => {});
  return (type: string, buttons: number, button: number) => {
    const target = type === "pointerdown" ? canvas : page;
    target.dispatchEvent(Object.assign(new Event(type), { pointerType: "mouse", pointerId: 1, buttons, button }));
    const state = [controls.down("a"), controls.down("b")];
    controls.used();
    return state;
  };
}

const left = { button: 0, mask: 1, actions: [true, false] }, right = { button: 2, mask: 2, actions: [false, true] };

it.each([[left, right], [right, left]])("lets two mouse actions overlap and release independently, order %#", (first, second) => {
  const press = mouse();
  expect(press("pointerdown", first.mask, first.button)).toEqual(first.actions);
  expect(press("pointermove", 3, second.button)).toEqual([true, true]);
  expect(press("pointermove", second.mask, first.button)).toEqual(second.actions);
  expect(press("pointerup", 0, second.button)).toEqual([false, false]);
});

it("ignores drags started outside the game and stops both actions on blur", () => {
  const press = mouse();
  expect(press("pointermove", 1, -1)).toEqual([false, false]);
  press("pointerdown", 1, 0);
  press("pointermove", 3, 2);
  expect(press("blur", 0, -1)).toEqual([false, false]);
  expect(press("pointermove", 3, -1)).toEqual([false, false]);
});
