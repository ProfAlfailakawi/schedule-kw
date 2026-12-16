/**
 * A short memory for the things that almost never change.
 *
 * Colleges, sections, terms, instructors and courses are read on every screen
 * and edited a few times a semester. Each read was a full collection scan
 * against Firestore, so opening the schedule cost several seconds of network
 * before a single row was drawn — the catalogue reads dominated, not the
 * schedule itself.
 *
 * This keeps the answer in the process for a short while. Two rules keep it
 * honest:
 *
 *   1. Any write to a catalogue drops it immediately, so the person who made
 *      the change never sees their own edit missing.
 *   2. Entries expire on their own, so a second server instance that did not
 *      see the write catches up within the window rather than never.
 *
 * Nothing user-specific and nothing scoped by permission is cached here — only
 * whole reference collections, which are identical for every caller. Scoped
 * reads stay uncached so no one can be served another department's rows.
 */

type Entry = { value: unknown; expiresAt: number; loadedAt?: number; loading?: Promise<unknown> };

/* ── رقمُ النسخة بدل المهلة ──────────────────────────────────────────────────
   كانت المهلةُ (خمس دقائق) هي ما يجدّد البيانات، فيعيد التسخينُ قراءة ~13 ألف
   وثيقة كل خمس دقائق ما دام أحدٌ يستخدم الموقع. الآن تُسأل وثيقةُ المنارة (قراءةٌ
   واحدة، مرةً كل نصف دقيقة على الأكثر) هل كتب غيرُنا؟ فإن تأكدنا بقيت القيمةُ
   ساعة، وإن لم نتأكد عادت المهلةُ القصيرة كما كانت. الساعةُ مظلةُ أمان لكتابةٍ
   تجاوزت الخادم. */
export const VERIFIED_TTL_MS = 60 * 60_000;
export const VERSION_CHECK_INTERVAL_MS = 30_000;
type VersionCheck = () => Promise<boolean>;
let versionCheck: VersionCheck | null = null;
let versionCheckedAt = 0;
let versionVerified = false;
let versionPending: Promise<void> | null = null;

/** `check` drops what another instance changed, and answers whether it could tell. */
export function setCacheVersionCheck(check: VersionCheck | null): void {
  versionCheck = check;
  versionCheckedAt = 0;
  versionVerified = false;
  versionPending = null;
}

async function refreshVersion(): Promise<void> {
  if (!versionCheck) return;
  if (versionPending) return versionPending;
  if (Date.now() - versionCheckedAt < VERSION_CHECK_INTERVAL_MS) return;
  versionPending = versionCheck()
    .then(ok => { versionVerified = ok; }, () => { versionVerified = false; })
    .finally(() => { versionCheckedAt = Date.now(); versionPending = null; });
  return versionPending;
}

/** Is a stored entry still good? Without a confirmed version the short TTL rules. */
function fresh(entry: Entry, now: number, shortTtl: number): boolean {
  if (entry.expiresAt <= now) return false;
  return versionVerified || now - (entry.loadedAt ?? now) < shortTtl;
}

const referenceChangeListeners = new Set<() => void>();
export function onReferenceInvalidated(listener: () => void) { referenceChangeListeners.add(listener); }
let referenceGeneration = 0;

/** Another instance changed a catalogue: drop ours without announcing it again. */
export function clearReferenceCacheQuietly() {
  referenceGeneration += 1;
  store.clear();
  scheduleGeneration += 1;
  scheduleStore.clear();
}

/* خمس دقائق كالجداول: نداء التسخين المجدول كل خمس دقائق يجدّدها قبل أن تنتهي،
   وكل كتابةٍ على الكتالوج تمسحها فوراً على هذه النسخة كما كانت. */
const TTL_MS = 300_000;
const store = new Map<string, Entry>();

/** Disabled during tests so each case sees exactly the state it wrote. */
let enabled = true;
export function setReferenceCacheEnabled(value: boolean) {
  enabled = value;
  if (!value) { store.clear(); scheduleStore.clear(); }
}

export function invalidateReference(...keys: string[]) {
  referenceGeneration += 1;
  for (const listener of referenceChangeListeners) {
    try { listener(); } catch { /* a broken listener must never break a write */ }
  }
  /* The department instructor-id lists are derived from the course catalogue
     (which course belongs to which department), so any catalogue write drops
     them too, alongside the schedule writes that already clear them. */
  for (const existing of [...scheduleStore.keys()]) {
    if (existing.startsWith(INSTRUCTOR_IDS_PREFIX)) scheduleStore.delete(existing);
  }
  if (!keys.length) { store.clear(); return; }
  for (const key of keys) {
    store.delete(key);
    // A catalogue and its per-section slices are one thing; clearing the
    // catalogue must clear the slices, or one screen keeps the stale answer.
    for (const existing of [...store.keys()]) {
      if (existing.startsWith(`${key}:`)) store.delete(existing);
    }
  }
}

