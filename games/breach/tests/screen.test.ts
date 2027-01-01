import { Client, type Room } from "@colyseus/sdk";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { openSite, testBrowser } from "../../../scripts/site.ts";

// With everything on the screen at the same time, nothing lies over anything else. In the Edge or Chrome of this PC.
const browser = await testBrowser("low");
type Site = Awaited<ReturnType<typeof openSite>>;
/** Tests that go side by side with those of the other groups. Every group has its own caves, because everybody who opens the same Breach is in one match. */
function group(name: string, tests: (there: (name: string, run: () => Promise<void>, timeout: number) => void, site: () => Site) => void): void {
  describe.concurrent(name, () => {
    let site: Site;
    beforeAll(async () => { if (browser) site = await openSite(["breach"], { practice: false }); }, 60_000);
    afterAll(() => site?.close());
    tests((name, run, timeout) => test.skipIf(!browser)(name, { concurrent: false, timeout }, run), () => site);
  });
}
afterAll(() => browser?.close());

const BOXES = ["#small", "#chips", ".gh-menu", ".gh-board .gh-row", ".gh-board .gh-left", ".gh-feed .gh-news", ".gh-acts", ".gh-clock", ".gh-line", ".gh-calls .gh-call", ".crest:nth-child(1)", ".crest:nth-child(2)", ".crest:nth-child(3)", ".crest:nth-child(4)", "#touch .act.dash", "#touch .act.shoot", "#touch .act.bomb", "#touch .act.make", "#touch .stick.left", "#touch .stick.right", "#pointers .arrow:not(.feet) > u"];
/** Runs in the page: everything that lies over something else. */
const COVERS = `window.covers = (boxes) => {
  const seen = (e) => { for (let p = e; p; p = p.parentElement) if (Number(getComputedStyle(p).opacity) < 0.05) return false; return true; }, out = [];
  const all = boxes.flatMap((q) => [...document.querySelectorAll(q)].filter(seen).map((e) => [q, e.getBoundingClientRect()])).filter(([, r]) => r.width > 1);
  all.forEach(([p, r], n) => { for (const [q, s] of all.slice(n + 1)) if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 3 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 3) out.push(p + " covers " + q + " by " + Math.round(Math.min(r.right, s.right) - Math.max(r.left, s.left)) + " x " + Math.round(Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top)) + ", with a size of " + Math.round(r.width) + " x " + Math.round(r.height)); });
  return out;
}`;
type Sizes = { width: number; height: number }[];
/** A phone turns during the match, and a window on a computer changes its size. */
const PHONE: Sizes = [{ width: 390, height: 780 }, { width: 780, height: 390 }], COMPUTER: Sizes = [{ width: 1280, height: 720 }, { width: 920, height: 510 }];

