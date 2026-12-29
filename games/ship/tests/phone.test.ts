import type { Page } from "playwright-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { openSite, testBrowser } from "../../../scripts/site.ts";

// Plays the ship on a phone-sized screen in a real browser, like tests/pages.test.ts does for every game.
const browser = await testBrowser("low"), there = browser ? test.concurrent : test.skip;
let site: Awaited<ReturnType<typeof openSite>>, url = "";
beforeAll(async () => { if (browser) ({ url } = site = await openSite(["ship"])); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

/** Everything on the screen that is wrong for a thumb: what overlaps, what sticks out and what belongs to a keyboard. */
const faults = (page: Page) => page.evaluate(() => {
  const all = [...document.querySelectorAll<HTMLElement>("#info button, #bar button, #acts button, .sight, #way, #tip, .act, .stick, .plate, .signpost")].map((e) => ({ name: e.textContent || e.className, round: e.matches(".act, .stick"), r: e.getBoundingClientRect(), seen: getComputedStyle(e).visibility !== "hidden" })).filter(({ r, seen }) => r.width > 0 && seen), out: string[] = [];
  for (const { name, r } of all) if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`${name} sticks out`);
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) {
    const over = a.round && b.round ? Math.hypot(a.r.x + a.r.width / 2 - b.r.x - b.r.width / 2, a.r.y + a.r.height / 2 - b.r.y - b.r.height / 2) < (a.r.width + b.r.width) / 2 - 8 : a.r.left < b.r.right - 2 && b.r.left < a.r.right - 2 && a.r.top < b.r.bottom - 2 && b.r.top < a.r.bottom - 2;
    if (over) out.push(`${a.name} covers ${b.name}`);
  } });
  for (const k of document.querySelectorAll<HTMLElement>("#hud kbd")) if (k.getBoundingClientRect().width) out.push(`shows the key ${k.textContent}`);
  if (document.getElementById("hint")!.textContent) out.push("talks about a mouse");
  const rows = new Set([...document.querySelectorAll("#bar button")].map((b) => Math.round(b.getBoundingClientRect().top)));
  if (rows.size > 1) out.push("the buttons are in more than one row");
  const stick = document.querySelector<HTMLElement>(".stick:not([hidden])")?.getBoundingClientRect();
  if (stick && stick.width && Math.abs(stick.width - stick.height) > 2) out.push("the stick is not round");
  return out;
});

