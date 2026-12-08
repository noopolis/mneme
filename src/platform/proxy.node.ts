import { types } from "node:util";

/** Node side of `#proxy`. */
export const isProxy = (value: object): boolean => types.isProxy(value);