/** With this many clans, everything on the screen at once. */
const nothingCovers = (site: () => Site, sizes: Sizes, phone: boolean, clans: number[]) => async () => {
  const context = await browser!.newContext({ viewport: sizes[0], hasTouch: phone, isMobile: phone }), page = await context.newPage();
  try {
    await page.goto(`${site().url}/breach?as=ann`); await page.locator("#menu .big").waitFor({ timeout: 60_000 }); await page.evaluate(COVERS);
    for (const teams of clans) {
      await page.evaluate((teams) => {
        const b = (window as any).breach; b.room.send("match", { lobby: true }); const set = (id: string, key: string, value: unknown) => b.room.send("content", { op: "set", group: "modes", id, key, value });
        set("clans", "teams", teams); set("clans", "prepare", 60); b.room.send("match", { mode: "clans", level: "honeycomb", botCount: 7 });
      }, teams);
      await page.getByRole("button", { name: "Start match" }).click({ timeout: 90_000 });
      if (phone) await page.touchscreen.tap(sizes[0].width / 2, sizes[0].height / 2);
      await page.waitForFunction(() => (window as any).breach?.state.phase === "playing", null, { timeout: 60_000 }); await page.evaluate(COVERS);
      for (const size of sizes) {
        await page.setViewportSize(size);
        const over = await page.evaluate(async (boxes) => {
          const covers = (window as any).covers as (boxes: string[]) => string[];
          const b = (window as any).breach, me = b.state.players.get(b.me), k = b.known(), full = setInterval(() => { me.bow = 2; me.bombs = 3; }, 4), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
          await wait(1500); b.fx({ k: "vein", i: Math.floor(k.h * 0.8) * k.w + Math.floor(k.w * 0.9) }); await wait(700);
          const out = covers(boxes);
          clearInterval(full); return out;
        }, BOXES);
        expect(over.join("\n"), `with ${teams} clans, ${size.width} by ${size.height}`).toBe("");
      }
      await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
      await page.waitForFunction(() => (window as any).breach.state.phase === "lobby", null, { timeout: 10_000 });
    }
  } finally { await context.close(); }
};
const arrowStaysFree = (site: () => Site, sizes: Sizes, phone: boolean, people: number) => async () => {
  const context = await browser!.newContext({ viewport: sizes[0], hasTouch: phone, isMobile: phone }), page = await context.newPage();
  const guests: Room[] = [];
  try {
    await page.goto(`${site().url}/breach?as=ann`); await page.locator("#menu .big").waitFor({ timeout: 60_000 }); await page.evaluate(COVERS);
    await page.evaluate((bots) => {
      const b = (window as any).breach; b.room.send("match", { lobby: true }); const set = (key: string, value: unknown) => b.room.send("content", { op: "set", group: "modes", id: "clans", key, value });
      set("teams", 2); set("prepare", 5); set("fight", 200); b.room.send("match", { mode: "clans", level: "mountain", botCount: bots });
    }, people - 1);
    // A room allows eight bots. Give the other seats real connections so the twelve-person case exercises twelve rows.
    for (let n = 9; n < people; n++) {
      const room = await new Client(`ws://localhost:${site().port}/play/breach`).join("breach", { name: `Guest ${n}`, uid: `guest${n}` });
      guests.push(room);
      room.onMessage("*", () => {});
      room.send("profile", { ready: true });
    }
    await page.getByRole("button", { name: "Start match" }).click({ timeout: 90_000 });
    if (phone) await page.touchscreen.tap(sizes[0].width / 2, sizes[0].height / 2);
    await page.waitForFunction(() => (window as any).breach?.view.since > 6, null, { timeout: 120_000 }); await page.evaluate(COVERS);
    expect(await page.evaluate(() => [...(window as any).breach.state.players.values()].filter((p) => p.inGame).length)).toBe(people);
    for (const size of sizes) {
      await page.setViewportSize(size); await page.waitForTimeout(300);
      const seen = await page.evaluate(async (boxes) => {
        const b = (window as any).breach, me = b.state.players.get(b.me), foe = [...b.state.players].find(([, p]: any) => p.team !== me.team)[0], out = new Set<string>(); let arrows = 0;
        const live = setInterval(() => { me.alive = true; me.hp = 120; }, 4);
        for (let i = 0; i < 6; i++) {
          // News about knockouts comes in all the time during a fight.
          b.fx({ k: "ko", id: foe, by: b.me, x: 1, y: 1 }); await new Promise((r) => setTimeout(r, 700));
          arrows += document.querySelectorAll("#pointers .arrow:not([hidden])").length;
          const over = () => new Map(((window as any).covers(boxes) as string[]).filter((line) => line.includes(".arrow")).map((line) => [line.split(" by ")[0], line]));
          // The arrow glides to a free place, and may pass something on the way. It is wrong when it stays there.
          const first = over(); if (!first.size) continue;
          await new Promise((r) => setTimeout(r, 500)); const still = over();
          for (const [what, line] of first) if (still.has(what)) out.add(line);
        }
        clearInterval(live); return { arrows, over: [...out] };
      }, BOXES);
      expect(seen.over.join("\n"), `${size.width} by ${size.height}`).toBe(""); expect(seen.arrows).toBeGreaterThan(0);
    }
    await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true })); await page.waitForTimeout(300);
  } finally {
    await Promise.all(guests.map((room) => room.leave()));
    await context.close();
  }
};

