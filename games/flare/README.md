# Flare

Conquest of a galaxy in which everybody moves at once, for 1 to 12 people plus bots.

## Playing

A match is **Burning Suns**: twelve rounds, about ten minutes. Everybody plans in secret, and then it all happens at once, as a short film.

1. **Send your fleets.** Click a fleet and then a marked star. You take every star you land on. Before you move, a bolt shows energy per round, a question mark warns that a rival can match you, and a flame warns that the destination will burn this round. A red shield shows the defence you can beat now. Twin blue rings show where fleets can join, with their new strength. A thick arrow shows the order: white for a free star, red inside for an attack, and dashed when two of your fleets join. Your fleet stays where it is until everybody moves, and a pale copy stands where it will be. The mark there tells what will happen, with the strength you get: a tick when it is yours, a question mark when somebody else can get there too. A skull on your own star means that an enemy can take it.
2. **Buy something.** In Burning Suns and Burning Sides everyone, including bots, can buy a single fleet, a mine for more energy or a shield. To attack a defended star, buy another fleet on one that can still move, then send the stronger fleet. Each purchase raises the price of the next one.
3. **Watch the suns.** A flame counts down to a burst. The star at the center disappears even under a shield, so move your fleet away or cool that sun with a card. Inside the burning line, a blue shield marks a star that survives and a small flame marks one at risk. Place a shield where it can save several nearby stars.
4. **Pick a card**, every second round. They are better when you are behind. A sun that somebody cools down never swells again: it stays white, with frost on it.

**Practice.** Before a match, for as long as everybody needs: a tiny galaxy with one fleet of yours and one weak star next to it. Send the fleet, press Done, and you have seen a whole round. Nothing in there counts. Campaigns have no practice. `practice.ts` makes the tiny galaxy, and its numbers are `PRACTICE` in `spec.ts`.

**The final round is a gamble.** More suns start to flicker, with a question mark. Half of them burst, and nobody knows which.

After round 12 the largest empire wins. Tied leaders compare energy. If that is equal too, they draw. Then the whole match plays once more in a few seconds, with a line for everybody and the moment that decided it. The first match shows you what to do, step by step, and its first round is longer.

Your fleet attacks with its strength plus any card bonus. The strongest nearby fleet, Capital or shield protects the defender, with bonuses for nebulas and cards. Defence wins ties. Strength 4 breaks through even a stronger defence. The board shows the first three and you. Tap it to see everybody.

Everything works by mouse and by touch. Drag to move the map, scroll or pinch to zoom, click an empty place to cancel. The galaxy button shows the whole map. The fleet button jumps to your next fleet and counts how many still have a move. The menu is in the corner. On a keyboard, use 1-3 to build in Burning Suns and Burning Sides or 1-8 in the other modes. Z undoes, Space selects the next fleet, Enter finishes your plan, C shows the whole galaxy, X cancels and H shows how to play.

With a controller, the left stick moves a ring that lands on systems and fleets by itself. The confirm button chooses and the back button cancels. The right stick moves the map, and the lower shoulder buttons zoom. The arrows go through the buttons and the shop, and the left stick goes back to the map. The left button undoes, the top button goes to your next fleet or skips the film, the left shoulder shows the whole galaxy, and the right shoulder means done.

**Reading the shop.** Hover, focus or hold an item to see its cost, upkeep and effects, even when it costs too much. A hold leaves your plan alone. Tap to choose it and see a short reminder. In your very first round only the arrows speak. Selecting it highlights the systems where it can go. The energy panel shows your balance and the change per round. It shows income, upkeep, mines built and open mine sites in every mode. Tap the green swirl for the storm rules.

## Burning suns, and why

- **Suns prefer the largest empires** (`greed`), burst every second round, and reach twice as far in the last third. So a big lead is never safe. The place and the moment are known three rounds ahead, so it is a plan and not bad luck.
- **The first sun swells in free space**, close to as many empires as possible. Everybody sees what a burst does, and nobody is punished for a good first turn.
- **The last round still matters** (`doubts` and `doubtful`). Flickering suns can appear in any empire, large or small. A question mark means the star might disappear. Move valuable fleets away or protect the surrounding stars.
- **Nobody is ever out.** A Capital can't burn. Whoever loses it gets another one, with a fleet. Every star counts for your place.
- Burning Suns and Burning Sides charge 1, 3, 7 and 12 energy per round for fleet strengths 1 through 4. These shorter matches use half the standard fleet upkeep, rounded up. Shields and mines each cost 1 per round. There are no storms.
- Select a fleet or buy one and look for twin rings. The merge label shows both strengths, the new strength and the new cost. Two single fleets cost 2 per round together. Merging them makes one strength-2 fleet costing 3 per round. Undo restores the previous bill. Keep enough energy for next round or you lose all fleets.
- All these numbers are under Nova in the console. `npx tsx games/flare/training/suns.ts` plays matches of computer players and says how often the leader at each moment also wins:

