# Mind the Giraffe

Big trucks, silly loads and a small country at dusk. Hitch something, bring it home in one piece, and back it into a bay. Or take what somebody else is hauling. For 2 to 12 people and bots, best with 6 to 12.

Open `/truck?watch` on a TV to follow the drivers. The camera rises over the yard to show a delivery and follows the thief after a steal. The board shows how much each driver has earned.

## Playing

| | Drive | Hitch, steal | Boost | Hoot |
|---|---|---|---|---|
| Phone | Left thumb is the wheel, and the truck drives as long as it is down. **Back** brakes and goes backwards | Big button | Boost | Hoot |
| Computer | WASD or the arrows | Space | Shift | E or click |
| Controller | Left stick, which also drives | Lowest button | Right button | Left button |

T console, H how to play, Esc menu.

**Practice.** Before the first match a giraffe stands right behind you on a quiet road, with a yard close by. Take it, drive there and park it. After that the others drive too. It takes half a minute and nothing of it counts. It is in `practice.ts`.

1. **Pick a load.** The cards say what waits close to you, where it goes and what it pays. The big button hitches the one with the green edge, and yellow arrows and rings on the ground lead you to them. Every loaded truck around you shows what its load is worth, so you can also pick a victim.
2. **Follow the arrows.** The cards and your load show what it is worth before parking, including bonuses for the weather and for a giraffe that has never woken up. Gold gets no weather bonus.
3. **Park.** In the yard of your load you look down on your truck, and the arrows go around until your tail is in front of a bay. Then they turn green and point backwards: hold S or **Back**. The way you steer is the way the tail goes on your screen, and it straightens by itself when you let go. The gauge says how well it goes. A score of 90 pays 1.6 times as much and 99 or 100 pays double. The arrow next to the gauge says which way to steer. Whoever does not want to park holds the big button and gets half.

| Load | |
|---|---|
| Sleeping giraffe | Bumps, wild bends, hard braking and hooting wake it. Then it shakes your trailer for a while. The six Zs on the plate go out one by one before it wakes |
| Tower of jelly | Leans in bends, and loses a floor when it leans too far |
| Piano without a brake | It goes, and it does not stop |
| Tank of soup | Sloshes forwards and backwards and pushes you along. What spills is slippery for everybody |
| Enormous wheel | Fast and heavy, and its trailer swings wide |
| Box of fireworks | Every bump is a push, and a bang |
| The golden giraffe | Announced from the second shift on. Worth more than anything, and everybody knows where it is |

**Each other.** Drive next to the back of somebody's cab and press **Steal**. Stay there for a moment and the load is yours. They get a warning: boosting away or ramming you is how they keep it. Nobody can steal what was hitched less than five seconds ago, in the first moments of a shift, or in the yard where it has to go. With a load of your own you can still unhitch somebody. Driving right behind somebody pulls you along and fills your boost, and so does passing a small car with a hair between you.

**Yards and coins.** Only a few yards are open in a shift, three with up to seven people, so everybody meets. Every shift starts in another corner, and what is still on your truck then is paid in part. Coins lie on the roads between open yards, and dirt roads pay double. Letting go of a load takes a short hold of the button, so nobody drops one by accident.

**On the way.** A yard where nobody comes gets hungry, and then loads for it pay up to twice as much: a red word on the card and dollars on the map. A load that was stolen is worth more every time. Hitchhikers pay when you reach a yard, but only when you slow down for them. Geese walk over the road: hoot, or one of them gets into your cab and hoots by itself. And whoever is the fastest past a speed camera gets money for it.

**Trouble.** Stuck, upside down or in the river: a moment later you are back on the road with your load.

| Mode | |
|---|---|
| **Three shifts** (`evening`) | Dusk, then a night or a storm, then the rush hour where ordinary loads pay more. About six and a half minutes. Between shifts you can buy one of three things for your truck. The last third gets one for free. Skip the shop or choose your current gear to keep it at no cost |
| **One shift** (`shift`) | A rush hour of about two minutes, with the golden load. This is the one that other games can pick |

Whoever has the most money wins. Ties go to the most perfect parkings. Everybody gets a silly title at the end, for what they did most.

## Changing things

Everything can be changed in the console (T): the truck, the loads, what parking pays, the bots, the shifts and the country. The numbers are in [`spec.ts`](spec.ts), and what is different per load is in [`library.ts`](library.ts).

### A country

A level is text. x goes east and y goes south, in metres, before the scale of the first line.

