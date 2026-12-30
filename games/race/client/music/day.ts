import type { Band, Sound, Tune } from "./writer.ts";

// The One Day Cup. The tune falls down three steps, leaps up to the fifth and hangs there over the bar line. It is asked again higher, and the third time it goes on to the top.
export const DAY: Tune = {
  o: "9..87.b. ..a98.-- -------- ----cba. 9..87.b. ..a98.-- -------- ----8.b.",
  a: "9..87.b. ..a98.-- 7..89.c. ..cba.-- 9..87.b. ..bcd.-- e..dc.a. b..98.--", close: "b..87.--",
  b: "aa.ac.a. b...8.-- 99.9b.9. c...9.-- aa.ac.e. d...b.-- f..ec.a. b...8.--",
  reply: "-------- -----bdb -------- -----ace -------- -----bdb -------- --------",
  dash: "9.987.bb ..a98.78 7.789.cc ..cba.9a 9.987.bb ..bcd.bd e.edc.ac b..98.78",
  end: "9..87.b. ..cdb.d. e.......",
  roots: { a: [0, 4, 5, 3, 0, 4, 3, 4], b: [3, 4, 2, 5, 3, 4, 1, 4], end: [0, 4, 0] },
};

// Instruments.
const HORN: Sound = { tones: [1, 0.62, 0.42, 0.2, 0.1, 0.05], gain: 0.041, attack: 0.022, hold: true, wide: 5, vibrato: 9, slide: -60 };
const FLUTE: Sound = { tones: [1, 0.22, 0.07, 0.02], gain: 0.054, attack: 0.03, hold: true, vibrato: 12 };
const BELL: Sound = { tones: [1, 0, 0.05, 0.28, 0, 0, 0, 0.05], gain: 0.078, attack: 0.003, ring: 0.7 };
const DROPS: Sound = { tones: [1, 0.08, 0.16], gain: 0.03, attack: 0.004, ring: 0.2 };
const WARM: Sound = { tones: [1, 0.35, 0.16, 0.08], gain: 0.011, attack: 0.16, hold: true, wide: 5 };
const ROUND: Sound = { tones: [1, 0.6, 0.3, 0.14], gain: 0.105, attack: 0.008 };
const MANDOLIN: Sound = { tones: [1, 0.7, 0.45, 0.3, 0.16, 0.1], gain: 0.1, attack: 0.003, ring: 0.2, bite: [3800, 1100], tremolo: true };
const NYLON: Sound = { tones: [1, 0.55, 0.25, 0.12, 0.05], gain: 0.085, attack: 0.004, ring: 0.6, bite: [2600, 600] };
const REED: Sound = { tones: [1, 0.3, 0.4, 0.12, 0.12], gain: 0.032, attack: 0.05, hold: true, wide: 6 };
const UPRIGHT: Sound = { tones: [1, 0.55, 0.18, 0.06], gain: 0.12, attack: 0.01, slide: -40 };
const TWANG: Sound = { tones: [1, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12], gain: 0.088, attack: 0.003, ring: 0.75, bite: [3000, 700], slide: -90, vibrato: 14 };
const MUTED: Sound = { tones: [1, 0.7, 0.4, 0.2], gain: 0.075, attack: 0.003, ring: 0.16, bite: [1800, 400] };
const WHISTLE: Sound = { tones: [1, 0.05, 0.015], gain: 0.046, attack: 0.04, hold: true, vibrato: 22, slide: -160 };
const STEEL: Sound = { tones: [1, 0.5, 0.4, 0.25, 0.12], gain: 0.046, attack: 0.003, ring: 0.3, bite: [2800, 900] };
const NEON: Sound = { tones: [1, 0.42, 0.24, 0.1, 0.05], gain: 0.043, attack: 0.02, hold: true, wide: 9, vibrato: 11, glide: true };
const KEYS: Sound = { tones: [1, 0.3, 0.02, 0.1], gain: 0.068, attack: 0.005, ring: 0.8 };
const SPARK: Sound = { tones: [1, 0.3, 0.02, 0.1], gain: 0.028, attack: 0.005, ring: 0.3 };
const HAZE: Sound = { tones: [1, 0.5, 0.25, 0.12, 0.06], gain: 0.0115, attack: 0.3, hold: true, wide: 10 };
const DRIVE: Sound = { tones: [1, 0.8, 0.5, 0.3, 0.16], gain: 0.17, attack: 0.005, bite: [1900, 420] };

