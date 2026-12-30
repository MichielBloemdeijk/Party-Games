# Party games

Games for friends on the same network. One PC runs them, and everybody else only needs a browser, also on a phone. Nothing to install for them, no accounts, and bots fill the empty places.

| [Crumble](games/crumble/README.md) | [Splat](games/splat/README.md) | [Whoosh](games/race/README.md) | [Flare](games/flare/README.md) | [Breach](games/breach/README.md) | [Elastic](games/elastic/README.md) | [Ship](games/ship/README.md) | [Minigames](games/minigames/README.md) | [Two Seats](games/heist/README.md) | [Mind the Giraffe](games/truck/README.md) | [Who Pressed STOP?!](games/walk/README.md) | [Fore!](games/golf/README.md) | [War](games/war/README.md) | [Party](games/party/README.md) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| <img src="games/crumble/cover.jpg" alt="Crumble" width="200"> | <img src="games/splat/cover.jpg" alt="Splat" width="200"> | <img src="games/race/cover.jpg" alt="Whoosh" width="200"> | <img src="games/flare/cover.jpg" alt="Flare" width="200"> | <img src="games/breach/cover.jpg" alt="Breach" width="200"> | <img src="games/elastic/cover.jpg" alt="Elastic" width="200"> | <img src="games/ship/cover.jpg" alt="Ship" width="200"> | <img src="games/minigames/cover.jpg" alt="Minigames" width="200"> | <img src="games/heist/cover.jpg" alt="Two Seats" width="200"> | <img src="games/truck/cover.jpg" alt="Mind the Giraffe" width="200"> | <img src="games/walk/cover.jpg" alt="Who Pressed STOP?!" width="200"> | <img src="games/golf/cover.jpg" alt="Fore!" width="200"> | <img src="games/war/cover.jpg" alt="War" width="200"> | <img src="games/party/cover.jpg" alt="Party" width="200"> |
| Top-down brawl on a floor that falls apart | 3D paintball shooter with kill streaks | Race electric cars: drift, boost, and surprise whoever is in front | Conquer a galaxy, with everybody moving at once | Dig, forge and build, until the wall between the clans falls | Pairs on a rubber band sweep each other off the floor | Build your own ship, put stickers on it and fly it with friends | Short games of about a minute, everybody for themselves | Rob a building with your crew, and find out who gets a seat in the car | Haul silly loads through the hills, steal the good ones and park backwards | Fight for the wheel of the last night bus, and hold on when somebody presses STOP | Crazy minigolf with everybody at the same time: knock the others into the water | All games together: fight over planets, write laws, and end with one big battle | Rounds from every game, one winner |

**Works on:** Windows and Android, in Chrome or Edge. A Windows PC runs the games. Every game can be played with touch controls. Other systems may work too, but nobody tests them for now.

Made with TypeScript, Three.js and Colyseus.

## Play with friends

On the PC that runs the games:

