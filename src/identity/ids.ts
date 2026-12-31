import { sha256Hex } from "#hash";
import { randomUuid } from "../platform/index.js";

import type {
  MemoryEvent,
  MemoryPrincipalRef,
  MemoryEventInput
} from "../contract/index.js";

export const canonicalPrincipalKey = (principal: MemoryPrincipalRef): string => {
  const parts = [`agent:${principal.agentId}`, `scope:${principal.scope}`];
  if (principal.qualifier) {
    parts.push(`qualifier:${principal.qualifier}`);
  }
  return parts.join("/");
};

export const canonicalScopeKey = (scope?: string): string => scope?.trim().toLowerCase() ?? "";

export const pairScopeId = (left: string, right: string): string => {
  const sorted = [left, right].map((value) => value.trim()).sort();
  return `${sorted[0]}::${sorted[1]}`;
};

/**
 * Authority runtime id of one memory bank. The caller passes a canonical name
 * for its storage: Node a resolved path, a browser its own namespace string.
 */
export const memoryRuntimeId = (namespace: string): string => `runtime:${sha256Hex(namespace)}`;

export const makeEventId = (): string => `evt_${randomUuid()}`;

/** Event ids and the causal id after "Wake request", also when a text was cut in the middle of one. */
const LEDGER_IDS = /\bevt_[0-9a-f-]+(?![a-z0-9_])|(?<=\bwake request )[a-z]+:\S+/giu;

/** Text for word matching. A random id must never match a word; the record itself keeps its ids. */
export const withoutLedgerIds = (text: string): string => text.replace(LEDGER_IDS, "");

export const makeChecksum = (event: MemoryEventInput | MemoryEvent): string => {
  const content = JSON.stringify(event);
  return sha256Hex(content);
};

export const memoryScopeId = (principal: MemoryPrincipalRef): string =>
  canonicalPrincipalKey(principal);

export const sanitizePrincipalQualifier = (value?: string): string | undefined => {
  if (!value) {
    return value;
  }
  return value.trim().toLowerCase();
};
