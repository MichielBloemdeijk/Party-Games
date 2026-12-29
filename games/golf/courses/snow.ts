import type { Course } from "./index.ts";

/** Ice, slopes and snow ploughs. No slope ends in water: whoever is hit on one comes back on it, and would roll in again. */
export default {
  name: "Cold Feet",
  mood: "day", trees: "pine", grass: "#6b74b0", trim: "#7d4a35", land: "#e8f0fa",
  holes: {
    "snow-curling": { name: "Curling Club", map: String.raw`
 /.......\
/.........\
...........
...iiOii...
..~iiiii~..
..~iiiii~..
..~iiiii~..
..~iiiii~..
..~iiiii~..
...iiiii...
...iiiii...
...........
...........
..TTTTTTT..
..TTTTTTT..
---
post 5.5 6 0.4
post 4 8.5 0.4
post 7 8.5 0.4
` },
    "snow-summit": { name: "Mount Neverest", map: String.raw`
 /.......\
/.........\
.....O.....
...........
vvvvvvvvvvv
vvvvvvvvvvv
...vvvvv...
...vvvvv...
vvvvvvvvvvv
vvvvvvvvvvv
...........
...........
...........
..TTTTTTT..
..TTTTTTT..
` },
    "snow-plough": { name: "Snow Joke", map: String.raw`
 /.......\
/....O....\
...........
~iiiiiiiii~
~iiiiiiiii~
...........
...........
~iiiiiiiii~
~iiiiiiiii~
...........
...........
~iiiiiiiii~
~iiiiiiiii~
...........
...........
..TTTTTTT..
..TTTTTTT..
---
slide 1.5 12 9.5 12 1.6 1.3 6
slide 9.5 8 1.5 8 1.6 1.3 5
slide 1.5 4 9.5 4 1.6 1.3 4
` },
    "snow-lift": { name: "The Ski Lift", map: String.raw`
/.........\
...........
vvvvvvvvvvv
vvvvvvvvvvv
vvvvvvvvvvv
vvvvvvvvvvv
vvvvvvvvvvv
vvvvvvvvvvv
...........
........O..
\........./
###########
......~~...
......~~...
......~~...
...........
..TTTTT....
..TTTTT....
---
pipe 2.5 12.8 2.5 1.2 s
pipe 9.2 12.7 8.5 1.2 s
post 2.5 4 0.4
post 4.5 5.5 0.4
post 1 6.5 0.4
slide 6.8 5.5 10 5.5 1.2 0.7 4
` },
    "snow-lake": { name: "Thin Ice", map: String.raw`
/.........\
........O..
...........
..iiiiiii..
..i~iiii~..
..iii~iii..
..iiiiiii..
..~iii~ii..
..ii~iiii..
..iiiiii~..
..i~iiiii..
..iiii~ii..
..iiiiiii..
...........
...........
.TTTTT.....
.TTTTT.....
` },
  },
} satisfies Course;
