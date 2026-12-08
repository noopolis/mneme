import { createMemoryLedger } from "../store/core.js";
import { createPortMemoryRuntime } from "../runtime/core.js";
import type { MemoryToolCall, MemoryToolCallEnvelope } from "../contract/index.js";

/** Full runtime in the page: recall mode off, receipts on the injected ledger. */
export const runBrowserRuntime = async (): Promise<{ decision: string; receipt: string }> => {
  const ledger = createMemoryLedger();
  const runtime = createPortMemoryRuntime({
    agentId: "agent-a",
    namespace: "opfs:/browser-bank",
    ledger,
    recallMode: "off",
    clock: () => Date.parse("2026-06-01T00:00:00.000Z")
  });
  (globalThis as { process?: { env: Record<string, string> } }).process = { env: { NOOPOLIS_RUN_ID: "browser-runtime" } };
  const unsigned: Omit<MemoryToolCallEnvelope, "authority"> = {
    version: "mneme.memory.tool.v1",
    mode: "awake",
    wake_id: "daimon:browser-runtime",
    thread_id: "thread-browser",
    principal: { agentId: "agent-a", scope: "room", qualifier: "org:room-a" },
    conversation_scope: "org:room-a",
    audience_key: "browser",
    policy_version: "test",
    allowed_scope_aliases: ["current"] as const,
    transport: "in_process",
    nonce: "browser-nonce",
    expires_at: "2026-06-01T00:01:00.000Z",
    capability: "memory"
  };
  const base = {
    request_id: "req:browser-runtime",
    tool: "memory.search" as const,
    arguments: { scope: "current", query: "harbor" },
    envelope: unsigned
  };
  const call: MemoryToolCall = {
    ...base,
    envelope: { ...unsigned, authority: runtime.authority.issue(base) }
  };
  const result = await runtime.kernel.search(call);
  return { decision: result.decision, receipt: await ledger.readText("memory/authority-receipts.jsonl") };
};

(globalThis as { __mnemeRuntime?: typeof runBrowserRuntime }).__mnemeRuntime = runBrowserRuntime;
