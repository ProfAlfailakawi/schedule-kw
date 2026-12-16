/* رقمُ النسخة: لا يُعاد قراءةُ ما لم يتغيّر، ويُعاد ما تغيّر. */
import assert from "node:assert/strict";
import { cachedReference, cachedSchedules, clearReferenceCacheQuietly, clearScheduleCacheQuietly, invalidateReference,
  setCacheVersionCheck, VERIFIED_TTL_MS, VERSION_CHECK_INTERVAL_MS } from "../src/db/referenceCache";

let now = 1_000_000;
Date.now = () => now;
let reads = 0, checks = 0, foreign: "" | "rows" | "catalog" = "", ok = true;
const load = async () => ++reads;

(async () => {
  setCacheVersionCheck(async () => {
    checks++;
    if (!ok) throw new Error("beacon unreadable");
    if (foreign === "rows") clearScheduleCacheQuietly();
    if (foreign === "catalog") clearReferenceCacheQuietly();
    foreign = "";
    return true;
  });
  await cachedReference("terms", load); await cachedSchedules("t1", load);
  assert.equal(reads, 2);
  now += 20 * 60_000;
  await cachedReference("terms", load); await cachedSchedules("t1", load);
  assert.equal(reads, 2, "unchanged version: nothing is read again after 20 minutes");

  foreign = "rows"; now += VERSION_CHECK_INTERVAL_MS;
  await cachedSchedules("t1", load); await cachedReference("terms", load);
  assert.equal(reads, 3, "another instance wrote rows: rows only");

  foreign = "catalog"; now += VERSION_CHECK_INTERVAL_MS;
  await cachedReference("terms", load); await cachedSchedules("t1", load);
  assert.equal(reads, 5, "another instance wrote a catalogue");

  const before = checks;
  await cachedReference("terms", load); await cachedReference("terms", load);
  assert.equal(checks, before, "the version is asked at most once per interval");

  invalidateReference("terms");
  await cachedReference("terms", load);
  assert.equal(reads, 6, "our own write is seen at once");

  now += VERIFIED_TTL_MS;
  await cachedReference("terms", load);
  assert.equal(reads, 7, "the safety TTL still applies");

  ok = false; now += 6 * 60_000;
  await cachedReference("terms", load);
  assert.equal(reads, 8, "unverifiable version: the five-minute TTL rules again");

  console.log("version-gated-cache: passed");
})().catch(error => { console.error(error); process.exit(1); });
