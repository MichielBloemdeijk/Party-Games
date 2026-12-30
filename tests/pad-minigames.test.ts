import type { Locator, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { READY } from "../games/minigames/rules/bitterbal.ts";
import { GAMES, type MiniId } from "../games/minigames/spec.ts";
import { A, B, drawn, hold, PLUS, press, pretendPad } from "../scripts/pretend-pad.ts";
import { openSite, testBrowser, visit } from "../scripts/site.ts";

// Every minigame with a controller, in its practice: the same rules and the same screen as a match, but nothing depends on what the bots of a server do.
// One page plays all of them, because everybody who opens the game is in the same lobby.

const browser = await testBrowser("low"), UP: Way = [0, -1], FIRST = B, SECOND = A;
let site: Awaited<ReturnType<typeof openSite>>, page: Page, errors: string[];
beforeAll(async () => {
  if (!browser) return;
  site = await openSite(["minigames"]);
  const device = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await device.addInitScript(pretendPad);
  ({ page, errors } = await visit(device, `${site.url}/minigames`));
}, 90_000);
afterAll(async () => { await browser?.close(); await site?.close(); });

type Way = [x: number, y: number];
/** What a player is at one step of the rules. */
interface Snap { x: number; y: number; z: number; aim: number; tag: number; meter: number; hold: string; dashCd: number; barrierCd: number }
interface Log { me: string; fx: string[]; steps: Snap[]; far: number[]; at: number }
declare global { interface Window { log: Log; beat: ReturnType<typeof setInterval> } }

const tilt = (x = 0, y = 0) => page.evaluate((axes) => { window.pad.axes = axes; }, [x, y, 0, 0]);
/** Taps in the page itself, so that the rhythm is right. */
const tapping = (button: number, every = 0.5) => page.evaluate(([button, ms]) => { clearInterval(window.beat); const tap = () => { window.pad.down = [button]; setTimeout(() => { window.pad.down = []; }, Math.min(150, ms / 2)); }; tap(); window.beat = setInterval(tap, ms); }, [button, every * 1000]);
/** Lets go of everything. */
const rest = () => page.evaluate(() => { clearInterval(window.beat); window.pad.down = []; window.pad.axes = [0, 0, 0, 0]; });
const forget = () => page.evaluate(() => { const l = window.log; l.fx = []; l.steps = []; l.far = []; });
/** Waits until you did one of these, or were like this at some moment. */
const did = (...what: string[]) => expect.poll(() => page.evaluate((what) => what.some((w) => window.log.fx.includes(w)), what), { timeout: 15_000, interval: 100, message: what.join(" or ") }).toBe(true);
const was = (what: string, f: (s: Snap) => boolean) => expect.poll(async () => (await page.evaluate(() => window.log.steps)).some(f), { timeout: 15_000, interval: 100, message: what }).toBe(true);
/** Taps this button until it does something. */
const tap = async (button: number, ...what: string[]) => { await forget(); await tapping(button); await did(...what); await rest(); };

/** Steers to the closest snack that is ripe, slower when it is near, and grabs it there. */
const toSnack = () => page.evaluate((ripe) => {
  clearInterval(window.beat); let n = 0;
  window.beat = setInterval(() => {
    const s = (window as any).minigames.lesson().sim.state, p = s.players.get(window.log.me);
    const [t] = [...s.things.values()].filter((t: any) => t.kind === "ball" && t.n === ripe).sort((a: any, b: any) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const x = t ? t.x - p.x : 0, y = t ? t.y - p.y : 0, d = Math.hypot(x, y), k = d < 0.4 ? 0 : Math.min(1, 0.4 + d * 0.3) / d;
    window.pad.axes = [x * k, y * k, 0, 0]; window.pad.down = t && d < 1.2 && n++ % 6 < 3 ? [0] : [];
  }, 60);
}, READY);

/** What both buttons of every minigame have to do. */
const PLAY: Record<MiniId, { two?: false; /** Whoever lies at an end can only look one way. */ still?: true; play(): Promise<void> }> = {
  rocket: { play: async () => { await tap(FIRST, "dash"); await tap(SECOND, "fly"); } },
  bitterbal: { play: async () => {
    // Walk up to a snack, grab it, and eat it with the button held down.
    await toSnack(); await did("take"); await rest(); await forget();
    await hold(page, FIRST); await did("bite"); await rest(); await tap(SECOND, "dash");
  } },
  magnets: { two: false, play: () => tap(FIRST, "flip") },
  sheep: { play: async () => { await tap(FIRST, "shout"); await tap(SECOND, "dash"); } },
  airlock: { play: async () => {
    await tilt(...UP); await hold(page, FIRST); await did("grab"); await tilt(); await was("holding", (s) => s.tag > 0);
    // Kick with the other hand full, and then let go.
    await forget(); await hold(page, FIRST, SECOND); await did("kick", "climb");
    await rest(); await forget(); await was("let go", (s) => s.tag === 0);
  } },
  chairs: { two: false, play: async () => { await hold(page, FIRST); await was("spraying", (s) => s.meter < 0.9); await rest(); await forget(); await was("filling up", (s) => s.meter > 0.98); } },
  chute: { play: async () => { await tapping(SECOND); await was("grabbing", (s) => s.dashCd > 0 || !!s.hold); await tap(FIRST, "open"); } },
  blanket: { still: true, play: async () => {
    await tilt(1); await tapping(FIRST, await page.evaluate(() => (window as any).minigames.content().blanket.main.rhythm)); await did("heave"); await rest();
    await tap(SECOND, "feet");
  } },
  cheers: { play: async () => {
    // Approach the waiting tap holder, steal a sip and carry it into the ring under cover.
    const start = await page.evaluate(() => (window as any).minigames.lesson().sim.state.players.get(window.log.me).x as number);
    await tilt(-0.45); await was("in clinking range", (s) => s.x < start - 0.85); await tilt();
    await tap(FIRST, "cheers"); await was("stole a sip", (s) => s.meter > 0);
    await hold(page, SECOND); await did("cover"); await tilt(1); await did("bank");
    await rest(); await did("bare");
  } },
  // On the first run there are no buttons yet, so say that you are further.
  tiles: { play: async () => {
    await tilt(...UP); await was("on the glass", (s) => s.meter > 0); await rest();
    await page.evaluate(() => { const g = (window as any).minigames; g.lesson().sim.state.players.get(g.view.me).meter = 4; });
    await tap(FIRST, "push"); await tap(SECOND, "no");
  } },
  behind: { play: async () => { await tapping(FIRST); await was("looking back", (s) => s.dashCd > 0); await rest(); await tapping(SECOND); await was("shouting", (s) => s.barrierCd > 0); } },
  midnight: { play: async () => { await tilt(...UP); await hold(page, FIRST); await was("turning a rocket", (s) => !!s.hold); await rest(); await tap(SECOND, "toss"); } },
  walkies: { play: async () => {
    // Brace before the dogs start pulling. A stun while digging requires releasing the button.
    await hold(page, SECOND); await was("holding tight", (s) => s.tag === 1);
    await rest(); await drawn(page); await tap(FIRST, "throw");
  } },
  shade: { two: false, play: () => tap(FIRST, "push", "miss", "counter") },
  swapshot: { two: false, play: () => tap(FIRST, "shot") },
  photo: { play: async () => { await tapping(FIRST); await was("jumping", (s) => s.z > 0.3); await rest(); await tap(SECOND, "push", "miss"); } },
  lift: { play: async () => { await tap(FIRST, "push", "miss", "kick"); await tilt(...UP); await was("in the lift", (s) => s.tag === 1); await tilt(); await tap(SECOND, "jump"); } },
  tooslow: { two: false, play: async () => { await hold(page, FIRST); await did("hand"); await rest(); await did("pull"); } },
  date: { play: async () => { await tap(FIRST, "offer"); await tap(SECOND, "rose"); } },
};

/** Opens the practice of this minigame and writes down everything that you do in it. */
async function practise(id: MiniId): Promise<void> {
  await rest(); errors.length = 0;
  await page.evaluate(() => (window as any).minigames.room.send("match", { lobby: true }));
  await expect.poll(() => page.evaluate(() => (window as any).minigames.state.phase)).toBe("lobby");
  await press(page, 14);
  await page.evaluate((mode) => { const { room } = (window as any).minigames; room.send("match", { mode }); room.send("match", { start: true }); }, id);
  await page.waitForFunction((id) => (window as any).minigames.lesson()?.sim.id === id && !document.getElementById("practice")!.hidden && document.getElementById("practice")!.classList.contains("in"), id, { timeout: 30_000, polling: 100 });
  await page.evaluate(() => {
    const g = (window as any).minigames, l = g.lesson(), me: string = g.view.me, log: Log = (window.log = { me, fx: [], steps: [], far: [], at: 0 }), step = l.step.bind(l), show = l.show;
    l.show = (f: any) => { if (f.id === me) log.fx.push(f.k === "do" ? f.what : f.k); show(f); };
    l.step = (c: any, dt: number) => { step(c, dt); const p = l.sim.state.players.get(me); log.far.push(Math.hypot(c.mx, c.my)); log.steps.push({ x: p.x, y: p.y, z: p.z, aim: p.aim, tag: p.tag, meter: p.meter, hold: p.hold, dashCd: p.dashCd, barrierCd: p.barrierCd }); if (log.steps.length > 400) log.steps.shift(); };
  });
}

describe.skipIf(!browser)("with a controller", () => {
  test.each([...GAMES])("%s", { timeout: 90_000 }, async (id) => {
    const { two, still, play } = PLAY[id];
    await practise(id);

    // What it says next to the window and in the picture is on the controller.
    const how = await page.locator("#practice .how").innerText(), keys = await page.locator("#practice .how kbd").allInnerTexts();
    expect(keys).toEqual(two === false ? ["B"] : ["B", "A"]);
    expect(how).not.toMatch(/space|shift|click|WASD/i);
    expect(await page.locator("#practice .how .gh-stick").count()).toBe(1);
    expect(await page.locator("#practice .ready kbd").innerText()).toBe("+");
    expect(await page.locator("#touch").isVisible()).toBe(false);
    await page.screenshot({ path: `test-results/pad-minigames-${id}.png` });

    await play();

    // Half a tilt is half as fast, just as with a thumb, and you go somewhere or look there.
    await rest(); await drawn(page); await forget(); await tilt(0.5, -0.3);
    await expect.poll(() => page.evaluate((still) => { const { steps, far } = window.log, [a] = steps; return far.some((d) => d > 0.3 && d < 0.8) && (still || steps.some((s) => Math.abs(s.x - a.x) + Math.abs(s.y - a.y) > 0.2 || Math.abs(s.aim - a.aim) > 0.2)); }, still), { timeout: 15_000, message: "moving" }).toBe(true);
    await rest();

    // You feel a push, and also when something makes you stand still.
    const shakes = (what: "hit" | "stun") => expect.poll(() => page.evaluate(async (what) => {
      const g = (window as any).minigames, l = g.lesson(), p = l.sim.state.players.get(window.log.me);
      await new Promise((r) => setTimeout(r, 400));
      window.pad.shakes = 0;
      if (what === "hit") l.show({ k: "hit", id: window.log.me, x: p.x, y: p.y, a: 0, power: 2 }); else p.stun = 0.8;
      await new Promise((r) => setTimeout(r, 200));
      return window.pad.shakes;
    }, what), { timeout: 10_000, message: `shake: ${what}` }).toBeGreaterThan(0);
    await shakes("hit");
    // In the lift you are still in the air after the jump, where nothing makes you stand still.
    if (id !== "lift") await shakes("stun");
    expect(errors).toEqual([]);
  });

  test("from the lobby into a match and back, without a mouse", { timeout: 120_000 }, async () => {
    await rest(); errors.length = 0;
    const phase = () => page.evaluate(() => (window as any).minigames.state.phase as string), send = (m: object) => page.evaluate((m) => (window as any).minigames.room.send("match", m), m);
    await send({ lobby: true, mode: "rocket" }); await expect.poll(phase).toBe("lobby");
    await page.locator("#menu .big").waitFor();
    await choose(page.locator("#menu .ticket")); await press(page, A);
    await page.locator(".picker").waitFor(); await page.waitForTimeout(400);
    await choose(page.locator(".picker .pic:has-text('Magnets')"));
    await page.screenshot({ path: "test-results/pad-minigames-choose.png" });
    await press(page, A);
    await expect.poll(() => page.evaluate(() => (window as any).minigames.state.mode)).toBe("magnets");
    // Back from what is left to choose, and start.
    await expect.poll(async () => { if (await page.locator("#menu .ticket").isVisible()) return true; await press(page, B); return false; }, { interval: 600 }).toBe(true);
    await choose(page.locator("#menu .big")); await press(page, A);
    await page.waitForFunction(() => !document.getElementById("practice")!.hidden && document.getElementById("practice")!.classList.contains("in"), undefined, { timeout: 30_000, polling: 100 }).catch(() => {});
    // + says that you are ready, in practice and on the card.
    await expect.poll(async () => { if (await phase() === "playing") return true; if (!await page.evaluate(() => { const g = (window as any).minigames; return g.state.players.get(g.view.me).ready; })) await press(page, PLUS); return false; }, { timeout: 40_000, interval: 500 }).toBe(true);
    const mine = () => page.evaluate(() => { const g = (window as any).minigames, p = g.state.players.get(g.view.me); return { x: p.x, y: p.y, tag: p.tag }; }), before = await mine();
    await tilt(-0.6, 0.2); await tapping(7);
    await expect.poll(async () => { const now = await mine(); return Math.hypot(now.x - before.x, now.y - before.y) > 0.3; }).toBe(true);
    await expect.poll(async () => (await mine()).tag !== before.tag, { interval: 50 }).toBe(true);
    await page.screenshot({ path: "test-results/pad-minigames-match.png" });
    await rest(); await drawn(page);
    await expect.poll(async () => { if (!await page.locator("#menu").isVisible()) await press(page, PLUS); return page.locator("#menu").isVisible(); }, { interval: 500 }).toBe(true);
    const end = page.locator("#menu button", { hasText: /End match|Sure\?/ }).first();
    await choose(end); await press(page, A); await page.waitForTimeout(200); await press(page, A);
    await expect.poll(phase).toBe("lobby");
    expect(errors).toEqual([]);
  });
});

/** Goes to this button with the cross, always along the longest way that is left. */
async function choose(what: Locator): Promise<void> {
  let stuck = false;
  for (let i = 0; i < 40; i++) {
    const [way, there] = await what.evaluate((e, stuck) => {
      const now = document.activeElement as HTMLElement; if (now === e) return [0, true] as const;
      const a = now === document.body ? new DOMRect() : now.getBoundingClientRect(), b = e.getBoundingClientRect(), dx = b.x + b.width / 2 - a.x - a.width / 2, dy = b.y + b.height / 2 - a.y - a.height / 2;
      return [(Math.abs(dx) > Math.abs(dy)) !== stuck ? (dx > 0 ? 15 : 14) : dy > 0 ? 13 : 12, false] as const;
    }, stuck);
    if (there) return;
    const old = await page.evaluateHandle(() => document.activeElement);
    await press(page, way);
    stuck = await page.evaluate((old) => document.activeElement === old, old) && !stuck;
  }
  throw new Error(`The controller can't reach ${what}`);
}
