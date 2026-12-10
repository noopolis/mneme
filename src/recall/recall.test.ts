import assert from "node:assert/strict";
import test from "node:test";

import { buildWakePacketText } from "./recall.js";

test("the wake packet keeps audit hints out of the prompt", () => {
  const principal = { agentId: "crema-12", scope: "pair", qualifier: "#counter" } as never;
  const text = buildWakePacketText({ networkId: "global", roomId: "counter" }, "## Wake\nid: w5\n\nhello",
    { principal, sections: [], rawHint: "shuffled recall mode: 2 decoy candidate(s) injected" });
  assert.doesNotMatch(text, /Hints:|decoy|Missing active data/u);
  assert.equal(text.split("Wake event:").length - 1, 1);
  assert.match(text, /## Wake\nid: w5/u);
});
