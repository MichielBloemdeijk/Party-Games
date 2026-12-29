import type { Course } from "./index.ts";

/** A funfair after dark: everything here moves, kicks or throws you. */
export default {
  name: "Unfair Funfair",
  mood: "night", grass: "#c9707c", trim: "#ffd98a", land: "#4c4650", trees: "none",
  holes: {
    "fair-gallery": { name: "Shooting Gallery", map: String.raw`
/.........\
.....O.....
...........
~.........~
~.........~
...........
~.........~
~.........~
...........
...........
...........
..TTTTTTT..
---
slide 2 4 5 4 1.5 0.7 4
slide 6 4 9 4 1.5 0.7 4
slide 5 7 2 7 1.5 0.7 5
slide 9 7 6 7 1.5 0.7 5
` },
    "fair-striker": { name: "High Striker", map: String.raw`
/.B.B.B.\
.........
....O....
.........
vv#vvv#vv
,,#vvv#,,
vv#vvv#vv
,,#vvv#,,
vv#vvv#vv
.........
.........
.TTTTTTT.
.........
` },
    "fair-coaster": { name: "Keep Your Arms Inside", map: String.raw`
/.........\
...........
..#######..
..#........
..#..O..../
..#.....#
..#~...~#
..#~.B.~#
..#~...~#
..#B...B#
..#.....#
.........
.........
.TTTTTTT.
---
boost 1 9.5 n
boost 1 1 e
boost 10 1 s
boost 10 4 w
` },
    "fair-carousel": { name: "Not So Merry-Go-Round", map: String.raw`
   /...\
   ..O..
   .....
 /.......\
/.........\
...........
~.........~
~.........~
~.........~
...........
\........./
 \......./
   .....
  .TTTTT.
  .......
---
mill 5.5 7.5 3.7 11 4
` },
    "fair-pinball": { name: "Tilt!", map: String.raw`
 /.......\
/....O....\
...........
...B...B...
...........
.B...B...B.
...........
...........
vv.......vv
vvv.....vvv
\........./
 .........
 .TTTTTTT.
---
mill 2.5 7.5 1.4 -2.5
mill 8.5 7.5 1.4 2.5
boost 0.5 6.5 n
boost 10.5 6.5 n
` },
  },
} satisfies Course;
