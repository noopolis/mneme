/** Browser-safe kernel. Node's `createMemoryKernel` adds the SQLite index. */
export { JsonlMemoryKernel, type MemoryKernelConfig } from "./kernelCore.js";
export { hashArgumentsForEvidence } from "./support.js";
