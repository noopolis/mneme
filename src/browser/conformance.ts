import type { LedgerBackend } from "../store/core.js";

/** Shared ledger checks. Returns a list of failures so Node and Chrome can both run it. */
export const exerciseLedger = async (ledger: LedgerBackend): Promise<string[]> => {
  const failures: string[] = [];
  const check = (ok: boolean, message: string): void => {
    if (!ok) failures.push(message);
  };
  const name = `memory/events-${globalThis.crypto.randomUUID()}.jsonl`;
  check((await ledger.readText(name)) === "", "missing file reads as empty");
  await ledger.appendLines(name, "one\n");
  await ledger.appendLines(name, "two\n");
  check((await ledger.readText(name)) === "one\ntwo\n", "append keeps both lines");
  await Promise.all(Array.from({ length: 20 }, (_unused, index) => ledger.appendLines(name, `n${index}\n`)));
  const lines = (await ledger.readText(name)).trim().split("\n");
  check(lines.length === 22, "concurrent appends do not drop lines");
  let counter = 0;
  await Promise.all(Array.from({ length: 8 }, () => ledger.withLock(name, async () => {
    const current = counter;
    await new Promise((resolve) => setTimeout(resolve, 1));
    counter = current + 1;
  })));
  check(counter === 8, "withLock is exclusive");
  await ledger.truncate(name);
  check((await ledger.readText(name)) === "", "truncate clears the file");
  const marker = `${name}.marker`;
  await ledger.createExclusive(marker);
  try {
    await ledger.createExclusive(marker);
    check(false, "createExclusive should reject a second time");
  } catch (error) {
    check(Boolean(error && typeof error === "object" && "code" in error && error.code === "EEXIST"), "second marker is EEXIST");
  }
  return failures;
};
