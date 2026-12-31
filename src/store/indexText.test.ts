import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import type { MemoryEvent } from "../contract/index.js";
import { createInMemoryIndex } from "./memoryIndex.js";
import { createMemoryIndex } from "./sqliteIndex.js";
import { JsonlMemoryStore } from "./store.js";
import { buildDecisionEvents } from "../runtime/support.js";
import { matchesQuery } from "../kernel/support.js";
import { withoutLedgerIds } from "../identity/index.js";
import { searchableText } from "./indexText.js";

const withRoot = async (work: (root: string) => Promise<void>): Promise<void> => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mneme-index-text-"));
  try {
    await work(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
};

/** Two memories whose random ids happen to spell a word. Only the first one says that word. */
const memories = async (root: string): Promise<MemoryEvent[]> => {
  const store = new JsonlMemoryStore(root, { clock: () => Date.parse("2026-03-01T00:00:00.000Z") });
  const events: MemoryEvent[] = [];
  for (const [id, text] of [["evt_11111111-1111-4111-8111-111111111111", "coffee at the cafe"], ["evt_22222222-cafe-4222-8222-222222222222", "soup at home"]] as const) {
    events.push({ ...await store.append({
      type: "memory.observed", principal: { agentId: "agent-a", scope: "global" }, scope: "agent:agent-a/scope:global", visibility: "global",
      source: "test", content: { kind: "text", text }, tags: [], entities: [], sensitivity: "normal", parentEventIds: []
    }), id });
  }
  return events;
};

const texts = (hits: { event: MemoryEvent }[]): unknown[] => hits.map(({ event }) => event.content.kind === "text" && event.content.text);

test("a word never matches the random id of a memory", () => withRoot(async (root) => {
  const events = await memories(root);
  for (const [name, index] of [
    ["memory", createInMemoryIndex()],
    ["full text", createMemoryIndex({ runtimeHomePath: root, indexFilePath: path.join(root, "fts.sqlite") })],
    ["like", createMemoryIndex({ runtimeHomePath: root, indexFilePath: path.join(root, "like.sqlite"), fts: false })]
  ] as const) {
    await index.rebuildFromEvents(events);
    assert.deepEqual(texts(await index.query({ query: "cafe" })), ["coffee at the cafe"], name);
    assert.deepEqual(texts(await index.query({ query: "at cafe" })), ["coffee at the cafe"], name);
    assert.deepEqual(await index.query({ query: "22222222" }), [], name);
  }
}));

test("a rebuild removes the ids that an older version wrote into the index file", () => withRoot(async (root) => {
  const events = await memories(root);
  const file = path.join(root, "old.sqlite");
  const old = createMemoryIndex({ runtimeHomePath: root, indexFilePath: file });
  await old.rebuildFromEvents(events);
  old.close();
  const db = new DatabaseSync(file);
  db.exec("UPDATE memory_events SET searchable_text = event_id || searchable_text");
  db.exec("UPDATE memory_events_fts SET text = event_id || ' ' || text");
  db.close();

  const reopened = createMemoryIndex({ runtimeHomePath: root, indexFilePath: file });
  assert.equal((await reopened.query({ query: "cafe" })).length, 2);
  await reopened.rebuildFromEvents(events);
  assert.deepEqual(texts(await reopened.query({ query: "cafe" })), ["coffee at the cafe"]);
  reopened.close();
}));

const SOURCE = "evt_33333333-cafe-4333-8333-33333333dead";

test("a summary is not found by the random ids of its sources, and keeps them", () => withRoot(async (root) => {
  const [memory] = await memories(root);
  const summary: MemoryEvent = { ...memory, type: "memory.summarized", tags: ["summary", SOURCE], parentEventIds: [SOURCE],
    content: { kind: "text", text: `2026-03-01: Recalled ${SOURCE}: soup\nWake request noopolis:wake:beef-10 from max: hello\nRecalled ${SOURCE.slice(0, 17)}\nWake request daimon:wake:beef` } };
  const text = searchableText(summary);
  for (const part of ["evt", "33", "cafe", "dead", "beef", "10"]) assert.equal(text.includes(part), false, part);
  for (const word of ["summary", "recalled", "soup", "wake request", "from max", "hello"]) assert.equal(text.includes(word), true, word);
  assert.equal(matchesQuery(summary, "cafe"), false);
  assert.equal(matchesQuery(summary, "soup"), true);

  for (const index of [createInMemoryIndex(), createMemoryIndex({ runtimeHomePath: root }), createMemoryIndex({ runtimeHomePath: root, indexFilePath: path.join(root, "like.sqlite"), fts: false })]) {
    await index.rebuildFromEvents([summary]);
    assert.deepEqual(await index.query({ query: "cafe" }), []);
    const [hit] = await index.query({ query: "soup", tags: [SOURCE] });
    assert.deepEqual([hit?.event.tags, hit?.event.parentEventIds], [["summary", SOURCE], [SOURCE]]);
  }
}));

test("no row of a recorded turn is found by a random id", () => {
  const principal = { agentId: "agent-a", scope: "global" } as const;
  const rows = buildDecisionEvents({
    principal, scope: "agent:agent-a/scope:global", source: "test", result: "completed", outputText: "Good morning.", parentEventIds: [SOURCE],
    request: { eventId: "noopolis:wake:beef-10", kind: "message", from: "max", text: "hello" } as never,
    packet: { principal, sections: [{ heading: "Recent", text: `Recalled ${SOURCE}: soup` }] } as never,
    recall: { selected: [{ eventId: SOURCE, representation: "soup", decision: "allow_raw", scope: "global" }] } as never
  });
  assert.deepEqual(rows.map((row) => row.type), ["memory.claimed", "memory.observed", "memory.recalled", "memory.observed"]);
  for (const row of rows) {
    const text = searchableText({ ...row, id: SOURCE, tags: row.tags ?? [], entities: row.entities ?? [] } as MemoryEvent);
    for (const part of ["evt", "33", "cafe", "dead", "beef", "10"]) assert.equal(text.includes(part), false, `${row.type}: ${part}`);
  }
  assert.ok(rows[2].entities?.includes(SOURCE));
  assert.ok(rows[0].content.kind === "text" && rows[0].content.text.includes("noopolis:wake:beef-10"));
});

test("ordinary words that look like an id stay searchable", () => {
  for (const text of ["the evt_added_user hook", "a cafe facade", "call 4111 2222", "wake request pending"]) assert.equal(withoutLedgerIds(text), text);
});
