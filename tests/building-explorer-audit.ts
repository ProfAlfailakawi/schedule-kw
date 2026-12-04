/**
 * ── مستكشف المباني (FR-SCH-105) ──────────────────────────────────────────────
 *
 *  X1  النموذج: المباني ← الأدوار (الأرضي في الأسفل) ← القاعات، بالقارئ المشترك.
 *  X2  الحال: محاضرةٌ الآن ومتى تفرغ، وتبدأ خلال 15 دقيقة، وفارغة ومتى تبدأ، وجهةٌ أخرى بلا اسم.
 *  X3  الفتح من الجدول يجد المبنى والدور والقاعة.
 *  X4  للقراءة وحدها، كسول، يُفرغ الـGPU، وله بديلٌ مسطّح مع تقليل الحركة؛ ويعيش حيث يعيش النبض لا عند الأستاذ.
 *  X6  السماء تتبع الساعة بلوحة الافتتاحية؛ والتوهّج للأجهزة القادرة وحدها، وللهاتف هالاتٌ رخيصة.
 *  X5  «وضع العرض» بدل «وضع المجلس» في كل نصٍّ يُرى.
 */
import fs from "fs";
import path from "path";
import { buildPulseModel } from "../src/utils/hallPulse";
import { buildExplorer, explorerNow, explorerSky, locateRoom, EXPLORER_SOON_MINUTES } from "../src/utils/buildingExplorer";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ""); }
};
const read = (f: string) => fs.readFileSync(f, "utf8");

const registry = {
  buildings: [{ id: "b8", officialCode: "012B08", buildingNumber: "8" }],
  rooms: [
    { id: "r1", buildingId: "b8", canonicalCode: "G09", capacity: 40 },
    { id: "r2", buildingId: "b8", canonicalCode: "F16", capacity: 30 },
    { id: "r3", buildingId: "b8", canonicalCode: "F26", capacity: 35 },
    { id: "r4", buildingId: "b8", canonicalCode: "F27", capacity: 25 },
  ],
};
const ROOM_IDS: Record<string, string> = { G09: "r1", F16: "r2", F26: "r3", F27: "r4" };
const row = (id: number, hall: string, start: string, end: string) => ({
  id, AdSectionId: 1, AdCourseId: 10, AdCourseName: "برمجة", SCode: `0${id}`, AdInstructorId: 5, fstarttime: start, fendtime: end,
  AdRoomCode: "012B08", AdRoomHall: hall, roomId: ROOM_IDS[hall], fsunday: true,
});
const rows = [row(1, "F26", "10:00", "10:50"), row(2, "F26", "10:50", "11:40"), row(3, "F16", "11:05", "12:00"), row(4, "G09", "13:00", "14:00")];
const roomLoad = { rooms: [{ room: "012B08", hall: "F27", roomId: "r4", busy: [{ day: 0, from: 600, to: 660, mine: false }] }] };
const model = buildPulseModel({ rows, courses: [{ AdCourseId: 10, MaxStudent: 30 }], registry, roomLoad, includeUnusedRegistryHalls: true });
const at = buildExplorer(model, "fsunday", 10 * 60 + 55);
const b = at[0];
check(at.length === 1 && b.label === "مبنى 8" && b.compact === "م8", "X1 مبنى 8 (م8)", b && { label: b.label, compact: b.compact });
check(b.floors.map(f => f.rank).join(",") === "0,1,2" && b.floors.map(f => f.short).join("،") === "الأرضي،الأول،الثاني", "X1 الأدوار من الأرض: الأرضي، الأول، الثاني", b.floors.map(f => f.rank));
const room = (code: string) => b.floors.flatMap(f => f.rooms).find(r => r.code === code)!;
check(room("F26").state === "live" && room("F26").hint === "تفرغ 11:40" && room("F26").current?.title === "برمجة", "X2 محاضرتان متلاصقتان: مضاءة وتفرغ 11:40", room("F26"));
check(room("F16").state === "soon" && room("F16").hint === "تبدأ 11:05" && EXPLORER_SOON_MINUTES === 15, "X2 تبدأ خلال ربع ساعة: نبض", room("F16"));
check(room("G09").state === "free" && room("G09").hint === "تبدأ 13:00", "X2 فارغة ومتى تبدأ", room("G09"));
check(room("F27").state === "live" && room("F27").current?.title === "جهة أخرى" && !room("F27").current?.section, "X2 إشغال جهةٍ أخرى يُضيء بلا اسم مقرر", room("F27"));
check(room("F26").label === "مبنى 8 · الدور الثاني · F26" && room("F26").compact === "م8 · F26", "X1 تسمية القاعة «مبنى 8 · الدور الثاني · F26»");
check(room("F26").timeline.length === 2 && room("F26").capacity === 35, "X2 جدول اليوم والسعة في البطاقة");
check(buildExplorer(model, "fsunday", 15 * 60).flatMap(x => x.floors).every(f => f.live === 0), "X2 بعد آخر محاضرة لا ضوء");
const loc = locateRoom(at, model, "012B08", "F26");
check(loc?.building === "012B08" && loc.floor === 2 && loc.room === "id:r3", "X3 من الجدول: المبنى والدور الثاني والقاعة", loc);
const sunday = explorerNow(Date.parse("2026-12-06T07:30:00Z"));
check(sunday.day === "fsunday" && sunday.minute === 630 && sunday.live, "X2 الساعة بتوقيت الكويت", sunday);
check(explorerNow(Date.parse("2026-12-04T07:30:00Z")).live === false, "X2 الجمعة تُعرض بالأحد لا «الآن»");

