# Crumble

A top-down knockback brawler on a floor that falls apart. Every hit pushes you further than the one before, and the edge is never far away. There are also [shooter modes](#shooter-modes) with health, rooms and solid walls.

## Playing

WASD or the arrows move, the mouse aims, left mouse shoots, right mouse or Q uses your second weapon, E barrier, Space or Shift dash, R reload, 1-9 class, V look, H help, T console, Esc menu. [Phones and tablets](#phones-and-tablets) have touch controls.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `level.ts`, `geometry.ts` | The floor of tiles, and what fits where |
| `grid.ts` | Hexagons and squares, walls and lines of sight |
| `tactics.ts` | How bots play each class |
| `roombots.ts`, `paths.ts` | How bots fight in rooms, and find their way |
| `client/view.ts` | What is where on the screen, for both looks |
| `client/touch.ts` | Controls for phones and tablets |

## Shooter modes

Shootout, Team Shootout, Elimination, Last Gun Standing and Shooting Practice are about shooting instead of falling. Everybody has health, which comes back after a while without being hit (not in Elimination). Nothing breaks the floor, hits hardly push, and you only see enemies that you or your teammates have in view.

They are played on square levels, with walls that stop everything. Picking a mode also switches to a level that fits, and the other way around.

- **Make a level:** Duplicate a square one in the console and draw with the painter, or write its Map text: `#` wall, `.` floor, `x` cracked, `_` nothing, and the letters of obstacles. A square level without a Map text is a building with random rooms: change `seed`, `rings` and `room size` for another one.
- **Tune a mode:** `health`, `regen delay`, `regen rate`, `self damage`, `knock scale`, `breaks floor`, `sight` and more are settings of the mode. A mode with health also works on hexagons, if you set `played on` to hex or any.
- **Tune weapons and classes:** `health damage` of a weapon, and `health` and `dash health damage` of a class, only count in modes with health. Test them with `npm run arena crumble mode=shootout`.

## Obstacles

Crates, explosive barrels, rocks, pillars and hedges are listed in the console under Obstacles. For each kind you set how many bombs, shots or dashes break it (0 = never), its size and height, whether it stops shots and shields against explosions, and whether it explodes itself. Duplicate one to make a new kind.

- Place them with the painter under Levels, or write their letter in the level's Map text: `C` crate, `B` barrel, `R` rock, `P` pillar, `H` hedge.
- Levels without a Map text can scatter them with `random obstacles`.
- An obstacle falls with the tile below it. Broken ones return next round, or after `obstacle regrow` seconds of the mode.
- The rules are in `sim.ts`, the art in `client/obstacles.ts` (Modern) and `obstacleSprite` in `client/sprites.ts` (Retro).

## Bots

Bots play every class in its own way. `tactics.ts` works that out from the weapons and the dash, so classes that you make in the console get fitting tactics too: a shotgun fights close by, a rocket stays out of its own explosion, a sniper backs off and shoots through its own barriers, and a class with a quick dash rams more. All of them aim ahead, watch their recoil near the edge, and try to get a hole behind their target.

Under Bots in the console you set how good they are: `aim error`, `reaction`, `lead` (aiming ahead) and `tactics` (how often they think of all this). For easier bots, lower `tactics` and raise `aim error`. `notice` is how long they need to react to somebody who comes into view in a room.

## Ghosts

If you are knocked out in a mode without respawning, you float around as a ghost until the next round. A boo (click, Space, or the Boo button) pushes everybody close by a little, without damage or credit. Everything about it is in the console under World, including a switch to turn it off.

## Phones and tablets

Touch controls appear by themselves when the screen is touched, and disappear when a mouse or keyboard is used. Holding the phone sideways shows the most.

- Left thumb: move. Right thumb: aim, and push further out to shoot. A quick tap on the right shoots at the nearest enemy.
- Bomb: tap to throw at the nearest enemy, or drag to choose where it lands. Drag back to the middle to cancel.
- Dash and Wall: tap to use them the way you are moving or aiming, or drag to choose another direction. A see-through preview shows the result: white is fine, red if you would fall or the wall does not fit. Drag back to the middle to cancel.

The code is in `client/touch.ts`.

## Looks: Modern and Retro

Every player picks their own look with the switch at the top left of the menu, or with V during a match. It changes graphics, animations, sounds and menus on that device only, and is remembered.

- `client/look.ts` lists the looks and says what each one has to provide. `client/view.ts` decides what is where, a look only decides how it is drawn, so game features never need to know about looks.
- Modern: `client/modern.ts` (arena, weapons, effects) and `core/client/models.ts` (characters, helmets, hats, guns).
- Retro: `client/retro.ts` (pixel grid, palette) and `client/sprites.ts` (all pixel art, drawn in code).
- Sounds for both are made in `core/client/audio.ts`. The heavy Modern ones (guns, hits, explosions, dash) are recipes in `core/client/blast.ts`: change a number to change the sound.
- Guns are drawn and heard by what they do (pellets, explosion, range, fire rate), so new weapons from the console get fitting art by themselves. New skins combine a body, face, hat and colours, and appear in both looks.

The body parts and animations of the Modern characters come from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg (CC0, free to use). The originals are in `art/kaykit`; `node scripts/pack-models.mjs` makes the small files the game loads. `python scripts/pixel-font.py` makes the retro font.

**Without graphics acceleration** (a browser setting) everything is drawn by the processor. `core/client/device.ts` detects that, and both looks then switch to lighter drawing: fewer pixels, simpler light and tiles, soft spots instead of real shadows. On top of that, `View.pace` lowers the quality in steps on any device that cannot keep up. The menu then also explains how to turn acceleration on (`core/client/hint.ts`).
