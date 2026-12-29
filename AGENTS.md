# For AI agents

Party games for a local network: a Node server, and browsers as clients. [How it works](docs/how-it-works.md) says what is where, `games/<id>/README.md` tells about one game, and [CONTRIBUTING.md](CONTRIBUTING.md) how to add one.

**Where your change belongs**
- A change to one game stays in `games/<id>/`. Games never import each other, and `core/` never imports a game. A test guards this.
- Change `core/` only when every game needs it. Keep that in its own commit, and check all games.
- The rules (`games/<id>/*.ts`, `core/shared/`) have no graphics, networking, clock or `Math.random`: use `this.rng` and the `dt` you get.
- Everything must work in Chrome and Edge on Windows, and by touch on Android phones, sideways and upright. Nothing may need a keyboard or a mouse that hovers.
- Keep art, menus and sounds in the style of the other games, and reuse what `core/client/` has. See [Look and sound](CONTRIBUTING.md#look-and-sound).
- Numbers that decide how a game feels go in `spec.ts`, not in the code.

**Working next to others**
- Somebody else may be working in the same folder. Look at `git status` first, and never undo or commit changes that are not yours.
- For anything bigger, use your own copy: `git worktree add ../party-<name> -b <name>`, then `npm install` and `npm run setup` there.
- `npm run dev <id>` takes a free port and prints it. Only stop servers that you started.
- Pages opened with `?as=ann` and `?as=bob` are different players, so you can test with several people on one computer.
- Open a browser from a script or test with `openBrowser` from `scripts/browser.ts`, also in a script you throw away. Otherwise a game that locks the mouse moves the real cursor of whoever is using the computer.

**Before you say it is done**
- While you work, run only the tests of what you change: `npx vitest run games/<id>`, or `npx vitest run --project rules` for all rules without a browser or a server.
- Run `npm run typecheck` and `npm test`. It uses about 6 threads. That includes opening every game in a real browser, with pictures in `test-results/`. Look at them after a visual change.
- `reference.json` fails when the rules play differently. Did you mean to? Then run `npm run record <id>` and commit it. If not, you broke something.
- Did you change the balance of a game with an `arena.ts`? Check it with `npm run arena <id>`.
- Did you change the war, or a game that takes part in it? Run `npm run playthrough`.
- Update the docs when players or developers will notice the change: `games/<id>/README.md` for one game, `docs/` for the core, and the main README only for what everybody needs.
