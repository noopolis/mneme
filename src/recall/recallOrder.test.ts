import assert from "node:assert/strict";
import test from "node:test";

import { rankCandidates, runRecall } from "./recall.js";
import type { MemoryEvent } from "../contract/types.js";

const actor = { agentId: "agent-a", scope: "global" as const };
const SCOPES = ["agent:agent-a/scope:global", "agent:agent-a/scope:other"] as const;
const TOKENS_PER_MEMORY = 5;

const memory = (id: string, seq: number, scope: string = SCOPES[0]): MemoryEvent => ({
  id,
  type: "memory.registered",
  createdAt: "2026-03-01T00:00:00.000Z",
  principal: actor,
  scope,
  visibility: "private",
  source: "recall-test",
  content: { kind: "text", text: `harbor note number ${seq}` },
  tags: [],
  entities: [],
  sensitivity: "normal",
  parentEventIds: [],
  seq,
  checksum: id
});

const input = (events: MemoryEvent[], maxTokens: number) =>
  ({ actor, scopeIds: [...SCOPES], events, query: "harbor", maxTokens });

const rankedSeqs = (events: MemoryEvent[]): number[] =>
  rankCandidates(input(events, 500)).map((entry) => entry.event.seq);

test("equally ranked memories follow the ledger, whatever their random ids are", () => {
  for (const ids of [["a", "b", "c"], ["c", "b", "a"], ["b", "c", "a"]]) {
    const events = ids.map((id, index) => memory(id, index + 1));
    assert.deepEqual(rankedSeqs(events), [3, 2, 1]);
    assert.deepEqual(rankedSeqs([...events].reverse()), [3, 2, 1]);
  }
});

test("a budget that fits one memory keeps the latest of equally ranked ones", () => {
  for (const ids of [["a", "b"], ["b", "a"]]) {
    const recall = runRecall(input(ids.map((id, index) => memory(id, index + 1)), TOKENS_PER_MEMORY));
    assert.deepEqual(recall.selected.map((entry) => entry.event.seq), [2]);
    assert.deepEqual(recall.audit.selectedEventIds, [ids[1]]);
  }
});

test("the ledger decides before the scope name does", () => {
  assert.deepEqual(rankedSeqs([memory("a", 1, SCOPES[0]), memory("b", 2, SCOPES[1])]), [2, 1]);
  assert.deepEqual(rankedSeqs([memory("a", 1, SCOPES[1]), memory("b", 2, SCOPES[0])]), [2, 1]);
});
