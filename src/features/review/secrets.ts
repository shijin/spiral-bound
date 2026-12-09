import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import { err, ok, type Result } from "../../core/result";

// A shared script is locked in the browser before it leaves. The key is made
// from two halves: a random secret that lives only in the link (after the #,
// which browsers never send to a server) and the six digit passcode. So the
// review server holds only locked text, and someone who finds the link alone
// still cannot read it.

export type ShareSecrets = {
  /** 32 random bytes, base64url. Goes in the link after the #. */
  readonly linkKey: string;
  /** Six digits, told to reviewers separately from the link. */
  readonly passcode: string;
  /** 32 random bytes, base64url. Stays in the writer's project; deletes the share. */
  readonly ownerToken: string;
};

const LOCK_VERSION = "v1";

export function newShareSecrets(): ShareSecrets {
  return {
    linkKey: toBase64Url(randomBytes(32)),
    passcode: randomPasscode(),
    ownerToken: toBase64Url(randomBytes(32)),
  };
}

/** Packs and locks any JSON value. The result is plain text, safe to upload. */
export async function lockPayload(value: unknown, linkKey: string, passcode: string): Promise<string> {
  const key = await deriveKey(linkKey, passcode);
  const iv = randomBytes(12);
  const packed = gzipSync(strToU8(JSON.stringify(value)));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, packed));
  const joined = new Uint8Array(iv.length + sealed.length);
  joined.set(iv);
  joined.set(sealed, iv.length);
  return `${LOCK_VERSION}.${toBase64Url(joined)}`;
}

/** The reverse of lockPayload. A wrong key or damaged text gives an error, never a throw. */
export async function unlockPayload(
  text: string,
  linkKey: string,
  passcode: string,
): Promise<Result<unknown, "cannot-unlock">> {
  const [version, body] = text.split(".", 2);
  if (version !== LOCK_VERSION || !body) return err("cannot-unlock");
  try {
    const joined = fromBase64Url(body);
    const key = await deriveKey(linkKey, passcode);
    const opened = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: joined.slice(0, 12) },
      key,
      joined.slice(12),
    );
    return ok(JSON.parse(strFromU8(gunzipSync(new Uint8Array(opened)))));
  } catch {
    return err("cannot-unlock");
  }
}

/** The address a reviewer opens. Only what follows the # carries secrets. */
export function shareLink(appAddress: string, id: string, linkKey: string): string {
  const base = appAddress.split("#")[0];
  return `${base}#r/${id}.${linkKey}`;
}

/** Reads "#r/<id>.<linkKey>" from a page address hash, or null if it is not a review link. */
export function readShareLink(hash: string): { id: string; linkKey: string } | null {
  const match = /^#r\/([A-Za-z0-9_-]{8,40})\.([A-Za-z0-9_-]{43})$/.exec(hash.trim());
  const [, id, linkKey] = match ?? [];
  return id && linkKey ? { id, linkKey } : null;
}

async function deriveKey(linkKey: string, passcode: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", fromBase64Url(linkKey), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: strToU8(passcode), info: strToU8("spiral-bound review v1") },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

// Draws again when a value would make some codes more likely than others.
function randomPasscode(): string {
  const limit = Math.floor(0xffffffff / 1_000_000) * 1_000_000;
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] ?? limit;
    if (n < limit) return String(n % 1_000_000).padStart(6, "0");
  }
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
