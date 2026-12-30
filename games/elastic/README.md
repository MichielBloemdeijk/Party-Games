# Elastic

You and your partner are tied together by a rubber band. Pull it tight and sweep the others off the floor, and yank your partner back up when they go over the edge. For 2 to 12 people in pairs or trios, and bots fill the empty places.

## Playing

Walk with WASD or the arrow keys. Press Space or click to yank. Hold to yank again as soon as the band recharges. H opens the rules, T opens the console and Esc opens the menu. With a controller: the left stick walks and the lowest button yanks.

**Practice.** Everybody first gets a small window. Another pair stands right in front of you with their back to the edge, and your partner stands next to you. First walk apart until the band is tight, and sweep them off. Then your partner goes over the edge and waits for you. Follow the arrow away from the edge to leave room for landing, then yank. If they slip back over, you have time to step back and try again. From then on everybody plays, but softly. It takes a minute at most, and nothing of it counts. Trios have the same practice, with three on each band.

Look for the arrow and white ring to find yourself. Your partners have a coloured ring and a label in your team colour. The scores show one row per team, with yours in white. Gold strips mark the edge, including the sides of holes.

- **The band** does nothing while it is loose. Walk apart and it gets tight. A bright stripe shows which parts can sweep. Then it pulls you both back, and knocks away everybody it touches. The tighter and faster, the further they fly.
- **Yank** pulls your partner towards you at full speed. They bowl over everybody in their way. It takes 2 seconds to recharge.
- **Over the edge** you dangle from the band. Your partner has 2.5 seconds to yank you back, or you both fall. A pull stops one player width short of whoever yanks. If you are the rescuer, follow the arrow back onto the floor before pulling, even at the edge of a hole. The red circle shrinks as time runs out. Others can push your partner meanwhile. A yank makes the band twang. A save counts when the partner lands. Listen for two rising notes and look for the confetti.
- **One point** for every pair you knock off completely. They come back together after 3 seconds. The floor breaks away, but a last piece always stays. Most points after 75 seconds wins.
- **Trios** is the other mode. Three people each have a band to one knot in the middle, and a yank pulls both your partners. Anybody who still stands can save the others, also two at once, so everything hits harder and a yank takes 4 seconds to recharge. Keep one yank ready between you. Each partner who lands counts as a save on the leaderboard.
- **How many groups** follows from how many people there are: up to six pairs or four trios. With few people, bots fill up to four pairs or three trios.
- **Sit out** from the pause menu and a bot takes your place, even on a full floor. Your team keeps its points. Join again to take the bot’s place if it is still free.
- **Bots** get on both sides of somebody, push them outwards, and save each other. A bot that plays with a person is quicker to help, and yanks them around less.

## On a phone

The left thumb walks. Tap anywhere on the right to yank once, or hold to repeat. If a partner is over the edge while your yank recharges, step back first. Hold to pull as soon as it is ready. See `client/touch.ts`.

## Watching on TV

Open `/elastic?watch` on a second screen to see the team scores and follow a band. The camera pulls back as the partners stretch apart and dips when one of them dangles. Tap the name at the bottom to choose who to follow.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

- `group.ts` says who is tied to whom and where the bands are. The rules, the bots and the screen all use it.
- `practice.ts` is the practice before a match: who stands where, what your partner does, and when you got it.
- `move.ts` has the pull of the band and dangling. The browser runs it too, for your own player.
- `bands.ts` has what only the server decides: yanks, sweeps, who still holds whom, and points.
- `crumble.ts` decides which part of the floor breaks when. Every level has a heart, the place with the most floor around it, and whole rings around it break, from the outside. Every level stays itself until the end: The Disc stays round, and Petals and Ruins stop while you can still see their gaps. A level with a hole in the middle, like Donut, keeps it: whole rings break from the outside, and the two around the hole always stay, for any number of players. That makes the end hard, on purpose. So any shape that you make in the console works. `floorLeft` in the settings of the mode says how many tiles never break with up to 8 players, and with more players it is more. It is rounded up to whole rings, and a level that needs more to stay itself keeps more.
- `stats.ts` says what the leaderboards count. A band is held by everybody on it, so partners take turns getting the people they knock off.
- `client/rescue.ts` finds a step that leaves room for the rescuer and the returning partners.
- `client/bands.ts` draws the bands. `client/stage.ts` has the light, the sky and the camera. The shared floor draws the tiles. The court markings, moving edge and crowd are in the stage. `client/hud.ts` adds team scores and rescue prompts to the shared controls, clock and podium.

The band only changes how fast you go, never where you are, so nobody ever jumps. All numbers for the feel of it are in `spec.ts`, and you can change them in the console while you play.

Two people have one band between them. Three each have half a band to the knot, and are pulled towards it. `groupSize` in the settings of a mode says which of the two it is, and `teams` and `botGroups` how many groups there can be. When the host chooses a number of teams in the lobby, there are that many groups, or more when there are too many people for it.
