# Breach

Dwarf clans and the wall between them. All clans dig, forge and build on their own part of a mountain, without seeing the others. Then the wall falls, and they fight until one clan is left. For 4 to 12 people in 2, 3 or 4 clans, best in one room, because you have to talk.

## Playing

WASD walk, Space dash, left mouse button dig and fight, right mouse button bow, Q bomb, 1-6 forge, 7-9 build, scroll to zoom, H how to play, T console, Esc menu.

- **Everything you dig up** goes to one pile for the whole clan, and what you forge is only for you. The host can change both in the menu: shared or personal. The pile pays for gear as well as for barricades, spikes and turrets. The best stuff is near the wall and in the corners.
- **Your own core** brings you back for as long as it stands. After that, you stay a ghost for the rest of the round.
- **As a ghost** tap a name to cheer a teammate or boo a rival. Your ghost pops up over their head and you follow them for three seconds. You can send another one if you are still out. Ghosts never change the fight. Before the wall falls only your clan can see your cheers.
- **A bit of spying**: you hear them dig right behind the wall, and a peek shows their side for a moment.
- **The last stand**: after a while everybody comes back one last time, all cores go out, and the cave comes down from the outside to the middle. So every round ends with a fight.
- **Four mountains**: The Old Mountain, Lava Mountain, The Great Cavern (a large open middle, so more bows) and The Honeycomb (many small caves with thin walls). Each works for 2, 3 and 4 clans.
- **Lava** burns and slows you down. Dig around it, dash over it, or put a barricade on it: that is a bridge for everybody, until a bomb hits it. Whoever knocks you in gets the knockout.
- **Surprises** before the wall falls: an earthquake opens tunnels, and a gem vein appears and flashes on the map. The same for every clan, at another moment every round. The host can turn them off.
- **Bots** play with the same controls and only know what their clan knows. In a clan of two or more they differ: a rusher only forges gear and goes for the enemy core, a builder stays home with turrets and barricades, and a mixed one does both. With people in the clan, they leave them a shared pile until there is plenty.

## On a phone

Sideways shows more, but upright works too. The left stick walks, and the right one aims, and digs and fights when you push it further. Tap the button of the bow or the bomb for the closest enemy it can reach, or drag it to aim, with a line that shows where it goes. The row at the bottom shows what you can make and can stay open while you play, and a tap on the map puts a building there. See `client/touch.ts` and `client/strip.ts`. Phones get simpler shapes and no shadows, and any device that can't keep up draws less by itself (`keepUp` in `client/view.ts`).

## Skins

The host picks a skin in the menu: dwarves in the mountain, penguins in the ice, or astronauts on an asteroid. It changes looks, sounds and words, and never the rules. `client/skins.ts` has the names and colours, `client/looks/` the shapes and `client/sounds.ts` the sounds. All texts are written for the dwarves, and `say` puts them in the words of the other skins. Names and colours that you change in the console win from those of the skin.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those: `cave.ts` digs a new mountain every round, the same for every clan. What makes a mountain special are settings of its level (`honeycomb`, `cavern`, `streams`, `pools`), so you can mix them in the console. In the code lava is a `HAZARD`, and `client/hazard.ts` draws it. `events.ts` has the surprises. `forge.ts` says who pays and what it costs. `client/` has the view, screen, sounds and rules text.

The server keeps the real map and sends every clan only the part it can see (`seen` in `sim.ts`), so nothing about the other side's rock and buildings is in the browser. The positions of players are synced to everybody, and only hidden on the screen.
