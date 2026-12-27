# Flare

Conquest of a galaxy in which everybody moves at once, for 1 to 12 people plus bots.

## Playing

The rules are under How to play (H) in the game. Click a fleet and then a marked system. 1-8 build, Z undo, Space next fleet, Enter done, C whole galaxy, X cancel, V another look, T console, Esc menu. Drag to move the view and scroll or pinch to zoom.

There are two looks. Everybody picks their own in the menu, and they show the same things:

- **Galaxy**: glowing stars, traffic on the lanes, and planets that circle around.
- **Clear**: a quiet background, solid colours for the empires, larger fleets and improvements that stay in place. White marks below a fleet count its strength. They turn grey when it has moved, and the ring of a fleet that can still move glows.

**Phones and tablets.** Tap a fleet and then a marked system. Drag with one finger to move the view, pinch to zoom, and tap an empty place to cancel. Next fleet and Whole galaxy have their own buttons, and tapping something to build tells what it does.

## The rules, and why

- Every hexagon is a star system. Fleets, supplies and protection only travel along the hyperspace lanes between systems.
- Systems connected to your Capital earn energy. Each planet has room for one improvement, which then orbits the star: mining world, shield world, fortress world or hypergate.
- The balance follows Antiyoy, and every difference needs a good reason. Fleets of strength 1 to 4 cost 10 to 40 and have an upkeep of 2, 6, 18 and 36, mining worlds only grow outwards from the Capital, and an empire that cannot pay loses all its fleets. Whoever loses their Capital loses all energy and gets a new Capital elsewhere, as long as they have two connected systems.
- Shields and fortresses protect your systems up to 2 lanes away, cost 10 and 20, and are destroyed when captured. That is cheaper and wider than towers in Antiyoy, because a system has about 3 lanes and not 6 neighbours. With the original numbers, bots that built them won less.
- Storms work like the trees in Antiyoy: they make a system worthless, spread to empty systems, and pay a little when a fleet clears them. Wrecks become storms after a round. The odds are in the settings under World.
- Factions are off. Turn them on in the console under World.
- Hypergates are expensive, and lead to every other gate, also those of enemies. Capturing one opens the network.
- In the mode Black Hole Flares, the black hole flares every few rounds in a direction that is announced beforehand. Fleets there lose strength unless a shield covers them.
- After the final round (60, a setting of the mode) only the largest empire survives.
- If somebody leaves, the computer plays for them after 10 seconds. When they come back, they get their empire and plan back.

## Everybody at once

All players plan in secret, and all plans are carried out at the same moment, so being fast never helps. The strongest fleet gets a contested system, equally strong ones go back damaged, and protection counts as it is after everybody has moved. These rules are in `resolve.ts`, and must never depend on the order of the claims. The mode One by One lets people move after each other instead.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `map.ts` | Makes the galaxies and their lanes. They are different in every match |
| `rules.ts` | Reach, protection, supplies and prices, shared by server, bots and screen |
| `resolve.ts` | What happens when all plans are carried out |
| `storms.ts` | How storms spread |
| `sim.ts`, `drafts.ts` | Planning, rounds, flares and winning, and what an empire may do in its plan |
| `bots.ts`, `minds.ts` | How bots choose their orders, and the numbers that decide what they care about |
| `foresight.ts` | How Expert bots compare plans by guessing what their neighbours do |
| `training/` | Bots playing each other without a screen, for [ratings and training](#training-the-bots) |
| `client/` | Models and the two looks (`art.ts`), stars, planets and lanes (`systems.ts`), borders (`board.ts`), camera and effects (`view.ts`), panels and sounds |

## Training the bots

Bots know only what every player can see, and get no extra energy. Easy, Medium and Hard make mistakes, each less often than the one before. Expert makes 12 plans every round, and picks the one that holds up best against what its neighbours are likely to do.

| Command | What it does |
|---|---|
| `npm run bots` | Lets all levels play 1000 matches against each other and two older bots, and prints their ratings. Add a number for more matches |
| `npm run bots tune quick 20` | Improves the numbers of a mind in `minds.ts` for 20 generations, and prints better ones. Nothing is saved |

**Shields and fortresses.** The bots know how good Antiyoy players use towers: near the enemy before the attack comes, without overlap, on choke points and mining worlds (`grid` and the numbers below it in `minds.ts`). Expert bots that do this win about 6 out of 10 matches against the same bots without it. `training/versus.ts` compares two bots, also with other rules.

200 points of difference means that the stronger one wins 3 out of 4 duels. Rate the bots again after changing the rules.
