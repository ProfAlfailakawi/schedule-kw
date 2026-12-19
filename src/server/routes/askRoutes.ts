/**
 * ── «ابحث أو اسأل»: نقطةُ السؤال الواحدة ────────────────────────────────────────
 *
 * سؤالٌ بالعامية (نصٌّ كتبه القارئ أو فرّغه جهازُه من صوته) يُجاب بجملةٍ ورقمٍ وشكل، من جدول نطاقه هو.
 * ولا يُحفظ شيء: لا صوتَ ولا نصَّ سؤال؛ يُقرأ الجدولُ ويُرجَع الجواب، ويحتفظ الجهازُ بما سأله صاحبُه.
 *
 * النطاقُ يُفرض كما في البحث العام: الصفوفُ بقارئ الطلب، والصلاحياتُ تحدّد أيَّ الأسئلة تُجاب.
 * الفهمُ بقواعد العامية أولاً (askEngine)، فإن عجزت وكان المفتاحُ المجانيُّ مضبوطاً سُئل النموذجُ عن النيّة وحدها.
 */
import type { Express, Response } from "express";
import { Repository } from "../../db/repository";
import { answerAsk, askSuggestions, parseAsk, type AskAnswer, type AskContext } from "../../utils/askEngine";
import { analyzeSchedule } from "../../utils/scheduleIntelligence";
import { kuwaitClock } from "../../utils/roomNow";
import { placeholderInstructorIds } from "../../utils/instructorIdentity";
import { type AuthenticatedRequest, requireAnyPermission } from "../core/auth";
import { askGemini } from "../core/askGemini";
import { verifiedRoomKey } from "../core/ordering";
import { readSchedulesForRequest } from "../core/scheduleReads";
import { approvalBlockerOptions, resolveSmartContext } from "../core/smartImport";

/** سؤالٌ كل ثلاث ثوانٍ بحدٍّ أقصى ثلاثين في الدقيقة لكل مستخدم: يكفي كلاماً ولا يسمح بإغراق الخادم. */
const recent = new Map<number, number[]>();
function allowed(userId: number): boolean {
  const now = Date.now();
  const list = (recent.get(userId) || []).filter(at => now - at < 60_000);
  if (list.length >= 30) { recent.set(userId, list); return false; }
  list.push(now);
  recent.set(userId, list);
  return true;
}

export function registerAskRoutes(app: Express): void {
  app.post("/api/ask", requireAnyPermission([7, 8, 9, 10, 16, 17]), async (req: AuthenticatedRequest, res: Response) => {
    const userId = Number(req.user?.SystemUserId || 0);
    if (!allowed(userId)) { res.status(429).json({ error: "أسئلة كثيرة بسرعة. انتظر لحظة." }); return; }
    const heard = String(req.body?.q ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (heard.length < 2) { res.status(400).json({ error: "اكتب سؤالك أو قله بصوتك." }); return; }

    const { collegeId, sectionId, termId, allowed: inScope } = await resolveSmartContext(req, { allowCollegeWide: true });
    if (!inScope) { res.status(403).json({ error: "خارج صلاحيات الأقسام المسموحة لك" }); return; }
    if (!termId) { res.json({ ok: false, kind: "unknown", heard, understood: "", icon: "question", sentence: "ما في فصل أقرأ منه جدولك.", suggestions: [], source: "rules" } satisfies AskAnswer); return; }

    const [rows, universe, courses, instructors, security] = await Promise.all([
      readSchedulesForRequest(req, collegeId, sectionId, termId),
      Repository.getSchedulesByScope({ termId }),
      Repository.getCourses(),
      Repository.getInstructors(),
      Repository.getSecurityByUser(req.user!.SystemUserId),
    ]);
    const forms = new Set(security.map(item => Number(item.FormNameId)));
    const power = Boolean(req.user?.IsAdminUser);
    const broad = power || forms.has(7) || forms.has(17);
    const clock = kuwaitClock(new Date());
    const ctx: AskContext = {
      rows, universe, courses, instructors,
      placeholderIds: placeholderInstructorIds(instructors as any),
      roomKey: row => verifiedRoomKey(row),
      today: clock.day, nowMinutes: clock.minute,
      can: {
        rooms: power || broad || forms.has(9) || forms.has(16),
        instructors: power || broad || forms.has(8),
        courses: power || broad,
      },
    };

    let parsed = parseAsk(heard, ctx);
    let source: AskAnswer["source"] = "rules";
    /* أثناء الكتابة (live) القواعدُ وحدها: النموذجُ لا يُسأل عن جملةٍ لم تكتمل. */
    if (parsed.kind === "unknown" && !req.body?.live) {
      const understood = await askGemini(heard, ctx, userId);
      if (understood) { parsed = understood; source = "gemini"; }
    }
    if (parsed.kind === "conflicts" || parsed.kind === "quality") {
      const analysis = analyzeSchedule(rows, universe, courses, instructors, await approvalBlockerOptions());
      ctx.analysis = {
        score: Number(analysis.score) || 0,
        critical: Number((analysis.metrics as any)?.criticalConflicts) || 0,
        alerts: (analysis.alerts || []).map((alert: any) => ({ severity: String(alert.severity), title: String(alert.title) })),
      };
    }
    const answer = answerAsk(parsed, ctx);
    answer.source = source;
    if (answer.kind === "unknown") answer.suggestions = askSuggestions(ctx.can, heard, 3);
    res.json(answer);
  });
}
