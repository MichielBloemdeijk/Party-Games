// The flight between two screens. vite.config.ts puts this file, its style and its pictures into the head of every page, so that it is
// there before anything else has loaded. The page that you leave and the page that comes build the same thing from what is in sessionStorage,
// and their clocks begin at the same moment: nobody can see where one page ends and the other begins. curtain.ts is the side for the rest of the code.
(() => {
  const query = new URLSearchParams(location.search), root = document.documentElement;
  // Not in a page inside another page, and not on a big screen that only watches.
  if (window !== parent || query.has("watch")) return;
  const ART = window.flightArt, as = query.get("as") || "", read = (from, k) => { try { return from.getItem(k) || ""; } catch { return ""; } };
  const TIPS = [
    "Tap yourself in the lobby to jump.", "Walk into a friend in the lobby. Go on, try it.", "Friends can join in the middle of a match.", "The host can take everybody along to another game.",
    "Every game works with fingers, a mouse and a keyboard.", "A new hat makes you about zero percent faster.", "Bots leave when friends come in.", "Point the camera of your phone at the square code to join.",
    "Put this page on full screen. It looks better big.", "Bots never complain about losing. Friends do.", "Everything you win stays yours, also tomorrow.", "Dance next to a friend. They cannot help it.",
  ];
  const add = (to, tag, name, style) => { const e = document.createElement(tag); e.className = name; if (style) e.style.cssText = style; to.append(e); return e; };
  const image = (to, name, src) => { const e = add(to, "img", name); e.alt = ""; e.decoding = "sync"; e.src = src; return e; };
  let box = null;

  /** Builds all of it. `trip`: where to (name and picture), where from (picture), the tip, and when it began. Without a picture it is the planet of the party. */
  function show(trip) {
    box?.remove(); box = document.createElement("div"); box.id = "curtain"; box.setAttribute("role", "status");
    // Everything moves as if this page had been here from the beginning.
    box.style.setProperty("--ago", `-${Math.max(0, (Date.now() - trip.began) / 1000).toFixed(3)}s`);
    box.style.setProperty("--sky", `url("${ART.sky}")`); add(box, "div", "sky");
    for (let i = 0; i < 22; i++) add(box, "i", "star", `top:${(i * 37.7) % 100}%;--w:${50 + (i * 53) % 170}px;--t:${(0.7 + ((i * 29) % 17) / 12).toFixed(2)}s;--d:-${((i * 0.371) % 1.6).toFixed(2)}s;opacity:${(0.25 + ((i * 7) % 10) / 15).toFixed(2)}`);
    const world = (name, picture) => { const e = add(box, "div", `ball ${name}`); if (picture) { const g = add(e, "div", "globe"); image(g, "", picture); add(e, "div", "ring"); } else image(e, "home", ART.home); return e; };
    world("from", trip.from); world("to", trip.to);
    const ship = add(box, "div", "fly"); const flame = add(ship, "div", "flame"); add(flame, "i", ""); add(flame, "i", ""); add(flame, "i", ""); image(ship, "ship", read(localStorage, `flight-ship${as}`) || ART.ship);
    for (let i = 0; i < 3; i++) image(box, `rock r${i}`, ART.rock);
    const sign = add(box, "div", "sign"); add(sign, "b", "").textContent = trip.name || ""; add(sign, "p", "").textContent = trip.tip;
    root.append(box); return box;
  }
  const tip = () => TIPS[Math.floor(Math.random() * TIPS.length)];
  let trip = null; try { trip = JSON.parse(read(sessionStorage, "flight")); } catch { /* the first page */ }
  try { sessionStorage.removeItem("flight"); } catch { /* private browsing */ }
  // A page that comes late, or somebody who pressed reload, begins again.
  if (!trip || Date.now() - trip.began > 20000) trip = { name: "", tip: tip(), began: Date.now() - 900 };
  show(trip);
  window.flight = { get box() { return box; }, trip, show, tip, as };
  // Whatever goes wrong, nobody has to look at this for long.
  setTimeout(() => box?.classList.add("up"), 11000);
})();
