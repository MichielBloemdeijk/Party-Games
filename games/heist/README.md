# Two Seats

A heist for an evening with friends. Small crews rob the same building at the same time, and every getaway car has one seat less than its crew. For 2 to 12 people and bots, best with 6 to 12.

## Playing

One stick and three buttons. The big button does whatever the screen says: grab, let go, open, get in, pull out, and so on.

| | Move | Do it | Dash, throw or heave | Whistle |
|---|---|---|---|---|
| Phone | Left thumb, anywhere on the left | Big button | Second button | Small button |
| Computer | WASD or the arrows | Space, E or click | Shift or right click | Q |

T console, H how to play, Esc menu.

**Quiet.** Until the alarm, everybody carries whatever they can to the car in the colour of their crew. Loot goes in by itself once it is close. Too much noise brings the alarm early.

**Alarm.** The guards run, the cars wait, and there is one seat too few. Any car will do. When all seats are taken you can pull somebody out, and from a seat you can kick.

**The cars leave.** They drive once around the building. Whoever has no seat can hold on to a bumper and lean away from the bins, or stays behind as a guard who throws traffic cones. A car without anybody in it stays, with all its loot.

**The money.** What is in a car is shared by its crew. A seat pays the full part, a bumper 60% and staying behind 30%. Whoever carried something gets half of its value on top when that car gets away. Your own money adds up over the robberies, and the richest thief wins.

| Mode | |
|---|---|
| **Three Robberies** (`evening`) | Three buildings with new crews every time, about nine minutes |
| **One Robbery** (`job`) | One building, three minutes. This is also the big game that the [War](../war/README.md) can pick |

### Things to do

Nobody has a fixed role, so a crew can split up as it likes.

- **Carry.** Big things take two or three people. One can drag them, very slowly. Everybody who holds on pulls in their own direction, also people of another crew. With as many hands as the others, it goes into your car.
- **Open.** Picking a lock is quiet, and faster together. Three dashes are quicker and loud. The vault takes longest.
- **Look out.** A guard needs a moment to be sure of what he sees. A whistle sends him to where you are. A dash, something thrown or the goose makes him see stars.
- **Cheat.** Take things out of the car of another crew. The red telephone sends the guards to the richest one. Or give them something: 30% of its value is yours at once, and nobody can take that away.
- **Turn off the lights.** The fuse box stops the cameras for a while, and guards see less.

Caught people are never out: they wriggle free, a friend helps them, or after five seconds they are back at their car.

### Loot

| | |
|---|---|
| Alone | Bag of cash, alarm clocks, old vase, painting, golden duck, crown, and an angry goose that bites everybody, guards too |
| With two | Tea trolley that keeps rolling, sofa with a guard asleep on it, chandelier, fish tank that spills on the floor, piano that everybody hears |
| With three | Statue, safe, dinosaur |

A bump against a wall costs a part of the value and makes noise. Sliding along it costs nothing.

## Changing things

Everything is in the console (T): loot, buildings, guards, seats, times and shares. A building has rooms, locks, guards, cameras and a list of what may be inside, such as `piano 2, goose 1`. With `crews` on `stay`, everybody keeps the same crew for all robberies.

The page [/looks](../../docs/how-it-works.md#looks) can draw it in pastel, as a comic, or at night with only your torch. In the [War](../war/README.md) most laws count here too. When a sneeze or the end of the music blows you away, you let go of the piano, and whoever trades places keeps a bag but not a piano.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `place.ts` | Makes a building: rooms, doors, loot, guards, the road and the cars. Out of several tries it keeps the one where every crew is about as close to the loot |
| `ground.ts` | What is in the way right now, what can be seen from where, and the way to somewhere |
| `body.ts` | Big things that turn, slide and bump, and where the people around them stand |
| `move.ts` | Walking and dashing, the same on the server and in the browser |
| `guards.ts` | Guards and cameras: seeing, hearing, chasing |
| `getaway.ts` | Seats, bumpers, bins and traffic cones |
| `sim.ts` | The rest of the rules: carrying, tasks, the stages and the money |
| `bots.ts` | Bots. They look for what pays most for the time it takes, help each other carry, and all have another moment at which they run to the car |
| `client/building.ts`, `client/things.ts` | How the building and the loot look |

**Why are all doors two squares wide?** Everything walks over the corners between the squares. A way that is free there always has room for a piano, so nothing that can be taken gets stuck, and the bots need only one map.

**Why does the page build nothing by itself?** The building is one text in the state (`packPlace`). The page reads it once for every robbery, and then only the locks and the cars change.

The tests in `tests/` check that every building can be robbed and left, that robberies end in time with a place for everybody, and that none of the simple tricks in `arena.ts` (standing still, waiting at the car, only stealing, only small things, only shoving) beats a crew that does everything. `npm run arena heist` compares more.
