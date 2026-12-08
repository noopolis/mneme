/**
 * Architecture gates, run by `npm run check:deps`. Imports resolve the way a
 * browser build sees them, so `#hash` and `#proxy` land on their browser files.
 * Type-only imports count too: they are part of the dependency shape.
 */
const { builtinModules } = require("node:module");

const BARREL = "^src/[^/]+/(index|core|internal)\\.ts$";
const TEST = "\\.test\\.ts$";
// The entry points that promise to run without Node.
const CORE = "^src/(core|policy/core)\\.ts$";
const BROWSER_ENTRY = "^src/browser/index\\.ts$";
// Packages the browser-safe core may use. Anything else is assumed Node-only.
const PURE_PACKAGES = "node_modules/(@noble/hashes|zod)/";
// Reachability rules only match on paths, so name the built-ins.
const NODE_BUILTIN = `^(node:.+|(${builtinModules.join("|")}))$`;

module.exports = {
  forbidden: [
    {
      name: "core-no-node-builtins",
      comment: "src/core.ts and everything it reaches must run without Node.",
      severity: "error",
      from: { path: CORE },
      to: { path: NODE_BUILTIN, reachable: true }
    },
    {
      name: "core-only-pure-packages",
      comment: "src/core.ts may reach only browser-safe packages (no better-sqlite3, no MCP SDK).",
      severity: "error",
      from: { path: CORE },
      to: { path: "node_modules/", pathNot: PURE_PACKAGES, reachable: true }
    },
    {
      name: "browser-no-node-builtins",
      comment: "Browser adapters and the browser entry never import node:*.",
      severity: "error",
      from: { path: "^src/browser/index\\.ts$" },
      to: { path: NODE_BUILTIN, reachable: true }
    },
    {
      name: "node-adapter-not-in-browser-bundle",
      comment: "Node fs and SQLite adapters never reach the browser or core bundles.",
      severity: "error",
      from: { path: `${CORE}|${BROWSER_ENTRY}` },
      to: { path: "^src/store/node/", reachable: true }
    },
    {
      name: "node-adapter-not-browser",
      comment: "Node adapters never import the browser adapters.",
      severity: "error",
      from: { path: "^src/store/node/", pathNot: TEST },
      to: { path: "^src/store/browser/", reachable: true }
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true }
    },
    {
      name: "no-deep-cross-folder-import",
      comment: "Import another folder through its barrel (index.ts, core.ts or internal.ts) or a # import.",
      severity: "error",
      from: { path: "^src/([^/]+)/", pathNot: TEST },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", BARREL], dependencyTypesNot: ["aliased-subpath-import"] }
    },
    {
      name: "no-deep-import-from-entry",
      comment: "The package entry files import folders through their barrels.",
      severity: "error",
      from: { path: "^src/[^/]+\\.ts$", pathNot: TEST },
      to: { path: "^src/[^/]+/", pathNot: BARREL }
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      from: {},
      to: { couldNotResolve: true }
    }
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["mneme-source", "browser", "import", "types", "default"],
      extensions: [".ts", ".js", ".d.ts"]
    }
  }
};
