/**
 * Helpers that run unchanged in Node and in browsers, using only globals both
 * provide. Anything that needs a different implementation per platform is a
 * `#` import instead (`#hash`, `#proxy`).
 */

/** A random RFC 9562 version 4 UUID. */
export const randomUuid = (): string => globalThis.crypto.randomUUID();

/** `byteLength` random bytes, encoded as unpadded base64url. */
export const randomBase64Url = (byteLength: number): string => {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(byteLength));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
};

const encoder = new TextEncoder();

/** Number of bytes in the UTF-8 encoding of `value`. */
export const utf8ByteLength = (value: string): number => encoder.encode(value).byteLength;

/** Compares two strings' UTF-8 bytes in time that depends only on their lengths. */
export const constantTimeEqual = (left: string, right: string): boolean => {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.byteLength !== b.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < a.byteLength; index += 1) difference |= a[index]! ^ b[index]!;
  return difference === 0;
};

export type Environment = Readonly<Record<string, string | undefined>>;

/** `process.env` under Node, an empty environment where there is no process. */
export const processEnv = (): Environment =>
  (globalThis as { process?: { env?: Environment } }).process?.env ?? {};
