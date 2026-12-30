import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, BrowserContext, Page } from "playwright-core";
import { pick, tables } from "../core/server/games.ts";
import { openBrowser } from "./browser.ts";

/**
 * How the browser of a test draws: on the graphics card of this PC, through Vulkan, which makes shaders much faster than Direct3D.
 * Drawing on the processor takes about 80 seconds of it for every page that opens, so only a machine without a card does that.
 */
export const DRAW = [...(process.env.CI ? ["--use-angle=swiftshader"] : process.platform === "darwin" ? ["--use-angle=metal"] : ["--use-angle=vulkan"]), "--enable-unsafe-swiftshader", "--mute-audio"];

/** A port that nobody uses now. Other copies of this project may be testing on this PC at the same time. */
export const freePort = () => new Promise<number>((done, fail) => {
  const probe = createServer().once("error", fail);
  probe.listen(0, () => { const { port } = probe.address() as { port: number }; probe.close(() => done(port)); });
});

/** The Edge or Chrome of this PC for a test. Null when there is none, and then the test has to be skipped. Light graphics are enough for a test that only looks at buttons. */
export async function testBrowser(graphics?: "low"): Promise<Browser | null> {
  const browser = await openBrowser(DRAW);
  if (!browser && process.env.CI) throw new Error("There is no Edge or Chrome to test the pages with");
  if (!browser) { console.warn("Skipping the page tests: there is no Edge or Chrome on this PC"); return null; }
  const open = browser.newContext.bind(browser);
  browser.newContext = async (options) => { const context = await open(options); context.setDefaultNavigationTimeout(90_000); await context.addInitScript(calmly); if (graphics) await context.addInitScript((g) => localStorage.setItem("graphics", g), graphics); return context; };
  return browser;
}
/** Runs in the page before the game does: it draws one in three frames. Nobody is watching, and many pages are open at the same time. */
function calmly(): void {
  const frame = window.requestAnimationFrame.bind(window), stop = window.cancelAnimationFrame.bind(window), now = new Map<number, number>();
  let last = 0;
  window.requestAnimationFrame = (draw) => {
    const id = ++last; let skip = 2;
    const next = (t: number): void => { if (skip-- > 0) { now.set(id, frame(next)); return; } now.delete(id); draw(t); };
    now.set(id, frame(next));
    return id;
  };
  window.cancelAnimationFrame = (id) => { stop(now.get(id) ?? 0); now.delete(id); };
}
/** The games with their pages, for a test. Name the games it needs, because every game is a process of its own. With `practice` off, a match does not wait for people who are new. With `places` the game chooses another place for every match, as it does for people. `files` are saves that are already there. */
export async function openSite(games: string[] = [], { practice = true, places = false, files = {} as Record<string, unknown> } = {}): Promise<{ url: string; port: number; close(): Promise<void> }> {
  const port = await freePort(), url = `http://localhost:${port}`, saves = mkdtempSync(join(tmpdir(), "party-games-site-"));
  const rooms = pick(games).flatMap((id) => [id, ...Object.keys(tables).filter((t) => tables[t] === id)]);
  mkdirSync("test-results", { recursive: true });
  if (!practice) writeFileSync(join(saves, "practice.json"), '{"when":"never"}');
  for (const [name, what] of Object.entries(files)) { mkdirSync(join(saves, name, ".."), { recursive: true }); writeFileSync(join(saves, name), JSON.stringify(what)); }
  const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", ...games], { env: { ...process.env, GAME_PORT: String(port), NO_OPEN: "1", SAVE_DIR: saves, SAME_PLACE: places ? "" : "1" }, stdio: "ignore" });
  let stopped = false; const gone = new Promise<void>((r) => server.once("exit", () => { stopped = true; r(); }));
  const ready = async () => { try { return Object.keys((await (await fetch(`${url}/games`)).json()).games).length === rooms.length; } catch { return false; } };
  while (!await ready()) { if (stopped) throw new Error("The server of this test did not start"); await new Promise((r) => setTimeout(r, 100)); }
  return { url, port, async close() {
    server.kill(); await gone;
    // Windows needs a moment before the files of a process that ended can go.
    for (const dir of [saves, `node_modules/.vite/${port}`]) rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  } };
}

/** Where the page of a room is. A table is on the page of its game. */
export const pageOf = (id: string) => (tables[id] ? `/${tables[id]}?table=${id.slice(tables[id].length + 1)}` : `/${id}`);
/** A page in a game's menu, and everything that goes wrong in it. */
export async function visit(device: BrowserContext, address: string): Promise<{ page: Page; errors: string[] }> {
  const page = await device.newPage(), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(address);
  await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  return { page, errors };
}
