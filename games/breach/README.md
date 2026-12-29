# Breach

Dwarf clans and the wall between them. All clans dig, forge and build on their own part of a mountain, without seeing the others. Then the wall falls, and they fight until one clan is left. For 4 to 12 people in 2, 3 or 4 clans, best in one room, because you have to talk.

## Watching on TV

Open `/breach?watch` on a shared screen. While the clans prepare, the camera follows the wall and counts down to its fall. Even when a clan buys a peek, the TV gets only the shape of the wall. Once it falls, the camera follows the fight. Tap the camera button to follow a particular player.

## Playing

WASD walk, Space dash, left mouse button dig and fight, right mouse button bow, Q bomb, E the wheel of the forge (or 1-6 forge, 7-9 build), scroll to zoom, H how to play, T console, Esc menu. In the menu three small plays with your own dwarf show how the game goes (`client/story.ts`).

- **Walk up to rock and hold to dig.** The corners mark the block in reach. The line at the bottom shrinks with each hit.
- **What you dig up goes into your bag.** It counts when you bring it home, to the core or the forge. It holds 24, and 12 more with every better pickaxe. With any room left a whole treasure still fits, but a full bag holds no more. Whoever is knocked out drops it for anybody to take. After the wall falls every knockout by another clan leaves a bit extra, so holding off a raid pays for the repairs. So every trip is a choice: home now, or a bit more. The best stuff is near the wall and in the corners.
- **The pile** pays for gear as well as for barricades, spikes and turrets. It is for the whole clan, and what you forge is only for you. The host can change both in the menu: shared or personal. Wood and stone lie close to every hall. When you miss something, the forge takes three of what you have most for each one of it, but gems you have to find.
- **Follow the floor arrows home** when your bag fills or you can make better gear. Hold a slice of the wheel to see what it does. Release to choose or slide into the middle to cancel. The price includes any swaps you can afford. Try to buy something too expensive and the middle shows what you still need.
- **A good fort takes more than one raid.** Running at turrets with a few people costs you more than them. Go again while they repair, or take your time: arrows reach further than a turret and slowly wear down walls and turrets, and a few bombs open a wall. A core you have to break with your pickaxe: a bomb does only a little to it, and arrows nothing.
- **Stand in your own barricade** and no sword or arrow gets to you until they break it, but you can get to them.
- **Shooting slows you down**, also in the cart. So nobody can run away and shoot forever.
- **Red circles warn of blasts.** Dash clear before a bomb goes off, even your own. A thin ring in your clan colour means a safe throw by a teammate.
- **Kegs of powder** stand in the rock. Hit one and it blows a hole a moment later, in the rock and in whoever stands next to it. One keg lights the next.
- **Your own core** has the striped bar. It brings you back after 4 seconds for as long as it stands. Nobody can hurt you for the first 1.5 seconds, unless you hit first. While you wait you watch the closest fight of your clan. Every third of it that somebody breaks heals their clan and drops loot next to them. When it is gone, everybody in the clan gets full health and three more lives, and they hit twice as hard while another core still stands, also walls and cores. Only their arrows hurt people no more than before. So a clan without a core still has a chance to break through. After that, you stay a ghost for the rest of the round.
- **As a ghost** tap a name to cheer a teammate or boo a rival. Your ghost pops up over their head and you follow them for three seconds. You can send another one if you are still out. Ghosts never change the fight. Before the wall falls only your clan can see your cheers.
- **The mine cart** stands on the old railway that runs from your hall to the wall. The rock covers most of it. Dig along the rails and the cart rolls after you. Stand next to it and your bag goes in, up to 60 for the whole clan. Walk into it towards home and it brings everything home by itself, unloads and comes back. A full cart leaves by itself. Keep turrets off your own rails. The preview turns red there.
- **Ride the cart** by dashing into it and steering along the rails. It is a lot faster than running, so it gets you away from hunters, or back at a clan that came too far. Another dash takes you out, and at the end of the rails you just walk on. Ride all the way home and the cart unloads as you step out. It runs over enemies on the way.
- **Rob or stop a cart**: once the wall is down, an enemy who stands next to a cart takes what is in it. Not while somebody rides it: hit them with a sword or a bomb to throw them out. An enemy barricade on the rails stops it too. In the last stand the load falls on the floor.
- **A bit of spying**: you hear them dig right behind the wall, and a peek shows their side for a moment.
- **The wall falls** and nobody can move or get hurt for a few seconds, because everybody goes to look at it. Whoever stood next to it is thrown back.
- **An arrow** and a glowing trail on the floor show the way to their core. When your own core is under attack they point back to it instead.
- **The last stand**: after a while everybody comes back, all cores go out, and the cave comes down from the outside to the middle. What was left of a core turns into lives: one for every third. So hitting a core counts, also when it doesn't break, and every round ends with a fight. The hearts next to the names say how many lives everybody has.
- **Rounds**: the first clan with two rounds wins the match, and Quick Raid is only one round. The lights under the name of a clan are the rounds it has won, and the card and the end of every round say the score.
- **Four mountains**: The Old Mountain, Lava Mountain, The Great Cavern (a large open middle, so more bows) and The Honeycomb (many small caves with thin walls). Each works for 2, 3 and 4 clans.
- **Lava** burns and slows you down. Dig around it, dash over it, or put a barricade on it: that is a bridge for everybody, until a bomb hits it. Whoever knocks you in gets the knockout.
- **Surprises** before the wall falls: an earthquake opens tunnels, and a gem vein appears and flashes on the map. The same for every clan, at another moment every round. The host can turn them off.
- **The last blow** is shown again to everybody from close by, in slow motion. Then you see the winners in their hall.
- **Bots** play with the same controls and only know what their clan knows. They need a moment to choose at the forge, and easy ones longer than hard ones. They ride the cart to get away or to strike, rob and block the carts of others, and send their own home when it is full.
- **A clan of only bots** often picks one way to play together, and good ones always do. A raid goes for the enemy core at once. A fort builds turrets and walls around its own core, and goes out when most of the others are down. Archers shoot from far and stay out of reach of swords. Otherwise, and always with people in the clan, they differ: a rusher only forges gear and goes for the enemy core, a builder stays home with turrets and barricades, and a mixed one does both. With people in the clan, they leave them a shared pile until there is plenty.

