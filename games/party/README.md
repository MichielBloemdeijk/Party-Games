# Party

A row of short games out of the whole collection, with one winner. This is what Party in the main menu opens.

## Playing

1. **Vote.** Three games, and the ones that were played least come first. Tap a card to put your ticket on it. Change your mind before the timer runs out by tapping another. Each game gets a slice of the wheel as big as its share of the tickets. If nobody votes, each game has an equal chance. Once most people have voted, the others have four seconds left. The game already loads while the wheel turns.
2. **A law.** From the second round on, whoever is last chooses one of three laws, which changes the next round for everybody. Games marked **No law** are exempt.
3. **Play.** The round runs on top of this page, with everybody in it. Bots play along. It says what is at stake for you: whom you can pass, or who is right behind you. The start waits until everybody is ready, for a few seconds at most, and no longer than seven once most people are.
4. **Points.** 10, 8, 6, 5, 4, 3, 2 and 1. People with as many points have the same place, also at the top: then nobody has the crown alone. People who share a place share its points, and a player who scored nothing in a points game gets neither points nor a win. The points fly to your pillar, the winner of the round last, and then everybody walks to their new place. The higher you stand, the better you do. A new leader gets a moment of their own, next to whoever they passed. You see how far you are behind the next one. The last round counts double. Press Go on to skip the rest: once most people have, it goes on after four seconds.

**Coming back.** Whoever is last gets double points in the next round. With 6 or 7 people it is one and a half times, and with fewer nothing, because then coming back is easy enough. The bonus also applies in the final. For example, in a party of eight, last place can earn 40 points for winning the final alone. The announcement shows this combined prize, and at the points a golden stamp turns the normal points into the bonus. In simulated parties of eight it brings whoever is last halfway into the first three in about one of seven, and the best player still wins most of them.

After the last round the lights go off for the prizes: third, second, and then the winner with the cup and fireworks. Tap to go faster. Ties on points go to whoever won more games, then to whoever placed higher in the last round. Luck breaks an exact tie. The prizes say which of these it was. Then you see everybody, and the host can start another party right away.

Tap the camera beside the final standings for the [night recap](../../docs/how-it-works.md#night-recap) and a group photo of everyone who played this evening.

Tap the menu button between rounds to open the menu. The host can choose **Start over** for a fresh vote and zero points for everybody. On a keyboard, 1 to 3 vote and Esc opens the menu. `/party?watch` shows the stage on a big screen.

- **Late?** You take over from the bot with the fewest points. If a game is already underway, the bot finishes it for you and you get its points. Without bots you start with as many points as the last one has.
- **Gone for a moment?** Your points stay until the prizes start. Come back before then to keep your place in the final standings.
- **How long:** a Quick party has 4 rounds (about 15 minutes), a Full party 8 (about 30), and an All-night party 20 (about 70). The choice in the lobby says so too.
- **Which games:** all, only the short ones, or only the long ones. With all, there is a long one to vote for in every third round.

## Where things are

The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `sim.ts` | The stages of a round, votes, the law and points. It asks for rounds with `core/shared/trip.ts` |
| `client/stage.ts` | The platform in space with everybody on a pillar |
| `client/wheel.ts` | Shows the tickets and spins to the game the server drew |
| `client/prizes.ts` | The prizes at the end, one by one |
| `client/main.ts` | The cards, the points that fly and the names. In the look of [the screen kit](../../docs/screen.md) |

A game takes part by itself as soon as its `game.json` has `rounds`. Points, seconds and how many games there are to choose from are settings in the console (T). Cheers and Scrapyard stay out of the default draw because camping can still pay off. Both can be played directly. The `skip` setting keeps any exclusions you have saved.

The line and the picture on a card come from `about` in `game.json` and from `rounds/<mode>.jpg` next to it. Without them the card shows those of the whole game. `npm run round-pictures` makes the pictures of the minigames again.
