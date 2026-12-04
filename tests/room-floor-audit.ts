/**
 * ── قارئ الدور المشترك (src/utils/roomFloor.ts) ──────────────────────────────
 *
 *  F1  G أرضي، وF + خانة الدور + رقم القاعة (F16 الأول، F26 الثاني، F3x الثالث).
 *  F2  S القديم للدور الثاني (قائمٌ في سجل المواقع)، والسرداب B، والمئات، والشرطة.
 *  F3  ما لا يُقرأ «مرافق أخرى»، ولا يُخمَّن دور T غير الموجود في السجل.
 *  F4  القارئان القديمان (صفحة القاعة ونبض القاعات) صارا قارئاً واحداً.
 *  F5  التسمية: «مبنى 8 · الدور الثاني · F26»، والمختصرة «م8 · F26».
 */
import fs from "fs";
import { compactBuildingLabel, parseRoomFloor, roomPlaceCompact, roomPlaceLabel } from "../src/utils/roomFloor";
import { roomFloor } from "../src/utils/roomDoor";
import { floorOf } from "../src/utils/hallPulse";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra) : ""); }
};
const rank = (code: string) => parseRoomFloor(code).rank;

const cases: Array<[string, number]> = [
  ["G09", 0], ["G55B", 0], ["G100", 0], ["GF", 0],
  ["F16", 1], ["F26", 2], ["F31", 3], ["F37", 3], ["F10", 1], ["F05", 1], ["F00", 1], ["F9", 1], ["f26", 2], [" F 26 ", 2],
  ["S04", 2], ["S36", 2],
  ["B14", -1], ["B17", -1],
  ["101", 1], ["205", 2], ["121", 1], ["١٠٤", 1],
  ["2-14", 2], ["3 - 05", 3],
  ["L01", 99], ["SS03", 99], ["ST1", 99], ["T04", 99], ["12", 99], ["7", 99], ["", 99], ["قاعة", 99],
];
for (const [code, want] of cases) check(rank(code) === want, `«${code}» ← ${want}`, { got: rank(code) });

check(parseRoomFloor("F26").label === "الدور الثاني" && parseRoomFloor("F26").short === "الثاني", "F26 «الدور الثاني»");
check(parseRoomFloor("G09").label === "الدور الأرضي" && parseRoomFloor("B14").label === "السرداب", "الأرضي والسرداب");
check(parseRoomFloor("L01").label === "مرافق أخرى" && !parseRoomFloor("L01").known, "F3 «مرافق أخرى» غير معروف الدور");

/* F4 القارئان يتّفقان على كل الحالات */
for (const [code] of cases) {
  check(roomFloor(code).rank === rank(code) && floorOf(code) === rank(code), `F4 صفحة القاعة والنبض يتّفقان على «${code}»`);
}
const door = fs.readFileSync("src/utils/roomDoor.ts", "utf8"), pulse = fs.readFileSync("src/utils/hallPulse.ts", "utf8");
check(/parseRoomFloor/.test(door) && /parseRoomFloor/.test(pulse) && !/FLOOR_BY_LETTER/.test(door), "F4 لا قارئ ثانٍ في roomDoor.ts ولا hallPulse.ts");

/* F5 التسمية */
check(roomPlaceLabel("مبنى 8", "F26") === "مبنى 8 · الدور الثاني · F26", "F5 «مبنى 8 · الدور الثاني · F26»", roomPlaceLabel("مبنى 8", "F26"));
check(roomPlaceCompact("مبنى 8", "F26") === "م8 · F26" && compactBuildingLabel("012B08") === "012B08", "F5 «م8 · F26»");
check(roomPlaceLabel("مبنى 13", "SS03") === "مبنى 13 · SS03", "F5 ما لا يُعرف دوره لا يُكتب له دور");

console.log(`\n${passed} ✓  ${failed} ✗`);
if (failed) process.exit(1);
