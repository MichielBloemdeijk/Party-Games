# Two Seats

A heist for an evening with friends. Small crews rob the same building at the same time, and every getaway car has one seat less than its crew. For 2 to 12 people and bots, best with 6 to 12.

## Watching on TV

Open `/heist?watch` on a shared screen. The board shows the loot in each car in thousands of dollars, then switches to each person's total at payday. The camera follows the robbery, the fight for the last seat and the chase. Tap the camera button to follow a particular player.

## Playing

One stick and three buttons. The big button does whatever the screen says: grab, let go, open, get in, pull out, and so on.

| | Move | Do it | Dash, throw or heave | Whistle |
|---|---|---|---|---|
| Phone | Left thumb, anywhere on the left | Big button | Second button | Small button |
| Computer | WASD or the arrows | Space, E or click | Shift or right click | Q |
| Controller | Left stick | Lowest button | Right button | Left button |

T console, H how to play, Esc menu.

**Practice.** Before the first match a piano stands on the road, a few steps from your own car. Grab it, somebody of your crew takes the other side, and you bring it to the car together. Then the alarm rings: get in, because there is one seat too few. The car leaves, somebody stays behind, and it begins again. From then on the others race you for the last seat, and you can pull somebody out. A balloon says what comes next and with which button. It takes a minute at most, nothing of it counts, and it is the same for both modes.

**Quiet, one minute.** Until the alarm, everybody carries whatever they can to the car in the colour of their crew. Loot goes in by itself once it is close. Too much noise brings the alarm early, and the bar with the bell below the clock shows how close that is. The star marks the prize: the one big thing that every crew wants. It stands about as far from every car.

**Alarm, about half a minute.** The guards run and the cars wait. The alarm sets the seat count for each crew. There is one seat too few, but always at least one. If people joined late, extra passengers can sit along the sides at the back. Any car will do. Once every seat is taken, only 13 seconds are left.

- **Pull out.** Press fast to pull somebody out of a full car. It is quicker together.
- **Hold tight.** Whoever is pulled presses fast to stay in. From a seat you can also kick everybody away.
- **Belts.** A belt gets looser all the time, so sitting down early is risky. Whoever still brings loot during the alarm gets a tight one.

The last moment goes in slow motion, the doors slam shut, and everybody sees who was left behind.

**The cars leave.** They drive around the building with the police behind them. From a seat you steer around the bins and throw things at the police. Everyone steering shares the wheel. The arrows on the phone stick turn with the road. When the police gets you, loot falls out. Whoever has no seat can hold on to a bumper, or stays behind, throws traffic cones and picks up what falls on the road. When the road is empty, the whistle turns into **Shortcut** (Q). Use it once to cut ahead of the richest car still in town. You can try for the bumper or throw a cone. Once your car jumps the roadblock, even people on the bumper are safe. The cars meet on the bridge. A car without anybody in it stays, with all its loot.

**The money.** What is in a car is shared by its crew. A seat pays the full part, a bumper 60% and staying behind 30%. Whoever carried something gets half of its value on top when that car gets away, and 40% of that when left behind. Your own money adds up over the robberies, and the richest thief wins. Ties go to the biggest take in the last robbery, then a seat, then a bumper, then the fewest arrests.

| Mode | |
|---|---|
| **Three Robberies** (`evening`) | Three buildings with new crews every time, about six minutes |
| **One Robbery** (`job`) | One building, about two minutes. This is also the big game that the [War](../war/README.md) can pick |

**Finding a route.** Walk straight through the entrance in front of your car for a first pickup. Every crew has a clear path back out. The open halls connect the street doors, so you can go around a guard. Look for an unlocked way through before picking a lock for a shortcut.

**Master key.** Tap the map or press M to follow the route. Walk over the floating gold key to give your crew access to every locked door, including the vault. Tap **Unlock** at the door. You can still pick locks without the key. Carrying loot or hearing the alarm switches the route back to your car.

### Things to do

Nobody has a fixed role, so a crew can split up as it likes.

