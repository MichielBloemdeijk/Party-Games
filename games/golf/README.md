# Fore!

Crazy minigolf in which everybody plays the same hole at the same time. You stand on your own ball, and knock the others into the water. For 1 to 12 people, and bots fill the empty places.

## Playing

Put your thumb anywhere, or hold the mouse button, pull back and let go. The further you pull, the harder. Dots show where the ball goes, until just after the first bounce. The ring around your ball is white when you can hit. Did somebody bump you just before you let go? Then the shot waits for a moment until your ball lies still. Go back to where you started to cancel. With a controller you pull the left stick back and press the lowest button; its arrows change the shot bit by bit. In Sabotage the stick moves your thing. WASD and Space do the same on a keyboard. The map in the corner shows the whole hole, and a flag at the edge of the screen points to the cup when you can't see it. T is the console, H is help and Esc the menu.

There are five modes: **Rush**, **Grand Tour**, **Sabotage**, **One Ball** and **Jackpot**.

**Rush**

- **First in wins.** Three holes, and the first one in gets 12 points, then 10, 8, 7, and so on. Whoever isn't in gets nothing. The last hole counts double.
- **A calm start:** on every hole you are a ghost until your first shot has come to rest, and roll through everybody. After that you can bump, and be bumped by, everybody who isn't a ghost either.
- **Hurry:** a hole takes a minute at most. When the first one is in, the others have 25 seconds left. When all people are in, the bots get 5.
- **Water** costs a second, and puts you back to where you were hit from.
- **At the next tee** whoever has the fewest points stands closest to the cup. On the first hole luck decides.
- **A tie** goes to whoever won the most holes, and then to whoever got further on the last one.