```
size 800 560 1.18                 width, depth, scale
hill 290 70 190 30                x, y, radius, height
water 26 : 500 135, 503 210       width : the middle of a river
main 17 : harbour 130 462, . 205 482, cross 395 508, . 478 508 6 bridge
road 11 : harbour, . 72 425, town 118 272
dirt 8  : quarry, . 503 208 ford, plaza
place harbour The_Harbour harbour right
town 150 285 75 14                x, y, radius, how many houses
wood 190 90 120 90                x, y, radius, how many trees
thing windmill 326 404 60         something to steer by: what, x, y, and where it looks in degrees
# This is a comment
```

- A road is a name and a place per point. `.` is a point without a name, that only bends the road. A name that was there before needs no place: that is a crossing.
- After the place come the height, when it matters, and `bridge` or `ford`.
- Houses stand in rows along the roads of a town, with their front to the street, and the middle fills up first.
- Things are `lighthouse`, `windmill`, `church`, `mast`, `tower`, `barn`, `silo` and `wheel` (a big wheel at the fair). A hill can also have a height below 0: that is a pit.
- `place look Name_With_Underscores node side` makes a yard next to a named point, on the left or the right of the road. Looks are `harbour`, `town`, `hut`, `market`, `quarry`, `zoo` and `mill`.
- The land bends towards the roads by itself. Trees and houses keep away from them.

## Where things are

| File | What |
|---|---|
| `drive.ts` | How a truck and its trailer move, walls, and how good a parking is. The server and the browser run exactly the same |
| `approach.ts` | The way around a yard to a bay, for the arrows |
| `country.ts` | Makes the country from its text: roads, heights, yards, houses, and the way to a yard |
| `sim.ts` | The match: shifts, starting places, getting back on the road |
| `jobs.ts` | Loads that wait, hitching, stealing, parking, pay and the golden load |
| `cargo.ts` | What a load does on the way |
| `coins.ts`, `wayside.ts` | Coins on the road, and what else happens beside it: hitchhikers, geese and speed cameras |
| `contacts.ts`, `traffic.ts` | Trucks that touch each other, and the small cars |
| `bots.ts`, `arena.ts` | Bots, and matches between bots with one idea only: `npm run arena truck mode=evening` |
| `client/view.ts`, `world.ts`, `trucks.ts`, `loads.ts`, `shapes.ts` | The picture |
| `client/land.ts`, `roads.ts`, `sea.ts`, `town.ts`, `landmarks.ts` | The country: hills and fields, tar, water, houses and yards, and everything that you steer by |
| `client/junctions.ts`, `pools.ts` | Crossings with kerbs and side lines, and the light of lamps on the ground |
| `client/trail.ts`, `pickup.ts`, `prey.ts` | Arrows to where you go and the light above that yard, arrows and rings to loads that wait, and what the loads of others are worth |
| `client/plants.ts`, `props.ts`, `flock.ts` | Trees, crops, cones, fences and cows. `flock.ts` draws thousands of them at once and lets trucks knock them over, only on your own screen |
| `client/kit.ts`, `clear.ts` | The one picture that all walls and signs share, and how you look through what stands in front of your truck |
| `client/daylight.ts`, `rain.ts` | Every shift has its own light, from dusk to dawn, and rain that is snow in the mountains |
| `client/camera.ts` | Behind the truck, and above it in the yard of your load and when you go backwards |
| `client/show.ts`, `debris.ts`, `splat.ts`, `beams.ts`, `coins.ts` | Dust, sparks and splashes, pieces of a load that bursts, what sticks to your windscreen, headlamps, and coins |
| `client/motor.ts`, `radio.ts`, `synth.ts` | Motors and the sounds around you, songs, and the instruments for them |
| `client/glide.ts`, `steady.ts` | Keep other trucks smooth between two messages of the server, and your own when somebody bumps you |
| `client/hud.ts` | The screen: what you carry, the gauge for parking, warnings and all words above the road |
| `client/signs.ts`, `pitstop.ts`, `pictures.ts` | The cards of loads, the screen between two shifts, and the flat pictures on both |
| `client/map.ts`, `rules.ts`, `controls.ts`, `sounds.ts` | The maps, how to play, keys and thumbs, the hitch locking and the rising notes when you pick up coins |
| `practice.ts`, `client/between.ts` | Practice before a match, and smooth movement without a server |
| `titles.ts`, `achievements.ts`, `stats.ts` | The silly titles, what you can earn, and what the leaderboards count |
| `tests/driver.ts` | Somebody with a keyboard and slow hands who only follows the arrows. A test lets them park in every yard |
