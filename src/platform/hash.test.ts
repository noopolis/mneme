import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import * as browser from "./hash.browser.js";
import * as node from "./hash.node.js";

const SAMPLES = [
  "",
  "abc",
  "mneme.untrusted-tool-call.argument.v1\0",
  "ünïcödé ✓ 記憶 🧠",
  "lone surrogates \ud800 and \udfff",
  "x".repeat(10_000),
  JSON.stringify({ id: "evt_1", content: { text: "line\nbreak" }, tags: ["a", "b"] })
];

test("browser SHA-256 equals node:crypto for strings and bytes", () => {
  for (const sample of SAMPLES) {
    const expected = createHash("sha256").update(sample).digest("hex");
    const bytes = new TextEncoder().encode(sample);
    assert.equal(browser.sha256Hex(sample), expected);
    assert.equal(node.sha256Hex(sample), expected);
    assert.equal(browser.sha256Hex(bytes), expected);
    assert.equal(node.sha256Hex(bytes), expected);
  }
});

test("browser HMAC-SHA-256 equals node:crypto with a UTF-8 string key", () => {
  // 200 bytes is longer than the SHA-256 block, so the key is hashed first.
  for (const key of ["secret", "kéy-✓", "A".repeat(200)]) {
    for (const sample of SAMPLES) {
      const expected = createHmac("sha256", key).update(sample).digest("hex");
      assert.equal(browser.hmacSha256Hex(key, sample), expected);
      assert.equal(node.hmacSha256Hex(key, sample), expected);
    }
  }
});

test("both sides produce the published SHA-256 and HMAC vectors", () => {
  for (const side of [browser, node]) {
    assert.equal(side.sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(
      side.hmacSha256Hex("Jefe", "what do ya want for nothing?"),
      "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
    );
  }
});

// The tests and gates resolve `#` imports to sources; consumers get dist. If the
// two mappings drift, everything stays green here and the published package breaks.
test("every # import maps sources and dist to the same files", async () => {
  type Sides = { browser: string; default: string };
  const manifest = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8")) as {
    imports: Record<string, Sides & { "mneme-source": Sides }>;
  };
  assert.deepEqual(Object.keys(manifest.imports).sort(), ["#hash", "#node-ledger", "#proxy"]);
  const ledger = manifest.imports["#node-ledger"]!;
  assert.deepEqual(Object.keys(ledger), ["mneme-source", "browser", "default"]);
  assert.deepEqual(ledger["mneme-source"], {
    browser: "./src/platform/nodeLedger.stub.ts",
    default: "./src/store/node/fsLedger.ts"
  });
  assert.equal(ledger.browser, "./dist/platform/nodeLedger.stub.js");
  assert.equal(ledger.default, "./dist/store/node/fsLedger.js");
  for (const [name, mapping] of Object.entries(manifest.imports)) {
    if (name === "#node-ledger") continue;
    const leaf = name.slice(1);
    // Condition order decides resolution: `default` must come last.
    assert.deepEqual(Object.keys(mapping), ["mneme-source", "browser", "default"]);
    assert.deepEqual(mapping["mneme-source"], {
      browser: `./src/platform/${leaf}.browser.ts`,
      default: `./src/platform/${leaf}.node.ts`
    });
    assert.equal(mapping.browser, `./dist/platform/${leaf}.browser.js`);
    assert.equal(mapping.default, `./dist/platform/${leaf}.node.js`);
  }
});
