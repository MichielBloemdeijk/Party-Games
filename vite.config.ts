import { defineConfig } from "vite";

/** The page where you pick a game, and one page per game. */
export default defineConfig({ build: { chunkSizeWarningLimit: 1500, rolldownOptions: { input: ["index.html", "crumble.html", "paintball.html", "flare.html"] } } });
