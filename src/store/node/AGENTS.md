# Node ledger

`fsLedger.ts` is the Node adapter for `LedgerBackend`. It is the only store
file that may import `node:fs`. Browser bundles must not reach this folder.
