# The phone version

A website where the browser of one player is the server. Nobody installs anything. This is a first version, to find out if it works.

- `npm run phone:build` makes `dist-phone`: the normal pages, plus `phone/net.js` in front of everything else and the rooms in `phone/host.js`.
- `npm run phone` shows it, and is the meeting point where phones find each other. Open the first page, tap Host, and let friends scan the square or type the code. `/splat?host` still opens one game without the page around it.
- `npx tsx phone/try-flow.ts` hosts, joins and changes games with three pages.
- `npx tsx phone/try.ts splat` lets one page host and another join, and measures it. `phone/try-round.ts party` waits for a round of another game.

**How it works.** The pages and the rooms are the same as in the normal version. `net.ts` replaces `fetch` and `WebSocket` for the addresses of the game server. On the phone that hosts they go to a worker (`host.ts`) with the same rooms as the server. On the other phones they go over a WebRTC data channel to that phone. `stand-ins/` has the few parts of Node that the rooms need.

**The page around the games.** `shell.ts` is the first page. The menu and the games are in a frame inside it, so the worker and all connections stay while the games change. Friends go where the host goes.

**What does not work yet**
- The game stops while the phone that hosts is locked or shows another app. Browsers do that.
- Reloading on the phone that hosts ends the match, because the game lives in that page.
- Ship. It saves to files of its own.
- Achievements, leaderboards and results are not kept.
- Only phones on the same network find each other. For other networks it needs a STUN and a TURN server (`partyIce`).
- The meeting point runs on your own computer. For a real website it has to become a small online service.
