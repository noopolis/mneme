/**
 * Append-only byte ledgers. JSONL files stay the source of truth; an index
 * built from them can always be thrown away and rebuilt.
 */
export interface LedgerFile {
  readText(): Promise<string>;
  appendLines(text: string): Promise<void>;
  truncate(): Promise<void>;
}

export interface LedgerBackend {
  /** Stable identity for this file, shared by every backend opened on it. */
  key(name: string): string;
  readText(name: string): Promise<string>;
  appendLines(name: string, text: string): Promise<void>;
  truncate(name: string): Promise<void>;
  /** Create an empty marker. Rejects with `code: "EEXIST"` when it is already there. */
  createExclusive(name: string): Promise<void>;
  /**
   * Run `fn` with exclusive access to `name`. The file handle it receives
   * does not take the lock again.
   */
  withLock<T>(name: string, fn: (file: LedgerFile) => Promise<T>): Promise<T>;
}

export class LedgerExistsError extends Error {
  readonly code = "EEXIST";

  constructor() {
    super("ledger marker exists");
    this.name = "LedgerExistsError";
  }
}

type LedgerFactory = (home: string) => LedgerBackend;

let nodeLedgerFactory: LedgerFactory | undefined;

/** Called by the Node fs adapter when it loads. Browser bundles never call it. */
export const bindNodeLedger = (factory: LedgerFactory): void => {
  nodeLedgerFactory = factory;
};

export const ledgerFromHome = (home: string): LedgerBackend => {
  if (!nodeLedgerFactory) {
    throw new Error("Mneme node ledger is not loaded");
  }
  return nodeLedgerFactory(home);
};

const queueLock = async <T>(tails: Map<string, Promise<void>>, key: string, fn: () => Promise<T>): Promise<T> => {
  const previous = tails.get(key) ?? Promise.resolve();
  const result = previous.then(fn);
  const tail = result.then(() => undefined, () => undefined);
  tails.set(key, tail);
  return result.finally(() => {
    if (tails.get(key) === tail) {
      tails.delete(key);
    }
  });
};

export interface MemoryLedgerOptions {
  /** Prefix joined in front of every relative name. */
  prefix?: string;
  keyPrefix?: string;
}

let memoryLedgerSerial = 0;

/** Process-local ledger. Each call is one isolated bank. */
export const createMemoryLedger = (options: MemoryLedgerOptions = {}): LedgerBackend => {
  const files = new Map<string, string>();
  const tails = new Map<string, Promise<void>>();
  const prefix = options.prefix ? `${options.prefix.replace(/\/$/u, "")}/` : "";
  const keyPrefix = options.keyPrefix ?? `memory-${memoryLedgerSerial += 1}`;
  const qualify = (name: string): string => `${prefix}${name}`;

  const io = (name: string): LedgerFile => ({
    readText: async () => files.get(name) ?? "",
    appendLines: async (text: string) => {
      if (text.length === 0) {
        return;
      }
      files.set(name, `${files.get(name) ?? ""}${text}`);
    },
    truncate: async () => {
      files.set(name, "");
    }
  });

  const locked = <T>(name: string, fn: () => Promise<T>): Promise<T> => queueLock(tails, qualify(name), fn);

  return {
    key: (name: string) => `${keyPrefix}:${qualify(name)}`,
    readText: (name: string) => locked(name, () => io(qualify(name)).readText()),
    appendLines: (name: string, text: string) => locked(name, () => io(qualify(name)).appendLines(text)),
    truncate: (name: string) => locked(name, () => io(qualify(name)).truncate()),
    createExclusive: (name: string) => locked(name, async () => {
      const qualified = qualify(name);
      if (files.has(qualified)) {
        throw new LedgerExistsError();
      }
      files.set(qualified, "");
    }),
    withLock: (name, fn) => locked(name, () => fn(io(qualify(name))))
  };
};
