import { afterAll, beforeAll, test } from "vitest";
import { drawn, hold, PLUS, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

const browser = await testBrowser("low");
let site: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => { if (browser) site = await openSite(["splat"]); }, 60_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

/** What the rules heard from you since the last look. */
type Heard = { a: boolean; b: boolean; barrier: boolean; jump: boolean; dash: boolean; duck: boolean; reload: boolean; zoom: boolean; lean: number; use: number; mx: number; my: number };
declare const splat: any, cmds: Heard[], who: (state: any) => [string, any];
const JUMP = 0, CROUCH = 1, RELOAD = 2, USE = 3, L = 4, R = 5, ZL = 6, ZR = 7, MINUS = 8, L3 = 10, DOWN = 13, LEFT = 14, RIGHT = 15;

test.skipIf(!browser)("Splat is played with a controller, without catching the mouse", { timeout: 150_000 }, async ({ expect, onTestFinished }) => {
  const device = await browser!.newContext({ viewport: { width: 1280, height: 720 } });
  onTestFinished(() => device.close());
  await device.addInitScript(pretendPad);
  const { page, errors } = await visit(device, `${site.url}/splat`), shot = (name: string) => page.screenshot({ path: `test-results/splat-pad-${name}.png` });
  const push = (...axes: number[]) => page.evaluate((a) => { window.pad.axes = a; }, axes);
  await page.getByRole("button", { name: "Start match" }).focus();
  await press(page, JUMP); await press(page, CROUCH);
  await page.locator("#menu").waitFor({ state: "hidden", timeout: 20_000 });
  await drawn(page); await shot("card");

  // Practice runs in this page, so everything can be seen here.
  await page.waitForFunction(() => !!splat.lesson(), undefined, { timeout: 30_000 });
  await page.evaluate(() => {
    Object.assign(window, { cmds: [], who: (state: any) => [...state.players].find(([, p]) => !p.bot) });
    const { sim } = splat.lesson(), [me] = who(sim.state), apply = sim.apply.bind(sim);
    sim.apply = (id: string, c: Heard, dt: number) => { if (id === me) cmds.push({ ...c }); apply(id, c, dt); };
  });
  const heard = async (...buttons: number[]) => { await drawn(page); await page.evaluate(() => cmds.splice(0)); await hold(page, ...buttons); await drawn(page); await drawn(page); const all = await page.evaluate(() => cmds.splice(0)); await hold(page); await drawn(page); return (f: (c: Heard) => unknown) => all.some(f); };
  await page.waitForTimeout(1000);
  await shot("practice");
  for (const [button, what] of [[ZR, "a"], [JUMP, "jump"], [RELOAD, "reload"], [L, "b"], [R, "barrier"], [L3, "dash"]] as const) expect((await heard(button))((c) => c[what]), what).toBe(true);
  // Press once to crouch, and again to stand.
  await press(page, CROUCH); expect((await heard())((c) => !c.duck)).toBe(false);
  await press(page, CROUCH); expect((await heard())((c) => c.duck)).toBe(false);
  // While you aim, L and R lean and do nothing else.
  await page.evaluate(() => { const { sim } = splat.lesson(), [, p] = who(sim.state); sim.content.weapons[p.a.weapon].zoom = 1.5; });
  await hold(page, ZL); const right = await heard(ZL, R); expect(right((c) => c.zoom && c.lean === 1)).toBe(true);
  await hold(page, ZL); const left = await heard(ZL, L); expect(left((c) => c.lean === -1)).toBe(true); expect(left((c) => c.b)).toBe(false);
  // The left stick is analog, and the right one looks around: down is down, and half is much less than half as fast.
  await push(0, -0.5, 0, 0); const slow = await heard(); expect(slow((c) => Math.hypot(c.mx, c.my) > 0.2 && Math.hypot(c.mx, c.my) < 0.7)).toBe(true); await push(0, 0, 0, 0);
  const turned = async (x: number, y: number) => page.evaluate(async ([x, y]) => {
    const l = splat.look, frame = () => new Promise(requestAnimationFrame); Object.assign(l, { yaw: 0, pitch: 0 }); window.pad.axes = [0, 0, x, y];
    for (let i = 0; i < 6; i++) await frame(); window.pad.axes = [0, 0, 0, 0]; const at = { yaw: l.yaw, pitch: l.pitch }; await frame(); return at;
  }, [x, y] as const);
  const far = await turned(1, 0), near = await turned(0.5, 0), down = await turned(0, 1);
  expect(far.yaw).toBeGreaterThan(0.1); expect(near.yaw).toBeGreaterThan(0); expect(near.yaw).toBeLessThan(far.yaw * 0.45); expect(down.pitch).toBeLessThan(-0.05);
  // The cross goes through the classes while you play, and doesn't make you walk.
  const cls = () => page.evaluate(() => who(splat.lesson().sim.state)[1].cls as string), was = await cls();
  const cross = await heard(RIGHT); expect(cross((c) => Math.hypot(c.mx, c.my) > 0)).toBe(false);
  await expect.poll(cls).not.toBe(was); await shot("class");
  await press(page, LEFT); await expect.poll(cls).toBe(was);
  // Two rewards: the button uses the best one, and only that is on the screen.
  await page.evaluate(() => { who(splat.lesson().sim.state)[1].held = 3; });
  await drawn(page); await shot("reward");
  expect(await page.locator(".gh-act:visible", { hasText: "Sentry" }).locator("kbd").textContent()).toBe("X");
  expect(await page.locator(".gh-act:visible", { hasText: "Paint Drop" }).count()).toBe(0);
  expect((await heard(USE))((c) => c.use === 2)).toBe(true);
  // A hit shakes, and when you are out the cross chooses who comes back.
  const before = await page.evaluate(() => window.pad.shakes);
  await page.evaluate(() => { const { sim } = splat.lesson(), [me] = who(sim.state); sim.emit({ k: "hit", x: 0, y: 0, z: 1, a: 0, id: me, by: me, damage: 1, head: false }); });
  await expect.poll(() => page.evaluate(() => window.pad.shakes)).toBeGreaterThan(before);
  await page.evaluate(() => { const { sim } = splat.lesson(); sim.tick = () => {}; sim.apply = () => {}; who(sim.state)[1].alive = false; });
  await page.locator("#fell .cards").waitFor();
  const chosen = () => page.locator("#fell .cards .on b").textContent(), first = await chosen();
  await press(page, RIGHT); await expect.poll(chosen).not.toBe(first);
  await shot("out");
  await press(page, LEFT); await expect.poll(chosen).toBe(first);

  // The match itself: no word about the mouse, and + skips when only bots are left. Then + is the menu.
  await press(page, PLUS);
  await expect.poll(() => page.evaluate(() => splat.state.phase), { timeout: 30_000 }).toBe("playing");
  await drawn(page); await push(0, 0, 0.3, 0); await page.waitForTimeout(800); await push(0, 0, 0, 0);
  await shot("match");
  expect(await page.locator("#hint").isVisible()).toBe(false);
  expect(await page.evaluate(() => document.pointerLockElement)).toBe(null);
  await page.evaluate(() => {
    const { state } = splat, [, p] = who(state), mode = splat.content().modes[state.mode];
    mode.respawn = false; Object.defineProperty(p, "alive", { get: () => false, set() {}, configurable: true }); Object.defineProperty(state, "skip", { get: () => "can", set() {}, configurable: true });
  });
  await page.locator("#fell .skip").waitFor({ timeout: 15_000 }); await shot("skip");
  expect(await page.locator("#fell .skip kbd").textContent()).toBe("+");
  await press(page, PLUS); expect(await page.locator("#menu").isVisible()).toBe(false);
  await press(page, MINUS); await page.locator("#menu").waitFor();
  await press(page, DOWN); await press(page, CROUCH); await page.locator("#help").waitFor(); await drawn(page); await shot("help");
  await press(page, CROUCH); await drawn(page); await shot("help2");
  expect(errors).toEqual([]);
});