1. Install [Node.js](https://nodejs.org), version 20 or newer.
2. Get the files: press Code and then Download ZIP on [GitHub](https://github.com/MichielBloemdeijk/Party-Games) and unpack it, or use `git clone`.
3. Double-click `Start Crumble.bat`, `Start Splat.bat` or `Start Flare.bat`. Any of them runs all games. The first time takes longer. Keep the window open.
4. If Windows Firewall asks, allow access on private networks.

Friends on the same network scan the code in the main menu or the lobby with their phone, or open the address next to it, for example `http://192.168.1.20`. Type the `http://` too: `https://` does not work.

**Good to know**

- **War or Campaign?** Both have all other games in them, take one evening or a few days, and are saved after every step. In War you pick one planet per turn, so everybody can join at once. The Campaign is a mode of Flare: you move all your fleets over a large map, which takes more thinking.
- **No time for a war?** Last Battle under Games is only the end of one, in about five minutes. A war that you saved waits until you go back.
- **Party or Games?** In [Party](games/party/README.md) you vote together each round, or plan a **Tournament** with a playlist and one final score. Under **Games** you choose one yourself. Tap **+ Match** for a few matches of it in a row, each with its own mode, map and teams.
- **Watch on TV.** Open `/?watch` or tap the TV icon. Choose **Full screen**, then **Auto TV** for a projector. You can bookmark `/?watch=auto` and open it before anyone starts. Friends can scan the join code while the TV waits. It switches between live games and stays for close finishes and replays.
- **Pick a channel.** **Stay here** keeps the current game on screen. **Auto TV** resumes switching, **Next** jumps to another live game, and **Channels** opens the guide. The camera button lets you follow one player inside a game. In Party, War and Flare the screen follows the players into the next game and back. Watching takes no player seat.
- **Every game has its own lobby**, and all can be played at the same time. The main menu shows who is where, and brings you back to where you were.
- **The first person in a game is the host**, who picks the mode, map and bots, starts matches and has the console (T). When the host leaves, or does nothing for a minute in the lobby, somebody else takes over. Whoever plays on the PC that runs the games can press Take back host.
- **Every lobby works the same.** The gold card is what you play, the card at the other side is who plays, and the gear has the rest: your own settings and the game rules. The host chooses, and everybody else can look through all games, modes and maps. The game picks a random map unless the host chooses one.
- **Teams:** the host picks a number, or none. What you choose last always counts: the mode or the map moves along when it has to. Your teams stay when everybody goes to another game that can be played like that.
- **The lobby is a place.** Everybody who joins walks around in it while you wait, by tapping the ground or with WASD. You can wave, dance, cheer, jump and bump into each other.
- **Menus work by touch, mouse, keyboard and controller.**
- **Up to 12 people fit in each game**, and bots make room for them. Who comes in during a match can set up in the menu and then press Join match.
- **You stay the same player**, also after closing the browser. If your connection drops, you stay in the match for 15 seconds and carry on where you were. After that you still get your score back, as long as the match lasts. In Flare the computer plays for you until you return.
- **Your name and a PIN of four digits** are how you log in. The first time you choose the PIN yourself. With the same name and PIN you are the same player on every device, with your ship, prizes and matches. You need them again when the address of the games changes, because browsers remember you per address. You can also play without a name and log in later.
- **Forgot your PIN?** On a device where you are still logged in, choose a new one in **Settings**. Otherwise the person with the server runs `npm run forget-pin <name>`, and then you choose a new one when you log in.

## Work on it

You need [Git](https://git-scm.com) and Node.js.

```
git clone https://github.com/MichielBloemdeijk/Party-Games.git
cd Party-Games
npm install
npm run setup
npm run dev
```

Open the address it shows, usually http://localhost:5173. Pages update when you change code, and a game restarts when its rules change.

| Command | What it does |
|---|---|
| `npm run dev flare` | Runs only Flare. Every copy takes the next free port, so several people or agents can work side by side |
| `npm run typecheck`, `npm test` | All checks, on your own computer. GitHub does not check anything by itself. Pictures of every game end up in `test-results/` |
| `npm run record` | Records the reference matches again, after a deliberate change to the rules |
| `npm run arena crumble` | Plays thousands of matches between bots, to [test the balance](docs/balance.md) |
| `npm run covers` | Plays every game for a moment and makes all pictures of the menus out of it: the front of the box, a still of every round and place, and what flies past while a page loads. `npm run covers splat` does only one, and `-- --only=stills`, `covers` or `flight` only that kind |
| `npm run playthrough` | Plays 24 whole wars and 4 campaigns of Flare with the real rules of every game, without a screen, and says what went wrong. `npm run playthrough 1 log` tells what happens in one war, `npm run playthrough 8 campaign` plays only campaigns |
| `npm run restart flare` | Builds Flare again and restarts it in a running `npm start`, while the other games play on |
| `npm run export` | Settings, levels and network format as JSON, [for other engines](docs/porting.md) |

**Where things are:** every folder in `games/` is one game, and `core/` is what they share. Games never use each other, so you can change or even rewrite one without touching the rest.

| Read this | To |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Make a change, share it, work together, or add a game |
| [docs/how-it-works.md](docs/how-it-works.md) | See how the parts fit together and which file does what |
| [Crumble](games/crumble/README.md), [Splat](games/splat/README.md), [Whoosh](games/race/README.md), [Flare](games/flare/README.md), [Breach](games/breach/README.md), [Elastic](games/elastic/README.md), [Ship](games/ship/README.md), [Minigames](games/minigames/README.md), [Two Seats](games/heist/README.md), [Mind the Giraffe](games/truck/README.md), [Who Pressed STOP?!](games/walk/README.md), [Fore!](games/golf/README.md), [War](games/war/README.md), [Party](games/party/README.md) | Learn the controls and code of one game |
| [docs/balance.md](docs/balance.md) | Find out what is too strong or too weak |
| [docs/porting.md](docs/porting.md) | Make a version in Godot, Unreal or another engine |
| [AGENTS.md](AGENTS.md) | Let an AI agent work on it. Most of them read this by themselves |

## Planned

In this order, because each step uses the one before. The groundwork is there: lasting players, and the result of every finished match.

1. **Party mode.** A main game with single rounds of the other games in between. Needs a way to start a game from outside with a mode, time limit and players, to get the places back, and to move everybody to the next page. Starts small, with rounds of Crumble and Splat.
2. **Leaderboards**: done. Skill, stats and awards, per game and for all games together, see [how it works](docs/how-it-works.md#leaderboards). They open from the main menu and from the menu of every game.
3. **Achievements**: done. Every game has its own, and there are a few across all games. The list opens next to the leaderboards.
4. **More games.** The shared player still has two weapons, a dash and a barrier. Those become optional with the first game that is not about shooting.
5. **Better graphics with Godot or Unreal, and Blender.** The server stays, and only the screen is made again, see [docs/porting.md](docs/porting.md). This is also when real apps for Windows and Android come in. Until then the browser is enough. First a small test that joins a Flare lobby, which can be done at any time.

**All along: more polish** around the lobbies, menus, textures, animations and sounds. This needs none of the steps above, so it is a good place to start. Keep it [in the same style](CONTRIBUTING.md#look-and-sound).

## License

[MIT](LICENSE): use, change and share it, with credit. The bodies and animations of the characters come from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg (CC0).
