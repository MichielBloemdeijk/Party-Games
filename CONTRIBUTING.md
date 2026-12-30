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
- **Keep it as loud as the other games:** pass `near` = 1 for what you do or what happens to you, and 0.6 or less for others, because `play` makes others softer when it is busy. Use `play("ko")` when you knock somebody out and `play("down")` when it is you. Do not make an `AudioContext` of your own: `speaker()` gives you the shared one, with the volume and the silence behind another tab. Ask for `speaker(0, "music")` for music, so that it follows the Music slider of each player. Everything else follows Effects.
- **Give a game its own sound.** Keep short [cues](core/client/cue.ts) in the client of the game. Pass a reusable cue object to `effect` in [audio.ts](core/client/audio.ts) for a single cached sound with several layers. Call `prepareEffects` for frequent cues during loading. For your own waveforms use `makeSounds`, then `playSound`. Set the fourth argument to zero for notes that must stay in key.
- **Vibrate only for players.** Use [buzz](core/client/feel.ts) for a pulse or pattern. It skips TV, hidden tabs and frames still waiting for a first tap.
- **Compare before you share:** put a screenshot of your change next to the other games.

## Adding something to a game

- **Weapon, class, skin, level, obstacle or mode:** press Duplicate in the console (T), or add an entry to `library.ts`.
- **New setting:** add a field to `spec.ts` and read it where it matters. The console control, search, syncing, limits and saving come for free. The slider offers about a dozen round values around the normal one (`core/shared/steps.ts`). When all numbers of a setting are whole, so is everything it offers. Use `fine` instead of `num` when 1.5 makes sense too, such as for a speed, and `every(60, num(...))` for steps of your own. Does changing it make nothing easier, or does "half to double" not fit? Then give it a rule for the leaderboards with `fair`.
- **Achievement:** add a few lines to `achievements.ts` of the game, see [how it works](docs/how-it-works.md#achievements). Rather something funny than "win 10 matches", and nothing that makes people spoil the game for others.
- **Something for the leaderboards to count:** add a line to `stats.ts` of the game, see [how it works](docs/how-it-works.md#leaderboards). It only counts matches from then on.
- **New behaviour** (homing shots, teleport, capture zones): add a setting for it in `spec.ts`, then its code in `sim.ts` or `move.ts`.

## Good to know

- **Console edits stay on your PC**, in `saves/`, which Git ignores. To share a setting with everybody, put it in the `library.ts` of that game.
- **The reference matches guard the rules.** If a test says that a game no longer plays its reference match the same way, and you meant to change that, run `npm run record` and commit the result. Do the same after a merge conflict in a `reference.json`.
- **Game rules have no graphics or networking**, so they can be tested. Add a test in the `tests/` of the game when you change them.
- **Tests come in three groups**, see `vitest.config.ts`. `rules` plays the rules without a network, and goes first because most mistakes show there. `real` does the same with the real network library, and `live` has servers and browsers. Run one with `npx vitest run --project rules`. A new test is in `rules` by itself. Does it need a server, a browser or the clock? Add it to the list `live`.
- **Keep tests quick.** Wait for what has to happen (`expect.poll`, `vi.waitFor`) and not for a number of seconds, because a busy computer is slower. Start servers and browsers with `openSite` and `testBrowser` from `scripts/site.ts`. Play no more matches than it takes to see that something is wrong.
- **Only add art, sounds and fonts that may be shared**, and keep their license file next to them.
- **`npm install` warns about vulnerabilities.** They are in parts of Colyseus that the games do not use directly. Don't run `npm audit fix --force`, because it replaces parts of Colyseus with an older version that does not match the rest.

## Adding a game

Make a folder in `games/`. Its name becomes the address of the page and the name of the room. The server, the main menu and the build find it by themselves, so nothing else needs to change. Lobby, hosting, bots, console, saving and networking come from the core.

Look at `games/splat/` (real-time, 3D) or `games/flare/` (turn-based) for examples. A game needs:

1. `game.json` with its name and description, and a picture called `cover.jpg`. Add the game to `scripts/covers/recipes.ts` and run `npm run covers <folder>` to make one like the others. With `"hidden": true` a game stays out of the menu, Party and War, while its page keeps working. Use that for a game that is not ready. With `"collection": true` every round stands in the menu under Minigames, with its own picture from `rounds/`. `families` makes [one card of modes that belong together](docs/how-it-works.md#the-lobby).
2. `spec.ts` (settings), `library.ts` (built-in content), `schema.ts` (what is synced) and `sim.ts` (rules).
3. `game.ts`, which hands those to the server with `defineGame`.
4. `index.html` and `client/main.ts` for the page. `Session.join("<folder>")` connects it, and `Help` in `core/client/help.ts` explains the game to whoever opens it for the first time. Everything must also work by touch, on an Android phone held sideways or upright: see `client/touch.ts` in Crumble for thumb controls, or Flare for tapping.
5. `port.ts` with the reference match. `npm run record <folder>` records it.
6. `tests/`, and a `README.md` with the controls and what is special about it. Add the game to the table in the main README.
7. A practice, see [Practice](#practice).
8. If you like, `arena.ts`, so that `npm run arena <folder>` can [test the balance](docs/balance.md).

The shared tests then check your game by themselves: twelve people fit in every level, a match ends with a result, and the page opens and starts without errors, also on a phone, where no buttons may cover each other or stick out of the screen.

## Teams

Every lobby has the same choice of teams, so don't make one of your own. Give a mode `teams`, and `maxTeams` when it also works with more. See [Teams](docs/how-it-works.md#teams).

## Practice

Before every match everybody can try the game in a small window. It is the only thing between the lobby and 3, 2, 1, and it is the same in every game, so don't add a screen of your own. The core does everything around it: how long it takes, the window, the clock, the ready button, what is at stake, the laws, and the step to the match. When everybody knows the game it is over after 15 seconds, or as soon as they are all ready. A game that holds the mouse must ignore that it is gone while `mouseLent()` from `core/client/mouse.ts` is true. Your game only gives the small part that people play. `games/splat/practice.ts` is a complete example, and `games/minigames/practice.ts` has one for each minigame.

**What to add**

1. In `spec.ts`: `practice: practiceField(60)` in `world`. That is how long it may take: 40 seconds for a minigame, 60 for a big game.
2. In `game.ts`: `practice: { kind, seconds }`. `kind` gives a name to what people learn. Modes that play the same get the same name, so nobody has to do it twice. An empty name means no practice. The mode needs a `countdown` above 0, because practice is in front of it.
3. `practice.ts`, without graphics: `lessonOf(live, content, me, show)` gives a `Lesson` (`core/shared/practice.ts`) with three functions.
   - `start` makes a new simulation with a copy of the settings and its own `rngFrom`. Put yourself, three easy bots and the first target in place here.
   - `over` says when to begin again, for example half a second after you fell.
   - `got` says whether you did the one thing. Then "You got it!" appears.
4. In the page, `client/main.ts`:
   - `const practice = new Practice(() => lessonOf(...), () => { /* clean up */ })`.
   - Every frame: `lesson = practice.update()`. As long as there is a lesson, draw `lesson.sim` instead of the match, with everybody at `practice.at(id, p)`.
   - Every step: give the input to `practice.step(command, 1 / TICK_RATE)`, and send the match an input that does nothing.
   - Ignore the effects of the match while there is a lesson.
5. On the card for the screen (`Card` in `core/client/game-bits.ts`): `goal` and `tip`. The start of the match shows the same `goal`, so write them once. Give every button its `how` during practice too.

**What makes it good**

- **One thing.** Choose what the game is really about, and nothing else. The first target is in reach within three seconds, in the middle of the picture, and nothing stands in front of it.
- **Look first.** For `LOOK` seconds nobody comes for you, and the others stand still.
- **On purpose.** `got` is only true when you did it yourself. Somebody who does nothing for 40 seconds must never get it.
- **Then keep playing.** After "You got it!" the game goes on, and it may become a little harder.
- **In the same place.** Use the level of the match, so nothing has to be built again. If you leave something behind, such as paint, clean it up at the end.
- **It fits.** The page is the window, so `innerWidth` and the camera are right by themselves. For a mouse or finger use `pointed(e)` from `core/client/frame.ts`, never `e.clientX` alone. Styles for only the window start with `html.framed`.

**Test it** like `games/splat/tests/practice.test.ts`: whoever does it gets it soon, whoever does nothing never does, everybody waits first, and the match itself stays the same. Choose **Always** in the window **Practice** (next to the leaderboards) to see it every time, or press **Again** there for one game.

Making a version of a game in another engine? See [docs/porting.md](docs/porting.md).
