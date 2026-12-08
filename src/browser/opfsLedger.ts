import { LedgerExistsError, type LedgerBackend, type LedgerFile } from "../store/core.js";
import { withWebLock } from "./webLock.js";

interface FileHandle {
  getFile(): Promise<{ text(): Promise<string>; size: number }>;
  createWritable(options?: { keepExistingData?: boolean }): Promise<{
    write(data: string): Promise<void>;
    seek(position: number): Promise<void>;
    close(): Promise<void>;
  }>;
}

interface DirectoryHandle {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandle>;
}

const storageRoot = async (): Promise<DirectoryHandle> => {
  const storage = (globalThis.navigator as { storage?: { getDirectory(): Promise<DirectoryHandle> } } | undefined)?.storage;
  if (!storage) throw new Error("OPFS is not available");
  return storage.getDirectory();
};

const partsOf = (name: string): string[] => name.split("/").filter(Boolean);

const walk = async (name: string, create: boolean): Promise<FileHandle> => {
  const parts = partsOf(name);
  if (parts.length === 0) throw new Error("ledger name is empty");
  let dir = await storageRoot();
  for (const part of parts.slice(0, -1)) {
    dir = await dir.getDirectoryHandle(part, { create });
  }
  return dir.getFileHandle(parts[parts.length - 1]!, { create });
};

const missing = (error: unknown): boolean =>
  Boolean(error && typeof error === "object" && "name" in error && error.name === "NotFoundError");

const readHandle = async (name: string): Promise<string> => {
  try {
    const handle = await walk(name, false);
    return (await handle.getFile()).text();
  } catch (error) {
    if (missing(error)) return "";
    throw error;
  }
};

const fileIo = (name: string): LedgerFile => ({
  readText: () => readHandle(name),
  appendLines: async (text: string) => {
    if (text.length === 0) return;
    const handle = await walk(name, true);
    const size = (await handle.getFile()).size;
    const writable = await handle.createWritable({ keepExistingData: true });
    await writable.seek(size);
    await writable.write(text);
    await writable.close();
  },
  truncate: async () => {
    const handle = await walk(name, true);
    const writable = await handle.createWritable();
    await writable.write("");
    await writable.close();
  }
});

/** OPFS JSONL ledger. `prefix` keeps one agent bank inside the origin's storage. */
export const createOpfsLedger = (prefix = ""): LedgerBackend => {
  const qualify = (name: string): string => prefix ? `${prefix.replace(/\/$/u, "")}/${name}` : name;
  const locked = <T>(name: string, fn: () => Promise<T>): Promise<T> => withWebLock(qualify(name), fn);
  return {
    key: (name: string) => `opfs:${qualify(name)}`,
    readText: (name: string) => locked(name, () => fileIo(qualify(name)).readText()),
    appendLines: (name: string, text: string) => locked(name, () => fileIo(qualify(name)).appendLines(text)),
    truncate: (name: string) => locked(name, () => fileIo(qualify(name)).truncate()),
    createExclusive: (name: string) => locked(name, async () => {
      const qualified = qualify(name);
      if ((await readHandle(qualified)).length > 0 || await exists(qualified)) throw new LedgerExistsError();
      await fileIo(qualified).truncate();
    }),
    withLock: (name, fn) => locked(name, () => fn(fileIo(qualify(name))))
  };
};

const exists = async (name: string): Promise<boolean> => {
  try {
    await walk(name, false);
    return true;
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
};
