import { chromium, type Browser } from "playwright-core";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";

// Draws all effects of the graphics kit in a real browser, and reads the picture back.
let browser: Browser | null = null, server: ViteDevServer;
for (const channel of ["msedge", "chrome"]) browser ??= await chromium.launch({ channel, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"] }).catch(() => null);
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
