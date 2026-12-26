import { existsSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";

/** Every folder in games/ with an index.html is a page with the same name. */
const games = readdirSync("games").filter((id) => existsSync(`games/${id}/index.html`));

export default defineConfig({
  build: { chunkSizeWarningLimit: 1500, rolldownOptions: { input: ["index.html", ...games.map((id) => `games/${id}/index.html`)] } },
  plugins: [{
    name: "game-pages",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [, id, rest] = /^\/([^/?]+)\/?(\?.*)?$/.exec(req.url ?? "") ?? [];
        if (id && games.includes(id)) req.url = `/games/${id}/index.html${rest ?? ""}`;
        next();
      });
    },
  }],
});
