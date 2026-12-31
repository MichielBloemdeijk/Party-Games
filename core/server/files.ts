import { readFile, stat } from "node:fs/promises";
import { extname, join, sep } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import type { RequestHandler } from "express";

/** Pictures, sounds and fonts are already small. These are not. */
const TEXT = new Set([".html", ".js", ".css", ".json", ".svg", ".glb"]);
const pack = {
  br: (b: Buffer) => promisify(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 6, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }),
  gzip: (b: Buffer) => promisify(gzip)(b),
};

/**
 * Sends the files of `dir` compressed, which makes them about three times as small. Each is compressed once, the first time that somebody
 * asks for it, and again when it changed. Anything special, such as a part of a file or a browser that wants it plain, is for whoever comes next.
 */
export function compressed(dir: string, page: (path: string) => string | null = () => null): RequestHandler {
  const made = new Map<string, { at: number; body: Promise<Buffer> }>();
  return async (req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method) || req.headers.range) return next();
    let path: string; try { path = decodeURIComponent(req.path); } catch { return next(); }
    const file = join(dir, page(path) ?? (path.endsWith("/") ? `${path}index.html` : path)), type = extname(file);
    if (!TEXT.has(type) || !file.startsWith(dir + sep) || /[\\/]\./.test(file.slice(dir.length)) || file.includes("\0")) return next();
    res.vary("Accept-Encoding");
    // Browsers name gzip first, but this one is smaller.
    const as = req.acceptsEncodings("br") ? "br" : req.acceptsEncodings("gzip") ? "gzip" : null; if (!as) return next();
    try {
      // The TV skips the flight between games. Keep the font, but leave its inline pictures out of each channel and round.
      const tv = type === ".html" && new URLSearchParams(req.url.slice(req.path.length)).has("watch");
      const variant = tv ? `${as}-tv` : as;
      const { mtimeMs: at, size } = await stat(file), key = `${variant} ${file}`; if (size < 1000) return next();
      let one = made.get(key);
      if (one?.at !== at) {
        const body = readFile(file).then(bytes => pack[as](tv
          ? Buffer.from(bytes.toString().replace(/<script>window\.flightArt=[\s\S]*?<\/script>/, ""))
          : bytes));
        one = { at, body }; made.set(key, one); body.catch(() => made.delete(key));
      }
      const body = await one.body;
      res.set({ "Content-Encoding": as, ETag: `W/"${size.toString(16)}-${Math.round(at).toString(16)}-${variant}"`, "Last-Modified": new Date(at).toUTCString() });
      // The name of a built file changes with what is in it, so nobody has to ask for the same one twice.
      res.set("Cache-Control", forever(file.slice(dir.length)) ?? "public, max-age=0").type(type).send(body);
    } catch { next(); }
  };
}
/** How long a browser may keep this one without asking. */
export const forever = (path: string): string | null => (/^[\\/]assets[\\/].+-[\w-]{8}\.\w+$/.test(path) ? "public, max-age=31536000, immutable" : null);
