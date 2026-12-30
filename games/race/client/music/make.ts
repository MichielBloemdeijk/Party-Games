import { BASSOON, BELL, BRASS, CLARINET, GHOST, MUTED, ORGAN, PIZZ, ROUND, SUB, SWELL, TOY, WARM } from "./sounds.ts";
import type { Band, Tune } from "./writer.ts";

// The Make-Believe Cup. A waltz: the tune swings up through the whole chord to the top, turns round there and trips down again.
export const MAKE: Tune = {
  bar: 6, form: { race: ["o", "a", "b", "a", "c", "r"], sprint: ["r", "r"] },
  o: "7.9.b. e...c. ------ --8.b. 8.a.c. d...b. ------ --9.b.",
  a: "7.9.b. e...c. ba9.7. 8...-- 8.a.c. d...b. cba.8. 9...--", close: "7...--",
  b: "-e-e.. d...b. -d-d.. c...a. -c-c.. b...9. a.b.a. 8...b.",
  reply: "------ ------ ------ ----bd ------ ------ ------ ----be",
  dash: "7799bb e.eecc ba9977 8.8b8b 88aacc d.ddbb cbaa88 9.9b9b",
  end: "7.9.b. d.b.d. e.....",
  roots: { a: [0, 3, 0, 4, 1, 4, 1, 0], b: [0, 2, 4, 3, 3, 0, 1, 4], end: [0, 4, 0] },
};
export const MAKE_BANDS: Record<string, Band> = {
  // The merry-go-round: an organ, small bells, and oom-pah-pah.
  funfair: {
    key: 43, scale: "major", swing: 0.5, tempo: 1.05, level: [1.21, 1.07],
    solo: { roots: [3, 3, 0, 0, 1, 1, 4, 4], tune: "e.c.a. c..... b.9.7. 9..... a.c.f. c..... b.d.f. d...--" },
    sings: [{ in: "abrf", by: ORGAN, octave: 1 }, { in: "ocst", by: BELL, octave: 1 }, { in: "a", by: BELL, play: "reply", octave: 1, loud: 0.6 }, { in: "r", by: BELL, octave: 2, loud: 0.15 }, { in: "r", by: BRASS, octave: 0, loud: 0.45 }],
    layers: [
      { in: "qst", by: ORGAN, as: "hold", loud: 0.22 }, { in: "qst", by: TOY, as: "pick", play: "0---1---2---", low: 65, loud: 0.4 }, { in: "oabcrf", by: ORGAN, as: "strum", play: "----7-.-7-.-", low: 57, loud: 0.7 },
      { in: "qst", by: ROUND, as: "bass", play: "0.....------ 4.....------", low: 36, loud: 0.8 }, { in: "oabcr", by: ROUND, as: "bass", play: "0...-------- 4...--------", low: 36 }, { in: "f", by: ROUND, as: "bass", play: "0...--------", last: "0...........", low: 36 },
      { in: "oabcrf", by: "kick", play: "9-----------" }, { in: "abrf", by: "snare", play: "----5---5---", last: "----5-5-6-78" }, { in: "oabcr", by: "hat", play: "----7---7-4-" }, { in: "abr", by: "splash", play: "7----------- - - -" }, { in: "br", by: "sleigh", play: "5-5-5-5-5-5-" },
    ],
  },
  // A theatre made of paper: a toy piano, plucked strings, a clarinet and two wooden blocks.
  popup: {
    key: 48, scale: "major", swing: 0.58, tempo: 1.01, level: [1.36, 1.15], roots: { a: [0, 5, 0, 4, 1, 4, 3, 0] },
    solo: { roots: [5, 2, 3, 0, 5, 2, 1, 4], tune: "c...9. b..... a.c.e. b..... e.d.c. d..... c.a.8. b...--" },
    sings: [{ in: "arfst", by: TOY, octave: 1 }, { in: "bc", by: CLARINET, octave: 0 }, { in: "o", by: PIZZ, octave: 1 }, { in: "a", by: CLARINET, play: "reply", octave: 0, loud: 0.8 }, { in: "r", by: CLARINET, octave: 0, loud: 0.7 }, { in: "b", by: TOY, octave: 1, loud: 0.3 }],
    layers: [
      { in: "qst", by: WARM, as: "hold" }, { in: "qst", by: PIZZ, as: "pick", play: "0---1---2---", low: 60, loud: 0.5 }, { in: "oabcr", by: PIZZ, as: "strum", play: "----7---7--- ----7-5-7---", low: 57, loud: 0.6 }, { in: "abr", by: PIZZ, as: "pick", play: "0-1-2-3-2-1-", low: 60, loud: 0.45 }, { in: "f", by: PIZZ, as: "strum", play: "9---7---7---", last: "9-----------", low: 57, loud: 0.8 },
      { in: "qst", by: ROUND, as: "bass", play: "0...--------", low: 36, loud: 0.7 }, { in: "oabcr", by: ROUND, as: "bass", play: "0.------4.-- 0.--4.--2.--", low: 36 }, { in: "f", by: ROUND, as: "bass", play: "0.------4.--", last: "0...........", low: 36 },
      { in: "oabcr", by: "rim", play: "----8---6-5- ----8---6---" }, { in: "abrf", by: "kick", play: "8-----------" }, { in: "abr", by: "brush", play: "6-3-7-3-7-3-", last: "6-3-7-5-7-99" }, { in: "ocst", by: "shaker", play: "5---4---4---" }, { in: "br", by: "bongo", play: "------5---6-" },
    ],
  },
  // Somebody sneaks past on feet that are far too big: a bassoon, low plucks, and a stamp that comes a little late.
  soup: {
    key: 41, scale: "harmonic", swing: 0.66, tempo: 0.93, level: [1.15, 0.97], roots: { a: [0, 3, 0, 4, 1, 4, 3, 0] },
    solo: { roots: [0, 0, 3, 3, 1, 1, 4, 4], tune: "7.-9.- b...-- a.-c.- e...-- 8.-a.- c...-- b.-d.- d...b-" },
    sings: [{ in: "oarf", by: BASSOON, octave: 0 }, { in: "bst", by: CLARINET, octave: 0 }, { in: "c", by: PIZZ, octave: 1 }, { in: "a", by: PIZZ, play: "reply", octave: 1, loud: 0.8 }, { in: "r", by: PIZZ, octave: 1, loud: 0.8 }, { in: "b", by: PIZZ, octave: 1, loud: 0.5 }],
    layers: [
      { in: "qst", by: SWELL, as: "hold", loud: 0.8 }, { in: "qst", by: PIZZ, as: "pick", play: "0---2---1---", low: 53, loud: 0.6 }, { in: "oabcr", by: PIZZ, as: "strum", play: "------7---7- ------7-----", low: 56, loud: 0.6 }, { in: "br", by: WARM, as: "hold", loud: 0.7 }, { in: "f", by: PIZZ, as: "strum", play: "8-----7---7-", last: "9-----------", low: 56 },
      { in: "qst", by: ROUND, as: "bass", play: "0...------4-", low: 34, loud: 0.75 }, { in: "oc", by: ROUND, as: "bass", play: "0.------4.-- 0.----------", low: 34 }, { in: "abr", by: ROUND, as: "bass", play: "0.--2.--4.-- 0.--4.--2.--", low: 34 }, { in: "f", by: ROUND, as: "bass", play: "0.--2.--4.--", last: "0...........", low: 34 },
      { in: "oabcr", by: "tom", play: "8----------- ------8-----" }, { in: "abrf", by: "kick", play: "9-----------" }, { in: "oabcr", by: "brush", play: "5---7-4-7-4-" }, { in: "abr", by: "snare", play: "--------5--- --------5-3-", last: "----5-4-6-78" }, { in: "br", by: "rim", play: "--6---6-----" },
    ],
  },
  // The Moon, as grand as it gets: a voice like a ghost over brass and kettledrums. In the break you can see the studio: a toy piano and a clapperboard.
  moon: {
    key: 40, scale: "minor", swing: 0.5, tempo: 0.96, level: [0.78, 0.7], roots: { a: [0, 5, 0, 4, 6, 2, 3, 0], b: [0, 2, 4, 3, 3, 0, 3, 4] },
    solo: { roots: [2, 6, 2, 6, 5, 2, 3, 4], tune: "b-9-b- d...-- 9-b-d- a...-- c-9-c- b...-- a-c-e- d...b." },
    sings: [{ in: "abrf", by: GHOST, octave: 1 }, { in: "ost", by: BRASS, octave: 0, loud: 0.8 }, { in: "c", by: TOY, octave: 1 }, { in: "a", by: BRASS, play: "reply", octave: 0, loud: 0.6 }, { in: "r", by: BRASS, octave: 0, loud: 0.6 }],
    layers: [
      { in: "qstoabrf", by: SWELL, as: "hold", loud: 1.2 }, { in: "abr", by: MUTED, as: "pick", play: "0-1-2-3-2-1-", low: 57, loud: 0.6 }, { in: "c", by: PIZZ, as: "strum", play: "----7---7---", low: 57, loud: 0.6 },
      { in: "qstof", by: SUB, as: "bass", play: "0...........", low: 33, loud: 0.85 }, { in: "abr", by: SUB, as: "bass", play: "0.....0.4.7. 0.....0.4...", low: 33 }, { in: "c", by: PIZZ, as: "bass", play: "0-------4---", low: 45 },
      { in: "qof", by: "tom", play: "8-------5-6-", last: "8---5-6-7-89" }, { in: "abr", by: "tom", play: "7-------5--- ------5-5-6-", last: "7---5-5-7788" }, { in: "abr", by: "kick", play: "9-------7---" }, { in: "abr", by: "snare", play: "----6---6-33", last: "----6-6-6677" }, { in: "abr", by: "hat", play: "5-3-5-3-5-3-" },
      { in: "o", by: "brush", play: "----5---5---" }, { in: "c", by: "rim", play: "7---4---4-4-" }, { in: "c", by: "clap", play: "9----------- - - -" }, { in: "oar", by: "splash", play: "8----------- - - - - - - -" }, { in: "f", by: "splash", play: "- - 9-----------" },
    ],
  },
};
