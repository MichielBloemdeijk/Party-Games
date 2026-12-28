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
| `core/shared/` | Lobby, teams and rounds (`match.ts`), the settings system (`store.ts`, `fields.ts`), common player fields (`schema.ts`), hexagons, and the floor that breaks (`floor.ts`) |
| `core/server/index.ts` | The front door: one address for everything, with every game in its own process behind it |
| `core/server/room.ts` | Networking, rejoining, hosts, permissions and saving |
| `core/server/history.ts` | All players, finished matches and achievements, in `saves/history.db` |
| `core/server/watcher.ts`, `core/client/earned.ts` | Notices achievements, and shows them after a round |
| `core/server/across.ts`, `core/client/list.ts` | Achievements across all games, and the list in the menu |
| `core/arena/` | Simulated matches and the balance report |
| `core/client/session.ts`, `player.ts` | Joining a game and everything that then works the same, and who you are |
| `core/client/` | Menu, console, characters, sounds, the window that explains a game (`help.ts`), the drawing of the floor that breaks (`floor.ts`), and the first page (`chooser.ts`) |

Lobby, hosting, bots, console, saving, rejoining and networking all come from the core, so a game is only its own rules and its own screen.

## The parts of a game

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
| `achievements.ts` | What people can earn, if the game has any |
| `arena.ts` | Simulated matches for [testing the balance](balance.md) |
| `index.html`, `client/` | The page |
| `tests/` | Its tests |
| `README.md` | How to play it, and what is special about it |

## Players and results

Every device has a secret player code. The server makes a public id from it, and that id is the key of the player in the state of every game (`core/server/player.ts`).

When somebody wins a match, the game reports who took part, their place, score, rounds won and falls (`core/shared/result.ts`). Everything ends up in `saves/history.db`, a SQLite file, and `/results` shows the last matches as JSON. Not counted are Practice, matches that the host stops, and people who left or sit out at the end. `npm run dev` uses `history-dev.db`, so testing does not end up between the real matches.

## Achievements

`games/<id>/achievements.ts` says what people can earn in that game: from something that happens (`on`), from the result of a match (`result`), or by doing it many times in all matches together (`goal`). The rules know nothing about it. The room looks at everything they `emit`, and at what they `note`: things that happened but that nobody may see, or that the screen does not need.

- **Everybody sees it after the round.** Whoever earned something new gets a small popup at once, only on their own screen, and it is stored at that moment. Everything else is stored when the round is over.
- **Stopped rounds and Practice:** what you have to do many times (`goal`) is also saved every 5 seconds and when a round is stopped, so it always counts. Of the rest, only what you got a popup for stays yours.
- **Secrets:** an achievement that would tell somebody what they can't know yet has `late: true`. A game where nothing may show during a round has `quiet: true` in `game.ts`. There, everything waits until the round is over or stopped, also for somebody who leaves.
- **Bots earn nothing**, and neither do people without a player code. Winning only counts for people who were there from the start of the match.
- **Changed settings are fine**, except the ones that an achievement names in `spoiledBy`: then that one can't be earned until the next match.
- **Across all games** there are a few too (`core/server/across.ts`). The front door gets those from the stored results after every match, so older matches count.
- **The list in the menu** shows who has what to everybody. How far you are is only for you, so the page asks with your secret code.
- **The key is what is saved.** The name and the text can change, the key can't. When people have to do something else, use a new key.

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
