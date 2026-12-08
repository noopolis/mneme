import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";
import { chromium } from "playwright-core";

import type { MemoryEventInput } from "../contract/index.js";
import { JsonlMemoryStore } from "../store/store.js";

const observed = (text: string): MemoryEventInput => ({
  type: "memory.observed",
  principal: { agentId: "agent-a", scope: "global" },
  scope: "agent:agent-a/scope:global",
  visibility: "global",
  source: "cli",
  content: { kind: "text", text },
  tags: [],
  entities: [],
  sensitivity: "normal",
  parentEventIds: []
});

const chrome = process.env.MNEME_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

test("OPFS and IndexedDB pass ledger conformance and round-trip a CLI events.jsonl", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mneme-cli-ledger-"));
  const back = await mkdtemp(path.join(os.tmpdir(), "mneme-cli-back-"));
  try {
    const clock = () => Date.parse("2026-04-01T00:00:00.000Z");
    await new JsonlMemoryStore(root, { clock }).append(observed("written by the node ledger"));
    const cliLedger = await readFile(path.join(root, "memory", "events.jsonl"), "utf8");
    const bundled = await build({
      bundle: true,
      conditions: ["mneme-source"],
      entryPoints: [fileURLToPath(new URL("./roundtripPage.ts", import.meta.url))],
      format: "iife",
      logLevel: "silent",
      platform: "browser",
      target: "es2022",
      write: false
    });
    const script = bundled.outputFiles[0]!.text;
    const server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "text/html" });
      response.end("<!doctype html><html><body></body></html>");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
    try {
      browser = await chromium.launch({ executablePath: chrome, headless: true });
      const page = await browser.newPage();
      await page.goto(`http://127.0.0.1:${address.port}/`);
      await page.addScriptTag({ content: script });
      const result = await page.evaluate(async (ledger) => {
        const run = (globalThis as { __mnemeBrowser?: (text: string) => Promise<{ failures: string[]; ledger: string }> }).__mnemeBrowser;
        if (!run) return { failures: ["browser harness missing"], ledger: "" };
        return run(ledger);
      }, cliLedger);
      assert.deepEqual(result.failures, []);
      await writeFile(path.join(back, "memory-placeholder"), "");
      const { mkdir } = await import("node:fs/promises");
      await mkdir(path.join(back, "memory"), { recursive: true });
      await writeFile(path.join(back, "memory", "events.jsonl"), result.ledger);
      const events = await new JsonlMemoryStore(back, { clock }).read();
      assert.deepEqual(events.map((event) => event.content.kind === "text" ? event.content.text : ""), [
        "written by the node ledger",
        "continued in the browser"
      ]);
    } finally {
      // Close the server even when Chrome fails to launch, or the open socket keeps the test process alive.
      await browser?.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(back, { recursive: true, force: true });
  }
});
