// Says how bots do on every hole, and makes a picture of it: npx tsx games/golf/courses/look.ts [course or hole ...] [--pictures]
// The pictures go to test-results/golf/.
import { mkdirSync } from "node:fs";
import { openBrowser } from "../../../scripts/browser.ts";
import { DRAW, openSite } from "../../../scripts/site.ts";
import { check, complaints } from "./check.ts";
import { FIELDS } from "./fields.ts";
import { COURSES } from "./index.ts";

const words = process.argv.slice(2), want = words.filter((w) => !w.startsWith("--"));
const list = Object.entries(COURSES).flatMap(([course, c]) => Object.keys(c.holes).map((hole) => ({ course, hole }))).filter((h) => !want.length || want.includes(h.course) || want.includes(h.hole));
// Fields of Jackpot only get a picture. How hard every cup of them is, tests/jackpot.test.ts knows.
const fields = Object.entries(FIELDS).flatMap(([course, f]) => Object.keys(f).map((hole) => ({ course, hole }))).filter((h) => want.includes("fields") || want.includes(h.hole));
for (const { hole } of list) {
  const r = check(hole), bad = complaints(r);
  console.log(`${bad.length ? "BAD " : "ok  "} ${hole.padEnd(18)} ${r.size.padEnd(6)} in ${Math.round(r.in * 100)}%  first ${r.first.toFixed(0)}s  half ${r.half.toFixed(0)}s  shots ${r.shots}  splashes ${r.splashes.toFixed(1)}  in one ${Math.round(r.ace * 100)}%`);
  for (const b of bad) console.log(`       ${b}`);
}
if (words.includes("--pictures")) {
  mkdirSync("test-results/golf", { recursive: true });
  const site = await openSite(["golf"], { practice: false }), browser = await openBrowser(DRAW);
  if (!browser) throw new Error("This needs Chrome or Edge");
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
    page.on("pageerror", (e) => console.log("ERROR", e.message));
    await page.goto(`${site.url}/golf`); await page.locator("#menu .big").waitFor({ timeout: 90_000 });
    await page.addStyleTag({ content: "body > *:not(#game), body > *:not(#game) * { visibility: hidden !important; }" });
    await page.evaluate(() => { (window as any).golf.room.send("match", { botCount: 0 }); });
    let before = "";
    for (const { course, hole } of [...list, ...fields]) {
      await page.evaluate(([c, h]) => { (window as any).golf.view.preview = { level: c, hole: h }; }, [course, hole]);
      // Another look takes longer to load.
      await page.waitForTimeout(course === before ? 1800 : 5000); before = course;
      await page.screenshot({ path: `test-results/golf/${hole}.png` });
    }
    console.log(`Pictures of ${list.length + fields.length} holes are in test-results/golf/`);
  } finally { await browser.close(); await site.close(); }
}
