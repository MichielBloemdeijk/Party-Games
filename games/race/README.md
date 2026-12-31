# Whoosh

A big racing game: your own electric race car, with the camera behind it. Drift through the corners to fill your battery, boost to spend it, and surprise whoever is in front. For 2 to 12 people, and bots fill the empty places.

On the TV, open `/race?watch`. The camera pulls back for a close pass and swings around the winner at the finish. The board follows the cars lap by lap and shows Grand Prix points between races.

## Playing

The gas goes by itself. Steer with A and D or the arrow keys, brake with S, drift with Space, boost with Shift, and use what you found with E or a click. H opens the rules, T opens the console and Esc opens the menu. With a controller: the left stick steers, the lowest button drifts, the right one boosts, the left one uses an item and the left trigger brakes.

- **Drift**: hold it while you steer into a corner. The car goes sideways and turns much tighter. The longer and tighter, the better the sparks: blue, orange, pink. Let go for a push and for battery, and the car straightens out by itself. Boost within half a second after a drift and you get a free kick, bigger with better sparks.
- **Snaking**: small drifts from side to side on a straight. Every one gives a push, so it is faster if you stay off the walls. Good bots do it too.
- **The battery** also fills when you brake from high speed and when you drive right behind somebody. The fuller it is, the harder a boost pushes, so little sips in between are worth less than one good boost. An empty one makes you a little slower, never more than that. What does not fit in a full one gives you a push instead. The bar around your car shows it.
- **Small batteries** lie in a snake on the straights. Every one is a sip, and it is back a second after somebody took it, so going out of your way for them is up to you.
- **Golden batteries** fall out of the sky in front of whoever has nobody near for a few seconds. Every one is a big sip and a small push, until you are back among the others.
- **Shoving**: boost into the side of somebody and they slide away, and part of their battery is yours. The same person can not be shoved again right away.
- **The last lap**: boosting is cheaper, the boxes refill faster and whoever is behind gets more help. In Quick Race and Grand Prix, the leader can no longer find a Juice Can. A race of one lap does this in its last third.
- **The start**: five red lights, and then they go out. Boost at that moment for a perfect start. Too early and you stand still.
- **Slipstream and wing**: right behind somebody you are faster. On some straights your wing opens when you are less than a second behind.
- **Surge**: pink arrows next to the fast way round. Stay on them and you lose a moment, but your boost is stronger and cheaper for 12 seconds.
- **Jumps**: tap Drift in the air for a trick that pays when you land.
- **Shortcuts** are faster and easier to get wrong.
- **Falling off**, standing against a wall or driving the wrong way: you are back on the road within a second and a half.

### What is in the boxes

Whoever is behind gets the strong things more often. A hit costs about a second, and never two right after each other.

| Item | What it does | What you do against it |
|---|---|---|
| Juice Can | A big gulp for your battery, and a push | |
| Traffic Cone | Lies on the road behind you and stops one Toy Car on contact | Drive around it |
| Toy Car | Chases whoever is in front of you | Drop a cone when the warning appears, use an Airbag or boost to buy time |
| Airbag | Takes the next hit, for 9 seconds | Wait |
| Tow Drone | Pulls you along the road until just behind the car in front, and the very last one gets carried one car further. Only for whoever is far behind, or all alone | |
| Safety Car | Drops in front of the leader, who has to slow down, just like whoever is close behind | Waiting fills your battery, so boost when it leaves. There is never more than one |

### Modes

A **Grand Prix** is four races on the four tracks of a cup, about nine minutes in all. You choose the cup, and it always starts at its first track:

| Cup | Tracks | What they share |
|---|---|---|
| **One Day Cup** | Gate Crash, Siesta, Red Canyon, Harbour Lights | One day out, from the first flight to the last ferry. Fast, with long straights to overtake. Look for Dave, who missed his flight |
| **Wild Cup** | Frostbite Pass, Jungle Temple, Deep End, Hot Lap | Ice, stone, water and fire. High roads, and one big moment on each |
| **Shrunk Cup** | Aisle Be Back, House Party, Bath Time, Nap Time | You are ten centimetres tall. Everywhere is one place where the road is too small for everybody |
| **Make-Believe Cup** | Loop Island, Pop-Up, Pea Soup, Fake Moon | Nothing is what it seems. Drifts and stunts |

Every place gets points. The fastest lap earns one more for a driver in the top ten. Tied on points? The best finishes decide, then the most recent finish. From the second race on, whoever has the most points starts at the back.

**No Items** is a Grand Prix without boxes. You can still collect batteries. **Quick Race** is one race on a track you choose. **Free Driving** keeps timing laps without a finish.

