import { LedgerExistsError, type LedgerBackend, type LedgerFile } from "../store/core.js";
import { webLocksAvailable, withWebLock } from "./webLock.js";

interface RequestLike<T> {
  result: T;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
}

interface StoreLike {
  get(key: string): RequestLike<string | undefined>;
  put(value: string, key: string): RequestLike<unknown>;
  delete(key: string): RequestLike<unknown>;
}

interface TxLike {
  objectStore(name: string): StoreLike;
  oncomplete: (() => void) | null;
  onabort: (() => void) | null;
  onerror: (() => void) | null;
  error: unknown;
}

interface DbLike {
  transaction(store: string, mode: "readonly" | "readwrite", options?: { durability: "strict" }): TxLike;
  objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string): unknown;
  close(): void;
}

const openDb = (database: string): Promise<DbLike> => new Promise((resolve, reject) => {
  const idb = (globalThis as { indexedDB?: { open(name: string, version: number): RequestLike<DbLike> & { onupgradeneeded: (() => void) | null } } }).indexedDB;
  if (!idb) {
    reject(new Error("IndexedDB is not available"));
    return;
  }
  const request = idb.open(database, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const requestOf = <T>(request: RequestLike<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const committed = (tx: TxLike): Promise<void> => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
});

const writeTx = (database: DbLike): TxLike => database.transaction("files", "readwrite", { durability: "strict" });

const databaseName = (prefix: string): string => `mneme-ledger:${prefix || "default"}`;

/** One IndexedDB database per bank. Each ledger name is one record of JSONL text. */
export const createIdbLedger = (prefix = ""): LedgerBackend => {
  if (!webLocksAvailable()) {
    throw new Error("IndexedDB ledger requires the Web Locks API");
  }
  const dbName = databaseName(prefix);
  const qualify = (name: string): string => name;
  let dbPromise: Promise<DbLike> | undefined;
  const db = (): Promise<DbLike> => {
    if (!dbPromise) {
      dbPromise = openDb(dbName).catch((error: unknown) => {
        dbPromise = undefined;
        throw error;
      });
    }
    return dbPromise;
  };

  const io = (name: string): LedgerFile => ({
    readText: async () => {
      const store = (await db()).transaction("files", "readonly").objectStore("files");
      return (await requestOf(store.get(name))) ?? "";
    },
    appendLines: async (text: string) => {
      if (text.length === 0) return;
      const tx = writeTx(await db());
      const store = tx.objectStore("files");
      const current = (await requestOf(store.get(name))) ?? "";
      await requestOf(store.put(`${current}${text}`, name));
      await committed(tx);
    },
    truncate: async () => {
      const tx = writeTx(await db());
      await requestOf(tx.objectStore("files").put("", name));
      await committed(tx);
    }
  });

  const locked = <T>(name: string, fn: () => Promise<T>): Promise<T> => withWebLock(`${dbName}:${name}`, fn);
  return {
    key: (name: string) => `idb:${dbName}:${qualify(name)}`,
    readText: (name: string) => locked(name, () => io(name).readText()),
    appendLines: (name: string, text: string) => locked(name, () => io(name).appendLines(text)),
    truncate: (name: string) => locked(name, () => io(name).truncate()),
    createExclusive: (name: string) => locked(name, async () => {
      const tx = writeTx(await db());
      const store = tx.objectStore("files");
      const current = await requestOf(store.get(name));
      if (current !== undefined) throw new LedgerExistsError();
      await requestOf(store.put("", name));
      await committed(tx);
    }),
    withLock: (name, fn) => locked(name, () => fn(io(name)))
  };
};
