import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, onTestFinished, test } from "vitest";
import { A, B, drawn, heard, PLUS, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// Every window that is longer than the screen scrolls with the sticks, and a controller always comes back to where it was.
const browser = await testBrowser("low"), UP = 12, DOWN = 13, LEFT = 14;
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["splat"], { practice: false }); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

async function device(width = 780, height = 390) {
  const d = await browser!.newContext({ viewport: { width, height } }); onTestFinished(() => d.close()); await d.addInitScript(pretendPad); return d;
}
const lean = (page: Page, ...axes: number[]) => page.evaluate((a) => { window.pad.axes = a; }, axes);
const rest = async (page: Page) => { await lean(page, 0, 0, 0, 0); await drawn(page); };
const push = async (page: Page, ms: number, ...axes: number[]) => { await lean(page, ...axes); await page.waitForTimeout(ms); await rest(page); };
const at = (page: Page, css: string) => page.locator(css).evaluate((e) => e.scrollTop);
const chosen = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement; return e === document.body ? "" : e.ariaLabel || e.id || e.textContent!.trim(); });

/** A page with one window that nobody told anything about scrolling, and a button in it that opens a second one. */
const PAGE = `<!DOCTYPE html><link rel="stylesheet" href="/core/client/style.css"><style>#one, #two { position: fixed; inset: 20px; display: flex; flex-direction: column; } [hidden] { display: none !important; } .long { flex: 1; min-height: 0; overflow-y: auto; } .long p { height: 1500px; margin: 0; }</style>
  <div id="one" hidden><div><button id="shut">Close</button></div><div class="long"><p></p><button id="far">Far</button><p></p></div></div>
  <div id="two" hidden><button id="ok">Fine</button><svg role="slider" tabindex="0" width="90" height="30"></svg></div>
  <script type="module">
    import { steer } from "/core/client/steer.ts"; import { stick, aimStick } from "/core/client/pad.ts"; import { PadScroll } from "/core/client/pad-scroll.ts";
    const one = document.getElementById("one"), two = document.getElementById("two");
    steer({ root: () => (!two.hidden ? two : !one.hidden ? one : null), first: () => (two.hidden ? document.getElementById("shut") : document.getElementById("ok")), back: () => { if (!two.hidden) two.hidden = true; else one.hidden = true; } });
    document.getElementById("far").onclick = () => { two.hidden = false; };
    window.slid = []; two.querySelector("svg").addEventListener("keydown", (e) => window.slid.push(e.key));
    Object.assign(window, { sticks: () => [stick(), aimStick()], PadScroll });
  </script>`;

