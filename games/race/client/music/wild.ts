import { BELL, BRASS, DROPS, DRIVE, FLUTE, GLASS, HAZE, KEYS, MARIMBA, MUTED, OCARINA, ROUND, SUB, SWELL, WARM } from "./sounds.ts";
import type { Band, Tune } from "./writer.ts";

// The Wild Cup. The tune knocks three times on the same note, jumps up a fifth and stamps back down in steps of three. Every time it starts a step higher.
export const WILD: Tune = {
  o: "7.77b.9. a..9..7. -------- ----b.8. 7.77b.9. a..9..c. -------- ----8.b.",
  a: "7.77b.9. a..9..7. 8.88c.a. b..a..8. 7.77b.9. a..9..c. e..d..c. b...8...", close: "b...7.--",
  b: "e.....dc b...9.-- d.....cb a...8.-- c.....ba 9...c.-- b.a.b.c. d...b.--",
  reply: "-------- ------ce -------- ------bd -------- ------ec -------- -----bdb",
  dash: "7777b.99 a.a9.97c 8888c.aa b.ba.a8d 7777b.99 a.a9.9cc e.ed.dcc b.b.8.88",
  end: "7.77b.9. b.a.b.d. e.......",
  roots: { a: [0, 3, 1, 4, 0, 3, 5, 4], b: [5, 0, 4, 1, 3, 5, 2, 4], end: [0, 4, 0] },
};

