import type { Course } from "./index.ts";

/** Islands, planks and things that push you into the sea. */
export default {
  name: "Shiver Me Tinders",
  mood: "dusk", trees: "tall", grass: "#7fae55", trim: "#6e4530", land: "#b8ad84",
  holes: {
    "pirate-plank": { name: "Walk the Plank", map: String.raw`
/.........\
..O........
...........
~~~~.~~~,,,
~~~~.~~~,..
~~~~.~~~...
~~~~.~~~..,
~~~~.~~~,,,
...........
...........
...........
..TTTTT....
..TTTTT....
` },
    "pirate-kraken": { name: "Release the Kraken", map: String.raw`
~~~.....~~~
~~~..O..~~~
~~~.....~~~
~~~.....~~~
~~.......~~
~.........~
~.........~
~.........~
~.........~
~.........~
~~.......~~
~~~.....~~~
~~~.....~~~
~~.......~~
~~.TTTTT.~~
~~.TTTTT.~~
---
mill 5.5 7.5 3.5 16 5
` },
    "pirate-cannon": { name: "Loose Cannons", map: String.raw`
/.........\
...O.......
...........
~.~~...~~.~
~.~~...~~.~
~.~~...~~.~
~.~~...~~.~
~.~~...~~.~
~.~~...~~.~
...........
...........
...........
...TTTTT...
...TTTTT...
---
boost 1.5 9.5 n
boost 9.5 9.5 n
boost 4.5 7.5 w
boost 6.5 5.5 e
boost 4.5 3.5 s
` },
    "pirate-treasure": { name: "Buried Treasure", map: String.raw`
~~~~~~~~~~~~~
~~,,,,,,,,,~~
~,,,....O,,,~
~,,,....,,,,~
~,,,..,,,,,,~
~,....,,,,,,~
~,....,,,,,,~
~,..,,,,,,,,~
~,.........,~
~,.........,~
~,,,,,,,,..,~
~,,,,,,,,..,~
~,.........,~
~,.TTTTTT..,~
~~.TTTTTT..~~
` },
    "pirate-caves": { name: "Smugglers' Caves", map: String.raw`
~~~........
~~~......O.
~~~........
~~~~~~~~~~~
........~~~
........~~~
........~~~
~~~~~~~~~~~
...........
...........
...........
...........
..TTTTTTT..
..TTTTTTT..
---
pipe 2 8.8 1.5 6.2 n
pipe 4.5 8.8 4.5 6.2 n
pipe 8.7 8.8 10.3 2.4 w
pipe 7.2 4.8 3.9 1.5 e
slide 7 9.6 9.9 9.6 1.4 0.4 3
` },
  },
} satisfies Course;
