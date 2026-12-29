# The screen on top of a game

`GameHud` in `core/client/game-hud.ts` draws everything on top of the picture, the same in every game: the board with portraits, the clock, the buttons, names above heads, the card before the start, 3 2 1 GO, and the party at the end. A game only says what is true right now, once per frame. When to show, slide, count and celebrate is up to the kit. The minigames are the example: `games/minigames/client/hud.ts`.

```ts
const hud = new GameHud({ menu: () => menu.toggle() });

// Every frame. Reuse the objects, so that nothing is made anew.
hud.update({
  phase: state.phase, timer: state.timer, me, touch,
  card: { name: "Armed Sheep", icon: ICON, goal: "Scare a sheep at them!", tip: "It shoots whoever it is looking at.", demo: "scare", about: "", colors: ["#1f8fd0", "#0d5f98", "#ff8a3c"] },
  people, actions, heads,
  clock: secondsLeft, line: "The door opens!",
}, dt);
```

The page needs a `#hud` and a `#plates` (names go in there, below everything else). Both can be given to the constructor as `into` and `tags`.

What is where: `game-hud.ts` is the only file that games import. `game-card.ts` is the card before the start, `game-board.ts` the board, `game-end.ts` the ending with `game-hero.ts` for the people on the stand and `game-paper.ts` for the confetti, and `game-bits.ts` what they share.

## Hints for controls

Point at a button, focus it with the keyboard or hold it with a finger to read a hint. Release after a hold and the button stays untouched. A quick tap still presses it. Move away, scroll, tap elsewhere or press Escape to dismiss the hint.

Give `el` a `tip` in place of a browser `title`. Use a short label for an icon. For a choice, give the player enough detail to decide.

```ts
el("button", { tip: "Close", onclick: close }, icon);
el("button", { tip: { name: "Shield", stats: "2 defence", text: "Protects this star and its neighbours." }, onclick: choose }, "Shield");
```

[The shared tooltip](../core/client/tooltip.ts) also exports `explain(node, hint)` for a control that already exists. Give `key` for a keyboard shortcut. It stays off touch screens. Supply `warning` when a purchase is out of reach. A readout can show its hint on a tap with `tap: "full"`. Use `tap: "short"` for a quick reminder with just the name and stats. Use `repeat: true` for buttons that already do something while held, such as turning a ship part. Mark a toolbar with `data-tip-row` to keep its other buttons clear. Keep essential instructions on screen and leave private data out of hints.

## What a frame says

| Field | What it is |
|---|---|
| `phase`, `timer` | Of the match: `countdown` counts, and shows the card when there is no practice, `playing` the board, `results` the ending |
| `card` | `goal` is three or four words. `tip` is the one thing people have to know, in at most eight words; without it the first sentence of `about` is there. `demo` picks a small film from `game-demos.ts` that shows what you do, and without it the first button picks one |
| `people` | `id`, `name`, `color`, `skin`, and `hearts` or `points`. `text` is what the board shows instead of the number, such as "3/4". `out` when somebody can't win any more, `place` once it is over, and `why` when something decided it that nobody can see, like "Got there first". People may share a place |
| `tie` | Only with hearts: the symbol of what `points` count, because those decide between people with as many hearts. Without it: how many they knocked out |
| `actions` | The buttons, with one word each and their `key`. `ready` from 0 to 1 is the sweep while it cools down, `down` that it is pressed. The key hint fades once somebody used it. `how` is what the card says |
| `heads` | Where the top of every head is on the screen. The kit keeps names apart. You are an arrow in your own colour |
| `clock` | Seconds left, or null. The last ten are red, and tick |
| `music` | Optional. Choose a `theme`, give `left` in seconds if the action ends before the clock, or set `from` to change when the tune starts. Use `false` for silence |
| `line` | What is going on, in a few words. A changing number like altitude updates in place. New words make the line pop in |
| `badge` | A word above somebody's head |
| `own` | The game has a panel of its own at the top in the middle, so there is no clock and no line. Give that panel the class `gh-own`, and it stands in the right place on every screen. With `side` it is at the left |
| `hold` | Wait with the ending, for a replay or slow motion |
| `winner` | Who won, when that is not a person: "Red". "Draw" when nobody did |
| `more` | Another round of this match follows, so no paper and no fanfare yet |
| `verb` | What comes behind the name of who won. "wins!" when left out |
| `note` | One line under who won: the score in rounds, or why there is one more. `series()` in `game-bits.ts` fills in these three for a match of several rounds |

