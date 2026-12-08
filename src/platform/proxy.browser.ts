/**
 * Browser side of `#proxy`. Browsers cannot detect a Proxy, so callers there
 * must only pass data they parsed or built themselves.
 */
export const isProxy = (_value: object): boolean => false;
