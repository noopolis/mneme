import { DatabaseSync } from "node:sqlite";

import type { MemoryEvent } from "../contract/index.js";
import { normalizeIndexScope, splitQueryTokens, uniqueSorted } from "./indexText.js";
import type { MemoryIndexQuery, MemoryIndexSearchResult } from "./memoryIndex.js";

interface RawIndexRow {
  event_json: string;
  score: number;
}

const escapeLikeTerm = (value: string): string =>
  value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");

const placeholders = (count: number): string => new Array(count).fill("?").join(", ");

const tableExists = (db: DatabaseSync, tableName: string): boolean => {
  const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(tableName) as
    | { name: string | null }
    | undefined;
  return Boolean(row?.name);
};

export const queryMemoryRows = (
  db: DatabaseSync,
  useFts: boolean,
  input: MemoryIndexQuery
): MemoryIndexSearchResult[] => {
  const where: string[] = [];
  const whereParams: string[] = [];
  const scoreParams: string[] = [];
  const allowedScopes = uniqueSorted((input.allowedScopes ?? []).map((scope) => normalizeIndexScope(scope)).filter(Boolean));
  if (allowedScopes.length > 0) {
    where.push(`e.scope IN (${placeholders(allowedScopes.length)})`);
    whereParams.push(...allowedScopes);
  }
  const types = uniqueSorted(input.types ?? []);
  if (types.length > 0) {
    where.push(`e.type IN (${placeholders(types.length)})`);
    whereParams.push(...types);
  }
  if (input.principalAgentId) {
    where.push("e.principal_agent_id = ?");
    whereParams.push(input.principalAgentId);
  }
  if (input.principalScope) {
    where.push("e.principal_scope = ?");
    whereParams.push(input.principalScope);
  }
  if (input.principalQualifier) {
    where.push("e.principal_qualifier = ?");
    whereParams.push(input.principalQualifier);
  }
  const tags = uniqueSorted(input.tags ?? []);
  if (tags.length > 0) {
    where.push(`
      e.event_id IN (
        SELECT event_id FROM memory_event_tags
        WHERE tag IN (${placeholders(tags.length)})
        GROUP BY event_id
        HAVING COUNT(DISTINCT tag) = ${tags.length}
      )
    `);
    whereParams.push(...tags);
  }
  const entities = uniqueSorted(input.entities ?? []);
  if (entities.length > 0) {
    where.push(`
      e.event_id IN (
        SELECT event_id FROM memory_event_entities
        WHERE entity IN (${placeholders(entities.length)})
        GROUP BY event_id
        HAVING COUNT(DISTINCT entity) = ${entities.length}
      )
    `);
    whereParams.push(...entities);
  }
  const queryTokens = splitQueryTokens(input.query ?? "");
  let searchScore = "0";
  if (queryTokens.length > 0) {
    if (useFts && tableExists(db, "memory_events_fts")) {
      where.push("e.event_id IN (SELECT event_id FROM memory_events_fts WHERE memory_events_fts MATCH ?)");
      whereParams.push(queryTokens.map((token) => `${token}*`).join(" "));
      searchScore = "1.0";
    } else {
      const scoreParts: string[] = [];
      for (const token of queryTokens) {
        const like = `%${escapeLikeTerm(token)}%`;
        where.push("LOWER(e.searchable_text) LIKE ? ESCAPE '\\'");
        whereParams.push(like);
        scoreParts.push("CASE WHEN LOWER(e.searchable_text) LIKE ? ESCAPE '\\' THEN 1 ELSE 0 END");
        scoreParams.push(like);
      }
      searchScore = `(${scoreParts.join(" + ")})`;
    }
  }
  const clause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const limit = input.limit ?? 100;
  const safeLimit = Number.isFinite(limit) && limit > 0 ? limit : 100;
  const offset = input.offset ?? 0;
  const safeOffset = Number.isFinite(offset) && offset >= 0 ? offset : 0;
  const statement = db.prepare(`
    SELECT e.event_json AS event_json, ${searchScore} AS score
    FROM memory_events e
    ${clause}
    GROUP BY e.event_id
    ORDER BY score DESC, e.created_at DESC, json_extract(e.event_json, '$.seq') DESC, e.scope ASC, e.event_id ASC, e.checksum ASC
    LIMIT ${safeLimit}
    OFFSET ${safeOffset}
  `);
  const rows = statement.all(...scoreParams, ...whereParams) as unknown as RawIndexRow[];
  return rows.map((row) => ({
    event: JSON.parse(row.event_json) as MemoryEvent,
    score: Number(row.score)
  }));
};
