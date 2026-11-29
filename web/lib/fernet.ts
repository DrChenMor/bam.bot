import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/*
 * Fernet (the same format Python's `cryptography.fernet` uses), so unsubscribe
 * links made by the Python bot work here and links made here work there.
 * Token = 0x80 | timestamp(8) | iv(16) | ciphertext | hmac-sha256(32), base64url.
 */

function keyParts() {
  const raw = process.env.FERNET_KEY;
  if (!raw) throw new Error("FERNET_KEY is not set");
  const key = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (key.length !== 32) throw new Error("FERNET_KEY must be 32 bytes");
  return { signing: key.subarray(0, 16), encryption: key.subarray(16) };
}

export function fernetEncrypt(plain: string): string {
  const { signing, encryption } = keyParts();
  const iv = randomBytes(16);
  const ts = Buffer.alloc(8);
  ts.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000)));
  const cipher = createCipheriv("aes-128-cbc", encryption, iv);
  const body = Buffer.concat([Buffer.from([0x80]), ts, iv, cipher.update(plain, "utf8"), cipher.final()]);
  const mac = createHmac("sha256", signing).update(body).digest();
  return Buffer.concat([body, mac]).toString("base64").replace(/\+/g, "-").replace(/\//g, "_");
}

export function fernetDecrypt(token: string): string | null {
  try {
    const { signing, encryption } = keyParts();
    const data = Buffer.from(token.trim().replace(/-/g, "+").replace(/_/g, "/"), "base64");
    if (data.length < 57 || data[0] !== 0x80) return null;
    const body = data.subarray(0, data.length - 32);
    const mac = data.subarray(data.length - 32);
    const expected = createHmac("sha256", signing).update(body).digest();
    if (!timingSafeEqual(mac, expected)) return null;
    const iv = body.subarray(9, 25);
    const decipher = createDecipheriv("aes-128-cbc", encryption, iv);
    return Buffer.concat([decipher.update(body.subarray(25)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Unsubscribe tokens hold "email|unix-seconds" and last a year (same as the bot). */
export function makeUnsubscribeToken(email: string) {
  return fernetEncrypt(`${email}|${Math.floor(Date.now() / 1000)}`);
}

export function readUnsubscribeToken(token: string): string | null {
  const plain = fernetDecrypt(token);
  if (!plain) return null;
  const [email, ts] = plain.split("|");
  if (!email || !ts) return null;
  const ageDays = (Date.now() / 1000 - Number(ts)) / 86400;
  return ageDays <= 365 ? email : null;
}
