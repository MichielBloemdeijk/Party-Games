# Splat

A 3D paintball shooter in first person, in places you will know again: a harbour at sunset, an old paint factory, a skate park, rooftops at night, a village square and a pine forest. Paint stays where it lands, runs down walls and sticks to people.

## Playing

WASD move, Space jump, Ctrl crouch (hold or press to switch, or C instead: see the menu), Shift dash, left mouse shoot, right mouse (hold) aim while shooting, Q grenade, E bunker, R reload, 1-9 class, V camera (first person or over the shoulder), Enter skip, F framerate, T console, Esc menu. Ctrl and W together close a browser tab, so the browser asks first while you play. With the Full screen button in the menu it does nothing at all, in Edge and Chrome on the host PC.

**Practice.** Before the first match somebody stands in plain sight in front of you, in the same place as the match. Splat them, and from then on the others shoot back, but softly. It takes a minute at most, and nothing of it counts. It is the same for all modes and in `practice.ts`.

**Winning.** In Splat Race the first with 20 splats wins, or whoever is ahead after five minutes. Is it a tie then? The next splat wins. A tie becomes a draw after one extra minute, or ten seconds in Party and War. From three splats on, the one in front wears a crown, and splatting the crown is worth 2. About once a minute a golden marker falls in the middle: everybody sees it coming, and who takes it shoots faster for a while. At the end you see the last splat once more, and then the best three stand on the blocks while the rest throws paint at them. These numbers are under Modes and Streaks in the console.

**Skipping.** In the modes where you don't come back, Skip appears as soon as everybody who plays is out and only bots go on. Anybody who is out can press it (or Enter): the bots play the rest of the round about twenty times as fast, so the result is real, and the next round starts. If they still need three minutes, whoever has the most splats wins. Rounds in Party and War can't be skipped.

**Hits.** The number by the sights adds up damage in a burst. Red means a helmet hit and gold means a splat. A coloured arrow shows which way the paint came from as you turn. The yellow ring fills as you reload.

**The first time.** Splat Race is the round you start with. Practice is right behind it on the game card. If you are stuck behind something the game tells you how to jump, and with somebody far away how to aim, until you have done it once.

**Spawn protection.** The blue bar runs down while you are safe. Shooting or dashing into a rival ends protection early. If you hit a protected rival you see "Shield" at your sights.

**Sliding.** Crouch while you run and you slide: fast and low for a moment, and still able to shoot. Jump out of it to keep your speed.

**Aiming and leaning.** While you aim you look along the sights, or through the scope of the Longshot. You walk slower, turn slower and shoot straighter. Hold Q or E while aiming to lean left or right, around a corner or a tree. Your head and gun really move there, so others can hit them. How slowly you turn while aiming is a slider in the menu, the rest is under World and Weapons in the console.

**Phones and tablets.** Touch controls appear by themselves. The left thumb moves, and dragging anywhere on the right looks around, also while you hold the shoot button. The Shoot button shows the paint left. Tap Reload to fill up early. Jump or dash to stand up after crouching. A reward from a streak gets a button when you have it. The code is in `client/touch.ts`.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those: `level.ts` and `solids.ts` turn a level map into blocks and say what they stop. `client/` has the camera, controls, field and screen:

| File | What it does |
| --- | --- |
| `places.ts` | The six places: light, sky, what every block of a map looks like, and everything around the field |
| `builder.ts`, `bits.ts`, `signs.ts` | Put thousands of small shapes and signs into a few objects |
| `paintwork.ts` | All paint on the field: one big picture in which every wall and floor has its own part. New splats are stamped into it, and thick paint runs down |
| `drops.ts`, `goo.ts` | Paint that flies around, and paint that runs down your screen |
| `plants.ts` | Bark, pines, hedges and the logs of the forts |
| `bunker.ts` | The blow-up bunkers: they fill up, wobble when they are hit, and go soft |
| `podium.ts` | The blocks at the end |
| `howto.ts` | The three moving pictures in the help |
| `marker.ts`, `hands.ts` | The markers, and the hands that hold, aim and fill them |
| `hud.ts` | What is on the screen, on top of `core/client/game-hud.ts` |

## Levels

Levels are text maps in `library.ts` or the console. Each character is a square of 2 by 2: `.` floor, `1` to `5` a block of that many levels, `>` `<` `^` `v` a slope, `=` a bridge you can walk under, `#` a wall two levels high, `W` a wall with a window, `H` a hedge, `T` a tree (only the trunk stops paint), `o` and `O` barrels, `x` a crate, `A` to `D` team starts. Jumping gets you up one level, so higher places need steps or a slope.

Every level has a `place`, which is one of the six in `client/places.ts`. The same map in another place plays the same and looks different.

Old Town and Pine Hill are bigger, for slower games: one side is full of cover, the other is open with long lines of sight.

