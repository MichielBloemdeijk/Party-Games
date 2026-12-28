# The graphics kit

Small parts in `core/client/` that make a game look good. They work together, and each also works alone. To see them all, run `npm run dev minigames` and open `/docs/gallery/?mood=day` on the address it prints. The moods are `day`, `dusk`, `night`, `indoor`, `space`, `party` and `plain`. Good examples to copy from: `games/minigames/client/stages/rocket.ts` and `sheep.ts`.

## Light, sky and film: `studio.ts`

Take your own lights, background and `renderer.render` away, and use this:

```ts
const studio = new Studio(renderer, scene, camera, "dusk", { below: "clouds", look: { key: "#ffd9a0" } });
studio.resize(innerWidth, innerHeight, phone);
// every frame: what it is about, how far around it shadows fall, and the picture
studio.pace(milliseconds); studio.look(x, y, z, 14); studio.render(dt);
```

- Make the renderer with `antialias: false`. The film does that itself.
- `studio.set("night")` changes everything at once. `LOOKS` in `light.ts` has all colours, and `GRADES` in `film.ts` how the picture is coloured.
- It gets lighter by itself when frames come late, on phones, and without a graphics card. Draw a round spot below everybody when `studio.shadows` is false.
- `studio.film.depth` is how much stays sharp around the focus, in metres.
- Make lamps brighter than white (`new THREE.Color("#ffd58a").multiplyScalar(2.5)`, or `emissiveIntensity`). Only those glow.

Many lamps cost two draw calls. They are not real light, but they do light up the floor:

```ts
const lamps = new Lamps(20); scene.add(lamps.obj);
lamps.add({ x, y: 2.5, z, color: "#ffb45e", size: 1.6, pool: 4 });
```

`skyline("hills" | "city" | "mountains" | "forest", studio.rig.look)` puts layers with haze around the horizon.

## Nature: `nature.ts`

```ts
const spots = scatter(12000, -20, -20, 20, 20, (x, z, rnd) => (onPath(x, z) ? 0 : 0.7 + rnd() * 0.6));
scene.add(land(-40, -40, 40, 40, high, surface("grass", { color: "#6fa354" })), grass(spots), flowers(some));
scene.add(trees("round", [{ x: 4, z: -6, size: 1.2 }]), rocks([{ x: 2, z: 3 }]), fence([[0, 0], [8, 0]]), water(-5, -5, 5, 5, 0, look, depthAt));
feet.clear(); feet.add(player.x, 0, player.z); // every frame: grass bends away
```

`depthAt(x, z)` is how deep the water is there, and below 0 on land. Trees are `round`, `tall`, `pine`, `bush` or `hedge`. `thin(scene, 0.5)` leaves out half of the grass. `wind` and `cloudShade` in `shade.ts` are for everything together.

## Town: `town.ts`

`Town` makes houses with windows, shops and roofs in one draw call. `streets`, `Traffic` and `washing` go with it.

```ts
const town = new Town({ street: -17, lit: 0.4 }); town.house({ x: 20, z: -12, w: 8, d: 9, top: -4 }); scene.add(town.mesh());
```

## Surfaces and shapes: `surface.ts`

```ts
new THREE.Mesh(bevel(4, 0.2, 2), surface("wood", { color: "#b9814d" }));
```

The patterns are `wood`, `tiles`, `bricks`, `carpet`, `metal`, `snow`, `sand`, `dirt`, `fabric`, `grass`, `plaster`, `tar`, `roofing` and `paint`. They are measured in metres, so do not make the shape bigger with `scale`. Use `own: true` for things that move, otherwise the pattern stays where it is. `bevel` is a box and `puck` something round, both with slanted edges that get worn. These are shared: never dispose of them. `rim(material)` gives a character a light edge.

## Effects and feel: `effects.ts`, `feel.ts`

```ts
fx.smoke(x, y, z, 6); fx.dust(x, z); fx.sparks(x, y, z, 12); fx.star(x, y, z); fx.ring(x, z, 2); fx.confetti(x, y, z, 40); fx.boom(x, y, z, 2.6);
feel.hit(0.06); feel.kick(dx, dz, 0.3); // time stands still for a moment, and the camera gets a push
dt = feel.step(dt); /* move everything */ feel.aim(camera);
```

`Ribbon` is a trail behind something fast.

`burst` picks what flies around: a bit of everything, or `{ kind: "stars" }` for people, `"wool"`, `"feathers"`, `"leaves"` and `"stones"`. Smoke and dust take the colour of the light around them.

## On the floor: `marks.ts`
Rings, aim lines and danger spots. They have a dark edge, they lie on top of grass and below people, and all of them are one draw call.
```ts
const marks = new Marks(scene);
// every frame: say everything that is there now, and then draw
marks.ring(x, z, 0.7, "#ffffff"); marks.line(x, z, toX, toZ, "#ff2f26", { urgent: 0.8 }); marks.spot(x, z, 2, "#ff5a3a", 0.6);
marks.draw();
```
`urgent` (0 to 1) makes one beat faster and wider. In a minigame this is `this.k.marks`, and drawing is done for you.

## One draw call for a character: `weld.ts`
`weld(rig, kind)` melts body, helmet, hat, cape and eyes into one mesh with cloth, gloss and seams. Its shadow comes from a rough copy, and `simple(true)` uses fewer corners on a small screen. `lighter(geo, small)` does the same for a model that is there many times.

## Good to know

- Most shapes free themselves with `userData.free()`. Call it when you take them away.
- `patch(material, { ... })` in `shade.ts` adds to the shader of a normal material. Patches can be combined.
- Watch `renderer.info.render`: stay below 200 calls. It counts shadows and the film too.