| Empires | After 1/3 | After 1/2 | After 2/3 | After 5/6 | Start of the last round |
|---|---|---|---|---|---|
| 2 | 51% | 53% | 60% | 68% | 69% |
| 4 | 37% | 42% | 42% | 64% | 66% |
| 8 | 16% | 25% | 33% | 53% | 58% |

These are 120 matches per group with Medium bots and the same three purchases as players. When several empires share the lead, the training script follows the first one in seat order.

Flare in a War is also Burning Suns, in ten rounds.

## The film

- After every round the screen plays what happened: all orders, all flights, the battles that matter most, the cards that change a sun, and the bursts. That is 5 to 20 seconds, and everybody can skip it. The lengths are under Film in the console.
- A battle has a stage of its own, above the star they fight for. `choreo.ts` says where every ship is at every moment, from the real sizes of the ships. A test checks that two sides never touch and that both stay in the picture, also on an upright phone.
- There are seven kinds of battles, from a duel to a siege, so that two in a row never look the same. The title names the star at stake, then says who took it, who held it or who turned back. Each side shows its role and strength. Large fights show up to three sides, including you if you fought and whoever won.
- Small ships shoot tracers, middle ones bolts and big ones beams. When nobody wins, both turn back.
- Fire looks like nothing else: every empire has a colour and a pattern of its own, and none is orange.
- What burns is on the map for the rest of the match.

## Skins

Whoever is host picks a skin in the lobby: Space, Sky pirates, Deep sea, Garden or Toy room. A skin changes how everything looks and sounds, never the rules. A campaign is always in space.

- `client/skins/skin.ts` says what a skin has to bring: ships, places, what bursts, buildings, sky, ground, the middle and music. Everything is made in code. Space has no skin, so nothing changes there.
- `/flare/?skin=pirates` (or `sea`, `garden`, `toys`) shows a skin only to you, to try it.
- Fleets wait beside their place in a skin, because a model hides more than a light does.
- Every skin plays the theme of the game with its own scale, speed, chords and instruments.

A quick glass note marks a selection. Two rising tones follow a move, with a low thump at the far end of a jump. A new turn has its own two chimes.

## Music

`client/music.ts` has one theme that goes on through the whole match: two leaps up into the open, and a slow fall back. While you plan there are long chords, small notes like stars, and now and then the tune. The low pulse comes in with ten seconds left to plan. At five the drum takes over from the tune. You hear both again during the film. It is silent when a sun bursts, and comes back with a new part. In the last third of the match, where suns reach further, it gets faster and darker. When everything has been told it ends in major.

In a campaign the calm music is for the map and the dark one for the finale. The pulse climbs an octave with ten seconds left in the finale, then another with five. The **Music** slider under **Settings** turns it off on this device, together with the tune of the lobby. `WAYS` has the patterns and `BAND` the instruments.

## The other modes, and why

- Every hexagon is a star system. Fleets, supplies and protection only travel along the hyperspace lanes between systems.
- Systems connected to your Capital earn energy. Each planet has room for one improvement, which then orbits the star: mining world, shield world, fortress world or hypergate.
- Narrow Lanes keeps an alternate route around every system. A single blocked star cannot cut the galaxy in two.
- In Last Empire you start with 14 energy. Blue giants earn 3 per round. Fleets of strength 1 to 4 cost 10, 20, 30 and 40, with upkeep of 2, 6, 14 and 24. If you cannot pay, you lose every fleet. Losing your Capital costs all your energy. You get a replacement Capital if you still have two connected systems.
- A mine costs 12 energy plus 2 per existing mine and produces 5 energy per round with 1 upkeep, for a net gain of 4. There is room for one mine per system. Start at the Capital or an adjacent system and expand along lanes from existing mines. Four mines and your seven starting systems can support a Dreadnought with 1 energy to spare if you have no other upkeep.
- Shields and fortresses protect your systems up to 2 lanes away, cost 10 and 20, and are destroyed when captured. That is cheaper and wider than towers in Antiyoy, because a system has about 3 lanes and not 6 neighbours. With the original numbers, bots that built them won less.
- Green swirls are storms. They block income until a fleet clears them for 3 energy. Spread stops when storms cover 12% of the map by default. Wrecks can still become storms after a round. The settings are under World.
- Factions are off. Turn them on in the console under World. The Guild pays 15% less for mines. The separate campaign idea still saves a quarter.
- Hypergates are expensive, and lead to every other gate, also those of enemies. Capturing one opens the network.
- In the mode Black Hole Flares, the black hole flares every few rounds in a direction that is announced beforehand. Fleets there lose strength unless a shield covers them.
- In Last Empire, Alliances, Black Hole Flares and One by One you win as soon as you hold 60% of all systems, together with your team (`dominion`, a setting of the mode). In Blitz that is 40% (`koTarget`). A bar at the top shows how close the largest empire is, and everybody hears it when somebody is 10% away. With bots, 96 to 100% of the empires that got there also won when the match went on. After the final round (60, also a setting) only the largest empire survives.
- If somebody leaves, the computer plays for them after 10 seconds. When they come back, they get their empire and plan back.

