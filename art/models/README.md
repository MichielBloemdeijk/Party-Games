# Models

The models of the games are made by scripts, so anyone can change one and see in a diff what changed. Players only download the small files in `public/models`.

```
node scripts/make-models.mjs          every file
node scripts/make-models.mjs war      only public/models/war.glb
```

This needs [Blender](https://www.blender.org) 5, but only on the computer of whoever changes a model. If Blender is somewhere else, put its path in `BLENDER`.

- `kit.py` has the parts: boxes with rounded edges, turned shapes, tubes, rocks, soft bodies and planets. It takes away what nobody can see, bakes soft shadows into the colours, and packs the file.
- Each other script makes the models of one game. The ship has a second one, `rare.py`, for its rare parts and the places where something is going on, because `ship.glb` is full. A function per model or family, and `main` at the end with the list.
- A colour is written as `"#ff8800"`. `A`, `B` and `C` are colours that the game picks, such as the one of a player, and `A(0.8)` is a bit darker.
- `glow=True` makes a part give light.

In a game, `toys("war").get("dart", color)` from `core/client/toys.ts` gives the shape, and `make` gives an object. Both give null until the file is here, or when it fails. So keep a simple shape in the code for that moment, and use `whenReady` to swap it.

`prizes.py` makes statues and cups that every game may use. Their names are in `core/client/prizes.ts`:

```ts
const statue = toys("prizes").make(statueOf("🐌"), color, true), base = toys("prizes").make("base", color, true);
statue?.position.setY(BASE);
```

Keep a model between a few hundred and two thousand triangles, and the file of a game below 1.5 MB. The script prints both. Use the size and position of the shape that it replaces, because the rules know nothing about models.

Everything in this folder was made for these games and has the same licence as the rest of the repository. The characters in `art/kaykit` and `public/models` are by Kay Lousberg, see `public/models/LICENSE.txt`.