there("a phone gets buttons for thumbs from the start", async () => {
  const device = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), page = await device.newPage(), errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${url}/ship`);
  await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  const touch = () => page.evaluate(() => document.body.classList.contains("touch"));
  expect(await touch()).toBe(true);
  // Not with a tap: some browsers and tools send mouse events on a phone.
  if (await page.locator("#help").isVisible()) await page.locator("#help button").last().click();
  await page.locator("#menu .big").click();
  await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect(await touch()).toBe(true);
  for (const size of [{ width: 390, height: 780 }, { width: 360, height: 640 }, { width: 780, height: 390 }]) {
    await page.setViewportSize(size); await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/ship-thumbs-${size.width}.png` });
    expect(await faults(page), `${size.width} by ${size.height}`).toEqual([]);
  }
  // Somebody comes to visit, and the thumb grabs and throws them.
  await page.setViewportSize({ width: 390, height: 780 });
  const other = await browser!.newContext(), guest = await other.newPage(), home = await page.evaluate(() => { const s = (window as any).ship; s.order({ k: "home" }); return s.me as string; });
  await guest.goto(`${url}/ship?as=guest`);
  await guest.waitForFunction(() => (window as any).ship?.state.players.get((window as any).ship.me));
  if (await guest.locator("#menu .big").isVisible()) await guest.evaluate(() => document.querySelector<HTMLElement>("#menu .big")!.click());
  await guest.waitForFunction(() => { const s = (window as any).ship; return s.state.players.get(s.me).alive; });
  const who = await guest.evaluate((id) => { const s = (window as any).ship; s.order({ k: "visit", id }); return s.me as string; }, home), grab = page.locator(".act.throw");
  await page.waitForFunction(([id, home]) => (window as any).ship.state.players.get(id)?.ship === home, [who, home]);
  await page.waitForTimeout(1000);
  await page.evaluate((id) => { const s = (window as any).ship, a = s.state.players.get(s.me), b = s.state.players.get(id); s.look.yaw = Math.atan2(b.y - a.y, b.x - a.x); s.look.pitch = -0.3; }, who);
  // The prompt follows the camera immediately. The server checks the direction from the last input frame.
  await page.waitForFunction(() => {
    const s = (window as any).ship, me = s.state.players.get(s.me);
    return Math.abs(me.aim - s.look.yaw) < 0.01 && Math.abs(me.pitch - s.look.pitch) < 0.01;
  });
  await page.waitForFunction(() => document.querySelector(".act.throw:not([hidden])")?.textContent === "Grab");
  expect(await faults(page), "with somebody in front of you").toEqual([]);
  await grab.tap();
  await page.waitForFunction(() => document.querySelector(".act.throw:not([hidden])")?.textContent === "Throw");
  expect(await page.evaluate((id) => { const s = (window as any).ship; return s.state.players.get(id).held; }, who)).toBe(home);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/ship-glove-390.png" });
  expect(await faults(page), "with somebody in your glove").toEqual([]);
  await grab.tap();
  await page.waitForFunction((id) => !(window as any).ship.state.players.get(id).held, who);
  // From the seat you see the names of all ships and planets.
  await page.evaluate(() => {
    const s = (window as any).ship, ship = s.state.ships.get(s.me), [id, seat] = [...ship.pieces].find(([, p]: any) => ["bathtub", "chair", "toilet"].includes(p.what)) as [string, any], me = s.state.players.get(s.me);
    (window as any).sits = setInterval(() => { if (me.seat) { clearInterval((window as any).sits); return; } s.look.yaw = Math.atan2(seat.y / 1000 - me.y, seat.x / 1000 + ship.slot * 100 - me.x); s.order({ k: "use", id: Number(id), n: 0 }); }, 300);
  });
  await page.waitForFunction(() => { const s = (window as any).ship; return s.state.players.get(s.me).seat > 0; });
  for (const size of [{ width: 390, height: 780 }, { width: 780, height: 390 }]) {
    await page.setViewportSize(size);
    for (let i = 0; i < 6; i++) {
      await page.evaluate((a) => { const s = (window as any).ship; s.look.yaw = a; s.look.pitch = -0.1; }, i * 1.047);
      await page.waitForTimeout(500);
      expect(await faults(page), `in the seat, ${size.width} wide, looking ${i} of 6`).toEqual([]);
    }
    await page.screenshot({ path: `test-results/ship-seat-${size.width}.png` });
    // The list with all places opens and closes.
    await page.evaluate(() => { document.getElementById("way")!.click(); (window as any).ship.look.pitch = -1.2; });
    await page.waitForTimeout(500);
    expect(await page.locator("#eve").isVisible()).toBe(false);
    await page.screenshot({ path: `test-results/ship-places-${size.width}.png` });
    expect(await faults(page), `with the list of places, ${size.width} wide`).toEqual([]);
    await page.evaluate(() => document.getElementById("way")!.click());
  }
  // The sticker strip can scroll sideways. The mailbox itself must fit the screen.
  await page.evaluate(() => { const s = (window as any).ship; s.order({ k: "planet", id: s.me }); });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.locator("#postcards").tap();
  const mail = page.locator("#panel.post");
  await mail.getByRole("textbox").fill("Have a great race!");
  await mail.getByRole("button", { name: "Post it" }).tap();
  await page.locator("#postcards").tap();
  await mail.getByText("Have a great race!").waitFor();
  for (const size of [{ width: 360, height: 640 }, { width: 640, height: 360 }]) {
    await page.setViewportSize(size);
    expect(await mail.evaluate((e) => e.scrollWidth - e.clientWidth), `mailbox at ${size.width}`).toBe(0);
  }
  expect(errors).toEqual([]);
  await device.close(); await other.close();
}, 240_000);

