import type { Page } from "playwright-core";

// A controller that is not there, for tests: the page gets one from navigator.getGamepads.

declare global { interface Window { pad: { id: string; down: number[]; axes: number[]; shakes: number }; heard: string[] } }
/** Runs in the page before the game does. */
export function pretendPad(): void {
  window.pad = { id: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)", down: [], axes: [0, 0, 0, 0], shakes: 0 }; window.heard = [];
  navigator.getGamepads = () => [{ id: window.pad.id, index: 0, connected: true, mapping: "standard", timestamp: 0, axes: window.pad.axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: window.pad.down.includes(i), touched: false, value: window.pad.down.includes(i) ? 1 : 0 })), vibrationActuator: { playEffect: async () => { window.pad.shakes++; return "complete"; } } } as unknown as Gamepad];
  for (const type of ["keydown", "keyup"]) addEventListener(type, (e) => window.heard.push(`${type} ${(e as KeyboardEvent).code}`));
}
export const hold = (page: Page, ...down: number[]) => page.evaluate((d) => { window.pad.down = d; }, down);
/** Counted in pictures and not in time, because a page that just opened draws slowly. */
export const drawn = (page: Page) => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
export const press = async (page: Page, button: number) => { await hold(page, button); await drawn(page); await hold(page); await drawn(page); };
export const heard = (page: Page) => page.evaluate(() => window.heard.splice(0));
export const B = 0, A = 1, R = 5, PLUS = 9;
