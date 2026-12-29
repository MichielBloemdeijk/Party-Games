import type { Course } from "./index.ts";

/** Stone, gates and people who want you out: here you wait for the right moment. */
export default {
  name: "Castle Crumble",
  mood: "plain", grass: "#5f9468", trim: "#b4bac6", land: "#7c8a6a", trees: "pine",
  holes: {
    // Through the big gate while it is open, or around through the little door of the kitchen.
    "castle-gate": { name: "Knock Knock", map: String.raw`
/.........\
...........
.....O.....
...........
...........
#.##...####
#.##...####
...........
...........
...........
\........./
  .TTTTT.
  .TTTTT.
---
slide 3.28 6 4.68 6 1.4 0.4 5
slide 7.72 6 6.32 6 1.4 0.4 5
post 5.5 3.9 0.45
` },
    // Purple comes out right at the cup, but a guard stands before it. Orange is open, and a detour. The one in the middle is the toilet.
    "castle-secret": { name: "Secret Passage", map: String.raw`
/.........\
...........
..O...#....
......#....
......#....
......#....
###########
...#####...
...#####...
...........
...........
...........
...........
  .TTTTT.
  .TTTTT.
---
pipe 1.5 7.5 2.5 4.6 n
pipe 9.5 7.5 9.5 5.3 n
pipe 5.5 9.8 0.6 12.4 e
slide 0.9 8.6 2.1 8.6 1.3 0.4 3
` },
    // The cup is on top, behind a wall. Go around and up from the side: too soft and you roll back, too hard and you roll off the other side.
    "castle-hill": { name: "King of the Hill", map: String.raw`
~~.......~~
~.........~
..^^^^^^^..
..<^^^^^>..
..<<...>>..
..<<.O.>>..
..<<...>>..
..<vvvvv>..
..vvvvvvv..
...........
...........
...........
...........
  .TTTTT.
  .TTTTT.
---
wall 4 7 7 7
` },
    // One narrow bridge in front, and wide ones around the corner.
    "castle-moat": { name: "Moat Point", map: String.raw`
/.........\
...........
..~~~~~~~..
..~#...#~..
...........
.....O.....
...........
..~#...#~..
..~~~.~~~..
..~~~.~~~..
...........
...........
...........
.TTTTT.....
.TTTTT.....
---
slide 4 6.7 7 6.7 1.5 0.5 3.4
` },
    // Three rows of guards who walk up and down, with straw along the sides.
    "castle-guards": { name: "Changing of the Guard", map: String.raw`
 /.....\
/.......\
....O....
.........
,.......,
,.......,
,.......,
,.......,
,.......,
,.......,
,.......,
.........
.........
.TTTTTTT.
.TTTTTTT.
---
slide 1.2 4.7 4.8 4.7 1.2 0.6 4
slide 4.2 4.7 7.8 4.7 1.2 0.6 4
slide 4.8 7.2 1.2 7.2 1.2 0.6 5
slide 7.8 7.2 4.2 7.2 1.2 0.6 5
slide 1.2 9.7 4.8 9.7 1.2 0.6 6
slide 4.2 9.7 7.8 9.7 1.2 0.6 6
` },
  },
} satisfies Course;
