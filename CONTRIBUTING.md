# Contributing

Everybody is welcome to fix things, add content, or add a whole new game. [How it works](docs/how-it-works.md) explains what is where.

## Setting up

Follow [Work on it](README.md#work-on-it) in the README: five commands, and the games run. If you don't have write access, press Fork on GitHub first and clone your fork instead.

`npm run setup` puts the right version of Node inside the project, so the one on your PC can be older (20 or newer).

## Making a change

1. Start from the latest version: `git switch main`, then `git pull`. Run `npm install` too if `package.json` changed.
2. Make a branch: `git switch -c my-change`.
3. Make the change, and try it in the browser, also as a phone: press F12 and then Ctrl+Shift+M in Chrome or Edge.
4. Check it: `npm run typecheck` and `npm test`. This plays the rules, joins with ten people over the network, and opens every game in your Edge or Chrome, with pictures in `test-results/`.
5. Commit, then `git push -u origin my-change`, and open a pull request on GitHub. Say what changes for players. A screenshot helps for anything you can see.

GitHub does not run the checks, so say in the pull request that they passed on your computer. Whoever merges it runs them again.

**Not sure what to do?** See [what is planned](README.md#planned), or tune something small with the console (T) first. For something big, open an issue before you start, so nobody does the same work twice.

## Working together

- **One person or agent per game, or per part of the core.** Games can't touch each other, so this gives the fewest conflicts.
- **One branch and one folder per task.** `git worktree add ../party-flare -b my-change` makes a second folder. Run `npm install` and `npm run setup` there. Every `npm run dev` takes its own port.
- **Small pull requests**, with changes to `core/` separate from changes to a game. Agree on changes to `core/` first, because everybody uses it, and try every game afterwards.
- **Rules first, then the screen.** Rules can be tested and tuned with bots in seconds, long before there is anything to see.
- **Let the feature shape the core.** Move something to `core/` when a second game needs it, not before.
- **Test as several people:** open `/crumble?as=ann` and `/crumble?as=bob`. Every `?as=` name is its own player.

## Look and sound

Keep the art styles consistent, and similar between the games where possible, so that they feel like one collection. A game may have its own mood, like the space of Flare, but should clearly belong with the others.

- **Start from what is shared:** the characters and guns in `core/client/models.ts`, the way to make models in `art/models`, the colours and menus in `core/client/style.css`, the light, nature, surfaces and effects of [the graphics kit](docs/graphics.md), and the sounds in `core/client/audio.ts`.
- **Match what is there:** simple low-poly shapes, clear colours, and chunky, readable animations. No realistic textures next to cartoon characters.
- **Pictures of the games look like the front of a box:** the game itself behind, and two or three heroes large in front. `npm run covers` makes them all again, for example after the graphics changed. It also makes the small pictures of every round and place (`rounds/<mode>.jpg` and `places/<level>.jpg` in the folder of the game) that people choose from in the lobby.
- **The same thing looks and sounds the same everywhere:** player colours, buttons, a hit, a win.
- **Keep it as loud as the other games:** pass `near` = 1 for what you do or what happens to you, and 0.6 or less for others, because `play` makes others softer when it is busy. Use `play("ko")` when you knock somebody out and `play("down")` when it is you. Do not make an `AudioContext` of your own: `speaker()` gives you the shared one, with the volume and the silence behind another tab.
- **Compare before you share:** put a screenshot of your change next to the other games.

## Adding something to a game

- **Weapon, class, skin, level, obstacle or mode:** press Duplicate in the console (T), or add an entry to `library.ts`.
- **New setting:** add a field to `spec.ts` and read it where it matters. The console control, syncing, limits and saving come for free. Does changing it make nothing easier, or does "half to double" not fit? Then give it a rule for the leaderboards with `fair`.
- **Achievement:** add a few lines to `achievements.ts` of the game, see [how it works](docs/how-it-works.md#achievements). Rather something funny than "win 10 matches", and nothing that makes people spoil the game for others.
- **Something for the leaderboards to count:** add a line to `stats.ts` of the game, see [how it works](docs/how-it-works.md#leaderboards). It only counts matches from then on.
- **New behaviour** (homing shots, teleport, capture zones): add a setting for it in `spec.ts`, then its code in `sim.ts` or `move.ts`.

## Good to know

- **Console edits stay on your PC**, in `saves/`, which Git ignores. To share a setting with everybody, put it in the `library.ts` of that game.
- **The reference matches guard the rules.** If a test says that a game no longer plays its reference match the same way, and you meant to change that, run `npm run record` and commit the result. Do the same after a merge conflict in a `reference.json`.
- **Game rules have no graphics or networking**, so they can be tested. Add a test in the `tests/` of the game when you change them.
- **Only add art, sounds and fonts that may be shared**, and keep their license file next to them.
- **`npm install` warns about vulnerabilities.** They are in parts of Colyseus that the games do not use directly. Don't run `npm audit fix --force`, because it replaces parts of Colyseus with an older version that does not match the rest.

## Adding a game

Make a folder in `games/`. Its name becomes the address of the page and the name of the room. The server, the main menu and the build find it by themselves, so nothing else needs to change. Lobby, hosting, bots, console, saving and networking come from the core.

Look at `games/splat/` (real-time, 3D) or `games/flare/` (turn-based) for examples. A game needs:

1. `game.json` with its name and description, and a picture called `cover.jpg`. Add the game to `scripts/covers/recipes.ts` and run `npm run covers <folder>` to make one like the others. With `"hidden": true` a game stays out of the menu, Party and War, while its page keeps working. Use that for a game that is not ready.
2. `spec.ts` (settings), `library.ts` (built-in content), `schema.ts` (what is synced) and `sim.ts` (rules).
3. `game.ts`, which hands those to the server with `defineGame`.
4. `index.html` and `client/main.ts` for the page. `Session.join("<folder>")` connects it, and `Help` in `core/client/help.ts` explains the game to whoever opens it for the first time. Everything must also work by touch, on an Android phone held sideways or upright: see `client/touch.ts` in Crumble for thumb controls, or Flare for tapping.
5. `port.ts` with the reference match. `npm run record <folder>` records it.
6. `tests/`, and a `README.md` with the controls and what is special about it. Add the game to the table in the main README.
7. If you like, `arena.ts`, so that `npm run arena <folder>` can [test the balance](docs/balance.md).

The shared tests then check your game by themselves: twelve people fit in every level, a match ends with a result, and the page opens and starts without errors, also on a phone, where no buttons may cover each other or stick out of the screen.

Making a version of a game in another engine? See [docs/porting.md](docs/porting.md).
