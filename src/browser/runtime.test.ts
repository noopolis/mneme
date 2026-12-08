import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";
import { chromium } from "playwright-core";

const chrome = process.env.MNEME_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

test("createPortMemoryRuntime runs in the browser with recall mode off", async () => {
  const bundled = await build({
    bundle: true,
    conditions: ["mneme-source"],
    entryPoints: [fileURLToPath(new URL("./runtimePage.ts", import.meta.url))],
    format: "iife",
    logLevel: "silent",
    platform: "browser",
    target: "es2022",
    write: false
  });
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><html><body></body></html>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${address.port}/`);
    await page.addScriptTag({ content: bundled.outputFiles[0]!.text });
    const result = await page.evaluate(async () => {
      const run = (globalThis as { __mnemeRuntime?: () => Promise<{ decision: string; receipt: string }> }).__mnemeRuntime;
      if (!run) return { decision: "missing", receipt: "" };
      return run();
    });
    assert.equal(result.decision, "deny");
    assert.match(result.receipt, /mneme\.authority-receipt\.v1/);
  } finally {
    await browser.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
