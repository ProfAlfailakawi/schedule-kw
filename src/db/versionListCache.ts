/**
 * ── قائمةُ نسخ القسم: يُقرأ الجديدُ وحده ─────────────────────────────────────
 *
 * كلُّ وثيقةٍ في `scheduleVersions` تحمل نسخةً كاملةً من فصل القسم، وقاعدةُ
 * Enterprise تحاسب على حجم الوثيقة كلِّها ولو طُلبت منها حقولٌ خفيفة (`select`).
 * قيس في 2026-12-24 لقسمٍ واحد: 238 نسخة = 92.8 MiB = 23,878 وحدةَ قراءة لكل
 * سؤالٍ عن القائمة، وشاشةٌ واحدة تسأل عنها مراتٍ متتالية.
 *
 * فتُحفظ الأوصافُ الخفيفة في الذاكرة، ولا تُصدَّق بالوقت: كلُّ نداءٍ يسأل
 * القاعدةَ سؤالين رخيصين من الفهرس (scopeKey, createdAt) — ما الذي أُضيف بعد
 * أحدث ما نعرف؟ وكم العددُ الآن؟ فإن لم يطابق العددُ أُعيدت القراءةُ كاملة.
 * فالنسخةُ التي كُتبت قبل لحظة، من هذا الخادم أو من غيره، تظهر فوراً كما كانت.
 */
import type { ScheduleVersion } from "../types";
import { VERIFIED_TTL_MS } from "./referenceCache";

export interface VersionListSource {
  /** كلُّ أوصاف النطاق: القراءةُ الثقيلة. */
  all: () => Promise<ScheduleVersion[]>;
  /** ما كُتب بعد هذا الوقت وحده. */
  since: (createdAt: string) => Promise<ScheduleVersion[]>;
  /** عددُ نسخ النطاق الآن، من الفهرس. */
  count: () => Promise<number>;
}

type Held = { rows: Map<string, ScheduleVersion>; loadedAt: number };
const MAX_SCOPES = 200;
const held = new Map<string, Held>();
const loading = new Map<string, Promise<Held>>();
let generation = 0;

/** بعد استرجاعٍ أو استيرادٍ يبدّل المجموعةَ كلَّها. */
export function clearVersionLists(): void {
  generation += 1;
  held.clear();
  loading.clear();
}

function loadAll(scopeKey: string, source: VersionListSource): Promise<Held> {
  const pending = loading.get(scopeKey);
  if (pending) return pending;
  const startedIn = generation;
  const read = source.all().then(list => {
    const entry: Held = { rows: new Map(list.map(row => [row.id, row])), loadedAt: Date.now() };
    if (startedIn === generation) {
      if (held.size >= MAX_SCOPES) held.clear();
      held.set(scopeKey, entry);
    }
    return entry;
  }).finally(() => { if (loading.get(scopeKey) === read) loading.delete(scopeKey); });
  loading.set(scopeKey, read);
  return read;
}

/** يضيف ما استجدّ، ويجيب: هل ما في اليد هو ما في القاعدة الآن؟ */
async function catchUp(entry: Held, source: VersionListSource): Promise<boolean> {
  let newest = "";
  for (const row of entry.rows.values()) if (row.createdAt > newest) newest = row.createdAt;
  if (newest) for (const row of await source.since(newest)) entry.rows.set(row.id, row);
  return await source.count() === entry.rows.size;
}

export async function readVersionList(scopeKey: string, source: VersionListSource): Promise<ScheduleVersion[]> {
  /* نسخٌ لا أصول: من يعدّل سطراً لا يعدّل ما في الذاكرة. */
  const copy = (entry: Held) => [...entry.rows.values()].map(row => ({ ...row, rows: [] }));
  const joined = !held.has(scopeKey) && loading.has(scopeKey);
  let entry = held.get(scopeKey);
  if (entry && Date.now() - entry.loadedAt >= VERIFIED_TTL_MS) { held.delete(scopeKey); entry = undefined; }
  if (!entry) {
    entry = await loadAll(scopeKey, source);
    // قراءةٌ بدأها هذا النداء نفسُه لا تحتاج تحققاً؛ ومن انضمّ إلى قراءةٍ سبقته يتحقق.
    if (!joined) return copy(entry);
  }
  /* مرتين: كتابةٌ تقع بين السؤالين تخالف العددَ مرةً واحدة، ولا تستحق قراءةً كاملة. */
  try { if (await catchUp(entry, source) || await catchUp(entry, source)) return copy(entry); }
  catch { /* تعذّر التحقق: القراءةُ الكاملة كما كانت قبل هذه الذاكرة. */ }
  if (held.get(scopeKey) === entry) held.delete(scopeKey);
  /* قراءةٌ جارية بدأت قبلنا قد تسبق كتابتَنا: لا ننضمّ إليها هنا، نقرأ لأنفسنا. */
  if (loading.has(scopeKey)) return source.all();
  return copy(await loadAll(scopeKey, source));
}
