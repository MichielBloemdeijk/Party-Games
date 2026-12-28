# The screen on top of a game

`GameHud` in `core/client/game-hud.ts` draws everything on top of the picture, the same in every game: the board with portraits, the clock, the buttons, names above heads, the card before the start, 3 2 1 GO, and the party at the end. A game only says what is true right now, once per frame. When to show, slide, count and celebrate is up to the kit. The minigames are the example: `games/minigames/client/hud.ts`.

```ts
const hud = new GameHud({ menu: () => menu.toggle() });

// Every frame. Reuse the objects, so that nothing is made anew.
hud.update({
  phase: state.phase, timer: state.timer, me, touch,
  card: { name: "Armed Sheep", icon: ICON, goal: "Scare a sheep at them!", about: "One or two short sentences.", colors: ["#1f8fd0", "#0d5f98", "#ff8a3c"] },
  people, actions, heads,
  clock: secondsLeft, line: "The door opens!",
}, dt);
```

The page needs a `#hud` and a `#plates` (names go in there, below everything else). Both can be given to the constructor as `into` and `tags`.

## What a frame says

| Field | What it is |
|---|---|
| `phase`, `timer` | Of the match: `countdown` shows the card and counts, `playing` the board, `results` the ending |
| `people` | `id`, `name`, `color`, `skin`, and `hearts` or `points`. `text` is what the board shows instead of the number, such as "3/4". `out` when somebody can't win any more, `place` once it is over |
| `actions` | The buttons, with one word each and their `key`. `ready` from 0 to 1 is the sweep while it cools down, `down` that it is pressed. The key hint fades once somebody used it. `how` is what the card says |
| `heads` | Where the top of every head is on the screen. The kit keeps names apart. You are an arrow in your own colour |
| `clock` | Seconds left, or null. The last ten are red, and tick |
| `line` | What is going on, in a few words |
| `badge` | A word above somebody's head |
| `own` | The game has a panel of its own at the top in the middle, so there is no clock and no line |
| `hold` | Wait with the ending, for a replay or slow motion |
| `winner` | Who won, when that is not a person: "Red" |

Things that happen are calls:

- `hud.call("Double!", { small: "Everything counts twice", color })` is a word in the middle.
- `hud.by(victim, killer)` says who did it. Somebody who is out, the last two against each other and "You lead!" come by themselves.
- `hud.tell(id, "pushed you!", other)` is a line at the side with a portrait.
- `hud.dress(button, "Push")` puts the symbol and the word in a touch button of your own.

`core/client/game-signs.ts` has the symbols. Without a `sign`, the word on the button picks one, so look there before drawing a new one. `core/client/game-sounds.ts` has the sounds.

## What is at stake

When another game asked for the round it can say what it is about, with `stake` in `RoundOrder` (`core/shared/round.ts`). The kit shows it on the card, small during the game, and at the end: "Moss takes Grumble!". A game that uses the kit does nothing for this. A round without a stake just leaves it out.

Whoever asks fills in `title` ("Battle for Grumble") and `prize` ("takes Grumble"), and if needed who can win it (`wants`), who has it already (`holder`, `keeps`) and what it means for one person (`own`). `takerOf()` decides who gets it, so give it what your own rules use, or leave `prize` empty when only your rules can tell. The page that asked passes the stake on with `giveStake()` in `core/client/session.ts`.

## Making it fit

- Everything is sized in `--u`, which is 1px on a screen 720 high and grows along: `calc(20 * var(--u))`.
- On a phone the board is a row of small portraits. Keep the bottom corners free for thumbs, and the top right for the board.
- `body` has the class `gh-titled` while the card is there and `gh-over` during the ending. Hide panels of your own then.
- The look: `--title` for letters, slanted shapes (`skewX(-9deg)`), a thick dark outline, bright flat colours with a darker edge below, and short motion that goes too far and comes back.
- Look at it at 390x780, 780x390 and 1920x1080, with twelve people.
