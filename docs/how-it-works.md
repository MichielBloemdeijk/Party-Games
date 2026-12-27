# How it works

## The big picture

1. One PC runs the server. Everybody else only opens a page in the browser.
2. The server runs the rules of each game 60 times a second, and sends what changed to every player. It decides everything.
3. The browser sends what you press and draws what it receives. In Crumble and Splat it also moves your own character at once, with the same code as the server, so that you never wait for the network.
4. Every game runs in its own process behind one address. If one crashes or restarts, the others play on.

## The core

`core/` is what all games share. Every folder in `games/` is one game. The core never uses a game and games never use each other, so you can change or even rewrite one without touching the rest. A test guards this.

| Path | What it does |
|---|---|
| `core/shared/` | Lobby, teams and rounds (`match.ts`), the settings system (`store.ts`, `fields.ts`), common player fields (`schema.ts`), hexagons |
| `core/server/index.ts` | The front door: one address for everything, with every game in its own process behind it |
| `core/server/room.ts` | Networking, rejoining, hosts, permissions and saving |
| `core/server/rounds.ts` | One round of a game, asked for by another game |
| `core/server/history.ts` | All players and finished matches, in `saves/history.db` |
| `core/arena/` | Simulated matches and the balance report |
| `core/client/session.ts`, `player.ts` | Joining a game and everything that then works the same, and who you are |
| `core/client/` | Menu, console, characters, sounds, the window that explains a game (`help.ts`), and the first page (`chooser.ts`) |

Lobby, hosting, bots, console, saving, rejoining and networking all come from the core, so a game is only its own rules and its own screen.

## The parts of a game

| Path in `games/<id>/` | What it does |
|---|---|
| `game.json`, `cover.jpg` | Name, description and picture for the first page. `main` puts it on top |
| `game.ts` | Tells the server what to run |
| `spec.ts` | Every setting that exists, with its default, limits and help text |
| `library.ts` | The built-in weapons, classes, levels, modes and so on |
| `schema.ts` | What is synced to the players |
| `sim.ts` | The rules. No networking or graphics |
| `move.ts` | Player movement, run by both the server and the client's prediction (not in Flare) |
| `bots.ts` | Bot behaviour |
| `port.ts` | What other engines need, and the reference match |
| `arena.ts` | Simulated matches for [testing the balance](balance.md) |
| `index.html`, `client/` | The page |
| `tests/` | Its tests |
| `README.md` | How to play it, and what is special about it |

## Two rooms for one game

A game can have more rooms that are always open, with their own rules and settings. War has one for only its last battle. Put each under `tables` in `game.ts`, as another `GameDef`, and its name and description under the same key in `tables` in `game.json`, with a picture called `<key>.jpg`. The room is called `<game>-<key>`, runs in the process of its game and saves under that name. The page is the same with `?table=<key>` in the address: `table` and `roomOf` in `core/client/session.ts` say which room it is for.

## The first page

Guests can edit their name and tap **Join match** to go straight into a live game. A War with people playing comes first, then the busiest live game, then a room with people in it. When nobody is there, War comes first if it is running. **Open lobby** leaves starting the match to the host.

The page checks `/games` every two seconds. **Join match** adds `#join` to the address. The menu removes it on the first update and asks to enter once, only if the match is still counting down or playing. Help stays available during play. **All games** opens the normal game links for anyone who wants to set up first.

In the lobby, open **Games** next to the title to see how many people are in each room and switch rooms. On a sideways phone, scroll the middle column for more names or team choices. The ready and start buttons stay below the list.

## Players and results

Every device has a secret player code. The server makes a public id from it, and that id is the key of the player in the state of every game (`core/server/player.ts`).

When somebody wins a match, the game reports who took part, their place, score, rounds won and falls (`core/shared/result.ts`). Everything ends up in `saves/history.db`, a SQLite file, and `/results` shows the last matches as JSON. Not counted are Practice, matches that the host stops, and people who left or sit out at the end. `npm run dev` uses `history-dev.db`, so testing does not end up between the real matches.

## Looks

A look changes how a game is drawn. The first entry in `looks` in each `game.json` is the default. Minigames put the list on each round. Changing the order keeps existing picks and has no effect on the rules.

The browser checks a private `?look=` preview first, then the host's pick, then the default. Copied modes inherit the original mode's pick or default until someone picks for the copy. The server saves only explicit choices in `looks.json`. The value `"now"` keeps **As it was made**. Older versions removed that entry, so a missing key uses the new default.

| File | What it does |
| --- | --- |
| `core/shared/looks.ts` | The names of all looks, defaults and how to apply saved choices |
| `core/client/looks/defs.ts` | How each one is drawn: a surface (what things are made of) and a finish (what happens to the whole picture) |
| `core/client/looks/surface.ts`, `tiles.ts` | Changes how three.js draws every material: wool, clay, dirt, pen strokes, steps in the light |
| `core/client/looks/screen.ts` | The whole picture: lines, mist, dots, grain, big pixels, glow, a shallow focus, and a sky of its own |
| `core/client/looks/index.ts` | `Looks`, which a game uses in two lines: `looks.use("splat")` and `looks.render(scene, camera, ...)` |
| `core/client/looks/picked.ts`, `core/server/looks.ts` | Which look was picked. The server saves it in `saves/looks.json`, and open pages follow within a few seconds |
| `looks.html`, `core/client/looks/page.ts` | The page `/looks` |

