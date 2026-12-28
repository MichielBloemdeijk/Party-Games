import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { chromium, devices, type Browser, type BrowserContext, type Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { allGames, tables } from "../core/server/games.ts";

// Opens every game in a real browser: the Edge or Chrome of this PC. Pictures go to test-results/.
const PORT = 6000 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-games-pages-"));
const args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"];
let browser: Browser | null = null, server: ChildProcess;
for (const channel of ["msedge", "chrome"]) browser ??= await chromium.launch({ channel, args }).catch(() => null);
if (!browser && process.env.CI) throw new Error("There is no Edge or Chrome to test the pages with");
if (!browser) console.warn("Skipping the page tests: there is no Edge or Chrome on this PC");
const there = test.skipIf(!browser);
/** Every room, and where its page is. */
const all = [...allGames, ...Object.keys(tables)], pageOf = (id: string) => (tables[id] ? `/${tables[id]}?table=${id.slice(tables[id].length + 1)}` : `/${id}`);

beforeAll(async () => {
  if (!browser) return;
  mkdirSync("test-results", { recursive: true });
  server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
  const ready = async () => { try { return Object.keys((await (await fetch(`${url}/games`)).json()).games).length === all.length; } catch { return false; } };
  while (!await ready()) await new Promise((r) => setTimeout(r, 200));
}, 60_000);
afterAll(async () => {
  await browser?.close();
  if (server) { const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; await new Promise((r) => setTimeout(r, 500)); }
  for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true });
});

/** A page in a game's menu, and everything that goes wrong in it. */
async function visit(device: BrowserContext, path: string): Promise<{ page: Page; errors: string[] }> {
  const page = await device.newPage(), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(url + path);
  await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  return { page, errors };
}
const myName = (page: Page) => page.locator("#menu .who.me b").textContent();

there("the first page shows every game", async () => {
  const page = await browser!.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: "All games" }).click();
  await page.locator("#chooser a").nth(all.length - 1).waitFor({ timeout: 30_000 });
  expect(await page.locator("#chooser a").evaluateAll((all) => all.map((a) => a.getAttribute("href")))).toEqual([...allGames].sort((a, b) => Number(b === "war") - Number(a === "war")).flatMap((id) => [id, ...Object.keys(tables).filter((t) => tables[t] === id)]).map(pageOf));
  expect(await page.locator("#chooser img").evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.close();
}, 60_000);

there("the page with looks has a picture of everything", async () => {
  const page = await browser!.newPage(), missing: string[] = [];
  page.on("response", (r) => { if (r.status() >= 400) missing.push(r.url()); });
  await page.goto(`${url}/looks`, { waitUntil: "networkidle" });
  expect(await page.locator("img").count()).toBeGreaterThan(allGames.length);
  expect(missing).toEqual([]);
  await page.close();
}, 60_000);

there("one tap joins the live war, and the guest can still get help and sit out", async () => {
  const host = await browser!.newContext(), guest = await browser!.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  try {
    const { page, errors } = await visit(host, "/war?as=host");
    await page.locator("#help button").last().click();
    const phone = await guest.newPage();
    phone.on("pageerror", (e) => errors.push(e.message));
    await phone.goto(url + "/?as=guest");
    await phone.getByRole("button", { name: "Open lobby" }).waitFor();
    await phone.getByLabel("Your name").fill("Nova");
    await page.getByRole("button", { name: "Start match" }).click();
    await phone.getByRole("button", { name: "Join match" }).tap();
    // A guest may inherit a bot's choice. Only a seated player gets the length vote.
    await phone.getByRole("button", { name: "Length", exact: true }).waitFor();
    expect(phone.url()).toBe(url + "/war?as=guest");
    expect(await phone.locator("#help").isVisible()).toBe(false);
    await phone.getByRole("button", { name: "?", exact: true }).tap();
    await phone.locator("#help button").last().tap();
    await phone.getByRole("button", { name: "Menu", exact: true }).tap();
    expect(await myName(phone)).toBe("Nova");
    await phone.getByRole("button", { name: "Sit out" }).tap();
    await phone.getByRole("button", { name: "Join match" }).waitFor();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "End match for everyone" }).click();
    await page.getByRole("button", { name: "Start match" }).waitFor();
    expect(errors).toEqual([]);
  } finally { await guest.close(); await host.close(); }
}, 90_000);

