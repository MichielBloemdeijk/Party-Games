// npm run round-pictures [mode ...]: plays every minigame for a moment and makes the pictures of the cards in a party.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";

const want = process.argv.slice(2), modes = Object.keys((JSON.parse(readFileSync("games/minigames/game.json", "utf8")) as { rounds: object }).rounds).filter((m) => !want.length || want.includes(m)), to = "games/minigames/rounds";
/** When there is most to see, in seconds after the start. */
const WAIT: Record<string, number> = { photo: 16, chute: 14, lift: 15, midnight: 14, rocket: 14 };
const args = ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])]; let browser: Browser | null = null;
for (const channel of ["chrome", "msedge"]) browser ??= await chromium.launch({ channel, args }).catch(() => null);
if (!browser) throw new Error("This needs Chrome or Edge");
mkdirSync(to, { recursive: true });
type Room = { send(type: string, m: object): void };
type Handle = { minigames: { room: Room; state: { phase: string; mode: string } } };

/** One server that takes its own part of the list, because a server plays one minigame at a time. */
async function work(n: number, list: string[]): Promise<void> {
  const PORT = 6200 + (process.pid % 90) * 4 + n, url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-pictures-"));
  const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts"], { env: { ...process.env, GAMES: "minigames", GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
  try {
    for (let i = 0; !await fetch(`${url}/games`).then((r) => r.ok, () => false); i++) { if (i > 300) throw new Error("The server does not start"); await new Promise((r) => setTimeout(r, 300)); }
    const page = await browser!.newPage({ viewport: { width: 1280, height: 720 } });
    const small = await browser!.newPage();
    // Vite loads the first page once more when it has seen everything in it.
    const go = () => page.goto(`${url}/minigames`), open = async () => { await go().catch(async () => { await page.waitForTimeout(3000); await go(); }); await page.locator("#menu .big").waitFor({ timeout: 120_000 }); };
    await open(); await page.waitForTimeout(2000);
    const take = async (mode: string) => {
      await open(); if (await page.locator("#help").isVisible()) await page.locator("#help button").last().click();
      const send = (m: object) => page.evaluate((o) => (window as unknown as Handle).minigames.room.send("match", o), m);
      await send({ lobby: true }); await send({ mode, botCount: 7 }); await page.waitForTimeout(800);
      await page.locator("#menu .big:visible").click(); await page.locator("#menu").waitFor({ state: "hidden" });
      await page.addStyleTag({ content: "body > *:not(#game) { display: none !important; }" });
      await page.waitForTimeout((WAIT[mode] ?? 11) * 1000);
      // The picture in which the most happens is also the largest file.
      let best: Buffer = Buffer.alloc(0); for (let i = 0; i < 5; i++) { const shot = await page.screenshot({ type: "jpeg", quality: 90, timeout: 90_000 }); if (shot.length > best.length) best = shot; await page.waitForTimeout(500); }
      writeFileSync(`${to}/${mode}.jpg`, await shrink(small, best)); console.log(`${to}/${mode}.jpg`);
    };
    // On a busy computer one can take too long. The next try is usually fine.
    for (const mode of list) await take(mode).catch(() => take(mode)).catch((e) => { console.warn(`${mode} has no new picture: ${String(e).slice(0, 200)}`); process.exitCode = 1; });
  } finally { server.kill(); await new Promise((r) => setTimeout(r, 500)); for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true }); }
}
/** The middle of it, small enough for a card. */
async function shrink(page: Page, jpg: Buffer): Promise<Buffer> {
  const data = await page.evaluate(async (src) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = Object.assign(document.createElement("canvas"), { width: 640, height: 360 }), k = 0.68;
    c.getContext("2d")!.drawImage(i, i.width * (1 - k) / 2, i.height * (1 - k) / 2, i.width * k, i.height * k, 0, 0, 640, 360);
    return c.toDataURL("image/jpeg", 0.82);
  }, `data:image/jpeg;base64,${jpg.toString("base64")}`);
  return Buffer.from(data.split(",")[1], "base64");
}
const N = Math.min(3, modes.length);
try { await Promise.all(Array.from({ length: N }, (_, n) => work(n, modes.filter((_, i) => i % N === n)))); } finally { await browser.close(); }
