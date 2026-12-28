# The cards

The pictures of the war: technologies, leaders, wonders, events, plans and who lives on a planet. Every card is a small scene in Python, built from the simple shapes in `scene.py`, and Blender makes the picture.

| File | What is in it |
|---|---|
| `scene.py` | Shapes, materials, light, sky, and characters that come back |
| `techs.py`, `leaders.py`, `wonders.py`, `events.py`, `places.py` | One function per card |
| `pack.sh` | Makes small WebP files of them for the game |

```
blender -b -P art/cards/wonders.py -- /tmp/cards palace duck
art/cards/pack.sh /tmp/cards
```

Without names it makes all cards of that file, at about ten seconds each. The name of the function is the name of the file, and the game finds a picture by the name in `games/war/deck.ts`.

Keep them alike: a flat, dark sky in the colour of the branch, one big thing in the middle that you still recognise at the size of a coin, one or two bright lights, and something silly.
