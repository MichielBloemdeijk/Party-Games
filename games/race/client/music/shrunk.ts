import { BELL, BOSSA, BOX, DROPS, DUCK, DRIVE, FLUTE, HAZE, KEYS, MARIMBA, PIANO, PIZZ, PUMP, RAVE, ROUND, SUB, SWELL, TOY, UPRIGHT, VIBES, WARM } from "./sounds.ts";
import type { Band, Tune } from "./writer.ts";

// The Shrunk Cup. The tune is small and quick: it waits for the beat, pecks twice beside it and tumbles down.
export const SHRUNK: Tune = {
  o: "-b-b9.7. -a-a8.6. -------- ----8.a. -b-b9.7. -c-ca.8. -------- ----e.b.",
  a: "-b-b9.7. -a-a8.6. -9-9c.b. a...8.-- -b-b9.7. -c-ca.8. b.c.d.f. e.....--", close: "e...7.--",
  b: "9...b... e...c... b.a.9.a. 8.....-- 9...b... e...c.e. d.c.b.a. 8...b.--",
  reply: "-------- -------- -------- ------ac -------- -------- -------- --be-be-",
  dash: "-bbb9977 -aaa8866 -999ccbb a.aa8.88 -bbb9977 -cccaa88 bbccddff e.be.be.",
  end: "-b-b9.7. b.c.d.f. e.......",
  roots: { a: [0, 4, 5, 1, 0, 1, 4, 0], b: [2, 5, 0, 1, 2, 3, 4, 4], end: [0, 4, 0] },
};
export const SHRUNK_BANDS: Record<string, Band> = {
  // The music of a shop at night, after too much sugar: a vibraphone, a guitar that plays bossa nova, and a flute.
  aisle: {
    key: 43, scale: "major", swing: 0.5, tempo: 1.02, level: [0.94, 0.88],
    solo: { roots: [1, 4, 0, 5, 1, 4, 0, 0], tune: "a.c.8.a. b...8.-- b.e.9.b. c...9.-- c.a.c.f. d...b.-- e.b.9.b. e...b.--" },
    sings: [{ in: "oarcfs", by: VIBES, octave: 1 }, { in: "bt", by: FLUTE, octave: 1 }, { in: "a", by: FLUTE, play: "reply", octave: 1, loud: 0.7 }, { in: "r", by: FLUTE, octave: 1, loud: 0.4 }],
    layers: [
      { in: "qst", by: BOSSA, as: "strum", play: "6-----6---6-----", low: 57, loud: 0.45 }, { in: "oabcr", by: BOSSA, as: "strum", play: "7--7--7---7--7-- --7--7----7--7--", low: 57, loud: 0.42 }, { in: "qstf", by: WARM, as: "hold" }, { in: "b", by: WARM, as: "hold", loud: 0.7 },
      { in: "qst", by: UPRIGHT, as: "bass", play: "0.....4.4.....--", low: 36, loud: 0.8 }, { in: "oc", by: UPRIGHT, as: "bass", play: "0.....4-4.....0-", low: 36 }, { in: "abr", by: UPRIGHT, as: "bass", play: "0..0--4-4..4--07 0..0--4-4..7--42", low: 36 }, { in: "f", by: UPRIGHT, as: "bass", play: "0.....4-4.....0-", last: "0...............", low: 36 },
      { in: "oabcrf", by: "rim", play: "7--7--7---7--7--", last: "7--7--7---7-7-77" }, { in: "abr", by: "kick", play: "8-----6-8-----6-" }, { in: "ocf", by: "kick", play: "7-------7-------" },
      { in: "abr", by: "snare", play: "----5--2----5-2-", last: "----5--2-4-5-567" }, { in: "abr", by: "hat", play: "5353535353535353" }, { in: "ocst", by: "shaker", play: "5-3-5-3-5-3-5-3-" }, { in: "br", by: "bongo", play: "------5-----5-55" },
    ],
  },
  // Splashing about: a rubber duck sings, everything plops, and the beat limps like somebody on wet tiles.
  bath: {
    key: 41, scale: "major", swing: 0.65, tempo: 0.93, level: [1.06, 1.09],
    solo: { roots: [0, 0, 3, 3, 1, 1, 4, 4], tune: "e.b.9.b. e...---- c.e.a.c. e...---- c.a.8.a. c...---- d.b.8.b. d...b..." },
    sings: [{ in: "arf", by: DUCK, octave: 1 }, { in: "ocbst", by: MARIMBA, octave: 1 }, { in: "b", by: DUCK, octave: 0, loud: 0.5 }, { in: "a", by: MARIMBA, play: "reply", octave: 1, loud: 0.7 }, { in: "r", by: MARIMBA, octave: 1, loud: 0.5 }],
    layers: [
      { in: "qst", by: SWELL, as: "hold", loud: 0.8 }, { in: "qst", by: DROPS, as: "pick", play: "0---2---1---3---", low: 65 }, { in: "oabcrf", by: PIZZ, as: "strum", play: "--7---7---7---7-", low: 58, loud: 0.65 }, { in: "br", by: DROPS, as: "pick", play: "0-2-1-3-2-4-3-2-", low: 65, loud: 0.7 },
      { in: "qst", by: ROUND, as: "bass", play: "0.......4.......", low: 34, loud: 0.8 }, { in: "oc", by: ROUND, as: "bass", play: "0.--....4.--....", low: 34 }, { in: "abr", by: ROUND, as: "bass", play: "0.--2.--4.--5.4.", low: 34 }, { in: "f", by: ROUND, as: "bass", play: "0.--2.--4.--5.4.", last: "0...............", low: 34 },
      { in: "oabcrf", by: "kick", play: "8-------8-------" }, { in: "abr", by: "snare", play: "----7-------7---", last: "----7-----6-6-7-" }, { in: "abr", by: "hat", play: "6---8-3-6---8-3-" }, { in: "oc", by: "brush", play: "----6---5---6-3-" },
      { in: "oabrqst", by: "bubble", play: "----------5---7- ------6--------- - --6-----------8-" }, { in: "c", by: "bubble", play: "- 6---8---5---9---" },
    ],
  },
};

