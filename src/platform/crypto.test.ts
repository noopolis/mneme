import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";

import {
  constantTimeEqual,
  hmacSha256Hex,
  isProxy,
  randomBase64Url,
  randomUuid,
  sha256Hex,
  utf8ByteLength
} from "./crypto.js";

const SAMPLES = [
  "",
  "abc",
  "mneme.untrusted-tool-call.argument.v1\0",
  "ünïcödé ✓ 記憶 🧠",
  "x".repeat(10_000),
  JSON.stringify({ id: "evt_1", content: { text: "line\nbreak" }, tags: ["a", "b"] })
];

test("sha256Hex matches node:crypto for strings and bytes", () => {
  for (const sample of SAMPLES) {
    const expected = createHash("sha256").update(sample).digest("hex");
    assert.equal(sha256Hex(sample), expected);
    assert.equal(sha256Hex(new TextEncoder().encode(sample)), expected);
  }
});

test("hmacSha256Hex matches node:crypto with a UTF-8 string key", () => {
  for (const key of ["secret", "kéy-✓", "A".repeat(200)]) {
    for (const sample of SAMPLES) {
      assert.equal(hmacSha256Hex(key, sample), createHmac("sha256", key).update(sample).digest("hex"));
    }
  }
});

test("randomBase64Url returns unpadded base64url of the requested byte length", () => {
  const values = new Set<string>();
  for (let index = 0; index < 64; index += 1) {
    const value = randomBase64Url(32);
    assert.match(value, /^[A-Za-z0-9_-]{43}$/u);
    assert.equal(Buffer.from(value, "base64url").byteLength, 32);
    values.add(value);
  }
  assert.equal(values.size, 64);
});

test("randomUuid returns version 4 UUIDs", () => {
  assert.match(randomUuid(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
});

test("utf8ByteLength matches Buffer.byteLength", () => {
  for (const sample of SAMPLES) assert.equal(utf8ByteLength(sample), Buffer.byteLength(sample, "utf8"));
});

test("constantTimeEqual compares UTF-8 bytes", () => {
  assert.equal(constantTimeEqual("abc", "abc"), true);
  assert.equal(constantTimeEqual("abc", "abd"), false);
  assert.equal(constantTimeEqual("abc", "abcd"), false);
  assert.equal(constantTimeEqual("", ""), true);
  assert.equal(constantTimeEqual("é", "é"), false);
});

test("isProxy detects proxies under Node", () => {
  assert.equal(isProxy(new Proxy({}, {})), true);
  assert.equal(isProxy({}), false);
  assert.equal(isProxy([]), false);
});