test.skipIf(!browser)("a new window scrolls by itself, and its buttons are found again", { timeout: 60_000 }, async () => {
  const page = await (await device()).newPage(), errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/window-test", (r) => r.fulfill({ contentType: "text/html", body: PAGE })); await page.goto(`${site.url}/window-test`);
  await page.waitForFunction(() => "PadScroll" in window); await press(page, DOWN);
  const sticks = () => page.evaluate(() => (window as any).sticks() as ({ x: number; y: number } | null)[]), open = () => page.evaluate(() => { document.getElementById("one")!.hidden = false; });
  // Without a window the sticks are for the game.
  await lean(page, 0, 1, 0, 1); await drawn(page); expect((await sticks()).every(Boolean)).toBe(true); expect(await at(page, "#one .long")).toBe(0);
  // The window gets them, and what was already pushed first has to go back.
  await open(); await page.waitForTimeout(300); expect(await sticks()).toEqual([null, null]); expect([await at(page, "#one .long"), await chosen(page)]).toEqual([0, ""]);
  await rest(page); await press(page, DOWN); expect(await chosen(page)).toBe("shut");
  // Nothing in the middle, a little for a small push, and more for a large one.
  await push(page, 300, 0, 0, 0, 0.15); expect(await at(page, "#one .long")).toBe(0);
  await push(page, 300, 0, 0, 0, 0.45); const little = await at(page, "#one .long"); expect(little).toBeGreaterThan(5);
  await push(page, 300, 0, 0, 0, 1); expect(await at(page, "#one .long") - little).toBeGreaterThan(little * 2);
  await push(page, 1500, 0, 0, 0, -1); expect(await at(page, "#one .long")).toBe(0); expect(await chosen(page)).toBe("shut");
  // The left stick reads on to a button that is far away, chooses it, and goes on to the end.
  await push(page, 250, 0, 1, 0, 0); expect(await chosen(page)).toBe("shut"); expect(await at(page, "#one .long")).toBeGreaterThan(40);
  await lean(page, 0, 1, 0, 0); await expect.poll(() => chosen(page)).toBe("far"); await rest(page);
  await lean(page, 0, 1, 0, 0); await expect.poll(() => page.locator("#one .long").evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop)).toBeLessThan(2); await rest(page);
  // Upwards it reads everything too, before it goes to what stands above the text.
  await lean(page, 0, -1, 0, 0); await expect.poll(() => chosen(page)).toBe("shut"); expect(await at(page, "#one .long")).toBeLessThan(25); await rest(page);
  await lean(page, 0, 1, 0, 0); await expect.poll(() => chosen(page)).toBe("far"); await rest(page);
  // A second window over it, a slider that the page drew itself, and back to the same button.
  await press(page, A); expect(await chosen(page)).toBe("ok"); await press(page, DOWN); await press(page, LEFT); expect(await page.evaluate(() => (window as any).slid)).toEqual(["ArrowLeft"]);
  await press(page, B); expect(await chosen(page)).toBe("far");
  // The window draws that button again.
  await page.evaluate(() => { const b = document.getElementById("far")!; b.replaceWith(b.cloneNode(true)); }); await drawn(page); expect(await chosen(page)).toBe("far");
  await press(page, B); await lean(page, 0, 0, 0, 1); await drawn(page); expect((await sticks())[1]).toMatchObject({ y: 1 }); await rest(page);
  // As fast on every screen.
  await open(); const far = await page.evaluate(() => [20, 60, 240].map((rate) => { const s = new (window as any).PadScroll(), root = document.getElementById("one")!, box = root.querySelector(".long")!; box.scrollTop = 0; for (let i = 0; i < rate; i++) s.look(root, { x: 0, y: 0.3 }, null, i * 1000 / rate, 1 / rate); return box.scrollTop; }));
  expect(far[0]).toBeGreaterThan(50); expect(Math.max(...far) - Math.min(...far)).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test.skipIf(!browser).each([[780, 390], [1280, 720]])("the achievements, the settings and the console with only a controller, %i by %i", { timeout: 120_000 }, async (width, height) => {
  const { page, errors } = await visit(await device(width, height), `${site.url}/splat`);
  const choose = async (css: string) => { await page.locator(css).evaluate((e: HTMLElement) => { document.body.classList.add("steered"); e.focus({ preventScroll: true }); }); await press(page, A); };
  await press(page, DOWN); await page.locator("#menu .cup").waitFor();
  await choose("#menu .cup"); await page.locator("#boards").waitFor(); await press(page, 5); await page.locator("#list").waitFor();
  await push(page, 400, 0, 0, 0, 1); expect(await at(page, "#list .sheet")).toBeGreaterThan(50);
  await push(page, 1500, 0, 0, 0, -1); expect(await at(page, "#list .sheet")).toBe(0);
  // Past the tabs and the button that closes it.
  await push(page, 1200, 0, 1, 0, 0); expect(await at(page, "#list .sheet")).toBeGreaterThan(50);
  await press(page, B); await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("#menu"))).toBe(true);
  await choose("#menu .cog"); await page.waitForTimeout(400); await push(page, 500, 0, 0, 0, 1); expect(await at(page, "#menu .you")).toBeGreaterThan(50);
  await press(page, B); await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest(".cog"))).toBe(true);
  // The console had no way out for a controller.
  await choose("#menu .cog"); await choose("#menu .you .which button:last-child"); await page.locator("#menu .host button", { hasText: "Advanced menu" }).evaluate((e: HTMLElement) => e.focus()); await press(page, A);
  await page.locator("#admin").waitFor(); await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("#admin"))).toBe(true);
  const tab = () => page.locator("#admin nav .on").textContent(), was = await tab(); await press(page, 5); expect(await tab()).not.toBe(was);
  await press(page, B); await page.locator("#admin").waitFor({ state: "hidden" }); await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest("#menu"))).toBe(true);
  // From a page of the pause menu back to its button.
  await page.locator("#menu .start .big").evaluate((e: HTMLElement) => e.click()); const menu = page.locator("#menu"); await menu.waitFor({ state: "hidden" });
  await expect.poll(async () => { if (!await menu.isVisible()) await press(page, PLUS); return menu.isVisible(); }, { timeout: 30_000, interval: 600 }).toBe(true);
  await choose("#menu .pause [data-to=settings]"); await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest(".you"))).toBe(true);
  await press(page, B); await expect.poll(() => chosen(page)).toBe("Settings"); await press(page, UP); expect(await chosen(page)).not.toBe("Settings");
  // Closed at the end of the list, it opens at the top again.
  await page.locator("#menu .pause button").last().evaluate((e: HTMLElement) => e.focus()); await press(page, B); await menu.waitFor({ state: "hidden" });
  await press(page, PLUS); await expect.poll(() => chosen(page)).toBe("Resume");
  expect(await page.locator("#menu .pause").evaluate((e) => e.querySelector(".big")!.getBoundingClientRect().top - e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
  expect(errors).toEqual([]);
});

