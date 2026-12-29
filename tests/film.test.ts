import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { openBrowser } from "../scripts/browser.ts";

// Draws all effects of the graphics kit in a real browser, and reads the picture back.
const browser = await openBrowser(["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"]); let server: ViteDevServer;
beforeAll(async () => { if (browser) { server = await createServer({ configFile: false, cacheDir: `node_modules/.vite/film-${process.pid}`, server: { port: 6200 + (process.pid % 90), hmr: false }, logLevel: "silent" }); await server.listen(); } }, 60_000);
afterAll(async () => { await browser?.close(); await server?.close(); });

test.skipIf(!browser)("every pixel of every effect is a number, and one that is not makes no hole", async () => {
  const page = await browser!.newPage(), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:${server.config.server.port}/docs/gallery/check.html`);
  const got = await page.waitForFunction(() => (window as unknown as { check?: { bad: number; frames: number; hole: number } }).check, null, { timeout: 110_000 });
  const { bad, frames, hole } = (await got.jsonValue())!;
  expect(errors).toEqual([]);
  expect(frames).toBeGreaterThan(30);
  expect(bad).toBe(0);
  expect(hole).toBe(0);
}, 120_000);

test.skipIf(!browser)("a box shades only the floor beside it and the reflected lamp follows the camera", async () => {
  const page = await browser!.newPage();
  try {
    await page.goto(`http://localhost:${server.config.server.port}/docs/gallery/check.html?floor`);
    const result = await page.waitForFunction(() => (window as unknown as { floorLight?: { edge: number; open: number; bands: number; left: number; right: number; error: number } }).floorLight);
    const { edge, open, bands, left, right, error } = (await result.jsonValue())!;
    expect(open - edge).toBeGreaterThan(15);
    expect(bands).toBeLessThan(4);
    expect(left).toBeGreaterThan(12);
    expect(right).toBeGreaterThan(12);
    expect(error).toBe(0);
  } finally { await page.close(); }
}, 60_000);

test.skipIf(!browser)("reflections return after graphics context loss", async (t) => {
  const page = await browser!.newPage();
  try {
    await page.goto(`http://localhost:${server.config.server.port}/docs/gallery/check.html?restore`);
    await page.waitForFunction(() => "recovery" in window);
    const count = await page.evaluate(() => (window as unknown as { recovery: { before: number; after: number; gas: number; repainted: number; error: number } | null }).recovery);
    if (!count) return t.skip("No context loss extension");
    expect(count.before).toBeGreaterThan(100);
    expect(count.after).toBeCloseTo(count.before, -1);
    expect(count.gas).toBeGreaterThan(0);
    expect(count.repainted).toBe(count.gas);
    expect(count.error).toBe(0);
  } finally { await page.close(); }
}, 60_000);

test.skipIf(!browser)("replays keep the live view on TV and give players the choice at results", async () => {
  const page = await browser!.newPage({ viewport: { width: 640, height: 360 } });
  try {
    const url = `http://localhost:${server.config.server.port}/replay`;
    await page.route(url, route => route.fulfill({ contentType: "text/html", body: '<!doctype html><body><script type="module" src="/tests/check-replay.ts"></script>' }));
    await page.goto(url);
    const results = await page.evaluate(() => (window as unknown as { checked: unknown[] }).checked);
    const red = [255, 0, 0], green = [0, 255, 0];
    const both = { masked: 0, showing: true, skipped: true, textures: 0, error: 0, cleared: true };
    expect(results).toEqual([
      { ...both, live: green, corner: green, middle: red, late: green, resets: ["visibility", "timer"] },
      { ...both, live: green, corner: red, middle: green, late: null, resets: [] },
    ]);
  } finally { await page.close(); }
}, 60_000);
