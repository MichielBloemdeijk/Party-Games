// Drives past a track with a camera: node --import tsx games/race/tracks/shots.ts <track> <folder> [number of pictures on the lap]
// Every picture is what a player sees there, on the lap and in every shortcut, and one is from high above. It also says what the place costs to draw,
// with the graphics on Max and on Low, so that a new track can be compared with the others. numbers.json in the folder has the same.
import { mkdirSync, writeFileSync } from "node:fs";
import type { Page } from "playwright-core";
import { openBrowser } from "../../../scripts/browser.ts";
import { openSite } from "../../../scripts/site.ts";
import { TRACKS, type TrackId } from "./index.ts";

const [id, out, many = "14"] = process.argv.slice(2), COUNT = Number(many);
if (!id || !Object.hasOwn(TRACKS, id) || !out || !(COUNT > 0)) { console.log(`node --import tsx games/race/tracks/shots.ts <track> <folder> [number]\nTracks: ${Object.keys(TRACKS).join(", ")}`); process.exit(1); }
/** Longer than this is a page that hangs. */
const MOST = 150_000;

interface Cost { calls: number; triangles: number }
interface Place { name: string; path: number; s: number }
/** In ms, the one in the middle of many pictures: what our own code takes, what the graphics chip takes (null where the browser won't say), and the time between two pictures. */
interface Time { code: number; chip: number | null; gap: number }
interface Rig { time(): Time; places(count: number): Place[]; go(p: Place): void; above(): void; cost(): Cost; build(id: string): Promise<number[]> }