- **Presents** lie on the grass, see [Power-ups](#power-ups).

**Grand Tour**

A long Rush. It plays every hole of the course (about 2.5 to 3 minutes), or nine in **All Over the Place** (about 5). That place has the holes of all courses, every hole keeps the look of its own course, and Rush and Sabotage can be played there too. The last hole counts triple, so whoever is behind still has a chance.

**In Party and War** you play a short Rush: three holes of 40 seconds at most, and 15 once somebody is in. Together that takes about 75 seconds. In a tournament the host can also choose another mode, a course and how long it takes. When there is no time for another hole after the next one, that next one is the last, and counts for more.

**Sabotage**

- **Before every hole** everybody gets three random things, and secretly puts one of them on the hole. You see all of it from above. Tap a card, drag the thing to its place (it hangs a little above your finger), and tap it or press **Turn** (R) to turn it. After 15 seconds, or as soon as all people are ready, everybody sees who put what where. Whoever does nothing gets the first thing, where it already lies.
- **Then all play it at once.** The fewest strokes gets the most points, the same points as in Rush. With just as many strokes, whoever was in first is ahead. Here too you are a ghost until your first shot is over. Falling into the water costs nothing extra: you play that stroke again from where you were.
- **In time.** A hole takes 75 seconds at most, and whoever isn't in gets nothing. When three out of four are in, the others have 20 seconds left. When all people are in, the bots get 10. The last hole counts double.
- **It always fits.** Nothing lies on the tee, close to the cup, at a pipe or on top of something else, and there is always a way to the cup. When two people want the same place, luck decides who gets it, and the other thing moves to the closest place that is free.

| Thing | What it does |
|---|---|
| Fan | Blows balls away for two seconds, and then rests for almost two. A wall stops the wind |
| Bumper | Kicks every ball away |
| Windmill | Four arms that hit balls away |
| Sand, Ice | A round piece where balls get stuck, or can't stop |
| Boost | Shoots balls the way it points |
| Wall | Stands in the way |
| Block | Slides there and back |

**One Ball**

- **Two people on one ball.** One aims and the other sets the power, at the same time. Both pull back and let go, as in the other modes. Whoever aims stands on the head of the other.
- **As many pairs as you like.** Under Teams in the lobby the host can choose 2 to 6 pairs. Bots fill the empty places. Without a choice there are enough pairs for everybody.
- **It rolls when both have let go.** Until then you can pull again, and both of you see the line and the power as they are now. After every shot you swap. You can already pull while the ball rolls.
- **A short clock:** 8 seconds for a shot, 3 more for the first one on a hole, and 4 once your partner let go. Then it goes by itself: the way that was aimed, or towards the hole, and as hard as was pulled, or softly.
- **Always in pairs.** You choose your partner in the lobby with the colours. Without one you get a bot, so an odd number of people is no problem, and there are always two pairs or more. A bot that aims is ready within about five seconds. A bot with the power follows your line and only lets go after you do.
- **Somebody leaves, or does nothing for two shots?** Then a bot does their half, on the same ball and with the same points, until they are back.
- The rest is Rush without presents: three holes, points for who is in first, a ghost on the first shot, and a hurry of 25 seconds. A hole takes 75 seconds at most. Both of a pair get all the points.

**Jackpot**

- **One large field full of holes**, for 100 seconds. The sign on a flag says what the hole pays: 15 for an easy one (white), 30 for a hard one (orange), and gold is the jackpot. Whoever has the most points at the end wins. With just as many points, whoever got in most often, and then whoever is closest to an open hole.
- **A hole closes** when a ball is in, and a moment later another one of the same colour opens somewhere else. So there are always holes of all three kinds. With more people, more of them are open: 5 to 9 at once.
- **The jackpot** starts at 50, and every ball that goes in anywhere else adds 5. Whoever wins it gets all of it, and after 4 seconds the other golden hole opens with 50.
- **You play on from there.** The lid lifts you out after 1.3 seconds. Water costs a second and puts you back, like in Rush, and here too you are a ghost until your first shot is over.
- **Finding them:** the map in the corner has a dot in the colour of every open hole. Numbers at the edge of the screen point to the jackpot and the closest ones that you can't see. Before the match you see the whole field.
- There are no presents. Two balls that drop in at the very same moment both get everything.

**On TV.** `/golf?watch` follows whoever has something going on. After a match you can watch the best moment again: a hole in one, a knock into the water, or a knock that helped somebody in.

**Practice.** Before a match, putt from a spot near the cup. Once you get it in, you start again a little further away and the bots join in. In One Ball you start with your role for the match. Your bot partner waits for you to let go, and you swap roles after each shot. Practice scores do not count.

## Power-ups

Roll over a present and you get what is in it. You hold one at a time, and use it with the button at the bottom right, or **E**. The present is back after 5 seconds. Four to six of them lie on every hole, on dry grass and never close to the tee, the cup, a pipe or something in the way. They are on in Rush and off in Sabotage: `powerUps` of a mode in the console. Practice has none.

| | |
|---|---|
| Heavy ball | For 8 seconds you are 5 times as heavy: you knock everybody aside, and they hardly move you |
| Sticky ball | Your next shot stops at the first wall, slopes and wind don't move it, and it drops into the cup up to a speed of 15 instead of 9 |
| Magnet | For 8 seconds the hole pulls your ball when it rolls within 5 of the cup with nothing in between |
| Egg | For 8 seconds their ball rolls in a bend, the other way with every shot. The dotted line shows it |
| Freeze | For 8 seconds they slow down only 0.4 times as much |
| Swap | You trade places |

- **Whom it hits:** always whoever is closest to the hole, besides you. You see a ring around them and their name on the button. With nobody to hit you keep it. When everybody else is in, the next present replaces it.
- **Who is safe:** ghosts, whoever is in or in the water, and whoever was just hit, until 3 seconds after it is over (5 seconds after a swap, for both). You can't hit others while you are a ghost yourself.
- **Swap** needs somebody at least 2 closer to the hole, and both balls have to lie still on flat ground, where there is no wind or boost and no block or mill comes by. So nobody ends up in a wall or in the water.
- **Behind?** Whoever has the fewest points gets Magnet and Swap a bit more often.

## Making a hole

Every course is a file in `courses/`, with a look and at least three holes. Add it to `courses/index.ts`. A match draws three of them, first those that weren't in the last match, and plays them in the order of the file. So put the easy ones first. A hole is text, at most 2000 characters. You can also edit it in the console (T).

```
 /.....\
/...O...\
.........
~~~...~~~
...B.B...
  .TTT.
  .TTT.
---
mill 4.5 5.5 1.5 4
```

Each character is a cell of 2 by 2. A ball is 0.8 wide, and the cup 1.4. Walls appear by themselves around everything you can play on.

| | |
|---|---|
| space, `#` | Nothing, and a block of stone |
| `.` | Grass |
| `/` `\` | Half a cell of grass, for slanted corners. The grass is on the side where the cells next to it have it |
| `T` | The tee. At least 3 cells, because four people fit in one |
| `O` | The cup, exactly one |
| `~` | Water. No wall between it and the grass |
| `,` `i` | Sand, and ice |
| `<` `>` `^` `v` | A slope that pulls the ball that way |
| `B` | A bumper, which kicks the ball away |

Below `---` come things in columns and rows, counted from 0 at the top left. 2.5 is the middle of the third column.

| | |
|---|---|
| `wall x y x y` | A thin straight wall, at any angle |
| `post x y r` | A round post |
| `mill x y long seconds arms` | Arms that turn around a point. Negative seconds turn the other way. Two arms when left out |
| `slide x y x y w h seconds` | A block that goes from the first place to the second and back. Keep at least 0.3 between it and any wall, or it squeezes people |
| `pipe x y x y n` | In at the first place and out at the second, in the direction `n`, `e`, `s` or `w` |
| `boost x y e` | Shoots the ball away in that direction. `ne`, `se`, `sw` and `nw` work too |

`fan x y e`, `bumper x y`, `sand x y r` and `ice x y r` are there for Sabotage. The rules know them in the text of a hole too, but `client/world.ts` does not draw them: `client/things.ts` does.

`npx tsx games/golf/courses/look.ts <course or hole> --pictures` lets bots play it, says what is wrong, and puts a picture in `test-results/golf/`. The limits are in `courses/check.ts`, and the tests check every hole with them.

### Making a field

The fields of Jackpot are in `courses/fields.ts`, one for every course. A field is written like a hole, with `1`, `2` and `3` instead of `O`: an easy hole, a hard one, and a place for the jackpot. Make at least 5, 4 and 2 of them, and 16 at most, and put the tee in the middle. A hard hole opens away from the tee, or has water, a wall or something that moves next to it. The setting `field` of a course says which one it uses.

`npx tsx games/golf/courses/look.ts fields --pictures` makes a picture of all of them, and `tests/jackpot.test.ts` lets a bot play for every single hole.

## Balance

`npx tsx games/golf/balance.ts` plays thousands of matches on every course, and says who wins, how long it takes and how strong the bots are. Add `ask=6` for only the bots, `bots=hard` for how good they are, `level=castle` for one course, `threads=2` to leave more of the computer free, or a change like `modes.rush.lastCall=20` to try that. `npm run arena golf` works too. How people play is a guess, written down in `PEOPLE` in `arena.ts`: a normal person looks and aims for 1.7 to 3.1 seconds, and is usually up to 3 degrees off.

- **Aiming beats hurrying**, but only since a ball that rolls faster than 9 goes over the cup. At 12, whoever just kept hitting won twice as often as they should with 8 people or more.
- **Bots** play like normal people. They look and aim for about 2.6 seconds, a second longer on the first shot and a bit longer when something moves in front of them.
- **The place at the tee** matters little, and being behind on purpose never pays.
- **Jackpot:** with 4 to 12 people about a third of all points comes from each kind of hole. Whoever only plays for one kind doesn't win more often than somebody who chooses: `FIELD_TRICKS` in `arena.ts`.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

- `course.ts` turns the text of a hole into walls, water and the way to the cup. The rules, the bots and the drawing all use the result, so what you see is what you hit.
- `round.ts` makes the corners of a hole round. The map says what each cell is, and between the cells it changes smoothly. Straight walls stay where the map has them. The edge of water, sand and ice also wanders a little, never more than about half a cell. `kindAt` is what the ball feels, `wallsAround` what it hits, and `ringsOf` and `poolsOf` are the same lines for the drawing, so nothing you see is in another place than what you touch.
- `ball.ts` rolls a ball: shots, grass, walls, everything that moves, the cup and the water. The server, your own browser, the dotted line and the bots use the same code. Every player has a clock of their own (`t`), so a mill stands in the same place for you and for the server.
- `bots.ts`: how good they are is a setting in the lobby: Easy, Medium or Hard. A bot imagines a few shots, takes the best one, and then hits it a little wrong. It takes as long as a person to look and aim, and like you it does not know where a ball goes after the second bounce.
- `powers.ts` says where presents lie, what comes out and whom it hits. What a power-up does to a rolling ball is in `ball.ts`, and until when is in the state of the player, so your own browser, the dotted line and the bots know it too. The server decides who gets a present and who is hit.
- `arena.ts` plays matches without a screen, for `npm run arena golf`. `npx tsx games/golf/balance.ts` uses it to answer the questions in [Balance](#balance).
- `things.ts` is what people put down in Sabotage: what there is, where it fits, and `holeWith`, which adds it to a hole as lines of text. So the ball, the bots and the dotted line know nothing about people placing things. What moves stays a whole ball away from everything hard, so it squeezes nobody. The way to the cup is looked for as if everything that moves is everywhere at once.
- `tour.ts` mixes the holes of courses for a level with `mixed`, and says of which course a hole has its look. Use `levelNow` for anything that you see of a course, not `content.levels[state.level]`.
- `sabotage.ts` keeps what everybody chose until all may see it. You send it with your input, and only you hear your three things (the message `hand`). Then it goes into `state.things`, with the id of whoever put it there.
- `jackpot.ts` is the mode with many holes: `fieldOf` reads a field, `openField` is that field with some cups open, `Jackpot` keeps on the server which one opens when, and `Goal` is how a bot chooses one. Which cups are open and what the jackpot is worth is in `state.open` and `state.pot`, so your own browser knows it too. For a bot the cup is the one that it plays for, so the rest of `bots.ts` knows nothing about it. `client/jackpot.ts` draws the flags, the lids and the numbers at the edge.
- `oneball.ts` is the game with pairs: `OneBall` extends the simulation, and in the other modes it changes nothing. The first of a pair has the real ball, and the other one gets a copy of it after every step (`balls` in `sim.ts` is everybody with a ball of their own). `apply` only listens to what the two do, and the server decides when the ball goes. So the page does not predict it, but shows it like the ball of somebody else: a moment late, and smooth for both. `client/oneball.ts` is your half of the shot and the panel for it.
- After one shot, boosts and bumpers throw a ball at most six times on a hole with things on it, so it always comes to rest.
- `practice.ts` is the lesson before the first match.
- `client/world.ts` builds a hole, `client/view.ts` has the camera, the balls and what every event looks like, `client/controls.ts` the pull, `client/map.ts` the maps and the flag at the edge, and `client/hud.ts` the screen. `client/placing.ts` is choosing and dragging in Sabotage, and `client/things.ts` draws the things. `client/powers.ts` has the presents, the looks of a ball with a power-up, and the button.

### How a course looks

The field `place` of a course picks a file in `client/places/`: the garden, the fair, the snow, the castle, the pirates, the jungle or the factory. Such a file has everything that makes it a place: the light, the colours and patterns of the ground, what the edge is made of, what stands on top of a block that slides, and what stands around the hole. `client/place.ts` explains every field. `grass` and `trim` of a course are its colour of the floor and, on the map, of the edge.

- `client/fields.ts` measures how far every spot is from the edge, the water, the sand and the ice. `client/ground.ts` draws the whole floor from that in one draw call, and `client/kerb.ts` the edge.
- `client/obstacles.ts` draws what stands in the way, from its shape in `course.ts` and the `Place`. A placed thing uses the same code, so it looks like the course that it is on.
- **Red and cream stripes always mean: this moves and hits you.** Pink with a ring of light kicks you away, dark plates with yellow arrows shoot you, and blue blades blow. A place adds a ladybird or a knight on top, but keeps these.
- `Yard` in `client/place.ts` finds spots around the hole. Ask it with `find`, `spots` or `free`, and nothing ever stands between the camera and the hole. Use `keep` for large things: they are made once for all holes. Everything small goes into `clay`, which costs at most three draw calls.
- `client/props.ts` and `client/folk.ts` have what more than one course uses: palms, barrels, flags, small people and rubber ducks.
- While everybody looks at who won a hole, `client/view.ts` already makes the next one, so it appears at once.

A new thing needs an entry in `KINDS`, its line in `lineOf` and its size in `shapeOf` (`things.ts`), a model in `client/things.ts` and a drawing in `client/placing.ts`.

All numbers for the feel of it are in `spec.ts`, and you can change them in the console while you play.