group("on a phone", (there, site) => {
  there("nothing covers anything else, held upright and sideways", nothingCovers(site, PHONE, true, [2, 3, 4]), 240_000);
});
group("on a phone in a fight", (there, site) => {
  for (const people of [8, 12]) there(`the arrow to their core stays free with ${people} players, held upright and sideways`, arrowStaysFree(site, PHONE, true, people), 240_000);
});
group("on a computer", (there, site) => {
  there("nothing covers anything else, also in a small window", nothingCovers(site, COMPUTER, false, [4]), 240_000);
  for (const people of [8, 12]) there(`the arrow to their core stays free with ${people} players`, arrowStaysFree(site, COMPUTER.slice(0, 1), false, people), 240_000);
});
group("a match", (there, site) => {
  there("hold a forge slice to preview, slide to the middle to cancel, release on the slice to buy", async () => {
    const context = await browser!.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    try {
      await page.goto(`${site().url}/breach?as=ann`);
      await page.locator("#menu .big").waitFor({ timeout: 60_000 });
      await page.evaluate(() => {
        const room = (window as any).breach.room;
        room.send("match", { lobby: true });
        room.send("match", { mode: "quick", botCount: 3 });
        room.send("content", { op: "set", group: "goods", id: "bow1", key: "wood", value: 0 });
        room.send("content", { op: "set", group: "world", id: "main", key: "forgeReach", value: 8 });
      });
      await page.getByRole("button", { name: "Start match" }).tap();
      await page.waitForFunction(() => (window as any).breach.state.phase === "playing");
      // A gear offer must never paint an opaque panel across the cave.
      await page.locator("#gh.gear-offer").waitFor();
      expect(await page.locator("#gh").evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgba(0, 0, 0, 0)");
      const make = page.locator("#touch .act.make");
      await make.waitFor();
      const hammer = (await make.boundingBox())!;
      await page.touchscreen.tap(hammer.x + hammer.width / 2, hammer.y + hammer.height / 2);
      const bow = page.locator(".slice .icon").nth(2);
      await bow.waitFor();
      const slice = (await bow.boundingBox())!, hub = (await page.locator(".hub").boundingBox())!;
      const touch = await context.newCDPSession(page);
      const hold = () => touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: slice.x + slice.width / 2, y: slice.y + slice.height / 2 }] });
      await hold();
      await page.locator(".hub b", { hasText: "Short bow" }).waitFor({ timeout: 5000 });
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: hub.x + hub.width / 2, y: hub.y + hub.height / 2 }] });
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => { const b = (window as any).breach; return b.state.players.get(b.me).bow; })).toBe(0);
      await page.touchscreen.tap(slice.x + slice.width / 2, slice.y + slice.height / 2);
      await page.waitForFunction(() => { const b = (window as any).breach; return b.state.players.get(b.me).bow === 1; });
      await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
    } finally { await context.close(); }
  }, 120_000);

  there("says how to leave the cart, what is missing, where to run, and that the cave got you", async () => {
    const context = await browser!.newContext({ viewport: { width: 1280, height: 720 } }), page = await context.newPage();
    try {
      await page.goto(`${site().url}/breach?as=ann`);
      await page.locator("#menu .big").waitFor({ timeout: 60_000 });
      await page.evaluate(() => {
        const room = (window as any).breach.room; room.send("match", { lobby: true }); const set = (group: string, id: string, key: string, value: unknown) => room.send("content", { op: "set", group, id, key, value });
        set("modes", "clans", "teams", 2); set("modes", "clans", "prepare", 5); set("modes", "clans", "fight", 12); set("modes", "clans", "collapse", 60); set("world", "main", "caveDamage", 200); set("world", "main", "health", 1000);
        room.send("match", { mode: "clans", level: "mountain", botCount: 1 });
      });
      await page.getByRole("button", { name: "Start match" }).click();
      await page.waitForFunction(() => (window as any).breach.state.phase === "playing", null, { timeout: 60_000 });
      const line = page.locator("#gh .gh-line"), red = () => page.locator("#chips .chip.lack").count();
      // Too expensive: red for a moment, and not for the rest of the match.
      await page.evaluate(() => (window as any).breach.acts.push({ act: 2 }));
      await expect.poll(red, { timeout: 5000 }).toBeGreaterThan(0); await expect.poll(red, { timeout: 5000 }).toBe(0);
      // In the cart during the fight.
      await page.waitForFunction(() => (window as any).breach.view.since > 1, null, { timeout: 30_000 });
      await page.evaluate(() => { const b = (window as any).breach, me = b.state.players.get(b.me); (window as any).sit = setInterval(() => { me.riding = true; }, 4); });
      await expect.poll(() => line.textContent(), { timeout: 8000 }).toContain("Dash to jump out");
      await page.evaluate(() => { clearInterval((window as any).sit); const b = (window as any).breach; b.state.players.get(b.me).riding = false; });
      // Nobody presses anything, so the cave comes down on them at home. The bot got them before, and did not do it this time.
      await page.waitForFunction(() => (window as any).breach.state.safe < 1, null, { timeout: 40_000 });
      const news = await page.evaluate(async () => {
        const b = (window as any).breach, me = b.state.players.get(b.me), [id, foe] = [...b.state.players].find(([, p]: any) => p.team !== me.team) as any, seen = new Set<string>(), text = (q: string) => document.querySelectorAll(q).forEach((e) => seen.add(`${q} ${e.querySelectorAll("i, svg, img, canvas").length} ${e.textContent}`));
        const until = performance.now() + 30_000; while (me.alive && performance.now() < until) { text("#gh .gh-line"); await new Promise((r) => setTimeout(r, 50)); }
        for (let i = 0; i < 12; i++) { text("#gh .gh-news"); text("#gh .gh-call"); await new Promise((r) => setTimeout(r, 50)); }
        // You got them before, and now the cave does it. So nobody stands next to their name.
        b.fx({ k: "ko", id, by: b.me, x: 1, y: 1 }); b.fx({ k: "ko", id, by: "", x: 1, y: 1 });
        const gone = setInterval(() => { foe.alive = false; foe.lives = 0; b.state.cores.set(String(foe.team), 0); }, 4); let out = "";
        for (let i = 0; i < 40 && !out; i++) { await new Promise((r) => setTimeout(r, 50)); out = [...document.querySelectorAll("#gh .gh-news")].map((e) => e.textContent!).find((t) => t.includes(foe.name) || t.startsWith("You got")) ?? ""; }
        clearInterval(gone); return { alive: me.alive, seen: [...seen], out, name: foe.name };
      });
      expect(news.alive).toBe(false); expect(news.out).toBe(`${news.name} is out`);
      const all = news.seen.join("\n"); expect(all).toContain("Run to the middle!"); expect(all).toContain("got buried"); expect(all).toContain("Buried!");
      await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
    } finally { await context.close(); }
  }, 180_000);

  there("cleaning up a hall leaves the material that everything shares", async () => {
    const context = await browser!.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
    // Low graphics, like the other tests here have, does without this material.
    await page.addInitScript(() => localStorage.setItem("graphics", "full"));
    try {
      await page.goto(`${site().url}/breach?as=ann`);
      await page.locator("#menu .big").waitFor({ timeout: 60_000 });
      await page.evaluate(() => { const room = (window as any).breach.room; room.send("match", { lobby: true }); room.send("match", { mode: "clans", botCount: 1 }); });
      await page.getByRole("button", { name: "Start match" }).click();
      await page.waitForFunction(() => (window as any).breach.state.phase === "playing", null, { timeout: 60_000 });
      const [had, gone] = await page.evaluate(() => {
        const { view, state } = (window as any).breach, all = new Set<any>(); let gone = 0;
        view.celebrate(1, state);
        view.feast.obj.traverse((o: any) => { if (o.material?.userData.patches?.includes("stuff")) all.add(o.material); });
        for (const m of all) m.addEventListener("dispose", () => gone++);
        view.celebrate(0, state);
        return [all.size, gone];
      });
      expect(had).toBeGreaterThan(0); expect(gone).toBe(0);
      await page.evaluate(() => (window as any).breach.room.send("match", { lobby: true }));
    } finally { await context.close(); }
  }, 120_000);
});
