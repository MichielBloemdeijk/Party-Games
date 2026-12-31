import { afterEach, expect, test, vi } from "vitest";
import { Controls, Looker } from "../client/controls.ts";
import { Touch } from "../client/touch.ts";
import { PaintSim } from "../sim.ts";
import { IDLE } from "../schema.ts";
import { rngFrom } from "../../../core/shared/random.ts";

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

function phone() {
  const page = new EventTarget(), buttons = new Map<string, HTMLElement>();
  const element = () => {
    const classes = new Set<string>();
    return Object.assign(new EventTarget(), {
      append() {}, firstElementChild: { style: {} }, style: { setProperty() {} },
      classList: { add() {}, remove() {}, toggle(key: string, on: boolean) { if (on) classes.add(key); else classes.delete(key); }, contains: (key: string) => classes.has(key) },
    });
  };
  const root = Object.assign(new EventTarget(), { append(b: HTMLElement) { buttons.set(b.className, b); } });
  vi.stubGlobal("document", { createElement: element, getElementById: () => root, body: element() });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("addEventListener", page.addEventListener.bind(page));
  const touch = new Touch(new Looker(), () => {});
  const button = (key: string) => buttons.get("act " + key)!;
  const press = (key: string, pointerId: number) => button(key).dispatchEvent(Object.assign(new Event("pointerdown"), { pointerId, pointerType: "touch" }));
  const release = (pointerId: number) => page.dispatchEvent(Object.assign(new Event("pointerup"), { pointerId }));
  return { touch, button, press, release };
}

test("holding a finger on a reward uses it once while Shoot keeps firing", () => {
  const { touch, press, release } = phone();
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

test("Aim replaces Shoot and keeps the ammo count until manual fire is wanted or needed", () => {
  const { touch, button, press, release } = phone(), sim = new PaintSim({ rng: rngFrom(2) });
  sim.toLobby();
  const me = sim.addPlayer("a", "A");
  me.a.weapon = "marker"; me.a.ammo = 3;
  const layout = (showFire = false) => {
    touch.update(me, sim.content, true, showFire);
    return [button("a").hidden, button("zoom").classList.contains("primary"), button("zoom").firstElementChild!.textContent];
  };
  expect(layout()).toEqual([true, true, "Aim 3"]);
  expect(button("zoom").classList.contains("low")).toBe(true);
  press("zoom", 1);
  expect([touch.looking, touch.down("zoom"), touch.down("a")]).toEqual([true, true, false]);
  release(1);
  expect(layout()).toEqual([true, true, "Lower 3"]);
  touch.stand();
  expect(layout(true)).toEqual([false, false, "Aim"]);
  expect(button("zoom").classList.contains("low")).toBe(false);
  press("a", 2);
  expect(touch.down("a")).toBe(true);
  expect(layout()).toEqual([true, true, "Aim 3"]);
  expect(touch.down("a")).toBe(false);
  release(2);
  for (const weapon of ["bow", "paintcan", "roller", "brush"]) {
    me.a.weapon = weapon;
    expect(layout()).toEqual([false, false, "Aim"]);
  }
});

test("One Ball Left highlights Dash after a miss and only offers Reload with a refillable marker", () => {
  const { touch, button } = phone(), sim = new PaintSim({ rng: rngFrom(2) });
  sim.toLobby();
  const me = sim.addPlayer("a", "A");
  sim.content.modes.lastball.countdown = 0;
  sim.setMode("lastball"); sim.startMatch();
  const cues = () => {
    touch.update(me, sim.content, true);
    return {
      reloadHidden: button("reload").hidden,
      highlighted: ["reload", "dash"].filter((key) => button(key).classList.contains("needed")),
    };
  };
  expect(cues()).toEqual({ reloadHidden: true, highlighted: [] });
  sim.apply("a", { ...IDLE, a: true }, 1 / 60);
  expect(cues()).toEqual({ reloadHidden: true, highlighted: ["dash"] });
  me.dashCd = 1;
  expect(cues()).toEqual({ reloadHidden: true, highlighted: [] });
  me.dashCd = 0; me.a.ammo = 1;
  expect(cues()).toEqual({ reloadHidden: true, highlighted: [] });
  sim.setMode("splatrace"); me.a.ammo = 0;
  expect(cues()).toEqual({ reloadHidden: false, highlighted: ["reload"] });
});
