// npm run phone:build  → dist-phone, a website without a server behind it. See phone/README.md.
import { existsSync, readFileSync, readdirSync, writeFileSync, cpSync, rmSync, mkdirSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { build } from "esbuild";

const out = process.env.OUT ?? "dist-phone", here = import.meta.dirname, at = (f) => join(here, "stand-ins", f);
if (!process.env.KEEP_PAGES || !existsSync("dist/index.html")) execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--logLevel", "warn"], { stdio: "inherit" });
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
cpSync("dist", out, { recursive: true });
// The first page is the one around the games. The normal menu is inside it.
renameSync(`${out}/index.html`, `${out}/menu.html`);

// The ship saves its journeys in files of its own, so it needs some work first.
const NOT_YET = ["ship"];
// The recap of tonight and the rivals ask the database of the server, and the books of the phones have no answer to that yet. Logging in with a name and a PIN needs a server too.
const HIDDEN = "<style>.night-button, .sign-in, .account, .tabs:has(+ .filters) > :nth-child(4) { display: none !important; }</style>";
const games = readdirSync("games").filter((g) => existsSync(`games/${g}/game.ts`) && !NOT_YET.includes(g)).sort();
const info = Object.fromEntries(games.map((g) => [g, JSON.parse(readFileSync(`games/${g}/game.json`, "utf8"))]));
const own = {
  "phone:games": `export const LOAD = {${games.map((g) => `${JSON.stringify(g)}: async () => ({ def: (await import(${JSON.stringify(resolve(`games/${g}/game.ts`))})).default, ${["achievements", "stats"].map((f) => `${f}: ${existsSync(`games/${g}/${f}.ts`) ? `(await import(${JSON.stringify(resolve(`games/${g}/${f}.ts`))})).default` : "undefined"}`).join(", ")} })`).join(",\n")}};`,
  // The same as core/server/games.ts, which looks in the folders.
  "phone:list": `export const ROOT = "/", allGames = ${JSON.stringify(games)}, openGames = ${JSON.stringify(games.filter((g) => !info[g].hidden))}, rounds = ${JSON.stringify(Object.fromEntries(games.map((g) => [g, (!info[g].hidden && info[g].rounds) || {}])))}, tables = ${JSON.stringify(Object.fromEntries(games.flatMap((g) => Object.keys(info[g].tables ?? {}).map((t) => [`${g}-${t}`, g]))))}; const collections = ${JSON.stringify(Object.fromEntries(games.filter((g) => info[g].collection).map((g) => [g, Object.keys(info[g].rounds ?? {})])))}; export const gameKey = (id, mode) => (collections[id]?.includes(mode) ? id + "/" + mode : id); export const pick = (ids) => ids.length ? ids : allGames;`,
};
const none = { http: "export const createServer = () => { throw new Error('no server here'); }; export default { createServer };", https: "export default {};", os: "export const hostname = () => 'phone', cpus = () => [], networkInterfaces = () => ({}); export default { hostname, cpus, networkInterfaces };", url: "export const URL = globalThis.URL; export default { URL };", ws: "export default class {}; export class WebSocketServer {}", express: "export default () => { throw new Error('no server here'); };", async_hooks: "export class AsyncLocalStorage { run(_s, f, ...a) { return f(...a); } getStore() {} }", "fs/promises": "export default {};", child_process: "export default {};", net: "export default {};", cluster: "export default {};" };
const swap = { name: "swap", setup(b) {
  b.onResolve({ filter: /^phone:/ }, (a) => ({ path: a.path, namespace: "own" }));
  b.onLoad({ filter: /.*/, namespace: "own" }, (a) => ({ contents: own[a.path], loader: "js", resolveDir: process.cwd() }));
  b.onResolve({ filter: /\/games\.ts$/ }, (a) => (/core\/server\//.test(`${a.importer} ${a.path}`.replaceAll("\\", "/")) ? { path: "phone:list", namespace: "own" } : undefined));
  b.onResolve({ filter: /\/address\.ts$/ }, (a) => (a.importer.replaceAll("\\", "/").includes("core/server/") ? { path: at("address.ts") } : undefined));
  b.onResolve({ filter: /^(node:)?(fs|crypto)$/ }, (a) => ({ path: at(`${a.path.replace("node:", "")}.ts`) }));
  b.onResolve({ filter: /^(node:)?path$/ }, () => ({ path: resolve("node_modules/path-browserify/index.js") }));
  b.onResolve({ filter: /^(node:)?events$/ }, () => ({ path: resolve("node_modules/events/events.js") }));
  // Only for servers with several processes.
  b.onResolve({ filter: /^(@pm2\/io|ioredis|@colyseus\/redis-(driver|presence)|@colyseus\/(ws|uwebsockets|bun-websockets|h3)-transport|@colyseus\/playground|@colyseus\/monitor)$/ }, (a) => ({ path: a.path, namespace: "gone" }));
  b.onLoad({ filter: /.*/, namespace: "gone" }, () => ({ contents: "module.exports = {};", loader: "js" }));
  b.onResolve({ filter: /^(node:)?[a-z_/]+$/ }, (a) => { const n = a.path.replace("node:", ""); return n in none ? { path: n, namespace: "none" } : undefined; });
  b.onLoad({ filter: /.*/, namespace: "none" }, (a) => ({ contents: none[a.path], loader: "js" }));
} };
const shared = { bundle: true, minify: !process.env.PLAIN, platform: "browser", target: "es2022", logLevel: "warning" };
await Promise.all([
  build({ ...shared, entryPoints: { host: "phone/host.ts" }, outdir: `${out}/phone`, format: "esm", splitting: true, keepNames: true, banner: { js: readFileSync(at("names.js"), "utf8") }, plugins: [swap] }),
  build({ ...shared, entryPoints: { net: "phone/net.ts" }, outdir: `${out}/phone`, format: "iife" }),
  build({ ...shared, entryPoints: { shell: "phone/shell.ts" }, outdir: `${out}/phone`, format: "iife", external: ["/fonts/*", "*.woff2"] }),
]);
cpSync("phone/shell.html", `${out}/index.html`);
cpSync("phone/manifest.webmanifest", `${out}/manifest.webmanifest`); mkdirSync(`${out}/icons`); for (const n of [180, 192, 512]) cpSync(`phone/icons/${n}.png`, `${out}/icons/${n}.png`);
// See phone/safe.ts.
const safe = (t) => t.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(,[^()]*)?\)/g, (all, side) => `var(--safe-${side},${all})`);
for (const f of readdirSync(`${out}/assets`).filter((f) => /\.(css|js)$/.test(f))) { const t = readFileSync(`${out}/assets/${f}`, "utf8"), n = safe(t); if (n !== t) writeFileSync(`${out}/assets/${f}`, n); }
// What nearly every game needs. Phones get it while people wait for the first one.
const uses = new Map();
for (const g of games) for (const [, src] of readFileSync(`${out}/games/${g}/index.html`, "utf8").matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)) uses.set(src, (uses.get(src) ?? 0) + 1);
const warm = [...[...uses].filter(([, n]) => n > games.length / 2).map(([src]) => src), ...["knight", "barbarian", "mage", "rogue", "ship"].map((m) => `/models/${m}.glb`)];
for (const f of ["index.html", "menu.html", ...readdirSync(`${out}/games`).map((g) => `games/${g}/index.html`)]) {
  const html = readFileSync(`${out}/${f}`, "utf8");
  if (!html.includes("<head>")) throw new Error(`No head in ${f}`);
  let page = f === "index.html" ? html : safe(html);
  // The flight that people see while a page loads is not for a page inside another one. In the page around the games it is, and a phone may need longer.
  if (f !== "index.html") for (const [a, b] of [["if (window !== parent ||", "if ((window !== parent && !parent.document.getElementById(\"games\")) ||"], ['classList.add("up"), 11000)', 'classList.add("up"), 45000)']]) {
    if (!page.includes(a)) throw new Error(`The flight in ${f} is not what it was: ${a}`);
    page = page.replace(a, () => b);
  }
  writeFileSync(`${out}/${f}`, page.replace("<head>", `<head><script src="/phone/net.js"></script>${f === "index.html" ? `<script>window.partyWarm=${JSON.stringify(warm)}</script>` : HIDDEN}`));
}
console.log(`  ${out} is ready: ${games.join(", ")}`);
