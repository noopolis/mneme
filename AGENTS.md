# Mneme Working Guide

This repository contains Mneme, the Noopolis scoped memory package.

Mneme owns memory storage, indexing, recall, access policy, tool descriptors,
and MCP transport. It must stay independent from Daimon, Spawnfile, Moltnet,
Pi, OpenClaw, PicoClaw, and other runtime-specific adapters.

## Structure

- `src/contract/` defines runtime-neutral types and tool descriptors.
- `src/identity/` defines principal and scope helpers.
- `src/policy/` decides access and redaction.
- `src/recall/` ranks memory candidates and renders wake packets.
- `src/store/` contains JSONL storage and SQLite indexing. `LedgerBackend` and `MemoryIndex` are the storage ports. Node fs and SQLite sit behind them. `src/browser/` adds OPFS and IndexedDB.
- `src/kernel/` executes memory tools against storage and policy.
- `src/runtime/` prepares turns and records turn results.
- `src/mcp/` exposes Mneme through Model Context Protocol.
- `src/cli/` contains the `mneme` binary.
- `src/platform/` holds the helpers and per-platform leaves under the core.
- `src/core.ts` is the browser-safe entry: contract, identity, policy, recall, the storage ports, and the in-memory index. `src/browser/index.ts` is the browser entry.

## Rules

- Keep runtime-specific glue outside this package.
- Treat JSONL as the source of truth; indexes must remain rebuildable.
- MCP tools must delegate to the same kernel used by in-process integrations.
- Do not write secrets into memory events or package fixtures.
- Nothing reachable from `src/core.ts` may use Node: no `node:*`, no `process`
  or `Buffer`. Hashing is `#hash`, proxy detection is `#proxy`.
- Import another folder only through its barrel: `index.ts` (everything),
  `core.ts` (browser-safe part) or `internal.ts` (siblings only, not public).
  Core code never imports an `index.ts` that reaches Node.
- No circular imports.

## Checks

`npm run check` runs the dependency rules (`npm run check:deps`), the type
checks (including the core without Node types) and the tests. Tests resolve `#`
imports to sources through the `mneme-source` condition, so run a single file
with `node --conditions=mneme-source --import tsx --test <file>`; without it the
imports resolve to `dist/`.