/** A silent movie in a round, with a judge who plays with a controller. */
const FILM = `<!DOCTYPE html><link rel="stylesheet" href="/core/client/style.css"><canvas id="game"></canvas>
  <script type="module">
    import { LawScreen } from "/core/client/laws.ts"; import { aimStick, padKeys, stick } from "/core/client/pad.ts";
    padKeys("test", [["Jump", "Space", 0, 1]]);
    const who = (name) => ({ name, color: 1, team: 0, bot: false, inGame: true, alive: true, kos: 0, falls: 0 }), state = { phase: "playing", timer: 60, players: new Map([["me", who("Me")], ["ann", who("Ann")], ["bob", who("Bob")]]) };
    let news; const pointed = [], room = { state, onMessage: (_, f) => { news = f; }, send: (_, m) => { if (m.point) pointed.push(m.point); } }, screen = new LawScreen(room, "me", ["silent"]);
    news({ news: { written: [], judge: "me", leader: "", chains: [], ill: "" } });
    const loop = () => { requestAnimationFrame(loop); screen.look({}, () => null); }; loop();
    Object.assign(window, { pointed, state, sticks: () => [stick(), aimStick()] });
  </script>`;

test.skipIf(!browser)("the judge of a silent movie points with a controller", { timeout: 60_000 }, async () => {
  const page = await (await device()).newPage(), errors: string[] = [], SELECT = 8, RIGHT = 15; page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/film-test", (r) => r.fulfill({ contentType: "text/html", body: FILM })); await page.goto(`${site.url}/film-test`); await page.waitForFunction(() => "pointed" in window);
  const sign = page.locator("#judge .key"), panel = page.locator("#judge-panel"), pointed = () => page.evaluate(() => (window as any).pointed), sticks = () => page.evaluate(() => (window as any).sticks());
  await expect.poll(() => sign.textContent()).toBe("J"); await press(page, DOWN); await drawn(page); expect(await sign.textContent()).not.toBe("J");
  // Select opens it and closes it, and so does the button for back.
  for (const shut of [SELECT, B]) { await press(page, SELECT); await expect.poll(() => chosen(page)).toBe("Ann"); await press(page, shut); expect(await panel.isVisible()).toBe(false); }
  // The game hears nothing while it is open, also not of the button that closes it.
  await press(page, SELECT); await expect.poll(() => chosen(page)).toBe("Ann"); await heard(page);
  await lean(page, 1, 0, 0, 0); await drawn(page); expect(await sticks()).toEqual([null, null]); expect(await chosen(page)).toBe("Bob"); await rest(page);
  await press(page, LEFT); expect(await chosen(page)).toBe("Ann"); await press(page, RIGHT);
  await press(page, A); expect(await pointed()).toEqual(["bob"]); expect(await panel.isVisible()).toBe(false); expect(await heard(page)).toEqual([]);
  await press(page, A); expect(await heard(page)).toEqual(["keydown Space", "keyup Space"]);
  // Without that button Select opens the menu, as always.
  await page.evaluate(() => { (window as any).state.phase = "results"; }); await drawn(page); await press(page, SELECT); expect(await heard(page)).toEqual(["keydown Escape", "keyup Escape"]);
  expect(errors).toEqual([]);
});
