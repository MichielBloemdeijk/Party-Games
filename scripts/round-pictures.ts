// npm run round-pictures [mode ...]: plays every minigame for a moment and makes the pictures of the cards in a party.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";

const want = process.argv.slice(2), modes = Object.keys((JSON.parse(readFileSync("games/minigames/game.json", "utf8")) as { rounds: object }).rounds).filter((m) => !want.length || want.includes(m)), to = "games/minigames/rounds";
/** When there is most to see, in seconds after the countdown. */
const WAIT: Record<string, number> = { chairs: 0.1, photo: 6, chute: 2, lift: 8, midnight: 7, rocket: 6 };
const args = ["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])]; let browser: Browser | null = null;
for (const channel of ["chrome", "msedge"]) browser ??= await chromium.launch({ channel, args }).catch(() => null);
if (!browser) throw new Error("This needs Chrome or Edge");
mkdirSync(to, { recursive: true });
type Room = { send(type: string, m: object): void };
type Handle = { minigames: { room: Room; state: { phase: string; mode: string } } };

/** One server that takes its own part of the list, because a server plays one minigame at a time. */
async function work(n: number, list: string[]): Promise<void> {
  const PORT = 6200 + (process.pid % 90) * 4 + n, url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-pictures-"));
  writeFileSync(join(saves, "practice.json"), '{"when":"never"}');
  const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", "minigames"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
  try {
    for (let i = 0; !await fetch(`${url}/games`).then((r) => r.ok, () => false); i++) { if (i > 300) throw new Error("The server does not start"); await new Promise((r) => setTimeout(r, 300)); }
    const page = await browser!.newPage({ viewport: { width: 1280, height: 720 } });
    const small = await browser!.newPage();
    // Vite loads the first page once more when it has seen everything in it.
    const open = async () => {
      await page.goto(`${url}/minigames`);
      await page.waitForFunction(() => !!(window as unknown as Handle).minigames?.state.mode, null, { timeout: 60_000 });
      // Keep the space that the camera reserves for the HUD. Hide even labels that make themselves visible.
      await page.addStyleTag({ content: "body > *:not(#game), body > *:not(#game) * { visibility: hidden !important; }" });
    };
    await open().catch(open);
    const take = async (mode: string) => {
      const send = (m: object) => page.evaluate((o) => (window as unknown as Handle).minigames.room.send("match", o), m);
      await send({ lobby: true }); await send({ mode, botCount: 7 });
      const waitFor = (phase: string) => page.waitForFunction(([id, expected]) => {
        const { state } = (window as unknown as Handle).minigames;
        return state.mode === id && state.phase === expected;
      }, [mode, phase], { timeout: 30_000 });
      await waitFor("lobby"); await send({ start: true }); await waitFor("playing");
      await page.waitForTimeout((WAIT[mode] ?? 4) * 1000);
      // The picture in which the most happens is also the largest file.
      let best: Buffer = Buffer.alloc(0);
      for (let i = 0; i < 5; i++) {
        const shot = await page.screenshot({ type: "jpeg", quality: 90, timeout: 90_000 });
        if (!await page.evaluate(() => (window as unknown as Handle).minigames.state.phase === "playing")) break;
        if (shot.length > best.length) best = shot;
        await page.waitForTimeout(500);
      }
      if (!best.length) throw new Error("The round ended before a picture was ready");
      pictures.set(mode, await shrink(small, best, mode)); console.log(`${to}/${mode}.jpg`);
    };
    // On a busy computer one can take too long. The next try is usually fine.
    for (const mode of list) await take(mode).catch(async () => { await open(); await take(mode); }).catch((e) => { console.warn(`${mode} has no new picture: ${String(e).slice(0, 200)}`); process.exitCode = 1; });
  } finally { server.kill(); await new Promise((r) => setTimeout(r, 500)); for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true }); }
}
/** The middle of it, small enough for a card. */
async function shrink(page: Page, jpg: Buffer, mode: string): Promise<Buffer> {
  const data = await page.evaluate(async ({ src, low }) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = Object.assign(document.createElement("canvas"), { width: 640, height: 360 }), k = 0.68;
    c.getContext("2d")!.drawImage(i, i.width * (1 - k) / 2, i.height * (1 - k) * (low ? 0.88 : 0.5), i.width * k, i.height * k, 0, 0, 640, 360);
    return c.toDataURL("image/jpeg", 0.82);
  }, { src: `data:image/jpeg;base64,${jpg.toString("base64")}`, low: mode === "photo" });
  return Buffer.from(data.split(",")[1], "base64");
}
const pictures = new Map<string, Buffer>(), N = Math.min(3, modes.length);
try { await Promise.all(Array.from({ length: N }, (_, n) => work(n, modes.filter((_, i) => i % N === n)))); } finally { await browser.close(); }
// Updating an imported picture while another round is running can make Vite reload that page.
for (const [mode, jpg] of pictures) writeFileSync(`${to}/${mode}.jpg`, jpg);
