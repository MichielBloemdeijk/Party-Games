import { afterEach, expect, test, vi } from "vitest";
import { Controls } from "../client/controls.ts";

afterEach(() => { vi.unstubAllGlobals(); });

function mouse(touch = false) {
  const page = new EventTarget(), canvas = new EventTarget() as HTMLElement;
  const element = () => Object.assign(new EventTarget(), { append() {}, classList: { add() {}, remove() {}, toggle() {} } });
  const overlay = element();
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("document", { createElement: element, getElementById: () => overlay, body: element() });
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  vi.stubGlobal("screen", {});
  vi.stubGlobal("matchMedia", () => ({ matches: touch }));
  const controls = new Controls(canvas, () => {});
  return {
    controls, page, overlay,
    down: (button: number, target: EventTarget = canvas) => target.dispatchEvent(Object.assign(new Event("mousedown"), { button })),
    up: (button: number) => page.dispatchEvent(Object.assign(new Event("mouseup"), { button })),
  };
}

test.each([0, 2])("release button %i first after bracing and kicking together", (first) => {
  const { controls, down, up } = mouse();
  down(0); down(2); controls.used();
  expect(controls.down("a") && controls.down("b")).toBe(true);
  up(first);
  expect(controls.down("a")).toBe(first === 2);
  expect(controls.down("b")).toBe(first === 0);
  up(2 - first);
  expect(controls.down("a") || controls.down("b")).toBe(false);
});

test("a quick kick during a brace lasts one step and losing focus releases the brace", () => {
  const { controls, page, down, up } = mouse();
  down(0); down(2); up(2);
  expect(controls.down("b")).toBe(true);
  controls.used();
  expect(controls.down("b")).toBe(false);
  expect(controls.down("a")).toBe(true);
  page.dispatchEvent(new Event("blur"));
  expect(controls.down("a")).toBe(false);
});

test("a mouse can take over from the touch overlay", () => {
  const { controls, overlay, down } = mouse(true);
  expect(controls.touching).toBe(true);
  down(0, overlay);
  expect(controls.touching).toBe(false);
  expect(controls.down("a")).toBe(true);
});

test("releasing a mouse click does not drop a keyboard brace", () => {
  const { controls, page, down, up } = mouse();
  page.dispatchEvent(Object.assign(new Event("keydown"), { code: "Space" }));
  down(0); up(0); controls.used();
  expect(controls.down("a")).toBe(true);
  page.dispatchEvent(Object.assign(new Event("keyup"), { code: "Space" }));
  expect(controls.down("a")).toBe(false);
});

test("cancelling the mouse releases both buttons", () => {
  const { controls, page, down } = mouse();
  down(2); down(0); controls.used();
  page.dispatchEvent(Object.assign(new Event("pointercancel"), { pointerType: "mouse" }));
  expect(controls.down("a") || controls.down("b")).toBe(false);
});
