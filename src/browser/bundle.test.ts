import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

test("the browser entry bundles without Node adapters", async () => {
  const result = await build({
    bundle: true,
    conditions: ["mneme-source"],
    entryPoints: [fileURLToPath(new URL("./index.ts", import.meta.url))],
    format: "esm",
    logLevel: "silent",
    metafile: true,
    platform: "browser",
    target: "es2022",
    write: false
  });
  assert.deepEqual(result.errors, []);
  const inputs = Object.keys(result.metafile.inputs);
  assert.deepEqual(inputs.filter((input) => input.startsWith("node:") || input.includes("/store/node/") || input.endsWith(".node.ts")), []);
  assert.ok(inputs.some((input) => input.endsWith("src/browser/opfsLedger.ts")));
  assert.ok(inputs.some((input) => input.endsWith("src/browser/idbLedger.ts")));
});
