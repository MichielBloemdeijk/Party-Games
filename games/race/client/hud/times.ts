/** 1:23.45, or 23.45 below a minute. */
export const clockOf = (t: number): string => `${t >= 60 ? `${Math.floor(t / 60)}:` : ""}${(t % 60).toFixed(2).padStart(t >= 60 ? 5 : 1, "0")}`;
/** 0.4, and 12 from ten seconds on. */
export const secondsOf = (t: number): string => t.toFixed(t < 9.95 ? 1 : 0);
export const gapOf = (t: number): string => `+${secondsOf(t)}`;
/** After the finish every hundredth counts. */
export const exactGap = (t: number): string => `+${t.toFixed(t < 10 ? 2 : 1)}`;
