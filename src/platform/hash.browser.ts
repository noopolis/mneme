import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

/** Browser side of `#hash`; synchronous, because ids and checksums are. */

const toBytes = (data: string | Uint8Array): Uint8Array =>
  typeof data === "string" ? utf8ToBytes(data) : data;

/** Lowercase hex SHA-256 of a UTF-8 string or raw bytes. */
export const sha256Hex = (data: string | Uint8Array): string => bytesToHex(sha256(toBytes(data)));

/** Lowercase hex HMAC-SHA-256 keyed by the UTF-8 bytes of `key`. */
export const hmacSha256Hex = (key: string, data: string | Uint8Array): string =>
  bytesToHex(hmac(sha256, utf8ToBytes(key), toBytes(data)));
