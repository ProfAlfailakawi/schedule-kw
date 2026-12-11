/**
 * ── من يوقظ الخادمَ لتحديث البطاقات، وكم مرّةً ───────────────────────────────
 *
 * الإيقاظُ يأتي من Cloud Tasks وحدها، بمهمةٍ تحمل رمزَ OIDC يوقّعه Google باسم حسابٍ واحد (`LIVE_TRIGGER_SA`)
 * وجمهورُه (aud) رابطٌ على أحد مضيفي الخدمة (`LIVE_WAKE_HOSTS`). غابت المتغيّراتُ فلا يدخل أحد (نغلق عند الشكّ):
 * لا سرَّ في الترويسة ولا مقارنةَ نصّ. دوالُّ هذا الملف نقيّةٌ، والتحقّقُ من التوقيع يُحقن.
 */

export type TriggerClaims = { email?: string; email_verified?: boolean; aud?: string | string[] };

export type TriggerAuthOptions = {
  /** الحسابُ الذي توقّع به المهمة. فارغٌ: لا يدخل أحد. */
  serviceAccount: () => string;
  /** مضيفو الخدمة (مفصولةٌ بـ | أو فاصلة)؛ جمهورُ الرمز رابطٌ https على أحدها. فارغٌ: لا يدخل أحد. */
  audienceHosts: () => string;
  /** يتحقّق من التوقيع والجهة والصلاحية؛ يرمي إن لم يوقّعه Google. */
  verify: (idToken: string) => Promise<TriggerClaims | undefined>;
  /** يجيب الطلبَ المرفوض: موضعُ حدّ المعدّل الذي لا يلقاه طلبٌ موثَّق. */
  refused?: (req: any, res: any, status: 401 | 403) => unknown;
};

const audienceHost = (aud: string) => {
  try {
    const url = new URL(aud);
    return url.protocol === "https:" ? url.host.toLowerCase() : "";
  } catch {
    return "";
  }
};

export function triggerClaimsAllowed(claims: TriggerClaims | undefined, serviceAccount: string, hosts: string): boolean {
  if (!claims || !serviceAccount || claims.email_verified !== true || claims.email !== serviceAccount) return false;
  const allowed = new Set(hosts.toLowerCase().split(/[|,\s]+/).filter(Boolean));
  if (!allowed.size) return false;
  return [claims.aud ?? []].flat().some(aud => allowed.has(audienceHost(String(aud))));
}

export function liveWakeAuth(options: TriggerAuthOptions) {
  return async (req: { headers: { authorization?: string } }, res: { status: (code: number) => { end: () => unknown } }, next: () => void) => {
    const refuse = (status: 401 | 403) => void (options.refused ? options.refused(req, res, status) : res.status(status).end());
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1];
    if (!token) return refuse(401);
    let claims: TriggerClaims | undefined;
    try { claims = await options.verify(token); } catch { return refuse(401); }
    if (!triggerClaimsAllowed(claims, options.serviceAccount(), options.audienceHosts())) return refuse(403);
    next();
  };
}

export type WakeOutcome = { kind: "queued" } | { kind: "ran"; run: Promise<void> };

/**
 * تشغيلٌ واحدٌ في كل مرة، وبين تشغيلين `minIntervalMs` على الأقل.
 *
 *  - إن كان هناك تشغيلٌ **منتظِرٌ** بعدُ فالطلبُ لا يضيف شيئاً: يُردّ `queued` فوراً (يُجاب 204 في الحال) ولا ينتظر أحدٌ غير صاحب ذلك التشغيل.
 *  - وإلا صار الطلبُ صاحبَ التشغيل التالي: ينتظر الجاريَ وحدَّ المعدّل ثم يُجري. وعدمُ انتظار الباقين يمنع تكدّسَ طلباتٍ معلّقةٍ على Cloud Run.
 *  - للتشغيل `catch` مُلحقٌ من البداية: فشلُه يصل صاحبَه (فيردّ 503 ويُعيد Cloud Tasks) ولا يصير رفضاً غيرَ معالَج إن انقطع الطلبُ قبل انتظاره.
 */
export function createWakeRunner(run: () => Promise<void>, minIntervalMs: number, now: () => number = Date.now,
  wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  let lastStart = -Infinity;
  let current: Promise<void> = Promise.resolve();
  let queued = false;
  return {
    wake(): WakeOutcome {
      if (queued) return { kind: "queued" };
      queued = true;
      const mine = (async () => {
        await current.catch(() => undefined);
        const gap = lastStart + minIntervalMs - now();
        if (gap > 0) await wait(gap);
        queued = false;
        lastStart = now();
        current = run();
        current.catch(() => undefined);
        return current;
      })();
      mine.catch(() => undefined);
      return { kind: "ran", run: mine };
    },
  };
}

/** عدّادٌ بنافذةٍ ثابتةٍ في الذاكرة (لكل نسخة). */
export class WindowBudget {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  constructor(readonly max: number, readonly windowMs: number, private readonly maxKeys = 20000) {}
  private entry(key: string, now: number) {
    const found = this.hits.get(key);
    if (found && found.resetAt > now) return found;
    if (found) this.hits.delete(key);
    return undefined;
  }
  exhausted(key: string, now = Date.now()): boolean { return (this.entry(key, now)?.count ?? 0) >= this.max; }
  spend(key: string, now = Date.now()): void {
    const found = this.entry(key, now);
    if (found) { found.count += 1; return; }
    if (this.hits.size >= this.maxKeys) {
      for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
      for (const k of this.hits.keys()) {
        if (this.hits.size < this.maxKeys) break;
        this.hits.delete(k);
      }
    }
    this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
  }
}
