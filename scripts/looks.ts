// npm run looks [splat] [minigames/rocket] [-- --all]: takes the pictures for the page /looks again, for everything or only for these.
// Every look shows the same moment. --all takes every look instead of the three that a game has in its game.json, into test-results/looks/.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, allGames } from "../core/server/games.ts";
import { LOOK_NAMES, USUAL } from "../core/shared/looks.ts";

const args = process.argv.slice(2), all = args.includes("--all"), wanted = args.filter((a) => !a.startsWith("-")), out = join(ROOT, all ? "test-results/looks" : "public/looks");
const port = Number(process.env.GAME_PORT ?? 6290), url = `http://localhost:${port}`, saves = mkdtempSync(join(tmpdir(), "party-games-looks-"));
interface Info { looks?: string[]; rounds?: Record<string, { looks?: string[] }> }
const things = allGames.flatMap((id) => {
  const info = JSON.parse(readFileSync(join(ROOT, "games", id, "game.json"), "utf8")) as Info;
  return info.looks ? [{ id, mode: "", key: id, looks: info.looks }] : Object.entries(info.rounds ?? {}).map(([mode, r]) => ({ id, mode, key: `${id}/${mode}`, looks: r.looks ?? USUAL as string[] }));
}).filter((t) => !wanted.length || wanted.some((w) => t.key === w || t.id === w));
/** How long a match has to go on before there is something to see. */
const WAIT: Record<string, number> = { ship: 6000, breach: 9000, war: 4000, flare: 5000, splat: 7000, crumble: 6000, minigames: 3600, walk: 12000, heist: 9000 };

const server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", ...new Set(things.map((t) => t.id))], { cwd: ROOT, env: { ...process.env, GAME_PORT: String(port), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "ignore" });
const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio", "--enable-gpu", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])] }).catch(() => chromium.launch({ channel: "msedge", args: ["--mute-audio"] }));
try {
  while (!await fetch(`${url}/games`).then((r) => r.ok, () => false)) await new Promise((r) => setTimeout(r, 300));
  mkdirSync(out, { recursive: true });
  const small = await browser.newPage();
  for (const t of things) {
    const device = await browser.newContext({ viewport: { width: 1280, height: 720 } }), page = await device.newPage();
    page.on("console", (m) => { if (/Shader Error/.test(m.text())) console.log(`${t.key}: ${m.text().slice(0, 600)}`); });
    await page.goto(`${url}/${t.id}?as=you`);
    await page.locator("#menu .big").waitFor({ timeout: 60_000 });
    await page.waitForTimeout(600);
    await page.evaluate(([id, mode]) => {
      const room = (window as any)[id].room;
      document.getElementById("help")?.remove();
      if (mode) room.send("match", { lobby: true, mode });
      room.send("match", { botCount: 7 });
    }, [t.id, t.mode]);
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Start match" }).click();
    await page.waitForFunction((id) => !["lobby", "countdown"].includes((window as any)[id].state.phase), t.id, { timeout: 30_000 });
    await page.waitForTimeout(WAIT[t.id] ?? 5000);
    // Only the picture and the names in it.
    await page.addStyleTag({ content: "body > :not(canvas):not(#plates), #hud { visibility: hidden !important; } #plates, #plates * { visibility: visible; }" });
    const shoot = async (look: string) => {
      const png = (await page.screenshot({ type: "png" })).toString("base64");
      const webp = await small.evaluate(async (data) => {
        const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
        const c = document.createElement("canvas"); c.width = 800; c.height = 450;
        const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, 800, 450);
        return c.toDataURL("image/webp", 0.78).split(",")[1];
      }, png);
      writeFileSync(join(out, `${t.key.replace("/", "-")}-${look}.webp`), Buffer.from(webp, "base64"));
    };
    // In Splat you can stand with your nose against a fence, so look at where everybody is.
    if (t.id === "splat") {
      await page.evaluate(() => {
        const { state, look } = (window as any).splat, people = [...state.players.values()] as any[], me = people.find((p) => p.name === "you"), all = people.filter((p) => p !== me && p.alive), x = all.reduce((t, p) => t + p.x / all.length, 0), y = all.reduce((t, p) => t + p.y / all.length, 0);
        if (all.length) { look.yaw = Math.atan2(y - me.y, x - me.x); look.pitch = 0; }
      });
      await page.waitForTimeout(200);
    }
    const looks = all ? Object.keys(LOOK_NAMES) : t.looks, set = (look: string) => page.evaluate(([id, look]) => { const v = (window as any)[id].view; (v.looks ?? v.look.looks).try = look; }, [t.id, look]);
    // This one also changes who walks around, so it needs a game that goes on.
    if (looks.includes("pixel")) { await set("pixel"); await page.waitForTimeout(350); await shoot("pixel"); }
    await set("");
    await page.waitForTimeout(250);
    // From here on time stands still, and the same moment is drawn again and again.
    await page.evaluate((id) => {
      const w = window as any, v = w[id].view, looks = v.looks ?? v.look.looks, draw = looks.render.bind(looks);
      looks.render = (...a: unknown[]) => { w.last = a; return draw(...a); };
      w[id].room.connection.events.onmessage = () => {};
      return new Promise<void>((done) => { const frame = w.requestAnimationFrame.bind(w); frame(() => frame(() => { w.requestAnimationFrame = () => 0; done(); })); });
    }, t.id);
    await page.waitForTimeout(80);
    await shoot("now");
    for (const look of looks.filter((l) => l !== "pixel")) {
      await page.evaluate(([id, look]) => { const w = window as any, v = w[id].view, k = v.looks ?? v.look.looks; k.try = look; k.use(id); k.effort = 2; k.render(...w.last); }, [t.id, look]);
      await page.waitForTimeout(120);
      await shoot(look);
    }
    console.log(`${t.key}: ${looks.join(", ")}`);
    await device.close();
  }
} finally {
  await browser.close();
  const gone = new Promise((r) => server.once("exit", r));
  server.kill();
  await gone;
  rmSync(saves, { recursive: true, force: true });
}
