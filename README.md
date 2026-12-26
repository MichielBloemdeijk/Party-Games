# Party games: Crumble, Splat and Flare

Crumble (working title) is a top-down knockback brawler on a floor that falls apart. Splat is a 3D paintball shooter, [described below](#splat-the-3d-paintball-game). Flare is a [galactic strategy game](#flare-the-space-strategy-game). TypeScript, Three.js and Colyseus.

## Playing with friends

1. Double-click `Start Crumble.bat`, `Start Splat.bat` or `Start Flare.bat` on the host PC. Any of them runs all games, and must stay open. Starting another one too only opens its page.
2. If Windows Firewall asks, allow access on private networks.
3. Friends on the same network open the address shown in the lobby, for example `http://192.168.1.20`. Type the `http://` too: `https://` does not work. There they pick a game and see how many people are in each.

Each game has its own lobby, and all can be played at the same time. The buttons at the top of the menu switch between them.

Each game also has its own host, who picks the level, mode and bots, starts matches and has the console (T). The first person there is the host. When the host leaves, somebody else in that game takes over. Whoever plays on the PC that runs the server can always press Take back host in the menu; it never happens by itself, except after a reload or lost connection of a few seconds.
Someone who joins during a match can set up in the menu and then press Join match.

## Developing

```powershell
npm run dev
```

Play at http://localhost:5173 (the games are at `/crumble`, `/splat` and `/flare`). Pages update when code changes. When the rules of a game change, only that game restarts.

| Command | What it does |
|---|---|
| `npm run dev flare` | Runs only Flare. Every copy takes the next free port and shows its address, so several people or agents can work side by side |
| `npm run restart flare` | Builds Flare again and restarts it in a running `npm start`, while the other games play on |
| `npm test`, `npm run typecheck` | All checks |
| `npm run record` | Records the reference matches again, after a deliberate change to the rules |
| `npm run export` | Settings, levels and network format as JSON, [for other engines](docs/porting.md) |

Two copies of the same game in the same folder save console edits to the same file, so don't edit in both. Give one of them another place with the environment variable `SAVE_DIR`.
Node 26 is installed inside the project. For a fresh install, run `npm install` and then `npm run setup`, which works with older Node versions too. `Start Crumble.bat` does this by itself.

Want to help? [CONTRIBUTING.md](CONTRIBUTING.md) explains how to set up, share a change and add a game.

## Where things are

`core/` is what all games share. Every folder in `games/` is one game. The core never uses a game and games never use each other, so you can change or even rewrite one without touching the rest. A test guards this.

| Path | What it does |
|---|---|
| `core/shared/` | Lobby, teams and rounds (`match.ts`), the settings system (`store.ts`, `fields.ts`), common player fields (`schema.ts`), hexagons |
| `core/server/index.ts` | The front door: one address for everything, with every game in its own process behind it |
| `core/server/room.ts` | Networking, hosts, permissions and saving |
| `core/client/session.ts` | Joining a game and everything that then works the same |
| `core/client/` | Menu, console, characters, sounds, and the first page (`chooser.ts`) |

Every game has the same parts:

| Path in `games/<id>/` | What it does |
|---|---|
| `game.json`, `cover.jpg` | Name, description and picture for the first page |
| `game.ts` | Tells the server what to run |
| `spec.ts` | Every setting that exists, with its default, limits and help text |
| `library.ts` | The built-in weapons, classes, levels, modes and so on |
| `schema.ts` | What is synced to the players |
| `sim.ts` | The rules. No networking or graphics |
| `move.ts` | Player movement, run by both the server and the client's prediction (not in Flare) |
| `bots.ts` | Bot behaviour |
| `port.ts` | What other engines need, and the reference match |
| `index.html`, `client/` | The page |
| `tests/` | Its tests |

## Adding things

- **Weapon, class, skin, level, obstacle or mode:** press Duplicate in the console (T), or add an entry to `library.ts`.
- **New setting:** add a field to `spec.ts` and read it where it matters. The console control, syncing, limits and saving come for free.
- **New behaviour** (homing shots, teleport, capture zones): add a setting for it in `spec.ts`, then its code in `sim.ts` or `move.ts`.

Console edits are saved in `saves/`, one file per game, as differences from the built-in library. Delete a file to go back to the originals.

The next sections are about Crumble, so their paths are in `games/crumble/` unless they start with `core/`.

## Obstacles

Crates, explosive barrels, rocks, pillars and hedges are listed in the console under Obstacles. For each kind you set how many bombs, shots or dashes break it (0 = never), its size and height, whether it stops shots and shields against explosions, and whether it explodes itself. Duplicate one to make a new kind.

- Place them with the painter under Levels, or write their letter in the level's Map text: `C` crate, `B` barrel, `R` rock, `P` pillar, `H` hedge.
- Levels without a Map text can scatter them with `random obstacles`.
- An obstacle falls with the tile below it. Broken ones return next round, or after `obstacle regrow` seconds of the mode.
- The rules are in `sim.ts`, the art in `client/obstacles.ts` (Modern) and `obstacleSprite` in `client/sprites.ts` (Retro).

## Ghosts

If you are knocked out in a mode without respawning, you float around as a ghost until the next round. A boo (click, Space, or the Boo button) pushes everybody close by a little, without damage or credit. Everything about it is in the console under World, including a switch to turn it off.

## Phones and tablets

Touch controls appear by themselves when the screen is touched, and disappear when a mouse or keyboard is used. Holding the phone sideways shows the most.

- Left thumb: move. Right thumb: aim, and push further out to shoot. A quick tap on the right shoots at the nearest enemy.
- Bomb: tap to throw at the nearest enemy, or drag to choose where it lands. Drag back to the middle to cancel.
- Dash and Wall: tap to use them the way you are moving or aiming, or drag to choose another direction. A see-through preview shows the result: white is fine, red if you would fall or the wall does not fit. Drag back to the middle to cancel.

The code is in `client/touch.ts`.

## Looks: Modern and Retro

Every player picks their own look with the switch at the top left of the menu, or with V during a match. It changes graphics, animations, sounds and menus on that device only, and is remembered.

- `client/look.ts` lists the looks and says what each one has to provide. `client/view.ts` decides what is where, a look only decides how it is drawn, so game features never need to know about looks.
- Modern: `client/modern.ts` (arena, weapons, effects) and `core/client/models.ts` (characters, helmets, hats, guns).
- Retro: `client/retro.ts` (pixel grid, palette) and `client/sprites.ts` (all pixel art, drawn in code).
- Sounds for both are made in `core/client/audio.ts`. The heavy Modern ones (guns, hits, explosions, dash) are recipes in `core/client/blast.ts`: change a number to change the sound.
- Guns are drawn and heard by what they do (pellets, explosion, range, fire rate), so new weapons from the console get fitting art by themselves. New skins combine a body, face, hat and colours, and appear in both looks.

The body parts and animations of the Modern characters come from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg (CC0, free to use). The originals are in `art/kaykit`; `node scripts/pack-models.mjs` makes the small files the game loads. `python scripts/pixel-font.py` makes the retro font.

**Without graphics acceleration** (a browser setting) everything is drawn by the processor. `core/client/device.ts` detects that, and both looks then switch to lighter drawing: fewer pixels, simpler light and tiles, soft spots instead of real shadows. On top of that, `View.pace` lowers the quality in steps on any device that cannot keep up. The menu then also explains how to turn acceleration on (`core/client/hint.ts`).

## Splat, the 3D paintball game

A second game on the same foundation: first person, with towers, ramps, bridges, windows and cover. Start it with `Start Splat.bat`, or open `/splat` on the same address.

WASD move, Space jump, C crouch (hold, or press to switch: see the menu), Shift dash, left mouse shoot, right mouse or Q grenade or zoom, E bunker, R reload, 1-9 class, V camera (first person or over the shoulder), F framerate, T console, Esc menu. Touch controls appear by themselves.

Its own parts, besides those every game has: `level.ts` and `solids.ts` turn a level map into blocks and say what they stop. `client/` has the camera, controls, field and screen.

Levels are text maps in `games/splat/library.ts` or the console. Each character is a square of 2 by 2: `.` floor, `1` to `5` a block of that many levels, `>` `<` `^` `v` a slope, `=` a bridge you can walk under, `W` a wall with a window, `o` and `O` barrels, `x` a crate, `A` to `D` team starts. Jumping gets you up one level, so higher places need steps or a slope.

Bots have difficulty levels, picked in the menu. Tune them, or Duplicate one to make your own, under Bots in the console. The built-in ones are in `games/splat/library.ts`.

The paint sounds are recipes in `games/splat/client/sounds.ts`: change a number to change the sound.

## Flare, the space strategy game

Conquest of a galaxy in which everybody moves at once, for 1 to 12 people plus bots. Start it with `Start Flare.bat`, or open `/flare` on the same address. The rules are under How to play (H) in the game.

- Every hexagon is a star system. Fleets, supplies and protection only travel along the hyperspace lanes between systems.
- Systems connected to your Capital earn energy. Each planet has room for one improvement, which then orbits the star: mining world, shield world, fortress world or hypergate.
- The balance follows Antiyoy, and every difference needs a good reason. Fleets of strength 1 to 4 cost 10 to 40 and have an upkeep of 2, 6, 18 and 36, mining worlds only grow outwards from the Capital, and an empire that cannot pay loses all its fleets. Whoever loses their Capital loses all energy and gets a new Capital elsewhere, as long as they have two connected systems.
- Storms work like the trees in Antiyoy: they make a system worthless, spread to empty systems, and pay a little when a fleet clears them. Wrecks become storms after a round. The odds are in the settings under World.
- Factions are off. Turn them on in the console under World.
- Hypergates are expensive, and lead to every other gate, also those of enemies. Capturing one opens the network.
- In the mode Black Hole Flares, the black hole flares every few rounds in a direction that is announced beforehand. Fleets there lose strength unless a shield covers them.
- After the final round (60, a setting of the mode) only the largest empire survives.
- If somebody leaves, the computer plays for them after 10 seconds. When they come back in the same tab, they get their empire and plan back.

**Everybody at once.** All players plan in secret, and all plans are carried out at the same moment, so being fast never helps. The strongest fleet gets a contested system, equally strong ones go back damaged, and protection counts as it is after everybody has moved. These rules are in `games/flare/resolve.ts`, and must never depend on the order of the claims. The mode One by One lets people move after each other instead.

Click a fleet and then a marked system. 1-8 build, Z undo, Space next fleet, Enter done, C whole galaxy, X cancel, T console, Esc menu. Drag to move the view and scroll or pinch to zoom.

| Path | What it does |
|---|---|
| `games/flare/map.ts` | Makes the galaxies and their lanes. They are different in every match |
| `games/flare/rules.ts` | Reach, protection, supplies and prices, shared by server, bots and screen |
| `games/flare/resolve.ts` | What happens when all plans are carried out |
| `games/flare/storms.ts` | How storms spread |
| `games/flare/sim.ts`, `games/flare/bots.ts` | Planning, rounds, flares and winning, and the bots |
| `games/flare/client/` | Models (`art.ts`), stars, planets and lanes (`systems.ts`), borders (`board.ts`), camera and effects (`view.ts`), panels and sounds |