/** Runs in the page. The match goes on behind it: only what is drawn is about one car that stands where we want it, and that looks as if it drives. */
const RIG = `(() => {
  const { view } = window.race, draw = view.update.bind(view), render = view.studio.render.bind(view.studio), info = view.renderer.info;
  let at = null, high = false, cost = { calls: 0, triangles: 0 };
  const gl = view.renderer.getContext(), timer = gl.getExtension("EXT_disjoint_timer_query_webgl2"), middle = (a) => (a.length ? Math.round(a.sort((x, y) => x - y)[a.length >> 1] * 100) / 100 : null);
  let code = [], chip = [], gap = [], asked = [], last = 0;
  const TOP = 46, near = (p, s) => Math.max(0, Math.min(p.n - 1, Math.round(s / p.step)));
  view.update = (...all) => { const from = performance.now(); if (last) gap.push(from - last); last = from; show(...all); code.push(performance.now() - from); };
  const show = (state, content, list, dt) => {
    const mine = list.find((o) => o.mine); if (!at || !mine) return draw(state, content, list, dt, false);
    const t = view.track, path = t.paths[at.path], i = near(path, at.s), a = path.a[i], slope = path.hole[i] ? 0 : (path.z[Math.min(path.n - 1, i + 1)] - path.z[Math.max(0, i - 1)]) / (2 * path.step);
    const now = { x: path.x[i], y: path.y[i], z: path.z[i], aim: a, vx: Math.cos(a) * TOP, vy: Math.sin(a) * TOP, path: at.path, s: at.s, lat: 0, yaw: 0, air: 0, back: 0, spin: 0, drift: 0, time: 0, boosting: false, kick: 0, lost: 0 };
    const p = new Proxy(mine.p, { get: (o, k) => (k in now ? now[k] : o[k]) });
    draw(state, content, [{ ...mine, p, x: now.x, y: now.y, z: now.z, aim: a, vx: now.vx, vy: now.vy, speed: TOP, pitch: Math.atan(slope), roll: Math.atan(path.tilt[i]), up: 0 }], dt, false);
  };
  view.studio.render = (dt) => {
    const cam = view.camera;
    if (high) {
      const p = view.track.paths[0], x0 = Math.min(...p.x), x1 = Math.max(...p.x), y0 = Math.min(...p.y), y1 = Math.max(...p.y), x = (x0 + x1) / 2, z = (y0 + y1) / 2, far = Math.max((x1 - x0 + 120) / cam.aspect, y1 - y0 + 120), fog = view.scene.fog;
      cam.fov = 50; cam.position.set(x, far * 1.15, z + far * 0.55); cam.up.set(0, 1, 0); cam.lookAt(x, 0, z + far * 0.03); cam.far = Math.max(cam.far, far * 4);
      // From here everything would be behind the haze.
      if (fog) { fog.near = 1e5; fog.far = 2e5; } cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    }
    // The film draws a picture in several rounds, shadows included, and this counts all of them.
    let q = null; if (timer && asked.length < 8) { q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); }
    info.autoReset = false; info.reset(); render(dt);
    if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); asked.push(q); }
    while (asked.length && gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE)) { const a = asked.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) chip.push(gl.getQueryParameter(a, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(a); }
    // The shadows are not drawn again in every picture, so the dearest one since the car came here counts.
    if (info.render.triangles > cost.triangles) cost = { calls: info.render.calls, triangles: info.render.triangles };
  };
  window.rig = {
    places: (count) => {
      const t = view.track, L = t.length, all = Array.from({ length: count }, (_, i) => ({ name: "lap", path: 0, s: (i / count) * L }));
      t.paths.slice(1).forEach((p, n) => { for (const part of [0.12, 0.5, 0.85]) all.push({ name: "cut" + (n + 1), path: n + 1, s: p.length * part }); });
      return all;
    },
    time: () => ({ code: middle(code), chip: middle(chip), gap: middle(gap) }),
    go: (p) => { high = false; at = p; code = []; chip = []; gap = []; cost = { calls: 0, triangles: 0 }; view.chase.cut(); },
    above: () => { high = true; },
    cost: () => cost,
    // On the processor only, all at once. The first time also makes what all places share.
    build: async (id) => {
      const { World } = await import("/games/race/client/world/index.ts"), { TRACKS } = await import("/games/race/tracks/index.ts"), { trackOf } = await import("/games/race/track.ts"), times = [];
      for (let i = 0; i < 3; i++) { const from = performance.now(), w = new World({ track: trackOf(TRACKS[id]), id, rules: window.race.content().drive.main }); w.build(); times.push(performance.now() - from); w.dispose(); await new Promise((r) => setTimeout(r, 30)); }
      return times;
    },
  };
})()`;
const HIDE = "body > *:not(#game), body > *:not(#game) * { visibility: hidden !important; }";
type Window_ = { rig: Rig; race: { room: { send(k: string, v: object): void }; state: { phase: string; level: string; track: string }; view: { world: unknown } } };
/** So many new pictures on the screen. */
const frames = (page: Page, n: number) => page.evaluate(`new Promise((done) => { let left = ${n}; const next = () => (left-- > 0 ? requestAnimationFrame(next) : done()); next(); })`);

mkdirSync(out, { recursive: true });
const began = Date.now(), site = await openSite(["race"], { practice: false }), browser = await openBrowser(["--mute-audio", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])], ["chrome", "msedge"]).catch(() => null);
let closing: Promise<void> | null = null;
const close = () => (closing ??= (async () => { await browser?.close().catch(() => {}); await site.close(); })());
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => { void close().then(() => process.exit(1)); });
const late = setTimeout(() => { console.error("This takes too long, so it stops"); void close().then(() => process.exit(1)); }, MOST);

