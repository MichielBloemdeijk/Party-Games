# The graphics kit

Small parts in `core/client/` that make a game look good. They work together, and each also works alone. To see them all, run `npm run dev minigames` and open `/docs/gallery/?mood=day` on the address it prints. The moods are `day`, `dusk`, `night`, `indoor`, `space`, `party` and `plain`. Good examples to copy from: `games/minigames/client/stages/rocket.ts` and `sheep.ts`.

## Graphics on this device

Choose **Settings → Graphics** on the main menu. **Max** is the default. It starts with the usual full effects and keeps the existing adjustments for screen size and slow frames. **Low** uses the lighter materials, fewer effects and a smaller drawing buffer. Text and touch controls keep their normal size.

The browser remembers the choice for all games at this address. Open a game or choose **Reload now** on the main menu to apply it. You can also change it in the lobby or pause settings. A running game keeps its renderer until the page loads again, so changing the setting never disconnects you.

WebGL 2 is required. The browser uses the lighter path automatically if it renders on the CPU or lacks renderable half floats. In the latter case, use `colourTarget` from `device.ts` for sky and map textures so they work with ordinary colour buffers. Use `filmSamples` to choose a sample count supported by both colour and depth.

## Light, sky and film: `studio.ts`

Take your own lights, background and `renderer.render` away, and use this:

```ts
const studio = new Studio(renderer, scene, camera, "dusk", { below: "clouds", look: { key: "#ffd9a0" } });
studio.resize(innerWidth, innerHeight, phone);
// every frame: what it is about, how far around it shadows fall, and the picture
studio.pace(milliseconds); studio.look(x, y, z, 14); studio.render(dt);
```

- On Max, glass and metal reflect a snapshot of the sky, including its clouds. The key light and a long strip of light catch the edges. For a changing sky, use `studio.rig.set(look, false)` between snapshots and `studio.rig.set(look)` at a change of scene.
- The rig rebuilds its last reflected sky after WebGL restores the context. Space also repaints its sky and cloud textures. Call `studio.dispose()` when retiring a studio so it stops listening. Games with other static render targets must repaint those too.
- Make the renderer with `antialias: false`. The film does that itself.
- `studio.set("night")` changes everything at once. `LOOKS` in `light.ts` has all colours, and `GRADES` in `film.ts` how the picture is coloured.
- It gets lighter by itself when frames come late, on phones, and without a graphics card. Draw a round spot below everybody when `studio.shadows` is false.
- On Max, the film reads nearby depth samples to shade the ground where objects touch it. This effect can switch off when frames come late. Keep the shadow area in `studio.look` close to the play area so feet still cast a clear shadow.
- `studio.film.depth` is how much stays sharp around the focus, in metres.
- Make lamps brighter than white (`new THREE.Color("#ffd58a").multiplyScalar(2.5)`, or `emissiveIntensity`). Only those glow.

Many lamps cost two draw calls. They brighten a round patch of floor. On Max a glint inside that patch moves as the camera moves. Set `floor` to the height of the ground, or use `pool: 0` for a light over a gap.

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

`depthAt(x, z)` is how deep the water is there, and below 0 on land. Trees are `round`, `tall`, `pine`, `bush` or `hedge`. Water is as dark as the light around it. On Max it picks up the haze at the horizon and a streak of sunlight on the waves. Give it `lamps: [{ x, y, z, color }]` and each gets a long glint, and give the ground next to it `wet: y` in `surface`.

`thin(scene, 0.5)` leaves out half of the grass. `wind` and `cloudShade` in `shade.ts` are for everything together. In bright daylight, clouds shade the ground, grass and trees as they drift. A positive `cloudShade.value` sets the strength for a stage. Reset it to 0 when leaving the stage.

## Town: `town.ts`

`Town` makes houses with windows, shops and roofs in one draw call. `streets`, `Traffic` and `washing` go with it.

```ts
const town = new Town({ street: -17, lit: 0.4 }); town.house({ x: 20, z: -12, w: 8, d: 9, top: -4 }); scene.add(town.mesh());
```

