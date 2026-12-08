# Platform Guide

The lowest layer: what the browser-safe core needs from its host.

- `runtime.ts` uses only globals that Node and browsers share (random values,
  UTF-8 length, constant-time compare, the environment). `index.ts` exports it.
- `hash.node.ts` / `hash.browser.ts` are the `#hash` import: `node:crypto`
  under Node, `@noble/hashes` in browsers. Ids and checksums are persisted, so
  `hash.test.ts` must keep both sides identical to `node:crypto`.
- `proxy.node.ts` / `proxy.browser.ts` are the `#proxy` import. Browsers cannot
  detect a Proxy, so that side answers false.

Never import a `*.node.ts` or `*.browser.ts` file by relative path outside
tests; use the `#` import. A new leaf needs its `package.json` `imports` entry
with `mneme-source`, `browser` and `default`, in that order. `#node-ledger`
is the exception that binds the Node fs ledger, and a stub in the browser.
