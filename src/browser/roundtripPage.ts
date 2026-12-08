import type { MemoryEventInput } from "../contract/index.js";
import { PortJsonlMemoryStore } from "../store/core.js";
import { exerciseLedger } from "./conformance.js";
import { createIdbLedger } from "./idbLedger.js";
import { createOpfsLedger } from "./opfsLedger.js";

const observed = (): MemoryEventInput => ({
  type: "memory.observed",
  principal: { agentId: "agent-a", scope: "global" },
  scope: "agent:agent-a/scope:global",
  visibility: "global",
  source: "browser-roundtrip",
  content: { kind: "text", text: "continued in the browser" },
  tags: [],
  entities: [],
  sensitivity: "normal",
  parentEventIds: []
});

export const runBrowserLedgers = async (cliLedger: string): Promise<{ failures: string[]; ledger: string }> => {
  const stamp = crypto.randomUUID();
  const failures = [
    ...(await exerciseLedger(createOpfsLedger(`opfs-${stamp}`))).map((item) => `opfs: ${item}`),
    ...(await exerciseLedger(createIdbLedger(`idb-${stamp}`))).map((item) => `idb: ${item}`)
  ];
  const ledger = createOpfsLedger(`roundtrip-${stamp}`);
  await ledger.truncate("memory/events.jsonl");
  await ledger.appendLines("memory/events.jsonl", cliLedger);
  const opened = await ledger.readText("memory/events.jsonl");
  if (opened !== cliLedger) failures.push("opfs did not keep the cli ledger bytes");
  const store = new PortJsonlMemoryStore(ledger, "memory/events.jsonl", { clock: () => Date.parse("2026-04-01T00:00:00.000Z") });
  const before = await store.read();
  if (before.length !== 1) failures.push("browser store did not parse the cli ledger");
  await store.append(observed());
  return { failures, ledger: await ledger.readText("memory/events.jsonl") };
};

(globalThis as { __mnemeBrowser?: typeof runBrowserLedgers }).__mnemeBrowser = runBrowserLedgers;
