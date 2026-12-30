# Crumble

A knockback brawler on floating islands that fall apart. Every hit pushes you further than the one before, and the edge is never far away. There are also [shooter modes](#shooter-modes) with health, rooms and solid walls.

## Playing

WASD or the arrows move, the mouse aims, left mouse shoots, right mouse or Q uses your second weapon, E barrier, Space or Shift dash, R reload, C or the arrows button picks another fighter (1-9 also works), H help, T console, Esc menu. [Phones and tablets](#phones-and-tablets) have touch controls.

With a controller: the left stick walks and the right stick aims. The right trigger shoots, the left trigger uses your second weapon, the lowest button or the left shoulder dashes, the right shoulder or the right button puts up a barrier, the left button reloads and the top one picks another fighter. Push the right stick less far to throw a bomb closer. A ring shows where it lands. Without the right stick you aim where you walk.

In the lobby, tap **Change** on the game card to choose a round and a place. If they do not fit together, the last choice decides and the other follows. Tap your fighter’s name to change fighter. In a fight for knockouts, switching keeps the share of ammo left in the magazine and the time until you can fire, reload, dash or put up a barrier again. In elimination rounds you pick for the next round.

The number above somebody is how hurt they are. Below 60% a hit makes them stumble, from there on it is a real shove, and from about 120% they fly off. A white arrow points where you aim and a small cross flashes when you hit someone. A bomb’s ring fills up as its fuse burns down.

**Save your dash.** A red ring over a gap warns you where a dash would land. Let go of the movement keys or stick to stop on landing. If you slip, press Space or tap Dash while the turquoise bar lasts. An air dash turns towards nearby floor if your chosen direction would miss. It still has to reach the island, and barriers and other fighters can stop you.

- **Practice:** everybody first gets a small window with three easy fighters. One of them stands close by with their back to the edge, and already took some hits. Shoot them off, and from then on the others play too, but softly. The **Fighter** button tries another fighter, and you keep that one in the match. In the shooter modes you shoot them down instead. It takes a minute at most, and nothing of it counts.
- **The first match of an evening** without practice starts with a moment to choose a fighter, and three pictures that show how it works. It goes on as soon as everybody is ready. After that only the name of the place shows, until somebody new joins: then it comes back once and waits only for them. The question mark in the lobby shows the same pictures.
- **KO Race:** most knockouts after two minutes. Whoever is alone in front wears the crown, and pushing the crown off counts double. The live ranking and the final results break ties by fewer falls. If that’s tied too, the round is a draw. Party and War share first place, and Free play starts another round.
- **The end:** the edge starts to fall after a minute, sooner with fewer than eight fighters. It falls ring by ring, until only a small island is left. A tile glows orange before it goes. In the last half minute every knockout counts twice and everybody flies further. The match always goes on until the clock is at zero.
- **The giant star:** a gold arrow points to the beam where a star comes down. Whoever takes it is a giant for seven seconds. Bullets and dashes do nothing to them. They lift both fists and slam: the spot on the floor shows where, so get out of it.
- **Team scores:** the boxes in team colours show knockouts in Team KO Race and Team Shootout, or rounds won in Team Last Standing and Elimination.
- **Last One Standing:** the edge falls from the start of the round. Even with only two players left, you can dash back just after you slip. Whoever is out haunts the others as a ghost. Everybody is at the top of the screen, crossed out once they are out, with how many are left next to the clock.

In one-life rounds, the last player or team standing wins. If time runs out, whoever has the most knockouts among the survivors wins. A surviving team keeps every member’s knockouts. Tied leaders share first place in Party and War. Free play starts another round.

In Party and War, the podium ranks players and teams by how long they stayed in, then by knockouts. If the last players go out together, they share first place.

## Watching on TV

Open `/crumble?watch` on a second screen. The camera follows the action, with a white ring around the featured fighter. Tap the name at the bottom to follow someone else. In modes with limited sight, the TV shows scores during play so opponents stay hidden behind walls.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `practice.ts` | Practice before a match: who stands where, and when you got it |
| `level.ts`, `geometry.ts` | The floor of tiles, and what fits where |
| `grid.ts` | Hexagons and squares, walls and lines of sight |
| `stakes.ts` | The giant star, the crown, the last half minute and the edge that falls |
| `tactics.ts` | How bots play each class |
| `roombots.ts`, `paths.ts` | How bots fight in rooms, and find their way |
| `client/view.ts` | What is where on the screen, the camera, and what every event looks like |
| `client/intro.ts` | What everybody sees before the first match |
| `client/ko.ts`, `client/faces.ts` | The card of a knockout, the row of faces with points and the arrows at the edge of the screen |
| `client/themes.ts` | The six places: meadow, blossom, ice, lava, ruins and city |
| `client/arena.ts`, `client/decor.ts` | The tiles: their shape, material, cracks, how they shake and fall, and what grows on them |
| `client/rooms.ts` | The rooms of a building: which there are, the colour of their light, their lamps and numbers |
| `client/world.ts` | Everything around the arena: clouds, islands, a windmill, a volcano, a city |
| `client/props.ts`, `client/actor.ts` | Crates, barrels, bombs, the star and the crown, and the fighters with what they carry |
| `client/juice.ts` | Shots, explosions, hits, rings, beams and pieces that fly around |
| `client/select.ts` | Choose your fighter |
| `client/hud.ts` | The game screen uses `core/client/game-hud.ts`. The shared [countdown tune](../../docs/screen.md#music-against-the-clock) starts with double points in KO Race and Team KO Race, or in the last 30 seconds of other timed modes |
| `client/touch.ts` | Controls for phones and tablets |

## Tuning the brawl

The settings of a mode decide how tense it gets: `crown` (extra points for pushing the leader off), `finale` (seconds at the end that count double), `finale wait` (how much longer you are gone in those seconds), `finale regrow` (how fast broken floor returns then), `star every`, and when the edge falls. `crumble after` is when it starts, `crumble by` is how long before the end it is done, and `crumble keep` is how many tiles stay with up to eight people. Without a time limit, `crumble every` is the time for one ring. How long and how strong a giant is, and how much further everybody flies at the end, is under World. 0 turns each of them off.

`tests/stakes.test.ts` plays matches with eight bots and prints how long a life lasts, how often somebody flies off and how hurt they were. Change the weapons, and look there first.

Under World, `edge save` sets how long a dash can rescue somebody after they go over the edge. For each weapon, `race power` scales direct bullet knockback in solo and team KO Race. It leaves explosives, Last One Standing and the shooter modes alone.

`pick time` and `intro time` are the seconds before the first match, and before a match with somebody new, for choosing a fighter and for the pictures.

## Shooter modes

Shootout, Team Shootout, Elimination, Last Gun Standing and Shooting Practice are about shooting instead of falling. Everybody has health, which comes back after a while without being hit (not in Elimination). Nothing breaks the floor, hits hardly push, and you only see enemies that you or your teammates have in view. Waves on the floor around you show where a shot behind a wall came from. Every room has its own number and colour, to shout at each other.

They are played on square levels, with walls that stop everything. Picking a mode also switches to a level that fits, and the other way around.

- **Make a level:** Duplicate a square one in the console and draw with the painter, or write its Map text: `#` wall, `.` floor, `x` cracked, `_` nothing, and the letters of obstacles. `Small map` is another map for fewer than eight people, so that they find each other. A square level without a Map text is a building with random rooms: change `seed`, `rings` and `room size` for another one.
- **Tune a mode:** `health`, `regen delay`, `regen rate`, `self damage`, `knock scale`, `breaks floor`, `sight` and more are settings of the mode. A mode with health also works on hexagons, if you set `played on` to hex or any.
- **Tune weapons and classes:** `health damage` of a weapon, and `health` and `dash health damage` of a class, only count in modes with health. Test them with `npm run arena crumble mode=shootout`.

## Obstacles

Crates, explosive barrels, rocks, pillars, hedges, desks, plants and computer racks are listed in the console under Obstacles. For each kind you set how many bombs, shots or dashes break it (0 = never), its size and height, whether it stops shots and shields against explosions, and whether it explodes itself. Duplicate one to make a new kind.

- Place them with the painter under Levels, or write their letter in the level's Map text: `C` crate, `B` barrel, `R` rock, `P` pillar, `H` hedge, `D` desk, `L` plant, `S` computer rack.
- Levels without a Map text can scatter them with `random obstacles`.
- Shoot a desk on the left to knock off its left monitor. Shoot from the other side to take out the second one. Dashes and blasts can also knock parts loose, from rack fans to crate planks. The rest of the obstacle keeps its usual protection.
- An obstacle falls with the tile below it. Broken ones return next round, or after `obstacle regrow` seconds of the mode.
- The rules are in `sim.ts`. The models are in `client/props.ts` and loose parts tumble in `client/fittings.ts`.

## Bots

Bots play every class in its own way. `tactics.ts` works that out from the weapons and the dash, so classes that you make in the console get fitting tactics too: a shotgun fights close by, a rocket stays out of its own explosion, a sniper backs off and shoots through its own barriers, and a class with a quick dash rams more. All of them aim ahead, watch their recoil near the edge, and try to get a hole behind their target.

Under Bots in the console you set how good they are: `aim error`, `reaction`, `lead` (aiming ahead) and `tactics` (how often they think of all this). For easier bots, lower `tactics` and raise `aim error`. `notice` is how long they need to react to somebody who comes into view in a room.

## Ghosts

If you are knocked out in a mode without respawning, you float around as a ghost until the next round. You begin above the floor closest to where you fell, and never drift far away from it. A boo (click, Space, or the Boo button) pushes everybody close by a little, without damage or credit. Everything about it is in the console under World, including a switch to turn it off.

## Phones and tablets

Touch controls appear by themselves when the screen is touched, and disappear when a mouse or keyboard is used. Holding the phone sideways shows the most.

- Left thumb: move. Right thumb: aim, and push further out to shoot. A quick tap on the right shoots at the nearest enemy.
- Bomb: tap to throw at the nearest enemy, or drag to choose where it lands. Drag back to the middle to cancel.
- Dash and Wall: tap to use them the way you are moving or aiming, or drag to choose another direction. A see-through preview shows the result: white is fine, red if you would fall or the wall does not fit. Drag back to the middle to cancel.

The code is in `client/touch.ts`.

## Graphics and sound

- Every level has a `theme`, which you can change in the console. A new place is one entry in `client/themes.ts`, a top for its tiles in `client/arena.ts`, and what is around it in `client/world.ts`. The floor colour of the level tints the tiles.
- The background stays darker or paler than the floor, and effects stay behind the people. Keep it like that in a new place: you should always see yourself first.
- Light, materials and effects come from the [graphics kit](../../docs/graphics.md). Almost everything is an instanced mesh: a full arena with nine people takes about 150 draw calls, and obstacles of the same kind are drawn in one go. Characters, helmets, hats and guns come from `core/client/models.ts`.
- What a fighter carries (a shield, a drum of bullets, a scarf, a boxing glove, spare rockets) follows from their gun. The three strengths on the cards are worked out from the class and its weapons, so classes from the console get them too.
- The shield rings when it locks in place and shatters when it breaks. `client/sounds.ts` gives wood, leaves, metal and rock their own impacts. The shared sounds are in `core/client/audio.ts`. The heavy ones (guns, hits, explosions, dash) are recipes in `core/client/blast.ts`: change a number to change the sound.
- Guns are drawn and heard by what they do (pellets, explosion, range, fire rate), so new weapons from the console get fitting art by themselves. New skins combine a body, face, hat and colours.

The body parts and animations of the characters come from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg (CC0, free to use). The originals are in `art/kaykit`; `node scripts/pack-models.mjs` makes the small files the game loads.

**Without graphics acceleration** (a browser setting) everything is drawn by the processor. `core/client/device.ts` detects that, and the game then switches to lighter drawing: fewer pixels, simpler light and tiles, soft spots instead of real shadows. On top of that, `View.pace` lowers the quality in steps on any device that cannot keep up. The menu then also explains how to turn acceleration on (`core/client/hint.ts`).