/**
 * Returns the cached value, or loads it once. Concurrent callers during a miss
 * share the same in-flight read instead of each starting their own — otherwise
 * a cold dashboard would fire the same five collection scans in parallel.
 */
export async function cachedReference<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!enabled) return load();
  if (versionCheck) await refreshVersion();
  const now = Date.now();
  const hit = store.get(key);
  if (hit && fresh(hit, now, TTL_MS)) {
    if (hit.loading) return hit.loading as Promise<T>;
    return hit.value as T;
  }
  const generation = referenceGeneration;
  const loading = load().then(
    value => {
      const at = Date.now();
      // Read before a write finished after it: answer the caller, remember nothing.
      if (generation === referenceGeneration) store.set(key, { value, loadedAt: at, expiresAt: at + entryTtl(TTL_MS) });
      else if (store.get(key)?.loading === loading) store.delete(key);
      return value;
    },
    error => {
      // A failed read must not be remembered as an answer.
      store.delete(key);
      throw error;
    }
  );
  store.set(key, { value: hit?.value, loadedAt: now, expiresAt: now + entryTtl(TTL_MS), loading });
  return loading;
}


/**
 * Schedule rows, held for seconds rather than minutes.
 *
 * The same term is read by the dashboard, the week grid, the query centre and
 * the room-load report within the same click. Those are identical reads and are
 * not scoped to the caller — permission filtering happens afterwards, on the
 * rows — so one read can serve all of them. The window is deliberately tiny and
 * every write clears it, because the schedule is the one thing in this product
 * that genuinely changes minute to minute.
 */
/* ── لماذا خمس دقائق وليست اثنتي عشرة ثانية ─────────────────────────────────
   Twelve seconds was written when expiry was the only change signal. It is not
   any more: every write path calls invalidateSchedules(), and a Firestore
   beacon (watchSchedulesChanged) tells every OTHER instance to drop its rows
   the moment anyone writes anywhere. Correctness therefore comes from
   invalidation; the TTL is only the parachute for a beacon that failed to
   fire. A parachute does not need to open every twelve seconds.

   What the old value actually did, measured on production: a coordinator
   browsing history — terms that ended years ago and change never — paid the
   full Firestore read again after every twelve quiet seconds: 600–1900ms per
   term switch, and 16 seconds for the university-wide analysis read, all for
   rows that had not moved since 2018. Five minutes keeps a browsing session
   warm end to end while the beacon still delivers every real change within a
   heartbeat of it happening. */
const SCHEDULE_TTL_MS = 300_000;
/**
 * Key prefix for the per-department "everyone who ever taught here" id lists.
 * They live in the schedule store with the rows' own lifetime: every schedule
 * write (and the beacon from other instances) clears them, and so does any
 * catalogue write on this instance (invalidateReference). Catalogue writes are
 * not broadcast, so the TTL stays the rows' five minutes, not longer.
 */
export const INSTRUCTOR_IDS_PREFIX = "instructor-ids:";
const scheduleStore = new Map<string, Entry>();
const entryTtl = (shortTtl: number) => versionCheck ? VERIFIED_TTL_MS : shortTtl;

/**
 * Every schedule write, whichever door it entered by, already clears this
 * cache — so the clearing itself is a complete change signal. The live update
 * channel subscribes here instead of hooking each of the five write paths.
 */
const scheduleChangeListeners = new Set<() => void>();
export function onSchedulesInvalidated(listener: () => void) { scheduleChangeListeners.add(listener); }

/* ── قراءةٌ بدأت قبل الكتابة لا تُحفظ بعدها ─────────────────────────────────
   Every clear bumps this counter. A read that was already in flight when the
   schedule was written finishes later carrying the rows from BEFORE the write;
   without the counter it would store them as the fresh answer for five minutes
   — exactly how a safety-net snapshot came to hold the state one step behind
   the one it claimed to protect. Such a read still answers its own caller, but
   it is never remembered. */
let scheduleGeneration = 0;

export function invalidateSchedules() {
  scheduleGeneration += 1;
  scheduleStore.clear();
  for (const listener of scheduleChangeListeners) {
    try { listener(); } catch { /* a broken listener must never break a write */ }
  }
}

/**
 * Drops the cached rows WITHOUT announcing a change.
 *
 * Used when the news arrived from somewhere else — another server instance
 * telling us the schedule moved. Announcing it again would be this instance
 * reporting someone else's write as its own, which would bounce straight back
 * through the beacon and never stop.
 */
