// Remembers every class by its name, so that keep.ts can make objects of them again. The builder gives each class its name with
// Object.defineProperty, and this looks along. It has to run before anything else, so the build puts it in front of every file.
(() => {
  if (globalThis.partyClasses) return;
  const all = globalThis.partyClasses = new Map(), real = Object.defineProperty;
  Object.defineProperty = (o, k, d) => {
    const out = real(o, k, d);
    if (k === "name" && typeof o === "function" && o.prototype && typeof d?.value === "string") { const l = all.get(d.value); if (!l) all.set(d.value, [o.prototype]); else if (!l.includes(o.prototype)) l.push(o.prototype); }
    return out;
  };
})();
