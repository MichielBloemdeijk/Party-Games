/** For games that go on for hours or days, with breaks: how many people they need, and how the players change the length. */

/** Minutes of waiting after which half of the people is enough. */
export const PATIENT = 20;
/**
 * How many of `n` people have to be there. After a long wait half is enough, but never twice in a row (`small`), so a few night owls can't finish it.
 * Nobody goes on alone when there are more than two. Of two people one is half, or the other could never play on.
 */
export function quorum(n: number, minutes: number, small: boolean): number {
  const most = Math.ceil(n * 2 / 3), half = n === 2 ? 1 : Math.max(2, Math.ceil(n / 2));
  return minutes >= PATIENT && !small ? Math.min(most, half) : most;
}
/**
 * The number of chapters that more than half of these people want, or undefined as long as there is none. A wish of 0 is no wish.
 * The last chapter stays the last once it has begun, and the one that is being played can't suddenly be the last, unless everybody agrees.
 * In simulated wars, whoever could move the end alone won clearly more often.
 */
export function agreedLength(wishes: number[], chapter: number, chapters: number): number | undefined {
  const last = chapter >= chapters;
  for (const n of new Set(wishes)) {
    const votes = wishes.filter((x) => x === n).length, fair = !last && n >= earliestEnd(chapter, chapters);
    if (n >= chapter && votes * 2 > wishes.length && (votes === wishes.length || fair)) return n;
  }
  return undefined;
}
/** The earliest chapter that can still become the last without everybody. */
export const earliestEnd = (chapter: number, chapters: number): number => Math.min(chapter + 1, chapters);