export const DAY_BANDS: Record<string, Band> = {
  // Six in the morning: a horn over a wide chord, bells that sparkle on the wet runway, and a bass in steady steps.
  airport: {
    key: 46, scale: "major", swing: 0.5, tempo: 1, level: [1.05, 0.88],
    solo: { roots: [5, 3, 0, 4, 5, 3, 1, 4], tune: "c...9... a...7... 9...b... 8....... c...e... a...c... a.a.c.c. b.b.d.d." },
    sings: [{ in: "arf", by: HORN, octave: 1 }, { in: "b", by: FLUTE, octave: 1 }, { in: "ocst", by: BELL, octave: 1 }, { in: "a", by: BELL, play: "reply", octave: 1, loud: 0.5 }, { in: "rf", by: BELL, play: "a", octave: 2, loud: 0.2 }],
    layers: [
      { in: "qstoabcr", by: WARM, as: "hold" }, { in: "f", by: WARM, as: "hold", loud: 1.6 },
      { in: "qst", by: DROPS, as: "pick", play: "0-1-2-3-4-3-2-1-", low: 65 }, { in: "oabr", by: DROPS, as: "pick", play: "0-123-2-4-321-2-", low: 65 },
      { in: "qst", by: ROUND, as: "bass", play: "0.......4...7...", low: 34, loud: 0.75 }, { in: "oc", by: ROUND, as: "bass", play: "0.....0.4.......", low: 34 }, { in: "abr", by: ROUND, as: "bass", play: "0.0.0.7.0.0.4.7.", low: 34 }, { in: "f", by: ROUND, as: "bass", play: "0.0.0.7.0.0.4.7.", last: "0...............", low: 34 },
      { in: "oc", by: "kick", play: "9-------8-------" }, { in: "abr", by: "kick", play: "9-----7-8-7-----" }, { in: "f", by: "kick", play: "9-----7-8-7-----", last: "9---------------" },
      { in: "abr", by: "snare", play: "----9-------9---", last: "----9---5-6-7689" }, { in: "oc", by: "snare", play: "----------------", last: "--------4-5-6789" }, { in: "f", by: "snare", play: "----9-------9-79", last: "9---------------" },
      { in: "abr", by: "hat", play: "5-4-9-4-5-4-9-5-" }, { in: "oc", by: "shaker", play: "6-3-5-3-6-3-5-3-" }, { in: "st", by: "shaker", play: "4---3---4---3---" },
      { in: "abr", by: "splash", play: "9--------------- - - - - - - -" }, { in: "f", by: "splash", play: "- - 9---------------" },
    ],
  },
  // Noon: a mandolin, a guitar and hands that clap beside the beat. The bass takes three uneven steps in a bar.
  siesta: {
    key: 43, scale: "major", swing: 0.56, tempo: 0.93, level: [1, 0.92], roots: { a: [0, 4, 0, 3, 0, 4, 3, 4], b: [3, 4, 0, 5, 3, 4, 1, 4] },
    solo: { roots: [0, 0, 4, 4, 0, 0, 4, 4], tune: "7879b.9. 7...---- 6786b.8. 6...---- 7879b.e. b...---- d.c.b.8. 6...8..." },
    sings: [{ in: "arf", by: MANDOLIN, octave: 1 }, { in: "ocbst", by: NYLON, octave: 0 }, { in: "b", by: REED, octave: 1, loud: 0.7 }, { in: "a", by: NYLON, play: "reply", octave: 0, loud: 0.9 }, { in: "r", by: REED, octave: 0 }],
    layers: [
      { in: "qst", by: NYLON, as: "pick", play: "0---2---1---3-2- 0---2---3---1---", low: 55, loud: 0.6 }, { in: "oar", by: NYLON, as: "strum", play: "--6---8---6-6-8- --6---8---6---8-", low: 55, loud: 0.45 }, { in: "b", by: NYLON, as: "pick", play: "0-1-2-1-3-1-2-1-", low: 55, loud: 0.6 }, { in: "c", by: NYLON, as: "strum", play: "9--------------- --------6--6--8-", low: 55, loud: 0.5 }, { in: "f", by: NYLON, as: "strum", play: "9--7--9-9-7-9-9-", last: "9---------------", low: 55, loud: 0.6 },
      { in: "st", by: REED, as: "hold", loud: 0.3 },
      { in: "qst", by: UPRIGHT, as: "bass", play: "0.....--4...----", low: 36, loud: 0.8 }, { in: "oabr", by: UPRIGHT, as: "bass", play: "0.....4.....7... 0.....4.....2.4.", low: 36 }, { in: "c", by: UPRIGHT, as: "bass", play: "0.....----------", low: 36 }, { in: "f", by: UPRIGHT, as: "bass", play: "0.....4.....7...", last: "0...............", low: 36 },
      { in: "abrf", by: "kick", play: "8-----6-----5---", last: "9-----6---------" }, { in: "oc", by: "tom", play: "5-----4-----3---" },
      { in: "abr", by: "clap", play: "----8--5----8-5-", last: "----8--5--8-8-88", loud: 1.3 }, { in: "o", by: "clap", play: "- ----6-------6-6-" }, { in: "c", by: "clap", play: "----6-------6--- 7--6--7-7-6-7-6-" }, { in: "f", by: "clap", play: "----8--5----8-8-", last: "9---------------" },
      { in: "oabcr", by: "shaker", play: "5-3-6-3-5-3-6-4-" }, { in: "st", by: "shaker", play: "--3---4---3---4-" }, { in: "br", by: "rim", play: "6-----5-----6---" },
    ],
  },
  // Late in the afternoon: a horse that gallops, a low guitar with a bend in it, and somebody who whistles.
  canyon: {
    key: 40, scale: "dorian", swing: 0.5, tempo: 1.06, level: [0.93, 0.95], roots: { a: [0, 4, 0, 3, 0, 4, 3, 4], b: [3, 4, 2, 3, 3, 2, 1, 4] },
    solo: { roots: [0, 6, 0, 6, 0, 6, 3, 4], tune: "b...9... a..98... 7..89.b. d.....-- e...b... d..ba... c..ba.7. 8...b..." },
    sings: [{ in: "arcfst", by: WHISTLE, octave: 2 }, { in: "ob", by: TWANG, octave: 0 }, { in: "rf", by: TWANG, play: "a", octave: 0, loud: 0.7 }, { in: "a", by: TWANG, play: "reply", octave: 0, loud: 0.8 }],
    layers: [
      { in: "qst", by: TWANG, as: "pick", play: "0-----1-2------- 0-----2-1-------", low: 52, loud: 0.55 }, { in: "stc", by: WARM, as: "hold", loud: 0.8 }, { in: "f", by: WARM, as: "hold", loud: 1.4 },
      { in: "abr", by: STEEL, as: "strum", play: "----8-6-----8-68", low: 57 }, { in: "oc", by: STEEL, as: "strum", play: "----6-------6---", low: 57 }, { in: "f", by: STEEL, as: "strum", play: "8-688-688-688-68", last: "9---------------", low: 57 },
      { in: "oabrf", by: MUTED, as: "bass", play: "0-000-000-000-44", last: "0-000-004-442-22", low: 40, loud: 0.75 },
      { in: "qst", by: UPRIGHT, as: "bass", play: "0...........4...", low: 33, loud: 0.8 }, { in: "oabr", by: UPRIGHT, as: "bass", play: "0...----4...----", low: 33 }, { in: "c", by: UPRIGHT, as: "bass", play: "0.......--------", low: 33 }, { in: "f", by: UPRIGHT, as: "bass", play: "0...----4...----", last: "0...............", low: 33 },
      { in: "oabr", by: "kick", play: "9-------8-------" }, { in: "c", by: "tom", play: "7--5----6-------", last: "7--5--7-7-8-8-99" }, { in: "q", by: "tom", play: "4--3------------ -" }, { in: "f", by: "kick", play: "9-------8-------", last: "9---------------" },
      { in: "abrf", by: "brush", play: "4-459-454-459-45", last: "9-459-459-899-99" }, { in: "o", by: "brush", play: "3-347-343-347-34" }, { in: "br", by: "rim", play: "6--5--6---5-6---" },
      { in: "ar", by: "splash", play: "7--------------- - - - - - - -" }, { in: "f", by: "splash", play: "- - 9---------------" },
    ],
  },
  // Midnight: a synthesizer that slides from note to note, a bass that never stops, and hats between the beats.
  harbour: {
    key: 45, scale: "minor", swing: 0.5, tempo: 0.97, level: [1.1, 0.86], roots: { a: [0, 4, 5, 3, 0, 2, 3, 4], b: [3, 4, 2, 5, 3, 2, 3, 4] },
    solo: { roots: [5, 5, 6, 6, 3, 3, 4, 4], tune: "--9.7.9. c.....-- --a.8.a. d.....-- --a.c.a. e.....-- --b.d.b. f.....--" },
    sings: [{ in: "abrf", by: NEON, octave: 1 }, { in: "ocst", by: KEYS, octave: 1 }, { in: "a", by: KEYS, play: "reply", octave: 1, loud: 0.6 }, { in: "rf", by: KEYS, play: "a", octave: 2, loud: 0.35 }],
    layers: [
      { in: "qstoabcr", by: HAZE, as: "hold" }, { in: "f", by: HAZE, as: "hold", loud: 1.5 },
      { in: "qst", by: KEYS, as: "pick", play: "0-----1-----2---", low: 64, loud: 0.5 }, { in: "oabr", by: SPARK, as: "pick", play: "0--1--2--3--2-1-", low: 64 },
      { in: "qst", by: ROUND, as: "bass", play: "0.....0.........", low: 33, loud: 0.75 }, { in: "abr", by: DRIVE, as: "bass", play: "0-07-00-7-00-74-", low: 33 }, { in: "o", by: DRIVE, as: "bass", play: "0-0---0---0---7-", low: 33 }, { in: "c", by: ROUND, as: "bass", play: "0...........0...", low: 33 }, { in: "f", by: DRIVE, as: "bass", play: "0-07-00-7-00-74-", last: "0...............", low: 33 },
      { in: "oabr", by: "kick", play: "9---9---9---9---" }, { in: "c", by: "kick", play: "8---------------", last: "8---8---8-8-8888" }, { in: "f", by: "kick", play: "9---9---9---9---", last: "9---------------" },
      { in: "abrf", by: "clap", play: "----8-------8---", last: "----8-------8-68" }, { in: "abr", by: "hat", play: "--9--29---9--292" }, { in: "oc", by: "hat", play: "--7---7---7---7-" }, { in: "st", by: "hat", play: "----3-------3---" },
      { in: "br", by: "shaker", play: "4343434343434343", loud: 0.7 }, { in: "ar", by: "splash", play: "8--------------- - - - - - - -" }, { in: "f", by: "splash", play: "- - 9---------------" },
    ],
  },
};
