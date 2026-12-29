# Testing the balance

`npm run arena crumble` plays 4000 matches with the real rules, without a screen, on most processor cores. That is about 20 hours of play in a few minutes. Every bot gets a random class, skill and style, so a class can't look strong because good bots happened to play it. The report shows how often each class wins, also per skill, style and level, and gives a verdict. "Unsure" means that it takes more matches to tell.

| Command | What it does |
|---|---|
| `npm run arena crumble` | Tests the settings that you saved in the console. Add `built-in` for the original ones |
| `npm run arena crumble weapons.blaster.knock=1.2` | Plays the same matches with and without a change, and shows the difference. Nothing is saved |
| `npm run arena crumble 10000 duels` | More matches, and every class against every other one |
| `npm run arena crumble mode=korace level=garden players=6` | Only this mode, level and number of players |
| `npm run arena` | Everything you can add |

It measures how well bots use a class, and all bots of a game share the same tactics. Trust big differences, and let people decide about small ones. Do not run it during a match on the same PC, because it needs most of the processor.

**Long runs** say every 15 seconds how far they are and how long it still takes. They show the results so far after half a minute, then up to every two minutes, and once more when you stop them with Ctrl+C. With a change in the command, that is the comparison so far. Every match is kept in the temporary folder of the PC for a week. So you can stop a run whenever you need the computer, and the same command goes on from there. After a change to the game or the settings it starts again. Runs give way to other programs, and `threads=4` leaves more cores free. `npm run playthrough` and the training of Splat and Flare work like this too. A script of your own gets all this from `longRun` in `core/arena/progress.ts`.

**Before and after.** With a change in the command, both runs play the same matches with the same luck, and the report compares them match by match. In Crumble and Splat, seeing a change takes two to four times fewer matches that way than with two separate reports. "None seen" means that the change is smaller than its margin: play more matches, or accept that it hardly matters.

**Your own scripts.** Simulated matches run without the bookkeeping that sends changes to players. They end exactly the same, but much sooner. `npm run arena` does this by itself. For a script of your own that plays matches, load it first, and its workers get it too:

`node --import ./core/arena/plain.ts my-script.ts`

In such a script, players and other things from the state are plain objects, so `{ ...player }` copies its values. Normally that copies nothing, and you need `player.x` and so on. Never use it for something that people connect to.

A game takes part with a file `arena.ts`, which says what can differ between bots and plays one match. The rest is in `core/arena/`. See [`games/crumble/arena.ts`](../games/crumble/arena.ts) and [`games/splat/arena.ts`](../games/splat/arena.ts) for examples.

Flare can also rate and train its bots, see [Training the bots](../games/flare/README.md#training-the-bots).
