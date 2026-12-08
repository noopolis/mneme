import { createHash, createHmac } from "node:crypto";

/** Node side of `#hash`; `hash.browser.ts` must return the same digests. */

/** Lowercase hex SHA-256 of a UTF-8 string or raw bytes. */
export const sha256Hex = (data: string | Uint8Array): string =>
  createHash("sha256").update(data).digest("hex");

/** Lowercase hex HMAC-SHA-256 keyed by the UTF-8 bytes of `key`. */
export const hmacSha256Hex = (key: string, data: string | Uint8Array): string =>
  createHmac("sha256", key).update(data).digest("hex");