there("a sideways guest can see everyone above the ready and host controls", async () => {
  const phone = await browser!.newContext({ ...devices["Pixel 5"], viewport: { width: 780, height: 390 } });
  const guests: Room[] = [];
  const join = async (name: string) => {
    const room = await new Client(`ws://localhost:${PORT}/play/war`).join("war-battle", { name });
    guests.push(room);
    room.onMessage("*", () => {});
    return room;
  };
  try {
    await join("Mila");
    await join("Joost");
    const { page, errors } = await visit(phone, "/war?table=battle&as=Puck");
    await page.locator("#help button").last().tap();
    const roster = async (size: number) => {
      await expect.poll(() => page.locator("#menu .who").evaluateAll((rows) => {
        const controls = document.querySelector("#menu .go")!.getBoundingClientRect();
        return rows.filter((row) => {
          const r = row.getBoundingClientRect();
          const label = row.querySelector("span")!;
          return r.top >= 0 && r.bottom <= controls.top && controls.bottom <= innerHeight && label.scrollWidth <= label.clientWidth &&
            row.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 2));
        }).length;
      })).toBe(size);
    };
    await roster(8);
    await page.getByRole("button", { name: "I'm ready" }).tap();
    await page.locator("#menu .me .ready").waitFor();
    // The five starting bots give up their seats as people join.
    for (const name of ["Pip", "Moss", "Robin", "Nova", "Pablo", "Jasper", "Anne", "Fleur", "WindmillWizard"]) (await join(name)).send("profile", { ready: true });
    await page.locator("#menu .who", { hasText: "WindmillWizard" }).locator(".ready").waitFor();
    await roster(12);
    await page.getByRole("button", { name: "Take back host" }).tap();
    await page.getByRole("button", { name: "Start match" }).waitFor();
    await roster(12);
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
    await Promise.all(guests.map((room) => room.leave()));
  }
}, 60_000);

there.each(all)("%s opens, starts a match and draws it without errors", async (id) => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), { page, errors } = await visit(device, pageOf(id));
  await page.waitForTimeout(500);
  // A game may show its explanation first.
  if (await page.locator("#help").isVisible().catch(() => false)) await page.keyboard.press("h");
  await page.screenshot({ path: `test-results/${id}-menu.png` });
  await page.getByRole("button", { name: "Start match" }).click();
  await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `test-results/${id}-match.png` });
  // Another look or camera, in the games that have one.
  await page.keyboard.press("v");
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `test-results/${id}-other.png` });
  expect(errors).toEqual([]);
  await device.close();
}, 120_000);

there.each(all)("%s works on an Android phone", async (id) => {
  const device = await browser!.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), { page, errors } = await visit(device, pageOf(id));
  if (await page.locator("#help").isVisible().catch(() => false)) await page.locator("#help button").last().tap();
  // The bots of the test before this one may still be playing.
  const stop = page.getByRole("button", { name: "End match for everyone" });
  if (await stop.isVisible()) await stop.tap();
  await page.getByRole("button", { name: "Start match" }).waitFor();
  /** What sticks out of the screen, and which round buttons are on top of each other. */
  const wrong = () => page.evaluate(() => {
    const shown = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].map((e) => ({ name: e.textContent || e.className, r: e.getBoundingClientRect() })).filter(({ r }) => r.width);
    const round = shown(".act, .stick"), out = [...round, ...shown("#menu .big, #menu .levels button, #info button, #bar .acts button")].filter(({ r }) => r.left < 0 || r.right > innerWidth).map((b) => `${b.name} sticks out`);
    for (const b of [...round, ...shown("#menu .big")]) if (b.r.top < 0 || b.r.bottom > innerHeight) out.push(`${b.name} is below the screen`);
    round.forEach((a, i) => { for (const b of round.slice(i + 1)) if (Math.hypot(a.r.x + a.r.width / 2 - b.r.x - b.r.width / 2, a.r.y + a.r.height / 2 - b.r.y - b.r.height / 2) < (a.r.width + b.r.width) / 2 - 8) out.push(`${a.name} covers ${b.name}`); });
    return out;
  });
  const upright = { width: 360, height: 740 }, sideways = { width: 740, height: 360 };
  for (const size of [sideways, upright]) {
    await page.setViewportSize(size); await page.waitForTimeout(400);
    expect(await wrong()).toEqual([]);
    await page.screenshot({ path: `test-results/${id}-phone-menu-${size === upright ? "upright" : "sideways"}.png` });
  }
  await page.locator("#menu .big").tap();
  await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForTimeout(1500);
  for (const size of [upright, sideways]) {
    await page.setViewportSize(size); await page.waitForTimeout(800);
    expect(await wrong()).toEqual([]);
    await page.screenshot({ path: `test-results/${id}-phone-${size === upright ? "upright" : "sideways"}.png` });
  }
  expect(await page.evaluate(() => document.body.classList.contains("touch"))).toBe(true);
  expect(errors).toEqual([]);
  await device.close();
}, 120_000);

