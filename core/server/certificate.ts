import { X509Certificate, createPrivateKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lanAddress } from "./address.ts";

/**
 * A certificate that this server signs itself, for https among friends. Browsers warn about it once, because nobody else vouches for it.
 * Node can read certificates but not make them, and Windows has no openssl, so this writes one by hand: every part is a type, a length and what is in it.
 */
const DAY = 86400000;
function part(type: number, ...inside: Buffer[]): Buffer {
  const body = Buffer.concat(inside), n = body.length;
  return Buffer.concat([Buffer.from(n < 128 ? [type, n] : n < 256 ? [type, 0x81, n] : [type, 0x82, n >> 8, n & 255]), body]);
}
const list = (...inside: Buffer[]) => part(0x30, ...inside), hex = (s: string) => Buffer.from(s, "hex");
const time = (at: number) => part(0x17, Buffer.from(new Date(at).toISOString().replace(/^..|[-:T]|\.\d+/g, "")));

function make(): { key: string; cert: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" }), now = Date.now(), ip = lanAddress();
  const signedWith = list(hex("06082a8648ce3d040302")), name = list(part(0x31, list(hex("0603550403"), part(0x0c, Buffer.from("Party Games")))));
  const places = list(part(0x82, Buffer.from("localhost")), part(0x87, Buffer.from([127, 0, 0, 1])), ...(ip ? [part(0x87, Buffer.from(ip.split(".").map(Number)))] : []));
  const extra = part(0xa3, list(list(hex("0603551d11"), part(0x04, places)), list(hex("0603551d25"), part(0x04, list(hex("06082b06010505070301"))))));
  const body = list(hex("a003020102"), part(0x02, Buffer.from([1]), randomBytes(15)), signedWith, name, list(time(now - DAY), time(now + 396 * DAY)), name, publicKey.export({ type: "spki", format: "der" }), extra);
  const whole = list(body, signedWith, part(0x03, Buffer.from([0]), sign("sha256", body, privateKey)));
  return { key: privateKey.export({ type: "pkcs8", format: "pem" }) as string, cert: `-----BEGIN CERTIFICATE-----\n${whole.toString("base64").match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----\n` };
}

/** The certificate in this folder, or a new one. It stays the same, so that people don't get the warning again after every restart. */
export function certificate(dir: string): { key: string; cert: string } {
  const files = [join(dir, "https-key.pem"), join(dir, "https-cert.pem")] as const;
  try {
    const [key, cert] = files.map((f) => readFileSync(f, "utf8")), read = new X509Certificate(cert);
    if (read.checkPrivateKey(createPrivateKey(key)) && Date.parse(read.validTo) > Date.now() + 7 * DAY) return { key, cert };
  } catch { /* There is none yet, or it is broken. */ }
  const made = make();
  mkdirSync(dir, { recursive: true });
  writeFileSync(files[0], made.key, { mode: 0o600 }); writeFileSync(files[1], made.cert);
  return made;
}
