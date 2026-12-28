# Whoosh

A big racing game: your own electric race car, with the camera behind it. Drift through the corners to fill your battery, boost to spend it, and surprise whoever is in front. For 2 to 12 people, and bots fill the empty places.

It is still being built, so `game.json` keeps it out of the menu. Its page works: `/games/race/`.

## Playing

The gas goes by itself. Steer with A and D or the arrow keys, brake with S, drift with Space, boost with Shift, and use what you found with E or a click. H opens the rules, T opens the console and Esc opens the menu.

- **Drift**: hold it while you steer into a corner. The car goes sideways and turns much tighter. The longer and tighter, the better the sparks: blue, orange, pink. Let go for a push and for battery.
- **The battery** also fills when you brake from high speed and when you drive right behind somebody. An empty one makes you a little slower, never more than that.
- **The start**: five red lights, and then they go out. Boost at that moment for a perfect start. Too early and you stand still.
- **Slipstream and wing**: right behind somebody you are faster. On some straights your wing opens when you are less than a second behind.
- **Surge**: pink arrows next to the fast way round. Stay on them and you lose a moment, but your boost is stronger and cheaper for 12 seconds.
- **Boxes** hold a Juice Can, a Traffic Cone, a Toy Car, an Airbag or a Safety Car. Whoever is behind gets better ones. A hit costs about a second.
- **Jumps**: tap Drift in the air for a trick that pays when you land.
- **Shortcuts** are faster and easier to get wrong.
- **Falling off** or standing against a wall: you are back on the road within a second and a half.

A **Grand Prix** is three races on three tracks, about seven minutes in all. Every place gets points, and the fastest lap one more. From the second race on, whoever has the most points starts at the back. **Quick Race** is one race, **No Items** is a Grand Prix without boxes, and **Free Driving** never ends. When the first one is there, the others have 14 seconds left.

The four cars differ a little: the Badger is heavy and fast, the Wasp turns best, the Otter fills its battery fastest and the Comet is good at everything.

## On a phone

The left thumb steers, anywhere on the left half. Pull it down to brake. On the right are Drift, Boost and Item. It works sideways and upright.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

- `drive.ts` is the whole car: grip, drifting, battery, walls, jumps and getting back. The browser runs it too, for your own car.
- `track.ts` turns the description of a track into numbers, and everything uses those: the rules, the bots, the map and the drawing. `tracks/` has the tracks, and `tracks/index.ts` says how to make one. `node --import tsx games/race/tracks/look.ts` draws them from above and says what is wrong.
- `order.ts` has laps, places, gaps, the slipstream and the wing. `contact.ts` is what happens between two cars. `items.ts` is what is in the boxes.
- `line.ts` works out the fastest way round. `bots.ts` drives along it with the same keys as everybody. The group `bots` in `spec.ts` says how well.
- `client/seen.ts` says where every car is at this moment. News about others is a moment old, and at 50 metres per second that is a whole car, so they are moved on along their curve.
- `client/view.ts` puts the world (`client/world/`), the cars (`client/cars/`), the camera, the effects and the sound together. `client/hud/` has everything on the screen, the keys and the thumbs.

All numbers for the feel of it are in `spec.ts`, and you can change them in the console while you drive. Changed how a car drives? `npm run arena race` says whether all four are still worth picking.
