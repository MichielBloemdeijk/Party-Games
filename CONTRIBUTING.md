# Contributing

Everybody is welcome to fix things, add content, or add a whole new game. What is where is explained in the [README](README.md).

## Setting up

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) (a current version).

```
git clone https://github.com/MichielBloemdeijk/Party-Games.git
cd Party-Games
npm install
npm run setup
npm run dev
```

Then open http://localhost:5173. The page updates when you change code. If you don't have write access, press Fork on GitHub first and clone your fork instead.

On Windows, the `Start ....bat` files play the finished build. On Mac and Linux, use `npm start` and open the address it shows.

## Making a change

1. Start from the latest version: `git switch main`, then `git pull`.
2. Make a branch: `git switch -c my-change`.
3. Make the change, and try it in the browser.
4. Check it: `npm run typecheck` and `npm test`.
5. Commit, then `git push -u origin my-change`, and open a pull request on GitHub. Say what changes for players. A screenshot helps for anything you can see.

GitHub runs the same checks on every pull request. Small pull requests are easier to review than big ones.

## Good to know

- **Console edits stay on your PC.** What you change in the in-game console (T) is saved in `*.local.json`, which Git ignores. To share a setting with everybody, put it in the `library.ts` of that game.
- **`shared/`, `server/` and `client/` are used by several games.** After a change there, try the other games too.
- **Game rules have no graphics or networking.** They live in each game's `sim.ts`, so they can be tested. Add a test in `tests/` when you change them.
- **Only add art, sounds and fonts that may be shared**, and keep their license file next to them.

## Adding a game

A game gets its own folder, like `paint/` (real-time, 3D) and `flare/` (turn-based). Lobby, hosting, bots, console, saving and networking come from the shared core.

1. In the new folder: `spec.ts` (settings), `library.ts` (built-in content), `schema.ts` (what is synced), `sim.ts` (rules), and `client/` for the screen.
2. Add an HTML page for it in the main folder, like `paintball.html`.
3. Register it in:
   - `server/games.ts`: create its room
   - `server/app.ts` and `server/index.ts`: open the room when the server starts
   - `client/games.ts`: name, picture and description for the first page
   - `vite.config.ts` and `tsconfig.json`: the page and the folder
   - `.gitignore`: its `*.local.json` save file
4. Add tests in `tests/`, and a section in the README.
