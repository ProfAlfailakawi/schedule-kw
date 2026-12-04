# الجدول الدراسي (`/FSchedule/Index`) — feature inventory and parity

Branch `design/world-class-schedule`. This redesign is **CSS-only** (`src/styles/100-world-schedule.css` + one import). No `.tsx` file changed, so every control below is rendered by the same JSX, wired to the same handler, at the same code location. "Where it is now" = where it was.

## Who sees this screen
Checked in the demo role switch: the schedule route is in the rail for **admin (عرض المدير)** and **committeeChair (رئيس لجنة الجدول)**. Department head, advisor, dean, registrar and standard roles do **not** get this route (they land on the dashboard); teacher and student use separate token pages (`/t/…`, `/me`). So the non-admin role swept is committeeChair.

## Automated parity (the strongest evidence)
For admin and committeeChair × views قائمة / أسبوع / المباني والقاعات × 1440×900, 390×844, 951×585 (+ dark at 1440 and 390), every interactive element inside `.schedule-page` was collected (tag + accessible name + disabled), before and after:
- 24 before/after combinations compared: **identical multiset of visible controls, identical total control count, 0 lost, 0 gained**.
- No horizontal scroll; 0 interactive elements within ±14px of the 951px hinge before and after; no page errors.
- Raw data: `/home/user/redesign-shots/world/{before,after}/parity-*.json` (kept outside the repo).

## Clicked in the demo sandbox (after)
إضافة موعد opens the editor · quick search filters · المزيد tools toggle · العروض views menu · view switch قائمة/أسبوع/المباني والقاعات · dock view button · Ctrl+K command palette · approval-bar الملاحظات · keyboard Tab: 12/12 focused controls show the focus ring. All PASS, 0 page errors.

## Views and states
| Feature | Where | Verified |
|---|---|---|
| View قائمة (list) | Schedules.tsx segmented + dock | clicked |
| View أسبوع (week strip / grid, drag, «now» line `.week-now`) | Schedules.tsx ~12000–13150 | clicked; drag not exercised |
| View المباني والقاعات (rooms) | `.rooms-surface` | clicked |
| View مجسم / pulse (HallPulse) and cinema | ScheduleViewsMenu / dock | button visible in sweep; view not opened |
| Loading skeleton `ScheduleSkeleton` | Schedules.tsx:763 | NOT exercised (shimmer CSS only) |
| Empty term / no rows | living layer hidden when rows empty | NOT exercised |
| Errors / notices `.schedule-feedback-stack`, move refusal `.move-refusal` | Schedules.tsx:13159, ~13250 | NOT exercised |
| Dialogs: historical time, mobile gate, views dialogs, undo log, save view, command palette, transfer, day substitute, meeting slots, review | Schedules.tsx 13215–14830 | command palette clicked; others NOT exercised |
| Print reports (`PrintPortal`, change log) | Schedules.tsx 14837+ | print CSS untouched (all new rules inside `@media screen`); not printed |

## Every control in code (248 entries)
Extracted from Schedules.tsx and the components rendered directly on this screen. Verified: **39** (8 clicked, the rest seen rendered and visible before and after). Not exercised: **209** — conditional controls (dialogs, states, other roles). Their markup and handlers are unchanged, but they were not opened, so they are not claimed as verified.