there("the menu never comes back by itself after you join, however often you do it", async () => {
  const device = await browser!.newContext({ viewport: { width: 640, height: 400 } }), page = await device.newPage(), errors: string[] = [], menu = page.locator("#menu");
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${url}/ship?as=joins`);
  await page.locator("#menu .big").waitFor({ timeout: 60_000 });
  if (await page.locator("#help").isVisible()) await page.locator("#help button").last().click();
  // A click on a place doesn't wait for the loading curtain to go up, and gets lost in it.
  await page.waitForFunction(() => { const big = document.querySelector("#menu .big")!, r = big.getBoundingClientRect(); return big.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
  const wrong: string[] = [];
  for (let i = 0; i < 20; i++) {
    const at = (await page.locator("#menu .big").boundingBox())!; await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    // It goes away, and it stays away.
    await menu.waitFor({ state: "hidden", timeout: 8000 }).catch(() => wrong.push(`round ${i + 1}: still open`));
    await page.waitForTimeout(500);
    if (await menu.isVisible()) wrong.push(`round ${i + 1}: open again`);
    // Back into the menu, and wait until the browser really let go of the mouse.
    await page.waitForFunction(() => { if (document.pointerLockElement) { document.exitPointerLock(); return false; } const menu = (window as any).ship.menu; if (!menu.open) { menu.open = true; return false; } return !!document.querySelector<HTMLElement>("#menu .big")?.offsetWidth; }, null, { polling: 120, timeout: 10_000 });
  }
  expect(wrong).toEqual([]);
  expect(errors).toEqual([]);
  await device.close();
}, 240_000);

test.skipIf(!browser)("locked ship prizes explain what to earn on a narrow phone and in landscape", { concurrent: false, timeout: 90_000 }, async () => {
  const page = await browser!.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  try {
    await page.addInitScript(() => localStorage.setItem("keeper:ship-help", "seen"));
    await page.goto(`${url}/ship?as=keeper#join`);
    await page.locator("#home-prizes").waitFor({ timeout: 60_000 });
    await page.locator("#home-prizes").tap();
    const prizes = page.locator("#panel.prize-room");
    await prizes.getByRole("button", { name: /Showcase/ }).tap();
    await prizes.getByRole("button", { name: /Grand orbit, Trophy, Locked/ }).tap();
    await prizes.getByText("Earn achievements in 3 different games.").waitFor();
    expect(await prizes.locator(".use-prize").count()).toBe(0);
    for (const size of [{ width: 320, height: 568 }, { width: 640, height: 320 }]) {
      await page.setViewportSize(size);
      expect(await prizes.evaluate((e) => [e.scrollWidth - e.clientWidth, e.scrollHeight - e.clientHeight]), `showcase at ${size.width}`).toEqual([0, 0]);
    }
  } finally { await page.close(); }
});

// Run after the other visitors have left. Changing the mode affects everyone on this server.
test.skipIf(!browser)("the host can return from the podium to the ships and visit friends", { concurrent: false, timeout: 120_000 }, async () => {
  const page = await browser!.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  try {
    await page.addInitScript(() => localStorage.setItem("pilot:ship-help", "seen"));
    await page.goto(`${url}/ship?as=pilot`);
    await page.locator("#menu .big").waitFor({ timeout: 60_000 });
    if (await page.locator("#help").isVisible()) await page.locator("#help button").last().tap();
    await page.waitForFunction(() => { const s = (window as any).ship; return s.state.players.get(s.me)?.host; });
    await page.evaluate(() => {
      const { room } = (window as any).ship;
      room.send("match", { lobby: true });
      for (const [key, value] of [["timeLimit", 6], ["countdown", 0]]) room.send("content", { op: "set", group: "modes", id: "race", key, value });
      room.send("match", { mode: "race" });
    });
    await page.waitForFunction(() => (window as any).ship.state.derby === "race");
    await page.locator("#menu .big").tap();
    await page.locator("#derby .status").filter({ hasText: /seconds left/ }).waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: "Back to the ships" }).tap();
    await page.waitForFunction(() => { const s = (window as any).ship.state; return s.mode === "hangout" && s.phase === "playing"; });
    await page.locator("#acts button").filter({ hasText: "Visit" }).tap();
    await page.locator("#panel.visit").waitFor();
  } finally { await page.close(); }
});