export function clearScheduleCacheQuietly() {
  scheduleGeneration += 1;
  scheduleStore.clear();
}

/**
 * ── تجديدٌ مسبق لنداء التسخين، آمنٌ بلا سرّ ─────────────────────────────────────
 * نداءُ `/api/health?warm=1` بلا دخول (Cloud Scheduler كل خمس دقائق)، فلا يُترك لأيّ زائرٍ أن يُفرغ به المخبأ كلَّه:
 *   • يُجدَّد ما اقترب أجلُه وحده: مدخلٌ بقي من عمره تسعون ثانية أو أقل (مضى عليه نحو ثلاث دقائق ونصف من خمس).
 *     ما حُمّل قبل قليل يبقى كما هو، فالنداءُ المتكرّر لا يعيد قراءة شيء.
 *   • ونداءٌ يصل قبل مرور دقيقةٍ على سابقه يُتجاهل (beginWarmup، ختمٌ زمنيّ على مستوى العملية).
 * القراءة الجارية لا تُلمس، والزائر الذي يصل أثناء التجديد يشارك القراءة نفسها (loading) لا يبدأ غيرها.
 */
export const WARM_REFRESH_WINDOW_MS = 90_000;
export const WARM_MIN_INTERVAL_MS = 60_000;
let lastWarmAt = 0;

/** هل يبدأ تسخينٌ الآن؟ false حين سبقه تسخينٌ بأقل من دقيقة — يُتجاهل النداء. */
export function beginWarmup(now = Date.now()): boolean {
  if (now - lastWarmAt < WARM_MIN_INTERVAL_MS) return false;
  lastWarmAt = now;
  return true;
}

/* ── التسخين لا يعمل لخادمٍ لا يزوره أحد ───────────────────────────────────────
   Measured 2026-12-02: Cloud Scheduler calls /api/health?warm=1 every five
   minutes around the clock and the TTL is five minutes, so every call re-read
   the whole catalogue plus the two latest terms (~13k documents) — ~150k
   Firestore reads an hour while nobody used the site. The warmup now only runs
   when it can help a person: on a cold instance (nothing cached yet), or when a
   real /api request arrived within the last ACTIVE_WINDOW_MS. Correctness is
   unchanged: it never decided freshness (writes and the beacon do that). */
export const ACTIVE_WINDOW_MS = 30 * 60_000;
let lastActivityAt = 0;

/** Called for every real /api request (not /api/health or /api/version). */
export function noteActivity(now = Date.now()): void { lastActivityAt = now; }

/** Should a scheduled warmup touch Firestore at all? */
export function warmupWanted(now = Date.now()): boolean {
  if (!enabled) return false;
  if (store.size === 0 && scheduleStore.size === 0) return true;
  return now - lastActivityAt < ACTIVE_WINDOW_MS;
}

/** يُنهي ما اقترب أجلُه وحده فيعيد التسخينُ قراءته بعمرٍ جديد كامل. يعيد عددَ ما أُنهي. */
export function expireForWarmup(now = Date.now()): number {
  let expired = 0;
  for (const entry of [...store.values(), ...scheduleStore.values()]) {
    // Both short TTLs are five minutes; without a confirmed version that one ends the entry.
    const endsAt = versionVerified ? entry.expiresAt : Math.min(entry.expiresAt, (entry.loadedAt ?? now) + TTL_MS);
    if (entry.loading || endsAt - now > WARM_REFRESH_WINDOW_MS) continue;
    entry.expiresAt = 0;
    expired += 1;
  }
  return expired;
}

export async function cachedSchedules<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!enabled) return load();
  if (versionCheck) await refreshVersion();
  const now = Date.now();
  const hit = scheduleStore.get(key);
  if (hit && fresh(hit, now, SCHEDULE_TTL_MS)) {
    if (hit.loading) return hit.loading as Promise<T>;
    return hit.value as T;
  }
  const generation = scheduleGeneration;
  const loading = load().then(
    value => {
      const at = Date.now();
      if (generation === scheduleGeneration) scheduleStore.set(key, { value, loadedAt: at, expiresAt: at + entryTtl(SCHEDULE_TTL_MS) });
      return value;
    },
    error => { if (generation === scheduleGeneration) scheduleStore.delete(key); throw error; }
  );
  scheduleStore.set(key, { value: hit?.value, loadedAt: now, expiresAt: now + entryTtl(SCHEDULE_TTL_MS), loading });
  return loading;
}

export const REFERENCE_KEYS = {
  colleges: "colleges",
  sections: "sections",
  terms: "terms",
  instructors: "instructors",
  courses: "courses",
  formNames: "formNames",
  scheduleCount: "scheduleCount",
  teachingLoad: "teachingLoad"
} as const;
