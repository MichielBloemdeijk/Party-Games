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

Play at http://localhost:5173 (the games are at `/crumble`, `/paintball` and `/flare`). The page updates when code changes. Don't run this and `Start Crumble.bat` at the same time, because both save to the same file.
`npm test` runs all tests. Node 26 is installed inside the project. For a fresh install, run `npm install` and then `npm run setup`, which works with older Node versions too. `Start Crumble.bat` does this by itself.

Want to help? [CONTRIBUTING.md](CONTRIBUTING.md) explains how to set up, share a change and add a game.

## Where things are

| Path | What it does |
|---|---|
| `shared/content/spec.ts` | Every setting that exists, with its default, limits and help text |
| `shared/content/library.ts` | The built-in weapons, classes, skins, levels and modes |
| `shared/sim.ts` | The game rules. No networking or graphics |
| `shared/move.ts` | Player movement, run by both the server and the client's prediction |
| `shared/bots.ts` | Bot behaviour |
| `server/room.ts` | Networking, hosts, permissions and saving, for all games |
| `client/games.ts` | The list of games, for the first page (`client/chooser.ts`) and the menu |
| `client/menu.ts` | Lobby and in-match menu |
| `client/character.ts` | Colours, body shapes, faces and hats |
| `client/` | Everything else you see and hear, plus the console |

## Adding things

- **Weapon, class, skin, level, obstacle or mode:** press Duplicate in the console (T), or add an entry to `library.ts`.
- **New setting:** add a field to `spec.ts` and read it where it matters. The console control, syncing, limits and saving come for free.
- **New behaviour** (homing shots, teleport, capture zones): add a setting for it in `spec.ts`, then its code in `sim.ts` or `move.ts`.

Console edits are saved in `content.local.json` as differences from the built-in library. Delete that file to go back to the originals.

## Obstacles

Crates, explosive barrels, rocks, pillars and hedges are listed in the console under Obstacles. For each kind you set how many bombs, shots or dashes break it (0 = never), its size and height, whether it stops shots and shields against explosions, and whether it explodes itself. Duplicate one to make a new kind.

- Place them with the painter under Levels, or write their letter in the level's Map text: `C` crate, `B` barrel, `R` rock, `P` pillar, `H` hedge.
- Levels without a Map text can scatter them with `random obstacles`.
- An obstacle falls with the tile below it. Broken ones return next round, or after `obstacle regrow` seconds of the mode.
- The rules are in `shared/sim.ts`, the art in `client/obstacles.ts` (Modern) and `obstacleSprite` in `client/sprites.ts` (Retro).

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
- Modern: `client/modern.ts` (arena, weapons, effects) and `client/models.ts` (characters, helmets, hats, guns).
- Retro: `client/retro.ts` (pixel grid, palette) and `client/sprites.ts` (all pixel art, drawn in code).
- Sounds for both are made in `client/audio.ts`. The heavy Modern ones (guns, hits, explosions, dash) are recipes in `client/blast.ts`: change a number to change the sound.
- Guns are drawn and heard by what they do (pellets, explosion, range, fire rate), so new weapons from the console get fitting art by themselves. New skins combine a body, face, hat and colours, and appear in both looks.

The body parts and animations of the Modern characters come from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg (CC0, free to use). The originals are in `art/kaykit`; `node scripts/pack-models.mjs` makes the small files the game loads. `python scripts/pixel-font.py` makes the retro font.

**Without graphics acceleration** (a browser setting) everything is drawn by the processor. `client/device.ts` detects that, and both looks then switch to lighter drawing: fewer pixels, simpler light and tiles, soft spots instead of real shadows. On top of that, `View.pace` lowers the quality in steps on any device that cannot keep up. The menu then also explains how to turn acceleration on (`client/hint.ts`).

## Splat, the 3D paintball game

A second game on the same foundation: first person, with towers, ramps, bridges, windows and cover. Start it with `Start Splat.bat`, or open `/paintball` on the same address (http://localhost:5173/paintball while developing). One server runs both games.

WASD move, Space jump, C crouch (hold, or press to switch: see the menu), Shift dash, left mouse shoot, right mouse or Q grenade or zoom, E bunker, R reload, 1-9 class, V camera (first person or over the shoulder), F framerate, T console, Esc menu. Touch controls appear by themselves.

It shares the lobby, menu, console, characters, sounds, teams and rounds (`shared/match.ts`), settings system (`shared/content/make.ts`) and networking (`server/room.ts`) with Crumble. Its own part is in `paint/`:

| Path | What it does |
|---|---|
| `paint/spec.ts`, `paint/library.ts` | Settings, and the built-in weapons, classes, levels and modes |
| `paint/level.ts`, `paint/solids.ts` | Turning a level map into blocks, and what they stop |
| `paint/move.ts` | Player movement, run by both the server and the client's prediction |
| `paint/sim.ts`, `paint/bots.ts` | The game rules and the bots |
| `paint/client/` | Camera, controls, field and screen |

Levels are text maps in `paint/library.ts` or the console. Each character is a square of 2 by 2: `.` floor, `1` to `5` a block of that many levels, `>` `<` `^` `v` a slope, `=` a bridge you can walk under, `W` a wall with a window, `o` and `O` barrels, `x` a crate, `A` to `D` team starts. Jumping gets you up one level, so higher places need steps or a slope.

Bots have difficulty levels, picked in the menu. Tune them, or Duplicate one to make your own, under Bots in the console. The built-in ones are in `paint/library.ts`.

The paint sounds are recipes in `paint/client/sounds.ts`: change a number to change the sound.

Console edits are saved in `paintball.local.json`.

## Flare, the space strategy game

Conquest of a galaxy in which everybody moves at once, for 1 to 12 people plus bots. Start it with `Start Flare.bat`, or open `/flare` on the same address. The rules are under How to play (H) in the game.

- Every hexagon is a star system. Fleets, supplies and protection only travel along the hyperspace lanes between systems.
- Systems connected to your Capital earn energy. Each planet has room for one improvement, which then orbits the star: mining world, trade world, shield world or hypergate. Capturing a Capital ends that empire.
- Every few rounds the black hole flares in a direction that is announced beforehand. Fleets there lose strength unless a shield covers them.
- After the final round (30, a setting of the mode) only the largest empire survives.
- If somebody leaves, the computer plays for them after 10 seconds. When they come back in the same tab, they get their empire and plan back.

**Everybody at once.** All players plan in secret, and all plans are carried out at the same moment, so being fast never helps. The strongest fleet gets a contested system, equally strong ones go back damaged, and protection counts as it is after everybody has moved. These rules are in `flare/resolve.ts`, and must never depend on the order of the claims. The mode One by One lets people move after each other instead.

Click a fleet and then a marked system. 1-8 build, Z undo, Space next fleet, Enter done, C whole galaxy, X cancel, T console, Esc menu. Drag to move the view and scroll or pinch to zoom.

| Path | What it does |
|---|---|
| `flare/spec.ts`, `flare/library.ts` | Settings, and the built-in fleets, factions, galaxies, bots and modes |
| `flare/map.ts` | Makes the galaxies and their lanes. They are different in every match |
| `flare/rules.ts` | Reach, protection, supplies and prices, shared by server, bots and screen |
| `flare/resolve.ts` | What happens when all plans are carried out |
| `flare/sim.ts`, `flare/bots.ts` | Planning, rounds, flares and winning, and the bots |
| `flare/client/` | Models (`art.ts`), stars, planets and lanes (`systems.ts`), borders (`board.ts`), camera and effects (`view.ts`), panels and sounds |

Console edits are saved in `flare.local.json`.
