import { afterEach, expect, test, vi } from "vitest";
import { Controls, Looker } from "../client/controls.ts";
import { Touch } from "../client/touch.ts";

afterEach(() => { vi.unstubAllGlobals(); });

function mouse() {
  const page = new EventTarget(), canvas = new EventTarget() as HTMLElement, look = new Looker();
  vi.stubGlobal("document", Object.assign(new EventTarget(), { pointerLockElement: canvas }));
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  const controls = new Controls(canvas, look);
  document.dispatchEvent(new Event("pointerlockchange"));
  return {
    controls, look,
    down: (button: number) => canvas.dispatchEvent(Object.assign(new Event("mousedown"), { button })),
    up: (button: number) => page.dispatchEvent(Object.assign(new Event("mouseup"), { button })),
    move: (movementX: number) => page.dispatchEvent(Object.assign(new Event("mousemove"), { movementX, movementY: 0 })),
  };
}

test.each([0, 2])("aim and fire are independent starting with button %i", (first) => {
  const { controls, down, up } = mouse();
  down(first);
  down(2 - first);
  expect(controls.down("zoom") && controls.down("a")).toBe(true);
  controls.used();
  up(first);
  expect(controls.down("zoom")).toBe(first === 0);
  expect(controls.down("a")).toBe(first === 2);
  up(2 - first);
  expect(controls.down("zoom") || controls.down("a")).toBe(false);
});

test("a short shot while aiming lasts one step and losing capture clears both buttons", () => {
  const { controls, down, up } = mouse();
  down(2); down(0); up(0);
  expect(controls.down("a")).toBe(true);
  controls.used();
  expect(controls.down("a")).toBe(false);
  expect(controls.down("zoom")).toBe(true);
  down(0);
  Object.assign(document, { pointerLockElement: null });
  document.dispatchEvent(new Event("pointerlockchange"));
  expect(controls.down("zoom") || controls.down("a")).toBe(false);
});

test("only filter the initial cursor warp, even when firing on slow frames", () => {
  const { look, move, down } = mouse();
  move(650);
  expect(look.yaw).toBe(0);
  down(0);
  move(650);
  expect(look.yaw).toBeCloseTo(650 * 0.0022);
});

test("holding a finger on a reward uses it once while Shoot keeps firing", () => {
  const page = new EventTarget(), buttons = new Map<string, EventTarget>();
  const element = () => Object.assign(new EventTarget(), { append() {}, classList: { add() {}, remove() {}, toggle() {} } });
  const root = Object.assign(new EventTarget(), { append(b: HTMLElement) { buttons.set(b.className, b); } });
  vi.stubGlobal("document", { createElement: element, getElementById: () => root, body: element() });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  const touch = new Touch(new Looker(), () => {});
  const press = (key: string, pointerId: number) => buttons.get("act " + key)!.dispatchEvent(Object.assign(new Event("pointerdown"), { pointerId, pointerType: "touch" }));
  const release = (pointerId: number) => page.dispatchEvent(Object.assign(new Event("pointerup"), { pointerId }));
  press("use", 1); press("a", 2);
  expect(touch.down("use")).toBe(true);
  touch.used();
  expect(touch.down("use")).toBe(false);
  expect(touch.down("a")).toBe(true);
  release(1); release(2);
  press("use", 3); release(3);
  expect(touch.down("use")).toBe(true);
  expect(touch.down("a")).toBe(false);
  touch.used();
  expect(touch.down("use")).toBe(false);
});
