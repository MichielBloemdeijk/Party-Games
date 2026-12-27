# Splat

A 3D paintball shooter in first person, with towers, ramps, bridges, windows and cover.

## Playing

WASD move, Space jump, Ctrl crouch (hold or press to switch, or C instead: see the menu), Shift dash, left mouse shoot, right mouse (hold) aim, Q grenade, E bunker, R reload, 1-9 class, V camera (first person or over the shoulder), F framerate, T console, Esc menu. Ctrl and W together close a browser tab, so the browser asks first while you play. With the Full screen button in the menu it does nothing at all, in Edge and Chrome on the host PC.

**Aiming and leaning.** While you aim you look along the sights, or through the scope of the Longshot. You walk slower, turn slower and shoot straighter. Hold Q or E while aiming to lean left or right, around a corner or a tree. Your head and gun really move there, so others can hit them. How slowly you turn while aiming is a slider in the menu, the rest is under World and Weapons in the console.

**Phones and tablets.** Touch controls appear by themselves. The left thumb moves, and dragging anywhere on the right looks around, also while you hold the shoot button. Every action has its own button, and a reward from a streak gets one when you have it. The code is in `client/touch.ts`.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those: `level.ts` and `solids.ts` turn a level map into blocks and say what they stop. `client/` has the camera, controls, field and screen.

## Levels

Levels are text maps in `library.ts` or the console. Each character is a square of 2 by 2: `.` floor, `1` to `5` a block of that many levels, `>` `<` `^` `v` a slope, `=` a bridge you can walk under, `#` a wall two levels high, `W` a wall with a window, `H` a hedge, `T` a tree (only the trunk stops paint), `o` and `O` barrels, `x` a crate, `A` to `D` team starts. Jumping gets you up one level, so higher places need steps or a slope.

Old Town and Pine Hill are bigger, for slower games: one side is full of cover, the other is open with long lines of sight.

## Kill streaks

Splats in one life earn rewards, in the modes where you respawn:

| Streak | Reward | |
| --- | --- | --- |
| 3 | UAV | Shows where enemies are, through walls, for you or your team |
| 5 | Paint Drop (Z) | A crate with a faster reload and an extra grenade (a bigger magazine for classes without one). Anybody can take it |
| 7 | Sentry (X) | Shoots enemies for 25 seconds. Paint, grenades and dashes break it |
| 10 | Airstrike (G) | Balloons along a line. The ground shows where, and roofs protect |
| 12 | Paint Rain | Ten seconds of drops over the whole field |
| 15 | Golden Marker | Shoots faster, but everybody sees your crown |
| 20 | Nuke | Wins the match, or the round when a mode has more than one |

Only your own shots, grenades and dashes make a streak longer, not what a sentry, airstrike or rain does. Ending a streak of 10 or more gives 2 extra points. Bots do not get nukes unless you allow it. The host can switch streaks off in the menu, and all numbers are under Streaks in the console. The rules are in `streaks.ts`, the nuke's animation is in `client/nuke.ts`.

## Without graphics acceleration

Splat aims for 60 frames per second. `client/soft.ts` works out light and colour per corner instead of per pixel, and the shadows of the field are painted into the grass once. `client/pace.ts` keeps looking for the sharpest picture that still runs smoothly. Be careful with instanced meshes here: every copy costs time, even an invisible one.

## Bots and sounds

Bots have difficulty levels, picked in the menu. Tune them, or Duplicate one to make your own, under Bots in the console. The built-in ones are in `library.ts`.

The paint sounds are recipes in `client/sounds.ts`: change a number to change the sound.
