# Making maps for Splat

For people and for agents. It says what kinds of maps there are, what each kind needs, and how to find out if yours has it without playing for hours.

## How to work

1. **Pick a kind** from the table below, and one sentence that says what is special: "one street, and you can go over the roofs". Look at the maps we have first. A new map needs another skeleton, not another colour.
2. **Draw only the skeleton**: homes, lanes, buildings, doors. No barrels, no crates.
3. **Ask the questions**: `npx tsx games/splat/maps.ts <level> matches=0` takes seconds. It says what does not fit the kind and where. A new map gets its kind in `kindOf` in `layout.ts`, or try one with `kind=lanes`.
4. **Show it to somebody** before you polish it. A plan of the map is enough to see that it feels like another one.
5. **Add cover**, and then let bots play it: `npx tsx games/splat/maps.ts <level>`. That takes minutes, on one core.
6. **Walk through it yourself** at eye height, in every room and lane. Pictures from above hide what is wrong: walls that all look alike, a view that is too long, a room where you are lost.
7. Run the tests. They ask every built-in map the questions again.

There is no total score, on purpose. A sniper lane is good on a map with three lanes and bad in a training house. Good answers mean that nothing is broken. They do not say that it is fun.

## Kinds of maps

| Kind | What it needs | Known from | Ours |
| --- | --- | --- | --- |
| Close quarters | Rooms with two or more doors, no long views, short lives | Shipment, Killhouse | The Killhouse |
| House | Eight rooms or more, three doors for each, a roof to get onto, a garden around it | Rainbow Six | The Lodge |
| Three lanes | A long one for snipers, a middle that leads to both others, a tight one. Two sites | Dust II | Dry Crossing |
| Street | One risky open street, houses on both sides to go through, over and behind | Call of Duty, Karkand | Main Street |
| Line | Long and narrow, one place after the other, two ways through everywhere | Metro | Ferry Terminal |
| Maze | Rows that cut every view, many small loops | Shoot House | Container Yard |
| Fort | One place that is worth holding, and no way to close it off | Castle maps | The Keep |
| Open country | No walls, but something to hide behind everywhere | | Pine Hill |
| Large | Several villages with ground between them, checkpoints that make a front | Battlefield | Paintburg |
| Basic | Small and flat, understood in one look. Two are enough | Paintball fields | Speedball, Little Dock |

**Size**: about 60 squares of floor for every player. Small maps want close kinds. Three lanes need 700 squares or more, or the lanes are too close together to be a choice.

## What makes a map work

**Lanes.** Three or four ways next to each other in the middle, each with its own character: long or short view, narrow or wide, low or high. A few links between them, so that you can change your mind. With a link everywhere there are no lanes.

**The middle.** It does not have to be a block with things around it. A street, a yard inside a house, a gate or a hall are middles too. Whoever holds it should get choices, not a win.

**The edge.** A free path all around is the easiest mistake: every map becomes a box with things in it, and walking along the wall is always right. Let buildings stand against the edge, 6 metres deep or more. Forests, gardens and tiny maps can have it.

**Views.** Know the longest one, and put it there on purpose, in one lane. Doors that are in line make a view through the whole house, so shift them. From the best place you should see less than half of the field.

**First contact.** On a map with lanes both teams should have a few seconds to choose a way. When they see each other sooner, the way was chosen for them.

**Rooms.** Two doors at least, three is better, and a window to shoot through. One way in means that whoever sits there wins, or cannot leave.

**High places.** Two ways up or more, something to hide behind, and something they do not see. A `3` in a house is a chimney: cover below and on the roof. A `4` is a wall that nobody climbs.

**Cover.** It goes where people cross open ground, not in an even pattern. Leave some places bare: crossing them is a risk that you take.

**Landmarks.** Everybody should be able to say where they are: "behind the blue bus". Houses and rooms get their own colours by themselves.

## One map for many modes

A place does not become good for a goal because there is a letter on it. Give the map a few places with three ways in, and use them for everything:

