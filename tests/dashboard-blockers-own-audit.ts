/**
 * ── الرئيسية لا تقول «الجدول سليم» قبل الفحص، والمستخدم العادي يبدأ بمحاضرته ─────────────
 *
 *  S1–S4  الأسلاك: قاعدةُ المانع الواحدة في الخادم، و«سليم» بعد جوابٍ وصل، والزرُّ يفتح شاشةً تملكها الصفة.
 *  L1–L4  حيّاً على الخادم التجريبي: عددُ الرئيسية هو عددُ وارد الاعتماد نفسه لرئيس القسم والتسجيل،
 *         والعميدان على المعتمد وحده، ومن يفتح ورشة الجدول يبقى على نبضه.
 *  L5–L6  المستخدم العادي المرتبط باسمه: محاضراتُه هو، وأولُ ما بعد يومه، من صفوفه وحدها.
 */
import fs from "node:fs";
import { startDemoServer, type LiveServer } from "./helpers/liveServer";
import { waitForDemoSeed } from "./helpers/demoSeed";

let passed = 0, failed = 0;
const check = (ok: boolean, label: string, extra?: unknown) => {
  if (ok) { passed++; console.log(`\x1b[32m✓ ${label}\x1b[0m`); }
  else { failed++; console.log(`\x1b[31m✗ ${label}\x1b[0m`, extra !== undefined ? JSON.stringify(extra).slice(0, 900) : ""); }
};

const route = fs.readFileSync("src/server/routes/dashboardRoutes.ts", "utf8");
const home = fs.readFileSync("src/components/Dashboard.tsx", "utf8");
const app = fs.readFileSync("src/App.tsx", "utf8");
check(/blockingConflicts\(latestScopedSchedules, latestTermSchedules, await approvalBlockerOptions\(\)\)/.test(route) && route.includes('from "../../utils/scheduleBlockers"'),
  "S1 موانعُ الرئيسية من قاعدة الاعتماد الواحدة وخياراتها، لا عدٌّ ثانٍ");
check(/\(checked\?\(blockers\?\.finalOnly\?"الجداول المعتمدة سليمة":"الجدول سليم"\):checking\?"نفحص الجدول":"لم يُفحص الجدول الآن"\)/.test(home)
  && /const checked=canManageSchedule\?Boolean\(living\?\.pulse\|\|overview\?\.alerts\):Boolean\(blockers\);/.test(home),
  "S2 «سليم» تُقال بعد فحصٍ وصل جوابُه؛ وقبله أو عند تعذّره يُقال ذلك");
check(/blockersView=\{opensChangesScreen\(sessionRole\) \? "scheduleChanges" : smartReportView\}/.test(app)
  && /primaryDecision&&decisionView\?<button/.test(home) && /decisionView=canManageSchedule\?"schedules":blockersView/.test(home),
  "S3 زرُّ المانع يفتح شاشةً تملكها الصفة");
check(/!termEmpty&&own\?<button type="button" className="deck-next-up"[\s\S]*?:!termEmpty&&!data\.weekend&&nextUp\?<button type="button" className="deck-next-up"/.test(home),
  "S4 بطاقةٌ أولى واحدة: محاضرتُك أنت، وإلا محاضرةُ النطاق");

/* البصري: النظامُ غيرُ الجدول، وخانةُ البحث سطحٌ واحد، والشريطُ العائم لا يغطّي ما يُضغط أو يُقرأ. */
const glance = fs.readFileSync("src/components/HealthGlance.tsx", "utf8");
const schedules = fs.readFileSync("src/components/Schedules.tsx", "utf8");
check(glance.includes("<strong>النظام سليم</strong>") && !glance.includes("<strong>كل شيء سليم</strong>"),
  "V1 سطرُ المدير يقول «النظام سليم»، فلا يُفهم أنه عن الجدول");
