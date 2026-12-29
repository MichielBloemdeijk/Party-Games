// Files, for the parts of the server that save something. They are in memory, and in the database of the browser.
const files = new Map<string, string>();
let db: IDBDatabase | null = null;
const put = (f: (s: IDBObjectStore) => void) => { try { if (db) f(db.transaction("files", "readwrite").objectStore("files")); } catch (e) { console.warn("Could not save", e); } };
/** Reads everything. Call this before anybody asks for a file. */
export const load = (): Promise<void> => new Promise((done) => {
  let ask: IDBOpenDBRequest;
  try { ask = indexedDB.open("party-games", 1); } catch { done(); return; }
  ask.onupgradeneeded = () => ask.result.createObjectStore("files");
  ask.onerror = () => done(); // private browsing
  ask.onsuccess = () => {
    db = ask.result;
    const walk = db.transaction("files").objectStore("files").openCursor();
    walk.onerror = () => done();
    walk.onsuccess = () => { const c = walk.result; if (!c) return done(); files.set(String(c.key), String(c.value)); c.continue(); };
  };
});
export const constants = { COPYFILE_EXCL: 1 };
export const existsSync = (f: string): boolean => files.has(f);
export function readFileSync(f: string, _how?: unknown): string { const t = files.get(f); if (t === undefined) throw new Error(`ENOENT: ${f}`); return t; }
export function writeFileSync(f: string, t: string): void { files.set(f, t); put((s) => s.put(t, f)); }
export function renameSync(a: string, b: string): void { writeFileSync(b, readFileSync(a)); files.delete(a); put((s) => s.delete(a)); }
export function copyFileSync(a: string, b: string, _how?: number): void { writeFileSync(b, readFileSync(a)); }
export const mkdirSync = (_dir: string, _how?: unknown): void => {};
export const readdirSync = (): string[] => [];
export default { constants, existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, mkdirSync, readdirSync };
