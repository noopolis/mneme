import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import type { MemoryEvent } from "../contract/index.js";
import { createInMemoryIndex } from "./memoryIndex.js";
import { createMemoryIndex } from "./sqliteIndex.js";
import { JsonlMemoryStore } from "./store.js";
import type { MemoryEventInput } from "../contract/types.js";

const observed = (text: string, tags: string[] = [], scope = "agent:agent-a/scope:global"): MemoryEventInput => ({
  type: "memory.observed",
  principal: { agentId: "agent-a", scope: "global" },
  scope,
  visibility: "global",
  source: "parity",
  content: { kind: "text", text },
  tags,
  entities: ["dock"],
  sensitivity: "normal",
  parentEventIds: []
});

const ids = (hits: { event: MemoryEvent; score: number }[]): string[] => hits.map((hit) => `${hit.score}:${hit.event.id}`);

test("in-memory index matches SQLite LIKE ranking", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mneme-parity-"));
  try {
    const store = new JsonlMemoryStore(root, { clock: () => Date.parse("2026-03-01T00:00:00.000Z") });
    await store.append(observed("alpha harbor launch", [], "agent:agent-a/scope:\u00e9"));
    await store.append(observed("alpha harbor launch", [], "agent:agent-a/scope:f"));
    await store.append(observed("beta harbor", ["night"]));
    await store.append(observed("alpha night watch", ["night"], "agent:agent-a/scope:room"));
    const events = await store.read();
    const sqlite = createMemoryIndex({ runtimeHomePath: root, fts: false });
    const memory = createInMemoryIndex();
    await sqlite.rebuildFromEvents(events);
    await memory.rebuildFromEvents(events);
    for (const query of [
      {},
      { query: "harbor" },
      { query: "alpha harbor" },
      { query: "night", tags: ["night"] },
      { allowedScopes: ["agent:agent-a/scope:global"], query: "alpha" }
    ]) {
      assert.deepEqual(ids(await memory.query(query)), ids(await sqlite.query(query)), JSON.stringify(query));
    }
    sqlite.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