Things that happen are calls:

- `hud.call("Double!", { small: "Everything counts twice", color })` is a word in the middle.
- `hud.by(victim, killer)` says who did it. Somebody who is out, the last two against each other and "You lead!" come by themselves.
- `hud.sudden()` says that the best play on with one heart each. In a game with points, use `call` to say who still plays for it.
- `hud.tell(id, "pushed you!", other)` is a line at the side with a portrait.
- `hud.dress(button, "Push")` puts the symbol and the word in a touch button of your own.

`hud.free` is the part of the picture that nothing covers while a card is up, in parts of the screen from 0 to 1, or null. Point your camera there. The minigames show you from close by before the start, and then pull back (`compose` in `games/minigames/client/view.ts`).

`hud.safe` is the part where the game itself belongs: below the board and the clock, and on an upright phone above the thumbs. Fit your arena in there. Whoever is outside the picture comes back as a small portrait at the edge, with an arrow. `hud.covers` is true once the ending hides the whole game, so that you can stop drawing it.

`core/client/game-signs.ts` has the symbols, also one for every law. `law-cards.ts` draws a law, the same before a round, in the party and in the war. Without a `sign`, the word on the button picks one, so look there before drawing a new one. `core/client/game-sounds.ts` has the sounds.

## Music against the clock

By default a timed round plays a short tune in the last 30 seconds. When the clock turns red at ten seconds the tempo rises from 120 to 144 beats a minute. At five the two voices answer twice as fast. Both stop just before the whistle. Low keeps the tune and drops the chord and shaker parts.

`core/client/round-score.ts` has the four arrangements, `swing` by default, `bounce`, `drive` and `chase`. `round-music.ts` plays through the shared mixer. It reads the clock each frame, so joining late, an extra round or a change to the time limit all work without another timer. For a clock of your own, see the final toast and flash in `games/minigames/client/music.ts`.

A game with its own soundtrack calls `roundMusic.own(() => music.quiet())` once. This hands it the score and tells it when to fade, even if the page stops drawing. Check `roundMusic.allowed()` before playing. This respects the music button, volume, focus, menu and practice. Musical Statues needs the room quiet when its march stops. Silent Movie has its own sound too.

## The start

