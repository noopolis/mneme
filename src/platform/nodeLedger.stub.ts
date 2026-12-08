/** Browser stand-in for `#node-ledger`. Path homes are a Node concern. */
export const nodeLedgerUnavailable = (): never => {
  throw new Error("Mneme node ledger is not available in the browser");
};
