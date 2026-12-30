# Who Pressed STOP?!

The last night bus drives through the dusk, and everybody in it wants to drive. Whoever has the wheel swings the bus and throws the others around. Until somebody presses STOP: then the bus slams its brakes, and everybody who does not hold a pole flies out through the front, the driver first. For 2 to 12 people and bots.

Open `/walk?watch` on a TV to follow the riders. The camera moves in on a fight for the wheel and pulls back when the bus brakes so you can see who flies out.

## Playing

One stick and two buttons. The screen says what the buttons do right now.

| | Walk | Big button | Small button |
|---|---|---|---|
| Phone | Left thumb, anywhere on the left | Hold, STOP!, Grab, Throw, Drop or Honk | Shove |
| Computer | WASD or the arrows | Space, or click | Shift, or right click |
| Controller | Left stick | Lowest button | Right button |

T console, H help, Esc menu.

- **The wheel** is at the front. Walk into the seat when it is empty, or keep pushing against it to pull the driver out. The ring around the seat shows how far you are. The first two seconds nobody can pull out a new driver, so everybody gets one good swing. You get a point for every 1.6 seconds at the wheel. Whoever is behind pulls faster.
- **Swinging:** left and right throw everybody through the bus. The longer you drive straight ahead, the harder the next swing. Whoever hits the side is stuck there for a moment, and can't pull you out.
- **A red button** lights up somewhere else in the bus. The coin next to it says what it would give you right now: a point for everybody without a pole and two for a driver, but at most what is on the coin. That starts at 1, or higher in a full bus, and it grows. Keep the big button down and your hand lies on STOP: then it grows twice as fast, and it rings when you let go. A shove or a hard swing takes your hand off, and then you get nothing. Throw out everybody, with at least three of them, and the empty bus gives 3 points more. How long the bus drives before the next button lights up is different every time.
- **A suitcase** gets a white ring when you can pick it up. Press Grab, then press Throw to send it at someone in front of you. A driver who is hit flies out of the seat, and that is a point for you. With a suitcase in your arms you walk slower. In a swing they slide around and knock people over, and in a full bus they never take somebody off a pole.
- **The crown** is on the head of whoever leads. Throw them out with STOP, a swing or a shove for 3 points more.
- **A yellow pole** holds one person. The bell gives you nearly a second to get to one, and it is enough to keep Hold down while you run. A hand gets sweaty and slips after 2.4 seconds, but never while the bus brakes. Holding on through a stop gives a point.
- **A shove** pushes somebody away and off their pole. If they fly out because of it you get a point. Hit nobody and you stumble yourself.
- **Out?** You are back in two seconds. Choose where you come down. Whoever you drop on is flat for a moment.
- **The last part of a ride:** the sides fall off, two buttons light up at once, and the village waits with everybody who is still awake. You can run up to the edge, but a swing or a shove can send you over it. The last stop is nobody's fault. In the last ride of a match every STOP counts double.
- **Behind?** From the second ride on, whoever is last starts at the wheel. In the last ride a golden suitcase falls next to them, too. Hit somebody who is ahead of you with it for 3 points more. Whoever leads can't pick it up.

**Practice** has three steps, and arrows on the floor lead you through all of them. First the wheel is free, right in front of you, and three people stand behind you: swing them against the side. If you do nothing somebody shows you how it goes. Then somebody else rings, slowly, and you hold on to a pole. It rings again until you do. And then STOP is yours, and they all fly out. After that the others really play. It takes about twenty seconds, and nothing of it counts.

### Modes

| Mode | Time | |
|---|---|---|
| **Three Rides** (`night`) | 200 seconds | All points count. The second and third ride each have a twist |
| **One Ride** (`ride`) | 70 seconds | This is the round for [Party](../party/README.md) and [War](../war/README.md). They give it more time, and then there are two rides, the second with a twist |

| Twist | |
|---|---|
| Icy floor! | Everybody slides on for a while |
| Two wheels! | One more seat, at the back. Only with 4 to 8 people |
| Hardly any poles! | One pole for every five people |
| No side walls! | A good swing throws people out, from the start |

**How many people.** With two or three the bus is small, and the wheel pays slower because it changes hands less. From nine people on it is long: a wheel at each end, and every wheel swings its own half. Six buttons are at the sides, and two of them light up at once. These are `few` and `crowd` in `spec.ts`.

## Where things are

Paths start in this folder. The parts that every game has are in [How it works](../../docs/how-it-works.md#the-parts-of-a-game). Besides those:

| Path | What it does |
|---|---|
| `sim.ts` | The rides: who has the wheel, the buttons, the brakes, who flies out and who gets the points |
| `move.ts` | Walking, holding, sliding and swinging, the same on the server and in the browser. Also where seats and buttons are |
| `practice.ts` | The three steps of practice |
| `titles.ts` | One silly title for everybody at the end |
| `client/bus.ts`, `client/meter.ts` | The bus, its poles, buttons and seats, and the rings on the floor |
| `client/inside.ts`, `client/luggage.ts` | The floor, benches, rack and ticket machine, the sign on the bus, and the suitcases |
| `client/view.ts`, `client/hero.ts`, `client/props.ts` | Camera, people and the crow that brings them back |
| `client/junk.ts` | What a hard swing shakes out of the rack, and what bursts out of a suitcase |
| `client/acts.ts` | How people wait, panic, slide, fly, land, pull, laugh and cheer: where their hands and feet are at every moment |
| `client/cues.ts` | Which suitcase to highlight and where the practice arrows point during a bell |
| `client/hud.ts` | Who did it, what a button and the crown give, and what you see between two rides |
| `client/road.ts`, `client/path.ts` | The road outside: which parts it has, and how it bends. The rules know nothing about it |
| `client/sounds.ts` | The two notes of the stop bell, the hiss of the brakes and hands grabbing poles |
| `client/air.ts`, `client/night.ts` | The light of the evening, street lamps and headlights |
| `client/land.ts`, `client/ground.ts`, `client/flora.ts`, `client/dressing.ts`, `client/crowd.ts` | The landscape in pieces of 30 metres, plants, buildings, and the village at the end |

**Somebody else's bus.** You see your own steps at once, so the browser has to know when the bus throws you. That is why a swing and the brakes come a moment after the wheel and the bell (`warn` in `spec.ts`), and why everybody has a clock of their own (`t` in `schema.ts`).

**Nobody wins with one trick.** `arena.ts` has people who only stand still, only hold a pole, only wait for the button, only want the wheel or only shove. `tests/balance.test.ts` checks that none of them wins more than a fair share, and that better players win more often. `npm run arena walk` compares more. A button lights up where nobody stands and never twice in the same place, so waiting next to one does not help.

**Another twist:** add its name to `TWISTS` in `sim.ts` and to `twists` of the mode, what it changes in `rulesOf` or `build`, and its words to `TWIST` in `client/hud.ts` and `SIGNS` in `client/view.ts`.
