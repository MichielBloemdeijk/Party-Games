# Party

A row of games from the whole collection, with one winner. Choose **Party** in the main menu. You vote for every round, or the host taps **Tournament** to choose the number of rounds, the teams and how the games are picked. Once somebody has opened a lobby, friends tap **Party** to join them there.

## Playing

1. **Vote.** Three games, and the ones that were played least come first. Tap a card to put your ticket on it. Change your mind before the timer runs out by tapping another. Bots play but don’t vote. If you leave before the wheel spins, your ticket comes out. The wheel shows who voted for each game and gives it a slice as big as its share of the tickets. If everyone agrees, that game wins. If nobody votes, each game has an equal chance. Once most people have voted, the others have four seconds left. The game already loads while the wheel turns.
2. **A law.** From the second round on, whoever is last chooses one of three laws, which changes the next round for everybody. Games marked **No law** are exempt.
3. **Play.** The round runs on top of this page, with everybody in it. Bots play along. It says what is at stake for you: whom you can pass, or who is right behind you. The start waits until everybody is ready, for a few seconds at most, and no longer than seven once most people are.
4. **Points.** 10, 8, 6, 5, 4, 3, 2 and 1. People with as many points have the same place, also at the top: then nobody has the crown alone. People who share a place share its points, and a player who scored nothing in a points game gets neither points nor a win. The points fly to your pillar, the winner of the round last, and then everybody walks to their new place. The higher you stand, the better you do. A new leader gets a moment of their own, next to whoever they passed. You see how far you are behind the next one. The last round counts double. Press Go on to skip the rest: once most people have, it goes on after four seconds.

**Coming back.** Whoever is last gets double points in the next round. With 6 or 7 people it is one and a half times, and with fewer nothing, because then coming back is easy enough. The bonus also applies in the final. For example, in a party of eight, last place can earn 40 points for winning the final alone. The announcement shows this combined prize, and at the points a golden stamp turns the normal points into the bonus. In simulated parties of eight it brings whoever is last halfway into the first three in about one of seven, and the best player still wins most of them.

After the last round the lights go off for the prizes: third, second, and then the winner with the cup and fireworks. Tap to go faster. Ties on points go to whoever won more games, then to whoever placed higher in the last round. Luck breaks an exact tie. The prizes say which of these it was. Then you see everybody, and the host can start another party right away.

Tap the camera beside the final standings for the [night recap](../../docs/how-it-works.md#night-recap) and a group photo of everyone who played this evening.

Tap the menu button between rounds to open the menu. The host can choose **Start over** for a fresh vote and zero points for everybody. On a keyboard, 1 to 3 vote and Esc opens the menu. `/party?watch` shows the stage on a big screen.

- **Late?** You take over from the bot with the fewest points. If a game is already underway, the bot finishes it for you and you get its points. Without bots you start with as many points as the last one has.
- **Gone for a moment?** Your points stay until the prizes start. Come back before then to keep your place in the final standings.
- **How long:** 4 rounds (about 15 minutes), 8 (about 30) or 20 (about 70). The host chooses that on the card in the lobby.
- **Which games:** all, only the short ones, or only the long ones. With all, there is a long one to vote for in every third round.

## Tournaments

In the Party lobby, the host can choose **Tournament**. Everyone sees the playlist as it takes shape. The screen at `/party?watch` follows along without taking a seat.

**Who picks the games?** The host chooses this first, and the server remembers it until it restarts.

- **Vote · 3 games:** before every round, everybody votes for one of three games.
- **Vote · All games:** everybody can vote for any game. A game only comes back once all others had their turn. There are 30 seconds to vote.
- **Host picks:** the host makes a playlist in advance, as described below.

With a vote, the host sets 1 to 40 rounds and whether to use all, only short or only long games. Every game starts with settings that suit it: Splat and Shootout take three minutes, Who Pressed STOP?! takes one, and with two teams a game uses its own team mode if it has one. After the wheel, the host has 8 seconds to tap **Change settings** and pick another mode, map or time limit, or **Play** to start at once. The others see that the host is choosing, and after 45 seconds the round starts anyway. Games without settings start right after the wheel. There are no vetoes or presets with a vote.

With **Host picks**:

1. **Games.** Search for a game or mode, or filter by length. Pick a mode, map and time limit where the game offers them. Tap **Add round**. Simple games go straight onto the list. Tap **Edit** to change one round or turn its law off. Use the arrows to move a game and × to remove it. On a phone, open **List** for the order. The playlist holds up to 40 rounds.
2. **Veto.** Everybody has one veto. It skips every copy of that game. Tap a different game to move your veto, or **Undo** to take it back. A person who leaves the lobby takes their veto with them. If all games are out, add a game or take back a veto.
3. **Teams.** Play solo or make two to six teams. The host can add bots, change each player’s team or tap **Balance** to divide everyone up again. Every team needs at least one player.
4. **Presets.** Give the playlist a name and tap **Save**. This server keeps up to twelve presets, including each round's settings and team assignments. Older presets use the original defaults. Players who join the lobby after you load a preset get their saved team. Vetoes belong to this lobby. An unavailable game, mode or map stays in the preset. The round is skipped until you can play it or edit it.
5. **Start tournament.** The games of a playlist play in order, without a vote or a wheel. From the second round on, the last player on the trailing team can choose a law in games that allow one. The final counts double when there is more than one game.

You can have **Splat** twice and play Capture the Flag on Dry Crossing for 90 seconds, then Gun Game on Main Street for a minute. Moving one round keeps its settings. Team modes keep your tournament sides when the team count matches and each team has a player. With more tournament teams than the mode has, whole teams share a side, so you still play with your own team. In every other case the game picks teams for that round.

Each game keeps its own rules. Your pillar shows your individual points. Teammates who finish together share the points for their places. In a two against two, the winners share first and second. If all four draw, each gets the same points. A tournament team earns the average of its players’ points each round, rounded to the nearest whole point. For example, 10 and 6 give the team 8. A player taking over a bot keeps its team and points. The personal comeback bonus only applies in solo play. Tied teams go by most rounds won, then the better final, then a coin toss. The whole winning team takes the podium.

Between rounds, the host can open **What we play** in the menu to check the playlist. **Play again** repeats the games that made it past the vetoes with fresh scores, or votes for new ones. **Back to the lobby** keeps the regular Party settings. Open **Tournament** again to edit the playlist and give everybody a fresh veto.

## Where things are

The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `sim.ts` | The stages of a round, votes, the law and points. It asks for rounds with `core/shared/trip.ts` |
| `tournament.ts` | Playlist edits, saved presets, team assignments and scoring |
| `playlist.ts`, `client/round-picker.ts` | Per-round settings, compatible modes and maps, and the host's picker |
| `client/tournament.ts` | Tournament setup, the TV preview and team scores |
| `client/stage.ts` | The platform in space with everybody on a pillar |
| `client/wheel.ts`, `client/sounds.ts` | The wheel, the pin tapping the rim and the chimes for the result and the points |
| `client/prizes.ts` | The prizes at the end, one by one |
| `client/main.ts` | The cards, the points that fly and the names. In the look of [the screen kit](../../docs/screen.md) |

A game takes part by itself as soon as its `game.json` has `rounds`. Points, seconds and how many games there are to choose from are settings in the console (T). Cheers is back in the default draw. Scrapyard stays out because camping can still pay off. You can play both directly. The `skip` setting keeps any exclusions you have saved.

The line and the picture on a card come from `about` in `game.json` and from `rounds/<mode>.jpg` next to it. Without them the card shows those of the whole game. `npm run round-pictures` makes the pictures of the minigames again.
