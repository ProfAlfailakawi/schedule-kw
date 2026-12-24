/* قائمةُ نسخ القسم: القراءةُ الثقيلة مرة، والجديدُ يظهر فوراً، والاختلافُ يعيد القراءة كاملة. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { clearVersionLists, readVersionList } from "../src/db/versionListCache";
import { VERIFIED_TTL_MS } from "../src/db/referenceCache";
import { inIdOrder } from "../src/db/repository";

let now = 1_000_000;
Date.now = () => now;
const at = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 1000).toISOString();
const row = (n: number, id = `v${n}`): any => ({ id, createdAt: at(n), label: "نسخة", rows: [] });
let stored: any[] = [row(1), row(2), row(3)], heavy = 0, delta = 0, broken = false;
const source = {
  all: async () => { heavy++; const seen = [...stored]; await new Promise(done => setImmediate(done)); return seen.map(item => ({ ...item })); },
  since: async (after: string) => { if (broken) throw new Error("no index"); const rows = stored.filter(item => item.createdAt > after); delta += rows.length; return rows; },
  count: async () => stored.length,
};
const ids = async (scope = "6:7:107") => (await readVersionList(scope, source)).map(item => item.id).sort().join();

(async () => {
  assert.deepEqual(await Promise.all([ids(), ids(), ids()]), Array(3).fill("v1,v2,v3"));
  assert.equal(heavy, 1, "concurrent callers share one heavy read");
  now += 60_000;
  await ids();
  assert.equal(heavy, 1, "nothing new: no heavy read");

  stored.push(row(4));
  assert.equal(await ids(), "v1,v2,v3,v4", "a version written by any instance is listed at once");
  assert.deepEqual([heavy, delta], [1, 1], "and only that one is read");

  stored.push(row(4, "same-instant"));
  assert.equal(await ids(), "same-instant,v1,v2,v3,v4", "one the time filter cannot see is caught by the count");
  assert.equal(heavy, 2);
  stored = stored.filter(item => item.id !== "v2");
  assert.equal(await ids(), "same-instant,v1,v3,v4", "a deleted version disappears");
  assert.equal(heavy, 3);

  (await readVersionList("6:7:107", source))[0].label = "عُدّل";
  assert.ok((await readVersionList("6:7:107", source)).every(item => item.label === "نسخة"), "callers get copies");

  /* من انضمّ إلى قراءةٍ بدأت قبل كتابته يرى كتابته. */
  clearVersionLists();
  const early = ids();
  stored.push(row(9));
  assert.equal(await ids(), "same-instant,v1,v3,v4,v9", "joining an older read still shows my own write");
  await early;

  broken = true;
  const before = heavy;
  assert.equal(await ids(), "same-instant,v1,v3,v4,v9");
  assert.equal(heavy, before + 1, "unverifiable: read in full, as before this cache");
  broken = false;

  now += VERIFIED_TTL_MS;
  await ids();
  assert.equal(heavy, before + 2, "the safety TTL applies");
  clearVersionLists();
  await ids();
  assert.equal(heavy, before + 3, "a restore drops the lists");

  assert.deepEqual(inIdOrder([{ k: 10 }, { k: 2 }, {}, { k: 7 }] as { k?: number }[], "k"), [{ k: 2 }, { k: 7 }, { k: 10 }], "database order kept in Node");
  const repo = fs.readFileSync("src/db/repository.ts", "utf8");
  assert.ok(!/collection\("(courses|sections)"\)\.orderBy\(/.test(repo), "no whole-catalogue read through an index");
  assert.ok(/invalidateScheduleRelationCache\(\);\s+clearVersionLists\(\);/.test(repo), "restore and import clear the version lists");
  const list = repo.slice(repo.indexOf("  getScheduleVersions: async ("), repo.indexOf("  getScheduleVersionsWithRows: async ("));
  assert.ok(list.indexOf("demoSandboxContext.getStore()") < list.indexOf("readVersionList("), "the demo sandbox never reaches the shared lists");
  console.log("version-list-cache: passed");
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