- When a picture takes too long, a look first leaves out smooth edges and dark corners, and then the blur and glow. Next to that, the games draw fewer pixels by themselves, as always. Without a graphics card every game keeps the look it was made with.
- Small loose bits like sparks and smoke have `userData.bits` on their material, so that they get no lines around them.
- What belongs to the old sky, like stars, goes in `hide`, because most looks bring a sky of their own.

## Playing over the internet

A tunnel gives friends outside your network an address, but it also makes all of them look like the PC that runs the server. Tell the server about it with the environment variable `TUNNEL`: the address that friends open, or `1` when you don't know it yet.

```
TUNNEL=https://games.example.com npm start
```

On Windows, first `set TUNNEL=https://games.example.com` and then `npm start`. This changes a few things:

- **Nobody is the owner, not even you.** Whoever comes into a game first is its host, so open every game yourself before you share the address. When the host leaves for longer than 8 seconds, the role goes to whoever has been there longest, and "Take back host" is not there.
- **`npm run restart` is off**, and so is a tunnel to `npm run dev`, which would let everybody read the files of the project.
- **Everybody with the address can join.** There is no password.

## Settings and saves

Everything in the console (T) comes from two files: `spec.ts` says which settings exist, and `library.ts` has the built-in content. Console edits are saved in `saves/`, one file per game, as differences from the built-in library. Delete a file to go back to the originals.

Two copies of the same game in the same folder save to the same file, so don't edit in both. Give one of them another place with the environment variable `SAVE_DIR`.

## One game asks for a round of another

A game that is about the other games can ask for one round of them, without importing them: `ask()` starts it, and `onRound()` hears where it is and in the end who came where (`core/shared/round.ts`). The front door passes this on, because every game has its own process.

- The round gets a room of its own that closes afterwards. Whoever plays that game already does not notice, and the settings that the round changes are gone again.
- There is always an order, also after a draw or when the time is up. It starts when everybody has arrived, or after 14 seconds without the rest. A game that is not running answers `failed`.
- `rounds` in `game.json` says which modes can be asked for, with their icon, on which levels, and which laws do something there. Most laws change settings (`laws` in `game.ts`). Three belong to the page: `wrong` swaps left and right, `dark` puts the lights out, and with `bob` everybody gets the same skin. A game may also do `wrong` in its own rules, as Minigames does.
- Eight laws are played by the core on top of any game: `loud`, `cuffs`, `silent`, `swap`, `statues`, `cold`, `snitch` and `pass`. `LawBook` (`core/shared/lawbook.ts`, all numbers in `RULES`) sits around `apply()` and `tick()` of the game, and only when such a law counts. It pushes, swaps and freezes people, says who is judge or leader, and sends the page the message `law`. A game helps with an optional `law` (`LawHooks`): how hard to push, who may be moved right now, and what has to move along. Without it a law works as far as it can. The page shows them with one line per frame, `showLaws(camera, where)`.
- Musical Statues sends the players who must freeze and the round time when the music returns in `LawNews.freeze`. If the room still has your player when you reconnect, you keep your place and see the current signal. When `law.free` turns true again, you get the usual grace period to stop. Bots can steer while exempt too.
- `written` in the order says who wrote which law, with its title. The page shows that during the countdown, which is a little longer then.
- The browser shows the round in a frame inside the page that asked (`/crumble?round=<room>&laws=dark`), so sound and full screen stay on. The page gets the message `party-round-over` when it can take over again. A game can also open the normal room of another one like that, with `?visit` (`visiting` in `core/client/session.ts`).

Such a game can also go on for days: `unsaved()` and `restore()` keep the match itself in `saves/<game>/match.json`, and `call()` shows people in other games that they are needed. `stays()` says whether the match goes on when nobody is there. What such games share is in `core/`:

| Path | What it has |
|---|---|
| `core/shared/trip.ts` | Asking for a round, and an order when no answer comes |
| `core/shared/laws.ts` | The laws, and which ones do something in a game |
| `core/shared/lawbook.ts` | The laws that are played on top of any game: chains, swapping, the judge and so on |
| `core/client/laws.ts` | What you see and hear of those. `tattletale.ts` has the sentences, `law-sounds.ts` the sounds |
| `core/shared/long.ts` | How many people it needs to go on, and voting on the length |
| `core/shared/finale.ts` | A battle in real time with three kinds of units, on any map of places and lanes |
| `core/shared/story.ts`, `core/client/story.ts` | What is counted during a long game, the prizes at the end, and the pages with graphs and tables. Each game adds its own prizes |
| `core/shared/news.ts` | News for the home planets in the ship: laws, places, wins and prizes. It is saved, and told until the ship has heard it |
| `core/shared/ship.ts`, `core/client/visit.ts` | Talking to the ships between chapters, and the bar with the way back from a visit |
| `core/client/long.css` | The style of those pages |
| `core/client/long.ts` | The round in a frame on top of the map, and the big screen (`?watch`) |

## One game says something to another

Anything else goes with `say(to, id, what)`: the other game hears it in `onSay()`, and what that returns comes back in `onHeard()` with the same id (`core/shared/talk.ts`). The answer is `null` when the other game is not running or does not listen, so always make your game work without one. What the two say to each other is described in their own README, because neither may import the other.
