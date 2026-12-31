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
| `core/server/files.ts` | Sends the built pages, code and models compressed |
| `core/server/room.ts` | Networking, rejoining, hosts, permissions and saving |
| `core/server/rounds.ts` | One round of a game, asked for by another game. Only the main room reads or writes its campaign and receives replies to its own round requests. |
| `core/server/history.ts` | All players, finished matches, stats and achievements, in `saves/history.db` |
| `core/server/tally.ts`, `core/shared/fair.ts` | Counts what people do in a match, and whether its settings were normal enough |
| `core/server/ranking.ts`, `boards.ts`, `core/client/boards.ts` | How strong everybody is, all leaderboards and awards, and their window |
| `core/server/watcher.ts`, `core/client/earned.ts` | Notices achievements, and shows them after a round |
| `core/server/across.ts`, `core/client/list.ts` | Achievements across all games, and the list in the menu |
| `core/arena/` | Simulated matches and the balance report. `plain.ts` makes them faster, see [Testing the balance](balance.md) |
| `core/client/session.ts`, `player.ts` | Joining a game and everything that then works the same, and who you are |
| `core/client/` | Menu, console, characters, sounds, the window that explains a game (`help.ts`), the drawing of the floor that breaks (`floor.ts`), the title and main menu (`title.ts`), what the back button of a phone closes there (`back.ts`), the [lobby](#the-lobby) and pause menu (`menu.ts`), and the planet that both take place on (`party-planet.ts`) |
| `core/shared/split.ts`, `core/client/choose.ts` | [Teams](#teams): what the host chose and what goes with it. `choose.ts` also knows which modes are one card |
| `core/shared/plan.ts`, `core/client/matches.ts` | [Several matches](#several-matches-and-random-maps) after each other, and the numbers on the card |
| `core/client/game-hud.ts` | The screen on top of a game: board, clock, buttons, the card before the start and the ending. See [the screen](screen.md) |
| `core/shared/practice.ts`, `core/client/practice.ts`, `core/server/knowing.ts` | [Practice before a match](#practice): the small game, the window around it, and who knows which game |
| `core/client/studio.ts` and what it uses | Light, sky, film, nature, surfaces and effects for every game: [the graphics kit](graphics.md) |

Lobby, hosting, bots, console, saving, rejoining and networking all come from the core, so a game is only its own rules and its own screen.

## Keeping controls responsive

The server sends the new state and confirms inputs right after the simulation runs. If several steps run together after a stall, one update carries the resulting state. The browser uses the simulation rate for interpolation.

During a round inside Party, War or a Flare campaign, the active game keeps its usual 60 steps per second. The parent keeps running too, but sends state just ten times a second until the round ends. Starting and finishing a round still reach players immediately.

Browsers on other devices on the local network can negotiate WebSocket compression. For those players the server also requests interactive priority (DSCP CS4), which some networks ignore. Players on the server PC and players using a tunnel keep uncompressed connections. Only the TV groups writes across ticks.

## When the connection drops

The server pings each browser every 3 seconds. It waits for four missed replies before closing a silent socket. During a short disconnect, the server holds the player’s seat for up to 8 seconds and applies idle controls. The browser retries in the same page. Once it receives a fresh snapshot, it resumes input and asks again for private data such as orders and team maps through `session.onResume`.

A short drop keeps your place in the queue for host. If the host leaves while everyone else is offline, the first player back can start the game.

A page that was left open does not keep the others waiting. Pages say when somebody touches them or when they go out of sight (`core/client/awake.ts`). In the lobby and on the results, the host role goes to somebody who is there after a minute, or after 30 seconds out of sight. Whoever is away for three minutes, or one minute out of sight, leaves the lobby and comes back with one tap. The times are in `AFK` in `core/shared/config.ts`. Nobody has to leave during a match.

A restart or failed recovery sends the player through the usual fresh join once the game appears in the list and responds on a fresh socket. A newer tab takes priority over an old connection trying to return.

The window of the server says when somebody lost the connection and why, whether they came back, and when they left. After more than 4 seconds without news, the browser tells the server how that looked from its side (`core/client/trouble.ts`): whether the page kept running, so the network was silent, or the page or the whole computer stood still.

## The parts of a game

| Path in `games/<id>/` | What it does |
|---|---|
| `game.json`, `cover.jpg` | Name, description and picture for the main menu. `main` puts it on top. `families` says [which modes are one card](#the-lobby) |
| `rounds/`, `places/` | A small picture of every mode and level, for the wall of pictures in the lobby. `npm run covers` makes them. Without one, the front of the box or a drawing of the level is shown |
| `game.ts` | Tells the server what to run |
| `spec.ts` | Every setting that exists, with its default, limits and help text |
| `library.ts` | The built-in weapons, classes, levels, modes and so on |
| `schema.ts` | What is synced to the players |
| `sim.ts` | The rules. No networking or graphics |
| `move.ts` | Player movement, run by both the server and the client's prediction (not in Flare) |
| `bots.ts` | Bot behaviour |
| `port.ts` | What other engines need, and the reference match |
| `achievements.ts` | What people can earn, if the game has any |
| `stats.ts` | What the leaderboards count, if the game has any |
| `arena.ts` | Simulated matches for [testing the balance](balance.md) |
| `index.html`, `client/` | The page |
| `tests/` | Its tests |
| `README.md` | How to play it, and what is special about it |

## Two rooms for one game

A game can have more rooms that are always open, with their own rules and settings. War has one for only its last battle. Put each under `tables` in `game.ts`, as another `GameDef`, and its name and description under the same key in `tables` in `game.json`, with a picture called `<key>.jpg`. The room is called `<game>-<key>`, runs in the process of its game and saves under that name. The page is the same with `?table=<key>` in the address: `table` and `roomOf` in `core/client/session.ts` say which room it is for.

## The main menu

`/` is the main menu. Somebody new first chooses a name, a colour and an outfit. **War** leads the row and opens the campaign lobby. **Party** goes to its lobby, where the host can also plan a **Tournament** (a link with `#tournament` opens the playlist at once). If friends are already there, you join them. Any game with `rounds` in its `game.json` can take part.

**My ship** walks you straight into your own ship, without a lobby. **Games** goes straight to a lobby: the one where people are, or else the game that you played last, with **What do we play?** open. There the minigames are every round of a game with `"collection": true` in its `game.json`, and a link such as `/minigames?play=rocket` opens the lobby with that one chosen. And **My look** is the dressing room. The cup in the corner opens the leaderboards, achievements and what happened tonight for all games together. In the lobby and on the Players page of the pause menu it shows just that game. Going to a game is a normal link, and `curtain.ts` covers the loading with a short flight and a tip.

The page checks `/games` every two seconds. When a match is going on, **Continue** goes back to where you were, and **Join** to a match of others. That adds `#join` to the address. The menu of the game removes it on the first update and asks to enter once, only if the match is still counting down or playing.

The title, the main menu, the dressing room and the lobby are places on one small planet. `party-planet.ts` is the planet with its light and camera, `places.ts` furnishes the places and says from where you see them, `title-scene.ts` is the title and the main menu, and `actor.ts` is somebody who walks, waves and dances. `clay.ts` makes the rounded shapes. A page builds only the places it needs.

`menu.ts` is the lobby before a match and the pause menu during one. Behind it, `lounge.ts` shows everybody on the planet. Where people walk and what they do goes over the network as `lobby` messages, which the server only checks and passes on (`core/server/room.ts`). It is no part of the match. While the lobby covers the game, the game draws only now and then.

**From page to page** you fly in your own rocket. `flight.js` is a small script in the head of every page (the build puts it there), so the next page starts with exactly the picture that the last one ended with. `curtain.ts` starts it and takes it away when the page is ready. Its pictures (`core/client/flight/`) are made of the planet itself by `npm run covers -- --only=flight`.

**The dressing room** has two halves: `wardrobe.ts` is the row of pictures at the bottom, and `dressing.ts` is what you can touch in the room, such as the pots of paint.

`steer.ts` lets the arrow keys and a controller move between buttons, and `pad-scroll.ts` scrolls whatever window is on top with the sticks, also a new one. `pad.ts` turns the buttons of a controller into the keys of a game, `pad-usb.ts` wakes a Switch 2 Pro Controller on a cable, and `pad-settings.ts` lets people choose other keys and buttons. `pad-pointer.ts` is the ring that a controller moves over a map, for games that you play by pointing. `qr.ts` makes the code that friends scan.

On a phone, tap the code in the lobby to see the full address. The code stays small, so the floor is clear for the characters, even with twelve players.

**Your own volume.** Settings, in the main menu and in every game, has a slider for effects and one for music. They are saved on the device (`levels.ts`) and multiply `volume` in the console, which the host sets for everybody. Only the faders in `audio.ts` use them, so a game does nothing for it except ask for `speaker(0, "music")` when it plays music. The music button and the slider are one setting: off shows 0% and means no music at all, also not the march of Musical Statues, and on brings back the level from before. A level counts as chosen once it stays for a second, so steps with keys on the way to nothing do not.

People can put an outfit together from the parts of all skins. It travels as a short text (`core/shared/outfit.ts`), and the server refuses what does not exist. You can only change your character in the main menu and the lobby. **Start over** and **End match for everyone** ask once whether you are sure.

## The lobby

Everybody sees the same lobby in every game (`lobby.ts`), and nothing lies over the people on the floor:

- **The gold card** is what you play: the map, the mode, how long it takes, and [the matches after it](#several-matches-and-random-maps). Tapping the picture, the mode or the name of the game at the top opens **What do we play?** at that list.
- **The card at the other side** is who plays: how many, in which teams, and how good the bots are.
- **The bar at the bottom** has everybody who is there. Tap **+** for a bot and the cross on a bot to send it away.
- **You** and the button next to it are yours: your look, your ship, your class and your settings. **The gear** at the top has what people need less often, such as practising first, whether friends may change things, and the advanced menu (the console).

On an upright phone the cards are along the top. Whoever is not the host sees the same and can look through all lists, but not choose.

**What do we play?** (`picker.ts`) is one list at a time: game, mode, map. A click chooses and goes on to the next list, and another game takes everybody along at once.

**Modes that are the same to people are one card.** `families` in `game.json` lists them: `teams` for the same mode with and without teams, and `long` for a short and a long one, with what to call each length. The modes themselves stay as they are, with their own rules and leaderboards. Choosing a number of teams or a length picks the right one (`choose.ts`).

**A game adds only what it alone has**, with the options of `Menu`. `options.ts` makes the controls, so they look the same everywhere:

| Option | Where it goes |
|---|---|
| `personal` | Your own settings, on the page Settings |
| `shared` | For everybody, under Game rules behind the gear. Friends can read it |
| `kit` | What you play with, such as a car: its picture on the button next to You |
| `other` | Another way to play, as a button below the gold card, such as a tournament |
| `beside` | Something about who plays with whom, on the card with the teams |
| `suits`, `homes` | Which mode goes with which map, and how many teams a map has room for |
| `pickerLabels` | Another word for "Map" or "Mode" |

## Several matches and random maps

The room takes care of both (`core/server/room.ts`), so a game does nothing for it.

- **The game chooses the map** as long as `random` in the state is `on`: just before the start, one that goes with the mode and the teams, and not the same one twice in a row. Choosing a map turns it off. A game whose levels say something else than where you play, such as Solo or In pairs, sets `levelsAreRules`. A mode that is only played on one level names it as `level`.
- **Several matches.** The host adds one with **+ Match**, up to nine, each with its own mode, map and teams. The state holds the list in `plan` and the selected match in `planIndex`. Each game keeps its own player turns. The next match starts by itself after the results, and the card remembers who won. **End match for everyone** goes back to the lobby and keeps that match for later. A game where one match is a whole evening sets `evening` and has no plan.

## Teams

The host chooses in the lobby how people are divided. That is `split` in the state of every game: 0 leaves it to the mode, 1 is everybody for themselves, and from 2 it is a number of teams. `core/shared/split.ts` has all the rules.

- A mode says what it can do. `teams` is the number when nobody chooses, and with `maxTeams` the host can pick 2 up to that many. With `ownSides` the game divides people itself during the match, as in Infected. A mode never has both teams and no teams, so the wall of modes always has a clear answer.
- A map can have room for fewer teams. Then the game overrides `teamHomes` in its rules and gives `homes` to its menu, as Splat does.
- Nothing is ever greyed out. What the host chooses last counts, and the rest moves along: another number of teams can pick the same mode for teams or another map, and a map for two teams makes it two teams. During a match only teams that the mode can do are possible, and the match starts again.
- In the rules use `this.teams`. On a screen use `teamsIn(mode, state.split)` for the number. `mode.teams` alone only tells whether there are teams.
- When the host takes everybody to another game, every page takes along `split` and its own team. The first one in the empty lobby sets it. A game that can't do it plays as usual, and the next one that can gets it back.

## Practice

Before the first round of a match, everybody can try the game for a moment. After that comes 3, 2, 1, and nothing else. That is always the same, from the menu, in a party, in a war and with Play again.

- **The match decides** (`core/shared/match.ts`): it stays in `countdown`, and `practice` in the state says whether people practise or are done. When it is new for somebody it takes as long as the game says, and whoever knows it is ready from the start. When everybody knows it, it takes at most 15 seconds and waits for all of them. Bots do not count. Neither do people who watch or came in later, so they never hold anybody up. Laws and a stake are in the same window, and add a few seconds to it.
- **The server remembers** (`core/server/knowing.ts`): per person and per kind of game whether they practised or finished it. It is in `history.db`, so it stays after a restart and on another device.
- **The game runs in your own browser.** If the host switches game or level during practice, the browser starts a new lesson for that choice. The server only hears who is ready. So nothing from practice can reach the match.

The host chooses first time, always or never in the menu. That is in `practice.json` in the saves, for all games together. How long it may take is `practice` under World in the console.

## Players and results

Every device has a secret player code. The server makes a public id from it, and that id is the key of the player in the state of every game (`core/server/player.ts`).

Whoever logs in with a name and PIN gets a pass instead of a code: the player id, signed with a key that is in `history.db`. The front door gives the key to the games, so each of them can check a pass by itself. The id never changes. A name only points to it (`core/server/accounts.ts`), so you can change your name, and another way to log in can be added without moving anybody. PINs are saved scrambled. After five wrong ones for a name everybody has to wait, longer each time. Who played before there were PINs, chooses one at the first login and gets everything back. A pass stays good until the key changes, also when the PIN changes.

When somebody wins a match, the game reports who took part, their place, score, rounds won and falls (`core/shared/result.ts`). Everything ends up in `saves/history.db`, a SQLite file, and `/results` shows the last matches as JSON. Practice and matches that the host stops have no result. People who left before the end are kept apart from it, for the leaderboards. `npm run dev` uses `history-dev.db`, so testing does not end up between the real matches.

## Achievements

`games/<id>/achievements.ts` says what people can earn in that game: from something that happens (`on`), from the result of a match (`result`), or by doing it many times in all matches together (`goal`). The rules know nothing about it. The room looks at everything they `emit`, and at what they `note`: things that happened but that nobody may see, or that the screen does not need.

- **Everybody sees it after the round.** Whoever earned something new gets a small popup at once, only on their own screen, and it is stored at that moment. Everything else is stored when the round is over. Then a card in the corner next to the menu button shows who earned what, for a few seconds. It never covers a winner or a name, and the ending starts below it.
- **Stopped rounds and Practice:** what you have to do many times (`goal`) is also saved every 5 seconds and when a round is stopped, so it always counts. Of the rest, only what you got a popup for stays yours.
- **Secrets:** an achievement that would tell somebody what they can't know yet has `late: true`. A game where nothing may show during a round has `quiet: true` in `game.ts`. There, everything waits until the round is over or stopped, also for somebody who leaves.
- **Bots earn nothing**, and neither do people without a player code. Winning only counts for people who were there from the start of the match.
- **Changed settings are fine**, except the ones that an achievement names in `spoiledBy`: then that one can't be earned until the next match.
- **Across all games** there are a few too (`core/server/across.ts`). The front door gets those from the stored results after every match, so older matches count.
- A permanent room can implement `onAchievements(player, badges)` to hear which achievements a player has on arrival and whenever they earn another. The server sends only completed badges, each with a game and an id. An empty game means an achievement across games.
- **The list** is behind the cup in the main menu, and in the lobby and pause menu of every game. It shows who has what to everybody. How far you are is only for you, so the page asks with your secret code.
- **The key is what is saved.** The name and the text can change, the key can't. When people have to do something else, use a new key.

## Bags and loot boxes

Every match that counts brings something for your [ship](../games/ship/README.md). The front door tells the ship about each result (`core/server/loot.ts`), and the ship keeps a pile for everybody, also while they are elsewhere. A ship that is not running yet hears it later. Rounds that one game plays for another don’t count: the match they belong to does.

`core/client/loot.ts` shows the button that opens everything, on the results and in the lobby. A game gets it by itself. It asks `POST /loot` with the code of the player, and the opening lies over the page, so nobody leaves the game for it. **My ship** in the lobby works the same way: when the match starts, you are back in time.

## Leaderboards

**Leaderboards**, behind the cup in the main menu and in the lobby and pause menu of every game, shows skill, stats and awards for one game (and mode) or all of them, and for all time, this month or tonight. **Rivals** follows your opponents across games tonight. An evening ends at 6:00. The front door calculates everything from the stored matches (`core/server/boards.ts`), so when a number in `RULES` (`core/server/ranking.ts`) changes, all old matches follow.

**Which matches count:** at least two people played against each other until somebody won, and the settings were close enough to normal. Bots are no opponents.

**Skill** looks at all results at once, and finds the strength of everybody that explains them best (a Bradley-Terry model). The score is the chance to beat an average friend, from 0 to 100.

- **It matters who you play against.** Beating somebody much weaker a hundred times, or your own second tab, hardly changes your score. Playing more doesn't either, it only makes the score more certain. An uncertain score is a little lower.
- **You need 5 matches** for a place, or 3 tonight.
- **Newer matches count more:** half after six evenings of that game. Only evenings on which somebody plays it count, so nothing fades in a holiday.
- **Leaving is losing.** Whoever was there for a quarter of the match and is gone at the end comes last. The first time of an evening is free, because phones run empty. Whoever is out for good may leave. Whoever came in during the second half is not counted.
- **All games together** is the average of your scores per game. A game that you never play counts a bit below average, so you can't get far with one game. It needs 10 matches in 3 games.

**Stats** come from `games/<id>/stats.ts`, which works like `achievements.ts`: from what a game emits or notes (`on`), or from a result (`result`). `ko` says who took out whom, and from that the core makes knockouts, times out, the ratio, streaks and who is whose nemesis. The key is what is saved, so never change it. They never fade and don't change the skill score.

**Match results.** To show a table after the final round, set `matchTable: true` in the game's `defineStats`. In the player client call `matchTable(room, me)` from `core/client/match-table.ts` and put its returned button in the personal settings with `node`. In the TV shot use `connected(room) { matchTable(room); }`. The default columns are kills, deaths and K/D. For different columns pass an array of `{ label, value(row) }` as the third argument. The rows keep the game's finishing order, score, team and round wins. The server counts knockout events across rounds, including bots, and sends the table only during final results. The saved leaderboards keep their own rules.

**Awards** are the funny titles, such as Carried, Moral victory and Rage quit. They are in `core/server/boards.ts` and work for every game.

**Changed settings** are fine as long as matches stay comparable (`core/shared/fair.ts`). Numbers may be between half and double the normal value, and anything else has to be normal. Maps, bots, looks and the camera are always free. A setting in `spec.ts` can have a rule of its own, such as `fair(anyway, bool(...))`. The menu says it above the players when a match won't count. Records ("best match") need normal settings.

A mode that people made themselves is compared with the built-in mode that looks most like it.

## Night recap

Open the camera on the main menu or the final standings of Party, War or Last Battle. The recap brings together everyone who played this evening. **New pose** takes another picture. **Save photo** downloads a PNG to this device. The photo contains the characters and the date. Names stay off the picture.

The server builds the recap from finished matches in the history database each time you open it. An evening goes through midnight until 6 am on the host’s clock. A round in another game and the final standings are separate results. Special rules and playing against bots count too. Practice and stopped matches have no result. Bots and people without a player code stay out of the picture. People who played and then left can still appear.

- **Biggest comeback** goes to whoever climbed the most places to first between two consecutive finishes.
- **Biggest betrayal** shows the two sides whose broken pacts cost the most stars in total. When there were no broken pacts, look for a pair of former teammates and the most hits one landed on the other in a later game.
- Each player gets their best finish and an unusual stat when available. Totals add up across matches of the same game. Each named minigame counts separately. Different modes of a regular game count together. Records such as top speed keep the highest value.

`core/server/night.ts` uses each player’s name from their last match of the evening and their latest saved outfit. `POST /night` returns positions in the group instead of player ids. The client draws the group in `core/client/night-photo.ts` using the portrait studio.

## Rivalries

Open **Leaderboards** and choose **Rivals** to compare yourself with a friend. The left score is yours. The game cards show exactly what counted, including knockouts, splats, capitals taken, hits in a race and stolen loads. Every credited move wins one duel. Your nemesis is the opponent who got you most often, at least twice. A tie goes to the most recent.

- Win consecutive duels against the same person for a streak. Win the next one after losing to them for revenge. Changing games or playing against somebody else in between keeps your history together. Only the two of you see the notice.
- **Finished ahead** compares your places in matches, including games without knockouts. Both players must have joined in the first half and finished. Equal places are a draw.
- Special rules are fine. Only opponents count. Practice, endless modes, bots, teammates and uncredited falls add nothing to your duels. A match the host stops keeps its duels but gives no places. Everything starts fresh at 6 in the morning.

The server uses the same credit as `stats.ts`. Only public events from play can start a duel. The room sends the two player ids to the front door, which saves each move in order in `rival_hits` and sends the news back by room id. This keeps simultaneous rounds apart. `rival_allies` remembers partners from the game that asked for a round. A player requests their own record with their code by POST to `/rivals`. Older matches still give places. Their totals alone cannot tell the order of the moves.

## Playing over the internet

A tunnel gives friends outside your network an address, but it also makes all of them look like the PC that runs the server. Tell the server about it with the environment variable `TUNNEL`: the address that friends open, or `1` when you don't know it yet.

```
TUNNEL=https://games.example.com npm start
```

On Windows, first `set TUNNEL=https://games.example.com` and then `npm start`. This changes a few things:

- **Nobody is the owner, not even you.** Whoever comes into a game first is its host, so open every game yourself before you share the address. When the host leaves for longer than 8 seconds, the role goes to whoever has been there longest, and "Take back host" is not there.
- **`npm run restart` is off**, and so is a tunnel to `npm run dev`, which would let everybody read the files of the project.
- **Everybody with the address can join.** There is no password.

## https on your own network

A browser only lets a page wake a Switch 2 Pro Controller on a cable over https, or on the PC of the server. `HTTPS=1 npm start` opens a second door for that, next to the normal one: on port 443, or 8443 when that is taken. Another number than 1 is the port to use. On Windows, first `set HTTPS=1` and then `npm start`.

The server makes its own certificate and keeps it in `saves/`. Nobody else vouches for it, so everybody gets a warning the first time. Only go on when you know whose server it is. The code to scan keeps the normal address, so phones get no warning. For a browser the two addresses are different websites: log in with your name and PIN to be the same player on both.

## Settings and saves

Everything in the console (T) comes from two files: `spec.ts` says which settings exist, and `library.ts` has the built-in content. Console edits are saved in `saves/`, one file per game, as differences from the built-in library. Delete a file to go back to the originals.

**The console** searches in all settings, also the ones of a single minigame, and understands typos and other words for the same thing: "walk faster" finds Move speed. Those words are in `core/client/find-settings.ts`. A slider only goes through values that are far enough apart to notice (`core/shared/steps.ts`), up to five times what is in the game. For something in between, put it in `library.ts`, or in the file in `saves/`.

Two copies of the same game in the same folder save to the same file, so don't edit in both. Give one of them another place with the environment variable `SAVE_DIR`.

## One game asks for a round of another

A game that is about the other games can ask for one round of them, without importing them: `ask()` starts it, and `onRound()` hears where it is and in the end who came where (`core/shared/round.ts`). The front door passes this on, because every game has its own process.

Only games started together offer rounds to each other. For example, with `npm run dev party crumble`, the vote offers only Crumble rounds. With Party alone, luck decides the places.

Each round in `game.json` can offer a `tournament` menu with modes, named maps and time limits in seconds. These choices only apply when a host schedules that round. The vote and campaign pools still use the original keys. A variant inherits the round's shorter settings unless it supplies its own `set`. A fixed map takes priority over a random draw. A game with matching fixed teams can play with the same partners as the tournament.

- The round gets a room of its own that closes afterwards. Whoever plays that game already does not notice, and the settings that the round changes are gone again.
- With `individual` set in `RoundTrip.ask`, a round publishes public places up to five times per second while playing. `liveRanks()` must return the order if the round ended now without changing the game. The final update uses the actual result. For teams, `roundRanks()` preserves the team places and gives each player a place using the same draw throughout.
- There is always an order, also after a draw or when the time is up. It starts when everybody has arrived, or after 14 seconds without the rest. A game that is not running answers `failed`. An abandoned round can return an empty order so the caller can continue without awarding a win or recording a match.
- A round without laws counts for the leaderboards, just like a match in the normal room. Nobody earns achievements in it.
- **Partners stay together.** In a round with teams, everybody is on the side of their `mates`. With `"sides": 4` in `game.json` a mode can have up to four, so that every side of a war gets its own when they fit. With more, sides share as evenly as possible. Without partners the game divides people itself (`partnerTeams` in `core/shared/round.ts`).
- `rounds` in `game.json` says which modes can be asked for, with their icon, on which levels, and which laws do something there. Most laws change settings (`laws` in `game.ts`). Three belong to the page: `wrong` swaps left and right, `dark` puts the lights out, and with `bob` everybody gets the same skin. A game may also do `wrong` in its own rules, as Minigames does.
- Eight laws are played by the core on top of any game: `loud`, `cuffs`, `silent`, `swap`, `statues`, `cold`, `snitch` and `pass`. `LawBook` (`core/shared/lawbook.ts`, all numbers in `RULES`) sits around `apply()` and `tick()` of the game, and only when such a law counts. It pushes, swaps and freezes people, says who is judge or leader, and sends the page the message `law`. A game helps with an optional `law` (`LawHooks`): how hard to push, who may be moved right now, and what has to move along. Without it a law works as far as it can. The page shows them with one line per frame, `showLaws(camera, where)`.
- Musical Statues sends the players who must freeze and the round time when the music returns in `LawNews.freeze`. If the room still has your player when you reconnect, you keep your place and see the current signal. When `law.free` turns true again, you get the usual grace period to stop. Bots can steer while exempt too.
- `written` in the order says who wrote which law, with its title. The page shows that during the countdown, which is a little longer then.
- `stake` in the order is optional and says what the round is about: "Battle for Grumble", and what the winner gets. The game shows it before the start, during the round and at the end. See [what is at stake](screen.md#what-is-at-stake).
- The browser shows the round in a frame inside the page that asked (`/crumble?round=<room>&laws=dark`), so sound and full screen stay on. The page gets the message `party-round-over` when it can take over again. A game can also open the normal room of another one like that, with `?visit` (`visiting` in `core/client/session.ts`).

Such a game can also go on for days: `unsaved()` and `restore()` keep the match itself in `saves/<game>/match.json`, and `call()` shows people in other games that they are needed. `stays()` says whether the match goes on when nobody is there. What such games share is in `core/`:

If a match file cannot be read or the game reports an unknown format, the server first keeps a copy beside it as `match.json.unreadable-<timestamp>`. If the copy fails, that room stops writing match saves until restart. Check the server log for the filename.

| Path | What it has |
|---|---|
| `core/shared/trip.ts` | Asking for a round, and an order when no answer comes |
| `core/shared/laws.ts` | The laws, and which ones do something in a game |
| `core/shared/lawbook.ts` | The laws that are played on top of any game: chains, swapping, the judge and so on |
| `core/client/laws.ts` | What you see and hear of those. `tattletale.ts` has the sentences, `law-sounds.ts` the sounds |
| `core/shared/long.ts` | How many people it needs to go on, and voting on the length |
| `core/shared/finale.ts` | A battle in real time with three kinds of units, on any map of places and lanes |
| `core/shared/story.ts`, `core/client/story.ts`, `core/client/story.css` | The match awards and results for War and Flare. Slide across a graph to compare scores, tap a name to highlight a player, or tap a table cell for details. Games can set `StoryView.openHome` to link to the prize collection |
| `core/client/story-achievements.ts`, `core/client/story-achievements.css` | Players can review their earned badges and progress across games. The big screen cycles only through shared results |
| `core/shared/news.ts` | News for the home planets in the ship: laws, places, wins and prizes. It is saved, and told until the ship has heard it |
| `core/shared/ship.ts`, `core/client/visit.ts` | Talking to the ships between chapters, and the bar with the way back from a visit |
| `core/client/long.css` | Ship visits and news cards |
| `core/client/long.ts` | The round in a frame on top of the map, and the big screen (`?watch`), which can join even with twelve players and never takes a seat or controls the game. With `keep`, a page that you visit goes to sleep instead of away |
| `core/shared/bridge.ts` | What the map of a war and the ship on top of it tell each other |

## One game says something to another

Anything else goes with `say(to, id, what)`: the other game hears it in `onSay()`, and what that returns comes back in `onHeard()` with the same id (`core/shared/talk.ts`). The answer is `null` when the other game is not running or does not listen, so always make your game work without one. What the two say to each other is described in their own README, because neither may import the other.

## Cameras for the big screen

`/?watch` opens the guide. A game link such as `/?watch=splat` stays on one channel. `/?watch=auto` waits for games, then follows them without a remote. The guide asks for a screen wake lock in Auto TV where the browser allows it. On a projector connected over plain HTTP, check the device's sleep settings.

`core/client/auto-tv.ts` chooses between active channels from the existing `/games` overview. It gives each picture time, favours imminent finishes and public action, and revisits games that have waited. Only one channel is loaded at a time. A temporary game runs in its parent channel, so a Party round of Splat and a standalone match of Splat stay separate. Replays, camera picks and lead changes can hold a shot. The TV can leave a long round after 45 seconds. It gives the results time and can move on even if the ceremony stays open.

A game can list public effects in `tvEvents` and return a public stage from `tvCue()` in its simulation. A stage takes priority over an effect. Use `quiet` for hidden action or a pause, `break` for a gap between games, `round` for a borrowed game, `action` for a moment about to happen and `finish` for an imminent finish. Only the short cue goes in the overview. Private messages, achievement notes and events from a borrowed room never promote the standalone channel. The projector records replays only for the game it is watching.

Games with a TV view open their camera from a separate entry point when the URL contains `?watch`. The client calls `broadcast` in `core/client/broadcast.ts` with its renderer and scoring rules. No player session, controls or prediction run on this page. The director chooses a subject from the visible players, follows public events and returns to the leader. A viewer can also follow one person.

If the main channel loses its connection, it closes the round underneath its reconnect screen. When the picture comes back, the TV can follow the same player again. The camera checks a single choice in this tab, for up to 30 seconds, against the room, game mode, level, clock and visible players. Otherwise the director takes over.

The TV asks for `?tv=1` on its game connection. The front door lets that socket negotiate compression and groups writes for 20 ms so two ticks can travel together. The TV still gets every change in order. Player updates go straight through. The hint only changes delivery, including for rounds inside another game.

A TV connects without a player code. It takes no seat, receives no private orders and cannot move players, vote or start the game. This also applies when it follows a temporary round by room ID. Games can supply extra public information with `publicView`. Send an initial picture when a display subscribes, send changes to that display and return a function to detach it. Keep private maps and plans in player messages. The `private` camera callback covers the picture when watching would give an advantage. The `visible` callback removes people from camera choices and standings.
