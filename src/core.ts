/**
 * The browser-safe core: everything reachable from here runs without Node.
 * `core.bundle.test.ts`, `tsconfig.core.json` and `npm run check:deps` enforce it.
 */
export * from "./contract/index.js";
export * from "./identity/index.js";
export * from "./policy/core.js";
export * from "./recall/index.js";
export * from "./store/core.js";
export * from "./kernel/core.js";
export * from "./mcp/core.js";