export const WILD_BANDS: Record<string, Band> = {
  // Thin, clear air: glass and small bells, a bass that hops like a horse before a sledge, and soft sleigh bells.
  snow: {
    key: 48, scale: "lydian", swing: 0.5, tempo: 1.03, level: [1.12, 1.07], roots: { a: [0, 1, 1, 4, 0, 1, 5, 4], b: [5, 0, 4, 1, 1, 5, 2, 4] },
    solo: { roots: [0, 0, 1, 1, 0, 0, 5, 4], tune: "b...9... b...e... a...c... 8.....-- 9...b... e...b... c...9... 8...b..." },
    sings: [{ in: "arfcst", by: GLASS, octave: 1 }, { in: "ob", by: FLUTE, octave: 1, loud: 0.7 }, { in: "a", by: BELL, play: "reply", octave: 1, loud: 0.4 }, { in: "r", by: FLUTE, octave: 0, loud: 0.8 }],
    layers: [
      { in: "qstabcrf", by: WARM, as: "hold" }, { in: "qst", by: DROPS, as: "pick", play: "0---2---1---3---", low: 67 }, { in: "ob", by: DROPS, as: "pick", play: "0-2-1-3-2-4-3-2-", low: 67 }, { in: "ar", by: DROPS, as: "strum", play: "--7---7---7---7-", low: 60 },
      { in: "qst", by: ROUND, as: "bass", play: "0.......4.......", low: 36, loud: 0.75 }, { in: "oabr", by: ROUND, as: "bass", play: "0.--0---4.--4---", low: 36 }, { in: "c", by: ROUND, as: "bass", play: "0.......--------", low: 36 }, { in: "f", by: ROUND, as: "bass", play: "0.--0---4.--4---", last: "0...............", low: 36 },
      { in: "oabrc", by: "sleigh", play: "8-5-7-5-8-5-7-5-" }, { in: "qst", by: "sleigh", play: "5---4---5---4---" }, { in: "oabcr", by: "kick", play: "9-------8-------" }, { in: "f", by: "kick", play: "9-------8-------", last: "9---------------" },
      { in: "abr", by: "snare", play: "----7--3----7-33", last: "----7--3--5-6677" }, { in: "abr", by: "brush", play: "4-4-6-4-4-4-6-4-" }, { in: "arf", by: "splash", play: "6--------------- - - - - - - -" },
    ],
  },
  // Wood and skin: a marimba dances over hand drums, and a flute answers from between the trees.
  jungle: {
    key: 41, scale: "mixolydian", swing: 0.54, tempo: 0.94, level: [0.93, 0.82],
    solo: { roots: [0, 0, 6, 6, 3, 3, 4, 4], tune: "7-77b.9. 7...---- 8-88a.8. 6...---- a-aac.e. c...---- b-bbd.f. d...b..." },
    sings: [{ in: "oarcfs", by: MARIMBA, octave: 1 }, { in: "bt", by: FLUTE, octave: 1 }, { in: "a", by: FLUTE, play: "reply", octave: 1, loud: 0.7 }, { in: "r", by: FLUTE, octave: 1, loud: 0.55 }],
    layers: [
      { in: "qst", by: WARM, as: "hold", loud: 1.1 }, { in: "bf", by: WARM, as: "hold" }, { in: "qst", by: MARIMBA, as: "pick", play: "0--2--1---3-2---", low: 53, loud: 0.4 }, { in: "oabr", by: MARIMBA, as: "pick", play: "0-21-2-0-21-3-2-", low: 53, loud: 0.42 },
      { in: "qst", by: SUB, as: "bass", play: "0.....0.4.......", low: 34, loud: 0.7 }, { in: "oabr", by: SUB, as: "bass", play: "0..0--4...0-7.4-", low: 34 }, { in: "c", by: SUB, as: "bass", play: "0.......----0-4-", low: 34 }, { in: "f", by: SUB, as: "bass", play: "0..0--4...0-7.4-", last: "0...............", low: 34 },
      { in: "oabcrf", by: "conga", play: "7--5---67--5--66", last: "7--5-7-67-778899" }, { in: "abcr", by: "bongo", play: "--5-7-5---5-7-55" }, { in: "st", by: "conga", play: "5-----4---5-----" }, { in: "abrf", by: "kick", play: "8-----6-8-------", last: "9---------------" },
      { in: "oabr", by: "shaker", play: "6-456-456-456-45" }, { in: "br", by: "rim", play: "6--6--6---6-6---" }, { in: "r", by: "clap", play: "----6-------6---" },
    ],
  },
  // Far below: a hollow voice that glides, chords that come and go like waves, bubbles, and half as many beats.
  deep: {
    key: 38, scale: "dorian", swing: 0.5, tempo: 0.88, level: [0.88, 0.89], roots: { a: [0, 3, 1, 4, 0, 3, 3, 4], b: [3, 0, 4, 1, 3, 3, 2, 4] },
    solo: { roots: [0, 0, 3, 3, 0, 0, 6, 4], tune: "b.....9. 7.....-- c.....a. 7.....-- b.....e. b.....-- a...8... b...8..." },
    sings: [{ in: "abrcf", by: OCARINA, octave: 1 }, { in: "ost", by: KEYS, octave: 1 }, { in: "a", by: KEYS, play: "reply", octave: 1, loud: 0.4 }, { in: "r", by: KEYS, octave: 0, loud: 0.6 }],
    layers: [
      { in: "qstoabcrf", by: SWELL, as: "hold" }, { in: "abr", by: KEYS, as: "pick", play: "0-----1---2---1-", low: 57, loud: 0.35 }, { in: "qst", by: KEYS, as: "pick", play: "0-------2---1---", low: 57, loud: 0.4 },
      { in: "qstc", by: SUB, as: "bass", play: "0.........--4...", low: 33, loud: 0.8 }, { in: "oabr", by: SUB, as: "bass", play: "0.....0.--0.4.7.", low: 33 }, { in: "f", by: SUB, as: "bass", play: "0.....0.--0.4.7.", last: "0...............", low: 33 },
      { in: "oabrf", by: "kick", play: "9-----5---6-----", last: "9---------------" }, { in: "abr", by: "snare", play: "--------7------3", last: "--------7--4-556" }, { in: "oc", by: "rim", play: "--------7-------" }, { in: "c", by: "kick", play: "7---------------" }, { in: "oabr", by: "shaker", play: "5-3-5-3-5-3-5-34" },
      { in: "qstoabcr", by: "bubble", play: "------5-7------- - -----------4-6-8 -" }, { in: "br", by: "tom", play: "------------5-4-" }, { in: "ar", by: "splash", play: "6--------------- - - - - - - -" },
    ],
  },
  // The mountain wakes up: low brass, drums that roll, and a bass that stamps on one spot.
  volcano: {
    key: 42, scale: "phrygian", swing: 0.5, tempo: 1.08, level: [0.89, 0.77],
    solo: { roots: [0, 0, 1, 1, 0, 0, 1, 4], tune: "7..87.4. 7.....-- 8..a8.5. 8.....-- 9..a9.7. b.....-- c..ac.e. d...b..." },
    sings: [{ in: "abcrf", by: BRASS, octave: 0 }, { in: "o", by: MUTED, octave: 1, loud: 1.9 }, { in: "st", by: KEYS, octave: 0 }, { in: "a", by: BRASS, play: "reply", octave: 0, loud: 0.5 }, { in: "br", by: OCARINA, octave: 1, loud: 0.55 }],
    layers: [
      { in: "qstcf", by: HAZE, as: "hold", loud: 1.2 }, { in: "oabr", by: MUTED, as: "strum", play: "8--5--7---5-7---", low: 54, loud: 1.1 },
      { in: "qst", by: SUB, as: "bass", play: "0.....0.0.......", low: 34, loud: 0.8 }, { in: "oabr", by: DRIVE, as: "bass", play: "0-00-00-0-00-07-", low: 34 }, { in: "c", by: SUB, as: "bass", play: "0.......0...0...", low: 34, loud: 0.75 }, { in: "f", by: DRIVE, as: "bass", play: "0-00-00-0-00-07-", last: "0...............", low: 34 },
      { in: "abr", by: "kick", play: "9--7----9-7-----" }, { in: "of", by: "kick", play: "9-------9-------", last: "9---------------" }, { in: "abr", by: "snare", play: "----9-------9--4", last: "----9---7-787899" },
      { in: "oabrf", by: "tom", play: "--5--5-6--5--567", last: "9--8--8-9-9-9999", loud: 0.75 }, { in: "c", by: "tom", play: "9-----6-7------- 9-----6-7---6-66", loud: 0.85 }, { in: "q", by: "tom", play: "6-----4---------" },
      { in: "abr", by: "hat", play: "7-3-7-3-7-3-7-3-" }, { in: "arc", by: "splash", play: "8--------------- - - - - - - -" },
    ],
  },
};
