# The phone version

A website where the browser of one player is the server. Nobody installs anything. This is a first version, to find out if it works.

- `npm run phone:build` makes `dist-phone`: the normal pages, plus `phone/net.js` in front of everything else and the rooms in `phone/host.js`.
- `npm run phone` shows it, and is the meeting point where phones find each other. Open the first page, tap Host, and let friends scan the square or type the code. `/splat?host` still opens one game without the page around it.
- `npx tsx phone/try-flow.ts` hosts, joins and changes games with three pages.
- `npx tsx phone/try.ts splat` lets one page host and another join, and measures it. `phone/try-round.ts party` waits for a round of another game.
- `npx tsx phone/try-load.ts splat` says what a friend with a slow phone sees after scanning the code, and when.

**How it works.** The pages and the rooms are the same as in the normal version. `net.ts` replaces `fetch` and `WebSocket` for the addresses of the game server. On the phone that hosts they go to a worker (`host.ts`) with the same rooms as the server. On the other phones they go over a WebRTC data channel to that phone. `stand-ins/` has the few parts of Node that the rooms need.

**The page around the games.** `shell.ts` is the first page. The menu and the games are in a frame inside it, so the worker and all connections stay while the games change. Friends go where the host goes.

**When the host is away.** Browsers stop a page that nobody sees. So on a phone the games wait as soon as the host looks at something else: all rooms use the clock of `stand-ins/clock.ts`, which can stand still. When the host is back, the games wait until everybody is connected again, but not for long.

**When the page of the host is loaded again,** or was closed. `again.ts` writes all rooms to the database of the browser every few seconds, and when the host leaves. `keep.ts` does that for any game: it copies everything that hangs on the simulation, and fills a new one with it. The rooms get the same id, so everybody comes back to where they were. "Go on with your last game" on the first page does the same, for two hours.
- `npx tsx phone/try-keep.ts` keeps every game halfway through a match, goes on in another process, and checks that both do exactly the same.
- `MODE=jackpot npx tsx phone/try-keep.ts golf` does it for another mode. That one differs: its bots choose a new hole to aim for, because the game keeps those in a WeakMap, and nobody can look inside one.
- `npx tsx phone/try-again.ts crumble` and `phone/try-gone.ts` do it with real pages.
- A new kind of object in the rules that is not data, a class, a Map or a Set is listed by `try-keep.ts` as odd or missing.

**Achievements, matches and leaderboards.** Everybody has a book on their own phone (`book.ts`, in localStorage): what they earned, their last 300 matches, and what they practised. A page shows its book to whoever hosts, and gets back what is new. `books.ts` gives the same answers as the database of the server, from the books of the people who are here now. So the leaderboard compares only them. Clearing the data of the browser throws the book away.
- `npx tsx phone/try-books.ts` gives made-up evenings to both, and checks that every answer is the same. `phone/try-own.ts` does it with real pages.

**Full screen on an iPhone.** Safari has that only for videos. An icon on the home screen (`manifest.webmanifest`) opens without the bars of Safari, but it is a browser of its own with empty storage. Only cookies are copied when somebody makes the icon, so `moving.ts` keeps who you are and what you earned in cookies too. Scanning a code still opens Safari, so the Join page lists the games that are open on this network (`/near`). `safe.ts` tells the games inside the frame where the notch is. `npx tsx phone/try-home.ts` checks all of this, but not on a real iPhone.

**What does not work yet**
- The game waits while the phone that hosts is locked or shows another app.
- Ship. It saves to files of its own. So there are no bags and loot boxes either.
- Logging in with a name and a PIN. Everybody is who their own phone says.
- Tonight's recap and the rivals. Their buttons are hidden here.
- Only phones on the same network find each other. For other networks it needs a STUN and a TURN server (`partyIce`).
- The meeting point runs on your own computer. For a real website it has to become a small online service.