## Everybody at once

All players plan in secret, and all plans are carried out at the same moment, so being fast never helps. The strongest fleet gets a contested system. On a tie the leaders usually go back with one less strength, down to a minimum of 1. Protection counts as it is after everybody has moved. These rules are in `resolve.ts`, and must never depend on the order of the claims. The mode One by One lets people move after each other instead.

**Breaking a deadlock.** If Dreadnoughts tie head-on or race to the same star, the first clash damages both as usual. If the same ones tie there again in the next round, luck decides: with equal luck each has 40%, and in 20% nobody wins. The 4v4 marker on the map shows your chance, and the button in the controls takes you there. Merge a Scout into your damaged fleet to reach strength 4 and attack again. For a head-on fight, start at the end of the lane where you were. For a race, fly to the marked star from anywhere in range.

**Luck stays fair.** Whoever lost their last tie has 60% against 20% in the next one, and after two losses in a row 80% against nothing. Two empires with the same bad luck are equal again. A win starts the count again, and it counts for all your ties together. Luck only decides between equal Dreadnoughts, so a weaker fleet never wins by chance. A chance expires after one round. Overcharge can still win by making an attack stronger. The campaign keeps its own ranking rules. The numbers are `tieDraw`, `tieOnce` and `tieTwice` under World.

## The campaign

The mode Campaign: One Evening is Flare with the other games in it: four chapters, meant for about two and a half hours. The mode Campaign has twelve, for a few days. People can vote for more or fewer chapters while they play. The other modes don't change.

1. **Plan.** In secret, as always.
2. **Play.** Every second round there is a game first. The most contested sector picks it, and the laws of that sector count.
3. **Resolve.** All fleets move at once. The best third in the game fights one stronger this round, attacking and defending, and between equally strong fleets the finishing order decides.
4. **Law.** Whoever came last writes a law for that sector. A sector has at most two.

- Nobody is ever out: a Capital and the systems next to it can't be taken. Without the second part, simulated empires could end with 2 systems.
- Yellow stars and blue giants give energy for fleets, red dwarfs minerals for improvements, and nebulas science for ideas.
- After a chapter there are stars for systems, for more than half of a sector (double for all of it), for wonders and for secret goals. Later chapters are worth more. Whoever is last picks a rule for the next one.
- From chapter 2 the half of the empires with the fewest stars gets extra minerals and science every round (`aid`), so a campaign is not decided halfway.
- Chapter 2 opens science, ideas, deals and the market, and chapter 3 wonders.
- At the end there are two winners: most stars, and the finale. That is a battle in real time over the same galaxy, in acts, while the black hole eats it. The finale compares crowns, then surviving units. Whoever holds every place for 20 seconds ends the act, and wins the battle in the last one. Without any place your ships hit harder, and every place you take steals a tenth of the crowns of its owner. If both are tied, the game draws lots among those still tied.
- It needs two thirds of the people. After a 20-minute wait half can resume and keep playing. If they pause again, two thirds must return before the next restart. The computer plays for whoever is missing. Everything is saved after every step, so the server can stop in between, also for a night. If the host stops a campaign by accident, **Go on with the last campaign** in the lobby brings it back.
- After a chapter there is time to visit your ship and open the crates that it got. A ship with the right parts gives a little back: at most `shipGift` (2) of energy, minerals or science.
- Everybody also has a planet in the ship. Laws, sectors you won, finished wonders, wins and prizes from every campaign stand there. During a break a tap on a name or a Capital brings you to the planet of that person, when the ship is running.
- Every second chapter ends with a big game of a few minutes, such as Breach, and without laws.
- At the end everybody gets a prize, and there are graphs of the stars, systems, crowns and every game. They stay for half an hour, or until the host starts something new.
- **Watch on a big screen.** Open `/flare?watch` without taking a seat. The camera visits Capitals while everyone plans in secret and follows fleets when the orders play out. The standings show how many systems each player or team holds. During a film the scores wait for the outcome. Drag or zoom to move the camera yourself for a few seconds.