check(/\.schedule-quick-search,\.list-search,\.week-legend-search\) input:not\(\[type=checkbox\]\)[^{]*\{\s*background-color:transparent;/.test(fs.readFileSync("src/styles/100-world.css", "utf8")),
  "V2 حقلُ «بحث سريع» بلا مربعٍ أبيض داخل خانته في النهاري");
check(/querySelector\("\.visiting-filter"\);\s*if \(visiting\) io\.observe\(visiting\);/.test(schedules)
  && /body:has\(\.passkey-offer\) \.schedule-dock\{opacity:0/.test(fs.readFileSync("src/styles/73-passkeys.css", "utf8")),
  "V3 الشريطُ العائم يتنحّى عن «المنتدبون» وعن عرض البصمة");
check(/body:has\(\.get-app\) \.passkey-offer\{display:none\}/.test(fs.readFileSync("src/styles/73-passkeys.css", "utf8"))
  && /className="get-app"/.test(fs.readFileSync("src/components/GetAppSheet.tsx", "utf8")), "V6 عرضُ البصمة ينتظر إغلاق دعوة التطبيق، فلا يغطّي زرَّها");
const glass = fs.readFileSync("src/styles/109-glass-lenses.css", "utf8");
check(/@media screen\{\s*\.dashboard-page \.sky-strip \.daybar-hour>\.sky-collision\{/.test(glass),
  "V4 علامةُ التعارض على سطح عمودها في كل العروض، فلا تغطّي رقم الساعة");
check(/<span className="deck-decision-count" dir="ltr" aria-label=\{`\$\{num\(attentionItems\.length-1\)\} إضافية تستحق الانتباه`\}>\+\{num\(attentionItems\.length-1\)\}<\/span>/.test(home)
  && /\{num\(attentionItems\.length-1\)\} إضافية<\/small>/.test(home), "V5 العدد بجانب المانع هو الإضافيُّ وحده، كما في سطر «يحتاج انتباهك»");

let server: LiveServer | undefined;
try {
  server = await startDemoServer("dashboard-blockers-own");
  const BASE = server.base;
  const login = await fetch(BASE + "/api/auth/demo", { method: "POST" });
  const cookie = ((login.headers as any).getSetCookie?.() as string[] || []).map(c => c.split(";")[0]).join("; ");
  await waitForDemoSeed(BASE, cookie);
  const call = async (url: string, init: RequestInit = {}) => {
    const response = await fetch(BASE + url, { ...init, headers: { cookie, ...(init.body ? { "content-type": "application/json" } : {}) } });
    return { status: response.status, json: await response.json().catch(() => null) as any };
  };
  const as = async (role: string) => {
    const switched = await call("/api/demo/role", { method: "POST", body: JSON.stringify({ role }) });
    const dashboard = (await call("/api/dashboard")).json;
    const inbox = (await call(`/api/approvals/inbox?termId=${dashboard?.latestTermId}`)).json;
    const rows: any[] = inbox?.rows || (Array.isArray(inbox) ? inbox : []);
    return { ok: switched.status === 200, dashboard, blocked: rows.filter(row => Number(row.blockingConflicts) > 0) };
  };

  const head = await as("departmentHead");
  const headCount = head.blocked.reduce((sum, row) => sum + Number(row.blockingConflicts), 0);
  check(head.ok && headCount > 0 && head.dashboard?.approvalBlockers?.conflicts === headCount,
    `L1 رئيس القسم: عددُ الرئيسية هو عددُ وارد الاعتماد (${headCount})`, head.dashboard?.approvalBlockers);
  for (const role of ["collegeRegistrar", "registrarHead", "registrarDean", "registrarStaff"]) {
    const seat = await as(role);
    /* الزوجُ بين قسمين يُعدّ في كليهما في الوارد، ومرةً واحدة في الرئيسية. */
    const most = seat.blocked.reduce((sum, row) => sum + Number(row.blockingConflicts), 0);
    const least = Math.max(0, ...seat.blocked.map(row => Number(row.blockingConflicts)));
    const said = seat.dashboard?.approvalBlockers;
    check(seat.ok && least > 0 && said?.conflicts >= least && said.conflicts <= most
      && seat.blocked.every(row => said.departments.includes(row.sectionName)),
      `L2 ${role}: الموانعُ وأقسامُها كما في وارد الاعتماد (${said?.conflicts})`, { said, blocked: seat.blocked.map(row => [row.sectionName, row.blockingConflicts]) });
  }
  for (const role of ["dean", "viceDean"]) {
    const seat = await as(role);
    const accepted = seat.blocked.filter(row => row.status === "accepted").reduce((sum, row) => sum + Number(row.blockingConflicts), 0);
    const said = seat.dashboard?.approvalBlockers;
    check(seat.ok && said?.finalOnly === true && (accepted === 0 ? said.conflicts === 0 : said.conflicts > 0),
      `L3 ${role}: على المعتمد وحده، ويُقال ذلك`, { said, accepted });
  }
  const chair = await as("committeeChair");
  check(chair.ok && chair.dashboard && chair.dashboard.approvalBlockers === null, "L4 من يفتح ورشة الجدول يقرأ نبضه كما كان، بلا فحصٍ ثانٍ");

  const standard = await as("standard");
  const workspace = standard.dashboard?.workspace;
  const people: any[] = (await call("/api/instructors")).json || [];
  const me = people.find(person => person.AdInstructorName === workspace?.linkedInstructorName);
  const week: any[] = (await call(`/api/schedules?termId=${standard.dashboard?.latestTermId}`)).json || [];
  const mine = week.filter(row => me && Number(row.AdInstructorId) === Number(me.AdInstructorId));
  const days = [["fsunday", "الأحد"], ["fmonday", "الاثنين"], ["ftuesday", "الثلاثاء"], ["fwednesday", "الأربعاء"], ["fthursday", "الخميس"]] as const;
  const kuwaitDay = new Date(Date.now() + 3 * 3600_000).getUTCDay();
  const from = kuwaitDay > 4 ? -1 : kuwaitDay;
  const todayMine = kuwaitDay > 4 ? null : mine.filter(row => row[days[kuwaitDay][0]]).length;
  check(standard.ok && Boolean(me) && mine.length > 0 && (todayMine === null || workspace.personalToday.length === todayMine),
    `L5 المستخدم العادي: محاضراتُ يومه هي صفوفُه هو (${workspace?.personalToday?.length})`, { me: me?.AdInstructorId, mine: mine.length, todayMine });
  let expected: { dayName: string; startTime: string } | null = null;
  for (let step = 1; step <= 5 && !expected; step++) {
    const [key, label] = days[(from + step) % 5];
    const first = mine.filter(row => row[key]).map(row => String(row.fstarttime)).sort()[0];
    if (first) expected = { dayName: label, startTime: first };
  }
  check(Boolean(expected) && workspace?.personalNext?.dayName === expected!.dayName && workspace.personalNext.startTime === expected!.startTime,
    `L6 وأولُ ما بعد يومه: ${workspace?.personalNext?.dayName} ${workspace?.personalNext?.startTime}`, { said: workspace?.personalNext, expected });
} finally {
  await server?.stop();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