**Practice.** Before the first match you stand at home with timber in front of you, the forge next to you and somebody of another clan behind the rock. A balloon says what comes next and with which button: dig, make a sword from the wood, and fight. After that they come for you, and their core is close by. It takes a minute at most, and nothing of it counts. It is the same for all modes and in `practice.ts`.

## On a phone

Sideways shows more, but upright works too. The left stick walks, and the right one aims, and digs and fights when you push it further. Tap the button of the bow or the bomb for the closest enemy it can reach, or drag it to aim, with a line that shows where it goes. The button with the hammer opens the wheel with everything you can make, and after a building you tap on the map where it goes. See `client/touch.ts` and `client/wheel.ts`. Phones get simpler shapes and no shadows, and any device that can't keep up draws less by itself (`keepUp` in `client/view.ts`).

## Skins

The host picks a skin in the menu: dwarves in the mountain, penguins in the ice, or astronauts on an asteroid. It changes looks, sounds and words, and never the rules. `client/skins.ts` has the names and colours, `client/looks/` the shapes, `client/sounds.ts` the sounds and `client/music.ts` the music. All texts are written for the dwarves, and `say` puts them in the words of the other skins. Names and colours that you change in the console win from those of the skin.

A pick leaves a short rattle of loose rock. In the ice the same hit crunches and crackles, and on the asteroid it has two pulses like a drill. The shorter knock means keep digging. A shower of fragments means the block gave way.

## Music

All skins play the same tune in `client/music.ts`. The dwarves have it low, with open fifths and a hammer on the beat. For the astronauts it floats, with long echoes and small notes that go round. The penguins have a music box that waddles. It is calm while you dig, silent when the wall groans and falls, quicker in the fight, and in minor for the last stand. In the last ten seconds before the cave starts to fall and again as the safe ground runs out, the drum answers itself. At five seconds the bass gets a high echo. When the match is over you hear the start of the tune once more, and it ends high. It is much quieter than the sounds of the game, because those tell you something.

The **Music on** button in the lobby turns it off on this device, together with the tune of the lobby. Under Musical Statues there is only the march of the law. `STYLES` has the notes of every skin and `BANDS` the instruments.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those: `cave.ts` digs a new mountain every round, the same for every clan. What makes a mountain special are settings of its level (`honeycomb`, `cavern`, `streams`, `pools`), so you can mix them in the console. In the code lava is a `HAZARD`, and `client/hazard.ts` draws it. `events.ts` has the surprises. `forge.ts` says who pays and what it costs. `bots.ts` is what one bot does, and `tactics.ts` how a clan of them plays together. `npm run arena breach` lets those ways to play fight each other, see [Testing the balance](../../docs/balance.md). `rails.ts` lays the railway, `stepCarts` in `sim.ts` moves the carts, and riding is in `move.ts`, because the browser predicts it. `client/` has the view, screen, sounds and rules text: `rock.ts` makes the mountain out of the blocks, `lamplight.ts` lets every lamp shine through the tunnels but not through the rock, `greatwall.ts` is the wall that falls (the graphics card moves the same stones that stood there), `cavein.ts` the roof that comes down at the end, `decor.ts` and `tracks.ts` what people left behind in the tunnels, `slash.ts` the arcs of the weapons, `rubble.ts` everything that rolls, `fallen.ts` the bodies of whoever is knocked out, `pointers.ts` the arrows (they measure every panel and stay off it), `faces.ts` the pictures of everybody in the lists and the lobby, and `impact.ts` says what you see, hear and feel of everything that happens.

The server keeps the real map and sends every clan only the part it can see (`seen` in `sim.ts`), so nothing about the other side's rock and buildings is in the browser. The positions of players are synced to everybody, and only hidden on the screen. The TV uses a separate map subscription (`publicView` in `sim.ts`). After the wall falls, it receives the common map with the same hidden ore as every player.
