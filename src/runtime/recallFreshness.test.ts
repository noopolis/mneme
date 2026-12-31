import assert from "node:assert/strict";
import test from "node:test";

import { memoryScopeId } from "../identity/ids.js";
import { createMemoryLedger } from "../store/ledger.js";
import { PortJsonlMemoryStore } from "../store/jsonlStore.js";
import { createPortMemoryRuntime } from "./factory.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const room = { agentId: "agent-a", scope: "room" as const, qualifier: "org:kitchen" };
const everywhere = { agentId: "agent-a", scope: "global" as const };

type Note = { at: number; text: string; principal?: typeof room | typeof everywhere };

/** The notes as the agent recalls them in the kitchen, best first. Each is stored with the clock fixed at its own time. */
const recalled = async (notes: Note[], text = "anything new"): Promise<string[]> => {
  let now = 0;
  const clock = () => now;
  const ledger = createMemoryLedger();
  const store = new PortJsonlMemoryStore(ledger, "memory/events.jsonl", { clock });
  for (const note of notes) {
    now = note.at;
    const principal = note.principal ?? room;
    await store.append({
      type: "memory.registered", principal, scope: memoryScopeId(principal), visibility: principal === room ? "room" : "global",
      source: "freshness-test", content: { kind: "text", text: note.text }
    });
  }
  const runtime = createPortMemoryRuntime({ agentId: "agent-a", namespace: "freshness", ledger, clock, recallMode: "on", runId: "freshness" });
  const turn = await runtime.prepareTurn({ eventId: "daimon:freshness", kind: "manual", text, context: { networkId: "org", roomId: "kitchen" } });
  return turn.packet.sections.map((section) => section.text);
};

// Freshness used to restart from zero every 3e10 ms (347 days). These are the two restarts around the first release.
const RESTART_MS = 3e10;
const RESTARTS = ["2026-02-02T02:40:00.000Z", "2027-01-15T08:00:00.000Z"].map((at) => Date.parse(at));

for (const restart of RESTARTS) {
  assert.equal(restart % RESTART_MS, 0);
  for (const [when, moment] of [["before", restart - DAY], ["across", restart], ["after", restart + DAY]] as const) {
    const name = `${when} ${new Date(restart).toISOString()}`;

    test(`newer memories rank first ${name}`, async () => {
      assert.deepEqual(await recalled([{ at: moment - 1, text: "older" }, { at: moment, text: "newer" }]), ["newer", "older"]);
      assert.deepEqual(await recalled([{ at: moment - HOUR, text: "older" }, { at: moment + HOUR, text: "newer" }]), ["newer", "older"]);
    });

    test(`one matching word outweighs a day of age ${name}`, async () => {
      const harbor = "the harbor opens", soup = "soup for lunch";
      const [first, second] = [moment - DAY / 2, moment + DAY / 2];
      assert.deepEqual(await recalled([{ at: first, text: harbor }, { at: second, text: soup }], "harbor"), [harbor, soup]);
      assert.deepEqual(await recalled([{ at: first, text: soup }, { at: second, text: harbor }], "harbor"), [harbor, soup]);
    });
  }
}

test("newer memories rank first on any date, however far apart they are", async () => {
  for (const year of [1, 1969, 2000, 2026, 2027, 2028, 2100, 9998]) {
    const start = new Date(0).setUTCFullYear(year, 5, 1);
    for (const gap of [1, HOUR, DAY, 200 * DAY, RESTART_MS - 1, RESTART_MS, RESTART_MS + 1, 3 * RESTART_MS]) {
      if (start + gap > Date.parse("9999-12-31T00:00:00.000Z")) continue;
      assert.deepEqual(await recalled([{ at: start, text: "older" }, { at: start + gap, text: "newer" }]), ["newer", "older"], `${year} + ${gap}`);
    }
  }
});

test("age alone never lifts another scope above the active room", async () => {
  const now = Date.parse("2027-02-14T08:00:00.000Z");
  assert.deepEqual(await recalled([
    { at: now - 4 * 365 * DAY, text: "oldest in the kitchen" },
    { at: now - 3 * 365 * DAY, text: "older in the kitchen" },
    { at: now, text: "just now elsewhere", principal: everywhere }
  ]), ["older in the kitchen", "oldest in the kitchen", "just now elsewhere"]);
});
