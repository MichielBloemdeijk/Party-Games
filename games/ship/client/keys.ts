/** Keys that mean the same in every game. Nothing on the ship may use them for something else. */
export const SHARED: Record<string, string> = { KeyH: "the help", ArrowLeft: "previous help page", ArrowRight: "next help page", Escape: "the menu", KeyT: "the admin panel" };
/** Keys for what you can do in some places. The one for the map also brings you to the bridge when it is your turn. */
export const KEYS: Record<string, string> = { in: "B", out: "B", stand: "Q", land: "L", home: "O", answer: "P", claim: "K", planet: "N", helm: "E", map: "G" };
/** What opens while you walk around. */
export const OPENS: Record<string, string> = { Digit1: "stick", Digit2: "inside", Digit3: "plan", Digit4: "ships", Tab: "ships", KeyC: "pop", KeyM: "mail", KeyJ: "prizes", KeyV: "outside" };
