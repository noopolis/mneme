import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { exerciseLedger } from "../browser/conformance.js";
import { createMemoryLedger } from "./ledger.js";
import { createNodeFsLedger } from "./node/fsLedger.js";

test("ledger conformance: in-memory backend", async () => {
  assert.deepEqual(await exerciseLedger(createMemoryLedger()), []);
});

test("ledger conformance: node fs backend", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mneme-ledger-"));
  try {
    assert.deepEqual(await exerciseLedger(createNodeFsLedger(root)), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
