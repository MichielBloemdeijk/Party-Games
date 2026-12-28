# Should've Taken the Bus

> Hidden for now: the way it plays is being rebuilt. The page still works at `/walk`, but the menu, Party and War leave it out. See `hidden` in `game.json`.

You and your friends missed the last bus with room for everybody. So you walk home, along a road at dusk, and the night bus drives right behind you. It never gets tired. For 2 to 12 people and bots.

The driver honks, picks the last one, and comes for them. Does he reach you? That costs a heart and you get a push. No hearts left? Then you have to get on. The last one who still walks wins, but alone in front your legs are gone in no time. If several walkers reach the last street, race to the snack bar. Your hearts still count, but now the bus keeps driving after every hit.

## Playing

One stick and three buttons. The screen says what the buttons do right now.

| | Walk | Big button | Second button | Third button |
|---|---|---|---|---|
| Phone | Left thumb, anywhere on the left | Step | Push | Arm in arm |
| Computer | WASD or the arrows | Space, or click | Shift, or right click | E, or middle click |

T console, H help, Esc menu.

- **Walking:** up is faster, down is slower. Let go and you stroll along by yourself, a bit slower than the bus. Press Step as the gold ring meets your feet and the button lights up. The little footprints above or below your legs show your streak. Five good steps in a row make walking about a third cheaper.
- **The final sprint** starts as the village flags come into view. Hold straight ahead and tap Step on two beats in a row for a burst of speed. Keep hitting the beat to kick off again. The high drum note marks each step.
- **Balance:** tired legs sway. When you lean over, step to that side, where the arrow points.
- **Together:** with three people around you walking costs half as much. All alone in front it costs the most.
- **Arm in arm:** the strong one pulls the tired one along, you share what you drink, and you hardly sway. When one falls, so may the other. When the other is almost finished, you can carry them.
- **Pushing:** a push may or may not make somebody fall. A trip, arm in arm, always works, and what was in their pockets is on the road then.
- **Hearts:** you start with a few, and the bus takes them one by one. A rescue close to the bus can earn an extra heart. You can have one extra by default.
- **The hunt:** a honk means that the bus is coming for somebody. A red target tightens around the last walker before the bus speeds up. Overtake somebody and the driver can switch targets. The mirror flashes red when the bus gets close. Then you all have a moment to breathe.
- **Snakes:** making somebody fall costs you a heart, and for a while nobody takes your arm. Everybody sees the snake next to your name.
- **Bottles and sandwiches** go into your pockets, and are used by themselves when your legs need it. The mirror at the top shows the bus, and it grows when the bus comes closer.
- **Your legs:** the bar by the foot shows how much is left. The ring under you is green behind others, out of the wind, orange alone in front, and white in between.
- **Look where you walk:** branches, bottles and loose bricks make you sway.

**On the bus** you are not out of the game. You come back as a crow, with a bottle for a friend or a peel for somebody else, as a car that drives by, or as a fan next to the road with a high five and a garden hose. The crow stays ahead of the windscreen, even when you fly back to the bus. Help three times before the final sprint and you get another chance to walk, once per round. On the long route a bus stop can also let a passenger off.

### Modes

| Mode | Time | What is different |
|---|---|---|
| **The Whole Way Home** (`evening`) | about 14 minutes | Bus stops to rest, and people get off again |
| **Around the Block** (`short`) | about 5 minutes | Three warnings and no returns at stops |
| **One More Street** (`dash`) | under 4 minutes | Two warnings. This is the round for a [War](../war/README.md) |

### What the road brings

Every part of the road has its own moment. The settings of a level say which ones it can have.

| Moment | What happens |
|---|---|
| Hill | Up costs legs, down goes a bit too fast by itself |
| Rope bridge | The more people on it, the more it swings |
| Tunnel | One lamp for everybody, and holes in the road |
| Farm dog | It loves sandwiches. Otherwise it takes the last one, and somebody has to chase it away |
| Storm | Walk arm in arm, or behind somebody |
| Left or right | The road splits in two, with a ditch in between. The bus takes one side, and the other side is free of it. The biggest group also decides what comes after |
| Shortcut | Faster, but only for the first few |
| Piano | It has to come along, with at least two people. When the bus hits it, the driver is furious |
| Cows | They have all the time in the world |
| Mud | There is a dry path, for about one person |
| Rain | It costs legs, but one umbrella keeps two or three people dry. Whoever holds it gets a heart |
| Level crossing | Bells, barriers, a train. Whoever is in time is ahead. Everybody else waits at the barrier, and the bus slowly rolls up to them |
| Petrol station | Coffee: new legs, and every step is a good one for a while |
| Kebab van | The best food on the road, but only two portions. You eat for eight seconds, and a push takes it out of your hands |
| Friend on a bicycle | Takes one of you along for a while |

The evening goes along with it: a low sun at the start, then dusk, a night with stars, and first light over the last street, where the whole village is out of bed to cheer.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `road.ts` | Makes the road, and knows where everything on it is |
| `move.ts` | Walking, balance and the beat, the same on the server and in the browser |
| `acts.ts` | What every button does right now. The rules, the screen and the bots all ask this |
| `moments.ts` | The moments, and what people on the bus can do |
| `sim.ts` | Warnings, arms, falling, the bus, the end and the order |
| `client/path.ts` | Bends the road through the landscape. The rules only know a straight road, with `x` along it and `y` to the right of its middle |
| `client/air.ts`, `client/night.ts` | The light of the evening: sky, sun, fog and stars, street lamps and the headlights with your long shadows |
| `client/land.ts`, `client/ground.ts`, `client/flora.ts`, `client/dressing.ts` | The landscape, made in pieces of 30 metres while you walk: ground and road, plants, and buildings and moments |
| `client/bus.ts`, `client/crowd.ts`, `client/finale.ts` | The bus with its driver, the village at the end, and the finish: ribbon, counter, chips |
| `client/view.ts`, `client/hero.ts`, `client/props.ts` | Camera, mirror, people and things |
| `client/hud.ts` | What this game adds to the shared screen: the road below the mirror, your legs, and what people say |

**How the bus keeps it exciting.** It never drives further behind the last one than `gap` metres, so there is always somebody in danger. It also knows how many people should be left by now, and hurries a bit when there are too many. That is why a match takes about as long with 3 people as with 12.

**Being kind or not.** `arena.ts` plays whole matches with people from selfish to saint, and with simple tricks such as sprinting all the way. `tests/balance.test.ts` checks that the tricks never win, and that neither only taking nor only helping always does. `npm run arena walk` compares more.

**Laws in a war.** All of them work, except Musical Statues: here you stroll on by yourself and the bus keeps coming, so nobody can stand still. `law` in `sim.ts` tells the rest what it has to know.

**Another moment:** add its name to `MOMENTS`, `TITLE` and `ZONE` in `road.ts`, what it does in `moments.ts`, what bots do with it in `bots.ts`, and how it looks in `client/dressing.ts`.
