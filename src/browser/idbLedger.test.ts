import assert from "node:assert/strict";
import test from "node:test";

import { createIdbLedger } from "./idbLedger.js";

interface FakeRequest<T> {
  result: T;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onupgradeneeded?: (() => void) | null;
}

interface HeldTx {
  oncomplete: (() => void) | null;
  durability?: string;
}

const host = globalThis as {
  indexedDB?: unknown;
  navigator?: { locks?: { request<T>(name: string, callback: () => Promise<T>): Promise<T> } };
};

const locksOn = { request: <T>(_name: string, callback: () => Promise<T>) => callback() };

const setLocks = (locks: typeof locksOn | undefined): void => {
  Object.defineProperty(globalThis.navigator, "locks", { configurable: true, writable: true, value: locks });
};

test("IndexedDB ledger refuses to run when Web Locks are missing", () => {
  setLocks(undefined);
  assert.throws(() => createIdbLedger("no-locks"), /Web Locks API/);
});

test("IndexedDB writes wait for commit and retry a failed open", async () => {
  setLocks(locksOn);
  const files = new Map<string, string>();
  const held: HeldTx[] = [];
  let opens = 0;
  host.indexedDB = {
    open: () => {
      opens += 1;
      const request: FakeRequest<{
        objectStoreNames: { contains(name: string): boolean };
        createObjectStore(name: string): unknown;
        close(): void;
        transaction(store: string, mode: string, options?: { durability?: string }): HeldTx & {
          objectStore(): {
            get(key: string): FakeRequest<string | undefined>;
            put(value: string, key: string): FakeRequest<unknown>;
          };
          error: unknown;
          onerror: (() => void) | null;
          onabort: (() => void) | null;
        };
      }> = {
        result: {
          objectStoreNames: { contains: () => false },
          createObjectStore: () => ({}),
          close: () => undefined,
          transaction: (_store: string, _mode: string, options?: { durability?: string }) => {
            const tx = {
              oncomplete: null as (() => void) | null,
              onabort: null as (() => void) | null,
              onerror: null as (() => void) | null,
              error: null,
              durability: options?.durability,
              objectStore: () => ({
                get: (key: string) => {
                  const get: FakeRequest<string | undefined> = { result: files.get(key), error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => get.onsuccess?.());
                  return get;
                },
                put: (value: string, key: string) => {
                  files.set(key, value);
                  const put: FakeRequest<unknown> = { result: undefined, error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => put.onsuccess?.());
                  return put;
                }
              })
            };
            held.push(tx);
            return tx;
          }
        },
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null
      };
      queueMicrotask(() => {
        if (opens === 1) {
          request.error = new Error("open failed");
          request.onerror?.();
          return;
        }
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    }
  };

  const ledger = createIdbLedger("retry");
  await assert.rejects(ledger.readText("memory/events.jsonl"), /open failed/);
  let settled = false;
  const pending = ledger.appendLines("memory/events.jsonl", "one\n").then(() => {
    settled = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(settled, false);
  assert.equal(held.at(-1)?.durability, "strict");
  held.at(-1)?.oncomplete?.();
  await pending;
  assert.equal(files.get("memory/events.jsonl"), "one\n");
  assert.equal(opens, 2);
});
