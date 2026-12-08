import assert from "node:assert/strict";
import test from "node:test";

import { constantTimeEqual, processEnv, randomBase64Url, randomUuid, utf8ByteLength } from "./runtime.js";
import { isProxy as browserIsProxy } from "./proxy.browser.js";
import { isProxy as nodeIsProxy } from "./proxy.node.js";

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
  for (const sample of ["", "abc", "ünïcödé ✓ 記憶 🧠", "\ud800"]) {
    assert.equal(utf8ByteLength(sample), Buffer.byteLength(sample, "utf8"));
  }
});

test("constantTimeEqual compares UTF-8 bytes", () => {
  assert.equal(constantTimeEqual("abc", "abc"), true);
  assert.equal(constantTimeEqual("abc", "abd"), false);
  assert.equal(constantTimeEqual("abc", "abcd"), false);
  assert.equal(constantTimeEqual("", ""), true);
  assert.equal(constantTimeEqual("é", "é"), false);
});

test("processEnv reads process.env under Node", () => {
  assert.equal(processEnv(), process.env);
});

test("only the Node side of #proxy can detect a Proxy", () => {
  const proxy = new Proxy({}, {});
  assert.equal(nodeIsProxy(proxy), true);
  assert.equal(nodeIsProxy({}), false);
  assert.equal(browserIsProxy(proxy), false);
});
