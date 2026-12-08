const tails = new Map<string, Promise<void>>();

const queue = async <T>(key: string, fn: () => Promise<T>): Promise<T> => {
  const previous = tails.get(key) ?? Promise.resolve();
  const result = previous.then(fn);
  const tail = result.then(() => undefined, () => undefined);
  tails.set(key, tail);
  return result.finally(() => {
    if (tails.get(key) === tail) tails.delete(key);
  });
};

type LockManager = { request<T>(name: string, callback: () => Promise<T>): Promise<T> };

export const webLocksAvailable = (): boolean =>
  Boolean((globalThis.navigator as { locks?: LockManager } | undefined)?.locks);

/** Web Locks across tabs, plus an in-page queue for the same document. */
export const withWebLock = <T>(name: string, fn: () => Promise<T>): Promise<T> => {
  const locks = (globalThis.navigator as { locks?: LockManager } | undefined)?.locks;
  const run = (): Promise<T> => queue(name, fn);
  return locks ? locks.request(`mneme:${name}`, run) : run();
};
