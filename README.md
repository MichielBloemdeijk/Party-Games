# Party games

Games for friends on the same network. One PC runs them, and everybody else only needs a browser, also on a phone. Nothing to install for them, no accounts, and bots fill the empty places.

| [Crumble](games/crumble/README.md) | [Splat](games/splat/README.md) | [Flare](games/flare/README.md) | [Breach](games/breach/README.md) | [Ship](games/ship/README.md) | [Minigames](games/minigames/README.md) | [Should've Taken the Bus](games/walk/README.md) | [Two Seats](games/heist/README.md) | [War](games/war/README.md) |
|---|---|---|---|---|---|---|---|---|
| <img src="games/crumble/cover.jpg" alt="Crumble" width="200"> | <img src="games/splat/cover.jpg" alt="Splat" width="200"> | <img src="games/flare/cover.jpg" alt="Flare" width="200"> | <img src="games/breach/cover.jpg" alt="Breach" width="200"> | <img src="games/ship/cover.jpg" alt="Ship" width="200"> | <img src="games/minigames/cover.jpg" alt="Minigames" width="200"> | <img src="games/walk/cover.jpg" alt="Should've Taken the Bus" width="200"> | <img src="games/heist/cover.jpg" alt="Two Seats" width="200"> | <img src="games/war/cover.jpg" alt="War" width="200"> |
| Top-down brawl on a floor that falls apart | 3D paintball shooter with kill streaks | Conquer a galaxy, with everybody moving at once | Dig, forge and build, until the wall between the clans falls | Build your own ship, put stickers on it and fly it with friends | Short games of about a minute, everybody for themselves | Walk home together, with the night bus right behind you | Rob a building with your crew, and find out who gets a seat in the car | All games together: fight over planets, write laws, and end with one big battle |

**Works on:** Windows and Android, in Chrome or Edge. A Windows PC runs the games. Every game can be played with touch controls. Other systems may work too, but nobody tests them for now.

Made with TypeScript, Three.js and Colyseus.

## Play with friends

On the PC that runs the games:

1. Install [Node.js](https://nodejs.org), version 20 or newer.
2. Get the files: press Code and then Download ZIP on [GitHub](https://github.com/MichielBloemdeijk/Party-Games) and unpack it, or use `git clone`.
3. Double-click `Start Crumble.bat`, `Start Splat.bat` or `Start Flare.bat`. Any of them runs all games. The first time takes longer. Keep the window open.
4. If Windows Firewall asks, allow access on private networks.

Friends on the same network open the address shown in the lobby, for example `http://192.168.1.20`. Type the `http://` too: `https://` does not work.

**Good to know**

- **War or Campaign?** Both have all other games in them, take one evening or a few days, and are saved after every step. In War you pick one planet per turn, so everybody can join at once. The Campaign is a mode of Flare: you move all your fleets over a large map, which takes more thinking.
- **No time for a war?** Last Battle on the first page is only the end of one, in about five minutes. A war that you saved waits until you go back.
- **Every game has its own lobby**, and all can be played at the same time. The buttons at the top of the menu switch between them.
- **The first person in a game is the host**, who picks the level, mode and bots, starts matches and has the console (T). When the host leaves, somebody else takes over. Whoever plays on the PC that runs the games can press Take back host.
- **Up to 12 people fit in each game**, and bots make room for them. Who comes in during a match can set up in the menu and then press Join match.
- **You stay the same player**, also after closing the browser. If your connection drops, you stay in the match for 15 seconds and carry on where you were. After that you still get your score back, as long as the match lasts. In Flare the computer plays for you until you return.
- **On another device**, open Play on another device under your name and type the code there. Do this too when the address of the games changes, because browsers remember you per address.

## Pick how it looks

Each game and minigame starts with its own look. Open **Looks** on the first page to compare three styles and the original. Gold shows what's in use. Tap **Pick** to change it for everyone, or **Use default** to go back. Choose **As it was made** to keep the original colours and light. Browsers without graphics acceleration always use the original.

While people are in a game only its host can pick, and whoever sits at the computer that runs the games always can. The row Look in the console (T) has all eleven styles. Add `?look=ink` or `?look=now` to the address to try Ink or the original just for yourself.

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
| `npm run playthrough` | Plays 24 whole wars and 4 campaigns of Flare with the real rules of every game, without a screen, and says what went wrong. `npm run playthrough 1 log` tells what happens in one war, `npm run playthrough 8 campaign` plays only campaigns |
| `npm run restart flare` | Builds Flare again and restarts it in a running `npm start`, while the other games play on |
| `npm run looks` | Takes the pictures for the page `/looks` again. `npm run looks splat` or `npm run looks minigames/rocket` takes only those |
| `npm run export` | Settings, levels and network format as JSON, [for other engines](docs/porting.md) |

**Where things are:** every folder in `games/` is one game, and `core/` is what they share. Games never use each other, so you can change or even rewrite one without touching the rest.

| Read this | To |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Make a change, share it, work together, or add a game |
| [docs/how-it-works.md](docs/how-it-works.md) | See how the parts fit together and which file does what |
| [Crumble](games/crumble/README.md), [Splat](games/splat/README.md), [Flare](games/flare/README.md), [Breach](games/breach/README.md), [Ship](games/ship/README.md), [Minigames](games/minigames/README.md), [Should've Taken the Bus](games/walk/README.md), [Two Seats](games/heist/README.md), [War](games/war/README.md) | Learn the controls and code of one game |
| [docs/balance.md](docs/balance.md) | Find out what is too strong or too weak |
| [docs/porting.md](docs/porting.md) | Make a version in Godot, Unreal or another engine |
| [AGENTS.md](AGENTS.md) | Let an AI agent work on it. Most of them read this by themselves |

## Planned

In this order, because each step uses the one before. The groundwork is there: lasting players, and the result of every finished match.

1. **Party mode.** A main game with single rounds of the other games in between. Needs a way to start a game from outside with a mode, time limit and players, to get the places back, and to move everybody to the next page. Starts small, with rounds of Crumble and Splat.
2. **Leaderboards**, per game and mode, from the stored results. Matches with changed settings are marked, so they can be left out.
3. **Achievements**, from results and from things that happen during a match.
4. **More games.** The shared player still has two weapons, a dash and a barrier. Those become optional with the first game that is not about shooting.
5. **Better graphics with Godot or Unreal, and Blender.** The server stays, and only the screen is made again, see [docs/porting.md](docs/porting.md). This is also when real apps for Windows and Android come in. Until then the browser is enough. First a small test that joins a Flare lobby, which can be done at any time.

**All along: more polish** around the lobbies, menus, textures, animations and sounds. This needs none of the steps above, so it is a good place to start. Keep it [in the same style](CONTRIBUTING.md#look-and-sound).

## License

[MIT](LICENSE): use, change and share it, with credit. The bodies and animations of the characters come from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg (CC0).
