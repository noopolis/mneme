import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { memoryScopeId } from "../identity/ids.js";
import { createMemoryLedger } from "../store/ledger.js";
import { createInMemoryIndex, type MemoryIndex } from "../store/memoryIndex.js";
import { createMemoryIndex } from "../store/sqliteIndex.js";
import { PortJsonlMemoryStore } from "../store/jsonlStore.js";
import { createPortMemoryRuntime } from "./factory.js";
import type { MemoryToolCall } from "../contract/types.js";

const START = Date.parse("2026-03-01T00:00:00.000Z");
const principal = { agentId: "agent-a", scope: "global" as const };
const NOTES = ["one", "two", "three", "four", "five", "six", "seven", "eight"].map((word) => `harbor note ${word}`);
const NEWEST_FIRST = [...NOTES].reverse();

type Clock = () => number;
const clocks: Record<string, () => Clock> = {
  "appends share one millisecond": () => () => START,
  "every read of the clock advances": () => { let now = START; return () => now += 1; },
  "the clock advances on every third read": () => { let reads = 0; return () => START + Math.floor((reads += 1) / 3); }
};

const recordedNotes = async (clock: Clock) => {
  const ledger = createMemoryLedger();
  const store = new PortJsonlMemoryStore(ledger, "memory/events.jsonl", { clock });
  for (const text of NOTES) {
    await store.append({
      type: "memory.registered", principal, scope: memoryScopeId(principal), visibility: "private",
      source: "order-test", content: { kind: "text", text }
    });
  }
  return { ledger, store };
};

const noteIn = (value: string | undefined): string[] => value?.match(/harbor note \w+/gu) ?? [];

for (const [name, makeClock] of Object.entries(clocks)) {
  test(`indexed and recalled memories are newest first when ${name}`, async () => {
    const clock = makeClock();
    const { ledger, store } = await recordedNotes(clock);
    const events = (await store.read()).sort((left, right) => right.seq - left.seq);
    const texts = (list: readonly { content: object }[]) => list.flatMap((event) => noteIn(JSON.stringify(event.content)));
    assert.deepEqual(texts(events), NEWEST_FIRST);

    const home = await mkdtemp(path.join(os.tmpdir(), "mneme-order-"));
    const sqlite = [true, false].map((fts) =>
      createMemoryIndex({ runtimeHomePath: home, indexFilePath: path.join(home, `fts-${fts}.sqlite`), fts }));
    try {
      const embeddingProvider = { dimensions: 2, embed: async () => [1, 0] };
      const indexes: MemoryIndex[] = [createInMemoryIndex(), ...sqlite];
      for (const index of indexes) {
        await index.rebuildFromEvents([...events].reverse());
        assert.deepEqual(texts((await index.query({ query: "harbor", limit: 3 })).map((hit) => hit.event)), NEWEST_FIRST.slice(0, 3));
        const semantic = await index.queryByEmbedding({ queryVector: [1, 0], embeddingProvider, limit: 3 });
        assert.deepEqual(texts(semantic.map((hit) => hit.event)), NEWEST_FIRST.slice(0, 3));
      }
    } finally {
      sqlite.forEach((index) => index.close());
      await rm(home, { recursive: true, force: true });
    }

    const runtime = createPortMemoryRuntime({ agentId: "agent-a", namespace: "order-test", ledger, clock, recallMode: "on", runId: "order-test" });
    const prepare = (eventId: string, tokenBudget?: number) =>
      runtime.prepareTurn({ eventId, kind: "manual", text: "harbor", context: {}, ...(tokenBudget ? { tokenBudget } : {}) });
    assert.deepEqual(noteIn((await prepare("daimon:all")).promptText), NEWEST_FIRST);
    // The smallest budget keeps whichever memory ranks first, so the order has to be right before the cut.
    assert.equal(noteIn((await prepare("daimon:cut", 64)).promptText)[0], NEWEST_FIRST[0]);

    const call = (tool: MemoryToolCall["tool"], args: Record<string, unknown>): MemoryToolCall => {
      const request_id = `${tool}-${JSON.stringify(args)}`;
      const envelope = {
        version: "mneme.memory.tool.v1", mode: "awake", wake_id: "daimon:order", thread_id: "order", principal,
        conversation_scope: "global", audience_key: "order", policy_version: "test",
        allowed_scope_aliases: ["all", "current", "global"], transport: "in_process", nonce: request_id,
        expires_at: new Date(Date.now() + 60_000).toISOString(), capability: "memory"
      } as const;
      assert.ok(runtime.authority);
      return { request_id, tool, arguments: args, envelope: { ...envelope, authority: runtime.authority.issue({ request_id, tool, arguments: args, envelope }) } };
    };
    for (const scope of ["all", "current"]) {
      const found = await runtime.kernel.search(call("memory.search", { query: "harbor", scope, limit: 4 }));
      assert.deepEqual(found.content.flatMap((entry) => noteIn(entry.text)), NEWEST_FIRST.slice(0, 4), scope);
    }
    const located = await runtime.kernel.locate(call("memory.locate", { query: "harbor", limit: 4 }));
    assert.deepEqual(located.content.flatMap((entry) => entry.event_ids), events.map((event) => event.id));
  });
}
