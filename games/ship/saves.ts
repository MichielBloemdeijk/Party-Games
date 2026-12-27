import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Where the ships stay when nobody plays. Every ship has a file of its own. */
export interface Keep { read(id: string): unknown; /** `make` is called later, when it is really written. */ write(id: string, make: () => unknown): void }

/** Writes a moment after the last change, and right away when the game stops. */
export function keepIn(folder: string, wait = 300): Keep & { flush(): void } {
  const due = new Map<string, () => unknown>();
  let timer: NodeJS.Timeout | undefined;
  const file = (id: string) => join(folder, `${id.replace(/[^\w-]/g, "")}.json`);
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    for (const [id, make] of due) {
      try { mkdirSync(folder, { recursive: true }); writeFileSync(file(id), JSON.stringify(make())); }
      catch (e) { console.warn(`Could not save ${file(id)}`, e); }
    }
    due.clear();
  };
  return {
    flush,
    read: (id) => { if (due.has(id)) flush(); try { return JSON.parse(readFileSync(file(id), "utf8")); } catch { return null; } },
    write: (id, make) => { due.set(id, make); timer ??= setTimeout(flush, wait); },
  };
}