try {
  if (!browser) throw new Error("This needs Chrome or Edge");
  const numbers: Record<string, unknown> = { track: id };
  for (const graphics of ["max", "low"] as const) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), page = await context.newPage(), wrong: string[] = [];
    page.on("pageerror", (e) => wrong.push(e.message)); page.setDefaultTimeout(60_000);
    await context.addInitScript((g) => { localStorage.setItem("graphics", g); }, graphics);
    await page.goto(`${site.url}/race?as=shots`); await page.locator("#menu .big").waitFor();
    await page.evaluate((level) => { (window as unknown as Window_).race.room.send("match", { mode: "free", level, botCount: 0 }); }, id);
    await page.waitForFunction((level) => (window as unknown as Window_).race.state.level === level, id);
    await page.evaluate(() => { (window as unknown as Window_).race.room.send("match", { start: true }); });
    await page.waitForFunction((level) => { const { state, view } = (window as unknown as Window_).race; return state.phase === "playing" && state.track === level && !!view.world; }, id);
    await page.addStyleTag({ content: HIDE }); await page.evaluate(RIG); await frames(page, 20);
    const places = await page.evaluate((n) => (window as unknown as Window_).rig.places(n), COUNT), costs: (Cost & { at: string })[] = [], count: Record<string, number> = {};
    for (const p of places) {
      const name = `${p.name}-${String((count[p.name] = (count[p.name] ?? 0) + 1)).padStart(2, "0")}-${Math.round(p.s)}m`;
      await page.evaluate((o) => (window as unknown as Window_).rig.go(o), p); await frames(page, 24);
      costs.push({ at: name, ...await page.evaluate(() => (window as unknown as Window_).rig.cost()) });
      if (graphics === "max") await page.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 88 });
    }
    // How long a picture takes with the processor four times slower. That does not slow down the graphics chip.
    const slow = await context.newCDPSession(page), times: (Time & { at: number })[] = [];
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    for (const i of [1, 4, 7, 10]) { const p = places[Math.floor((i / 14) * COUNT)]; await page.evaluate((o) => (window as unknown as Window_).rig.go(o), p); await frames(page, 150); times.push({ at: Math.round(p.s), ...await page.evaluate(() => (window as unknown as Window_).rig.time()) }); }
    await slow.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    // Low gets a few pictures too, because it has other materials.
    if (graphics === "low") for (const p of [places[0], places[Math.floor(COUNT / 2)]]) { await page.evaluate((o) => (window as unknown as Window_).rig.go(o), p); await frames(page, 24); await page.screenshot({ path: `${out}/low-${Math.round(p.s)}m.jpg`, type: "jpeg", quality: 88 }); }
    await page.evaluate(() => (window as unknown as Window_).rig.above()); await frames(page, 8); await page.screenshot({ path: `${out}/${graphics === "low" ? "low-" : ""}above.jpg`, type: "jpeg", quality: 88 });
    const build = (await page.evaluate((t) => (window as unknown as Window_).rig.build(t), id)).map(Math.round), sum = (k: "calls" | "triangles") => Math.round(costs.reduce((a, c) => a + c[k], 0) / costs.length), most = (k: "calls" | "triangles") => costs.reduce((a, c) => (c[k] > a[k] ? c : a));
    numbers[graphics] = { calls: { average: sum("calls"), most: most("calls").calls, at: most("calls").at }, triangles: { average: sum("triangles"), most: most("triangles").triangles, at: most("triangles").at }, build, times, places: costs, errors: [...new Set(wrong)] };
    console.log(`${id}, ${graphics}: draw calls ${sum("calls")} on average, ${most("calls").calls} at most (${most("calls").at}). Triangles ${(sum("triangles") / 1000).toFixed(0)}k on average, ${(most("triangles").triangles / 1000).toFixed(0)}k at most (${most("triangles").at}). Build ${build.join(", ")} ms`);
    console.log(`  With the processor 4 times slower: ${times.map((t) => `${t.at}m code ${t.code} ms, chip ${t.chip ?? "?"} ms, a picture every ${t.gap} ms`).join("; ")}`);
    for (const e of new Set(wrong)) console.log(`  ! ${e}`);
    if (wrong.length) process.exitCode = 1;
    // Whoever comes in during a match only watches, so the next page needs an empty lobby.
    await page.evaluate(() => { (window as unknown as Window_).race.room.send("match", { lobby: true }); }); await page.waitForFunction(() => (window as unknown as Window_).race.state.phase === "lobby");
    await context.close();
  }
  writeFileSync(`${out}/numbers.json`, `${JSON.stringify(numbers, null, 1)}\n`);
  console.log(`Pictures in ${out}, in ${Math.round((Date.now() - began) / 1000)} seconds`);
} finally { clearTimeout(late); await close(); }