## Surfaces and shapes: `surface.ts`

```ts
new THREE.Mesh(bevel(4, 0.2, 2), surface("wood", { color: "#b9814d" }));
```

The patterns are `wood`, `tiles`, `bricks`, `carpet`, `metal`, `snow`, `sand`, `dirt`, `fabric`, `grass`, `plaster`, `tar`, `roofing` and `paint`. They are measured in metres, so do not make the shape bigger with `scale`. Use `own: true` for things that move, otherwise the pattern stays where it is. `bevel` is a box and `puck` something round, both with slanted edges that get worn. Plaster comes off at corners, and at the foot of the wall when you say where that is with `foot: y`. These are shared: never dispose of them. `rim(material)` gives a character a light edge.

## Effects and feel: `effects.ts`, `feel.ts`

```ts
fx.smoke(x, y, z, 6); fx.dust(x, z); fx.sparks(x, y, z, 12); fx.star(x, y, z); fx.ring(x, z, 2); fx.confetti(x, y, z, 40); fx.boom(x, y, z, 2.6);
feel.hit(0.06); feel.kick(dx, dz, 0.3); // time stands still for a moment, and the camera gets a push
dt = feel.step(dt); /* move everything */ feel.aim(camera);
```

`boom` plays in order: a star for two frames, a white core, yellow and orange fire, and dark smoke. `Ribbon` is a trail of three thin streaks behind something fast: call `add(x, y, z)` every frame, and set `strength` from 1 to 0.

`burst` picks what flies around: a bit of everything, or `{ kind: "stars" }` for people, `"wool"`, `"feathers"`, `"leaves"` and `"stones"`. Smoke and dust take the colour of the light around them.

## On the floor: `marks.ts`
Rings, aim lines and danger spots. They have a dark edge, they lie on top of grass and below people, and all of them are one draw call.
```ts
const marks = new Marks(scene);
// every frame: say everything that is there now, and then draw
marks.ring(x, z, 0.7, "#ffffff"); marks.line(x, z, toX, toZ, "#ff2f26", { urgent: 0.8 }); marks.spot(x, z, 2, "#ff5a3a", 0.6);
marks.draw();
```
`urgent` (0 to 1) makes one wider and lets it beat, three times a second. Do not go faster: quick flashes are bad for some people. In a minigame this is `this.k.marks`, and drawing is done for you.

Fire leaves a mark that stays until the next round: `const burnt = new Scorch(root); burnt.add(x, z, 1.7);`

## One draw call for a character: `weld.ts`
`weld(rig, kind)` melts body, helmet, hat, cape and eyes into one mesh with cloth, gloss and seams. Its shadow comes from a rough copy, and `simple(true)` uses fewer corners on a small screen. `lighter(geo, small)` does the same for a model that is there many times. With `own: color` the lower half of a hat gets the colour of the player.

The lights on the glass follow the curve of each helmet. `ModernBody.pose` picks an expression for a hit, a fall or a cheer. Set `expression` on a pose to tell a different story. A game with its own animation mixer can call `body.face.update(dt, "wink")` instead. The available expressions are in `face.ts`. After welding, only the part of the mesh with the lights changes. This works on Low too.

In the lobby, a wave gets a wink, a bump a surprised look and a short frown. On the podium the winner gets stars in their eyes. These movements stay in the picture and leave the rules alone.

Make `through.visible` true and a character shows as one flat colour where something solid stands in front of it. In a minigame that happens by itself. A stage where hiding is the game sets `outlines = false`.

## Good to know

- Most shapes free themselves with `userData.free()`. Call it when you take them away.
- Look for broken pixels after a change to a shader: `npx vitest run tests/film.test.ts` draws every effect and counts them. `/docs/gallery/check.html` is the page behind it. `<html data-graphics="full">` draws everything, also without a graphics card.
- `patch(material, { ... })` in `shade.ts` adds to the shader of a normal material. Patches can be combined.
- Watch `renderer.info.render`: stay below 200 calls. It counts shadows and the film too.
