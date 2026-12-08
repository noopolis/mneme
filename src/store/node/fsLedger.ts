import { mkdir, open, readFile } from "node:fs/promises";
import path from "node:path";

import { bindNodeLedger, type LedgerBackend, type LedgerFile } from "../ledger.js";

const tails = new Map<string, Promise<void>>();

const queueLock = async <T>(key: string, fn: () => Promise<T>): Promise<T> => {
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

const isMissing = (error: unknown): boolean =>
  Boolean(error && typeof error === "object" && "code" in error && error.code === "ENOENT");

const writeFile = async (file: string, payload: string, flag: "a" | "w" | "wx"): Promise<void> => {
  await mkdir(path.dirname(file), { recursive: true });
  const handle = await open(file, flag);
  try {
    if (flag !== "wx") {
      await handle.writeFile(payload, "utf8");
      await handle.sync();
    }
  } finally {
    await handle.close();
  }
};

/** Node fs ledger rooted at a runtime home. Names are relative paths. */
export const createNodeFsLedger = (runtimeHomePath: string): LedgerBackend => {
  const root = path.resolve(runtimeHomePath);
  const fileOf = (name: string): string => path.resolve(root, name);
  const io = (file: string): LedgerFile => ({
    readText: async () => {
      try {
        return await readFile(file, "utf8");
      } catch (error) {
        if (isMissing(error)) {
          return "";
        }
        throw error;
      }
    },
    appendLines: async (text: string) => {
      if (text.length === 0) {
        return;
      }
      await writeFile(file, text, "a");
    },
    truncate: async () => {
      await writeFile(file, "", "w");
    }
  });

  return {
    key: (name: string) => fileOf(name),
    readText: (name: string) => queueLock(fileOf(name), () => io(fileOf(name)).readText()),
    appendLines: (name: string, text: string) => queueLock(fileOf(name), () => io(fileOf(name)).appendLines(text)),
    truncate: (name: string) => queueLock(fileOf(name), () => io(fileOf(name)).truncate()),
    createExclusive: (name: string) => queueLock(fileOf(name), async () => {
      try {
        await writeFile(fileOf(name), "", "wx");
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "EEXIST") {
          throw error;
        }
        throw error;
      }
    }),
    withLock: (name, fn) => queueLock(fileOf(name), () => fn(io(fileOf(name))))
  };
};

bindNodeLedger(createNodeFsLedger);
