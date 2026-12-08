import type { MemoryEvent, MemoryEventType, MemoryPrincipalRef } from "../contract/index.js";
import { rankEventsByEmbedding, type MemoryIndexEmbeddingQuery } from "./embeddingSearch.js";
import { normalizeIndexScope, searchableText, splitQueryTokens, uniqueSorted } from "./indexText.js";

export interface MemoryIndexQuery {
  allowedScopes?: string[];
  query?: string;
  tags?: string[];
  entities?: string[];
  types?: MemoryEventType[];
  principalAgentId?: string;
  principalScope?: MemoryPrincipalRef["scope"];
  principalQualifier?: string;
  limit?: number;
  offset?: number;
}

export interface MemoryIndexSearchResult {
  event: MemoryEvent;
  score: number;
}

export interface MemoryIndex {
  rebuildFromEvents(events: MemoryEvent[]): Promise<void>;
  query(query: MemoryIndexQuery): Promise<MemoryIndexSearchResult[]>;
  queryByEmbedding(query: MemoryIndexEmbeddingQuery): Promise<MemoryIndexSearchResult[]>;
}

const page = (input: { limit?: number; offset?: number }): { limit: number; offset: number } => {
  const limit = input.limit ?? 100;
  const offset = input.offset ?? 0;
  return {
    limit: Number.isFinite(limit) && limit > 0 ? limit : 100,
    offset: Number.isFinite(offset) && offset >= 0 ? offset : 0
  };
};

const hasEvery = (wanted: string[], have: readonly string[]): boolean => {
  const present = new Set(uniqueSorted(have));
  return wanted.every((value) => present.has(value));
};

/**
 * In-memory query engine with the same ranking as SQLite `LIKE` (FTS off):
 * every token must occur, score is how many do, then newest, then scope, id, checksum.
 */
export class InMemoryMemoryIndex implements MemoryIndex {
  private events: MemoryEvent[] = [];

  async rebuildFromEvents(events: MemoryEvent[]): Promise<void> {
    this.events = [...events];
  }

  async query(input: MemoryIndexQuery): Promise<MemoryIndexSearchResult[]> {
    const allowedScopes = uniqueSorted((input.allowedScopes ?? []).map((scope) => normalizeIndexScope(scope)).filter(Boolean));
    const types = uniqueSorted(input.types ?? []);
    const tags = uniqueSorted(input.tags ?? []);
    const entities = uniqueSorted(input.entities ?? []);
    const tokens = splitQueryTokens(input.query ?? "");
    const hits: MemoryIndexSearchResult[] = [];

    for (const event of this.events) {
      if (allowedScopes.length > 0 && !allowedScopes.includes(normalizeIndexScope(event.scope))) continue;
      if (types.length > 0 && !types.includes(event.type)) continue;
      if (input.principalAgentId && event.principal.agentId !== input.principalAgentId) continue;
      if (input.principalScope && event.principal.scope !== input.principalScope) continue;
      if (input.principalQualifier && event.principal.qualifier !== input.principalQualifier) continue;
      if (tags.length > 0 && !hasEvery(tags, event.tags ?? [])) continue;
      if (entities.length > 0 && !hasEvery(entities, event.entities ?? [])) continue;
      const text = searchableText(event);
      if (tokens.length > 0 && !tokens.every((token) => text.includes(token))) continue;
      hits.push({ event, score: tokens.length === 0 ? 0 : tokens.length });
    }

    hits.sort((left, right) => {
      const scoreDelta = right.score - left.score;
      if (scoreDelta !== 0) return scoreDelta;
      const created = right.event.createdAt < left.event.createdAt ? -1 : right.event.createdAt > left.event.createdAt ? 1 : 0;
      if (created !== 0) return created;
      const scopeDelta = (left.event.scope < right.event.scope ? -1 : left.event.scope > right.event.scope ? 1 : 0);
      if (scopeDelta !== 0) return scopeDelta;
      const idDelta = (left.event.id < right.event.id ? -1 : left.event.id > right.event.id ? 1 : 0);
      return idDelta !== 0 ? idDelta : (left.event.checksum < right.event.checksum ? -1 : left.event.checksum > right.event.checksum ? 1 : 0);
    });

    const window = page(input);
    return hits.slice(window.offset, window.offset + window.limit);
  }

  async queryByEmbedding(input: MemoryIndexEmbeddingQuery): Promise<MemoryIndexSearchResult[]> {
    const candidateLimit = Number.isFinite(input.limit ?? Number.NaN) && (input.limit ?? 0) > 0
      ? Math.max(1, Math.floor(input.limit as number))
      : 100;
    const lexical = await this.query({
      allowedScopes: input.allowedScopes,
      tags: input.tags,
      entities: input.entities,
      types: input.types,
      principalAgentId: input.principalAgentId,
      principalScope: input.principalScope,
      principalQualifier: input.principalQualifier,
      limit: Math.max(candidateLimit * 5, 120)
    });
    const scored = await rankEventsByEmbedding(lexical.map((entry) => entry.event), input.queryVector, input.embeddingProvider);
    const start = Number.isFinite(input.offset ?? Number.NaN) && (input.offset ?? 0) > 0 ? Math.floor(input.offset as number) : 0;
    const effective = Math.max(1, Number.isFinite(input.limit ?? Number.NaN) && (input.limit ?? 0) > 0 ? Math.floor(input.limit as number) : 100);
    return scored.sort((left, right) => {
      const scoreDelta = right.score - left.score;
      if (scoreDelta !== 0) return scoreDelta;
      const timeDelta = Date.parse(right.event.createdAt) - Date.parse(left.event.createdAt);
      if (timeDelta !== 0) return timeDelta;
      const scopeDelta = (left.event.scope < right.event.scope ? -1 : left.event.scope > right.event.scope ? 1 : 0);
      if (scopeDelta !== 0) return scopeDelta;
      const idDelta = (left.event.id < right.event.id ? -1 : left.event.id > right.event.id ? 1 : 0);
      return idDelta !== 0 ? idDelta : (left.event.checksum < right.event.checksum ? -1 : left.event.checksum > right.event.checksum ? 1 : 0);
    }).slice(start, start + effective);
  }
}

export const createInMemoryIndex = (): InMemoryMemoryIndex => new InMemoryMemoryIndex();
