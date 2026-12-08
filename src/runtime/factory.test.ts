import assert from "node:assert/strict";
import test from "node:test";

import { NOOPOLIS_RUN_ID_ENV } from "../contract/causal.js";
import { createMemoryLedger } from "../store/ledger.js";
import { createPortMemoryRuntime } from "./factory.js";
import type { MemoryRuntime, MemoryToolCall } from "../contract/types.js";

const principal = { agentId: "agent-a", scope: "room", qualifier: "org:room-a" } as const;

const registerCall = (runtime: MemoryRuntime, requestId: string): MemoryToolCall => {
  const args = {
    scope: "current",
    kind: "text",
    content: { kind: "text", text: "the harbor opens at dawn" },
    visibility: "room",
    sensitivity: "normal",
    source_type: "test"
  };
  const envelope = {
    version: "mneme.memory.tool.v1",
    mode: "awake",
    wake_id: "daimon:factory-run-id",
    thread_id: "factory-run-id-thread",
    principal,
    conversation_scope: principal.qualifier,
    audience_key: "factory-test",
    policy_version: "test",
    allowed_scope_aliases: ["current"],
    transport: "in_process",
    nonce: requestId,
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    capability: "memory"
  } as const;
  if (!runtime.authority) throw new Error("runtime has no authority");
  const base = { request_id: requestId, tool: "memory.register" as const, arguments: args, envelope };
  return { ...base, envelope: { ...envelope, authority: runtime.authority.issue(base) } };
};

const causalRunIds = async (ledger: ReturnType<typeof createMemoryLedger>): Promise<string[]> =>
  (await ledger.readText("memory/causal.jsonl")).split("\n").filter(Boolean).map((line) => JSON.parse(line).run_id);

const withRunIdEnv = async (value: string | undefined, work: () => Promise<void>): Promise<void> => {
  const previous = process.env[NOOPOLIS_RUN_ID_ENV];
  if (value === undefined) delete process.env[NOOPOLIS_RUN_ID_ENV];
  else process.env[NOOPOLIS_RUN_ID_ENV] = value;
  try {
    await work();
  } finally {
    if (previous === undefined) delete process.env[NOOPOLIS_RUN_ID_ENV];
    else process.env[NOOPOLIS_RUN_ID_ENV] = previous;
  }
};

const registerOnce = async (runId?: string): Promise<string[]> => {
  const ledger = createMemoryLedger();
  const runtime = createPortMemoryRuntime({
    agentId: principal.agentId,
    namespace: "test:factory-run-id",
    ledger,
    recallMode: "off",
    ...(runId === undefined ? {} : { runId })
  });
  const result = await runtime.kernel.register(registerCall(runtime, "req:factory-run-id"));
  assert.equal(result.decision, "allow_raw");
  return causalRunIds(ledger);
};

test("an explicit runId stamps causal events with no environment variable", async () => {
  await withRunIdEnv(undefined, async () => {
    const runIds = await registerOnce(" browser-run ");
    assert.ok(runIds.length > 0);
    assert.deepEqual([...new Set(runIds)], ["browser-run"]);
  });
});

test("an explicit runId wins over NOOPOLIS_RUN_ID", async () => {
  await withRunIdEnv("env-run", async () => {
    assert.deepEqual([...new Set(await registerOnce("option-run"))], ["option-run"]);
  });
});

test("without runId the runtime falls back to NOOPOLIS_RUN_ID", async () => {
  await withRunIdEnv("env-run", async () => {
    assert.deepEqual([...new Set(await registerOnce())], ["env-run"]);
  });
});

test("a blank runId is rejected at construction", () => {
  assert.throws(
    () => createPortMemoryRuntime({ agentId: "agent-a", namespace: "test:blank", ledger: createMemoryLedger(), runId: "  " }),
    /causal run id must be a non-blank string/
  );
});
