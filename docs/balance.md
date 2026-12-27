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

A game takes part with a file `arena.ts`, which says what can differ between bots and plays one match. The rest is in `core/arena/`. See [`games/crumble/arena.ts`](../games/crumble/arena.ts) and [`games/splat/arena.ts`](../games/splat/arena.ts) for examples.

Flare can also rate and train its bots, see [Training the bots](../games/flare/README.md#training-the-bots).
