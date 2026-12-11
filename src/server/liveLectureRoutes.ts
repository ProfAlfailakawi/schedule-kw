/**
 * ── مساراتُ بطاقة المحاضرة ────────────────────────────────────────────────────
 *
 *   POST /api/live-lecture/plan                 الجلسة: خطةُ اليوم (صفوفُ اللوحة) ومفتاحُ الجهاز عند أول تسجيل
 *   POST /api/live-lecture/card                 مفتاحُ الجهاز: توكنُ تحديث بطاقةٍ معروضة
 *   POST /api/live-lecture/card/remove          التوكن وحده: «أوقف الدفع إلى هذا التوكن»
 *   POST /api/live-lecture/start-token          مفتاحُ الجهاز: توكنُ البدء عن بُعد
 *   POST /api/live-lecture/start-token/remove   التوكن وحده
 *   POST /api/live-lecture/pause                مفتاحُ الجهاز: «إخفاء اليوم»
 *   POST /api/live-lecture/dismissed            مفتاحُ الجهاز: سُحبت البطاقةُ بإصبع
 *   POST /api/live-lecture/wake                 OIDC من Cloud Tasks وحدها
 *
 * الجلسةُ تُغلق بعد 15 دقيقة خمولاً، والتطبيقُ يسجّل بطاقتَه والجلسةُ مغلقة (إطلاقٌ في الخلفية): فمسارات التطبيق تعمل بمفتاح الجهاز.
 * كلُّها بردٍّ قصير؛ لا مسارَ منها ينتظر Apple.
 */
import type { Express, Request, Response, RequestHandler } from "express";
import { LiveRefusal, type LiveService } from "./liveLectureService";
import { WindowBudget, createWakeRunner, liveWakeAuth, type TriggerAuthOptions } from "./liveLectureTrigger";

export interface LiveRouteDeps {
  service: Pick<LiveService, "savePlan" | "registerCard" | "removeCard" | "registerStartToken" | "removeStartToken" | "pause" | "dismissed" | "run">;
  requireAuth: RequestHandler;
  /** أقسامُ القارئ كما تقرأ بها اللوحة؛ null: لا خطةَ لهذه الصفة (مدير النظام، أو تجريبي). */
  allowedSections: (req: any) => Promise<ReadonlySet<number> | null>;
  trigger: TriggerAuthOptions;
  /** أقلُّ فاصلٍ بين تشغيلين. */
  minRunIntervalMs?: number;
  log?: (message: string) => void;
}

const codeOf = (error: unknown): number => error instanceof LiveRefusal ? error.status : 503;

export function registerLiveLectureRoutes(app: Express, deps: LiveRouteDeps): void {
  const log = deps.log || ((message: string) => console.warn(message));
  // لكل عنوانٍ ولكل جهاز: لا يغرق مسارٌ مفتوحٌ بالمفتاح الخادمَ.
  const perAddress = new WindowBudget(120, 60_000);
  const perDevice = new WindowBudget(40, 60_000);
  const limited = (req: Request, res: Response): boolean => {
    const address = String(req.ip || "unknown");
    const device = String((req.body as any)?.deviceId || "").slice(0, 80);
    if (perAddress.exhausted(address) || (device && perDevice.exhausted(device))) { res.status(429).json({ ok: false }); return true; }
    perAddress.spend(address);
    if (device) perDevice.spend(device);
    return false;
  };
  const guarded = (fn: (req: Request, res: Response) => Promise<void>): RequestHandler => async (req, res) => {
    if (limited(req, res)) return;
    try { await fn(req, res); }
    catch (error) {
      const status = codeOf(error);
      if (status >= 500) log(`[LiveLecture] route failed: ${String((error as Error)?.message || error)}`);
      res.status(status).json({ ok: false });
    }
  };

  app.post("/api/live-lecture/plan", deps.requireAuth, guarded(async (req, res) => {
    const user = (req as any).user;
    const allowed = await deps.allowedSections(req);
    if (!allowed) { res.json({ ok: true, remote: false }); return; }
    const out = await deps.service.savePlan({
      userId: Number(user?.SystemUserId || 0), deviceId: req.body?.deviceId, termId: req.body?.termId, rows: req.body?.rows,
      language: req.body?.language, rotate: req.body?.rotate === true, allowedSections: allowed,
    });
    res.json({ ok: true, remote: true, ...(out.key ? { key: out.key } : {}) });
  }));

  app.post("/api/live-lecture/card", guarded(async (req, res) => {
    await deps.service.registerCard(req.body ?? {});
    res.json({ ok: true });
  }));
  app.post("/api/live-lecture/card/remove", guarded(async (req, res) => {
    await deps.service.removeCard(req.body?.activityId, req.body?.token);
    res.json({ ok: true });
  }));
  app.post("/api/live-lecture/start-token", guarded(async (req, res) => {
    await deps.service.registerStartToken(req.body ?? {});
    res.json({ ok: true });
  }));
  app.post("/api/live-lecture/start-token/remove", guarded(async (req, res) => {
    await deps.service.removeStartToken(req.body?.deviceId, req.body?.token);
    res.json({ ok: true });
  }));
  app.post("/api/live-lecture/pause", guarded(async (req, res) => {
    await deps.service.pause(req.body ?? {});
    res.json({ ok: true });
  }));
  app.post("/api/live-lecture/dismissed", guarded(async (req, res) => {
    await deps.service.dismissed(req.body ?? {});
    res.json({ ok: true });
  }));

  // الإيقاظ: تشغيلٌ واحدٌ في كل مرة. من وجد تشغيلاً منتظِراً يُجاب فوراً (204) ولا ينتظر غيرُ صاحب ذلك التشغيل.
  const runner = createWakeRunner(async () => { await deps.service.run(); }, deps.minRunIntervalMs ?? 5_000);
  app.post("/api/live-lecture/wake", liveWakeAuth(deps.trigger) as unknown as RequestHandler, async (_req, res) => {
    const outcome = runner.wake();
    if (outcome.kind === "queued") { res.status(204).end(); return; }
    try { await outcome.run; res.status(204).end(); }
    catch (error) {
      log(`[LiveLecture] wake failed: ${String((error as Error)?.message || error)}`);
      // 503: Cloud Tasks يعيد المحاولة.
      res.status(503).end();
    }
  });
}