there("you stay the same player after closing the tab, in a second tab, and on another device", async () => {
  const [game] = allGames, device = await browser!.newContext(), { page: first } = await visit(device, `/${game}`);
  await first.getByLabel("Your name").fill("Nomad");
  await expect.poll(() => myName(first)).toBe("Nomad");
  const { page: second } = await visit(device, `/${game}`);
  await first.locator(".notice", { hasText: "somewhere else" }).waitFor();
  expect(await myName(second)).toBe("Nomad");
  await first.close();

  // Another device has its own player, until somebody types the code there.
  const other = await browser!.newContext(), { page: phone } = await visit(other, `/${game}`);
  expect(await second.locator("#menu .who:not(.bot)").count()).toBe(2);
  const code = await second.getByLabel("Player code").inputValue();
  await phone.locator("#menu .code summary").click();
  await phone.getByLabel("Player code").fill("AAAAA-AAAAA");
  await phone.getByRole("button", { name: "Use", exact: true }).click();
  await phone.getByText("Nobody has played with this code yet").waitFor();
  await phone.getByLabel("Player code").fill(code.toLowerCase());
  await phone.getByRole("button", { name: "Use", exact: true }).click();
  await second.locator(".notice", { hasText: "somewhere else" }).waitFor({ timeout: 30_000 });
  await phone.locator("#menu .big").waitFor({ timeout: 60_000 });
  await expect.poll(() => myName(phone)).toBe("Nomad");
  expect(await phone.locator("#menu .who:not(.bot)").count()).toBe(1);
  await device.close(); await other.close();
}, 180_000);

there("a lost connection comes back by itself", async () => {
  const [game] = allGames, device = await browser!.newContext(), { page } = await visit(device, `/${game}`), name = await myName(page);
  await fetch(`${url}/restart/${game}`, { method: "POST", headers: { "x-party-games": "1" } });
  await page.locator(".notice", { hasText: "Reconnecting" }).waitFor({ timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector(".notice") && !!document.querySelector("#menu .who.me"), undefined, { timeout: 60_000 });
  expect(await myName(page)).toBe(name);
  await device.close();
}, 120_000);

there("the Looks page shows defaults before anyone picks and remembers the original across devices", async () => {
  const phone = await browser!.newPage({ viewport: { width: 780, height: 390 }, hasTouch: true, isMobile: true });
  const guest = await browser!.newPage();
  try {
    await phone.goto(url);
    await phone.getByRole("button", { name: "Looks" }).tap();
    await phone.locator("#war .look.on").waitFor();
    const row = phone.locator("#war .row4");
    expect(await row.locator(".on img").getAttribute("src")).toBe("/looks/war-print.webp");
    expect(await row.evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
    await guest.goto(url + "/war");
    await guest.locator("#menu .big").waitFor();
    if (await guest.locator("#help").isVisible()) await guest.locator("#help button").last().click();
    await guest.locator("#menu button.console").click();
    const consoleLook = guest.locator('#admin select[aria-label="Look"]');
    expect(await consoleLook.inputValue()).toBe("print");
    const original = row.locator(".look").filter({ hasText: "As it was made" });
    await original.getByRole("button", { name: "Pick", exact: true }).tap();
    await original.getByRole("button", { name: "Picked" }).waitFor();
    await expect.poll(() => consoleLook.inputValue(), { timeout: 10_000 }).toBe("");
    await guest.goto(url + "/looks");
    await guest.locator("#war .look.on").waitFor();
    expect(await guest.locator("#war .look.on img").getAttribute("src")).toBe("/looks/war-now.webp");
    expect(await guest.locator("#breach .look.on img").getAttribute("src")).toBe("/looks/breach-torch.webp");
  } finally { await phone.close(); await guest.close(); }
}, 60_000);
