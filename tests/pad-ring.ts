import type { Page } from "playwright-core";
import "../scripts/pretend-pad.ts";

/** Moves the ring of core/client/pad-pointer.ts with the left stick until it is on this place, and lets go. `where` runs in the page. */
export async function ringTo(page: Page, where: string): Promise<void> {
  const ok = await page.evaluate(async (code) => {
    const find = new Function(`return (${code})`) as () => { x: number; y: number }, next = () => new Promise(requestAnimationFrame), end = performance.now() + 15_000;
    let there = 0;
    while (performance.now() < end) {
      await next();
      const r = document.getElementById("pad-ring")!.getBoundingClientRect(), to = find(), dx = to.x - r.x, dy = to.y - r.y, d = Math.hypot(dx, dy);
      if (d < 14) { window.pad.axes = [0, 0, 0, 0]; if (++there > 6) return true; continue; }
      const push = Math.max(0.32, Math.min(1, d / 160)); there = 0; window.pad.axes = [dx / d * push, dy / d * push, 0, 0];
    }
    window.pad.axes = [0, 0, 0, 0]; return false;
  }, where);
  if (!ok) throw new Error(`The ring does not get to ${where}`);
}