| # | Element | Name | Code | Now | Verified |
|---|---|---|---|---|---|
| 1 | `button` | عرض ما قبله | Schedules.tsx:953 | unchanged (Schedules.tsx:953) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 2 | `button` | عرض ما بعده | Schedules.tsx:967 | unchanged (Schedules.tsx:967) | verified — rendered & visible before and after (sweep) |
| 3 | `button` | schedule.undo | Schedules.tsx:7939 | unchanged (Schedules.tsx:7939) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 4 | `button` | إغلاق | Schedules.tsx:9754 | unchanged (Schedules.tsx:9754) | verified — rendered & visible before and after (sweep) |
| 5 | `button` | إغلاق | Schedules.tsx:9800 | unchanged (Schedules.tsx:9800) | verified — rendered & visible before and after (sweep) |
| 6 | `button` | (onClick () => {                     const row = rows.find() | Schedules.tsx:9812 | unchanged (Schedules.tsx:9812) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 7 | `button` | (onClick () => {                     if (refuseInPractice()) | Schedules.tsx:9820 | unchanged (Schedules.tsx:9820) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 8 | `button` | عرض المواعيد التي تحتاج تحقق فقط | Schedules.tsx:9896 | unchanged (Schedules.tsx:9896) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 9 | `button` | إنهاء العرض | Schedules.tsx:9907 | unchanged (Schedules.tsx:9907) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 10 | `button` | اشرح السبب | Schedules.tsx:9972 | unchanged (Schedules.tsx:9972) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 11 | `select` | (unnamed) | Schedules.tsx:9988 | unchanged (Schedules.tsx:9988) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 12 | `select` | (unnamed) | Schedules.tsx:10004 | unchanged (Schedules.tsx:10004) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 13 | `TermSelect` | (unnamed) | Schedules.tsx:10017 | unchanged (Schedules.tsx:10017) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 14 | `TermSelect` | (unnamed) | Schedules.tsx:10031 | unchanged (Schedules.tsx:10031) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 15 | `button` | (onClick () => setCopyListOpen((v) => !v)) | Schedules.tsx:10100 | unchanged (Schedules.tsx:10100) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 16 | `PrimaryButton` | (unnamed) | Schedules.tsx:10137 | unchanged (Schedules.tsx:10137) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 17 | `SecondaryButton` | تراجع عن آخر نسخ | Schedules.tsx:10148 | unchanged (Schedules.tsx:10148) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 18 | `button` | إغلاق بدون حفظ | Schedules.tsx:10473 | unchanged (Schedules.tsx:10473) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 19 | `button` | (onClick () => setStudioScopeOpen(open => !open)) | Schedules.tsx:10491 | unchanged (Schedules.tsx:10491) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 20 | `button` | (onClick () => { takeSlot(slot); setSlotTaken(null);) | Schedules.tsx:10512 | unchanged (Schedules.tsx:10512) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 21 | `button` | إخفاء | Schedules.tsx:10518 | unchanged (Schedules.tsx:10518) | verified — rendered & visible before and after (sweep) |
| 22 | `button` | تجاهل المسودة | Schedules.tsx:10534 | unchanged (Schedules.tsx:10534) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 23 | `button` | تجاهل المسودة | Schedules.tsx:10536 | unchanged (Schedules.tsx:10536) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 24 | `select` | (unnamed) | Schedules.tsx:10551 | unchanged (Schedules.tsx:10551) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 25 | `select` | (unnamed) | Schedules.tsx:10556 | unchanged (Schedules.tsx:10556) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 26 | `TermSelect` | (unnamed) | Schedules.tsx:10561 | unchanged (Schedules.tsx:10561) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 27 | `button` | تم | Schedules.tsx:10582 | unchanged (Schedules.tsx:10582) | verified — rendered & visible before and after (sweep) |
| 28 | `SearchableSelect` | (unnamed) | Schedules.tsx:10587 | unchanged (Schedules.tsx:10587) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 29 | `SearchableSelect` | (unnamed) | Schedules.tsx:10610 | unchanged (Schedules.tsx:10610) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 30 | `input` | (unnamed) | Schedules.tsx:10642 | unchanged (Schedules.tsx:10642) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 31 | `input` | الشعبة | Schedules.tsx:10665 | unchanged (Schedules.tsx:10665) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 32 | `button` | تغيير | Schedules.tsx:10680 | unchanged (Schedules.tsx:10680) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 33 | `button` | تم | Schedules.tsx:10691 | unchanged (Schedules.tsx:10691) | verified — rendered & visible before and after (sweep) |
| 34 | `button` | تغيير | Schedules.tsx:10728 | unchanged (Schedules.tsx:10728) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 35 | `input` | (unnamed) | Schedules.tsx:10784 | unchanged (Schedules.tsx:10784) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 36 | `input` | هذا اللقاء هو العملي من الشعبة | Schedules.tsx:10804 | unchanged (Schedules.tsx:10804) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 37 | `button` | عدّاد الوقت | Schedules.tsx:10827 | unchanged (Schedules.tsx:10827) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 38 | `button` | 1 ? | Schedules.tsx:10923 | unchanged (Schedules.tsx:10923) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 39 | `button` | شعبة جديدة | Schedules.tsx:10925 | unchanged (Schedules.tsx:10925) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 40 | `button` | ابدأ | Schedules.tsx:10927 | unchanged (Schedules.tsx:10927) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 41 | `button` | طبّق النمط | Schedules.tsx:10929 | unchanged (Schedules.tsx:10929) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 42 | `button` | أكمل النمط | Schedules.tsx:10931 | unchanged (Schedules.tsx:10931) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 43 | `button` | (onClick () => goToAlternatives()) | Schedules.tsx:10935 | unchanged (Schedules.tsx:10935) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 44 | `button` | مساعدات | Schedules.tsx:10954 | unchanged (Schedules.tsx:10954) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 45 | `button` | (onClick (event) => { setStudioHelpersOpen(false); (askForS) | Schedules.tsx:10958 | unchanged (Schedules.tsx:10958) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 46 | `button` | نبض الطلبة | Schedules.tsx:10969 | unchanged (Schedules.tsx:10969) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 47 | `button` | املأ كالمعتاد | Schedules.tsx:10977 | unchanged (Schedules.tsx:10977) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 48 | `button` | إغلاق البدائل | Schedules.tsx:11059 | unchanged (Schedules.tsx:11059) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 49 | `button` | (onClick () => void askForRooms()) | Schedules.tsx:11099 | unchanged (Schedules.tsx:11099) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 50 | `button` | (onClick () => void openBorrow()) | Schedules.tsx:11141 | unchanged (Schedules.tsx:11141) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 51 | `input` | ابحث بالقاعة أو القسم | Schedules.tsx:11159 | unchanged (Schedules.tsx:11159) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 52 | `select` | تصفية باليوم | Schedules.tsx:11193 | unchanged (Schedules.tsx:11193) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 53 | `select` | تصفية بالمبنى | Schedules.tsx:11199 | unchanged (Schedules.tsx:11199) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 54 | `select` | تصفية بالقسم | Schedules.tsx:11205 | unchanged (Schedules.tsx:11205) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 55 | `button` | مسح | Schedules.tsx:11210 | unchanged (Schedules.tsx:11210) | verified — rendered & visible before and after (sweep) |
| 56 | `button` | اطلب | Schedules.tsx:11234 | unchanged (Schedules.tsx:11234) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 57 | `button` | تغيير القاعة | Schedules.tsx:11259 | unchanged (Schedules.tsx:11259) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 58 | `SecondaryButton` | ملخّص الموعد | Schedules.tsx:11270 | unchanged (Schedules.tsx:11270) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 59 | `button` | (onClick () => setStudioChecksOpen(open => !open)) | Schedules.tsx:11274 | unchanged (Schedules.tsx:11274) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 60 | `button` | إغلاق لوحة الفحص | Schedules.tsx:11341 | unchanged (Schedules.tsx:11341) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 61 | `SecondaryButton` | (onClick () => goToAlternatives()) | Schedules.tsx:11366 | unchanged (Schedules.tsx:11366) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 62 | `button` | إخفاء | Schedules.tsx:11966 | unchanged (Schedules.tsx:11966) | verified — rendered & visible before and after (sweep) |
| 63 | `button` | إخفاء | Schedules.tsx:11969 | unchanged (Schedules.tsx:11969) | verified — rendered & visible before and after (sweep) |
| 64 | `button` | (onClick () => setVisitingOnly(value => !value)) | Schedules.tsx:11976 | unchanged (Schedules.tsx:11976) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 65 | `button` | (unnamed) | Schedules.tsx:12009 | unchanged (Schedules.tsx:12009) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 66 | `input` | تصفية مفتاح الألوان | Schedules.tsx:12031 | unchanged (Schedules.tsx:12031) | verified — rendered & visible before and after (sweep) |
| 67 | `button` | (unnamed) | Schedules.tsx:12050 | unchanged (Schedules.tsx:12050) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 68 | `button` | (unnamed) | Schedules.tsx:12062 | unchanged (Schedules.tsx:12062) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 69 | `button` | أعد المطوي | Schedules.tsx:12078 | unchanged (Schedules.tsx:12078) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 70 | `button` | عرض الكل | Schedules.tsx:12083 | unchanged (Schedules.tsx:12083) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 71 | `button` | (onClick () => setFilterSection(item.sectionId)) | Schedules.tsx:12240 | unchanged (Schedules.tsx:12240) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 72 | `PrimaryButton` | إضافة موعد | Schedules.tsx:12251 | unchanged (Schedules.tsx:12251) | verified — clicked in demo (admin, desktop) |
| 73 | `SecondaryButton` | (onClick () => { if (!showMobileReadOnlyGate() && !refuseIn) | Schedules.tsx:12253 | unchanged (Schedules.tsx:12253) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 74 | `GhostButton` | (onClick () => { if (!showMobileReadOnlyGate() && !refuseIn) | Schedules.tsx:12262 | unchanged (Schedules.tsx:12262) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 75 | `SecondaryButton` | (onClick () => setVisibleLimit((v) => v + AGENDA_PAGE_SIZE)) | Schedules.tsx:12276 | unchanged (Schedules.tsx:12276) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 76 | `button` | اختر أكثر من موعد ثم انقلها كلها بسحبة واحدة | Schedules.tsx:12326 | unchanged (Schedules.tsx:12326) | verified — rendered & visible before and after (sweep) |
| 77 | `button` | إلغاء التحديد | Schedules.tsx:12346 | unchanged (Schedules.tsx:12346) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 78 | `button` | (unnamed) | Schedules.tsx:12379 | unchanged (Schedules.tsx:12379) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 79 | `input` | تصفية مفتاح الألوان | Schedules.tsx:12401 | unchanged (Schedules.tsx:12401) | verified — rendered & visible before and after (sweep) |
| 80 | `button` | (unnamed) | Schedules.tsx:12422 | unchanged (Schedules.tsx:12422) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 81 | `button` | (unnamed) | Schedules.tsx:12439 | unchanged (Schedules.tsx:12439) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 82 | `button` | (onClick () => setHueHidden(new Set())) | Schedules.tsx:12455 | unchanged (Schedules.tsx:12455) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 83 | `button` | (onClick () => setHueFocus(new Set())) | Schedules.tsx:12466 | unchanged (Schedules.tsx:12466) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 84 | `button` | (unnamed) | Schedules.tsx:12492 | unchanged (Schedules.tsx:12492) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 85 | `button` | عرض الأسبوع كاملاً | Schedules.tsx:12507 | unchanged (Schedules.tsx:12507) | verified — clicked in demo (admin, desktop) |
| 86 | `button` | (onClick () => setExpandedDay((current) => (current === d.k) | Schedules.tsx:12917 | unchanged (Schedules.tsx:12917) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 87 | `button` | إغلاق | Schedules.tsx:13177 | unchanged (Schedules.tsx:13177) | verified — rendered & visible before and after (sweep) |
| 88 | `button` | (onClick () => {             setFocusExitPending(true);) | Schedules.tsx:13182 | unchanged (Schedules.tsx:13182) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 89 | `PrimaryButton` | معاينة التغيير دون حفظ | Schedules.tsx:13198 | unchanged (Schedules.tsx:13198) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 90 | `button` | إلغاء المعاينة | Schedules.tsx:13204 | unchanged (Schedules.tsx:13204) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 91 | `button` | تنبيه التوقيت التاريخي | Schedules.tsx:13211 | unchanged (Schedules.tsx:13211) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 92 | `button` | إلغاء النقل والعودة للوضع السابق | Schedules.tsx:13217 | unchanged (Schedules.tsx:13217) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 93 | `button` | بعض عروض الجدول للقراءة فقط على الهاتف | Schedules.tsx:13221 | unchanged (Schedules.tsx:13221) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 94 | `button` | فهمت · متابعة العرض | Schedules.tsx:13243 | unchanged (Schedules.tsx:13243) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 95 | `button` | تغيّر الجدول الحقيقي | Schedules.tsx:13316 | unchanged (Schedules.tsx:13316) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 96 | `SecondaryButton` | إخفاء التنبيه | Schedules.tsx:13327 | unchanged (Schedules.tsx:13327) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 97 | `button` | دون اتصال · التغييرات الآمنة محلية | Schedules.tsx:13340 | unchanged (Schedules.tsx:13340) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 98 | `button` | (onClick ()=>setParkedOpen(value=>!value)) | Schedules.tsx:13345 | unchanged (Schedules.tsx:13345) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 99 | `button` | إغلاق | Schedules.tsx:13364 | unchanged (Schedules.tsx:13364) | verified — rendered & visible before and after (sweep) |
| 100 | `SecondaryButton` | (onClick async () => {                             setParke) | Schedules.tsx:13381 | unchanged (Schedules.tsx:13381) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 101 | `SecondaryButton` | (onClick async () => {                             const su) | Schedules.tsx:13390 | unchanged (Schedules.tsx:13390) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 102 | `select` | schedule.filter.college | Schedules.tsx:13407 | unchanged (Schedules.tsx:13407) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 103 | `select` | schedule.filter.section | Schedules.tsx:13408 | unchanged (Schedules.tsx:13408) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 104 | `TermSelect` | schedule.filter.term | Schedules.tsx:13410 | unchanged (Schedules.tsx:13410) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 105 | `button` | schedule.view.list | Schedules.tsx:13428 | unchanged (Schedules.tsx:13428) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 106 | `button` | schedule.view.week | Schedules.tsx:13432 | unchanged (Schedules.tsx:13432) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 107 | `button` | نبض القاعات: مجسّم القاعات وملاءمتها لشعبها | Schedules.tsx:13435 | unchanged (Schedules.tsx:13435) | verified — rendered & visible before and after (sweep) |
| 108 | `button` | نبض القاعات: مجسّم القاعات وملاءمتها لشعبها | Schedules.tsx:13439 | unchanged (Schedules.tsx:13439) | verified — rendered & visible before and after (sweep) |
| 109 | `button` | (onClick () => setInboxOpen(true)) | Schedules.tsx:13539 | unchanged (Schedules.tsx:13539) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 110 | `button` | (onClick () => setDriftOpen(true)) | Schedules.tsx:13553 | unchanged (Schedules.tsx:13553) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 111 | `input` | بحث سريع | Schedules.tsx:13571 | unchanged (Schedules.tsx:13571) | verified — clicked in demo (admin, desktop) |
| 112 | `button` | مسح البحث السريع | Schedules.tsx:13579 | unchanged (Schedules.tsx:13579) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 113 | `GhostButton` | schedule.tool.more | Schedules.tsx:13589 | unchanged (Schedules.tsx:13589) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 114 | `GhostButton` | جرّب السحب والتعديل والحذف على نسخة مؤقتة؛ لا يتغير الجدول الحقيقي | Schedules.tsx:13602 | unchanged (Schedules.tsx:13602) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 115 | `GhostButton` | فحص الجدول كاملاً قبل الاعتماد | Schedules.tsx:13610 | unchanged (Schedules.tsx:13610) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 116 | `GhostButton` | اختر أساتذة ليعرض الجدول النوافذ الأسبوعية التي يتفرغون فيها معاً | Schedules.tsx:13613 | unchanged (Schedules.tsx:13613) | verified — clicked in demo (admin, desktop) |
| 117 | `GhostButton` | التخطيط والأساتذة والملفات | Schedules.tsx:13622 | unchanged (Schedules.tsx:13622) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 118 | `button` | schedule.undo | Schedules.tsx:13875 | unchanged (Schedules.tsx:13875) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 119 | `button` | (unnamed) | Schedules.tsx:13993 | unchanged (Schedules.tsx:13993) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 120 | `input` | تصفية مفتاح الألوان | Schedules.tsx:14015 | unchanged (Schedules.tsx:14015) | verified — rendered & visible before and after (sweep) |
| 121 | `button` | (unnamed) | Schedules.tsx:14030 | unchanged (Schedules.tsx:14030) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 122 | `button` | (unnamed) | Schedules.tsx:14042 | unchanged (Schedules.tsx:14042) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 123 | `button` | أعد المطوي | Schedules.tsx:14058 | unchanged (Schedules.tsx:14058) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 124 | `button` | عرض الكل | Schedules.tsx:14063 | unchanged (Schedules.tsx:14063) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 125 | `button` | عرض القائمة | Schedules.tsx:14420 | unchanged (Schedules.tsx:14420) | verified — clicked in demo (admin, desktop) |
| 126 | `button` | عرض الأسبوع | Schedules.tsx:14425 | unchanged (Schedules.tsx:14425) | verified — clicked in demo (admin, desktop) |
| 127 | `button` | عرض المباني والقاعات | Schedules.tsx:14429 | unchanged (Schedules.tsx:14429) | verified — clicked in demo (admin, desktop) |
| 128 | `button` | نبض القاعات (مجسّم) | Schedules.tsx:14434 | unchanged (Schedules.tsx:14434) | verified — rendered & visible before and after (sweep) |
| 129 | `button` | (onClick () => {               searchRef.current?.scrollInt) | Schedules.tsx:14441 | unchanged (Schedules.tsx:14441) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 130 | `button` | schedule.tool.focus | Schedules.tsx:14452 | unchanged (Schedules.tsx:14452) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 131 | `button` | (onClick () => openCreate()) | Schedules.tsx:14466 | unchanged (Schedules.tsx:14466) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 132 | `button` | إغلاق | Schedules.tsx:14502 | unchanged (Schedules.tsx:14502) | verified — rendered & visible before and after (sweep) |
| 133 | `button` | تجاهل | Schedules.tsx:14528 | unchanged (Schedules.tsx:14528) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 134 | `button` | (onClick () => void applyRepair()) | Schedules.tsx:14529 | unchanged (Schedules.tsx:14529) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 135 | `button` | إغلاق | Schedules.tsx:14543 | unchanged (Schedules.tsx:14543) | verified — rendered & visible before and after (sweep) |
| 136 | `button` | (onClick () => {                   // Take the newer one: p) | Schedules.tsx:14567 | unchanged (Schedules.tsx:14567) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 137 | `button` | (onClick () => {                     // Keep mine: the form) | Schedules.tsx:14581 | unchanged (Schedules.tsx:14581) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 138 | `button` | إغلاق | Schedules.tsx:14630 | unchanged (Schedules.tsx:14630) | verified — rendered & visible before and after (sweep) |
| 139 | `button` | (onClick () => { setWorkspaceToolsOpen(true); setBarterOpen) | Schedules.tsx:14648 | unchanged (Schedules.tsx:14648) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 140 | `button` | تم | Schedules.tsx:14673 | unchanged (Schedules.tsx:14673) | verified — rendered & visible before and after (sweep) |
| 141 | `button` | سجل تغييرات اليوم | Schedules.tsx:14690 | unchanged (Schedules.tsx:14690) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 142 | `button` | طباعة تقرير التعديلات | Schedules.tsx:14709 | unchanged (Schedules.tsx:14709) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 143 | `button` | إغلاق | Schedules.tsx:14710 | unchanged (Schedules.tsx:14710) | verified — rendered & visible before and after (sweep) |
| 144 | `button` | (onClick () => void runUndoEntry(entry)) | Schedules.tsx:14744 | unchanged (Schedules.tsx:14744) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 145 | `button` | الموعد السابق في اليوم | Schedules.tsx:14936 | unchanged (Schedules.tsx:14936) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 146 | `button` | الموعد التالي في اليوم | Schedules.tsx:14945 | unchanged (Schedules.tsx:14945) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 147 | `button` | إلغاء أو تغطية هذه المحاضرة ليوم واحد محدد | Schedules.tsx:14957 | unchanged (Schedules.tsx:14957) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 148 | `button` | (onClick () => { const row = context.selected; setContext(n) | Schedules.tsx:14967 | unchanged (Schedules.tsx:14967) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 149 | `button` | إغلاق سياق الموعد | Schedules.tsx:14974 | unchanged (Schedules.tsx:14974) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 150 | `button` | نظرة | Schedules.tsx:15024 | unchanged (Schedules.tsx:15024) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 151 | `button` | التحليل | Schedules.tsx:15025 | unchanged (Schedules.tsx:15025) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 152 | `button` | السياق | Schedules.tsx:15026 | unchanged (Schedules.tsx:15026) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 153 | `button` | (onClick () => { setContextTab("analysis"); void loadReplay) | Schedules.tsx:15051 | unchanged (Schedules.tsx:15051) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 154 | `button` | (onClick () => void loadReplay(context.selected)) | Schedules.tsx:15091 | unchanged (Schedules.tsx:15091) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 155 | `button` | إغلاق تشريح القرار | Schedules.tsx:15110 | unchanged (Schedules.tsx:15110) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 156 | `button` | إعادة المحاولة | Schedules.tsx:15169 | unchanged (Schedules.tsx:15169) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 157 | `button` | (onClick () => {                         const row = contex) | Schedules.tsx:15244 | unchanged (Schedules.tsx:15244) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 158 | `input` | نص الملاحظة | Schedules.tsx:15312 | unchanged (Schedules.tsx:15312) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 159 | `button` | (onClick addComment) | Schedules.tsx:15319 | unchanged (Schedules.tsx:15319) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 160 | `button` | (onClick () => resolveComment(c)) | Schedules.tsx:15330 | unchanged (Schedules.tsx:15330) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 161 | `button` | إغلاق القائمة | ApprovalBar.tsx:583 | unchanged (ApprovalBar.tsx:583) | verified — clicked in demo (admin, desktop) |
| 162 | `select` | (unnamed) | ApprovalBar.tsx:615 | unchanged (ApprovalBar.tsx:615) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 163 | `input` | (unnamed) | ApprovalBar.tsx:618 | unchanged (ApprovalBar.tsx:618) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 164 | `button` | : | ApprovalBar.tsx:628 | unchanged (ApprovalBar.tsx:628) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 165 | `button` | : | ApprovalBar.tsx:636 | unchanged (ApprovalBar.tsx:636) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 166 | `button` | افتح الموعد | ApprovalBar.tsx:639 | unchanged (ApprovalBar.tsx:639) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 167 | `button` | SHOWN && !readinessAll ? | ApprovalBar.tsx:640 | unchanged (ApprovalBar.tsx:640) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 168 | `button` | مراجعة ملاءمة القاعات للمخطط | ApprovalBar.tsx:645 | unchanged (ApprovalBar.tsx:645) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 169 | `button` | (onClick () => setReadinessOpen(open => !open)) | ApprovalBar.tsx:712 | unchanged (ApprovalBar.tsx:712) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 170 | `button` | (onClick () => setReadinessOpen(true)) | ApprovalBar.tsx:748 | unchanged (ApprovalBar.tsx:748) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 171 | `button` | (onClick () => (onOpenInstructors ? onOpenInstructors() : s) | ApprovalBar.tsx:758 | unchanged (ApprovalBar.tsx:758) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 172 | `IconButton` | (onClick onOpenNotes!) | ApprovalBar.tsx:803 | unchanged (ApprovalBar.tsx:803) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 173 | `IconButton` | (onClick () => { setSheet("head-return"); setReason("");) | ApprovalBar.tsx:810 | unchanged (ApprovalBar.tsx:810) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 174 | `IconButton` | (onClick () => { setSheet("extension"); setReason(""); setD) | ApprovalBar.tsx:817 | unchanged (ApprovalBar.tsx:817) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 175 | `IconButton` | (onClick () => void act("/api/approvals/withdraw")) | ApprovalBar.tsx:829 | unchanged (ApprovalBar.tsx:829) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 176 | `IconButton` | (onClick () => setHistoryOpen(open => !open)) | ApprovalBar.tsx:836 | unchanged (ApprovalBar.tsx:836) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 177 | `PrimaryButton` | (onClick () => void act("/api/approvals/acknowledge-additio) | ApprovalBar.tsx:844 | unchanged (ApprovalBar.tsx:844) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 178 | `PrimaryButton` | approval.action.sign | ApprovalBar.tsx:857 | unchanged (ApprovalBar.tsx:857) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 179 | `PrimaryButton` | approval.action.submit | ApprovalBar.tsx:873 | unchanged (ApprovalBar.tsx:873) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 180 | `PrimaryButton` | (onClick onOpenNotes) | ApprovalBar.tsx:882 | unchanged (ApprovalBar.tsx:882) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 181 | `IconButton` | (onClick toggleExpanded) | ApprovalBar.tsx:889 | unchanged (ApprovalBar.tsx:889) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 182 | `input` | (unnamed) | ApprovalBar.tsx:933 | unchanged (ApprovalBar.tsx:933) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 183 | `input` | (onClick () => setSheet(null)) | ApprovalBar.tsx:938 | unchanged (ApprovalBar.tsx:938) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 184 | `SecondaryButton` | إلغاء | ApprovalBar.tsx:942 | unchanged (ApprovalBar.tsx:942) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 185 | `PrimaryButton` | (onClick () => void act(sheet === "head-return" ? "/api/app) | ApprovalBar.tsx:943 | unchanged (ApprovalBar.tsx:943) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 186 | `button` | (onClick (event) => { event.stopPropagation(); onToggle();) | ApprovalBar.tsx:1065 | unchanged (ApprovalBar.tsx:1065) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 187 | `button` | (unnamed) | ApprovalBar.tsx:1082 | unchanged (ApprovalBar.tsx:1082) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 188 | `button` | (onClick () => setOpen(value => !value)) | ScheduleViewsMenu.tsx:74 | unchanged (ScheduleViewsMenu.tsx:74) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 189 | `button` | (onClick () => { setOpen(false); onOpenView(view);) | ScheduleViewsMenu.tsx:98 | unchanged (ScheduleViewsMenu.tsx:98) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 190 | `button` | (onClick () => { setOpen(false); onOpenView(view);) | ScheduleViewsMenu.tsx:111 | unchanged (ScheduleViewsMenu.tsx:111) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 191 | `button` | تحديث العرض الحالي | ScheduleViewsMenu.tsx:122 | unchanged (ScheduleViewsMenu.tsx:122) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 192 | `button` | احفظ الكلية والقسم والفصل وطريقة العرض والتلوين والطبقات باسم تعود إلي | ScheduleViewsMenu.tsx:125 | unchanged (ScheduleViewsMenu.tsx:125) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 193 | `button` | احفظ الكلية والقسم والفصل وطريقة العرض والتلوين والطبقات باسم تعود إلي | ScheduleViewsMenu.tsx:130 | unchanged (ScheduleViewsMenu.tsx:130) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 194 | `button` | (onClick () => { setOpen(false); onToggleFocus();) | ScheduleViewsMenu.tsx:135 | unchanged (ScheduleViewsMenu.tsx:135) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 195 | `button` | (onClick () => setManaging(value => !value)) | ScheduleViewsMenu.tsx:143 | unchanged (ScheduleViewsMenu.tsx:143) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 196 | `button` | (onClick () => onToggleFavorite(view)) | ScheduleViewsMenu.tsx:153 | unchanged (ScheduleViewsMenu.tsx:153) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 197 | `button` | إعادة تسمية | ScheduleViewsMenu.tsx:159 | unchanged (ScheduleViewsMenu.tsx:159) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 198 | `button` | حذف | ScheduleViewsMenu.tsx:162 | unchanged (ScheduleViewsMenu.tsx:162) | verified — rendered & visible before and after (sweep) |
| 199 | `button` | إغلاق | ScheduleViewsMenu.tsx:197 | unchanged (ScheduleViewsMenu.tsx:197) | verified — rendered & visible before and after (sweep) |
| 200 | `input` | مثال: مراجعة القاعات | ScheduleViewsMenu.tsx:201 | unchanged (ScheduleViewsMenu.tsx:201) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 201 | `button` | إلغاء | ScheduleViewsMenu.tsx:204 | unchanged (ScheduleViewsMenu.tsx:204) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 202 | `button` | حفظ | ScheduleViewsMenu.tsx:205 | unchanged (ScheduleViewsMenu.tsx:205) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 203 | `button` | العودة إلى «لماذا» | LivingScheduleLayer.tsx:758 | unchanged (LivingScheduleLayer.tsx:758) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 204 | `select` | (unnamed) | LivingScheduleLayer.tsx:812 | unchanged (LivingScheduleLayer.tsx:812) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 205 | `PrimaryButton` | (onClick () => runWhy("why")) | LivingScheduleLayer.tsx:864 | unchanged (LivingScheduleLayer.tsx:864) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 206 | `SecondaryButton` | (onClick () => runWhy("why-not")) | LivingScheduleLayer.tsx:871 | unchanged (LivingScheduleLayer.tsx:871) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 207 | `TermSelect` | لا يوجد فصل سابق متاح | LivingScheduleLayer.tsx:966 | unchanged (LivingScheduleLayer.tsx:966) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 208 | `PrimaryButton` | (onClick runGenesis) | LivingScheduleLayer.tsx:995 | unchanged (LivingScheduleLayer.tsx:995) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 209 | `button` | تعديل للجميع | LivingScheduleLayer.tsx:1054 | unchanged (LivingScheduleLayer.tsx:1054) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 210 | `button` | حذف للجميع | LivingScheduleLayer.tsx:1055 | unchanged (LivingScheduleLayer.tsx:1055) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 211 | `button` | تعديل | LivingScheduleLayer.tsx:1075 | unchanged (LivingScheduleLayer.tsx:1075) | verified — rendered & visible before and after (sweep) |
| 212 | `select` | الأستاذ | LivingScheduleLayer.tsx:1080 | unchanged (LivingScheduleLayer.tsx:1080) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 213 | `input` | الأيام | LivingScheduleLayer.tsx:1084 | unchanged (LivingScheduleLayer.tsx:1084) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 214 | `PrimaryButton` | حفظ وفحص | LivingScheduleLayer.tsx:1085 | unchanged (LivingScheduleLayer.tsx:1085) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 215 | `GhostButton` | إلغاء | LivingScheduleLayer.tsx:1086 | unchanged (LivingScheduleLayer.tsx:1086) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 216 | `PrimaryButton` | (onClick () => { onDraftsChanged?.(); onNavigate?.("drafts") | LivingScheduleLayer.tsx:1098 | unchanged (LivingScheduleLayer.tsx:1098) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 217 | `textarea` | سبب الحفظ في الذاكرة | LivingScheduleLayer.tsx:1132 | unchanged (LivingScheduleLayer.tsx:1132) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 218 | `PrimaryButton` | احفظ الذاكرة | LivingScheduleLayer.tsx:1139 | unchanged (LivingScheduleLayer.tsx:1139) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 219 | `PrimaryButton` | ولّد المحضر | LivingScheduleLayer.tsx:1199 | unchanged (LivingScheduleLayer.tsx:1199) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 220 | `button` | (onClick () => runCopilot("schedule")) | LivingScheduleLayer.tsx:1263 | unchanged (LivingScheduleLayer.tsx:1263) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 221 | `button` | (onClick () =>                           runCopilot("instru) | LivingScheduleLayer.tsx:1270 | unchanged (LivingScheduleLayer.tsx:1270) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 222 | `button` | (onClick () =>                           runCopilot() | LivingScheduleLayer.tsx:1287 | unchanged (LivingScheduleLayer.tsx:1287) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 223 | `button` | (onClick () =>                             runCopilot() | LivingScheduleLayer.tsx:1305 | unchanged (LivingScheduleLayer.tsx:1305) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 224 | `button` | افتح في نموذج التعديل | LivingScheduleLayer.tsx:1350 | unchanged (LivingScheduleLayer.tsx:1350) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 225 | `button` | افتح صحة الجدول في مركز الذكاء | LivingScheduleLayer.tsx:1416 | unchanged (LivingScheduleLayer.tsx:1416) | verified — rendered & visible before and after (sweep) |
| 226 | `button` | (onClick () => setReplayOpen(true)) | WeekLayerTools.tsx:36 | unchanged (WeekLayerTools.tsx:36) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 227 | `input` | ابحث عن قاعة بالرمز، أو اكتب حاجتك مثل «40 مقعداً الأحد 10» أو «مختبر  | RoomsBoardBar.tsx:46 | unchanged (RoomsBoardBar.tsx:46) | verified — rendered & visible before and after (sweep) |
| 228 | `button` | امسح البحث | RoomsBoardBar.tsx:56 | unchanged (RoomsBoardBar.tsx:56) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 229 | `button` | (onClick () => onHideUnfit(!hideUnfit)) | RoomsBoardBar.tsx:64 | unchanged (RoomsBoardBar.tsx:64) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 230 | `button` | (onClick event => { onBuilding(null); scrollInto(event);) | RoomsBoardBar.tsx:81 | unchanged (RoomsBoardBar.tsx:81) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 231 | `button` | (unnamed) | RoomsBoardBar.tsx:91 | unchanged (RoomsBoardBar.tsx:91) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 232 | `button` | (onClick event => { onRoom(null); scrollInto(event);) | RoomsBoardBar.tsx:114 | unchanged (RoomsBoardBar.tsx:114) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 233 | `button` | (unnamed) | RoomsBoardBar.tsx:124 | unchanged (RoomsBoardBar.tsx:124) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 234 | `GhostButton` | (onClick () => setOpen(true)) | PatternLibraryButton.tsx:33 | unchanged (PatternLibraryButton.tsx:33) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 235 | `button` | إغلاق | PatternLibraryButton.tsx:50 | unchanged (PatternLibraryButton.tsx:50) | verified — rendered & visible before and after (sweep) |
| 236 | `button` | إلغاء | WipeScheduleButton.tsx:162 | unchanged (WipeScheduleButton.tsx:162) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 237 | `button` | متابعة | WipeScheduleButton.tsx:163 | unchanged (WipeScheduleButton.tsx:163) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 238 | `input` | اكتب اسم القسم للتأكيد | WipeScheduleButton.tsx:173 | unchanged (WipeScheduleButton.tsx:173) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 239 | `button` | إلغاء | WipeScheduleButton.tsx:175 | unchanged (WipeScheduleButton.tsx:175) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 240 | `button` | متابعة | WipeScheduleButton.tsx:176 | unchanged (WipeScheduleButton.tsx:176) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 241 | `button` | إلغاء | WipeScheduleButton.tsx:187 | unchanged (WipeScheduleButton.tsx:187) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 242 | `button` | (onClick wipe) | WipeScheduleButton.tsx:188 | unchanged (WipeScheduleButton.tsx:188) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 243 | `button` | إلغاء | WipeScheduleButton.tsx:200 | unchanged (WipeScheduleButton.tsx:200) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 244 | `button` | (onClick restore) | WipeScheduleButton.tsx:201 | unchanged (WipeScheduleButton.tsx:201) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 245 | `button` | تم | WipeScheduleButton.tsx:207 | unchanged (WipeScheduleButton.tsx:207) | verified — rendered & visible before and after (sweep) |
| 246 | `GhostButton` | مسح الجدول بالكامل | WipeScheduleButton.tsx:213 | unchanged (WipeScheduleButton.tsx:213) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 247 | `GhostButton` | إرجاع آخر مسح | WipeScheduleButton.tsx:218 | unchanged (WipeScheduleButton.tsx:218) | NOT exercised — conditional (dialog/state/role); JSX unchanged |
| 248 | `button` | إغلاق | WipeScheduleButton.tsx:226 | unchanged (WipeScheduleButton.tsx:226) | verified — rendered & visible before and after (sweep) |