/**
 * House Party. A riff of three uneven steps, over four chords that go round. It comes in after the build-up, twice, with everything under it. In the break somebody
 * remembers the tune of the cup, and then the drums roll.
 */
const PARTY: Tune = {
  o: "b..b..9. -9-7.9.- -------- ----a.8. b..b..9. -9-7.9.- -------- ----d.f.",
  a: "b..b..9. -9-7.9.- b..b..d. -d-a.8.- b..b..9. -9-7.c.- d..d..b. -a-8.6.-", close: "-b-9.7.-",
  b: "e...b.d. c.....-- d...b.9. a.....-- b..b..9. -9-7.9.- b..b..d. -d-a.8.-",
  reply: "-------- ------ce -------- ------df -------- ------ce -------- --------",
  dash: "b.bb.b99 -997.99- b.bb.bdd -dda.88- b.bb.b99 -997.cc- d.dd.dbb -aa8.66-",
  end: "b..b..9. -d-a.8.d e.......",
  roots: { a: [0, 5, 2, 6, 0, 5, 2, 6], b: [0, 5, 2, 6, 0, 5, 2, 6], end: [0, 6, 0] }, form: { race: ["o", "a", "c", "r", "b", "r"], last: ["r", "b", "c", "r"] },
};
const PARTY_BAND: Band = {
  key: 43, scale: "minor", swing: 0.5, tempo: 0.98, level: [1.06, 0.86],
  solo: { roots: [0, 5, 2, 6, 0, 5, 6, 6], tune: "-b-b9.7. c...9.-- -b-bd.b. a...8.-- b..b..9. -9-7.9.- a.a.a.a. dddddddd" },
  sings: [{ in: "arbf", by: RAVE, octave: 1 }, { in: "ocst", by: PIANO, octave: 1 }, { in: "a", by: PIANO, play: "reply", octave: 1, loud: 0.7 }, { in: "r", by: PIANO, octave: 0, loud: 0.8 }],
  layers: [
    { in: "qst", by: HAZE, as: "hold" }, { in: "abr", by: PUMP, as: "strum", play: "--8.--8.--8.--8.", low: 57 }, { in: "cf", by: HAZE, as: "hold", loud: 1.2 }, { in: "o", by: PIANO, as: "strum", play: "6--6--6---6--6--", low: 55, loud: 0.35 }, { in: "qst", by: KEYS, as: "pick", play: "0--1--2---1-2---", low: 62, loud: 0.4 },
    { in: "qst", by: SUB, as: "bass", play: "0.....0...--0---", low: 33, loud: 0.8 }, { in: "o", by: SUB, as: "bass", play: "--0.--0.--0.--0.", low: 33 }, { in: "abr", by: DRIVE, as: "bass", play: "--0.-00.--0.--7.", low: 33 }, { in: "c", by: SUB, as: "bass", play: "0.......0.......", low: 33, loud: 0.8 }, { in: "f", by: DRIVE, as: "bass", play: "--0.-00.--0.--7.", last: "0...............", low: 33 },
    { in: "oabr", by: "kick", play: "9---9---9---9---" }, { in: "f", by: "kick", play: "9---9---9---9---", last: "9---------------" }, { in: "c", by: "kick", play: "7---7---7---7--- 7---7---7---7--- 7---7---7---7--- 7---7---7---7--- 7---7---7---7--- 7---7---7---7--- 7-7-7-7-7-7-7-7- 7---------------" },
    { in: "abrf", by: "clap", play: "----8-------8---", last: "----8-------8--7" }, { in: "abr", by: "hat", play: "3-9-3-9-3-9-3-92" }, { in: "oc", by: "hat", play: "--7---7---7---7-" }, { in: "br", by: "shaker", play: "5353535353535353", loud: 0.8 },
    { in: "c", by: "snare", play: "- - - - 3---3---3---3--- 4---4---4---4--- 4-4-4-4-5-5-5-5- 5555666677778---" }, { in: "ar", by: "splash", play: "9--------------- - - - - - - -" },
  ],
};

