# Splat

A 3D paintball shooter in first person, in places you will know again: a harbour at sunset, an old paint factory, a skate park, a village and a pine forest. Paint stays where it lands, runs down walls and sticks to people.

## Watching on TV

Open `/splat?watch` on a shared screen. The camera follows the action over a shoulder, moves around cover and follows helicopters and missiles. Pick a name to stay with one player, or choose Auto camera to follow the action. The TV uses no mouse lock.

## Playing

In a [Party tournament](../party/README.md#tournaments), choose **Splat** to pick one of 16 competitive modes. Each round can have its own map and time limit. Big Battle always uses Paintburg and fills the field to 50 with bots.

WASD move, Space jump, Ctrl or C crouch (hold or press to switch, or only C: see the menu), Shift dash, left mouse shoot, right mouse (hold) aim while shooting, Q grenade, E bunker, R reload, U the best thing you earned, 1-9 class, V camera (first person or over the shoulder), Enter skip, F framerate, T console, Esc menu. Ctrl and W together close a browser tab, so the browser asks first while you play. With the Full screen button in the menu it does nothing at all, in Edge and Chrome on the host PC.

**Controller.** The left stick walks and the right stick looks around. ZR shoots, ZL aims, and L and R are the grenade and the bunker, or lean while you aim. The lowest button jumps, the right one crouches or slides (press again to stand), the left one reloads, and the top one uses the best thing you earned. Pressing the left stick in dashes, and the right one uses what you found on the field. Left and right on the cross choose another class at any time, and + skips when you are out. It needs no mouse lock, and nothing helps you aim. Buttons can be changed in the settings.

**Practice.** Before the first match somebody stands in plain sight in front of you, in the same place as the match. Splat them, and from then on the others shoot back, but softly. It takes a minute at most, and nothing of it counts. It is the same for all modes and in `practice.ts`.

**Winning.** In Splat Race the first with 20 splats wins, or whoever is ahead after five minutes. Is it a tie then? The next splat wins. A tie becomes a draw after one extra minute, or ten seconds in Party and War. From three splats on, the one in front wears a crown, and splatting the crown is worth 2. About once a minute a golden marker falls in the middle: everybody sees it coming, and who takes it shoots faster for a while. At the end you see the last splat once more, and then the best three stand on the blocks while the rest throws paint at them. These numbers are under Modes and Streaks in the console.

**Match results.** After the podium, players and the TV see everyone in finishing order with kills, deaths and K/D for all rounds combined. Your row is green. Bots count here. Taking yourself or a teammate out counts as a death only. With no deaths, K/D shows the number of kills. Open **Settings** and choose **Last match** to look again on the same page.

**Last One Standing, Team Elimination and One Hit, You're Out.** The last player or team still standing wins. If time runs out, the survivor or surviving team with the most splats wins. A team keeps the splats of teammates who are out. A tie at the top is a draw.

**Other modes.** Besides racing for splats and staying in the longest, there are modes with rules of their own. Bots play all of them.

| Mode | What it is about |
| --- | --- |
| Gun Game | Every splat gives you the next of twelve guns, from the Squirt pistol to the Big brush. Dash into somebody and they go back one |
| Sticks and Cans | A bow that needs one hit, and a can of paint to throw. The can takes all points from whoever it hits |
| One Ball Left | You have three lives and start each with one ball. Each splat earns a ball. If you miss, dash into a rival to get one back. On a phone, Dash lights up when it is ready |
| Infected | After eight seconds somebody turns, and gets a paint roller. Whoever they get joins them. Whoever is clean after 100 seconds wins. The places are by your own points |
| Checkpoints | Three places to paint by standing on them. Each one gives your team a point every five seconds |
| Hot Spot | One place that counts, and it moves every 40 seconds. Only a team that is there alone gets points |
| Capture the Flag | Bring their flag to yours, three times. Yours has to be at home |
| Splat Confirmed | Everybody leaves a blot behind. Pick up theirs for a point, or your own to deny it |
| Big Battle | Two teams of 25 on Paintburg, with five checkpoints. A splat costs a ticket, and so does having fewer checkpoints than they have. You come back at home or at a checkpoint that you have |

The rules are in `goals.ts`. Their numbers are under Goals in the console, and what everybody holds is under Kits. In Big Battle, bots join until there are fifty players, and they are gone again in the lobby. On a smaller field there are fewer. For a slower host PC, lower "Fill" of that mode. Picking Big Battle picks its field too.

**Skipping.** In the modes where you don't come back, Skip appears as soon as everybody who plays is out and only bots go on. Anybody who is out can press it (or Enter). The bots play the rest of the round about twenty times as fast, so the result is real, and the next round starts. After three minutes of skipped play in a one-life round, the same rules apply as when time runs out. Rounds in Party and War can't be skipped.

**Windows and crates.** Shoot through a window and the glass flies out the other side. A grenade can break it on the way through or when it bursts nearby. Aim at the slanted board on an outdoor crate to knock it off, or blast it off with a grenade. The crate itself still stops paint. Everybody sees the same pieces missing until the next round.

**Hits.** The number by the sights adds up damage in a burst. Red means a helmet hit and gold means a splat. A coloured arrow shows which way the paint came from as you turn. The yellow ring fills as you reload.

**The first time.** Splat Race is the round you start with. Practice is right behind it on the game card. If you are stuck behind something the game tells you how to jump, and with somebody far away how to aim, until you have done it once.

**Spawn protection.** The blue bar runs down while you are safe. Shooting or dashing into a rival ends protection early. If you hit a protected rival you see "Shield" at your sights.

**Sliding.** Crouch while you run and you slide: fast and low for a moment, and still able to shoot. Jump out of it to keep your speed.

**Aiming and leaning.** While you aim you look along the sights, or through the scope of the Longshot. You walk slower, turn slower and shoot straighter. Hold Q or E while aiming to lean left or right, around a corner or a tree. Your head and gun really move there, so others can hit them. How slowly you turn while aiming is a slider in the menu, the rest is under World and Weapons in the console.

**Phones and tablets.** Touch controls appear by themselves. The left thumb moves, and dragging anywhere on the right looks around, including on the big Aim button. While you drag, Aim assist nudges small misses toward a visible rival. Auto shoot fires your gun while the crosshair is on a rival in range. Both start on and you can switch them off separately in the menu. Tap Aim to zoom. The big button shows the paint left. To fire manually too, turn on **Fire button** in Settings. Shoot always appears when Auto shoot is off or you need manual controls, including with the bow, cans and melee weapons. Tap Reload to fill up early. Jump or dash to stand up after crouching. Tap the star to use one reward at a time. In the heli, the star becomes Get out after one second. The code is in `client/touch.ts`.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those: `level.ts` and `solids.ts` turn a level map into blocks and say what they stop, `rooms.ts` finds its rooms and houses, and `layout.ts` measures how it is built. `client/` has the camera, controls, field and screen:

| File | What it does |
| --- | --- |
| `places.ts` | The six places: light, sky, what every block of a map looks like, and everything around the field |
| `interiors.ts` | Walls, roofs, floors and furniture of houses. Every house and room gets its own colour |
| `builder.ts`, `bits.ts`, `signs.ts` | Put thousands of small shapes and signs into a few objects |
| `paintwork.ts` | All paint on the field: one big picture in which every wall and floor has its own part. New splats are stamped into it, and thick paint runs down. On Max, `stamps.ts` redraws the last 4,096 pieces of splats after a graphics reset. Older marks and dried drips can disappear |
| `../scenery.ts`, `fragments.ts` | Which shots break a pane or a crate board, and how the pieces scatter |
| `drops.ts`, `goo.ts` | Paint that flies around, and paint that runs down your screen |
| `plants.ts` | Bark, pines, hedges and the logs of the forts |
| `bunker.ts` | The blow-up bunkers: they fill up, wobble when they are hit, and go soft |
| `watch.ts`, `chase.ts` | TV scores, focus, camera movement, clearance around walls and cover |
| `podium.ts` | The blocks at the end |
| `howto.ts` | The three moving pictures in the help |
| `objectives.ts`, `marks.ts` | Checkpoints, flags and blots in the world, and the signs on the screen that tell where they are |
| `marker.ts`, `hands.ts` | The markers, brushes, bow and can, and the hands that hold, aim and fill them |
| `hud.ts` | What is on the screen, on top of `core/client/game-hud.ts` |

## Levels

Each level has its own kind of fight. The small ones are for two to six people, the others for more, and bots fill up what is missing.

| Level | What it is |
| --- | --- |
| Speedball, Little Dock | The basic ones: small, and understood in one look |
| The Killhouse | Close quarters: thin walls, doors and corners. Every room has its own colour |
| The Lodge | A big house with rooms, a yard inside, and a roof that you can fight on |
| Main Street | A street with two buses, and houses to go through, over and behind |
| Container Yard | A maze of rows, with some containers to climb |
| The Keep | A fort with gates on all sides, and a wall to walk on |
| Ferry Terminal | Long and narrow: hall after hall, so the fight moves along a line |
| Dry Crossing | Three lanes: a long one, a gatehouse in the middle, and rooms. Good for flags and checkpoints |
| Pine Hill | A forest without walls, only trunks |
| Paintburg | For Big Battle, with room for fifty |

Levels are text maps in `library.ts` or the console. Each character is a square of 2 by 2:

| | |
| --- | --- |
| `.` | Floor |
| `1` to `5` | A block of that many levels. Jumping gets you up one level, so higher places need steps or a slope |
| `>` `<` `^` `v` | A slope |
| `=` | A bridge you can walk under |
| `#` | A wall two levels high, as thick as the square |
| `w` `W` `d` | A thin wall, one with a window, and a doorway |
| `,` | The floor of a room. It gets a roof, together with the walls around it, and you can walk on top |
| `H` `T` | A hedge, and a tree (only the trunk stops paint) |
| `o` `O` `x` | A low barrel, a tall one, and a crate |
| `A` to `D` | Where teams start. With all four, the modes without a goal of their own can be played with up to 4 teams |
| `P` `F` | A checkpoint and a flag. Without them the game looks for good places itself, just as far from both teams |
| `S` | Another place for a team to come back, when an enemy stands at home |

Usually you draw one half, and the other half is the same, turned around. With `flip` it is a reflection.

Every level has a `place`, which is one of the six in `client/places.ts`. The same map in another place plays the same and looks different. No level uses the rooftops at the moment, but you can pick them in the console.

**Making a map?** [Making maps](MAPS.md) says what every kind needs, and `npx tsx games/splat/maps.ts <level>` checks yours.

## Kill streaks

Splats in one life earn rewards, in the modes where you respawn:

| Streak | Reward | |
| --- | --- | --- |
| 3 | UAV | Shows where enemies are, through walls, for you or your whole team. It lasts 8 seconds, also when you are splatted |
| 5 | Paint Drop (Z) | A crate that fills your marker and has a random other kill streak, never a nuke. The lower ones are a bit more likely. For 5 seconds after it lands only you can take it, under a dome in your colour. After that anybody can |
| 7 | Sentry (X) | Shoots enemies for 25 seconds. Paint, grenades and dashes break it |
| 9 | Airstrike (G) | Balloons along a line. The ground shows where, and roofs protect |
| 10 | Missile Strike (B) | A missile falls from high above and goes where you look. You see where enemies are. Hold the shoot button to dive. Your own body stays behind, so hide first. A roof protects you from it |
| 11 | Paint Rain | Ten seconds of drops over the whole field |
| 13 | Heli (N) | It flies around the field by itself, and you shoot from it with a machine gun for 25 seconds, or until you press N again. It takes 900 damage to shoot it down, and more when there are over five enemies. That does nothing to you: only your own body can be splatted. It stays behind, so hide first |
| 14 | Golden Marker | Shoots faster, but everybody sees that you have it |
| 16 | Nuke | Wins the match, or the round when a mode has more than one |

If you hold Shoot to dive or fire the heli gun, let go and press again to shoot your marker when you are back on the ground.

Only your own shots, grenades and dashes make a streak longer, not what a sentry, airstrike, missile, rain or heli does. No more than two helis fly at the same time, and you cannot call one while you carry a flag. In realistic modes a heli still takes more than one hit, but it shoots slower. Ending a streak of 8 or more gives 2 extra points. Bots do not get nukes unless you allow it. The host can switch streaks off in the menu, and all numbers are under Streaks in the console. The rules are in `streaks.ts`, the models of the sentry, missile and heli in `client/machines.ts`, and the nuke's animation is in `client/nuke.ts`.

## Abilities

The host can switch these on in the menu, next to the kill streaks. They work in every mode, and are off until you do. Abilities then lie on the field under a big sign. Walk over one to take it, and use it with its own button, or Y on a keyboard. You hold one at a time and have to use it before you can take another. Somebody who is splatted drops theirs. A place has a new one 12 seconds after somebody took it.

| Ability | What it does |
| --- | --- |
| Spring Shoes | You jump much higher for 8 seconds |
| Swap | You trade places with whoever you aim at |
| Grappling Hook | Pulls you to the wall you aim at, and on top of it when it is not too high |
| Leaf Blower | Blows people, paint and grenades away from you |
| Rubber Duck | Walks to the nearest rival and bursts. Shoot it to burst it early |
| Giant Paintball | Rolls straight on, over everybody and through blow-up bunkers |
| Bubble | A dome for 6 seconds. No paint gets in or out, but people do |
| Mirror | Paint that hits your front goes back for 3 seconds, and is yours from then on |
| Barrel | You look like a barrel until you shoot or are hit. It only works if you stand still |
| Hot Potato | Sticks to whoever you aim at and bursts after 10 seconds. They pass it on by running into somebody |
| Soap | A puddle on which nobody can stop or turn |
| Paint Face | Covers the screen of every rival who looks at you, for 4 seconds |

What abilities splat does not make a kill streak longer. Bots pick them up and use them too. A bot does not see through a barrel that stands still, and a bot with paint in its face sees nothing. There are none in the lesson for new players. All numbers are under Abilities in the console. The rules are in `abilities.ts`, what you see is in `client/abilities.ts`, and the signs are in `client/tricks.ts`.

## Coming back to life

You start far from everybody who can hurt you, never close to them, and best where nobody looks. You face the way with the longest view, and nothing can hurt you for 4 seconds, or until you shoot. A test plays matches on every level and counts how many lives end within five seconds.

## Speed

Splat aims for 60 frames per second on built-in graphics. With twelve people it takes about 150 to 190 draw calls, and the forest has the most triangles: about 1.1 million. From 8 metres on, a helmet is one thing to draw instead of six. Everything that shows up later in a match is drawn once below the ground while the place loads (`showRare` in `view.ts`), because a new kind of thing takes long the first time. Add yours there. `core/client/studio.ts` lowers the sharpness and effects when a device cannot keep up, and phones get a smaller picture of the paint and fewer plants.

Big Battle has rules of its own to keep up. The browser leaves out whoever is outside the picture or behind a wall (`inView` and `inSight` in `view.ts`), and the list shows the best of your own team. On the server bots take turns thinking from 17 players on (`CROWDED` in `sim.ts`). Movement checks the floor before updating height and vertical speed, so staying on the ground costs no extra network updates.

Without graphics acceleration there is no paint picture, no shadows and no small detail: `client/bits.ts` leaves out what is thin and makes plain boxes. `client/soft.ts` works out light and colour per corner instead of per pixel, and `client/pace.ts` keeps looking for the sharpest picture that still runs smoothly. Draw everything with one camera there: a second one made it many times slower.

## Checking the screen

`npx tsx games/splat/screens.ts` plays a bit of every mode on a PC and on a phone, sideways and upright, and tells which parts of the screen are on top of each other. It takes about twenty minutes. Put a mode behind it to play only that one.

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

In a mode with a goal, `goals.ts` tells a bot what is worth going to (`wishes`), and `bots.ts` weighs that against everything else. Not all of them want the same, so some stay to guard. With a brush they run straight at you, and they walk backwards from somebody who has one.

Difficulty levels are picked in the menu. Tune them, or Duplicate one to make your own, under Bots in the console. The built-in ones are in `library.ts`. Tactics follow from the first weapon of a class, so classes that you make in the console get fitting ones too.

`npx tsx games/splat/training.ts runner far=8` tells whether a class is played better with another number from `tactics.ts`. Without a number it tries them all, which takes long.

Two bright pops mean your paint hit somebody. A deeper splat means it hit you. On stereo speakers, listen left or right for other players firing and for paint hitting the walls. The paint sounds are recipes in `client/sounds.ts`.
