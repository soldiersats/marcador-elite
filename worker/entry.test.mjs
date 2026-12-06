import test from "node:test";
import assert from "node:assert/strict";
import { seasonCodesForKickoff } from "./entry.mjs";

test("EXACTUS selects the three completed seasons plus the target season", () => {
  assert.deepEqual(seasonCodesForKickoff("2026-12-06T15:00:00Z"), ["2324", "2425", "2526", "2627"]);
  assert.deepEqual(seasonCodesForKickoff("2025-03-01T15:00:00Z"), ["2122", "2223", "2324", "2425"]);
});

test("EXACTUS rejects invalid kickoff dates when deriving seasons", () => {
  assert.throws(() => seasonCodesForKickoff("not-a-date"), TypeError);
});