Every match starts with **practice**, and with 3, 2, 1 right after it. The page then becomes a small window (`core/client/frame.ts`), with the goal, the tip and the buttons next to it (`core/client/practice.ts`). What is at stake and the laws are in a strip above it, and on a phone below the goal. During practice the screen only shows what belongs to the game itself: no board, clock or count. A phone shows the goal and the tip, because its buttons already have words on them. [Practice](../CONTRIBUTING.md#practice) says how a game adds its own.

The card is there instead when the host wants no practice, or when a mode has none. It never comes after practice, and not before the next round of the same match. It stays for nine seconds in a round of another game, and two more for every law and for a stake. Everybody can press or tap to say that they are ready, and when all people have, the count begins at once. When more than half of them have, the others get four more seconds before it begins. Bots are always ready. The kit does this with `sayReady()` and `isReady()` of `core/client/session.ts`, so a game only has to set the `countdown` of its mode to about nine. With a short countdown there is no row of heads.

## The order

During play each `.gh-row` has the player’s `data-id` and current `data-place`. Use these when watching a round from another page. On phones the board keeps your own row in the corner whatever your place is, and hides some other rows.

The podium keeps a copy of the ranked players through the finish animation. Someone leaving cannot remove a winner or promote the runner-up. A page that joined too late to know the winner can still show the remaining places.

There is one order everywhere: whoever the game gives `place` in a single round, that is what the result says and what the war and the party use. When time is up and the best have just as many hearts, let them play on for a moment instead of picking one. If that can't be, or if they are still just as good after that, they share the place, also the first one. Everybody who shares a place stands on that step, up to twelve people, in two rows when there are many. Don't toss a coin: nobody can see why they lost.

## Instant replays

When something worth a second look happens, **Replay** appears on the results screen. Tap it to watch the lead-up and the hit again at half speed. The small white mark shows when the hit lands. Tap **Skip** or press Escape to return. You can play it again while the results last. The next round always starts on time.

Crumble, Splat, Elastic, Breach, Two Seats, Whoosh, Mind the Giraffe, Who Pressed STOP?!, Fore!, the minigames and the races and battles between ships can pick highlights. The game favours moments that involve you. A shot from across the map, a whole group going over the edge or a goose at the wheel takes priority over a routine hit. Replays stay in this tab. They disappear when you hide the tab, reconnect or start the next round. Practice and rounds with the lights out are skipped.

### Adding a highlight

1. In the game's `client/highlight.ts`, export `highlight(fx, state)`. For a public effect worth showing, return a `Highlight` with the player's id, an optional second player in `by`, a short title and a rank from 1 to 3. Ignore ordinary actions. Give `at` when the action takes place somewhere other than the player's position.
2. Create `new Replay(highlight, me)` from `core/client/replay.ts` and register `session.onResume(replay.clear)`. Call `replay.event(fx)` for the effects from the room that the player can see. Call `replay.frame(state, camera, renderer)` right after drawing the game. Use the actual match state even during practice. Call `replay.clear()` when leaving the game on the same page or when the mode has no winner.
3. For a shared screen, return the public camera, renderer and `highlight` from the game’s `broadcast` callback. Use `record` to exclude private or hidden shots and `heat` when a new race resets the leaderboard. Without a player id on a page with `?watch`, rank 2 and 3 moments can play in a corner while the action continues. A break between replays keeps the screen clear.

`replay-film.ts` copies the finished WebGL picture into small targets on the graphics card. The buttons, messages and other parts of the page stay out of it. `replay-tape.ts` keeps about 2.4 seconds of recent play plus one chosen clip. It reuses pictures and releases the rest at the finish. Low and touch screens use fewer and smaller pictures.

## What is at stake

When another game asked for the round it can say what it is about, with `stake` in `RoundOrder` (`core/shared/round.ts`). The kit shows it in practice or on the card, small during the game, and at the end: "Moss takes Grumble!". A game that uses the kit does nothing for this. A round without a stake just leaves it out.

Whoever asks can fill in:

- `goals`, by id: what this round is about for one person. `title` ("Take Mopsy!"), `about` ("Finish above Juno"), `foes`, two colours of a `planet`, and what it says when it worked (`won`) or not (`lost`). The card shows it big with both portraits, practice only the `title` and `about`, and the ending comes as a strip: "5th lost to 1st, you lose Noodle". `top` is the last place that still works, and `tops` says that per foe when it differs. `tied` is what it says when they shared the place, `ties` who gets it then, by rival, and `behind` how many points you are behind each of them, so that "you pass Juno" is only there when it is true. `{foe}` in a text becomes a name. `duelOf()` decides how it ended.
- `spoils`: what the winner of the round always gets, like "+10 points". It is stamped below their name.
- `planet`: the two colours of what they play for. It is drawn wherever its name is, because a name like Mopsy could be somebody. `pays`: what every place gets. `payOf()` shares it between people with the same place.
- `title` and `prize` ("Battle for Grumble", "takes Grumble") for everybody without a goal of their own, with who can win it (`wants`) and who has it (`holder`, `keeps`). `takerOf()` decides who gets it.

Both functions use the numbers in the stake, so give them what your own rules use, or leave `prize` empty when only your rules can tell. The page that asked passes the stake on with `giveStake()` in `core/client/session.ts`.

## Making it fit

- Everything is sized in `--u`, which is 1px on a screen 720 high and grows along: `calc(20 * var(--u))`.
- On a phone the board shows you and the leader. When there is room it adds the person just above you. Tap to see the rest in order for four seconds. Tap again to close it. The clock moves aside to stay visible. With just as many hearts there is a small number with the symbol of what decides. Keep the bottom corners free for thumbs, and the top right for the board.
- `body` has the class `gh-titled` while the card is there and `gh-over` during the ending. Hide panels of your own then.
- Your own arrow is above everything. When your head comes close to the top, the line goes down and the clock lets you see through it.
- The look: `--title` for letters, slanted shapes (`skewX(-9deg)`), a thick dark outline, bright flat colours with a darker edge below, and short motion that goes too far and comes back.
- Look at it at 390x780, 780x390 and 1920x1080, with twelve people.

## A ceremony of your own

`Triumph` in `core/client/game-hero.ts` draws people on a gold, a silver and a bronze step in front of rays, in a canvas of its own. On upright phones the camera pulls back to leave room for all three steps above the results. The ending of every round uses it, and the party for its prizes (`games/party/client/prizes.ts`): lights off, third, second, and then the winner with a cup. `Confetti` in `game-paper.ts` stays behind the text, and `calm()` lets it stop.
