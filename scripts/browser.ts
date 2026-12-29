import { chromium, type Browser } from "playwright-core";

/**
 * The Edge or Chrome of this PC, without a window, for tests and pictures. Null when there is none.
 * Nobody has to say who they are first, unless `asks`.
 * Always open one with this. In a browser without a window, a game that locks the mouse still moves the real cursor of whoever is using the PC.
 */
export async function openBrowser(args: string[] = [], channels = ["msedge", "chrome"], asks = false): Promise<Browser | null> {
  let browser: Browser | null = null;
  for (const channel of channels) browser ??= await chromium.launch({ channel, args }).catch(() => null);
  if (!browser) return null;
  // newPage() makes its context with newContext(), so this reaches every page.
  const open = browser.newContext.bind(browser);
  browser.newContext = async (options) => { const context = await open(options); await context.addInitScript(pretendLock); if (!asks) await context.addInitScript(() => { try { if (localStorage.getItem("later") === null) localStorage.setItem("later", "yes"); } catch { /* a page without storage */ } }); return context; };
  return browser;
}

/** Runs in the page before the game does. The game sees a locked mouse, and Windows hears nothing about it. */
function pretendLock(): void {
  let on: Element | null = null, before = false;
  Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get() { return on?.isConnected ? on : null; } });
  Element.prototype.requestPointerLock = async function () {
    await null;
    // Like the real one: the first time has to be during a click or key press.
    if (!before && !navigator.userActivation.isActive) { document.dispatchEvent(new Event("pointerlockerror")); throw new DOMException("There was no click or key press", "NotAllowedError"); }
    on = this; before = true;
    document.dispatchEvent(new Event("pointerlockchange"));
  };
  Document.prototype.exitPointerLock = function () {
    if (on) setTimeout(() => { on = null; document.dispatchEvent(new Event("pointerlockchange")); });
  };
}
