# Making a version in another engine

For a version with better graphics, for example in Godot or Unreal with models from Blender. The browser version keeps working, and both can play in the same match.

## The idea: another screen, the same server

A game is split in three, and only the last part has to be made again:

| Part | Where | In a port |
|---|---|---|
| Rules | `games/<id>/*.ts` | Stay on the Node server |
| Network | `core/server`, `schema.ts` | The port connects to it like a browser does |
| Screen and controls | `games/<id>/client` | Made again in the engine |

The server decides everything. A port shows the state it receives and sends what the player presses. That way there is one set of rules, and no difference between people on either version.

What an engine needs besides that:

- **A Colyseus client.** The state arrives in the binary format of Colyseus 0.18. Check first whether there is a client for your engine that supports this version. That is the biggest risk, so start with a small test that joins a lobby and prints the names of the players.
- **Movement.** Your own character must react at once, so the browser also runs `move.ts` itself and corrects it when the server answers. This is the only part of the rules that a port needs in its own language. Flare does not need it.
- **Models.** `art/kaykit/*.glb` opens in Blender and imports in Unreal.

## The data

`npm run export` writes these files to `export/<id>/`:

| File | What is in it |
|---|---|
| `settings.json` | All weapons, classes, levels, modes and so on, and for every setting its default, limits and explanation |
| `levels.json` | Every level as positions and sizes, so a port does not have to read level maps |
| `network.json` | Name of the room, inputs with their limits, and every synced type with its fields in network order |

While playing, use the settings in the field `content` of the state, because the host can change them during a match.

**Units.** x and y are the ground and z is up, for the rules of all games. Angles are in radians: 0 looks along x and a quarter turn looks along y. Unreal counts in centimetres and is left-handed, so scale there, and mirror one axis if a level comes out mirrored. The rules run 60 times a second, and speeds are per second.

## The network

Everything uses one address. Game `<id>` is at `/play/<id>`, so a Colyseus client gets `ws://192.168.1.20/play/flare` and joins the room `flare`. `GET /games` tells which games run and how many people are in them, and `GET /results` lists the last finished matches.

**Joining** takes these options, which are all optional: `name`, `cls` (class), `skin`, `color` (0 to 11) and `uid`. The uid is the player code, such as `ABCDE-23456`: ten random letters or digits that the device keeps, or the pass that `POST /login` gives for a name and PIN. With the same code you are the same player, also after a lost connection. Then send `hello`, and the answer `you` tells which player in the state you are. Close code 4100 means that the same person joined somewhere else, so do not reconnect by yourself.

**From player to server**

| Message | Content | Who |
|---|---|---|
| input | The fields in `network.json`, 60 times a second, through the input channel of Colyseus | Crumble, Splat |
| `order` | `{k: "move", from, to}`, `{k: "build", what, at}`, `{k: "undo"}`, `{k: "end"}`, `{k: "open"}` (plan on after all), `{k: "sync"}` (send my plan again) | Flare |
| `hello` | Nothing. Asks for `you` | Everybody |
| `profile` | Any of `name`, `cls`, `skin`, `color`, `team`, `ready` | Everybody |
| `enter`, `leave` | Nothing. Join the match that is going on, or go back to the menu | Everybody |
| `match` | Any of `mode`, `level`, `split`, `random`, `plan`, `turn`, `botCount`, `botMode`, `botLevel`, `openAdmin`, and `start`, `restart` or `lobby` set to true | Host |
| `content` | One change of a setting: `{op: "set", group, id, key, value}`, or `clone`, `delete`, `reset`. See `ContentOp` in `core/shared/store.ts` | Host |
| `lobby` | What somebody does while waiting: `x`, `z` (where to walk), `now` (be there at once), `act` (wave, dance and so on), and `go` (the host takes everybody to another game). The server passes it on to the others and keeps nothing | Everybody |
| `claim` | Nothing. Take the host role back | Whoever is on the PC of the server. Nobody behind a [tunnel](how-it-works.md#playing-over-the-internet) |

**From server to player**

| Message | Content |
|---|---|
| state | Everything in `network.json`, only the changes, up to 60 times a second |
| `fx` | A list of things that just happened, for sounds and effects. See `Fx` in the `schema.ts` of the game |
| `plan` | Flare: your own secret plan. See `Plan` in `games/flare/schema.ts` |
| `you` | Your player id, the key in `players` |
| `toast` | A text to show for a moment |
| `lobby` | `[player id, what]`: somebody else in the lobby walks or does something, see above |

Things that fly are only sent when they appear. Both sides compute their path from the start, see `flyBall` and the like in `sim.ts`.

## Does it play the same?

`games/<id>/tests/reference.json` is a recorded match: the settings, everything the players did, and what came out.

- **Movement in your own language:** use the settings and inputs of the recording, and compare your positions with `states`, which has one entry per second. After the first hit or fall the path also depends on the other rules, so compare up to there.
- **All rules in another language:** possible, but much more work. Do the steps of `run` in `core/shared/reference.ts` in the same order, with the random numbers of `core/shared/random.ts`, drawn in the same order. Then all states and effects come out the same, within 0.001.

The tests replay these matches too, so nobody changes the rules by accident. After a deliberate change, run `npm run record` and commit the new recordings.