## Kill streaks

Splats in one life earn rewards, in the modes where you respawn:

| Streak | Reward | |
| --- | --- | --- |
| 3 | UAV | Shows where enemies are, through walls, for you or your whole team. It lasts 8 seconds, also when you are splatted |
| 5 | Paint Drop (Z) | A crate with a faster reload and an extra grenade (a bigger magazine for classes without one). Anybody can take it |
| 7 | Sentry (X) | Shoots enemies for 25 seconds. Paint, grenades and dashes break it |
| 9 | Airstrike (G) | Balloons along a line. The ground shows where, and roofs protect |
| 11 | Paint Rain | Ten seconds of drops over the whole field |
| 13 | Golden Marker | Shoots faster, but everybody sees that you have it |
| 16 | Nuke | Wins the match, or the round when a mode has more than one |

Only your own shots, grenades and dashes make a streak longer, not what a sentry, airstrike or rain does. Ending a streak of 8 or more gives 2 extra points. Bots do not get nukes unless you allow it. The host can switch streaks off in the menu, and all numbers are under Streaks in the console. The rules are in `streaks.ts`, the nuke's animation is in `client/nuke.ts`.

## Coming back to life

You start far from everybody who can hurt you, never close to them, and best where nobody looks. You face the way with the longest view, and nothing can hurt you for 4 seconds, or until you shoot. A test plays matches on every level and counts how many lives end within five seconds.

## Speed

Splat aims for 60 frames per second on built-in graphics. With twelve people it takes about 150 to 190 draw calls, and the forest has the most triangles: about 1.1 million. From 8 metres on, a helmet is one thing to draw instead of six. Everything that shows up later in a match is drawn once below the ground while the place loads (`showRare` in `view.ts`), because a new kind of thing takes long the first time. Add yours there. `core/client/studio.ts` lowers the sharpness and effects when a device cannot keep up, and phones get a smaller picture of the paint and fewer plants.

Without graphics acceleration there is no paint picture, no shadows and no small detail: `client/bits.ts` leaves out what is thin and makes plain boxes. `client/soft.ts` works out light and colour per corner instead of per pixel, and `client/pace.ts` keeps looking for the sharpest picture that still runs smoothly. Draw everything with one camera there: a second one made it many times slower.

## Checking the screen

`npx tsx games/splat/screens.ts` plays a bit of every mode on a PC and on a phone, sideways and upright, and tells which parts of the screen are on top of each other. It takes about six minutes. Put a mode behind it to play only that one.

## Classes

In elimination, a class change takes effect next round. In other modes you can switch in a fight. You keep the same share of health and paint, with paint rounded down to a whole ball. Any reload and cooldowns keep running.

| Class | What makes it special |
| --- | --- |
| All-rounder | Good at every distance, with a grenade and two bunkers |
| Gunner | Tough but slow, with a constant stream of paint. Strong against snipers |
| Sniper | Two hits are enough for most classes, from any distance. A bit less health, and no grenade |
| Runner | The fastest, with a dash that hurts. Three hits up close. The easiest class to start with |
| Demolisher | Balloons that burst, also around a corner. Watch your own feet |

The classes are balanced with [simulated matches](../../docs/balance.md): `npm run arena splat`. In modes where every hit counts, damage means nothing. There, "One Hit Rate" of a weapon changes how fast it shoots, which keeps slow guns useful.

## Bots and sounds

Bots play by the rules for people. They only know what is on their screen, what they hear and where they are hit from. They need a moment to notice you, longer at the edge of their view, and nobody sees behind their back. They remember where you were for a few seconds and go and look there. Their hand shakes, they turn and follow at a limited speed, and sidestepping makes you harder to hit. So sneaking, hiding and coming from behind work.

Good bots throw a grenade when it promises more than shooting: at somebody who just went behind a wall or a bunker, around a corner or off a wall, or at people close together. They only guess from where they last saw or heard about you, so moving on after you hide helps.

| File | What it does |
| --- | --- |
| `senses.ts` | What a bot sees, hears and remembers. The only one that may look at enemies |
| `terrain.ts` | What can be seen from every place on the field, and routes that avoid danger |
| `tactics.ts` | How every kind of weapon is played: distance, cover, flanking, aiming |
| `grenades.ts` | How a grenade flies, and where a bot throws one |
| `bots.ts` | Chooses a plan and a place, walks, aims and shoots |

Difficulty levels are picked in the menu. Tune them, or Duplicate one to make your own, under Bots in the console. The built-in ones are in `library.ts`. Tactics follow from the first weapon of a class, so classes that you make in the console get fitting ones too.

`npx tsx games/splat/training.ts runner far=8` tells whether a class is played better with another number from `tactics.ts`. Without a number it tries them all, which takes long.

The paint sounds are recipes in `client/sounds.ts`: change a number to change the sound.