// Nap Time. A lullaby that rocks to and fro between two notes, on a music box. In the last lap the room wakes up a little.
const LULLABY: Tune = {
  o: "b.9.b.9. a...8.-- -------- ----a.c. e.d.c.b. a...c.-- -------- ----9.b.",
  a: "b.9.b.9. a...8.-- 9.8.9.b. c.....-- e.d.c.b. a...c.-- b.9.8.9. 7.....--", close: "7.....--",
  b: "e.....c. b.....9. c...a... 8.....-- e.....c. b...9... a.b.a.8. 8...b.--",
  reply: "-------- ------ca -------- -----aec -------- ------ca -------- --9-b-e-",
  dash: "bb99bb99 a.aa8.8a 99889bbb c.cac.e. eeddccbb a.aac.ca bb998899 7.779.b.",
  end: "b.9.b.9. b.a.8.d. e.......",
  roots: { a: [0, 1, 0, 3, 5, 1, 4, 0], b: [3, 0, 3, 4, 3, 0, 1, 4], end: [0, 4, 0] },
};
const LULLABY_BAND: Band = {
  key: 41, scale: "major", swing: 0.66, tempo: 0.86, level: [0.87, 0.85],
  solo: { roots: [5, 2, 3, 0, 5, 2, 1, 4], tune: "c...9... b...9... a...c... -b-b9.7. e...c... d...b... a...c... b...8..." },
  sings: [{ in: "oarcfst", by: BOX, octave: 1 }, { in: "b", by: FLUTE, octave: 1, loud: 0.8 }, { in: "a", by: BELL, play: "reply", octave: 1, loud: 0.4 }, { in: "r", by: BOX, octave: 2, loud: 0.25 }, { in: "r", by: FLUTE, octave: 0, loud: 0.8 }],
  layers: [
    { in: "qstoabcrf", by: SWELL, as: "hold", loud: 0.9 }, { in: "qst", by: TOY, as: "pick", play: "0---1---2---1---", low: 65, loud: 0.3 }, { in: "oabcr", by: TOY, as: "pick", play: "0-1-2-1-3-1-2-1-", low: 60, loud: 0.32 },
    { in: "qst", by: SUB, as: "bass", play: "0.......4.......", low: 34, loud: 0.8 }, { in: "oc", by: SUB, as: "bass", play: "0.......4.......", low: 34 }, { in: "abr", by: SUB, as: "bass", play: "0.....0.4.....4.", low: 34 }, { in: "f", by: SUB, as: "bass", play: "0.......4.......", last: "0...............", low: 34 },
    { in: "oabcr", by: "kick", play: "5-------5-------" }, { in: "oabcr", by: "shaker", play: "5---7-3-5---7-3-" }, { in: "abr", by: "brush", play: "----5-------5-3-" }, { in: "br", by: "rim", play: "----3-------3---" },
    { in: "abr", by: "kick", play: "4---4---4---4-4-", late: true }, { in: "abr", by: "hat", play: "6-3-8-3-6-3-8-3-", late: true }, { in: "br", by: "clap", play: "----4-------4---", late: true },
  ],
};
export const SPECIALS: Record<string, [Tune, Band]> = { house: [PARTY, PARTY_BAND], nap: [LULLABY, LULLABY_BAND] };