const ui = read("src/components/hallPulse/BuildingExplorer.tsx"), scene = read("src/components/hallPulse/explorerScene.ts"), pure = read("src/utils/buildingExplorer.ts");
const pulse = read("src/components/hallPulse/HallPulse.tsx"), sched = read("src/components/Schedules.tsx");
check(!/method:\s*"(POST|PUT|PATCH|DELETE)"/.test(ui + scene + pure) && !/onSave/.test(ui), "X4 للقراءة وحدها: لا كتابة");
check(/forceContextLoss\(\)/.test(scene) && /renderer\.dispose\(\)/.test(scene) && /sceneRef\.current\?\.dispose\(\)/.test(ui), "X4 يُفرغ الـGPU عند الإغلاق");
check(/prefers-reduced-motion/.test(ui) && /FlatPlan/.test(ui) && /explorerWebglAvailable/.test(ui), "X4 تقليل الحركة أو بلا WebGL: مخطّطٌ مسطّح");
check(/lazy\(\(\) => import\("\.\/BuildingExplorer"\)\)/.test(read("src/components/hallPulse/BuildingExplorerLazy.tsx")) && /import\("\.\/explorerScene"\)/.test(ui), "X4 كسول: three.js خارج الحزمة الأولى");
check(/BuildingExplorerLazy/.test(pulse) && /mode === "schedule" && s\.AdRoomHall/.test(sched), "X4 يُفتح من النبض ومن مكان الشعبة في ورشة الجدول وحدها");
/* لا يستورده إلا النبض وورشة الجدول (حيث بوابة النبض نفسها): لا شاشة أستاذ ولا طالب ولا صفحة عامة. */
const importers: string[] = [];
const walk = (dir: string) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (/\.(tsx?|mjs)$/.test(name) && !/hallPulse[\\/](BuildingExplorer|explorerScene)/.test(full) && /BuildingExplorer/.test(read(full))) importers.push(full.replace(/\\/g, "/"));
  }
};
walk("src");
check(importers.sort().join(",") === "src/components/Schedules.tsx,src/components/hallPulse/HallPulse.tsx", "X4 لا يصل الأستاذ ولا الطالب: مستورداه النبض والورشة وحدهما", importers);
const srs = JSON.parse(read("docs/srs/modules/04-sch.json")).requirements.find((r: { id: string }) => r.id === "FR-SCH-099");
const visible = [pulse, read("src/components/hallPulse/PulseCouncil.tsx"), JSON.stringify(srs)].join("\n");
check(!/وضع المجلس/.test(visible) && /وضع العرض/.test(pulse), "X5 «وضع العرض» بدل «وضع المجلس»");

const noon = explorerSky(10 * 60), dusk = explorerSky(17 * 60 + 15), late = explorerSky(19 * 60);
check(noon.night === 0 && late.night === 1 && dusk.warm > 0.9 && dusk.top[0] > dusk.top[1] && late.top[2] > late.top[0], "X6 السماء: نهارٌ بلا نجوم، غسقٌ برقوقيّ دافئ، وليلٌ أزرق", { noon, dusk, late });
check(/explorerSky\(minute\)/.test(scene) && /setTime\(minute\)/.test(ui), "X6 المشهد يتبع ساعة العرض");
check(/UnrealBloomPass/.test(scene) && /lowPower/.test(scene) && /hardwareConcurrency/.test(scene) && /Math\.min\(window\.devicePixelRatio \|\| 1, this\.lowPower \? 1\.5 : 2\)/.test(scene), "X6 التوهّج للأجهزة القادرة، والدقّة مسقوفة");
check(/OTHER_FLOOR_RANK/.test(ui) && /bx-note/.test(ui), "X6 «مرافق أخرى»: سطرٌ يشرح الجناح");

console.log(`\n${passed} ✓  ${failed} ✗`);
if (failed) process.exit(1);
