/**
 * ── ربطُ بطاقة المحاضرة بالمستودع وApple وCloud Tasks ────────────────────────
 * كلُّ ما هنا يقرأ البيئةَ والمستودعَ؛ والقراراتُ في liveLecture.ts، والتشغيلُ في liveLectureService.ts.
 *
 *   LIVE_TRIGGER_SA     حسابُ الخدمة الذي توقّع به مهامُّ الإيقاظ (فارغٌ: لا إيقاظ ولا دخول)
 *   LIVE_WAKE_HOSTS     مضيفو الخدمة المقبولون جمهوراً للرمز، مفصولةً بـ |
 *   LIVE_WAKE_QUEUE     projects/<p>/locations/<l>/queues/<q>
 *   LIVE_WAKE_URL       https://<host>/api/live-lecture/wake
 */
import { GoogleAuth, OAuth2Client } from "google-auth-library";
import { Repository } from "../db/repository";
import { createApnsSender } from "./apnsPush";
import { createLiveService, type LiveStore, type ScheduleRowLike } from "./liveLectureService";
import { wakeSlotMs, wakeTaskName } from "./liveLecture";

export const liveStoreFromRepository = (): LiveStore => ({
  get: (collection, id) => Repository.getFeatureDoc(collection, id),
  list: (collection, limit) => Repository.listFeatureDocs(collection, "", limit),
  save: (collection, id, row) => Repository.saveFeatureDoc(collection, id, row),
  update: (collection, id, fn) => Repository.updateFeatureDoc(collection, id, fn as any) as any,
  delete: async (collection, id) => { await Repository.deleteFeatureDoc(collection, id); },
});

const googleAuth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });

/** يحجز مهمةً واحدةً لهذه الدقيقة. 409 = حُجزت (من هذه النسخة أو غيرها). غيابُ المتغيّرات: لا شيء يُحجز. */
export async function bookLiveWake(atMs: number, env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch): Promise<boolean> {
  const queue = env.LIVE_WAKE_QUEUE, url = env.LIVE_WAKE_URL, serviceAccountEmail = env.LIVE_TRIGGER_SA;
  if (!queue || !url || !serviceAccountEmail) return false;
  const slot = wakeSlotMs(atMs);
  const access = await googleAuth.getAccessToken();
  if (!access) throw new Error("no access token");
  const response = await fetcher(`https://cloudtasks.googleapis.com/v2/${queue}/tasks`, {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: JSON.stringify({ task: { name: `${queue}/tasks/${wakeTaskName(slot)}`, scheduleTime: new Date(slot).toISOString(), httpRequest: { url, httpMethod: "POST", oidcToken: { serviceAccountEmail, audience: url } } } }),
  });
  if (response.ok || response.status === 409) return true;
  throw new Error(`cloud tasks ${response.status}`);
}

const apns = createApnsSender();

export function createProductionLiveService() {
  return createLiveService({
    store: liveStoreFromRepository(),
    now: () => Date.now(),
    readSection: async (sectionId, termId) => (await Repository.getSchedulesByScope({ sectionId, termId })) as unknown as ScheduleRowLike[],
    courseCodes: async () => new Map((await Repository.getCourses()).map(course => [Number(course.AdCourseId), String(course.CourseCode || "")])),
    send: async (token, aps, options) => {
      const result = await apns.sendLiveActivity(token, aps, { priority: options.priority, event: options.event });
      return { ok: result.ok, gone: result.gone, skipped: result.skipped, error: result.error };
    },
    book: async atMs => { await bookLiveWake(atMs); },
    scheduleById: async id => (await Repository.getScheduleById(id)) as unknown as ScheduleRowLike | undefined,
    log: message => console.warn(message),
  });
}

const verifier = new OAuth2Client();
export const liveTriggerOptions = (): import("./liveLectureTrigger").TriggerAuthOptions => ({
  serviceAccount: () => process.env.LIVE_TRIGGER_SA || "",
  audienceHosts: () => process.env.LIVE_WAKE_HOSTS || "",
  verify: async idToken => (await verifier.verifyIdToken({ idToken })).getPayload() ?? undefined,
});
