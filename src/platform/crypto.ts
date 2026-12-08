import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

/**
 * Runtime-neutral crypto and byte helpers. Everything here runs unchanged in
 * Node and in browsers: hashing is synchronous pure JavaScript, randomness
 * comes from the Web Crypto global both runtimes provide, and nothing imports
 * a Node built-in.
 */

type Bytes = string | Uint8Array;

const toBytes = (data: Bytes): Uint8Array => typeof data === "string" ? utf8ToBytes(data) : data;

/** Lowercase hex SHA-256 of a UTF-8 string or raw bytes. */
export const sha256Hex = (data: Bytes): string => bytesToHex(sha256(toBytes(data)));

/** Lowercase hex HMAC-SHA-256 keyed by the UTF-8 bytes of `key`. */
export const hmacSha256Hex = (key: string, data: Bytes): string =>
  bytesToHex(hmac(sha256, utf8ToBytes(key), toBytes(data)));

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

type NodeUtil = typeof import("node:util");
const nodeUtil = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } })
  .process?.getBuiltinModule?.("node:util") as NodeUtil | undefined;

/**
 * True when `value` is a Proxy. Node can tell; browsers cannot, so there this
 * returns false and callers must only pass data they parsed or built themselves.
 */
export const isProxy = (value: object): boolean => nodeUtil?.types.isProxy(value) ?? false;