The games come from whichever other games are running and have `rounds` in their `game.json`, so start more than Flare alone: `npm run dev flare crumble splat`.

**The balance.** `npx tsx games/flare/training/campaign.ts 10 40` plays 40 campaigns with ten computer players who are not equally good at the games. One run of 40 says little, because the outcome varies a lot (8 to 28%), so use several seeds. Over 200 campaigns with a game every second round, the best of them became Emperor in 20%, where chance is 10%, and whoever led halfway won 49%. With a game every round the first number was 25%, every third round 16%. 

Whoever has the most stars should not also win the last battle too often. That was so in 33 to 39% of the campaigns, and the last four had no chance. The reason was not only that the largest empire started with more: neighbours in a crowded corner had to share the same places. Now every Capital has two places of its own (`lastPlaces`), and everybody has at least three fleets (`lastFleets`). Over 400 campaigns with ten empires the same one wins both in 17%, and by place in stars the chances to win the last battle are 17, 18, 15, 11, 12, 8, 6, 6, 3 and 4%. With seven empires it is also 17%, over 300 campaigns. `lastPlaces=3` makes it 24%. `npm run playthrough 8 campaign` plays them with the real games, restarts and people who walk away, and says what goes wrong. Add settings to try them, such as `every=3`.

## Where things are

Paths start in this folder, unless they start with `core/`, `games/`, `art/` or `scripts/`. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `map.ts` | Makes the galaxies and their lanes. They are different in every match |
| `rules.ts` | Reach, protection, supplies and prices, shared by server, bots and screen |
| `resolve.ts` | What happens when all plans are carried out |
| `suns.ts` | Which suns swell, what a burst does, and what the cards do |
| `film.ts` | What happened in a round, packed for the screen that plays it back |
| `forecast.ts` | What a plan will do as far as you can know, shown before you confirm |
| `storms.ts` | How storms spread |
| `sim.ts`, `drafts.ts` | Planning, rounds, flares and winning, and what an empire may do in its plan |
| `bots.ts`, `minds.ts` | How bots choose their orders, and the numbers that decide what they care about |
| `foresight.ts` | How Expert bots compare plans by guessing what their neighbours do |
| `campaign.ts`, `campaign-sim.ts` | The rules of the campaign, and how its rounds follow each other, with saving and waiting |
| `campaign-story.ts` | What is counted for the graphs, and the prizes that only the campaign has |
| `campaign-bots.ts`, `campaign-finale.ts` | What bots do with laws, ideas, deals and wonders, and how the galaxy becomes the map of the finale |
| `training/` | Bots playing each other without a screen, for [ratings and training](#training-the-bots). `campaign.ts` plays whole campaigns |
| `client/` | Suns and planets (`stars.ts`), ships (`fleets.ts`), borders and marks (`fields.ts`), shots and explosions (`effects.ts`), the camera (`view.ts`), the film of a round (`replay.ts`), how a battle is played (`choreo.ts`), the fire of a burst (`wall.ts`), the light behind ships (`trails.ts`), the match once more (`tale.ts`), the board (`ranks.ts`), the first turn (`coach.ts`), buttons and cards (`hud.ts`) and sounds. The `campaign` files are what a campaign adds |

## Training the bots

Bots know only what every player can see, and get no extra energy. Easy, Medium and Hard make mistakes, each less often than the one before. Expert makes 12 plans every round, and picks the one that holds up best against what its neighbours are likely to do.

| Command | What it does |
|---|---|
| `npm run bots` | Lets all levels play 1000 matches against each other and two older bots, and prints their ratings. Add a number for more matches |
| `npm run bots tune quick 20` | Improves the numbers of a mind in `minds.ts` for 20 generations, and prints better ones after every generation. Nothing is saved |
| `node games/flare/training/strategies.ts` | Plays simple strategies, like attacking early or building many shields, against Experts, and shows whether one of them always works |

**Shields and fortresses.** The bots know how good Antiyoy players use towers: near the enemy before the attack comes, without overlap, on choke points and mining worlds (`grid` and the numbers below it in `minds.ts`). Expert bots that do this win about 6 out of 10 matches against the same bots without it. `training/versus.ts` compares two bots, also with other rules.

**A single enemy.** Against one enemy, Experts attack early and build fewer mines (`BOLD` in `minds.ts`). With more enemies that only helps the others, so there they play as before.

200 points of difference means that the stronger one wins 3 out of 4 duels. Rate the bots again after changing the rules.
