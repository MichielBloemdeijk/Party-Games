# Party

A row of short games out of the whole collection, with one winner. This is what Party in the main menu opens.

## Playing

1. **Vote.** Three games, and the ones that were played least come first. Every vote is a ticket for the wheel: more votes make a better chance, and nothing is certain.
2. **A law.** From the second round on, whoever is last chooses one of three laws, which changes the next round for everybody.
3. **Play.** The round runs on top of this page, with everybody in it. Bots play along. It says what is at stake for you: whom you can pass, or who is right behind you. The start waits until everybody is ready, for a few seconds at most.
4. **Points.** 10, 8, 6, 5, 4, 3, 2 and 1. The points fly to your pillar, the winner of the round last, and then everybody walks to their new place. You see how far you are behind the next one. The last round counts double.

After the last round the first three are on the stage. The host can start another party right away.

Everything is a tap or a click. On a keyboard, 1 to 3 vote and Esc opens the menu. `/party?watch` shows the stage on a big screen.

- **Late?** You take over from the bot with the fewest points. Without bots you start with as many points as the last one has.
- **Gone for a moment?** Your points stay, and you go on where you were.
- **Which games:** all, only the short ones, or only the long ones. With all, there is a long one to vote for in every third round.

## Where things are

The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `sim.ts` | The stages of a round, votes, the law and points. It asks for rounds with `core/shared/trip.ts` |
| `client/stage.ts` | The platform in space with everybody on a pillar |
| `client/main.ts` | The cards, the wheel, the points that fly and the names. In the look of [the screen kit](../../docs/screen.md) |

A game takes part by itself as soon as its `game.json` has `rounds`. Points, seconds and how many games there are to choose from are settings in the console (T).