**Double Trouble** is one race with faster box refills. You carry one stronger item at a time. One press launches two Toy Cars at the next two drivers. If only one driver is ahead, both toys chase them. Drop cones during the warning and they land in a line behind you, where each can stop one toy. Drop them at other times and they spread out to catch passing drivers.

When the first one is there, the others have 22 seconds left, and the last one over the line gets a moment too before the points. Whoever is still driving then also gets a place and a time.

The four cars differ a little, and the Car page in the menu shows how: the Badger is heavy and fast, the Wasp turns best, the Otter fills its battery fastest and the Comet is good at everything.

People can come and go at any moment. Once everyone has crossed the line, new arrivals join at the points screen and enter the next race. Returning through the menu while the points are on screen keeps your place and time. Whoever joins halfway starts at the back, and the car of somebody who is away goes on slowly and is in nobody's way.

Before the first race there is a short practice: a corner to drift through, a full battery to spend, and cars to overtake. Is it empty before you got past one? Then you get another.

Steering help keeps you on the road a little, and stops you from turning too far when you hold a key too long. When you do not steer at all it still brings you round, but slowly: `calm` in `spec.ts`. It is on at first, and everybody turns it off for themselves in the menu.

## On a phone

The left thumb steers, anywhere on the left half. Pull it down to brake. On the right are Drift, Boost and Item. It works sideways and upright.

For tilt controls, use a secure connection and open **Gyro steering** in the game settings. Hold the phone straight, tap **On** and allow motion if asked. Tilt left or right like a steering wheel. A small dead zone keeps your car straight. Tap **On** again to centre the wheel. Putting your left thumb on the stick takes over steering, including while braking. Gyro steering starts off each time you open the page.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

- `drive.ts` is the whole car: grip, drifting, battery, walls, jumps and getting back. The browser runs it too, for your own car.
- `track.ts` turns the description of a track into numbers, and everything uses those: the rules, the bots, the map and the drawing. `tracks/` has the tracks, and `tracks/index.ts` says how to make one. `node --import tsx games/race/tracks/look.ts` draws them from above and says what is wrong. `tracks/shots.ts <track> <folder>` takes pictures all round one of them, as a player sees it, and says what the place costs to draw.
- `cups.ts` says which tracks make a Grand Prix together. A track made in the console has no cup, and then the tracks without one take turns. `client/hud/cups.ts` turns them into the cards of the menu.
- `order.ts` has laps, places, gaps, the slipstream and the wing. `contact.ts` is what happens between two cars. `items.ts` is what is in the boxes.
- `line.ts` works out the fastest way round. `bots.ts` drives along it with the same keys as everybody. They take a shortcut now and then, or as often as its `often` says, for a fork. The group `bots` in `spec.ts` says how well, and `spread` how much they differ: every bot has strong and weak points and its own side of the road, and keeps those for the whole match. Every level is equally hard on every track: `bots` of a track in `library.ts` makes them a little faster or slower there, and `tests/bots.test.ts` measures how far the best of five is behind a perfect driver, on new tracks too. It also drives every shortcut.
- `practice.ts` is the lesson before the first race. `achievements.ts` and `stats.ts` are what you can earn and what the leaderboards count.
- `client/sounds.ts` has the clicks of a charging drift, the two thumps of the suspension on landing, and the bubbles when a car hits water.
- `client/music.ts` plays the music, all of it notes in code. In `client/music/` every cup has a file with its tune and a band for each of its tracks, only data, and `writer.ts` turns that into notes. House Party and Nap Time have a tune of their own. `sounds.ts` has all instruments.
- `client/seen.ts` says where every car is at this moment. News about others is a moment old, and at 50 metres per second that is a whole car, so they are moved on along their curve.
- `client/world/` has one file for every place, and `place.ts` there says what such a file has to give. It can bring up to 20 boards of its own with `signs` from `paper.ts`, which are only in the picture while that place is there. What holds a cup together, such as Dave, a left sock and the inside of a room, is at the end of `shapes.ts`.
- `client/view.ts` puts the world (`client/world/`), the cars (`client/cars/`), the camera, the effects and the sound together. `client/cars/jolt.ts` is how a car and its driver react to a knock, with springs. `client/things.ts` draws what is in the boxes and the small batteries. `client/hud/` has everything on the screen, the keys and the thumbs: `tower.ts` is the order on the left, `behind.ts` warns for what comes from behind, `ring.ts` is the battery around your car, `say.ts` is the one place where words wait for their turn, so two never cover each other, `photo.ts` is the photo finish, `film.ts` the little film on the start card, `garage.ts` the pictures of the cars in the menu and `table.ts` the points between two races.

All numbers for the feel of it are in `spec.ts`, and you can change them in the console while you drive. Changed how a car drives? `npm run arena race` says whether all four are still worth picking.
