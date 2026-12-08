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
