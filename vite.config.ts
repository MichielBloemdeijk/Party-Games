import { existsSync, readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";

/** Every folder in games/ with an index.html is a page with the same name. */
const games = readdirSync("games").filter((id) => existsSync(`games/${id}/index.html`));
/** Other pages of a game, which open on top of it. They stay at the address of their file. */
const pages = (id: string) => readdirSync(`games/${id}`).filter((f) => f.endsWith(".html") && f !== "index.html").map((f) => `games/${id}/${f}`);
/** `npm run restart flare` only builds Flare. */
const only = process.env.GAMES;

/** The flight between two screens has to be there before anything else has loaded, so it is inside every page. See core/client/flight.js. */
const inside = (file: string, type: string) => `data:${type};base64,${readFileSync(file).toString("base64")}`;
function flight(): string {
  const at = "core/client/flight", art = Object.fromEntries(["sky", "home", "rock", "ship"].map((n) => [n, inside(`${at}/${n}.webp`, "image/webp")]));
  return `<style>${readFileSync(`${at}.css`, "utf8").replace("PARTY-FONT", inside("public/fonts/party.woff2", "font/woff2"))}</style><script>window.flightArt=${JSON.stringify(art)};${readFileSync(`${at}.js`, "utf8")}</script>`;
}

export default defineConfig({
  build: { chunkSizeWarningLimit: 1500, rolldownOptions: { input: only ? [`games/${only}/index.html`, ...pages(only)] : ["index.html", ...games.map((id) => `games/${id}/index.html`), ...games.flatMap(pages)] } },
  // Otherwise Vite finds some of these late, and then reloads every page that is open.
  optimizeDeps: { include: ["three", "@colyseus/sdk", ...["environments/RoomEnvironment", "geometries/RoundedBoxGeometry", "geometries/TeapotGeometry", "loaders/GLTFLoader", "utils/BufferGeometryUtils", "utils/SkeletonUtils"].map((f) => `three/examples/jsm/${f}.js`)] },
  plugins: [{
    name: "game-pages",
    transformIndexHtml: { order: "post", handler: (html, page) => (/^(games\/[^/]+\/)?index\.html$/.test(page.filename.replaceAll("\\", "/").replace(`${process.cwd().replaceAll("\\", "/")}/`, "")) ? html.replace("<head>", () => `<head>${flight()}`) : html) },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [, id, rest] = /^\/([^/?]+)\/?(\?.*)?$/.exec(req.url ?? "") ?? [];
        if (id && games.includes(id)) req.url = `/games/${id}/index.html${rest ?? ""}`;
        next();
      });
    },
  }],
});