- **Carry.** Big things take two or three people. One can drag them, very slowly. Everybody who holds on pulls in their own direction, also people of another crew. With as many hands as the others, it goes into your car.
- **Open.** Picking a lock is quiet, and faster together. Three dashes are quicker and loud. The vault takes longest.
- **Look out.** A guard needs a moment to be sure of what he sees. Watch the light on the floor. It reaches farther during the alarm. A whistle sends him to where you are. A dash, something thrown or the goose makes him see stars.
- **Cheat.** At another car, check the price and the time. Tap **Steal** and stay close. You take the most valuable thing you can carry alone, or the most valuable heavy item if that is all they have. The crew gets a warning as soon as you start. Finish and the horn brings guards and raises the noise bar. You can also give fresh loot to another crew for a 30% tip. Stolen goods pay no tip. The red telephone sends the guards to the richest crew.
- **Mind the beams.** Lasers go on and off, first of all in front of the vault. Breaking one is loud and wakes up every guard nearby.
- **Run through things.** A dash goes right through a desk or a table. That is quick and loud, and sometimes there is money in it. Large rooms have one big thing in the middle, such as a sphinx, a fountain or a pool table. It breaks as a whole, and everybody hears that.
- **Turn off the lights.** The fuse box stops the cameras and the lasers for a while, and guards see less.

Caught people are never out: they wriggle free, a friend helps them, or after five seconds they are back at their car.

### Loot

| | |
|---|---|
| Alone | Bag of cash, alarm clocks, old vase, painting, golden duck, crown, and an angry goose that bites everybody, guards too |
| With two | Tea trolley that keeps rolling, sofa with a guard asleep on it, chandelier, fish tank that spills on the floor, piano that everybody hears |
| With three | Statue, safe, dinosaur bones |
| The prize | A dinosaur in the museum, a grand piano in the villa, the wedding cake in the hotel, and gold in the bank |

A bump against a wall costs a part of the value and makes noise. Sliding along it costs nothing.

## Changing things

Everything is in the console (T): loot, buildings, guards, seats, times and shares. A building has rooms, locks, guards, cameras and a list of what may be inside, such as `piano 2, goose 1`. With `crews` on `stay`, everybody keeps the same crew for all robberies.

In the [War](../war/README.md) most laws count here too. When a sneeze or the end of the music blows you away, you let go of the piano, and whoever trades places keeps a bag but not a piano.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `place.ts` | Makes a building: rooms, doors, loot, guards, the road and the cars. Out of several tries it keeps the one where every crew is about as close to the loot |
| `keys.ts`, `client/keys.ts`, `client/route.ts` | Crew key placement, the gold key stand and live floor plan |
| `ground.ts` | What is in the way right now, what can be seen from where, and the way to somewhere |
| `body.ts` | Big things that turn, slide and bump, and where the people around them stand |
| `move.ts` | Walking and dashing, the same on the server and in the browser |
| `guards.ts` | Guards, cameras and lasers: seeing, hearing, chasing |
| `getaway.ts` | Seats, pulling and kicking, the drive with bins and police, bumpers and traffic cones |
| `sim.ts` | The rest of the rules: carrying, tasks, the stages and the money |
| `practice.ts` | Practice before the first match |
| `bots.ts` | Bots. They look for what pays most for the time it takes, help each other carry, and all have another moment at which they run to the car |
| `client/view.ts` | Puts everything on screen and moves the camera. The scene at the car door is the stage `door` |
| `client/watch.ts` | The TV camera and crew scores. `floor.ts` and `hearing.ts` keep the floor plan and sounds the same for players and viewers |
| `client/building.ts`, `client/rooms.ts`, `client/furniture.ts` | How the building looks. Every kind of room has its own floor, walls, furniture and lamps |
| `client/walls.ts` | Walls and cupboards that go down when they stand between you and the camera |
| `client/showpieces.ts` | The big thing in the middle of a large room |
| `client/sounds.ts` | The lock tumblers, the cash drawer, shattering glass, cameras and alarms |
| `client/scuffle.ts` | How people pull and hold on at a car door |
| `client/finale.ts` | The bridge at the end, and the cage with who was left behind |
| `client/pictures.ts` | The three pictures that explain the game |
| `client/street.ts`, `client/mirror.ts` | The wet street and what it mirrors |
| `client/glow.ts` | The light. For each building it works out once where the light of every lamp comes, as a small picture that all materials read. The alarm and the police come on top of that |
| `client/things.ts`, `client/cars.ts` | Loot and cars |
| `client/beams.ts` | Torches, lasers, smoke, water and glitter |
| `client/hud.ts` | What this game adds to the shared screen: cars with seats, prices, noise, and who was left behind |

**Why are all doors two squares wide?** Everything walks over the corners between the squares. A way that is free there always has room for a piano, so nothing that can be taken gets stuck, and the bots need only one map.

**Why does the page build nothing by itself?** The building is one text in the state (`packPlace`). The page reads it once for every robbery, and then only the locks and the cars change.

The tests in `tests/` check that every building can be robbed and left, that robberies end in time with a place for everybody, and that none of the simple tricks in `arena.ts` (standing still, waiting at the car, only stealing, only small things, only shoving) beats a crew that does everything. `npm run arena heist` compares more.