- **Checkpoints and Hot Spot** (`P`): three ways in or more, some cover, and not visible from a home. A few seconds from each other, so that you can choose, but cannot hold them all.
- **Flags** (`F`): in front of home and not in it, with one way to get there and other ways to get out.
- **Team modes** (`S`): another place to come back.
- **Everybody for themselves**: loops, and no dead ends. Nobody starts in the corner of a small room.

**Coming back.** A team comes back in one place as long as it is safe, so that both sides know where to expect each other. When an enemy gets close, it moves to the `S` or the home that is far from enemies and rather near teammates, never to where the other team comes back. The number is `homeSafe` in the console. An `S` needs a wall in front, two ways out, and may not see another one. With flags a team always comes back at home, because that is where its flag is.

This is for people who camp in front of a home. Bots don't, and between bots we measured no difference.

## Drawing

Every character is 2 by 2 metres. The whole list is in the [README](README.md#levels). What helps to know:

- Without `flip` the other half is the same, turned around: the lane on your left is on their left too. With `flip` it is a reflection: a long lane is long for both. Use that for lanes and sites with a name.
- Every row has to be just as long. A row that is too short is filled up on the right, and on a reflected map that is the middle.
- `w` is a thin wall, `d` a door, `W` a window and `,` the floor of a room with a roof. Whatever stands in the room gets the same roof.
- The last rows meet their own other half. Two rows of walls there become a double wall.
- `^` and the other slopes begin at the height of what is before them. Two make 2.5 metres, which is a roof.
- A crate (`x`) is cover for who crouches. A barrel `O`, a hedge and a block from `2` up hide somebody who stands.
- A row of 3-high blocks of six by two in a village is drawn as a bus.

## What the numbers are worth

The questions are in `judge` in `layout.ts`. Published numbers for this are rare, and are about other games with other speeds. So most limits are our own estimates, set by looking at maps that work and maps that do not. Change one when you have a reason, and say so in your pull request.

The bots find dead corners, unfair sides, places where people get stuck, and lanes that nobody takes. They do not know fun, they do not camp, and they take the short way more often than people. Paintburg is only partly checked: big matches take long.

`apartness` says how different two skeletons are: ways, widths, rooms, views, size. Below 0.4 they play the same. Speedball and Little Dock are just above it, which is fine for the two basic ones.

## Sources

- The Level Design Book: [balance](https://book.leveldesignbook.com/process/combat/balance), [typology](https://book.leveldesignbook.com/process/layout/typology), [flow](https://book.leveldesignbook.com/process/layout/flow), [cover](https://book.leveldesignbook.com/process/combat/cover), [metrics](https://book.leveldesignbook.com/process/blockout/metrics)
- [Deathmatch map design: the architecture of flow](https://www.gamedeveloper.com/design/deathmatch-map-design-the-architecture-of-flow) and [Analyzing level layouts in competitive FPS](https://www.gamedeveloper.com/design/analyzing-level-layouts-to-improve-level-design-in-competitive-fps)
- [Call of Duty map analysis](https://www.patrickaryan.com/cod-analysis-project.html), [how spawns flip](https://mitchcactus.co/blog/call-of-duty/call-of-duty-spawn-flips-how-to-master-them/) and [Hardpoint](https://www.callofduty.com/guides/multiplayer-modes/call-of-duty-modern-warfare-iii-play-modes-guides-hardpoint)
- [Dust II](https://en.wikipedia.org/wiki/Dust_II), and [a guide to its lanes](https://bo3.gg/articles/dust2-guide)
- [New maps in Rainbow Six Siege](https://toronto.ubisoft.com/behind-the-wall-modernizing-maps-in-rainbow-six-siege-x/)
- [Battlefield 3 maps](https://battlefield3mapguide.blogspot.com/) and [Strike at Karkand](https://battlefield.fandom.com/wiki/Strike_at_Karkand/Battlefield_2)
