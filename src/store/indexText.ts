import type { MemoryEvent } from "../contract/index.js";
import { canonicalScopeKey, withoutLedgerIds } from "../identity/index.js";

export const normalizeIndexScope = (scope?: string): string => canonicalScopeKey(scope);

export const uniqueSorted = (values: readonly string[]): string[] =>
  [...new Set(values.map((value) => value.trim().toLowerCase()).filter(Boolean))].sort();

export const splitQueryTokens = (query: string): string[] =>
  uniqueSorted(query.split(/[^a-z0-9]+/u).filter((value) => value.length >= 2));

/** Same document the SQLite `LIKE` fallback matches, already lowercased. It holds no random id. */
export const searchableText = (event: MemoryEvent): string => JSON.stringify({
  type: event.type,
  scope: normalizeIndexScope(event.scope),
  principal: event.principal,
  visibility: event.visibility,
  sensitivity: event.sensitivity,
  source: event.source,
  tags: uniqueSorted(event.tags ?? []),
  entities: uniqueSorted(event.entities ?? []),
  content: event.content
}, (_key, value: unknown) => typeof value === "string" ? withoutLedgerIds(value) : value).toLowerCase();
