import type { MemoryEvent } from "../contract/index.js";
import { canonicalScopeKey } from "../identity/index.js";

export const normalizeIndexScope = (scope?: string): string => canonicalScopeKey(scope);

export const uniqueSorted = (values: readonly string[]): string[] =>
  [...new Set(values.map((value) => value.trim().toLowerCase()).filter(Boolean))].sort();

export const splitQueryTokens = (query: string): string[] =>
  uniqueSorted(query.split(/[^a-z0-9]+/u).filter((value) => value.length >= 2));

/** Same document the SQLite `LIKE` fallback matches, already lowercased. */
export const searchableText = (event: MemoryEvent): string => JSON.stringify({
  id: event.id,
  type: event.type,
  scope: normalizeIndexScope(event.scope),
  principal: event.principal,
  visibility: event.visibility,
  sensitivity: event.sensitivity,
  source: event.source,
  tags: uniqueSorted(event.tags ?? []),
  entities: uniqueSorted(event.entities ?? []),
  content: event.content
}).toLowerCase();
