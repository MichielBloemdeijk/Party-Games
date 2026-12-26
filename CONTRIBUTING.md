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

Then open the address it shows, usually http://localhost:5173. The page updates when you change code. `npm run dev flare` runs only Flare. If you don't have write access, press Fork on GitHub first and clone your fork instead.

On Windows, the `Start ....bat` files play the finished build. On Mac and Linux, use `npm start` and open the address it shows.

## Making a change

1. Start from the latest version: `git switch main`, then `git pull`.
2. Make a branch: `git switch -c my-change`.
3. Make the change, and try it in the browser.
4. Check it: `npm run typecheck` and `npm test`. The tests also open every game in your Edge or Chrome, and put pictures in `test-results/`.
5. Commit, then `git push -u origin my-change`, and open a pull request on GitHub. Say what changes for players. A screenshot helps for anything you can see.

GitHub does not run these checks, so say in the pull request that they passed on your computer. Whoever merges it runs them again. Small pull requests are easier to review than big ones.

## Good to know

- **Console edits stay on your PC.** What you change in the in-game console (T) is saved in `saves/`, which Git ignores. To share a setting with everybody, put it in the `library.ts` of that game.
- **Stay in one place.** A change to one game belongs in its folder in `games/`, and then can't break the others. `core/` is used by all of them: keep those changes small and separate, and try every game afterwards.
- **Working on several things at once?** Give each its own copy with `git worktree add ../party-flare -b my-change` and run `npm install` and `npm run setup` there. Every `npm run dev` takes its own port.
- **The reference matches guard the rules.** If a test says that a game no longer plays its reference match the same way, and you meant to change that, run `npm run record` and commit the result. Do the same after a merge conflict in a `reference.json`.
- **Game rules have no graphics or networking.** They live in each game's `sim.ts`, so they can be tested. Add a test in the `tests/` of the game when you change them.
- **Only add art, sounds and fonts that may be shared**, and keep their license file next to them.

## Adding a game

Make a folder in `games/`. Its name becomes the address of the page and the name of the room. The server, the first page and the build find it by themselves, so nothing else needs to change. Lobby, hosting, bots, console, saving and networking come from the core.

Look at `games/splat/` (real-time, 3D) or `games/flare/` (turn-based) for examples. A game needs:

1. `game.json` with its name and description, and a picture called `cover.jpg`.
2. `spec.ts` (settings), `library.ts` (built-in content), `schema.ts` (what is synced) and `sim.ts` (rules).
3. `game.ts`, which hands those to the server with `defineGame`.
4. `index.html` and `client/main.ts` for the page. `Session.join("<folder>")` connects it.
5. `port.ts` with the reference match. `npm run record <folder>` records it.
6. `tests/`, and a section in the README.
7. If you like, `arena.ts`, so that `npm run arena <folder>` can [test the balance](README.md#testing-the-balance).

The shared tests then check your game by themselves: twelve people fit in every level, a match ends with a result, and the page opens and starts without errors.

Making a version of a game in another engine? See [docs/porting.md](docs/porting.md).
