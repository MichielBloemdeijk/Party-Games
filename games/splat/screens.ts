import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultContent } from "./library.ts";
import { openBrowser } from "../../scripts/browser.ts";

// npx tsx games/splat/screens.ts [mode]: plays a bit of every mode on a PC and on a phone, sideways and upright, and tells which parts of the screen are on top of each other.
const SIZES = [["PC", 1280, 720, false], ["phone sideways", 780, 390, true], ["phone upright", 390, 780, true]] as const;
/** What must stay apart. Things with the same name may touch: they make one row. */
const PARTS = { health: "#me", paint: "#jar", clock: ".gh-clock", teams: "#sides b", board: ".gh-row > div", menu: ".gh-menu", button: ".act:not(.trick)", ability: ".act.trick", action: ".gh-act", call: ".gh-call", feed: ".gh-news", line: ".gh-line", "splatted by": "#fell .who", classes: "#fell .cards button", "back in": "#fell p", skip: "#fell .skip", count: ".gh-count b", goal: "#goals b", uav: "#uav", craft: "#craft", stick: ".stick", winner: "#stage .won", prizes: "#stage .prizes > div" };
const PORT = 5700 + (process.pid % 90), saves = mkdtempSync(join(tmpdir(), "splat-screens-")), modes = process.argv[2] ? [process.argv[2]] : Object.keys(defaultContent().modes);

/** Runs in the page. Whatever is on its way in or out does not count. */
const LOOK = `(() => {
  const box = [], out = [];
  for (const [name, find] of Object.entries(${JSON.stringify(PARTS)})) for (const e of document.querySelectorAll(find)) {
    let gone = false; for (let v = e; v && v !== document.body; v = v.parentElement) { const c = getComputedStyle(v); if (c.display === "none" || c.visibility === "hidden" || +c.opacity < 0.1 || v.getAnimations().some((a) => a.playState === "running" && a.effect.getTiming().iterations !== Infinity)) gone = true; }
    const r = e.getBoundingClientRect(); if (!gone && r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight) box.push([name, r]);
  }
  for (const [i, [a, p]] of box.entries()) for (const [b, q] of box.slice(i + 1)) if (a !== b && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 4 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4) out.push(a + " and " + b);
  return out;
})()`;

// This is about the matches themselves, so without practice in front.
writeFileSync(join(saves, "practice.json"), '{"when":"never"}');
const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAMES: "splat", GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
let browser, wrong = 0;
try {
  const up = async () => { try { return (await fetch(`http://localhost:${PORT}/games`)).ok; } catch { return false; } };
  while (!await up()) await new Promise((r) => setTimeout(r, 200));
  browser = await openBrowser(["--mute-audio"]);
  if (!browser) throw new Error("There is no Edge or Chrome on this PC");
  for (const [size, width, height, touch] of SIZES) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage(); page.setDefaultTimeout(60_000);
    await page.goto(`http://localhost:${PORT}/splat?as=ann`); await page.waitForFunction("window.splat?.state?.players?.size > 0"); await page.waitForTimeout(800);
    await page.evaluate("[...document.querySelectorAll('#help button')].pop()?.click()");
    for (const mode of modes) {
      const seen = new Set<string>(), look = async (seconds: number) => { for (let i = 0; i < seconds * 5; i++) { await page.evaluate("(() => { for (const p of splat.state.players.values()) if (!p.bot) p.ability = 6; })()"); for (const x of await page.evaluate(LOOK) as string[]) seen.add(x); await page.waitForTimeout(200); } };
      await page.evaluate(`(() => { const send = (k, v) => splat.room.send(k, v), set = (key, value) => send("content", { op: "set", group: "modes", id: "${mode}", key, value }); send("match", { lobby: true }); set("timeLimit", 0); send("match", { mode: "${mode}", level: "speedball", botCount: 8 }); })()`);
      await page.waitForTimeout(700); await page.waitForFunction("[...document.querySelectorAll('button')].some((b) => /start match/i.test(b.textContent) && (b.click(), true))");
      await page.waitForFunction("splat.state.phase !== 'lobby'"); await look(9);
      if (await page.evaluate("splat.state.phase === 'playing'")) { await page.evaluate(`splat.room.send("content", { op: "set", group: "modes", id: "${mode}", key: "timeLimit", value: 5 })`); await look(7); }
      wrong += seen.size; console.log(`${size}, ${mode}: ${seen.size ? [...seen].join(", ") : "fine"}`);
    }
    await context.close();
  }
} finally { await browser?.close(); server.kill(); await new Promise((r) => setTimeout(r, 400)); rmSync(saves, { recursive: true, force: true }); }
process.exitCode = wrong ? 1 : 0;
