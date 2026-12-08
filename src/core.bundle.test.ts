import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { build } from "esbuild";

import * as nodeCore from "./core.js";

// Plain source text, so the same program runs here and inside the bare context.
const SCENARIO = `
  const principal = { agentId: "mara", scope: "room", qualifier: "noopolis:agora" };
  const scope = mneme.memoryScopeId(principal);
  const input = {
    type: "memory.registered", principal, scope, visibility: "room", source: "test",
    content: { kind: "text", text: "launch status ünïcödé 🧠" }
  };
  const event = { ...input, id: "evt_1", createdAt: "2026-01-01T00:00:00.000Z", checksum: mneme.makeChecksum(input) };
  const recall = mneme.runRecall({
    actor: principal, scopeIds: [scope], events: [event], query: "launch status", maxTokens: 64
  });
  const envelope = mneme.createMemoryToolEnvelope({
    wakeId: "daimon:wake", threadId: "thread", principal, conversationScope: scope, clock: () => 0
  });
  return {
    checksum: event.checksum,
    canonical: mneme.canonicalJsonStringify({ b: [1, "é"], a: null }),
    canonicalHash: mneme.hashCanonicalJson({ b: [1, "é"], a: null }),
    decision: mneme.memoryPolicy({ request: principal, activeScope: principal, candidate: event }).decision,
    eventId: mneme.makeEventId().replace(/[0-9a-f]/g, "x"),
    nonce: envelope.nonce.replace(/[0-9a-f-]{36}$/, "uuid"),
    packet: mneme.buildWakePacketText({ networkId: "noopolis", roomId: "agora" }, "status?", recall.packet),
    runtimeId: mneme.memoryRuntimeId("opfs:/noopolis/project/mara"),
    claimAccepted: mneme.schemaForModelToolName("memory_register").shape.content
      .safeParse({ kind: "claim", subject: "mara", predicate: "leads", object: "agora" }).success,
    loneClaimAccepted: mneme.schemaForModelToolName("memory_register").shape.content
      .safeParse({ kind: "claim", claim: "mara leads" }).success
  };
`;

const run = `(mneme) => { ${SCENARIO} }`;

test("src/core.ts bundles for the browser and runs without Node", async () => {
  const result = await build({
    bundle: true,
    // The sources, not dist; esbuild adds the `browser` condition itself.
    conditions: ["mneme-source"],
    entryPoints: [fileURLToPath(new URL("./core.ts", import.meta.url))],
    format: "iife",
    globalName: "mneme",
    logLevel: "silent",
    metafile: true,
    platform: "browser",
    target: "es2022",
    write: false
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);

  const inputs = Object.keys(result.metafile.inputs);
  assert.deepEqual(inputs.filter((input) => input.startsWith("node:") || input.endsWith(".node.ts")), []);
  assert.deepEqual(
    inputs.filter((input) => input.includes("node_modules/") && !/node_modules\/(@noble\/hashes|zod)\//u.test(input)),
    []
  );
  for (const covered of [
    "src/contract/causal.ts", "src/identity/ids.ts", "src/policy/policy.ts", "src/recall/recall.ts",
    "src/platform/hash.browser.ts", "src/platform/proxy.browser.ts",
    "src/store/ledger.ts", "src/store/memoryIndex.ts", "src/policy/authority.ts", "src/mcp/schemas.ts"
  ]) {
    assert.ok(inputs.includes(covered), `${covered} is not in the browser bundle`);
  }

  // A context with the web globals only: no process, Buffer or require.
  const context = vm.createContext({ TextDecoder, TextEncoder, URL, btoa, crypto: webcrypto });
  vm.runInContext(result.outputFiles[0]!.text, context);
  const bare = vm.runInContext(`JSON.stringify((${run})(mneme))`, context) as string;

  const expected = new Function(`return ${run}`)() as (mneme: typeof nodeCore) => unknown;
  assert.deepEqual(JSON.parse(bare), JSON.parse(JSON.stringify(expected(nodeCore))));

  assert.throws(
    () => vm.runInContext("mneme.resolveCausalRunId()", context),
    /NOOPOLIS_RUN_ID must be set/u
  );
});
