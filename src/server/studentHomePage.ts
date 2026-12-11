import { ARABIC_COUNT_SCRIPT } from "../utils/arabicCount";
import { CRITICAL_COURSES_SCRIPT } from "../utils/criticalCourses";
import { TRAVEL_HINT_SCRIPT } from "../utils/campusTravelHint";
import { MASARI_ACK_CSS, MASARI_ACK_JS, MASARI_ACK_TEXT } from "./masariDisclaimer";
import { STUDENT_RECOVERY_CSS, STUDENT_RECOVERY_SCRIPT } from "./studentRecoveryScript";
import { STUDENT_EXTRAS_CSS, STUDENT_EXTRAS_SCRIPT } from "./studentExtrasScript";
import { PUBLIC_FONT_FACES } from "./publicKit";
import { PUBLIC_DARK_THEME_COLOR, PUBLIC_DARK_VARS, PUBLIC_LIGHT_VARS, PUBLIC_THEME_COLOR } from "./publicTheme";
import { STUDENT_MAP_CSS, STUDENT_MAP_SCRIPT } from "./studentMapUi";

/**
 * ── مساري: صفحةٌ واحدة، والهاتفُ أولاً ─────────────────────────────────
 *
 * يفتحها الطالبُ من ملصقٍ أو رسالة، ولا يحتاج شيئاً غير رقمه المدني. تُرسم كلُّها
 * في المتصفح من `/api/public/me/*`، والخادمُ يقرّر ما يُسمح به؛ هنا رسمٌ فقط.
 *
 * قواعدُ التصميم: رقمٌ كبير وسطرٌ واحد وأيقونة. التفاصيلُ تنفتح عند اللمس.
 * اللون يحمل معنى — أخضرُ العلامة لما تمّ، وذهبيُّها لما هو الآن، ورماديٌّ لما لم
 * يأتِ — وهو لونُ أرقامٍ فقط قبل التسجيل: لا أسماءَ تظهر هنا لأحد.
 *
 * السكربتُ ES5 عادي (يعمل على هواتفَ قديمة)، لا علامةَ اقتباسٍ مائلة ولا ‎${‎ فيه:
 * النصُّ قالبٌ في الخادم.
 */

const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<symbol id="i-cap" viewBox="0 0 24 24"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/><path d="M22 9v6"/></symbol>
<symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></symbol>
<symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></symbol>
<symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></symbol>
<symbol id="i-ticket" viewBox="0 0 24 24"><path d="M4 8.5a2 2 0 0 0 0 4v3.5A1.5 1.5 0 0 0 5.5 17.5h13a1.5 1.5 0 0 0 1.5-1.5v-3.5a2 2 0 0 1 0-4V7A1.5 1.5 0 0 0 18.5 5.5h-13A1.5 1.5 0 0 0 4 7z"/><path d="M14 6v11" stroke-dasharray="2 2"/></symbol>
<symbol id="i-flag" viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></symbol>
<symbol id="i-cal" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></symbol>
<symbol id="i-calx" viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M10 13.5l4 4M14 13.5l-4 4"/></symbol>
<symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.6"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18"/></symbol>
<symbol id="i-moon" viewBox="0 0 24 24"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></symbol>
<symbol id="i-book" viewBox="0 0 24 24"><path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
<symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></symbol>
<symbol id="i-back" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
<symbol id="i-trash" viewBox="0 0 24 24"><path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5"/></symbol>
<symbol id="i-edit" viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/></symbol>
<symbol id="i-out" viewBox="0 0 24 24"><path d="M10 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19H10"/><path d="M14 8l4 4-4 4M18 12H9"/></symbol>
<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/></symbol>
<symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="14" r="3.6"/><path d="M10.7 11.5L19 3.5M16 6.5l2.5 2.5M14 8.5l2 2"/></symbol>
<symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></symbol>
<symbol id="i-spark" viewBox="0 0 24 24"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></symbol>
<symbol id="i-layers" viewBox="0 0 24 24"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4"/><path d="M4 16l8 4 8-4"/></symbol>
<symbol id="i-building" viewBox="0 0 24 24"><path d="M4 20h16"/><path d="M6 20V9l6-4 6 4v11"/><path d="M10 20v-5h4v5"/></symbol>
<symbol id="i-eye" viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></symbol>
<symbol id="i-down" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></symbol>
<symbol id="i-swap" viewBox="0 0 24 24"><path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/></symbol>
<symbol id="i-up" viewBox="0 0 24 24"><path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14"/></symbol>
<symbol id="i-fwd" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
<symbol id="i-monitor" viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/></symbol>
<symbol id="i-phone" viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.4"/><path d="M11 17.5h2"/></symbol>
<symbol id="i-minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>
<symbol id="i-flame" viewBox="0 0 24 24"><path d="M12 21c-3.7 0-6.5-2.5-6.5-6.2 0-3.2 2.2-5 3.5-7.6.5 1.7 1.4 2.8 2.5 3.4.3-2.8 1.5-5.3 3.6-7.1-.2 2.8.9 4.6 2.3 6.4 1.1 1.4 1.9 3 1.9 5 0 3.6-2.8 6.1-7.3 6.1z"/><path d="M12 21c-1.6 0-2.8-1.1-2.8-2.7 0-1.5 1-2.3 1.7-3.6.4.8.9 1.3 1.5 1.6.3-1.2.9-2.2 1.7-2.9 0 1.2.5 2 1 2.8.4.6.7 1.2.7 2.1 0 1.6-1.2 2.7-3.8 2.7z"/></symbol>
<symbol id="i-home" viewBox="0 0 24 24"><path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/></symbol>
</defs></svg>`;

/* الشرطُ الذي يُبطله «وضع الهاتف» في الديمو: كلُّ قاعدةِ حاسوبٍ تبدأ به. */
const W = 'html:not([data-device="phone"])';
const DESKTOP_CSS = `
/* ── الحاسوب ─────────────────────────────────────────────────────────────
   يُقرَّر مرةً بعرض النافذة (٩٦٠px فأكثر) وبالشاشة (الرئيسية فقط)، لا بوصول بياناتٍ متأخرة، فلا تقفز الصفحة بعد الرسم.
   النماذج (الدخول، الإعداد، الرغبات) تبقى عموداً ضيقاً في الوسط؛ والرئيسية عمودان: ما يُفعل الآن، وبجانبه البقية.
   data-device="phone" (الديمو وحده) يُلغي كلَّ هذا ويعرض الصفحة بعرض الهاتف. */
.devbtn{display:none;place-items:center;inline-size:44px;block-size:44px;padding:0;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--accent);cursor:pointer}
.devbtn:hover,.devbtn:focus-visible{border-color:var(--brass)}
.devbtn .i{inline-size:19px;block-size:19px}
@media (min-width:960px){
.devbtn{display:inline-grid}
html[data-device="phone"] body{background:radial-gradient(120% 60% at 100% 0,var(--accent-soft) 0,transparent 55%),var(--soft)}
html[data-device="phone"] .app{margin-block:20px;min-block-size:calc(100dvh - 40px);padding-inline:18px;border:1px solid var(--line-strong);border-radius:34px;background:var(--bg);box-shadow:0 30px 70px -34px rgba(19,24,23,.5)}
${W} .app[data-view="home"]{max-inline-size:1160px;padding-inline:28px}
${W} .app[data-view="home"] header.top{min-block-size:68px;padding-block:10px}
${W} .app[data-view="home"] .hero.me{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:center;gap:28px;padding:26px 32px;border-radius:30px}
${W} .app[data-view="home"] .hero.me .kpis>div:not(:last-child) b{font-size:34px}
${W} .app[data-view="home"] .hero.me .hl{font-size:24px}
${W} .app[data-view="home"] .hero.me>.row,${W} .app[data-view="home"] .hero.me>.hl,${W} .app[data-view="home"] .hero.me>.rn{grid-column:1}
${W} .app[data-view="home"] .hero.me>.kpis{grid-column:2;grid-row:1/span 3;align-self:center}
${W} .app[data-view="home"] .hero.me{padding-block-end:48px}
${W} .pane[data-pane="now"]>#nextStep{grid-column:1/-1;grid-row:1;margin-block-start:-40px;margin-inline:24px;grid-template-columns:auto minmax(0,1fr) auto}
${W} .pane[data-pane="now"]>#nextStep .btn{grid-column:auto;inline-size:auto;padding-inline:26px}
${W} .app[data-view="home"] .hero.me .kpis small{font-size:12.5px}
${W} .app[data-view="home"] .pane[data-pane="now"]{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:18px;align-items:start;margin-block-start:18px}
${W} .pane[data-pane="now"] .card{margin-block-start:0}
${W} .pane[data-pane="now"]>#visitChanges{grid-column:1}
${W} .pane[data-pane="now"]>#noticesTop{grid-column:1}
${W} .pane[data-pane="now"]>#primarySlot{grid-column:1}
${W} .pane[data-pane="now"]>#later{grid-column:2;grid-row:2/span 6;margin-block-start:0}
${W} .pane[data-pane="now"]>#adx-me-box{grid-column:1/-1}
${W} .pane[data-pane="now"] #primarySlot{display:grid;gap:18px}
${W} .pane[data-pane="now"] #laterBody{display:grid;gap:18px}
${W} .pane[data-pane="now"] #laterBody>:empty{display:none}
${W} .pane[data-pane="now"] #primarySlot>:empty:not(.skel){display:none}
${W} .pane[data-pane="now"] #noticesTop:empty{display:none}
${W} .pane[data-pane="now"] #visitChanges:empty{display:none}
${W} #laterBody>:first-child{margin-block-start:0}
${W} details.later>summary{display:none}
${W} .app[data-view="home"] .pane[data-pane="plan"]{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px;align-items:start;margin-block-start:18px}
${W} .pane[data-pane="plan"]>#advice{grid-column:1;grid-row:1/span 4}
${W} .pane[data-pane="plan"]>section{grid-column:2}
${W} .pane[data-pane="plan"]>details{grid-column:2}
${W} .pane[data-pane="plan"] .card{margin-block-start:0}
${W} .pane[data-pane="plan"] .km{margin-block-start:0}
${W} .pane[data-pane="plan"] .kc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
${W} .km-seg{top:80px}
${W} .app[data-view="home"] .pane[data-pane="me"]{display:grid;gap:16px;max-inline-size:620px;margin:18px auto 0}
${W} .pane[data-pane="me"] .card{margin-block-start:0}
${W} header.top nav.tabs{flex:0 1 340px;max-inline-size:340px;margin:0;box-shadow:none;background:var(--soft);border-color:transparent;border-radius:18px;padding:4px}
${W} header.top nav.tabs button{min-block-size:48px}
${W} .app[data-view="home"] header.top{position:sticky;inset-block-start:0;z-index:35;margin-inline:-28px;padding-inline:28px;background:var(--bg);box-shadow:0 0 0 100vmax var(--bg);clip-path:inset(0 -100vmax)}
${W} .dock:empty{display:none}
${W} .kbar{inset-block-end:20px}
${W} .toast{inset-block-end:28px}
${W} .scrim{align-items:center}
${W} .sheet{border-radius:28px;max-block-size:88dvh;padding-block-end:22px}
${W} .kd{inset-block:6vh auto;border-radius:28px;max-block-size:88vh}
}
`;

export const STUDENT_HOME_CSS = `
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
:root{${PUBLIC_LIGHT_VARS};--r:20px;--shadow:0 1px 2px rgba(19,24,23,.04),0 8px 24px -14px rgba(19,24,23,.2);--ease:cubic-bezier(.2,.7,.2,1);--gold:#85601f;--gold-soft:#f3ead9;--ok:#25684a;--ok-soft:#dfeee6;--note-ink:#6b4a14;--bar:#131817}
:root[data-theme="dark"]{${PUBLIC_DARK_VARS};--shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px -14px rgba(0,0,0,.6);--gold-soft:#2c2415;--ok:#6fd0a0;--ok-soft:#14291f;--note-ink:#ecd9ae;--bar:#0a0f0d}
:root[data-theme="dark"] :is(.crit,.kd-crit){background:#3a2418;color:#f6b794}
.thm{display:flex;justify-content:center;gap:4px;margin:6px auto 18px;padding:4px;inline-size:max-content;border:1px solid var(--line);border-radius:999px;background:var(--card)}
.thm button{min-block-size:36px;padding:0 16px;border:0;border-radius:999px;background:none;color:var(--muted);font-size:13px;font-weight:600;cursor:pointer}
.thm button[aria-pressed="true"]{background:var(--accent-soft);color:var(--accent)}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;min-height:100dvh;background:radial-gradient(120% 60% at 100% 0,var(--accent-soft) 0,transparent 55%),var(--bg);color:var(--ink);font-family:"Plex Arabic",-apple-system,"Segoe UI","Noto Sans Arabic",Tahoma,sans-serif;font-synthesis:none;-webkit-font-smoothing:antialiased;line-height:1.65;padding-bottom:env(safe-area-inset-bottom)}
button,input,textarea,select{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:10px}
.i{inline-size:20px;block-size:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.ltr{direction:ltr;unicode-bidi:isolate}
.sr{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.app{max-inline-size:520px;margin:0 auto;padding:0 16px 120px}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:max(18px,env(safe-area-inset-top)) 0 10px}
.mark{font-weight:600;font-size:12px;line-height:1;letter-spacing:0;color:var(--brass)}
.term{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-size:12.5px;color:var(--dim)}
.term .i{inline-size:14px;block-size:14px;color:var(--accent)}
.topr{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;min-inline-size:0}
header.top{flex-wrap:wrap}
.jrn{display:inline-flex;align-items:center;gap:6px;min-block-size:44px;padding:5px 13px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-size:12.5px;font-weight:700;color:var(--ink,inherit);text-decoration:none;transition:border-color .2s,transform .2s}
.jrn:hover,.jrn:focus-visible{border-color:var(--brass);outline:none;transform:translateY(-1px)}
.jrn .i{inline-size:15px;block-size:15px;color:var(--brass)}
/* على الهاتف: «عن النظام» أيقونةٌ وحدها (التسمية باقية لقارئ الشاشة)، فتبقى شرائح الرأس في سطرٍ واحد. */
@media (max-width:430px){.jrn{padding:6px 8px;min-inline-size:44px;min-block-size:44px;justify-content:center}.jrn>span{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.jrn .i{inline-size:17px;block-size:17px}}

/* ── بطاقات ── */
.hero{display:grid;gap:12px;padding:22px 20px;border-radius:26px;color:#fff;background:linear-gradient(155deg,#1f6b5c 0%,#164f44 70%);box-shadow:0 18px 36px -22px rgba(22,79,68,.7);position:relative;overflow:hidden}
.hero::after{content:"";position:absolute;inset-block-start:-40px;inset-inline-end:-40px;inline-size:150px;block-size:150px;border-radius:50%;background:radial-gradient(closest-side,rgba(199,155,95,.35),transparent)}
.hero .disc{inline-size:54px;block-size:54px;border-radius:18px;display:grid;place-items:center;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22)}
.hero .disc .i{inline-size:28px;block-size:28px}
.hero h1{margin:0;font-size:28px;line-height:1.3;font-weight:700}
.hero p{margin:0;color:rgba(255,255,255,.92);font-size:15px}
.phase{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.12);font-size:13.5px;line-height:1.5}
.phase .i{color:#e7c590}
.card{margin-block-start:14px;padding:18px;border-radius:var(--r);background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);display:grid;gap:14px}
.card h2{margin:0;font-size:17px;line-height:1.4;font-weight:700;display:flex;align-items:center;gap:10px}
.card h2 .b{inline-size:36px;block-size:36px;border-radius:12px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);flex:none}
.card h2 .chip{margin-inline-start:auto;flex:none;white-space:nowrap}
.chip{display:inline-flex;align-items:center;gap:5px;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;background:var(--soft);color:var(--dim)}
.chip.gold{background:var(--gold-soft);color:var(--gold)}
.chip.ok{background:var(--ok-soft);color:var(--ok)}
.muted{color:var(--muted);font-size:13px;margin:0;line-height:1.7}
.lead{margin:0;font-size:14.5px;color:var(--ink)}

/* ── حقول وأزرار ── */
.field{display:grid;gap:8px}
.field>label,.lbl{font-size:13.5px;font-weight:600;color:var(--ink)}
.inp{inline-size:100%;min-block-size:56px;padding:10px 16px;border:1.5px solid var(--line-strong);border-radius:16px;background:var(--card);font-size:18px;outline:none;transition:border-color .15s,box-shadow .15s}
.inp:focus{border-color:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 16%,transparent)}
.civil{letter-spacing:.14em;text-align:center;font-variant-numeric:tabular-nums;font-size:22px;direction:ltr}
.hint{min-block-size:1.5em;margin:0;font-size:12.5px;color:var(--muted);text-align:center}
.hint.ok{color:var(--ok)}.hint.bad{color:var(--bad)}
.btn{display:flex;align-items:center;justify-content:center;gap:9px;inline-size:100%;min-block-size:56px;padding:10px 18px;border:0;border-radius:18px;background:var(--accent);color:var(--on-accent);font-size:17px;font-weight:700;cursor:pointer;box-shadow:0 10px 22px -14px rgba(22,79,68,.9);transition:transform .12s var(--ease),opacity .15s}
.btn:active{transform:scale(.985)}
.btn:disabled{opacity:.42;box-shadow:none;cursor:not-allowed}
.btn.alt{background:var(--card);color:var(--ink);border:1.5px solid var(--line-strong);box-shadow:none}
.btn.danger{background:var(--bad)}
.btn.small{min-block-size:44px;font-size:15px;border-radius:14px}
.link{min-block-size:44px;border:0;background:none;color:var(--accent);font-weight:600;font-size:14px;cursor:pointer;padding:8px;text-decoration:underline;text-underline-offset:3px}
.row{display:flex;align-items:center;gap:10px}
.row.between{justify-content:space-between}
.case-row{padding:12px 0;border-top:1px solid var(--line);display:grid;gap:5px}.case-row:first-of-type{border-top:0;padding-top:0}.case-row .case-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.case-row .case-head b{font-size:14px}.case-row .ref{font:600 12px/1.4 ui-monospace,monospace;direction:ltr;color:var(--muted)}.case-row .case-courses{display:flex;flex-wrap:wrap;gap:6px}.case-row .case-course{padding:3px 8px;border-radius:9px;background:var(--card2);font-size:12px}.case-row .case-detail{font-size:12.5px;color:var(--muted);margin:0}
.err{padding:11px 14px;border-radius:14px;background:var(--bad-soft);color:var(--bad);font-size:13.5px;font-weight:600}
.note{display:flex;gap:9px;align-items:flex-start;padding:11px 13px;border-radius:14px;background:var(--gold-soft);color:var(--note-ink);font-size:13px;line-height:1.7}
.note .i{margin-block-start:2px}
.priv{display:flex;align-items:center;justify-content:center;gap:7px;margin:4px 0 0;font-size:12px;color:var(--muted);text-align:center}
.priv .i{inline-size:15px;block-size:15px;color:var(--accent)}

/* ── خانات الرمز ── */
.otpw{position:relative}
.otp{display:flex;gap:8px;direction:ltr;justify-content:center}
.otp i{flex:1;max-inline-size:52px;block-size:58px;border-radius:14px;border:1.5px solid var(--line-strong);display:grid;place-items:center;font:600 24px/1 inherit;font-family:inherit;font-style:normal;background:var(--card)}
.otp i.on{border-color:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 16%,transparent)}
.otp i.fill{border-color:color-mix(in srgb,var(--accent) 45%,var(--line-strong))}
.otpw input{position:absolute;inset:0;inline-size:100%;block-size:100%;opacity:0;font-size:16px;border:0;background:transparent;direction:ltr}

/* ── مفاتيح ── */
.sw{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;background:var(--card2);border:1px solid var(--line);cursor:pointer;text-align:start;inline-size:100%}
.sw .t{flex:1;display:grid;gap:1px;font-size:14px;font-weight:600}
.sw .t small{font-weight:400;color:var(--muted);font-size:12px}
.sw .tg{inline-size:46px;block-size:28px;border-radius:99px;background:var(--line-strong);position:relative;flex:none;transition:background .18s}
.sw .tg::after{content:"";position:absolute;inset-block-start:3px;inset-inline-start:3px;inline-size:22px;block-size:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .18s var(--ease)}
.sw[aria-checked="true"] .tg{background:var(--accent)}
.sw[aria-checked="true"] .tg::after{transform:translateX(-18px)}
.chk{display:flex;gap:12px;align-items:flex-start;font-size:13.5px;line-height:1.7;cursor:pointer}
.chk input{inline-size:22px;block-size:22px;flex:none;accent-color:var(--accent);margin-block-start:2px}

/* ── خطوات ── */
.steps{display:flex;gap:8px;align-items:center;margin:6px 0 4px}
.steps i{flex:1;block-size:6px;border-radius:99px;background:var(--line-strong)}
.steps i.on{background:var(--accent)}
.steps i.now{background:var(--brass)}
.h2{margin:14px 0 4px;font-size:22px;line-height:1.4;font-weight:700}

/* ── قوائم الاختيار ── */
.list{display:grid;gap:8px}
.opt{display:flex;align-items:center;gap:12px;padding:12px 14px;min-block-size:56px;border-radius:16px;border:1.5px solid var(--line);background:var(--card);cursor:pointer;text-align:start;inline-size:100%;transition:border-color .15s,background .15s}
.opt:hover{border-color:var(--line-strong)}
.opt[aria-pressed="true"],.opt[aria-checked="true"]{border-color:var(--accent);background:var(--accent-soft)}
/* يخفت العنوان والرمز فقط (لون لا شفافية)، ويبقى السببُ بلونه الكامل فيُقرأ. */
.opt.locked{cursor:not-allowed}.opt.locked .tx b,.opt.locked .code{color:var(--muted)}.opt.locked .box{background:transparent;border-style:dashed}.lk{color:var(--gold);font-weight:600}
.opt .tx{flex:1;min-inline-size:0;display:grid;gap:2px}
.opt .tx b{font-size:14.5px;font-weight:600;line-height:1.5}
.opt .tx small{color:var(--muted);font-size:12px}
.opt .box{inline-size:26px;block-size:26px;border-radius:9px;border:2px solid var(--line-strong);display:grid;place-items:center;flex:none;color:transparent;background:var(--card)}
.opt[aria-checked="true"] .box{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.opt .box .i{inline-size:16px;block-size:16px;stroke-width:2.6}
.opt .code{font:600 12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--accent);direction:ltr;unicode-bidi:isolate}
.opt.off .tx b,.opt.off .code{color:var(--muted)}
.grp{margin:10px 2px 2px;font-size:12.5px;font-weight:700;color:var(--brass);letter-spacing:.02em}
.track-picks{display:grid;gap:9px;margin-block-start:14px}
.grad-estimate{padding-block-start:8px;border-block-start:1px solid var(--line)}
.srch{position:relative}
.srch .i{position:absolute;inset-inline-start:14px;inset-block-start:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
.srch .inp{padding-inline-start:44px;font-size:16px}
.seg{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px}
.seg::-webkit-scrollbar{display:none}
.seg button{flex:none;min-block-size:44px;min-inline-size:48px;padding:0 14px;border:1.5px solid var(--line);border-radius:14px;background:var(--card);font-size:15px;font-weight:600;cursor:pointer;font-variant-numeric:tabular-nums}
.seg button[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.seg.fit button{flex:1 1 0;min-inline-size:0;padding:0 4px}
.tags{display:flex;flex-wrap:wrap;gap:8px}
.tag{display:inline-flex;align-items:center;gap:8px;min-block-size:44px;padding:0 14px;border:1.5px solid var(--line);border-radius:999px;background:var(--card);font-size:13.5px;cursor:pointer}
.tag[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.tag .i{inline-size:18px;block-size:18px}

/* ── رحلة الفصل ── */
.track{list-style:none;margin:0;padding:4px 2px 8px;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(116px,1fr);overflow-x:auto;overscroll-behavior-inline:contain;scroll-snap-type:x proximity;scrollbar-width:thin;direction:rtl}
.track.ov{-webkit-mask-image:linear-gradient(to left,#000 calc(100% - 22px),transparent);mask-image:linear-gradient(to left,#000 calc(100% - 22px),transparent)}
.track::-webkit-scrollbar{display:none}
.stp{position:relative;display:grid;justify-items:center;align-content:start;gap:5px;padding-inline:6px;text-align:center;min-inline-size:0;scroll-snap-align:center}
.stp::before{content:"";position:absolute;inset-block-start:17px;inset-inline-start:50%;inset-inline-end:-50%;block-size:2px;background:var(--line-strong)}
.stp:last-child::before{display:none}
.stp.done::before{background:var(--accent)}
.stp .d{position:relative;z-index:1;inline-size:34px;block-size:34px;border-radius:50%;display:grid;place-items:center;background:var(--card);border:2px solid var(--line-strong);color:var(--muted)}
.stp .d .i{inline-size:16px;block-size:16px}
.stp.done .d{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.stp.now .d{background:var(--gold-soft);border-color:var(--brass);color:var(--gold);box-shadow:0 0 0 4px color-mix(in srgb,var(--brass) 16%,transparent)}
.stp.unset .d{border-style:dashed;background:transparent}
.stp b{inline-size:100%;max-inline-size:118px;font-size:12px;font-weight:700;line-height:1.4;overflow-wrap:normal;word-break:keep-all;hyphens:none;text-wrap:balance}
.stp.unset b{color:var(--muted);font-weight:500}
.stp small{font-size:12px;color:var(--muted);line-height:1.4}
@media(max-width:1100px){
  .track{grid-auto-flow:row;grid-template-columns:minmax(0,1fr);grid-auto-rows:min-content;grid-auto-columns:auto;gap:0;overflow:visible;padding:4px 0 8px;scroll-snap-type:none;mask-image:none;-webkit-mask-image:none}
  .stp{inline-size:100%;box-sizing:border-box;grid-template-columns:34px minmax(0,1fr);grid-template-rows:auto auto;justify-items:start;align-items:center;column-gap:12px;row-gap:2px;padding:8px 2px;text-align:start;scroll-snap-align:none;background:transparent!important;border:0!important;border-radius:0!important;box-shadow:none!important}
  .stp::before{inset-block-start:42px;inset-block-end:-8px;inset-inline-start:18px;inset-inline-end:auto;inline-size:2px;block-size:auto}
  .stp .d{grid-column:1;grid-row:1/3}
  .stp b{grid-column:2;grid-row:1;max-inline-size:none;font-size:13px}
  .stp small{grid-column:2;grid-row:2}
}
/* Timeline stages fit the narrow student card as complete labels; no sideways scroll. */

/* ── حلقة التقدم ── */
.ring{position:relative;inline-size:76px;block-size:76px;flex:none}
.ring svg{inline-size:100%;block-size:100%;transform:rotate(90deg) scaleX(-1)}
.ring circle{fill:none;stroke-width:8;stroke-linecap:round}
.ring .bg{stroke:var(--soft)}
.ring .fg{stroke:var(--accent);transition:stroke-dashoffset .9s var(--ease)}
.ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:19px;font-variant-numeric:tabular-nums}
.big{font-size:30px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.big small{font-size:14px;font-weight:500;color:var(--muted)}
.tk{position:relative;padding:0;overflow:hidden;gap:0}
.tk .hd{display:flex;align-items:center;gap:14px;padding:18px;background:linear-gradient(135deg,var(--accent-soft),var(--card))}
.tk .win{flex:none;inline-size:64px;block-size:64px;border-radius:18px;background:var(--accent);color:var(--on-accent);display:grid;place-items:center;align-content:center;line-height:1;box-shadow:0 8px 18px -10px var(--accent)}
.tk .win b{font-size:28px;font-weight:700;font-variant-numeric:tabular-nums}
.tk .win small{font-size:12px;opacity:.85;margin-block-start:2px}
.tk .hd .tx{display:grid;gap:3px;min-inline-size:0}
.tk .hd .tx b{font-size:16px}
.tk .perf{position:relative;block-size:0;border-block-start:2px dashed var(--line-strong);margin-inline:18px}
.tk .perf:before,.tk .perf:after{content:"";position:absolute;inset-block-start:-11px;inline-size:20px;block-size:20px;border-radius:50%;background:var(--bg);border:1px solid var(--line)}
.tk .perf:before{inset-inline-start:-29px}.tk .perf:after{inset-inline-end:-29px}
.tk .bd{padding:18px;display:grid;gap:12px}
.tk .ln,.adv .ln{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--soft)}
.tk .ln .ic,.adv .ln .ic{flex:none;inline-size:34px;block-size:34px;border-radius:11px;display:grid;place-items:center;background:var(--card);color:var(--accent)}
.tk .ln .tx,.adv .ln .tx{flex:1;min-inline-size:0;display:grid;gap:2px}
.tk .ln .tx b,.adv .ln .tx b{font-size:14px;font-weight:600;line-height:1.5}
.tk .ln .tx small,.adv .ln .tx small{color:var(--muted);font-size:12px;line-height:1.6}
.tk .ln .code,.adv .ln .code{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--accent);direction:ltr;unicode-bidi:isolate;white-space:nowrap;flex:none}
.tk .plan-context{margin:0;padding:10px 12px;border-radius:13px;background:var(--accent-soft);color:var(--dim);font-size:12px;line-height:1.7}
.tk .demo-plan-guide{display:grid;gap:4px;padding:12px 13px;border:1px solid var(--line);border-radius:14px;background:var(--card2);font-size:12px;line-height:1.7;color:var(--dim)}.tk .demo-plan-guide b{font-size:13px;color:var(--accent)}
.tk .seg[data-seg="plan"] button{white-space:nowrap;font-size:13px}
.tk .tt{display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap}
.tk .u{font-variant-numeric:tabular-nums;font-weight:700;color:var(--ink)}
.tk .bar{block-size:8px;border-radius:99px;background:var(--soft);overflow:hidden}
.tk .bar i{display:block;block-size:100%;border-radius:99px;background:var(--accent)}
.chip.warn{background:var(--gold-soft);color:var(--gold)}
.idn .ic{flex:none;inline-size:42px;block-size:42px;border-radius:14px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}
.idn .tx{flex:1;min-inline-size:0;display:grid;gap:2px}.idn .tx b{font-size:15.5px}.idn .tx small{color:var(--muted);font-size:12px;line-height:1.6}
.idn .link{flex:none;font-size:12.5px}
.nt{padding:14px;gap:8px}
.nt h2{margin-block-end:2px}
.nt .it{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:var(--soft);cursor:pointer;border:0;inline-size:100%;text-align:start;font:inherit;color:inherit;min-block-size:56px}
.nt .it .ic{flex:none;inline-size:36px;block-size:36px;border-radius:12px;display:grid;place-items:center;background:var(--card);color:var(--accent)}
.nt .it.action .ic{background:var(--accent);color:var(--on-accent)}
.nt .it.alert .ic{background:var(--bad);color:var(--on-accent)}
.nt .it.done .ic{background:var(--ok-soft);color:var(--ok)}
.nt .it .tx{flex:1;min-inline-size:0;display:grid;gap:1px}
.nt .it .tx b{font-size:14px;font-weight:600;line-height:1.5}
.nt .it .tx small{color:var(--muted);font-size:12px;line-height:1.6}
.nt .it .i.go{flex:none;color:var(--muted);inline-size:16px;block-size:16px}

.opt .tx small.need{color:var(--gold);display:flex;align-items:center;gap:5px;flex-wrap:wrap}.opt .tx small.need .i{inline-size:13px;block-size:13px}
.rp .ln{display:grid;gap:10px;padding:12px;border-radius:14px;background:var(--soft)}
.rp .ln .top{display:flex;align-items:center;gap:10px}
.rp .ln .top b{flex:1;min-inline-size:0;font-size:14.5px;line-height:1.5}
.rp .ln .why{display:flex;gap:6px;flex-wrap:wrap}
.rp .why button{min-block-size:44px;padding:0 12px;border-radius:12px;border:1.5px solid var(--line);background:var(--card);font:inherit;font-size:13px;cursor:pointer}
.rp .why button[aria-pressed="true"]{border-color:var(--bad);background:var(--bad);color:var(--on-accent)}
.rp .yn{display:flex;gap:6px;flex:none}
.rp .yn button{min-block-size:44px;padding:0 14px;border-radius:14px;border:1.5px solid var(--line);background:var(--card);font:inherit;font-size:14px;font-weight:600;cursor:pointer}
.rp .yn button[data-v="registered"][aria-pressed="true"]{background:var(--ok);border-color:var(--ok);color:var(--on-accent)}
.rp .yn button[data-v="stuck"][aria-pressed="true"]{background:var(--bad);border-color:var(--bad);color:var(--on-accent)}
.rp .help{display:grid;gap:10px;padding:14px;border-radius:16px;border:1.5px dashed var(--line-strong)}
.rp .ref{font:700 22px ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;direction:ltr;text-align:center;padding:12px;border-radius:14px;background:var(--accent-soft);color:var(--accent)}

.tk .fine{font-size:12px;color:var(--muted);line-height:1.7;margin:0}
.tk .ticket-alt{display:grid;gap:5px;margin-inline-start:46px;margin-block-start:-7px}
.tk .ticket-alt label{font-size:12px;color:var(--muted)}
.tk .ticket-alt .inp{min-block-size:44px;padding:8px 11px;font-size:12px}
@media(max-width:580px){.tk .ticket-alt{margin-inline-start:0}.tk .ln,.adv .ln{gap:8px;padding:9px}.tk .ln{display:grid;grid-template-columns:34px minmax(0,1fr);align-items:start;column-gap:9px;row-gap:5px}.tk .ln .ic{grid-column:1;grid-row:1/4}.tk .ln .tx{grid-column:2;grid-row:1}.tk .ln .tx b,.tk .ln .tx small{overflow-wrap:anywhere}.tk .ln .chip.warn{grid-column:2;justify-self:start}.tk .ln .code{grid-column:2;justify-self:end}}


/* ── شريط سفلي لاصق ── */
.dock{position:fixed;inset-inline:0;inset-block-end:0;z-index:20;padding:10px 16px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(180deg,transparent,var(--bg) 28%);pointer-events:none}
.dock>div{max-inline-size:520px;margin:0 auto;display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:22px;background:var(--card);border:1px solid var(--line);box-shadow:0 14px 30px -16px rgba(19,24,23,.45);pointer-events:auto}
.dock .ring{inline-size:48px;block-size:48px}
.dock .ring circle{stroke-width:7}
.dock .ring b{font-size:12px}
.dock .meta{flex:1;min-inline-size:0;display:grid;font-size:13px;line-height:1.4}
.dock .meta b{font-size:15px}
.dock .btn{inline-size:auto;min-inline-size:132px;min-block-size:48px;font-size:15px;border-radius:15px}

/* ── ورقة سفلية ── */
.scrim{position:fixed;inset:0;z-index:60;background:rgba(10,24,17,.5);display:flex;align-items:flex-end;justify-content:center}
.sheet{inline-size:min(100%,520px);max-block-size:92dvh;overflow:auto;background:var(--card);border-radius:28px 28px 0 0;padding:10px 18px calc(20px + env(safe-area-inset-bottom));display:grid;gap:14px;animation:up .26s var(--ease)}
.grab{inline-size:42px;block-size:5px;border-radius:5px;background:var(--line-strong);margin:0 auto}
.sheet h3{margin:0;font-size:19px}
/* تبقى نافذة إضافة مقرر أقصر من الشاشة: حيزٌ واضح للمس خارجها. */
.sheet.pool-sheet{max-block-size:calc(100vh - 64px);max-block-size:calc(100dvh - 64px);overscroll-behavior:contain}
.pool-sheet-head{position:sticky;inset-block-start:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:10px;min-block-size:52px;margin-block-start:-10px;padding:10px 0 6px;background:var(--card)}
.pool-sheet-head h3{min-inline-size:0;flex:1}
.pool-sheet-close{display:grid;place-items:center;flex:none;inline-size:44px;block-size:44px;border-radius:14px;border:1px solid var(--line-strong);background:var(--card2);color:var(--ink);font-size:27px;line-height:1;cursor:pointer}
@keyframes up{from{transform:translateY(40px);opacity:.5}to{transform:none;opacity:1}}
.toast{position:fixed;inset-inline:16px;inset-block-end:calc(96px + env(safe-area-inset-bottom));z-index:80;margin:0 auto;max-inline-size:420px;padding:12px 16px;border-radius:16px;background:var(--ink);color:var(--bg);font-size:14px;box-shadow:0 14px 30px -14px rgba(0,0,0,.5);animation:up .22s var(--ease)}
.toast.bad{background:var(--bad)}
.skel{block-size:150px;border-radius:var(--r);background:linear-gradient(100deg,var(--soft) 30%,var(--card) 50%,var(--soft) 70%);background-size:200% 100%;animation:sh 1.2s linear infinite;margin-block-start:14px}
@keyframes sh{to{background-position:-200% 0}}
details.more>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;color:var(--accent);min-block-size:44px}
details.more>summary::-webkit-details-marker{display:none}
details.more[open]>summary .i{transform:rotate(180deg)}
.fade{animation:fade .4s var(--ease) both}
@keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}

/* ── الرئيسية: بطاقة «أين أنا» ── */
.hero.me{gap:16px;padding:20px}
.hero.me .ring .bg{stroke:rgba(255,255,255,.16)}
.hero.me .ring .fg{stroke:#e7c590}
.hero.me .ring b{color:#fff}
.hero.me .who{flex:1;min-inline-size:0;display:grid;gap:2px}
.hero.me .who small{font-size:13px;color:rgba(255,255,255,.9)}
.hero.me .who h1{font-size:19px;line-height:1.4}
.hero.me .who span{font-size:13px;color:rgba(255,255,255,.9)}
.ghost{flex:none;inline-size:44px;block-size:44px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;display:grid;place-items:center;cursor:pointer;align-self:start}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);border-radius:16px;background:rgba(255,255,255,.1);position:relative;z-index:1}
.kpis>div{display:grid;justify-items:center;gap:1px;padding:10px 4px;text-align:center}
.kpis>div+div{border-inline-start:1px solid rgba(255,255,255,.14)}
.kpis b{font-size:18px;line-height:1.3;font-variant-numeric:tabular-nums}
.kpis b.w{font-size:14px;font-weight:700;line-height:1.5;color:rgba(255,255,255,.92)}
.hero.me .kpis>div:not(:last-child) b{font-size:30px;font-weight:800;line-height:1.2}
.hero.me{padding-block-end:34px}
.hero.me .hl{margin:0;font-size:21px;font-weight:700;line-height:1.5;color:#fff;position:relative;z-index:1}
.hero.me .hl b{color:#e7c590;font-size:26px;font-variant-numeric:tabular-nums}
.hero.me .rn{font-size:12px;line-height:1.7;color:rgba(255,255,255,.88);position:relative;z-index:1}
.next{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:12px 14px;margin-block-start:-22px;margin-inline:10px;padding:14px 16px;border-radius:22px;background:linear-gradient(180deg,var(--gold-soft),var(--card) 70%);border:1px solid var(--line);border-block-start:3px solid var(--brass);box-shadow:var(--shadow);position:relative;z-index:2}
.next[hidden]{display:none}
.next .nb{inline-size:42px;block-size:42px;border-radius:14px;display:grid;place-items:center;background:var(--card);color:var(--accent);border:1px solid var(--line)}
.next .nb .i{inline-size:22px;block-size:22px}
.next .nt{display:grid;gap:1px;min-inline-size:0}
.next .nt small{font-size:12px;font-weight:700;color:var(--gold)}
.next .nt b{font-size:17px;line-height:1.5}
.next .nt span{font-size:13px;color:var(--muted);line-height:1.6}
.next .btn{grid-column:1/-1;inline-size:100%}
.kpis small{font-size:12px;color:rgba(255,255,255,.88)}
.pane>.card:first-child,.pane>div:first-child>.card{margin-block-start:14px}
details.how{margin:10px 4px 0}
details.how>summary{color:var(--dim);font-weight:500;font-size:13px}
details.how[open]>summary .i{transform:none}
details.how p{margin:0}
details.later{margin-block-start:14px}
details.later>summary{justify-content:center;border:1.5px dashed var(--line-strong);border-radius:16px;background:var(--card);min-block-size:52px}
#laterBody>:first-child{margin-block-start:14px}
.lvq{margin-block-start:12px}.lvh{display:flex;align-items:center;justify-content:space-between;gap:10px}.lvh .link{padding:4px 8px;min-block-size:44px;font-size:13px}
.peer{display:inline-flex;align-items:center;gap:5px;color:var(--accent);font-size:12px;font-weight:600}.peer .i{inline-size:13px;block-size:13px}
.wi{display:grid;gap:12px}.wi .lead{font-weight:600}
.fine-more>summary{min-block-size:32px;font-size:12.5px;color:var(--muted);margin-block-start:-8px}
.fine-more p{margin:0}

/* ── ألسنة سفلية ── */
.tabs{max-inline-size:360px;margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:6px;border-radius:22px;background:var(--card);border:1px solid var(--line);box-shadow:0 14px 30px -16px rgba(19,24,23,.45);pointer-events:auto}
.tabs button{position:relative;display:grid;justify-items:center;gap:2px;min-block-size:54px;padding:6px 4px;border:0;border-radius:16px;background:none;color:var(--muted);font-size:12px;font-weight:600;cursor:pointer;transition:background .15s,color .15s}
.tabs button .i{inline-size:22px;block-size:22px}
.tabs button[aria-selected="true"]{background:var(--accent-soft);color:var(--accent)}
.tabs .dot{position:absolute;inset-block-start:8px;inset-inline-end:calc(50% - 18px);inline-size:9px;block-size:9px;border-radius:50%;background:var(--brass);box-shadow:0 0 0 2px var(--card)}

/* ── ملفي: ثلاث أزرار أيقونية ── */
.acts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.act{display:grid;justify-items:center;gap:6px;padding:14px 6px;border-radius:16px;border:1px solid var(--line);background:var(--card2);font-size:13px;font-weight:600;cursor:pointer}
.act .i{inline-size:22px;block-size:22px;color:var(--accent)}
.act.bad .i{color:var(--bad)}
.opt .pk{flex:none;inline-size:40px;block-size:40px;border-radius:12px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}
.opt>.i:last-child{color:var(--muted)}

/* ── جدولي الأسبوعي ── */
.fine{font-size:12px;color:var(--muted);line-height:1.7;margin:0}
.chip .i{inline-size:14px;block-size:14px}
.seg.sm2 button{min-block-size:44px;font-size:13.5px}
.wk{display:grid;gap:4px}
.wk-h,.wk-body{display:grid;grid-template-columns:24px repeat(5,minmax(0,1fr));gap:3px}
.wk-h{font-size:11px;font-weight:700;color:var(--muted);text-align:center}
.wk-hrs{display:grid;grid-auto-rows:var(--h);font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums}
.wk-hrs i{font-style:normal;text-align:center;transform:translateY(-6px)}
.wk-col{position:relative;block-size:calc(var(--rows)*var(--h));border-radius:10px;background:repeating-linear-gradient(to bottom,transparent 0,transparent calc(var(--h) - 1px),var(--line) calc(var(--h) - 1px),var(--line) var(--h)),var(--card2);overflow:hidden}
.wk-b{position:absolute;inset-inline:2px;border:0;border-radius:8px;padding:3px 4px;background:var(--c);color:#fff;font-family:inherit;text-align:start;overflow:hidden;cursor:pointer;display:grid;align-content:start;gap:0;line-height:1.3;transition:opacity .15s,box-shadow .15s}
.wk-b b{font-size:11px;font-weight:700}
.wk-b span{font-size:11px;font-weight:500;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.wk-tr{position:absolute;inset-block-end:2px;inset-inline-end:2px;inline-size:16px;block-size:16px;border-radius:50%;display:grid;place-items:center;background:#fff;color:var(--c);box-shadow:0 0 0 1px rgba(0,0,0,.12)}
.wk-tr .i{inline-size:11px;block-size:11px}
.tk small.tk-tr{display:flex;align-items:center;gap:5px;color:var(--muted)}
.tk small.tk-tr .i{inline-size:13px;block-size:13px;flex:none}
.wk-b.sel{box-shadow:0 0 0 2px var(--card),0 0 0 4px var(--c);z-index:2}
.wk-b.dim{background:color-mix(in srgb,var(--c) 30%,var(--card));color:var(--ink)}
.wk-b.ghost{background:color-mix(in srgb,var(--c) 12%,var(--card));color:var(--ink);border:1.5px dashed var(--c);z-index:1}
.wk-b.ghost.bad{border-color:var(--bad);background:var(--bad-soft);color:var(--bad)}
.wk-sel{display:grid;gap:8px;padding:12px;border-radius:16px;background:var(--soft);border-inline-start:4px solid var(--c)}
.wk-sel .code{font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--accent);direction:ltr}
.chps{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.chp{min-block-size:44px;padding:0 12px;border:1.5px solid var(--line);border-radius:999px;background:var(--card);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.chp.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.chp.bad{border-color:var(--bad);color:var(--bad)}
.chp.on.bad{background:var(--bad);color:var(--on-accent)}

/* ── مقترحي ── */
.stp .d.num{font-weight:700;font-size:14px;font-variant-numeric:tabular-nums}
.stp.goal .d{background:var(--ok-soft);border-color:var(--ok);color:var(--ok)}
.stp.goal b{color:var(--ok)}
.adv .track{margin-block:4px}
.offrow{display:flex;align-items:center;gap:14px;padding-block-start:12px;border-block-start:1px solid var(--line)}
.offrow .ring{inline-size:56px;block-size:56px}.offrow .ring b{font-size:14px}
.offt{display:grid;gap:1px}.offt b{font-size:16px}.offt b small{font-size:13px;font-weight:500;color:var(--muted)}
.adv .lead.big{font-size:17px;font-weight:700;line-height:1.6}
.adv .ln .tx small{color:var(--accent);font-weight:600}
.adv .ln .tx b{font-size:14.5px}

/* ── الرغبات: بطاقاتٌ تُمرَّر ── */
.wz .sl{display:grid;gap:12px;animation:fade .3s var(--ease) both}
.wz .lbl{font-size:15px}
.bignum{display:flex;align-items:baseline;justify-content:center;gap:8px}
.bignum b{font-size:56px;line-height:1;font-variant-numeric:tabular-nums;color:var(--accent)}
.bignum small{font-size:15px;color:var(--muted)}
.wz .wl{max-block-size:44dvh;overflow:auto}
.dots{display:flex;gap:6px;justify-content:center}
.dots i{inline-size:22px;block-size:5px;border-radius:99px;background:var(--line-strong)}
.dots i.on{background:var(--accent)}.dots i.now{background:var(--brass);inline-size:34px}
#wcnt{display:flex;align-items:center;gap:6px;color:var(--ok)}

/* ── طلبٌ للقسم: بلاطات وورقة ── */
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}
.tile{display:grid;justify-items:center;align-content:start;gap:4px;padding:14px 6px 12px;border-radius:18px;border:1px solid var(--line);background:var(--card2);font:inherit;text-align:center;cursor:pointer;transition:transform .12s var(--ease),border-color .15s}
.tile:active{transform:scale(.97)}.tile:hover{border-color:var(--line-strong)}
.tile .ti,.upl .ti{inline-size:44px;block-size:44px;border-radius:14px;display:grid;place-items:center;background:var(--accent-soft);color:var(--accent)}
.tile .ti .i,.upl .ti .i{inline-size:22px;block-size:22px}
.tile b{font-size:13px;line-height:1.4}.tile small{font-size:12px;color:var(--muted)}
.tile.dim b{color:var(--muted)}.tile.dim .ti{background:var(--soft);color:var(--muted)}
.sheet .done{display:grid;justify-items:center;gap:6px;text-align:center;padding-block:10px}
.okc{inline-size:60px;block-size:60px;border-radius:50%;display:grid;place-items:center;background:var(--ok-soft);color:var(--ok)}
.okc .i{inline-size:28px;block-size:28px;stroke-width:2.4}
.sheet .ref{font:700 22px ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;direction:ltr;text-align:center;padding:10px 18px;border-radius:14px;background:var(--accent-soft);color:var(--accent)}
.gm{display:grid;gap:8px;padding:14px;border-radius:18px;background:var(--card2)}
.gm-top{display:flex;align-items:baseline;gap:8px}.gm-top b{font-size:34px;line-height:1;color:var(--accent);font-variant-numeric:tabular-nums}.gm-top small{color:var(--muted);font-size:13px}.gm-top .chip{margin-inline-start:auto}
.gm-bar{position:relative;block-size:12px;border-radius:99px;background:var(--line-strong);margin-inline-end:14px}
.gm-bar i{display:block;block-size:100%;border-radius:99px;background:var(--accent);transition:inline-size .8s var(--ease)}
.gm-flag{position:absolute;inset-inline-end:-14px;inset-block-start:50%;transform:translateY(-50%);inline-size:28px;block-size:28px;border-radius:50%;display:grid;place-items:center;background:var(--card);border:2px solid var(--brass);color:var(--gold)}
.gm-flag .i{inline-size:14px;block-size:14px}
.rsns{display:grid;gap:8px}
.rsn{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;border:1.5px solid var(--line);background:var(--card);font:inherit;font-size:14px;font-weight:600;text-align:start;cursor:pointer}
.rsn .i{color:var(--accent);flex:none}
.rsn[aria-checked="true"]{border-color:var(--accent);background:var(--accent-soft)}
.upl{display:grid;justify-items:center;gap:4px;padding:18px 12px;border-radius:18px;border:2px dashed var(--line-strong);background:var(--card2);cursor:pointer;text-align:center}
.upl b{font-size:14.5px}.upl small{color:var(--muted);font-size:12px}
#upst{display:grid;gap:6px;margin-block-start:6px}
.hint.ok{color:var(--ok)}
@keyframes pulse{0%{transform:scale(.9);opacity:.4}55%{transform:scale(1.12)}100%{transform:none;opacity:1}}
.chip.pulse{animation:pulse .6s var(--ease) 1}
/* ── منتقي الوحدات: − رقمٌ كبير + ومسطرةٌ تُسحب، أهدافُ لمسٍ ٤٤ فأكثر عند أيّ سقف (٣…٣٠) ── */
.up{display:grid;grid-template-columns:56px minmax(0,1fr) 56px;align-items:center;gap:6px 12px;padding:6px 2px 0}
.up-b{inline-size:56px;block-size:56px;border-radius:50%;border:1.5px solid var(--line-strong);background:var(--card);color:var(--accent);display:grid;place-items:center;cursor:pointer;padding:0;transition:transform .12s var(--ease),background .15s,border-color .15s}
.up-b .i{inline-size:24px;block-size:24px;stroke-width:2.2}
.up-b:active{transform:scale(.93)}
.up-b:hover{border-color:var(--accent)}
.up-b:disabled{opacity:.35;cursor:not-allowed;transform:none}
.up-n{display:grid;justify-items:center;gap:4px;line-height:1}
.up-n b{font-size:56px;font-weight:700;color:var(--accent);font-variant-numeric:tabular-nums}
.up-n small{font-size:13px;color:var(--muted);font-weight:600}
.up-r{grid-column:1/-1;-webkit-appearance:none;appearance:none;inline-size:100%;block-size:44px;margin:0;background:transparent;cursor:pointer;--p:50%}
.up-r:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.up-r::-webkit-slider-runnable-track{block-size:10px;border-radius:99px;background:linear-gradient(to left,var(--accent) var(--p),var(--soft) var(--p))}
.up-r::-moz-range-track{block-size:10px;border-radius:99px;background:var(--soft)}
.up-r::-moz-range-progress{block-size:10px;border-radius:99px;background:var(--accent)}
.up-r::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;inline-size:30px;block-size:30px;margin-block-start:-10px;border-radius:50%;background:var(--card);border:3px solid var(--accent);box-shadow:0 4px 12px -4px rgba(19,24,23,.45)}
.up-r::-moz-range-thumb{inline-size:26px;block-size:26px;border-radius:50%;background:var(--card);border:3px solid var(--accent);box-shadow:0 4px 12px -4px rgba(19,24,23,.45)}
.up-s{grid-column:1/-1;display:flex;justify-content:space-between;margin-block-start:-6px;font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.up-s b{color:var(--ink);font-weight:700}
.up.sm{grid-template-columns:48px minmax(0,1fr) 48px}
.up.sm .up-b{inline-size:48px;block-size:48px}
.up.sm .up-n b{font-size:34px}
/* ── المقرر الحرج ── */
.crit{display:inline-flex;align-items:center;gap:3px;inline-size:max-content;padding:1px 8px 1px 9px;border-radius:999px;background:#fbe7dc;color:#9a3412;font-size:12px;font-weight:700;line-height:1.6}
.crit .i{inline-size:13px;block-size:13px;stroke-width:1.9}
.crit-note{display:flex;align-items:center;gap:7px;margin:0;font-size:12.5px;color:var(--dim)}
.crit-note .crit{flex:none}
/* ── بطاقةٌ تعذّر تحميلها: سطرٌ هادئ وزرّ ── */
.qfail{display:flex;align-items:center;gap:10px;padding:10px 14px;box-shadow:none;border-style:dashed}
.qfail .qf-i{flex:none;color:var(--muted)}
.qfail .qf-t{flex:1;min-inline-size:0;font-size:13px;color:var(--dim)}
.qfail .link{flex:none;font-size:13px}
/* ── انتهت الجلسة ── */
.sx{display:grid;justify-items:center;gap:10px;text-align:center}
.sx .okc{background:var(--gold-soft);color:var(--gold)}
/* ── تقدّم الإعداد ── */
.prog{display:grid;gap:6px;margin:4px 0 2px}
.prog-t{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--dim)}
.prog-t span{color:var(--muted);font-weight:600}
.prog-bar{block-size:6px;border-radius:99px;background:var(--line-strong);overflow:hidden}
.prog-bar i{display:block;block-size:100%;border-radius:99px;background:linear-gradient(90deg,var(--brass),var(--accent));transition:inline-size .5s var(--ease)}
.bk{display:inline-flex;align-items:center;gap:6px;min-block-size:44px;padding:0 14px 0 10px;border:1px solid var(--line);border-radius:999px;background:var(--card);font-size:13.5px;font-weight:700;color:var(--accent);cursor:pointer}
.bk .i{inline-size:17px;block-size:17px}
/* ── «أين وصلت؟»: لمسةٌ واحدة ── */
.lvpick{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.lvpick button{display:grid;justify-items:center;gap:1px;min-block-size:60px;padding:8px 6px;border:1.5px solid var(--line);border-radius:16px;background:var(--card);cursor:pointer;font-variant-numeric:tabular-nums;transition:border-color .15s,background .15s}
.lvpick button b{font-size:17px;line-height:1.3}
.lvpick button small{font-size:12px;color:var(--muted)}
.lvpick button[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-soft)}
.lvpick button[aria-pressed="true"] b{color:var(--accent)}
.lvbox{display:grid;gap:10px;padding:14px;border-radius:20px;background:linear-gradient(135deg,var(--accent-soft),var(--card));border:1px solid var(--line)}
.lvbox .lbl{display:flex;align-items:center;gap:8px}
.ackmini{display:grid;gap:8px;padding:12px 14px;border-radius:18px;background:var(--gold-soft);color:var(--note-ink)}
.ackmini b{font-size:13.5px}
.ackmini .af{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:12px;font-weight:700}
.ackmini .af span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
/* ── إظهار الرمز ── */
.eye{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-block-size:44px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:var(--card2);font-size:13px;font-weight:600;color:var(--dim);cursor:pointer;justify-self:center}
.eye[aria-pressed="true"]{color:var(--accent);border-color:var(--accent)}
.eye .i{inline-size:18px;block-size:18px}
.otp-ok{display:inline-flex;align-items:center;gap:5px}
@media (prefers-reduced-motion:reduce){.fade,.sheet,.toast,.skel,.chip.pulse{animation:none}.ring .fg{transition:none}.prog-bar i{transition:none}}
/* «فيلمي»: بطاقةُ دخول الفيلم الشخصي — مسرحٌ ليليٌّ صغير بلون فيلم الفصل. لا تُطبع. */
.mf-card{display:flex;align-items:center;gap:12px;margin:0 0 14px;padding:12px 14px;border-radius:18px;text-decoration:none;color:#eef5f0;position:relative;overflow:hidden;
background:radial-gradient(120% 140% at 85% 0%,#143730,#0d241f 70%);box-shadow:0 10px 26px -14px rgba(4,18,15,.7),inset 0 0 0 1px rgba(226,189,118,.22)}
.mf-card::after{content:"";position:absolute;inset:auto auto -40% -10%;inline-size:60%;block-size:120%;background:radial-gradient(closest-side,rgba(226,189,118,.16),transparent);pointer-events:none}
.mf-card-m{flex:none;display:grid;place-items:center;inline-size:44px;block-size:44px;border-radius:14px;background:rgba(226,189,118,.14);color:#e2bd76;box-shadow:inset 0 0 0 1px rgba(226,189,118,.3)}
.mf-card-m svg,.mf-card-go svg{inline-size:20px;block-size:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mf-card-t{display:grid;gap:1px;min-inline-size:0;flex:1;text-align:start}
.mf-card-t b{font-size:15.5px;font-weight:700;color:#eef5f0}
.mf-card-t small{font-size:12.5px;color:#9fbab0;line-height:1.5}
.mf-card-go{flex:none;display:inline-flex;align-items:center;gap:5px;min-block-size:40px;padding:0 14px;border-radius:999px;background:#e2bd76;color:#1c2a17;font-weight:700;font-size:13.5px;position:relative;z-index:1}
.mf-card-go svg{inline-size:14px;block-size:14px;fill:currentColor;stroke:none}
.mf-card:focus-visible{outline:3px solid #e2bd76;outline-offset:2px}
@media print{.mf-card{display:none!important}}
${DESKTOP_CSS}
${STUDENT_MAP_CSS}`;

export const STUDENT_HOME_SCRIPT = String.raw`
(function(){
"use strict";
var app=document.getElementById("app"),topEl=document.getElementById("top"),dockEl=document.getElementById("dock");
var S={state:null,view:"boot",civil:"",exists:false,resetPending:false,resetAt:"",colleges:null,college:null,catalog:null,catalogErr:"",plans:null,planSource:"",draft:null,offered:null,busy:false,remember:false,sheet:"",track:window.__SCHEDULE_TRACK||""};
S.trackFixed=!!S.track;

/* وحداتُه في الفصل: ما كتبه في رغباته لهذا الفصل، وإلا المعدلُ المقرَّب. منه تُحسب فصولُ التخرّج في كل مكانٍ في الصفحة (الرحلة، ماذا لو، الخريطة). */
function defaultUnits(){var s=S.state,w=s&&s.profile&&s.profile.wishes,u=w&&s.term&&w.termId===s.term.id?Number(w.targetUnits):Math.round(lim("termUnits",13.5));var lo=lim("wishUnitsMin",12),hi=lim("wishUnitsMax",15);return Math.max(lo,Math.min(hi,u||lo))}
function termsLeft(remaining){return remaining>0?whatIf(remaining,defaultUnits(),false).regular:0}
function lim(k,d){var l=S.state&&S.state.limits;return l&&typeof l[k]==="number"?l[k]:d}
/* وحداتٌ في حدود الخادم (السقف الجامعي): الغائبُ أعلى المسموح، وما خرج يُقصّ. */
function fitUnits(u){var lo=lim("wishUnitsMin",12),hi=lim("wishUnitsMax",15);return Math.max(lo,Math.min(hi,Math.round(Number(u))||hi))}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function digits(v){return String(v||"").replace(/[٠-٩]/g,function(d){return String("٠١٢٣٤٥٦٧٨٩".indexOf(d))}).replace(/[۰-۹]/g,function(d){return String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))}).replace(/\D/g,"")}
function civilValid(v){v=String(v||"");if(!/^\d{12}$/.test(v))return false;var w=[2,1,6,3,7,9,10,5,8,4,2],sum=0;for(var i=0;i<11;i++)sum+=Number(v.charAt(i))*w[i];return 11-(sum%11)===Number(v.charAt(11))}
function ic(n,c){return '<svg class="i'+(c?" "+c:"")+'" aria-hidden="true"><use href="#i-'+n+'"/></svg>'}
function fmtDate(iso){if(!iso)return"";var d=new Date(iso);if(isNaN(d.getTime()))return"";return d.toLocaleDateString("ar-KW-u-nu-latn",{day:"numeric",month:"long",year:"numeric"})}
function fmtShort(iso){if(!iso)return"";var d=new Date(iso+"T00:00:00Z");if(isNaN(d.getTime()))return"";return d.toLocaleDateString("ar-KW-u-nu-latn",{day:"numeric",month:"short",timeZone:"UTC"})}
${ARABIC_COUNT_SCRIPT}
${CRITICAL_COURSES_SCRIPT}
${TRAVEL_HINT_SCRIPT}

var API_TIMEOUT_MS=15000,API_WRITE_DEADLINE_MS=30000;
/* القراءةُ تُلغى بعد مهلتها. الكتابةُ لا تُلغى (إلغاؤها في المتصفح لا يوقف معالجَها في الخادم): بعد ٣٠ ثانيةً تُعاد الشاشةُ للطالب بنتيجةٍ «غير معروفة»
   تقول له أن يتحقق قبل أن يعيد، ويبقى الطلبُ الأصلي يعمل ونتيجتُه المتأخرة تُهمَل. */
/* 401 «انتهت جلستك» تعالجه api() وحدها؛ وأيُّ 401 غيرُه (رمزٌ خطأ، قفل) يُعرض في مكانه. */
function signedOut(r){return!!r&&r.status===401&&!!r.d&&r.d.code==="signed-out"}
function api(method,url,body){
  var isRead=method==="GET",ctl=isRead&&typeof AbortController==="function"?new AbortController():null,timedOut=false,timer=0,deadline=0,done=false;
  if(ctl)timer=setTimeout(function(){timedOut=true;ctl.abort()},API_TIMEOUT_MS);
  var call=fetch(url,{method:method,headers:{"Content-Type":"application/json"},credentials:"same-origin",body:body===undefined?undefined:JSON.stringify(body),signal:ctl?ctl.signal:undefined})
    .then(function(r){return r.text().then(function(t){clearTimeout(timer);var d={};try{d=t?JSON.parse(t):{}}catch(e){}return{ok:r.ok,status:r.status,d:d}})})
    .catch(function(){clearTimeout(timer);return{ok:false,status:0,d:{error:timedOut?"الشبكة بطيئة. أعد المحاولة.":"تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة."}}});
  /* جلسةٌ انتهت في أيّ طلبٍ داخل الملف: حالةٌ واحدة تعيده إلى الباب، ويُحفظ ما كتبه قبلها. */
  call=call.then(function(r){if(r.status===401&&r.d&&r.d.code==="signed-out"&&/^\/api\/public\/me\//.test(url))sessionExpired();return r});
  if(isRead)return call;
  var late=new Promise(function(resolve){deadline=setTimeout(function(){if(!done)resolve({ok:false,status:0,unknown:true,d:{error:"لم نتأكد أن طلبك تمّ. افتح الصفحة من جديد وتحقق قبل أن تعيده."}})},API_WRITE_DEADLINE_MS)});
  return Promise.race([call.then(function(r){done=true;clearTimeout(deadline);return r}),late])
}
var toastTimer=0;
/* بحثٌ عربيٌّ متسامح: الهمزات والتاء المربوطة والألف المقصورة والتطويل والتشكيل لا تُفشل المطابقة. */
function arNorm(v){return String(v==null?"":v).replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[\u0622\u0623\u0625\u0671]/g,"\u0627").replace(/\u0629/g,"\u0647").replace(/\u0649/g,"\u064A").replace(/\s+/g," ").trim().toLowerCase()}
function toast(msg,bad){var old=document.getElementById("toast");if(old)old.remove();var el=document.createElement("div");el.id="toast";el.className="toast"+(bad?" bad":"");el.setAttribute("role",bad?"alert":"status");el.textContent=msg;document.body.appendChild(el);clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.remove()},3800)}

/* ── أجزاءٌ مشتركة ── */
function otp(id,label){return '<div class="field"><label for="'+id+'">'+esc(label)+'</label><div class="otpw"><div class="otp" id="'+id+'-b" aria-hidden="true">'+'<i></i><i></i><i></i><i></i><i></i><i></i></div><input id="'+id+'" inputmode="numeric" autocomplete="off" maxlength="6" aria-label="'+esc(label)+'" dir="ltr"></div></div>'}
/* زرُّ العين يُظهر خانات الرمز كلَّها في نموذجه (data-reveal على الحاوية)، ويُخفيها. */
function eyeBtn(id){return '<button type="button" class="eye" id="'+id+'" aria-pressed="false">'+ic("eye")+'<span>أظهر الرمز</span></button>'}
function wireEye(id,scope){var b=document.getElementById(id);if(!b)return;b.addEventListener("click",function(){var on=b.getAttribute("aria-pressed")!=="true";b.setAttribute("aria-pressed",on?"true":"false");b.querySelector("span").textContent=on?"أخفِ الرمز":"أظهر الرمز";scope.setAttribute("data-reveal",on?"1":"0");[].forEach.call(scope.querySelectorAll(".otpw input"),function(i){i.dispatchEvent(new Event("input"))})})}
function wireOtp(id,cb){var inp=document.getElementById(id),box=document.getElementById(id+"-b");if(!inp)return;function paint(){var v=digits(inp.value).slice(0,6);inp.value=v;var cells=box.children,show=!!inp.closest('[data-reveal="1"]');for(var i=0;i<6;i++){cells[i].textContent=i<v.length?(show?v.charAt(i):"•"):"";cells[i].className=i<v.length?"fill":(i===v.length&&document.activeElement===inp?"on":"")}if(cb)cb(v)}inp.addEventListener("input",paint);inp.addEventListener("focus",paint);inp.addEventListener("blur",paint);paint()}
function ring(pct,size){if(pct==null)return '<div class="ring" role="img" aria-label="لا مقررات في صحيفتك"><svg viewBox="0 0 80 80"><circle class="bg" cx="40" cy="40" r="34"/></svg><b>—</b></div>';var r=34,c=2*Math.PI*r,off=c*(1-Math.max(0,Math.min(100,pct))/100);return '<div class="ring" role="img" aria-label="'+pct+'%"><svg viewBox="0 0 80 80"><circle class="bg" cx="40" cy="40" r="'+r+'"/><circle class="fg" cx="40" cy="40" r="'+r+'" stroke-dasharray="'+c.toFixed(1)+'" stroke-dashoffset="'+c.toFixed(1)+'" data-off="'+off.toFixed(1)+'"/></svg><b>'+pct+'%</b></div>'}
function markOverflow(){var t=document.querySelector(".track");if(t&&t.scrollWidth>t.clientWidth+2)t.className+=" ov"}
function animateRings(){var fgs=document.querySelectorAll(".ring .fg");for(var i=0;i<fgs.length;i++){(function(el){requestAnimationFrame(function(){requestAnimationFrame(function(){el.style.strokeDashoffset=el.getAttribute("data-off")})})})(fgs[i])}}
function phaseChip(){var s=S.state;if(!s)return"";var ph=s.phase;return '<div class="phase">'+ic(ph.mode==="wishes"?"heart":ph.mode==="report"?"ticket":ph.mode==="frozen"?"lock":"clock")+'<span>'+(ph.line.indexOf(ph.label)>=0?'':'<b>'+esc(ph.label)+'</b> · ')+esc(ph.line)+'</span></div>'}
function track(){var s=S.state;if(!s||!s.timeline)return"";var ICON={submission:"book",wishes:"heart",frozen:"lock",round:"ticket",close:"flag"};var h='<ol class="track" aria-label="رحلة الفصل">';s.timeline.forEach(function(st){var d=st.to||st.from;h+='<li class="stp '+st.state+'"'+(st.state==="now"?' aria-current="step"':"")+'><span class="d">'+ic(st.state==="done"?"check":ICON[st.kind]||"clock")+'</span><b>'+esc(st.title)+'</b><small>'+(d?esc(fmtShort(d)):"—")+'</small></li>'});return h+'</ol>'}
/* ── الحاسوب والهاتف ──
   التخطيطُ يتبع عرضَ النافذة وحده (٩٦٠px فأكثر = حاسوب). في الديمو أيقونةٌ تُجبره على عرض الهاتف ليُرى الاثنان من شاشةٍ واحدة؛ يُحفظ اختيارُه في المتصفح، و?device=phone يفرضه من الرابط. */
function deviceMode(){var d="";try{d=localStorage.getItem("masari-device")||""}catch(e){}var q=/[?&]device=(phone|desktop)/.exec(location.search);if(q)d=q[1];return d==="phone"?"phone":"desktop"}
function applyDevice(){var el=document.documentElement;if(S.state&&S.state.demo)el.setAttribute("data-device",deviceMode());else el.removeAttribute("data-device")}
function isWide(){return !!(window.matchMedia&&window.matchMedia("(min-width:960px)").matches)&&document.documentElement.getAttribute("data-device")!=="phone"}
/* الحاسوب: التبويباتُ في الترويسة (تبقى ظاهرةً مع التمرير)؛ الهاتف: شريطٌ سفليٌّ. العنصرُ نفسُه يُنقل فتبقى مستمعاتُه. */
function placeTabs(){var nav=document.querySelector("nav.tabs");if(!nav)return;
  if(isWide()&&S.view==="home"){if(nav.parentNode!==topEl)topEl.insertBefore(nav,topEl.querySelector(".topr"))}
  else if(nav.parentNode!==dockEl)dockEl.appendChild(nav)}
function syncWide(){var box=document.getElementById("later");if(box&&S.view==="home")box.open=isWide();placeTabs()}
var wideTimer=0;window.addEventListener("resize",function(){clearTimeout(wideTimer);wideTimer=setTimeout(syncWide,120)});
function setTop(){var s=S.state;var keep=topEl.querySelector("nav.tabs");if(keep)dockEl.appendChild(keep);topEl.innerHTML='<span class="mark">القرار الأكاديمي</span><span class="topr">'+(s&&s.demo?'<span class="term demo">تجربة · افتراضي</span><button type="button" class="devbtn" id="devsw" aria-label="'+(deviceMode()==="phone"?"اعرض بشكل الحاسوب":"اعرض بشكل الهاتف")+'" title="'+(deviceMode()==="phone"?"وضع الحاسوب":"وضع الهاتف")+'">'+ic(deviceMode()==="phone"?"monitor":"phone")+'</button>':"")+(s&&s.term?'<span class="term">'+ic("cal")+esc(s.term.name)+'</span>':"")+'<a class="jrn" href="/?journey=1&amp;back=/me" aria-label="افتح التعريف بنظام القرار الأكاديمي">'+ic("spark")+'<span>عن النظام</span></a></span>';
  var db=document.getElementById("devsw");if(db)db.addEventListener("click",function(){var next=deviceMode()==="phone"?"desktop":"phone";try{localStorage.setItem("masari-device",next)}catch(e){}if(/[?&]device=/.test(location.search))history.replaceState(null,"",location.pathname+location.search.replace(/^\?/,"").split("&").filter(function(x){return x&&x.indexOf("device=")!==0}).reduce(function(q,x){return q+(q?"&":"?")+x},"")+location.hash);applyDevice();setTop();syncWide()});
  placeTabs()}
function setView(v){S.view=v;if(v!=="home"){var kb=document.getElementById("kbar");if(kb)kb.hidden=true;kmClose()}render()}
var sheetOpener=null;
var FOCUSABLE='a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function sheetKeys(e){var el=document.getElementById("scrim");if(!el){document.removeEventListener("keydown",sheetKeys);return}
  if(e.key==="Escape"){e.preventDefault();closeSheet();return}
  if(e.key!=="Tab")return;
  var items=[].filter.call(el.querySelectorAll(FOCUSABLE),function(n){return n.offsetParent!==null||n===document.activeElement});
  if(!items.length){e.preventDefault();return}
  var first=items[0],last=items[items.length-1];
  if(!el.contains(document.activeElement)){e.preventDefault();first.focus();return}
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
function sheet(html){closeSheet();sheetOpener=document.activeElement;var el=document.createElement("div");el.className="scrim";el.id="scrim";el.innerHTML='<div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><div class="grab"></div>'+html+'</div>';
  /* يعمل اللمس خارج الورقة في الهاتف حتى إذا لم يصدر المتصفح حدث click بعد اللمس. */
  el.addEventListener("pointerdown",function(e){if(e.target===el)closeSheet()});
  el.addEventListener("click",function(e){if(e.target===el||e.target.closest(".pool-sheet-close"))closeSheet()});
  document.body.appendChild(el);document.addEventListener("keydown",sheetKeys);
  var fc=el.querySelector("input:not([type=hidden]),select,textarea,.btn:not(.alt):not(.danger),button");var sh=el.querySelector(".sheet");try{(fc||sh).focus({preventScroll:true})}catch(x){}
  return el}
function closeSheet(){var el=document.getElementById("scrim");if(el){el.remove();document.removeEventListener("keydown",sheetKeys);var o=sheetOpener;sheetOpener=null;if(o&&o.focus&&document.body.contains(o)){try{o.focus({preventScroll:true})}catch(x){}}}}
function errBox(id){return '<div class="err" id="'+id+'" role="alert" hidden></div>'}
function showErr(id,msg){var el=document.getElementById(id);if(!el)return;el.textContent=msg;el.hidden=!msg}

/* ── انتهاء الجلسة: حالةٌ واحدة تعيد إلى الباب، ولا يضيع ما كُتب ──
   أيُّ ‎401 signed-out‎ من ‎/api/public/me/*‎ يصل هنا (من api نفسها). ما لم يُحفظ — مسودةُ الرغبات، واختيارُ «خطتي»، وتعليمُ المنجَز،
   وخطوةُ الإعداد — يُمسَك في ذاكرة الصفحة (لا تخزين في المتصفح: الملفُّ على الخادم)، ويعود بعد الدخول لصاحب الملف نفسه وحده. */
var SX=false;
function curWishes(){var s=S.state,w=s&&s.profile&&s.profile.wishes;return w&&s.term&&w.termId===s.term.id?w:null}
function normW(w){var k=w&&w.constraints||{};return JSON.stringify([Number(w&&w.targetUnits)||0,((w&&w.courseIds)||[]).slice().sort(),!!k.noMorning,!!k.noAfternoon,!!k.freeDay])}
function rescueOwner(){var p=S.state&&S.state.profile;return p?String(p.createdAt||p.sectionId||""):""}
function rescueSave(){var p=S.state&&S.state.profile;if(!p)return false;var r={owner:rescueOwner(),termId:S.state.term?S.state.term.id:0},any=false,w=curWishes();
  if(S.wDraft&&normW(S.wDraft)!==normW(w||{targetUnits:fitUnits(0),courseIds:[],constraints:{}})){r.wish={draft:S.wDraft,step:S.wStep||0};any=true}
  if(typeof KM!=="undefined"&&KM.ready&&KM.x){var ids=kmCartIds().sort();if(kmCanWish()&&ids.join()!==(KM.cart0||[]).join()){r.cart=ids;any=true}
    if(KM.unsaved&&p.sectionId){r.passed={sectionId:p.sectionId,planId:p.planId,ids:KM.x.passedList(),transfer:!!KM.transfer,eq:Object.keys(KM.eq||{}).map(Number)};any=true}}
  if(S.view==="setup"&&S.draft){r.setup=S.draft;any=true}
  if(!any)return false;S.rescue=r;return true}
function rescueTake(){var r=S.rescue;S.rescue=null;return r&&r.owner&&r.owner===rescueOwner()?r:null}
function sessionExpired(){if(SX||S.view==="gate"||S.view==="code"||S.view==="create"||S.view==="expired")return;SX=true;var kept=false;try{kept=rescueSave()}catch(e){}
  if(typeof KM!=="undefined"){KM.pending=false;KM.unsaved=false;clearTimeout(KM.timer)}
  closeSheet();try{kmClose()}catch(e){}S.kept=kept;dockEl.innerHTML="";setView("expired")}
function viewExpired(){
  app.innerHTML='<section class="hero fade"><span class="disc">'+ic("lock")+'</span><h1>انتهت جلستك</h1><p>لحماية ملفّك تنتهي الجلسة بعد مدة. ادخل برقمك المدني ورمزك لتكمل من حيث توقفت.</p></section>'
   +'<section class="card fade sx">'+(S.kept?'<div class="note">'+ic("check")+'<span>ما كتبته لم يضع: محفوظٌ هنا ويعود معك بعد الدخول.</span></div>':'')+'<button class="btn" id="sxgo">ادخل من جديد '+ic("fwd")+'</button></section>';
  var b=document.getElementById("sxgo");b.addEventListener("click",function(){SX=false;if(S.state){S.state.signedIn=false;S.state.profile=null}S.civil="";S.draft=null;S.offered=null;S.remember=false;setView("gate")});
  setTimeout(function(){try{b.focus()}catch(e){}},60)}
/* ما أُنقذ من قبل الدخول يُعاد: التعليمُ يُحفظ أولاً (الخادمُ يحكم)، ثم المسودةُ والاختيارُ في الرئيسية. */
function rescueRestore(done){var r=S.restore,p=S.state&&S.state.profile;if(!r||!p){done();return}
  if(r.setup){S.draft=r.setup;S.restore=null;setView("setup");toast("أعدنا ما كتبته قبل انتهاء جلستك");return}
  if(r.passed&&r.passed.sectionId===p.sectionId&&r.passed.planId===p.planId){
    api("PUT","/api/public/me/profile",{sectionId:p.sectionId,curriculumPlanId:p.planId,passedCourseIds:r.passed.ids,transfer:r.passed.transfer,equivalentCourseIds:r.passed.eq}).then(function(x){if(x.ok)S.state.profile=x.d;r.passed=null;done()});return}
  done()}

/* ── الدخول ── */
function viewGate(){
  app.innerHTML='<section class="hero fade"><span class="disc">'+ic("cap")+'</span><h1>مساري</h1><p>رغباتي وجدولي المقترح وخطتي، في مكانٍ واحد.</p>'+phaseChip()+'</section>'
   +'<section class="card fade"><div class="field"><label for="civil">الرقم المدني</label><input class="inp civil" id="civil" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="اكتب رقمك المدني" dir="ltr" aria-describedby="chint"><p class="hint" id="chint"></p></div>'
   +errBox("gerr")+'<button class="btn" id="go" disabled>تابع '+ic("fwd")+'</button>'
   +'<p class="priv">'+ic("shield")+'الاسم والرقم المدني محفوظان مشفّرين، ويُستخدم الرقم للتعرّف على ملفك. لا نعرض رقمك كاملاً.</p></section>';
  var inp=document.getElementById("civil"),hint=document.getElementById("chint"),go=document.getElementById("go");
  function paint(){inp.value=digits(inp.value).slice(0,12);var v=inp.value;go.disabled=true;hint.className="hint";
    if(!v.length){hint.textContent="";return}
    if(v.length<12){hint.textContent="باقي "+(12-v.length)+" رقماً";return}
    if(civilValid(v)){hint.textContent="رقمٌ صحيح";hint.className="hint ok";go.disabled=false}else{hint.textContent="هذا الرقم غير صحيح — راجع بطاقتك المدنية";hint.className="hint bad"}}
  inp.addEventListener("input",paint);inp.addEventListener("keydown",function(e){if(e.key==="Enter"&&!go.disabled){e.preventDefault();go.click()}});
  go.addEventListener("click",function(){go.disabled=true;go.textContent="يتحقق…";S.civil=inp.value;
    api("POST","/api/public/me/identity",{civil:S.civil}).then(function(r){
      if(!r.ok){go.disabled=false;go.innerHTML='تابع '+ic("fwd");showErr("gerr",r.d.error||"تعذّر التحقق");return}
      S.exists=!!r.d.exists;S.resetPending=!!r.d.resetPending;S.resetAt=r.d.resetAt||"";setView(S.exists?"code":"create")})});
  if(S.civil)inp.value=S.civil;paint();setTimeout(function(){try{inp.focus()}catch(e){}},50);
}
function rememberSwitch(){return '<button type="button" class="sw" role="switch" id="rem" aria-checked="'+(S.remember?"true":"false")+'"><span class="t">هذا جهازي الشخصي<small>يبقى دخولك 180 يوماً</small></span><span class="tg"></span></button>'}
function wireRemember(){var b=document.getElementById("rem");if(b)b.addEventListener("click",function(){S.remember=!S.remember;b.setAttribute("aria-checked",S.remember?"true":"false")})}
function viewCode(){
  app.innerHTML='<section class="hero fade"><span class="disc">'+ic("lock")+'</span><h1>أهلاً بعودتك</h1><p>أدخل رمزك الشخصي لتفتح ملفّك.</p></section>'
   +'<section class="card fade">'+(S.resetPending?'<div class="note">'+ic("info")+'<span>سيُحذف هذا الملف في '+esc(fmtDate(S.resetAt))+' بناءً على الطلب الذي قُدّم. دخولك بالرمز الصحيح يُلغيه.</span></div>':"")
   +otp("code","رمزك الشخصي")+rememberSwitch()+errBox("cerr")+'<button class="btn" id="enter" disabled>ادخل '+ic("fwd")+'</button>'
   +'<div class="row between"><button class="link" id="forgot">نسيت رمزي</button><button class="link" id="other">رقم مدني آخر</button></div></section>';
  var code="",btn=document.getElementById("enter");wireRemember();
  wireOtp("code",function(v){code=v;btn.disabled=v.length!==6});
  function submit(){if(btn.disabled)return;btn.disabled=true;btn.textContent="يتحقق…";showErr("cerr","");
    api("POST","/api/public/me/enter",{civil:S.civil,code:code,remember:S.remember}).then(function(r){
      if(!r.ok){btn.disabled=false;btn.innerHTML='ادخل '+ic("fwd");var left=r.d.attemptsLeft;showErr("cerr",(r.d.error||"تعذّر الدخول")+(left>0&&left<5?" (تبقّى "+countOf(left,AR.attempt)+")":""));var i=document.getElementById("code");if(i){i.value="";i.dispatchEvent(new Event("input"));i.focus()}return}
      afterSignIn()})}
  btn.addEventListener("click",submit);document.getElementById("code").addEventListener("keydown",function(e){if(e.key==="Enter")submit()});
  document.getElementById("other").addEventListener("click",function(){S.civil="";S.remember=false;setView("gate")});
  document.getElementById("forgot").addEventListener("click",openForgot);
  setTimeout(function(){var i=document.getElementById("code");if(i)i.focus()},60);
}
/* ── تقدّم الإعداد: «الخطوة ٢ من ٤» شريطٌ رفيع فوق كل شاشة، والعددُ بما سيُرى فعلاً (المسار المحدَّد من الرابط والصحيفةُ الوحيدة لا تُعدّان). ── */
var PROG_NAME={create:"ملفّك",college:"الكلية",spec:"التخصص",plan:"الصحيفة",passed:"ما أنجزت"};
function setupKeys(){var k=[];if(S.firstRun)k.push("create");if(!(S.colleges&&S.colleges.length===1))k.push("college");k.push("spec");if(S.plans&&S.plans.length>1)k.push("plan");k.push("passed");return k}
function firstSetup(){return !!S.firstRun||!(S.state&&S.state.profile&&S.state.profile.setupDone)}
function prog(key){if(!firstSetup())return"";var k=setupKeys(),i=k.indexOf(key);if(i<0||k.length<2)return"";
  return '<div class="prog fade" role="progressbar" aria-valuemin="1" aria-valuemax="'+k.length+'" aria-valuenow="'+(i+1)+'" aria-label="الخطوة '+(i+1)+' من '+k.length+'"><div class="prog-t">الخطوة '+(i+1)+' من '+k.length+'<span>'+PROG_NAME[key]+'</span></div><div class="prog-bar"><i style="inline-size:'+Math.round((i+1)/k.length*100)+'%"></i></div></div>'}
function viewCreate(){S.firstRun=true;
  app.innerHTML=prog("create")+'<section class="hero fade"><span class="disc">'+ic("spark")+'</span><h1>ابدأ ملفّك</h1><p>اختر رمزاً من 6 أرقام يحمي ملفّك. لا يعرفه غيرك.</p></section>'
   +'<section class="card fade"><div class="field"><label for="nm">الاسم الثلاثي</label><input class="inp" id="nm" autocomplete="name" maxlength="80"><p class="muted">'+ic("shield","")+' مختوم — يراه قسمك فقط إن طلبت مساعدته.</p></div>'+'<div class="field" id="cbox" data-reveal="0">'+otp("c1","رمزك الشخصي")+'<div id="c2w" hidden>'+otp("c2","أعد كتابة الرمز")+'<p class="hint" id="c2h" role="status"></p></div>'+eyeBtn("ceye")+'</div>'+rememberSwitch()
   +'<label class="chk"><input type="checkbox" id="agree"><span>أوافق على حفظ ملفّي</span></label><details class="more fine-more"><summary>'+ic("down")+' ما الذي يُحفظ؟</summary><p class="muted">اسمي (مختوماً) وأرقام المقررات التي أنجزتها ورغباتي. يُحذف تلقائياً بعد تخرّجي المتوقَّع بسنة أو إن انقطعت عامين، وأستطيع حذفه متى شئت.</p></details>'
   +errBox("verr")+'<button class="btn" id="mk" disabled>أنشئ ملفّي '+ic("fwd")+'</button><button class="link" id="other">رقم مدني آخر</button></section>';
  var a="",b="",agree=document.getElementById("agree"),mk=document.getElementById("mk"),nm=document.getElementById("nm");wireRemember();
  function nameOk(){var v=nm.value.replace(/\s+/g," ").trim();return v.length>=6&&v.length<=80&&!/[<>{}\\\d]/.test(v)}
  nm.addEventListener("input",function(){sync()});
  function sync(){mk.disabled=!(nameOk()&&a.length===6&&b.length===6&&a===b&&agree.checked);var h=document.getElementById("c2h");h.className="hint";h.textContent="";
    if(a.length===6&&b.length===6){if(a!==b){h.className="hint bad";h.textContent="الرمزان غير متطابقين"}else{h.className="hint ok";h.innerHTML='<span class="otp-ok">'+ic("check","")+' متطابقان</span>'}}}
  wireOtp("c1",function(v){a=v;var w=document.getElementById("c2w");if(v.length===6&&w.hidden){w.hidden=false;var c=document.getElementById("c2");if(c)c.focus()}sync()});wireOtp("c2",function(v){b=v;sync()});agree.addEventListener("change",sync);wireEye("ceye",document.getElementById("cbox"));
  mk.addEventListener("click",function(){if(a!==b){showErr("verr","الرمزان غير متطابقين");return}mk.disabled=true;mk.textContent="ينشئ…";
    api("POST","/api/public/me/enter",{civil:S.civil,code:a,create:true,agree:true,remember:S.remember,name:nm.value}).then(function(r){
      if(!r.ok){mk.disabled=false;mk.innerHTML='أنشئ ملفّي '+ic("fwd");showErr("verr",r.d.error||"تعذّر الإنشاء");return}
      afterSignIn()})});
  document.getElementById("other").addEventListener("click",function(){S.civil="";S.firstRun=false;setView("gate")});
  setTimeout(function(){var i=document.getElementById("nm");if(i)i.focus()},60);
}
/* الخروج: لا يُعرض الباب إلا بعد أن يؤكّد الخادمُ مسحَ الكوكي. فشلُ الطلب (انقطاعٌ أو مهلة) يُبقي الطالب داخلاً ويقول له ذلك،
   فلا يترك جهازاً مشتركاً مفتوحاً وهو يظنّه مغلقاً. */
function doExit(btn){if(btn.disabled)return;btn.disabled=true;
  api("POST","/api/public/me/exit",{}).then(function(r){if(!r.ok||r.unknown){btn.disabled=false;toast("لم يكتمل الخروج، تأكد من الاتصال وأعد المحاولة",true);return}
    S.state.signedIn=false;S.state.profile=null;S.civil="";S.remember=false;S.draft=null;S.offered=null;setView("gate")})}
function afterSignIn(){S.civil="";api("GET","/api/public/me/state").then(function(r){if(r.ok){S.state=r.d;applyDevice();setTop()}S.draft=null;S.offered=null;S.restore=rescueTake();
  rescueRestore(function(){setView(S.state&&S.state.profile&&S.state.profile.setupDone?"home":"setup")})})}

/* ── إعداد الملف: القسم ← الصحيفة ← ما أنجزت ── */
/* الكليات ثم تخصصات الكلية المختارة: ما تعذّر تحميلُه لا يُحفظ فارغاً (فيبدو «لا كلية»)، بل يُعرض خطأً بزرّ إعادة.
   كلُّ كليةٍ في الجامعة تظهر؛ وإن كانت واحدةً وحدها اختيرت بلا سؤال، وملفٌّ محفوظ يبدأ من كليته. */
function ensureCatalog(cb){var tq=S.track?"track="+encodeURIComponent(S.track):"";
  if(!S.colleges){api("GET","/api/public/me/catalog"+(tq?"?"+tq:"")).then(function(r){
    if(!r.ok){S.colleges=null;S.catalogErr=r.d.error||"تعذّر تحميل الكليات";return cb()}
    S.colleges=r.d.colleges||[];S.catalogErr="";
    if(!S.college){var pc=S.state&&S.state.profile&&S.state.profile.setupDone?S.state.profile.collegeId:0,hit=null;
      S.colleges.forEach(function(c){if(c.id===pc||(!hit&&S.colleges.length===1))hit=c});
      if(hit)S.college=hit}
    ensureCatalog(cb)});return}
  if(S.college&&!S.catalog){api("GET","/api/public/me/catalog?collegeId="+encodeURIComponent(S.college.id)+(tq?"&"+tq:"")).then(function(r){
    if(r.ok){S.catalog=r.d.specializations||[];S.catalogErr=""}else{S.catalog=null;S.catalogErr=r.d.error||"تعذّر تحميل التخصصات"}cb()});return}
  cb()}
/* الرجوع من الكلية: زرٌّ في الصفحة وزرُّ المتصفح كلاهما يعيدان الاختيار (اختيارُ الكلية يُدفع في السجل). */
function collegeLeave(){S.college=null;S.catalog=null;S.catalogErr="";if(S.draft)S.draft.step=1}
function collegeBack(){if(history.state&&history.state.masari==="college"){history.back();return}collegeLeave();viewSetup()}
window.addEventListener("popstate",function(){if(S.view!=="setup"||!S.college||(history.state&&history.state.masari==="college"))return;collegeLeave();viewSetup()});
function startDraft(){var p=S.state.profile||{};S.draft={sectionId:p.sectionId||0,collegeId:p.collegeId||0,sectionName:p.sectionName||"",planId:p.planId||"",passed:(p.passedCourseIds||[]).slice(),step:1,q:"",filter:"all"};return S.draft}
function viewSetup(){var d=S.draft||startDraft();ensureCatalog(function(){if(d.step===1)setupSection();else if(d.step===2)setupPlan();else setupPassed()})}
function retryBox(key,msg,back){app.innerHTML=prog(key)+(back||"")+'<section class="card fade"><div class="err" role="alert">'+esc(msg)+'</div><button class="btn" id="catr">'+ic("swap")+' أعد المحاولة</button></section>';
  document.getElementById("catr").addEventListener("click",function(){this.disabled=true;viewSetup()})}
function setupSection(){var d=S.draft;
  if(!S.colleges){retryBox("college",S.catalogErr||"تعذّر تحميل الكليات");return}
  if(!S.college){
    var cs=S.colleges;
    app.innerHTML=prog("college")+'<h1 class="h2 fade">ما كليتك؟</h1>'+(cs.length>8?'<div class="srch" style="margin-block-start:12px">'+ic("search")+'<input class="inp" id="q" type="search" placeholder="ابحث باسم الكلية" aria-label="ابحث باسم الكلية" autocomplete="off"></div>':'')+'<div id="lst" class="list" style="margin-block-start:12px"></div>';
    var cl=document.getElementById("lst"),cq=document.getElementById("q");
    function cpaint(){var t=cq?arNorm(cq.value):"",h="";cs.filter(function(c){return!t||arNorm(c.name).indexOf(t)>=0}).forEach(function(c){h+='<button type="button" class="opt" data-id="'+c.id+'" aria-pressed="'+(d.collegeId===c.id?"true":"false")+'"><span class="pk">'+ic("building")+'</span><span class="tx"><b>'+esc(c.name)+'</b></span>'+ic("fwd")+'</button>'});cl.innerHTML=h||'<p class="muted">'+(t?'لا كلية بهذا الاسم.':'لا كليات بعد.')+'</p>'}
    if(cq)cq.addEventListener("input",cpaint);cpaint();
    cl.addEventListener("click",function(e){var b=e.target.closest(".opt");if(!b)return;var id=Number(b.getAttribute("data-id"));
      cs.forEach(function(c){if(c.id===id)S.college=c});S.catalog=null;S.catalogErr="";
      try{history.pushState({masari:"college"},"",location.href)}catch(x){}viewSetup()});
    return}
  var back=S.colleges.length>1?'<button type="button" class="bk" id="bkcol">'+ic("back")+esc(S.college.name)+' · غيّرها</button>':'';
  function wireBack(){var bk=document.getElementById("bkcol");if(bk)bk.addEventListener("click",collegeBack)}
  if(!S.catalog){retryBox("spec",S.catalogErr||"تعذّر تحميل التخصصات",back);wireBack();return}
  app.innerHTML=prog("spec")+back+'<h1 class="h2 fade">ما تخصصك؟</h1><div class="srch" style="margin-block-start:12px">'+ic("search")+'<input class="inp" id="q" type="search" placeholder="ابحث باسم التخصص" aria-label="ابحث باسم التخصص" autocomplete="off"></div><div id="lst" class="list" style="margin-block-start:12px"></div>';
  var lst=document.getElementById("lst"),q=document.getElementById("q");
  wireBack();
  function paint(){var t=arNorm(q.value),h="",items=(S.catalog||[]).filter(function(s){return!t||arNorm(s.name).indexOf(t)>=0});items.forEach(function(s){h+='<button type="button" class="opt" data-id="'+s.id+'" data-n="'+esc(s.name)+'" aria-pressed="'+(d.sectionId===s.id?"true":"false")+'"><span class="tx"><b>'+esc(s.name)+'</b></span>'+ic("fwd")+'</button>'});lst.innerHTML=h||'<p class="muted">'+(t?'لا تخصص بهذا الاسم في هذه الكلية.':'لا تخصصات في هذه الكلية بعد.')+'</p>'}
  q.addEventListener("input",paint);paint();
  lst.addEventListener("click",function(e){var b=e.target.closest(".opt");if(!b)return;var id=Number(b.getAttribute("data-id"));if(id!==d.sectionId){d.passed=[];d.planId=""}d.sectionId=id;d.collegeId=S.college.id;d.sectionName=b.getAttribute("data-n");
    api("GET","/api/public/me/plan?sectionId="+id).then(function(r){if(!r.ok){toast(r.d.error||"تعذّر تحميل القسم",true);return}S.plans=r.d.plans;S.planSource=r.d.source;
      if(S.plans.length===1){if(d.planId!==S.plans[0].id)d.passed=[];d.planId=S.plans[0].id;d.step=3}else d.step=2;viewSetup()})});
}
function setupPlan(){var d=S.draft;
  var label={transition:"السابقة",active:"الجديدة"};
  app.innerHTML=prog("plan")+'<button type="button" class="bk" id="bk">'+ic("back")+' التخصص</button><h1 class="h2 fade">على أي صحيفةٍ تدرس؟</h1><p class="muted">'+esc(d.sectionName)+'</p><div class="list" style="margin-block-start:12px" id="pl"></div>';
  /* صحيفةٌ بلا مقررات لا تُختار: لا خطةَ تُحسب منها، وكانت تُظهر «أكملتَ خطتك» لمن لم يبدأ. */
  var h="";S.plans.forEach(function(p){var empty=!(p.courses&&p.courses.length);h+='<button type="button" class="opt'+(empty?' off':'')+'" data-id="'+esc(p.id)+'" aria-pressed="'+(d.planId===p.id?"true":"false")+'"'+(empty?' disabled':'')+'><span class="tx"><b>'+esc(p.name)+'</b><small>'+(label[p.status]&&p.name.indexOf(label[p.status])<0?"الصحيفة "+label[p.status]+" · ":"")+(empty?"لا مقررات فيها بعد":countOf(p.courses.length,AR.course))+'</small></span>'+(empty?'':ic("fwd"))+'</button>'});
  document.getElementById("pl").innerHTML=h;
  document.getElementById("pl").addEventListener("click",function(e){var b=e.target.closest(".opt");if(!b||b.disabled)return;var pid=b.getAttribute("data-id");if(pid!==d.planId)d.passed=[];d.planId=pid;d.step=3;viewSetup()});
  document.getElementById("bk").addEventListener("click",function(){d.step=1;viewSetup()});
}
function currentPlan(){var d=S.draft,pl=S.plans||[];for(var i=0;i<pl.length;i++)if(pl[i].id===d.planId)return pl[i];return pl[0]||{courses:[]}}
function lvOf(c){var m=/(\d)\d\d(?!\d)/.exec(String(c.code||""));return m?Number(m[1])*100:0}
function setupPassed(){var d=S.draft,load=function(){
  var plan=currentPlan(),courses=plan.courses.slice().sort(function(a,b){return lvOf(a)-lvOf(b)||(a.code<b.code?-1:a.code>b.code?1:0)}),total=0,units=0;courses.forEach(function(c){total+=c.credit});
  var lvList=[],lvSeen={};courses.forEach(function(c){var l=lvOf(c);if(l&&!lvSeen[l]){lvSeen[l]=1;lvList.push(l)}});
  var first=firstSetup();
  /* «أين وصلت؟» هو الطريقُ الأول: لمسةٌ واحدة (مستجد، أو أنهيتُ حتى مستوى) ثم يعدّل ما شاء من القائمة؛ ولمن لم يُنجز شيئاً «ابدأ كمستجد» يحفظ مباشرة. */
  app.innerHTML=prog("passed")+'<button type="button" class="bk" id="bk">'+ic("back")+' رجوع</button><h1 class="h2 fade">ما الذي أنجزته؟</h1>'
   +(lvList.length>1?'<div class="lvbox fade"><span class="lbl">'+ic("cap")+' أين وصلت؟</span><div class="lvpick" id="lvq" role="group" aria-label="أنهيت حتى مستوى"><button type="button" data-l="0" aria-pressed="'+(d.lvPick===0?"true":"false")+'"><b>مستجد</b><small>لم أُنجز شيئاً</small></button>'+lvList.slice(0,-1).filter(function(l){return l>0}).map(function(l){return'<button type="button" data-l="'+l+'" aria-pressed="'+(d.lvPick===l?"true":"false")+'"><small>أنهيتُ حتى</small><b>'+l+'</b></button>'}).join("")+'</div><p class="muted">لمسةٌ واحدة، ثم عدّل ما تشاء من القائمة.</p></div>':'<p class="muted">المس كل مقرر اجتزته.</p>')
   +(first?'<div class="ackmini fade" role="note"><b>${MASARI_ACK_TEXT}</b><div class="af"><span>💡 مقترحات</span><span aria-hidden="true">←</span><span>👀 مراجعة</span><span aria-hidden="true">←</span><span>✅ التسجيل الرسمي</span></div></div>':'')
   +'<button type="button" class="link" id="tr" style="padding-inline:0"></button>'
   +'<div'+(courses.length>10?'':' hidden')+'><div class="srch" style="margin-block-start:12px">'+ic("search")+'<input class="inp" id="q" type="search" placeholder="ابحث باسم المقرر أو رمزه" aria-label="ابحث في المقررات" autocomplete="off"></div>'
   +'<div class="row between" style="margin-block-start:10px"><div class="seg" role="group" aria-label="تصفية"><button type="button" data-f="all" aria-pressed="true">الكل</button><button type="button" data-f="done" aria-pressed="false">المنجَز</button><button type="button" data-f="todo" aria-pressed="false">الباقي</button></div></div></div>'
   +'<div class="list" id="crs" style="margin-block-start:6px"></div>';
  dockEl.innerHTML='<div><div id="dr"></div><div class="meta"><b id="dc"></b><span id="du"></span></div><button class="btn" id="sv">احفظ ملفّي</button></div>';
  var lst=document.getElementById("crs"),q=document.getElementById("q"),set={};d.passed.forEach(function(i){set[i]=1});
  /* المنجَزُ يتبع المسبقات بالضبط (في القسم وفي غيره): لا يُعلَّم مقررٌ قبل مسبقاته، وإزالةُ مسبقٍ تُزيل ما بُني عليه. */
  var byId={};courses.forEach(function(c){byId[c.id]=c});
  /* الطالبُ المحوَّل المعادَلة له مقررات: يعلن ذلك فيُسمح له بتعليم المعادَل بلا مسبقاته (ويُحفظ معادَلاً). */
  var pr=S.state.profile||{},transfer=d.transfer===true||pr.transfer===true,eq={};(pr.equivalentCourseIds||[]).forEach(function(i){eq[i]=1});
  function nm(i){return byId[i]?byId[i].name:""}
  function pUnits(){var u=0;courses.forEach(function(c){if(set[c.id])u+=c.credit});return u}
  function lack(c){var r=c.prereq;if(!r)return[];var miss=[];r.all.forEach(function(i){if(!set[i])miss.push(nm(i))});r.anyOf.forEach(function(g){if(!g.some(function(i){return set[i]}))miss.push("أحد: "+g.map(nm).join(" أو "))});if(r.minUnits&&pUnits()<r.minUnits)miss.push(countOf(r.minUnits-pUnits(),AR.unit));return miss}
  function prune(){var n=0,ch=true;while(ch){ch=false;courses.forEach(function(c){if(set[c.id]&&!eq[c.id]&&lack(c).length){delete set[c.id];n++;ch=true}})}return n}
  prune();
  var trBtn=document.getElementById("tr");
  function trPaint(){trBtn.textContent=transfer?"✓ وضع المعادلة مفعّل: المقرر المعادَل يُعلَّم بلا مسبقاته (إيقاف)":"طالب محوَّل ومعادَلة لك مقررات؟"}
  trBtn.addEventListener("click",function(){if(!transfer){if(!window.confirm("سيُحفظ في ملفك أنك طالب محوَّل ومعادَلة لك مقررات، فيُسمح لك بتعليم المقرر المعادَل بلا مسبقاته. هل أنت كذلك؟"))return;transfer=true}else{transfer=false;eq={};prune()}trPaint();counts();paint()});
  trPaint();
  function counts(){var n=0,u=0;courses.forEach(function(c){if(set[c.id]){n++;u+=c.credit}});d.passed=Object.keys(set).map(Number);var pct=total?Math.round(u/total*100):0;document.getElementById("dr").innerHTML=ring(pct);animateRings();document.getElementById("dc").textContent=n?countOf(n,AR.course):"لم تعلّم شيئاً";document.getElementById("du").textContent=n?countOf(u,AR.unit)+" من "+total:"مستجد؟ ابدأ مباشرة";
    var sv=document.getElementById("sv");if(sv&&!sv.disabled)sv.textContent=first?(n?"احفظ وابدأ":"ابدأ كمستجد"):"احفظ ملفّي"}
  function visible(){var t=arNorm(q.value);return courses.filter(function(c){if(d.filter==="done"&&!set[c.id])return false;if(d.filter==="todo"&&set[c.id])return false;return!t||arNorm(c.name+" "+c.code).indexOf(t)>=0})}
  function rowHtml(c){var lk=set[c.id]?[]:lack(c),blocked=lk.length&&!transfer;return '<div class="opt'+(blocked?' locked':'')+'" role="checkbox" tabindex="0" aria-checked="'+(set[c.id]?"true":"false")+'"'+(blocked?' aria-disabled="true"':'')+' data-id="'+c.id+'"><span class="box">'+ic(blocked?"lock":"check")+'</span><span class="tx"><b>'+esc(c.name)+'</b><small><span class="code">'+esc(c.code)+'</span> · '+countOf(c.credit,AR.unit)+'</small>'+(eq[c.id]&&set[c.id]?'<small class="lk">معادَل</small>':'')+(lk.length?'<small class="lk">'+(transfer?'مسبقاته غير مجتازة — يُسجَّل معادَلاً: ':'يتطلب أولاً: ')+esc(lk.join(" + "))+'</small>':'')+'</span></div>'}
  /* التعليمُ الجماعي يحترم المسبقات: يُعلَّم ما استوفى مسبقَه فقط، ويُكرَّر حتى يستقر (فيُعلَّم ١٠٢ بعد ١٠١ في اللمسة نفسها). */
  function markWhere(pick){var n=0,ch=true;while(ch){ch=false;courses.forEach(function(c){if(pick(c)&&!set[c.id]&&!lack(c).length){set[c.id]=1;n++;ch=true}})}return n}
  function lvHead(l){var tot=0,got=0;courses.forEach(function(c){if(lvOf(c)===l){tot++;if(set[c.id])got++}});return '<div class="grp lvh"><span>'+(l?"المستوى "+l:"عام")+' · '+got+' / '+tot+'</span><button type="button" class="link" data-lv="'+l+'" data-all="'+(got===tot?"1":"0")+'">'+(got===tot?"ألغِ الكل":"علّم الكل")+'</button></div>'}
  function paint(){var h="",vis=visible(),grouped=lvList.length>1&&!q.value.trim()&&d.filter==="all",last=-1;vis.forEach(function(c){var l=lvOf(c);if(grouped&&l!==last){last=l;h+=lvHead(l)}h+=rowHtml(c)});lst.innerHTML=h||'<p class="muted">لا مقررات مطابقة.</p>';counts()}
  function toggle(el){var id=Number(el.getAttribute("data-id")),c=byId[id];if(!c)return;
    if(set[id]){delete set[id];delete eq[id];var n=prune();if(n)toast("أُزيل أيضاً "+countOf(n,AR.course)+" يعتمد عليه",true)}
    else{var m=lack(c);if(m.length){if(!transfer){toast("يتطلب أولاً: "+m.join(" + "),true);return}eq[id]=1}set[id]=1}
    counts();paint()}
  lst.addEventListener("click",function(e){var lvb=e.target.closest("[data-lv]");if(lvb){var l=Number(lvb.getAttribute("data-lv"));if(lvb.getAttribute("data-all")==="1"){courses.forEach(function(c){if(lvOf(c)===l){delete set[c.id];delete eq[c.id]}});var pr2=prune();if(pr2)toast("أُزيل أيضاً "+countOf(pr2,AR.course)+" يعتمد عليه",true)}else{var n=markWhere(function(c){return lvOf(c)===l});if(!n)toast("لا شيء يُعلَّم هنا قبل مسبقاته",true)}paint();return}var el=e.target.closest(".opt");if(el)toggle(el)});
  var lvq=document.getElementById("lvq");if(lvq)lvq.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var L=Number(b.getAttribute("data-l"));
    /* الاختصارُ يضع الحالَ كما قيل بالضبط: يمسح ثم يعلّم ما حتى المستوى (بمسبقاته)، فلا يبقى تعليمٌ أعلى من المستوى المختار. */
    set={};eq={};d.lvPick=L;var n=L?markWhere(function(c){var l=lvOf(c);return l>0&&l<=L}):0;
    [].forEach.call(lvq.querySelectorAll("button"),function(x){x.setAttribute("aria-pressed",x===b?"true":"false")});
    toast(L?(n?"عُلّم "+countOf(n,AR.course)+" — عدّل ما لم تنجزه":"لا جديد يُعلَّم قبل مسبقاته"):"مستجد: لا شيء مُعلَّم");paint()});
  lst.addEventListener("keydown",function(e){if(e.key===" "||e.key==="Enter"){var el=e.target.closest(".opt");if(el){e.preventDefault();toggle(el)}}});
  q.addEventListener("input",paint);
  document.querySelectorAll('.seg[aria-label="تصفية"] button').forEach(function(b){b.addEventListener("click",function(){d.filter=b.getAttribute("data-f");document.querySelectorAll('.seg[aria-label="تصفية"] button').forEach(function(x){x.setAttribute("aria-pressed",x===b?"true":"false")});paint()})});
  document.getElementById("bk").addEventListener("click",function(){dockEl.innerHTML="";d.passed=Object.keys(set).map(Number);
    if(!S.state.profile.setupDone||S.draft.fromStart){d.step=S.plans&&S.plans.length>1?2:1;viewSetup()}else{S.draft=null;setView("home")}});
  document.getElementById("sv").addEventListener("click",function(){var b=this,label=b.textContent;b.disabled=true;b.textContent="يحفظ…";d.passed=Object.keys(set).map(Number);
    api("PUT","/api/public/me/profile",{sectionId:d.sectionId,collegeId:d.collegeId||undefined,curriculumPlanId:d.planId,passedCourseIds:Object.keys(set).map(Number),transfer:transfer,equivalentCourseIds:transfer?Object.keys(eq).filter(function(k){return set[k]}).map(Number):[]}).then(function(r){
      if(!r.ok){b.disabled=false;b.textContent=label;if(!signedOut(r))toast(r.d.error||"تعذّر الحفظ",true);return}
      dockEl.innerHTML="";S.state.profile=r.d;S.draft=null;S.offered=null;
      /* أولُ إعداد: سطرُ «مقترحات فقط» كان فوق الحفظ، فالحفظُ إقرارُه — لا شاشةَ «فهمت» بعده. */
      if(first){var k=masariAckKey();S.state.profile.masariAck=k;api("POST","/api/public/me/ack",{key:k})}
      S.firstRun=false;toast("تم حفظ ملفّك");setView("home")})});
  paint()};
  if(S.plans&&S.plans.length&&S.draft.sectionId)load();else api("GET","/api/public/me/plan?sectionId="+d.sectionId).then(function(r){if(!r.ok){if(!signedOut(r))toast(r.d.error||"تعذّر التحميل",true);return}S.plans=r.d.plans;if(!d.planId&&S.plans.length===1)d.planId=S.plans[0].id;load()})}
/* صحيفةٌ أُرشفت أو قسمٌ بلا مقررات: الطالبُ يعيد اختيار صحيفته بزرٍّ واحد (وصحيفةٌ وحيدةٌ صالحة تُختار له). */
function rePickPlan(){var d=startDraft();d.planId="";d.fromStart=true;S.plans=null;
  api("GET","/api/public/me/plan?sectionId="+d.sectionId).then(function(r){if(!r.ok){if(!signedOut(r))toast(r.d.error||"تعذّر التحميل",true);return}
    S.plans=r.d.plans||[];var usable=S.plans.filter(function(p){return p.courses&&p.courses.length});
    if(!usable.length){d.step=1;toast("لا صحيفة بمقرراتٍ في تخصصك الآن — اختر تخصصك أو راجع قسمك",true)}else if(usable.length===1){d.planId=usable[0].id;d.step=3}else d.step=2;setView("setup")})}

/* ── الرئيسية ── */
/* يركّب موقعَ إعلانٍ في عنصرٍ من الصفحة. السكربت العام مؤجَّل وقد يصل بعد هذه الدالة: إن لم يجهز يُؤجَّل الطلب
   ويُنفَّذ حين يجهز (فإن أُعيد رسم العنصر قبلها يسقط القديم ويُركَّب الجديد). لا إعلان قبل الدخول: صفحةُ الدخول تطلب الرقم المدني. */
/* سياقُ الإعلان من ملف الطالب نفسه: كليتُه، ورموزُ ما طلبه، وما بقي عليه من وحدات. لا يغادر المتصفح؛ يفصل به السكربتُ الإعلانات الموجَّهة. */
function adxCtx(o){var p=S.state&&S.state.profile||{},pr=p.progress||null;o.college=p.collegeId||0;o.codes=o.codes||p.wishCodes||[];o.remaining=pr&&typeof pr.remainingUnits==="number"?pr.remainingUnits:-1;return o}
function adxMountLater(id,slot,opt){var box=document.getElementById(id);if(!box)return;
  if(window.AdxMount)window.AdxMount(box,slot,opt);else(window.__adxPending=window.__adxPending||[]).push([box,slot,opt])}
/* الرئيسية بطلبٍ واحد: يجيب الخادمُ بالأجزاء التسعة معاً. إن تعذّر الطلب المجمَّع رجع كلُّ جزءٍ إلى مساره الخاص كما كان. */
var homeP=null;
function homePart(key,fresh){
  if(fresh)return api("GET","/api/public/me/"+key);
  if(!homeP)homeP=api("GET","/api/public/me/home");
  return homeP.then(function(r){var p=r.ok&&r.d&&r.d.parts&&r.d.parts[key];return p&&p.status<500?p:api("GET","/api/public/me/"+key)})}
/* بطاقةٌ تعذّر تحميلها (شبكةٌ أو خادم) لا تختفي صامتة: سطرٌ هادئ وزرُّ إعادة. الجلسةُ المنتهية لها حالتُها وحدها. */
function failed(r){return!!r&&!r.ok&&r.status!==401&&(r.status===0||r.status>=500)}
function quietFail(host,title,retry){if(!host)return;host.innerHTML='<section class="card qfail fade" role="status"><span class="qf-i">'+ic("info")+'</span><span class="qf-t">تعذّر تحميل «'+esc(title)+'» الآن.</span><button type="button" class="link qf-r">أعد المحاولة</button></section>';
  host.querySelector(".qf-r").addEventListener("click",function(){host.innerHTML='<div class="skel" style="block-size:64px"></div>';retry()})}
/* الصحيفةُ بلا مقررات (أُرشفت، أو قسمٌ بلا مقررات): ليست «اكتملت» — يُدعى إلى اختيارها من جديد. */
function noPlan(){var p=S.state&&S.state.profile,pr=p&&p.progress;return!!(p&&p.setupDone)&&!(pr&&Number(pr.totalUnits)>0)}
function heroHeadline(pr){var pc=Math.max(0,Math.min(100,Math.round(Number(pr.percent)||0)));
  if(!(Number(pr.totalUnits)>0))return"صحيفتك تحتاج اختياراً من جديد";
  if(pc>=100||!(pr.remainingUnits>0))return"أكملتَ خطتك كاملة";
  if(!(Number(pr.passedUnits)>0))return'خطتك أمامك: <b>'+pr.remainingUnits+'</b> '+nounFor(pr.remainingUnits,AR.unit);
  return'أنجزتَ <b>'+Math.max(1,pc)+'%</b> من خطتك'}
/* الخطوة التالية: واحدةٌ فقط، تتبع مرحلة الفصل ووضع الطالب؛ تُعاد رسمها حين يتغيّر شيءٌ منها. */
function nextStepInfo(){var s=S.state,p=s&&s.profile;if(!p)return null;var ph=s.phase||{},pr=p.progress||{},w=p.wishes;if(w&&s.term&&w.termId!==s.term.id)w=null;
  var hasW=!!w,rem=Number(pr.remainingUnits)||0,last=!!ph.until&&ph.until===ph.today;
  if(!(Number(pr.totalUnits)>0))return{ic:"layers",t:"اختر صحيفتك من جديد",d:"صحيفتك الحالية بلا مقررات — ربما حدّثها قسمك",go:"اختر صحيفتي",to:"replan"};
  if(ph.mode==="wishes"&&ph.canEditWishes)return hasW?{ic:"heart",t:"راجع رغباتك",d:last?"تعدّلها حتى نهاية اليوم":ph.until?"تعدّلها حتى "+fmtShort(ph.until):"تعدّلها متى شئت",go:"عدّل رغباتي",to:"wishes"}:{ic:"heart",t:"سجّل رغباتك لهذا الفصل",d:last?"اليوم آخرُ يوم · تأخذ دقيقة":"تأخذ دقيقة، ويُبنى جدولك المقترح عليها",go:"سجّل رغباتي",to:"wishes"};
  if(ph.mode==="report"||ph.mode==="frozen"){if(S.tkReady==null)return null;if(S.tkReady)return{ic:"ticket",t:"تابع جدولك المقترح",d:ph.mode==="report"?"إن وجدتَ ما يعيقك فأبلغ القسم من هنا":"جاهزٌ لمراجعتك",go:"افتح جدولي",to:"ticket"}}
  if(rem<=0)return null;
  if(!(Number(pr.passedUnits)>0))return{ic:"edit",t:"أنجزتَ مقرراتٍ من قبل؟",d:"علّمها بلمسة ليحسب مساري ما بقي عليك",go:"علّم ما أنجزت",to:"setup"};
  return{ic:"layers",t:"راجع خطتك وفصولك",d:"اطّلع على ما يمكنك تسجيله وما يلزمك أولاً",go:"افتح خطتي",to:"plan"}}
function nextStepPaint(){var host=document.getElementById("nextStep");if(!host)return;var n=nextStepInfo();if(!n){host.hidden=true;host.innerHTML="";return}
  host.hidden=false;host.innerHTML='<span class="nb">'+ic(n.ic)+'</span><div class="nt"><small>خطوتك الآن</small><b>'+esc(n.t)+'</b><span>'+esc(n.d)+'</span></div><button type="button" class="btn small" id="nextGo">'+esc(n.go)+ic("back","")+'</button>';
  document.getElementById("nextGo").addEventListener("click",function(){
    if(n.to==="setup"){var d=startDraft();d.step=3;setView("setup");return}
    if(n.to==="replan"){rePickPlan();return}
    if(n.to==="plan"){showTab("plan");return}
    var el=document.getElementById(n.to);if(el)reveal(el)})}
function viewHome(){
  homeP=null;S.tkReady=null;S.tab="now";dockEl.innerHTML="";S.tkOverrides={};S.tkRemoved={};S.tkAdded={};S.tkSel=0;S.tkErr="";S.wDraft=null;S.wEdit=false;S.wStep=0;S.wCount=null;var s=S.state,p=s.profile,ph=s.phase,pr=p.progress||{percent:0,passedUnits:0,totalUnits:0,remainingUnits:0};
  /* ما أُنقذ قبل انتهاء الجلسة: مسودةُ الرغبات تعود مفتوحةً كما تُركت، واختيارُ «خطتي» يعود إلى سلّته. */
  var rs=S.restore;S.restore=null;if(rs&&rs.termId===(s.term&&s.term.id)){var back=false;if(rs.wish&&ph.canEditWishes){S.wDraft=rs.wish.draft;S.wEdit=true;S.wStep=rs.wish.step||0;back=true}if(rs.cart&&ph.canEditWishes){S.kmCartRescue=rs.cart;back=true}if(back)setTimeout(function(){toast("أعدنا ما كتبته قبل انتهاء جلستك")},400)}
  var first=p.identity&&p.identity.name?String(p.identity.name).split(" ")[0]:"";
  var terms=termsLeft(pr.remainingUnits),empty=noPlan(),soon=ph.until?(ph.until===ph.today?"حتى اليوم":"حتى "+fmtShort(ph.until)):(ph.nextAt?fmtShort(ph.nextAt):"المرحلة الآن");
  /* ── الواجهة: بطاقةٌ واحدة تقول «أين أنا» — حلقةٌ ورقمان — والباقي في ثلاثة ألسنة. ── */
  var h='<section class="hero me fade"><div class="row" style="gap:16px">'+ring(empty?null:pr.percent)+'<div class="who"><small>'+(first?"أهلاً، "+esc(first):"مساري")+'</small><h1>'+esc(p.sectionName)+'</h1><span>'+(p.planName?esc(p.planName)+" · ":"")+countOf(p.passedUnits,AR.unit)+' مجتازة</span></div><button class="ghost" id="edp" aria-label="عدّل ما أنجزت">'+ic("edit")+'</button></div>'
   +'<p class="hl">'+heroHeadline(pr)+'</p>'
   +'<div class="kpis"><div><b>'+(empty?"—":(pr.remainingUnits||0))+'</b><small>الوحدات المتبقية</small></div><div><b id="kt">'+(empty?"—":(terms||"✓"))+'</b><small id="kts">'+(empty?"فصول للتخرّج":terms?"فصول للتخرّج":"أكملت الصحيفة")+'</small></div><div><b class="w">'+esc(ph.label)+'</b><small>'+esc(soon)+'</small></div></div>'
   +'<small class="rn">'+(empty?'اختر صحيفتك لتظهر النسبة وفصول التخرّج.':'النسبة: ما اجتزته من مجموع وحدات خطتك. وعدد الفصول تقدير بمعدّل '+countOf(defaultUnits(),AR.unit)+' للفصل.')+'</small></section>';
  /* لسان «الآن»: بطاقةٌ واحدة فوق الطيّة تحسبها المرحلة، والباقي مطويٌّ تحت «المزيد». تُنقل المضيفات بين الموضعين ولا يتغيّر معرّفها. */
  h+='<div class="pane" data-pane="now" id="pane-now" role="tabpanel" aria-labelledby="tab-now" tabindex="-1"><section class="next fade" id="nextStep" hidden></section><div id="visitChanges"></div><div id="noticesTop"></div><div id="primarySlot"></div>'+(empty?'':'<a class="mf-card fade" href="/me/film"><span class="mf-card-m" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg></span><span class="mf-card-t"><b>فيلمي</b><small>ما أنجزت وما ينتظرك هذا الفصل في نصف دقيقة</small></span><span class="mf-card-go"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>شاهد</span></a>')+'<div id="adx-me-box"></div>'
   +'<details class="more later" id="later" hidden><summary id="laterSum"></summary><div id="laterBody">'
   +'<div id="notices" data-o="0"></div><div id="cases" data-o="1"></div><div id="ticket" data-o="2"></div><div id="report" data-o="3"></div><div id="wishes" data-o="4"></div><div id="caseRequest" data-o="5"></div>'
   +'<section class="card fade" id="journey" data-o="6"><h2><span class="b">'+ic("clock")+'</span>رحلة الفصل</h2>'+track()+(ph.nextAt&&ph.nextAt!==ph.today?'<button type="button" class="btn alt small" id="icsNext">'+ic("cal")+'ذكّرني بـ«'+esc(ph.nextLabel||"الموعد القادم")+'» '+esc(fmtShort(ph.nextAt))+'</button>':'')+'</section>'
   +'</div></details></div>';
  h+='<div class="pane" data-pane="plan" id="pane-plan" role="tabpanel" aria-labelledby="tab-plan" tabindex="-1" hidden><div id="advice"></div>'+(pr.remainingUnits?'<section class="card fade">'+whatIfHtml()+'</section>':'')
   +(empty?'':'<details class="more how fade"><summary>'+ic("info")+' كيف قدّرنا التخرج؟</summary><p class="muted">'+(pr.remainingUnits?'نحو '+countOf(terms,AR.term)+' بحسب المتبقي ومعدل '+countOf(lim("termUnits",13.5),AR.unit)+' في الفصل.':'أكملت وحدات الصحيفة بحسب المقررات التي علّمتها.')+' تقدير يتغير مع تحديث إنجازك والقواعد المعتمدة، وليس موعداً رسمياً.</p></details>')+'</div>';
  h+='<div class="pane" data-pane="me" id="pane-me" role="tabpanel" aria-labelledby="tab-me" tabindex="-1" hidden>'
   +(p.identity?'<section class="card idn fade"><div class="row" style="gap:12px"><span class="ic">'+ic("user")+'</span><div class="tx"><b>'+esc(p.identity.name)+'</b><small>الرقم المدني <bdi dir="ltr">'+esc(p.identity.civilMasked)+'</bdi></small></div><button type="button" class="link" id="nmb">تصحيح</button></div></section>':"")
   +'<section class="card fade"><div class="acts"><button class="act" id="chg">'+ic("key")+'<span>غيّر الرمز</span></button><button class="act" id="out">'+ic("out")+'<span>اخرج</span></button><button class="act bad" id="del">'+ic("trash")+'<span>احذف ملفّي</span></button></div><p class="priv">'+ic("shield")+' يُحفظ حتى '+esc(fmtDate(p.keepsUntil))+(p.keepsReason==="inactive"?" ما لم تعد إليه":"")+'، ثم يُحذف وحده.</p></section></div>';
  app.innerHTML=h;wireWhatIf(pr.remainingUnits);animateRings();markOverflow();adxMountLater("adx-me-box","me",adxCtx({}));
  var tab=function(k,i,t,on){return '<button type="button" role="tab" id="tab-'+k+'" aria-controls="pane-'+k+'" data-tab="'+k+'" aria-selected="'+(on?"true":"false")+'" tabindex="'+(on?"0":"-1")+'">'+ic(i)+'<span>'+t+'</span>'+(k==="now"?'<i class="dot" id="nowdot" hidden></i>':'')+'</button>'};
  dockEl.innerHTML='<nav class="tabs" role="tablist" aria-label="أقسام مساري">'+tab("now","home","الآن",true)+tab("plan","layers","خطتي",false)+tab("me","user","ملفي",false)+'</nav>';
  dockEl.querySelectorAll("[data-tab]").forEach(function(b){b.addEventListener("click",function(){showTab(b.getAttribute("data-tab"))})});
  /* لوحةُ مفاتيح الألسنة: الأسهم تنقل بينها (والاتجاهُ من اليمين في العربية)، وHome/End للطرفين. */
  dockEl.querySelector("nav.tabs").addEventListener("keydown",function(e){var keys=["now","plan","me"],i=keys.indexOf(S.tab),n=-1;
    if(e.key==="ArrowLeft")n=(i+1)%3;else if(e.key==="ArrowRight")n=(i+2)%3;else if(e.key==="Home")n=0;else if(e.key==="End")n=2;if(n<0)return;
    e.preventDefault();showTab(keys[n]);var b=document.getElementById("tab-"+keys[n]);if(b)b.focus()});
  placeTabs();nextStepPaint();
  document.getElementById("edp").addEventListener("click",function(){var d=startDraft();d.step=3;setView("setup")});
  document.getElementById("out").addEventListener("click",function(){doExit(this)});
  document.getElementById("chg").addEventListener("click",sheetCode);
  var nmb=document.getElementById("nmb");if(nmb)nmb.addEventListener("click",sheetName);
  document.getElementById("del").addEventListener("click",sheetForget);
  var icsB=document.getElementById("icsNext");if(icsB)icsB.addEventListener("click",function(){addToCalendar("next")});
  recoveryHomeHook();extrasHook();
  laterMO=null;S.homeReady=false;renderWishes();laterUpdate();
  loadNotices();loadCases();loadCaseRequest();loadTicket();loadReport();loadPlan();
  var ready=function(){if(S.homeReady)return;S.homeReady=true;laterUpdate()};
  if(homeP)homeP.then(function(){setTimeout(ready,80)});setTimeout(ready,4000);
  var want=S.keepTab||(location.hash==="#plan"?"plan":"");S.keepTab="";if(want)showTab(want);
}
function showTab(t){if(KM.dirty&&t!=="plan"&&S.view==="home"){KM.dirty=false;S.keepTab=t;viewHome();return}
  S.tab=t;var ap=document.querySelector(".app");if(ap)ap.classList.toggle("km-on",t==="plan"&&KM.ready);if(t!=="plan")kmClose();kmBarUpdate();
  var panes=document.querySelectorAll(".pane");for(var i=0;i<panes.length;i++)panes[i].hidden=panes[i].getAttribute("data-pane")!==t;
  document.querySelectorAll("nav.tabs [data-tab]").forEach(function(b){var on=b.getAttribute("data-tab")===t;b.setAttribute("aria-selected",on?"true":"false");b.setAttribute("tabindex",on?"0":"-1")});window.scrollTo(0,0);animateRings()}
/* ── «الآن»: بطاقةٌ رئيسية واحدة ── */
var LATER_KEYS=["notices","cases","ticket","report","wishes","caseRequest","journey"];
var laterBusy=false,laterMO=null,laterTimer=0;
function hostFilled(el){return!!el&&el.innerHTML.replace(/\s+/g,"")!==""}
function hostReal(el){return hostFilled(el)&&!el.querySelector(".qfail")}
function primaryOrder(){var m=S.state&&S.state.phase?S.state.phase.mode:"";if(m==="wishes")return["wishes","ticket"];if(m==="report")return["report","ticket"];if(m==="frozen")return["ticket","wishes"];return[]}
function laterPlace(el,body){var o=Number(el.getAttribute("data-o")),kids=body.children,ref=null;for(var i=0;i<kids.length;i++){if(Number(kids[i].getAttribute("data-o"))>o){ref=kids[i];break}}body.insertBefore(el,ref)}
function laterObserve(){var body=document.getElementById("laterBody"),slot=document.getElementById("primarySlot"),top=document.getElementById("noticesTop");if(!body||!slot||!top||typeof MutationObserver!=="function")return;
  laterMO=new MutationObserver(function(){clearTimeout(laterTimer);laterTimer=setTimeout(laterUpdate,30)});
  [body,slot,top].forEach(function(n){laterMO.observe(n,{childList:true,subtree:true})})}
function laterUpdate(){var body=document.getElementById("laterBody"),slot=document.getElementById("primarySlot"),top=document.getElementById("noticesTop"),box=document.getElementById("later");if(!body||!slot||!top||!box||laterBusy)return;
  laterBusy=true;if(laterMO){laterMO.disconnect();laterMO=null}
  var els={};LATER_KEYS.forEach(function(k){els[k]=document.getElementById(k)});
  var want="journey",order=primaryOrder();for(var i=0;i<order.length;i++){if(hostReal(els[order[i]])){want=order[i];break}}
  /* قبل وصول الرئيسية: تُحجز مساحةُ البطاقة المنتظَرة بهيكلٍ فلا تقفز الصفحة حين تصل. */
  var pending=!S.homeReady&&order.length>0&&want==="journey";if(pending)want="";
  var nt=els.notices;if(nt){var loud=nt.getAttribute("data-loud")==="1"&&hostFilled(nt);if(loud){if(nt.parentNode!==top)top.appendChild(nt)}else if(nt.parentNode!==body)laterPlace(nt,body)}
  /* «طلب للقسم» لا يظهر إلا لمن ينطبق عليه (تعذّر جدوله): فيصعد تحت البطاقة الرئيسية بدل أن يُطوى. */
  var raise=hostFilled(els.caseRequest)&&want!=="caseRequest"?"caseRequest":"";
  LATER_KEYS.forEach(function(k){var el=els[k];if(!el||k==="notices")return;if(k===want||k===raise){if(el.parentNode!==slot)slot.appendChild(el)}else if(el.parentNode!==body)laterPlace(el,body)});
  if(raise&&want&&els[want]&&els[raise].previousElementSibling!==els[want])slot.appendChild(els[raise]);
  var sk=document.getElementById("primSkel");if(pending){if(!sk){sk=document.createElement("div");sk.id="primSkel";sk.className="skel";slot.appendChild(sk)}}else if(sk)sk.remove();
  var n=0;LATER_KEYS.forEach(function(k){var el=els[k];if(el&&el.parentNode===body&&hostFilled(el))n++});
  box.hidden=n===0;if(isWide())box.open=true;var sm=document.getElementById("laterSum");if(sm)sm.innerHTML=ic("down")+' المزيد من مساري ('+n+')';
  laterBusy=false;laterObserve()}
function reveal(el){var dt=el.closest&&el.closest("details.later");if(dt)dt.open=true;var pane=el.closest&&el.closest(".pane");if(pane&&pane.hidden)showTab(pane.getAttribute("data-pane"));if(el.scrollIntoView)el.scrollIntoView({behavior:"smooth",block:"center"})}
var DAYN=["أحد","اثنين","ثلاثاء","أربعاء","خميس"];
function hhmm(m){var h=Math.floor(m/60),n=m%60;return (h<10?"0":"")+h+":"+(n<10?"0":"")+n}
function slotsText(slots){var g={};slots.forEach(function(x){var k=hhmm(x.start)+"–"+hhmm(x.end);(g[k]=g[k]||[]).push(DAYN[x.day]||"")});return Object.keys(g).map(function(k){return g[k].join(" · ")+' <bdi dir="ltr">'+k+'</bdi>'}).join("، ")}
var WHY={prereq:"ينقصك مسبقه",full:"امتلأت شعبه",conflict:"يتعارض مع غيره",units:"فوق وحداتك المطلوبة","not-offered":"لا يُطرح هذا الفصل"};
var NT_ICON={spark:"spark",home:"home",edit:"edit",ticket:"ticket",check:"check",info:"info",clock:"clock",lock:"lock"},NT_TARGET={setup:"edp",wishes:"wishes",ticket:"ticket",report:"report",cases:"cases",advice:"advice"};
function loadNotices(fresh){var host=document.getElementById("notices");if(!host)return;
  homePart("notices",fresh).then(function(r){if(failed(r)){host.setAttribute("data-loud","0");quietFail(host,"ما الجديد؟",function(){loadNotices(true)});return}
    if(!r.ok||!r.d.notices||!r.d.notices.length){host.setAttribute("data-loud","0");host.innerHTML="";return}
    var list=r.d.notices.filter(function(n){return!(n.target==="wishes"&&document.querySelector("#wishes .card"))}),showAll=false;if(!list.length){host.innerHTML="";return}
    function paint(){var shown=showAll?list:list.slice(0,3);var dot=document.getElementById("nowdot");if(dot)dot.hidden=!list.some(function(n){return n.tone==="action"||n.tone==="alert"});
      host.setAttribute("data-loud",list.some(function(n){return n.tone==="action"||n.tone==="alert"})?"1":"0");var h='<section class="card nt fade"><h2><span class="b">'+ic("spark")+'</span>ما الجديد؟'+(list.filter(function(n){return n.tone==="action"||n.tone==="alert"}).length?'<span class="chip gold">'+list.filter(function(n){return n.tone==="action"||n.tone==="alert"}).length+'</span>':'')+'</h2>';
      shown.forEach(function(n,i){h+='<button type="button" class="it '+n.tone+'" data-i="'+i+'"><span class="ic">'+ic(NT_ICON[n.icon]||"info")+'</span><span class="tx"><b>'+esc(n.title)+'</b>'+(n.detail?'<small>'+esc(n.detail)+'</small>':'')+'</span>'+ic("fwd","go")+'</button>'});
      if(list.length>3&&!showAll)h+='<button type="button" class="link" id="ntall">عرض الكل ('+list.length+')</button>';
      host.innerHTML=h+'</section>';
      host.querySelectorAll(".it").forEach(function(b){b.addEventListener("click",function(){var n=shown[Number(b.getAttribute("data-i"))],el=document.getElementById(NT_TARGET[n.target]||"");if(el)reveal(el);if(n.target==="setup"&&el)el.click()})});
      var all=document.getElementById("ntall");if(all)all.addEventListener("click",function(){showAll=true;paint()})}
    paint()})}
function loadCases(fresh){var host=document.getElementById("cases");if(!host)return;
  homePart("cases",fresh).then(function(r){if(failed(r)){quietFail(host,"حالاتي",function(){loadCases(true)});return}
    if(!r.ok||!r.d.cases||!r.d.cases.length){host.innerHTML="";return}
    var rows=r.d.cases,h='<section class="card fade"><h2><span class="b">'+ic("ticket")+'</span>حالاتي</h2><p class="muted">متابعة الطلبات التي أرسلتها، بما فيها الطلبات السابقة.</p>';
    rows.forEach(function(c){h+='<article class="case-row"><div class="case-head"><b>'+esc(c.title)+'</b><span class="chip '+(c.statusCode==="approved"?"ok":c.statusCode==="committee-rejected"||c.statusCode==="rejected"?"gold":"")+'">'+esc(c.status)+'</span></div><div class="row between"><span class="muted">'+esc(c.term)+'</span><bdi class="ref">'+esc(c.caseRef)+'</bdi></div>';
      if(c.courses&&c.courses.length)h+='<div class="case-courses">'+c.courses.map(function(course){return '<span class="case-course">'+esc(course.name)+(course.dropped?' · أُزيل من الطلب':course.state!=="pending"?' · '+esc(course.status):'')+'</span>'}).join("")+'</div>';
      if(c.detail)h+='<p class="case-detail">'+esc(c.detail)+'</p>';h+='</article>'});
    host.innerHTML=h+'</section>'})}
/* ── طلبٌ للقسم: ثلاث بلاطات (مقرر لم يُفتح · تعارض · خريج/متوقع تخرّجه) ← ورقةٌ لكلٍّ منها. هو الاستبيانُ نفسُه بعد دمجه في مساري. ── */
function tileHtml(k,i,title,sub,dim){return '<button type="button" class="tile'+(dim?" dim":"")+'" data-k="'+k+'"><span class="ti">'+ic(i)+'</span><b>'+title+'</b><small>'+sub+'</small></button>'}
function cardHtml(i,title,body){return '<section class="card fade"><h2><span class="b">'+ic(i)+'</span>'+title+'</h2>'+body+'</section>'}
function loadCaseRequest(fresh){var host=document.getElementById("caseRequest");if(!host)return;
  Promise.all([homePart("request-context",fresh),homePart("graduate",fresh)]).then(function(rs){
    var c=rs[0].ok&&rs[0].d.ready&&rs[0].d.canRequest?rs[0].d:null,g=rs[1].ok&&rs[1].d.ready&&rs[1].d.ruleSaved&&rs[1].d.canRequest?rs[1].d:null;
    S.reqCtx=c;S.grad=g;var t="";
    if(c&&c.courses&&c.courses.length)t+=tileHtml("new-course","plus","مقرر لم يُفتح","اطلب فتحه");
    if(c&&(c.conflictPairs||[]).length)t+=tileHtml("course-conflict","swap","تعارض مقررين","تعذّر حلّه");
    if(g)t+=tileHtml("graduate","cap","خريج / متوقع",g.existing?"قُدّم طلبك":(g.enough?"استوفيت الوحدات":g.passedUnits+" / "+g.threshold),!g.enough);
    if(!t){if(failed(rs[0])||failed(rs[1]))quietFail(host,"طلب للقسم",function(){loadCaseRequest(true)});else host.innerHTML="";return}
    host.innerHTML=cardHtml("ticket","طلب للقسم",'<p class="muted">تعذّر تكوين جدول؟ اطلب مراجعة القسم.</p><div class="tiles">'+t+'</div>');
    host.querySelectorAll(".tile").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-k");if(k==="graduate")reqGrad(g);else reqCourses(c,k)})})})}
function reqShell(title,body,sendLabel){return '<h3>'+title+'</h3>'+body+errBox("crerr")+(sendLabel?'<button class="btn" id="crsend" disabled>'+sendLabel+'</button>':'')+'<button class="btn alt" id="crx">إغلاق</button>'}
function reqDone(r){var cases=r.d.cases||[{sectionName:"القسم المختص",caseRef:r.d.caseRef}],h='<div class="done"><span class="okc">'+ic("check")+'</span><h3>وصل طلبك</h3><p class="lead">وصل طلبك للأقسام المعنية.</p>';
  cases.forEach(function(c){h+='<p class="muted">'+esc(c.sectionName)+' · رقم الحالة</p><div class="ref">'+esc(c.caseRef)+'</div>'});
  h+='<button class="btn" id="crx2">تمّ</button></div>';var el=document.querySelector(".sheet");if(el){el.innerHTML='<div class="grab"></div>'+h;document.getElementById("crx2").addEventListener("click",closeSheet)}loadCases(true);toast("وصل طلبك")}
function reqConsent(){return '<label class="chk"><input type="checkbox" id="crconsent"><span>أوافق على إرسال اسمي ورقمي المدني إلى القسم لمراجعة هذا الطلب.</span></label>'}
function reqCourses(d,kind){
  var options=function(list){return '<option value="">اختر المقرر</option>'+list.map(function(c){return '<option value="'+c.id+'">'+esc(c.code)+' · '+esc(c.name)+(c.sectionName?' · '+esc(c.sectionName):'')+'</option>'}).join("")};
  var conflict=kind==="course-conflict",body='<p class="muted">يصل اختيارك للقسم المختص للمراجعة. لا يثبت الأهلية ولا يحجز مقعداً.</p>';
  if(conflict)body+='<p class="muted">طلب التعارض لا يظهر إلا إذا لم نجد توليفة منشورة خالية منه.</p><div class="field"><label for="crone">المقرر المتعثر في صحيفتك</label><select class="inp" id="crone">'+options(d.conflictOwnCourses||[])+'</select><label for="crtwo" style="margin-block-start:8px">المقرر الآخر</label><select class="inp" id="crtwo">'+options([])+'</select></div>';
  else body+='<div class="field"><span class="lbl">اختر ما يحتاج فتحاً (حتى 12)</span><div class="list" style="max-block-size:34dvh;overflow:auto">'+(d.courses||[]).map(function(c){return '<label class="opt"><span class="tx"><b>'+esc(c.name)+'</b><small><bdi>'+esc(c.code)+'</bdi></small></span><input type="checkbox" name="crcourse" value="'+c.id+'"></label>'}).join("")+'</div></div>';
  body+='<div class="field"><label for="crdetails">سبب مختصر</label><textarea class="inp" id="crdetails" maxlength="600" rows="3" placeholder="اكتب ما يحتاج القسم معرفته"></textarea></div>'+reqConsent();
  var el=sheet(reqShell(conflict?"تعارض مقررين":"مقرر لم يُفتح",body,"أرسل الطلب"));
  var send=document.getElementById("crsend"),one=document.getElementById("crone"),two=document.getElementById("crtwo");
  document.getElementById("crx").addEventListener("click",closeSheet);
  function ids(){if(conflict)return[Number((one||{}).value||0),Number((two||{}).value||0)];var out=[],cs=el.querySelectorAll('input[name="crcourse"]:checked');for(var i=0;i<cs.length;i++)out.push(Number(cs[i].value));return out}
  function ready(){var i=ids();return(conflict?(i[0]>0&&i[1]>0):i.length>0)&&document.getElementById("crdetails").value.trim().length>=3&&document.getElementById("crconsent").checked}
  function sync(){send.disabled=!ready()}
  if(conflict){var fill=function(){var id=Number(one.value||0),list=(d.conflictCourses||[]).filter(function(c){return(d.conflictPairs||[]).some(function(p){return Number(p.ownCourseId)===id&&Number(p.otherCourseId)===Number(c.id)})});two.innerHTML=options(list);sync()};one.addEventListener("change",fill);two.addEventListener("change",sync)}
  el.addEventListener("input",sync);el.addEventListener("change",function(e){if(e.target&&e.target.name==="crcourse"&&e.target.checked&&el.querySelectorAll('input[name="crcourse"]:checked').length>12){e.target.checked=false;showErr("crerr","يمكنك اختيار حتى 12 مقرراً في الطلب الواحد.")}sync()});
  send.addEventListener("click",function(){send.disabled=true;showErr("crerr","");
    api("POST","/api/public/me/request",{requestType:kind,courseIds:ids(),details:document.getElementById("crdetails").value,consent:true}).then(function(r){if(!r.ok){send.disabled=false;showErr("crerr",r.d.error||"تعذّر إرسال الطلب");return}reqDone(r)})})}
function reqGrad(g){
  var pct=g.threshold?Math.min(100,Math.round(g.passedUnits/g.threshold*100)):0;
  var meter='<div class="gm"><div class="gm-top"><b>'+g.passedUnits+'</b><small>من '+countOf(g.threshold,AR.unit)+(g.thresholdExact?'':' (الأدنى)')+'</small><span class="chip">'+(g.summer?"الفصل الصيفي":"الفصل العادي")+'</span></div><div class="gm-bar" role="img" aria-label="'+pct+'%"><i style="inline-size:'+pct+'%"></i><span class="gm-flag">'+ic("flag")+'</span></div><p class="hint'+(g.enough?' ok':'')+'">'+(g.enough?'استوفيت وحدات الخريج — ارفع صحيفتك للتدقيق.':'ينقصك '+countOf(g.short,AR.unit)+' لتقدّم طلب الخريج.')+'</p></div>';
  if(!g.enough){sheet(reqShell("خريج / متوقع تخرّجه",meter+'<p class="muted">تُحسب من المقررات التي علّمتها في ملفّك. عدّلها إن نسيت مقرراً.</p>',""));document.getElementById("crx").addEventListener("click",closeSheet);return}
  var RS=[["field-conflict","مقرر يتعارض مع وقت الميداني","swap"],["field-prerequisite-conflict","مسبق ميداني يتعارض مع مسبق آخر","layers"]];
  var body=meter+(g.existing?'<div class="note">'+ic("info")+'<span>لديك طلب سابق · رقم الحالة <bdi dir="ltr">'+esc(g.existing.caseRef)+'</bdi> — الإرسال يحدّثه.</span></div>':'')
   +'<div class="field"><span class="lbl">ما نوع طلبك؟</span><div class="rsns" role="radiogroup">'+RS.map(function(r){return '<button type="button" class="rsn" role="radio" aria-checked="false" data-r="'+r[0]+'">'+ic(r[2])+'<span>'+r[1]+'</span></button>'}).join("")+'</div></div>'
   +'<div class="field"><label for="crdetails">اكتب سبب احتياجك</label><textarea class="inp" id="crdetails" maxlength="600" rows="3" placeholder="ملاحظاتك للقسم"></textarea></div>'
   +'<div class="field"><span class="lbl">صحيفة التخرّج الرسمية</span><label class="upl" id="upl"><input type="file" id="upf" accept="application/pdf,image/*" hidden><span class="ti">'+ic("up")+'</span><b>ارفعها للتدقيق</b><small>PDF أو صورة واضحة · حتى 14 ميغابايت</small></label><div id="upst" role="status" aria-live="polite"></div></div>'+reqConsent();
  var el=sheet(reqShell("خريج / متوقع تخرّجه",body,"أرسل الطلب")),send=document.getElementById("crsend"),proof="",reason="";
  document.getElementById("crx").addEventListener("click",closeSheet);
  function sync(){send.disabled=!(reason&&proof&&document.getElementById("crdetails").value.trim().length>=3&&document.getElementById("crconsent").checked)}
  el.querySelectorAll(".rsn").forEach(function(b){b.addEventListener("click",function(){reason=b.getAttribute("data-r");el.querySelectorAll(".rsn").forEach(function(x){x.setAttribute("aria-checked",x===b?"true":"false")});sync()})});
  el.addEventListener("input",sync);el.addEventListener("change",sync);
  var upf=document.getElementById("upf"),st=document.getElementById("upst");
  upf.addEventListener("change",function(){var f=upf.files&&upf.files[0];if(!f)return;proof="";sync();showErr("crerr","");
    if(f.size>14*1024*1024){st.innerHTML='<div class="err">حجم الملف أكبر من 14 ميغابايت. صوّر الصفحة الرسمية وحدها أو احفظها PDF بحجمٍ أصغر.</div>';return}
    st.innerHTML='<div class="chip gold">'+ic("clock","")+' يتحقق من «'+esc(f.name.slice(0,40))+'»… قد يستغرق دقيقة</div>';
    fetch("/api/public/me/graduate/proof",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/octet-stream","x-file-type":f.type||"application/pdf"},body:f})
      .then(function(r){return r.text().then(function(t){var d={};try{d=t?JSON.parse(t):{}}catch(e){}return{ok:r.ok,d:d}})})
      .catch(function(){return{ok:false,d:{error:"تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة."}}})
      .then(function(r){if(!r.ok||!r.d.proofToken){upf.value="";st.innerHTML='<div class="err">'+esc(r.d.error||"تعذّر التحقق من الصحيفة")+'</div>';return}
        proof=r.d.proofToken;st.innerHTML='<div class="chip ok">'+ic("check","")+' تم التحقق · اجتزت '+countOf(r.d.passedUnits,AR.unit)+'</div>';sync()})});
  send.addEventListener("click",function(){send.disabled=true;showErr("crerr","");
    api("POST","/api/public/me/request",{requestType:"graduate",graduateReason:reason,details:document.getElementById("crdetails").value,proofToken:proof,consent:true}).then(function(r){
      if(!r.ok){send.disabled=false;if(r.d.code==="proof-expired"||r.d.code==="proof-required"){proof="";upf.value="";st.innerHTML='<div class="err">'+esc(r.d.error)+'</div>'}else showErr("crerr",r.d.error||"تعذّر إرسال الطلب");return}reqDone(r)})})}
function loadTicket(fresh){var host=document.getElementById("ticket");if(!host)return;
  homePart("ticket",fresh).then(function(r){S.tkReady=!!(r.ok&&r.d.ready);nextStepPaint();if(failed(r)){quietFail(host,"جدولي المقترح",function(){loadTicket(true)});return}if(!r.ok||!r.d.ready){host.innerHTML="";return}var t=r.d;S.ticket=t;S.tkPlan=S.tkPlan||"A";paintTicket(host)})}
/* ── التذكرة: أسبوعُه على شبكة. المس مقرراً: شعبُه البديلة أشباحٌ على الشبكة (الأحمر يتعارض)، وبدّله بمقررٍ آخر أو أزِله.
   كلُّه معاينةٌ شخصية — لا يغيّر جدول القسم — وزرٌّ واحد يحوّل ما اخترتَه إلى رغباتك. ── */
var PAL=["#1f6b5c","#8d6423","#3b6ea5","#a0522d","#6b4e9b","#2f7f8f","#9a4a6a","#5a7d2a"];
function clash(a,b){return(a||[]).some(function(l){return(b||[]).some(function(r){return l.day===r.day&&l.start<r.end&&r.start<l.end})})}
function tkColor(id){S.tkColor=S.tkColor||{};if(S.tkColor[id]==null)S.tkColor[id]=PAL[Object.keys(S.tkColor).length%PAL.length];return S.tkColor[id]}
function tkItems(cur){var out=[];
  cur.items.forEach(function(i){var key=cur.label+":"+i.courseId;if(S.tkRemoved[key])return;var alt=S.tkOverrides[key];
    out.push(alt?{courseId:i.courseId,name:i.name,code:i.code,credit:i.credit,tight:alt.tight,timesVisible:i.timesVisible,section:alt.section,slots:alt.slots,offeringId:alt.offeringId,alternatives:i.alternatives,base:i}:i)});
  (S.tkAdded[cur.label]||[]).forEach(function(a){out.push(a)});
  return out}
function tkOptions(it){if(it.added)return it.options;var base=it.base||it;
  return [{offeringId:base.offeringId,section:base.section,slots:base.slots,tight:base.tight,isBase:true}].concat(base.alternatives||[])}
function tkUnits(items){var n=0;items.forEach(function(i){n+=Number(i.credit)||0});return n}
function tkSet(cur,courseId,offeringId){
  var items=tkItems(cur),it=items.filter(function(x){return Number(x.courseId)===Number(courseId)})[0];if(!it)return false;
  var opt=tkOptions(it).filter(function(o){return o.offeringId===offeringId})[0];if(!opt)return false;
  for(var n=0;n<items.length;n++)if(items[n]!==it&&clash(items[n].slots,opt.slots)){S.tkErr="هذه الشعبة تتعارض مع مقرر آخر في خطتك؛ اختر شعبة أخرى.";return false}
  S.tkErr="";
  if(it.added){it.offeringId=opt.offeringId;it.section=opt.section;it.slots=opt.slots;it.tight=!!opt.tight}
  else{var key=cur.label+":"+courseId;if(opt.isBase)delete S.tkOverrides[key];else S.tkOverrides[key]=opt}
  return true}
function tkDrop(cur,courseId){var key=cur.label+":"+courseId,base=cur.items.filter(function(i){return Number(i.courseId)===Number(courseId)})[0];
  if(base){S.tkRemoved[key]=true;delete S.tkOverrides[key]}else S.tkAdded[cur.label]=(S.tkAdded[cur.label]||[]).filter(function(a){return Number(a.courseId)!==Number(courseId)})}
function tkEdited(cur){var any=false;Object.keys(S.tkRemoved).forEach(function(k){if(k.indexOf(cur.label+":")===0)any=true});return any||(S.tkAdded[cur.label]||[]).length>0}
/* تلميحُ التنقّل بين الحرمين: هادئٌ لا يمنع. المدةُ من سياسة التسجيل (t.travel) والقاعدةُ مشتركة مع الخادم. */
function tkTravel(items){var t=S.ticket,flat=[],map={};if(!t||!t.travel)return map;
  items.forEach(function(i){if(!i.timesVisible)return;(i.slots||[]).forEach(function(s){flat.push({id:String(i.courseId),day:s.day,start:s.start,end:s.end,c:s.c})})});
  travelHints(t.travel,flat).forEach(function(x){map[x.id+"|"+x.day]=x.need});return map}
function tkTravelNeed(map,courseId){var best=0;Object.keys(map).forEach(function(k){if(k.indexOf(courseId+"|")===0&&map[k]>best)best=map[k]});return best}
function tkTravelText(need){return "انتقال بين الحرمين: يلزم "+countOf(need,AR.minute)}
function tkClock(m){var h=Math.floor(m/60),mm=m%60;return h+':'+(mm<10?'0':'')+mm}
function tkLongestGap(items){var by={},best=null;
  items.forEach(function(i){if(!i.timesVisible)return;(i.slots||[]).forEach(function(s){(by[s.day]=by[s.day]||[]).push(s)})});
  Object.keys(by).forEach(function(d){var a=by[d].sort(function(x,y){return x.start-y.start});
    for(var n=1;n<a.length;n++){var g=a[n].start-a[n-1].end;if(g>=60&&(!best||g>best.min))best={day:Number(d),from:a[n-1].end,to:a[n].start,min:g}}});
  return best}
/* لحظتان تُضافان إلى «وقت الفراغ»: انتهاءُ محاضرات يومٍ (أبكرُ الأيام انتهاءً)، وفراغٌ بين محاضرتين متتاليتين في المبنى نفسه (من معرّف المبنى الثابت). */
function tkMoments(items){var by={},after=null,near=null;
  items.forEach(function(i){if(!i.timesVisible)return;(i.slots||[]).forEach(function(s){(by[s.day]=by[s.day]||[]).push(s)})});
  Object.keys(by).forEach(function(d){var a=by[d].sort(function(x,y){return x.start-y.start}),last=a[a.length-1].end;
    if(!after||last<after.at)after={day:Number(d),at:last};
    for(var n=1;n<a.length;n++){var g=a[n].start-a[n-1].end;if(a[n].b&&a[n].b===a[n-1].b&&g>=30&&g<=180&&(!near||g>near.min))near={day:Number(d),from:a[n-1].end,to:a[n].start,min:g}}});
  return{after:after,near:near}}
function tkPlanFit(plan){var items=plan.items||[],units=items.reduce(function(n,i){return n+(Number(i.credit)||0)},0),w=S.state&&S.state.profile&&S.state.profile.wishes;if(w&&S.state.term&&w.termId!==S.state.term.id)w=null;var target=fitUnits(w&&w.targetUnits),allTimes=items.length>0&&items.every(function(i){return i.timesVisible}),days={},early=0,late=0,gap=0;
  if(allTimes){items.forEach(function(i){(i.slots||[]).forEach(function(s){days[s.day]=true;if(s.start<540)early++;if(s.start>=780)late++})});var by={};items.forEach(function(i){(i.slots||[]).forEach(function(s){(by[s.day]||(by[s.day]=[])).push(s)})});Object.keys(by).forEach(function(d){var a=by[d].sort(function(x,y){return x.start-y.start});for(var j=1;j<a.length;j++)gap+=Math.max(0,a[j].start-a[j-1].end)})}
  var constraints=w&&w.constraints||{},unitFit=Math.max(0,100-Math.abs(units-target)*12),violations=(constraints.noMorning?early:0)+(constraints.noAfternoon?late:0),daysN=Object.keys(days).length,scheduleFit=allTimes?Math.max(0,100-violations*22-(constraints.freeDay?Math.max(0,daysN-1)*9:Math.max(0,daysN-3)*3)-Math.floor(gap/60)*5):unitFit;
  var tight=items.filter(function(i){return i.tight}).length,score=Math.round(allTimes?unitFit*.45+scheduleFit*.45+Math.max(0,100-tight*14)*.1:unitFit);
  var why=allTimes?(violations?'يراعي قيودك وأيام حضورك':(constraints.freeDay?'أيام حضور أقل':'أيام وفراغات أقل')):'الأقرب لهدف الوحدات';
  return{label:plan.label,units:units,score:score,allTimes:allTimes,days:daysN,gap:gap,tight:tight,why:why}}
function tkPlanCompare(plans,current){/* لا تعِد ترتيب البطاقات حسب النقاط: يُغيّر ذلك موضعها تحت إصبع الطالب عند الاختيار. */
  var fits=plans.map(tkPlanFit).sort(function(a,b){return "ABC".indexOf(a.label)-"ABC".indexOf(b.label)}),
    best=fits.reduce(function(a,b){return !a||b.score>a.score||(b.score===a.score&&b.units<a.units)?b:a},null),labels={A:'الخطة أ',B:'الخطة ب',C:'الخطة ج'},hasTimes=fits.every(function(f){return f.allTimes});
  return '<div class="tk-compare"><div class="tk-compare-title">'+ic('spark','')+' أفضل جدول بالنسبة لك</div><div class="tk-plans" role="group" aria-label="قارن خطط التسجيل">'+fits.map(function(f){var selected=f.label===current?'true':'false',dayText=f.allTimes?countOf(f.days,AR.day)+' حضور':'مواعيد غير معتمدة',gapText=f.allTimes?(f.gap?('فراغات '+countOf(Math.round(f.gap/6)/10,AR.hour)):'فراغات أقل'):'',bestText=f.label===best.label?'<span class="tk-best">'+(f.allTimes?'الأنسب لك':'الأقرب لهدفك')+'</span>':'';
    return '<button type="button" class="tk-plan" data-l="'+f.label+'" aria-pressed="'+selected+'" style="--score:'+f.score+'%"><span class="tk-score"><b>'+f.score+'<small>%</small></b></span><strong>'+labels[f.label]+' · '+countOf(f.units,AR.unit)+'</strong><small>'+dayText+(gapText?' · '+gapText:'')+(selected==='true'?'<span class="tk-why">'+f.why+(f.tight?' · '+countOf(f.tight,AR.section)+' قليلة المقاعد':'')+'</span>':'')+'</small>'+bestText+'</button>'}).join('')+'</div><p class="tk-compare-note">'+(hasTimes?'المؤشر يوازن هدف الوحدات وقيودك وأيام الحضور والفراغات.':'المواعيد لم تعتمد بعد؛ المؤشر يقارن الوحدات بهدفك فقط.')+'</p></div>'}
function tkGrid(items,sel,ghosts){var trav=tkTravel(items);
  var lo=1440,hi=0;
  items.forEach(function(it){if(it.timesVisible)(it.slots||[]).forEach(function(s){lo=Math.min(lo,s.start);hi=Math.max(hi,s.end)})});
  ghosts.forEach(function(g){g.slots.forEach(function(s){lo=Math.min(lo,s.start);hi=Math.max(hi,s.end)})});
  if(hi<=lo)return "";
  lo=Math.floor(lo/60)*60;hi=Math.ceil(hi/60)*60;var H=44,rows=(hi-lo)/60;
  var h='<div class="wk" style="--rows:'+rows+';--h:'+H+'px"><div class="wk-h"><span></span>'+DAYN.map(function(d){return '<b>'+d+'</b>'}).join("")+'</div><div class="wk-body"><div class="wk-hrs" aria-hidden="true">';
  for(var t=lo;t<hi;t+=60)h+='<i>'+(t/60)+'</i>';
  h+='</div>';
  for(var d=0;d<5;d++){h+='<div class="wk-col">';
    items.forEach(function(it){if(!it.timesVisible)return;(it.slots||[]).forEach(function(s){if(s.day!==d)return;
      h+='<button type="button" class="wk-b'+(sel&&Number(sel)===Number(it.courseId)?' sel':(sel?' dim':''))+'" data-c="'+it.courseId+'" style="--c:'+tkColor(it.courseId)+';inset-block-start:'+((s.start-lo)/60*H)+'px;block-size:'+((s.end-s.start)/60*H-2)+'px"><b>'+esc(it.code)+'</b><span>'+esc(it.name)+'</span>'+(trav[it.courseId+"|"+d]?'<i class="wk-tr" title="'+esc(tkTravelText(trav[it.courseId+"|"+d]))+'">'+ic("swap","")+'</i><em class="sr">'+esc(tkTravelText(trav[it.courseId+"|"+d]))+'</em>':'')+'</button>'})});
    ghosts.forEach(function(g){g.slots.forEach(function(s){if(s.day!==d)return;
      h+='<button type="button" class="wk-b ghost'+(g.bad?' bad':'')+'" data-o="'+esc(g.offeringId)+'" style="--c:'+tkColor(g.courseId)+';inset-block-start:'+((s.start-lo)/60*H)+'px;block-size:'+((s.end-s.start)/60*H-2)+'px"><b>ش '+esc(g.section)+'</b></button>'})});
    h+='</div>'}
  return h+'</div></div>'}
/* تعارضٌ يُحلّ بلمسة: مقررٌ لا شعبةَ له خاليةً من التعارض، لكن تبديلَ شعبةٍ واحدة في جدوله (إلى شعبةٍ لا تتعارض مع شيء) يُخليه. */
function tkFix(items,p){
  for(var oi=0;oi<p.offerings.length;oi++){var o=p.offerings[oi],cl=items.filter(function(x){return clash(x.slots,o.slots)});if(cl.length!==1)continue;
    var x=cl[0],opts=tkOptions(x);
    for(var ai=0;ai<opts.length;ai++){var alt=opts[ai];if(alt.offeringId===x.offeringId||clash(alt.slots,o.slots))continue;
      if(items.some(function(y){return y!==x&&clash(y.slots,alt.slots)}))continue;
      return{x:x,alt:alt,o:o}}}
  return null}
function tkPoolSheet(cur,replaceId){
  var t=S.ticket,pool=t.pool||[],items=tkItems(cur).filter(function(x){return Number(x.courseId)!==Number(replaceId)}),have={};
  items.forEach(function(x){have[x.courseId]=1});
  var base=tkUnits(items),ok="",locked="";
  pool.forEach(function(p){if(have[p.courseId])return;
    var lock=p.needs&&p.needs.length;
    var opt=p.offerings.filter(function(o){return!items.some(function(x){return clash(x.slots,o.slots)})})[0];
    var over=base+Number(p.credit)>lim("wishUnitsMax",15);
    var fix=(!lock&&!opt&&!over)?tkFix(items,p):null;
    var why=lock?ic("lock","")+' يلزمك أولاً: '+esc(p.needs.join(" + ")):(!opt?(fix?'':'يتعارض مع جدولك'):(over?'يتجاوز '+countOf(lim("wishUnitsMax",15),AR.unit):''));
    var row='<button type="button" class="opt'+(why?' off':'')+'" data-p="'+p.courseId+'"'+(fix?' data-fix="1"':'')+(why?' disabled':'')+'><span class="tx"><b>'+esc(p.name)+'</b><small><span class="code">'+esc(p.code)+'</span> · '+countOf(p.credit,AR.unit)+' · '+countOf(p.offerings.length,AR.section)+'</small>'+peerTag(p.courseId)+(why?'<small class="need">'+why+'</small>':'')+(fix?'<small class="need">'+ic("swap","")+' يتعارض مع «'+esc(fix.x.name)+'» — نبدّل شعبته إلى '+esc(fix.alt.section)+' فيُضاف</small>':'')+'</span>'+(why?'':ic("plus"))+'</button>';
    if(lock)locked+=row;else ok+=row});
  var el=sheet('<div class="pool-sheet-head"><h3>'+(replaceId?'بدّل المقرر':'أضف مقرراً')+'</h3><button type="button" class="pool-sheet-close" aria-label="إغلاق النافذة" title="إغلاق">×</button></div><p class="muted">وحداتك الآن '+tkUnits(items)+' · معاينةٌ شخصية لا تغيّر جدول القسم.</p><div class="list">'+(ok||'<p class="muted">لا مقررات متاحة لك الآن.</p>')+(locked?'<div class="grp">مقفلة — ينقصك مسبق</div>'+locked:'')+'</div><button class="btn alt" id="pc">إغلاق</button>');
  el.querySelector(".sheet").classList.add("pool-sheet");
  document.getElementById("pc").addEventListener("click",closeSheet);
  el.querySelectorAll("[data-p]").forEach(function(b){b.addEventListener("click",function(){
    var p=pool.filter(function(x){return Number(x.courseId)===Number(b.getAttribute("data-p"))})[0];if(!p)return;
    if(b.getAttribute("data-fix")==="1"){var f=tkFix(items,p);if(!f||!tkSet(cur,f.x.courseId,f.alt.offeringId)){toast("تعذّر التبديل. اختر شعبةً أخرى.",true);return}}
    var now2=tkItems(cur).filter(function(x){return Number(x.courseId)!==Number(replaceId)}),opt=p.offerings.filter(function(o){return!now2.some(function(x){return clash(x.slots,o.slots)})})[0];if(!opt)return;
    if(replaceId)tkDrop(cur,replaceId);
    var baseItem=cur.items.filter(function(i){return Number(i.courseId)===Number(p.courseId)})[0];
    if(baseItem){delete S.tkRemoved[cur.label+":"+p.courseId]}
    else{(S.tkAdded[cur.label]=S.tkAdded[cur.label]||[]).push({courseId:p.courseId,name:p.name,code:p.code,credit:p.credit,tight:false,timesVisible:true,section:opt.section,slots:opt.slots,offeringId:opt.offeringId,added:true,
      options:p.offerings.map(function(o){return{offeringId:o.offeringId,section:o.section,slots:o.slots,tight:false}})})}
    S.tkSel=p.courseId;S.tkErr="";closeSheet();paintTicket(document.getElementById("ticket"))})})}
/* ما عدّلتَه في جدولك المقترح يصير قائمةَ رغباتك (وما سيُزال منها يُسأل عنه أولاً). */
function tkSaveWishes(cur,btn){saveWishCourses(tkItems(cur).map(function(i){return Number(i.courseId)}),{mode:"set",btn:btn,done:"حُفظت في رغباتي — يتحدّث جدولك المقترح في التحديث القادم"})}
/* ── رغباتي: قائمةٌ واحدة ──
   كلُّ مدخلٍ يمرّ من هنا: «أضف إلى رغباتي» يضمّ إلى القائمة، و«احفظ في رغباتي» يجعل ما عدّلتَه هو القائمة — وما سيُزال يُسأل عنه أولاً.
   بعد الحفظ تتبع سلّةُ «خطتي» القائمةَ نفسها، فلا يمحو مدخلٌ ما حفظه آخر. */
function wishName(id){var x=typeof KM!=="undefined"&&KM.x&&KM.x.byId[id];if(x)return x.name;var o=(S.offered&&S.offered.courses)||[];for(var i=0;i<o.length;i++)if(Number(o[i].id)===Number(id))return o[i].name;return""}
function saveWishCourses(ids,opt){opt=opt||{};var w=curWishes(),cur=w?w.courseIds.map(Number):[],next;ids=ids.map(Number);
  if(opt.mode==="merge"){next=cur.slice();ids.forEach(function(id){if(next.indexOf(id)<0)next.push(id)})}else{next=[];ids.forEach(function(id){if(next.indexOf(id)<0)next.push(id)})}
  if(next.length>12){toast("رغباتك تتسع لـ12 مقرراً. أزل بعضها أولاً.",true);return}
  var drop=cur.filter(function(id){return next.indexOf(id)<0}),added=next.filter(function(id){return cur.indexOf(id)<0});
  if(w&&!drop.length&&!added.length){toast("هذه رغباتك نفسها");return}
  function go(){var b=opt.btn;if(b)b.disabled=true;
    api("PUT","/api/public/me/wishes",{targetUnits:fitUnits(w?w.targetUnits:opt.units),courseIds:next,constraints:w?w.constraints:{}}).then(function(r){if(b)b.disabled=false;
      if(!r.ok){if(!signedOut(r))toast(r.d.error||"تعذّر الحفظ",true);return}closeSheet();wishesSaved(r.d.wishes,opt.done||(added.length?"أُضيف إلى رغباتي "+countOf(added.length,AR.course):"حُفظت رغباتي"))})}
  if(!drop.length)return go();
  var names=drop.map(wishName).filter(Boolean);
  sheet('<h3>'+ic("heart")+' تغيير رغباتي</h3><p class="lead">سيُزال من رغباتك '+(names.length?'«'+names.slice(0,3).map(esc).join("»، «")+'»'+(names.length>3?' و'+countOf(names.length-3,AR.course)+' أخرى':''):countOf(drop.length,AR.course))+(added.length?'، ويُضاف '+countOf(added.length,AR.course):'')+'.</p><button class="btn" id="wsok">نعم، احفظ</button><button class="btn alt" id="wsno">تراجع</button>');
  document.getElementById("wsno").addEventListener("click",closeSheet);document.getElementById("wsok").addEventListener("click",function(){this.disabled=true;go()})}
function wishesSaved(w,msg){S.state.profile.wishes=w;S.wDraft=null;S.wEdit=false;S.wCount=null;S.wPulse=true;
  if(typeof KM!=="undefined"&&KM.ready&&KM.x){KM.cart={};(w&&w.courseIds||[]).forEach(function(id){if(KM.x.byId[id]&&!KM.x.isPassed(id))KM.cart[id]=1});KM.cart0=kmCartIds().sort();kmRefresh(false)}
  toast(msg||"حُفظت رغباتي");renderWishes()}
function paintTicket(host){var t=S.ticket,cur=null;S.tkOverrides=S.tkOverrides||{};S.tkRemoved=S.tkRemoved||{};S.tkAdded=S.tkAdded||{};
  t.plans.forEach(function(p){if(p.label===S.tkPlan)cur=p});if(!cur)cur=t.plans[0];
  var items=tkItems(cur),units=tkUnits(items),visibleTimes=items.length>0&&items.every(function(i){return i.timesVisible}),daySet={},gapMinutes=0;
  if(visibleTimes){var byDay={};items.forEach(function(i){(i.slots||[]).forEach(function(slot){(byDay[slot.day]||(byDay[slot.day]=[])).push(slot)})});Object.keys(byDay).forEach(function(day){daySet[day]=true;var slots=byDay[day].sort(function(a,b){return a.start-b.start});for(var n=1;n<slots.length;n++)gapMinutes+=Math.max(0,slots[n].start-slots[n-1].end)})}
  var anyTimes=items.some(function(i){return i.timesVisible});var view=S.tkView||(anyTimes?"grid":"list");if(view==="grid"&&!anyTimes)view="list";
  var w=t.window,when=w.name?(w.name+(w.start?" · "+fmtShort(w.start)+(w.end?" إلى "+fmtShort(w.end):""):"")):"يُعلن موعدُه هنا قريباً";
  var sel=items.filter(function(x){return Number(x.courseId)===Number(S.tkSel)})[0];if(!sel)S.tkSel=0;
  var h='<section class="card tk"><div class="hd"><span class="win"><b>'+w.n+'</b><small>من '+w.of+'</small></span><div class="tx"><b>جدولي المقترح · دوري '+w.n+'</b><span class="muted">'+esc(when)+'</span></div></div><div class="perf"></div><div class="bd">';
  if(t.stale)h+='<div class="chip warn">'+ic("info")+' عدّلت ملفّك بعد آخر حساب — سيتحدّث جدولك المقترح في التحديث القادم</div>';
  if(t.defaulted)h+='<div class="chip">'+ic("info")+' بُنيت على افتراضٍ'+(Number(t.defaultUnits)>0?' ('+countOf(Number(t.defaultUnits),AR.unit)+')':'')+'. اكتب رغباتك لتُناسبك</div>';
  /* كل خطة تُقيَّم بنسختها المعدّلة حتى لا تتبدّل وحداتها/نقاطها عند الانتقال عنها وإليها. */
  h+=tkPlanCompare(t.plans.map(function(p){return{label:p.label,items:tkItems(p)}}),cur.label);
  if(S.state&&S.state.demo)h+='<div class="demo-plan-guide" role="note"><b>شرح تفاعلي للخطط الثلاث</b><span>أ: الأقرب لرغباتك · ب: شعب ومواعيد بديلة · ج: خطة احتياطية بالحد الأدنى. اختر أي خطة ثم المس مقرراً لعرض شعبته ومواعيده، أو جرّب تبديل شعبة. جميع البيانات تجريبية.</span></div>';
  h+='<p class="plan-context">اقتراحٌ يتغيّر مع الشعب المتاحة، ولا يحجز مقعداً.</p>';
  h+='<div class="row between"><span class="muted">إجمالي الخطة المقترحة · '+({A:"الأقرب لرغباتك",B:"شعبٌ بديلة إن امتلأت أ",C:"الحدّ الأدنى الآمن"})[cur.label]+'</span><span class="u">'+countOf(units,AR.unit)+(units<12&&items.length?' <span class="chip warn">أقل من 12</span>':'')+'</span></div>';
  if(anyTimes)h+='<div class="seg fit sm2" role="group" aria-label="العرض" data-seg="view"><button type="button" data-v="grid" aria-pressed="'+(view==="grid")+'">أسبوعي</button><button type="button" data-v="list" aria-pressed="'+(view==="list")+'">قائمة</button></div>';
  if(visibleTimes)h+='<p class="fine">'+countOf(Object.keys(daySet).length,AR.day)+' حضور · '+(gapMinutes?('فراغات بين المحاضرات نحو '+countOf(Math.round(gapMinutes/6)/10,AR.hour)):'بلا فراغات طويلة')+' · التعديل معاينة شخصية لا تغيّر جدول القسم.</p>';
  if(!items.length)h+='<p class="lead">لا مقرراتٍ تُناسب هذه الخطة الآن.</p>';
  var ghosts=[];
  if(sel&&view==="grid")tkOptions(sel).forEach(function(o){if(o.offeringId===sel.offeringId)return;var bad=items.some(function(x){return x!==sel&&clash(x.slots,o.slots)});ghosts.push({offeringId:o.offeringId,courseId:sel.courseId,section:o.section,slots:o.slots,bad:bad})});
  if(view==="grid"){
    h+=tkGrid(items,S.tkSel,ghosts);
    if(sel){var opts=tkOptions(sel);
      h+='<div class="wk-sel" style="--c:'+tkColor(sel.courseId)+'"><div class="row between"><b>'+esc(sel.name)+'</b><span class="code">'+esc(sel.code)+'</span></div><small class="muted">'+(sel.timesVisible?esc((sel.section?"شعبة "+sel.section+" · ":""))+slotsText(sel.slots):"")+'</small>'+(tkTravelNeed(tkTravel(items),sel.courseId)?'<small class="tk-tr">'+ic("swap","")+esc(tkTravelText(tkTravelNeed(tkTravel(items),sel.courseId)))+'</small>':'');
      if(opts.length>1)h+='<div class="chps" role="group" aria-label="شعب بديلة">'+opts.map(function(o){var bad=items.some(function(x){return x!==sel&&clash(x.slots,o.slots)});return '<button type="button" class="chp'+(o.offeringId===sel.offeringId?' on':'')+(bad?' bad':'')+'" data-o="'+esc(o.offeringId)+'">شعبة '+esc(o.section)+(bad?' · تتعارض':(o.tight?' · مقاعد قليلة':''))+'</button>'}).join("")+'</div>';
      h+='<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn alt small" data-act="swap" style="inline-size:auto">'+ic("layers")+'بدّله بمقرر آخر</button><button type="button" class="btn alt small" data-act="drop" style="inline-size:auto">'+ic("x")+'لا أريده</button></div></div>'}
    else if(items.length)h+='<p class="hint">المس مقرراً لتجرّب شعبةً بديلة أو تبدّله.</p>'}
  else{var travL=tkTravel(items);
    items.forEach(function(chosen){var i=chosen.base||chosen,alternatives=(chosen.added?[]:(i.alternatives||[]));
      h+='<div class="ln"><span class="ic">'+ic("book")+'</span><span class="tx"><b>'+esc(chosen.name)+'</b><small>'+(chosen.timesVisible?esc(chosen.section?"شعبة "+chosen.section+" · ":"")+slotsText(chosen.slots):ic("lock","")+" الموعد يظهر عند اعتماد جدول القسم")+'</small>'+(tkTravelNeed(travL,chosen.courseId)?'<small class="tk-tr">'+ic("swap","")+esc(tkTravelText(tkTravelNeed(travL,chosen.courseId)))+'</small>':'')+'</span>'+(chosen.tight?'<span class="chip warn">مقاعد قليلة</span>':'')+'<span class="code">'+esc(chosen.code)+'</span></div>';
      if(chosen.timesVisible&&alternatives.length){h+='<div class="ticket-alt"><label for="ta'+chosen.courseId+'">جرّب شعبة بديلة · معاينة شخصية</label><select class="inp ticket-alt-select" id="ta'+chosen.courseId+'" data-course="'+chosen.courseId+'"><option value="'+esc(i.offeringId)+'">الشعبة المقترحة · '+esc(i.section)+'</option>'+alternatives.map(function(a){return '<option value="'+esc(a.offeringId)+'"'+(chosen.offeringId===a.offeringId?' selected':'')+'>شعبة '+esc(a.section)+(a.tight?' · مقاعد قليلة':'')+'</option>'}).join("")+'</select></div>'}})}
  var removed=cur.items.filter(function(i){return S.tkRemoved[cur.label+":"+i.courseId]});
  if(removed.length)h+='<div class="chps"><small class="muted">أزلتَ:</small>'+removed.map(function(i){return '<button type="button" class="chp" data-undo="'+i.courseId+'">'+ic("plus","")+esc(i.name)+'</button>'}).join("")+'</div>';
  /* التذكيرُ بموعد التسجيل لا يتوقف على ظهور مواعيد المحاضرات: يكفي أن يُعرف دورُ الطالب وتاريخُه. */
  if(visibleTimes||w.start)h+='<div class="row" style="gap:8px;flex-wrap:wrap">'+(visibleTimes?'<button type="button" class="btn alt small" data-act="share" style="inline-size:auto">'+ic("up")+'شارك جدولي صورة</button>':'')+(w.start?'<button type="button" class="btn alt small" data-act="ics" style="inline-size:auto">'+ic("cal")+'ذكّرني بموعد تسجيلي</button>':'')+'</div>';
  h+=calSubRow();
  h+='<div class="row" style="gap:8px;flex-wrap:wrap">'+((t.pool||[]).length?'<button type="button" class="btn alt small" data-act="add" style="inline-size:auto">'+ic("plus")+'أضف مقرراً</button>':'')
    +(tkEdited(cur)&&S.state.phase&&S.state.phase.canEditWishes?'<button type="button" class="btn small" data-act="wish" style="inline-size:auto">'+ic("heart")+'احفظ في رغباتي</button>':'')+'</div>';
  h+='<p class="fine" id="tkerr" role="status" aria-live="polite">'+esc(S.tkErr||"")+'</p>';
  if(t.unmet.length){h+='<details class="more"><summary>'+ic("down")+' ما لم نضعه ('+t.unmet.length+')</summary><div class="list" style="margin-block-start:6px">'+t.unmet.map(function(u){return '<div class="opt off"><span class="tx"><b>'+esc(u.name)+'</b><small>'+esc(WHY[u.reason]||"")+'</small></span></div>'}).join("")+'</div></details>'}
  var brk=visibleTimes?tkLongestGap(items):null;
  if(brk)h+='<div id="adx-break-box" data-gap="'+brk.min+'"></div>';
  var mom=visibleTimes?tkMoments(items):{after:null,near:null};
  /* الفراغ نفسه لا يحمل إعلانين: إن كان أطولُ فراغٍ هو نفسه فراغَ المبنى الواحد بقي لموقع «وقت الفراغ». */
  if(mom.near&&brk&&mom.near.day===brk.day&&mom.near.from===brk.from)mom.near=null;
  if(mom.near)h+='<div id="adx-near-box"></div>';
  if(mom.after)h+='<div id="adx-after-box"></div>';
  var ticketCodes=items.map(function(i){return String(i.code||"").trim().toLowerCase()}).filter(Boolean);
  if(ticketCodes.length)h+='<div id="adx-course-box"></div>';
  h+='</div></section>';
  host.innerHTML=h;
  /* محطة الاستراحة: أطولُ فراغٍ في أسبوعه يُعرض فيه إعلانٌ إن وُجدت حملةٌ للموقع (السكربت العام يحمّله من الخادم ويحتسب ظهوره). */
  if(brk)adxMountLater("adx-break-box","break",adxCtx({intro:'لديك فراغٌ يوم '+DAYN[brk.day]+' من '+tkClock(brk.from)+' إلى '+tkClock(brk.to)+' (نحو '+countOf(Math.round(brk.min/6)/10,AR.hour)+'). استراحتك برعاية:'}));
  if(mom.near)adxMountLater("adx-near-box","nearby",adxCtx({intro:'بين محاضرتيك يوم '+DAYN[mom.near.day]+' ('+tkClock(mom.near.from)+' ← '+tkClock(mom.near.to)+') أنت في المبنى نفسه. استراحتك القريبة برعاية:'}));
  if(mom.after)adxMountLater("adx-after-box","afterclass",adxCtx({intro:'تنتهي محاضراتك يوم '+DAYN[mom.after.day]+' عند '+tkClock(mom.after.at)+'. وقتك بعدها برعاية:'}));
  /* راعي مقرر: يُفصل الإعلان في المتصفح بمطابقة رموز مقررات جدوله (لا رغباته) مع المقرر المرعي. */
  if(ticketCodes.length)adxMountLater("adx-course-box","course",adxCtx({codes:ticketCodes,intro:"مقرراتك هذا الفصل برعاية:"}));
  host.querySelectorAll(".tk-plan").forEach(function(b){b.addEventListener("click",function(){var next=b.getAttribute("data-l");if(next===S.tkPlan)return;S.tkPlan=next;S.tkSel=0;S.tkErr="";paintTicket(host)})});
  host.querySelectorAll('[data-seg="view"] button').forEach(function(b){b.addEventListener("click",function(){S.tkView=b.getAttribute("data-v");paintTicket(host)})});
  host.querySelectorAll(".wk-b[data-c]").forEach(function(b){b.addEventListener("click",function(){var id=Number(b.getAttribute("data-c"));S.tkSel=Number(S.tkSel)===id?0:id;S.tkErr="";paintTicket(host)})});
  host.querySelectorAll(".wk-b.ghost,.chp[data-o]").forEach(function(b){b.addEventListener("click",function(){if(sel){tkSet(cur,sel.courseId,b.getAttribute("data-o"));paintTicket(host)}})});
  host.querySelectorAll("[data-undo]").forEach(function(b){b.addEventListener("click",function(){delete S.tkRemoved[cur.label+":"+b.getAttribute("data-undo")];S.tkErr="";paintTicket(host)})});
  host.querySelectorAll("[data-act]").forEach(function(b){b.addEventListener("click",function(){var a=b.getAttribute("data-act");
    if(a==="drop"&&sel){tkDrop(cur,sel.courseId);S.tkSel=0;S.tkErr="";paintTicket(host)}
    else if(a==="swap"&&sel)tkPoolSheet(cur,sel.courseId);
    else if(a==="add")tkPoolSheet(cur,0);
    else if(a==="wish")tkSaveWishes(cur,b)
    else if(a==="share")tkShareImage(cur)
    else if(a==="ics")addToCalendar("round")
    else if(a==="calsub")openCalSub()})});
  var alternatives=host.querySelectorAll(".ticket-alt-select");for(var ai=0;ai<alternatives.length;ai++)(function(select){select.addEventListener("change",function(){var courseId=Number(select.getAttribute("data-course"));
    if(!tkSet(cur,courseId,select.value)){var it=tkItems(cur).filter(function(x){return Number(x.courseId)===courseId})[0];select.value=it?it.offeringId:"";document.getElementById("tkerr").textContent=S.tkErr;return}
    paintTicket(host)})})(alternatives[ai])}
function loadReport(fresh){var host=document.getElementById("report");if(!host)return;
  homePart("report",fresh).then(function(r){if(failed(r)&&S.state.phase&&S.state.phase.canReport){quietFail(host,"هل سجّلت؟",function(){loadReport(true)});return}if(!r.ok||!r.d.ready||(!r.d.canReport&&!r.d.answers.length)||!r.d.courses.length){host.innerHTML="";return}S.report=r.d;S.rp={};r.d.answers.forEach(function(a){S.rp[a.courseId]={state:a.state,reason:a.reason||"other"}});S.rpHelp=false;S.rpHN="";S.rpHC="";paintReport(host)})}
function paintReport(host){/* ما كُتب في الاسم والرقم يبقى عند إعادة الرسم بعد كل نقرة */var hnEl=document.getElementById("hn"),hcEl=document.getElementById("hc");if(hnEl)S.rpHN=hnEl.value;if(hcEl)S.rpHC=hcEl.value;
  var d=S.report,h='<section class="card rp fade"><h2><span class="b">'+ic("check")+'</span>هل سجّلت؟'+(d.answeredAt?'<span class="chip ok">'+ic("check","")+' أُرسل</span>':'')+'</h2><p class="muted">'+esc(d.line)+' أخبرنا بما حدث — يساعدنا ويساعد قسمك.</p>';
  var anyStuck=false;
  d.courses.forEach(function(c){var a=S.rp[c.courseId]||{},stuck=a.state==="stuck";if(stuck)anyStuck=true;
    h+='<div class="ln" data-c="'+c.courseId+'"><div class="top"><b>'+esc(c.name)+'</b><div class="yn"><button type="button" data-v="registered" aria-pressed="'+(a.state==="registered")+'">سجّلت</button><button type="button" data-v="stuck" aria-pressed="'+stuck+'">تعثّرت</button></div></div>'
      +(stuck?'<div class="why">'+[["full","امتلأت الشعب"],["prereq","المسبق لا يسمح"],["conflict","تعارض"],["other","آخر"]].map(function(x){return '<button type="button" data-w="'+x[0]+'" aria-pressed="'+(a.reason===x[0])+'">'+x[1]+'</button>'}).join("")+'</div>':'')+'</div>'});
  if(anyStuck&&d.canReport){var known=S.state&&S.state.profile&&S.state.profile.hasIdentity;
    h+='<div class="help"><label class="row" style="gap:10px"><input type="checkbox" id="hp"'+(S.rpHelp?" checked":"")+'><span>أريد أن يساعدني القسم في حالتي</span></label>'
    +(S.rpHelp&&known?'<p class="muted">'+ic("shield","")+' سيصل اسمك المحفوظ مع ملفّك لقسم المقرر وللتسجيل فقط.</p>':'')
    +(S.rpHelp&&!known?'<div class="field"><label for="hn">الاسم الثلاثي</label><input class="inp" id="hn" autocomplete="name" value="'+esc(S.rpHN||"")+'"></div><div class="field"><label for="hc">الرقم المدني</label><input class="inp civil" id="hc" inputmode="numeric" maxlength="12" dir="ltr" autocomplete="off" value="'+esc(S.rpHC||"")+'"></div><p class="muted">'+ic("shield","")+' يصل اسمك ورقمك المدني لقسم المقرر وللتسجيل فقط. يُحفظان مختومَين، ولا يظهران إلا في طلبك هذا، ويُحذفان مع ملفّك.</p>':'')+'</div>'}
  h+=errBox("rperr");
  if(d.canReport)h+='<button class="btn" id="rps"'+(Object.keys(S.rp).length?"":" disabled")+'>'+ic("check")+' أرسل</button>';
  h+='<div id="rpdone"></div></section>';host.innerHTML=h;
  host.querySelectorAll(".ln").forEach(function(row){var id=Number(row.getAttribute("data-c"));
    row.querySelectorAll(".yn button").forEach(function(b){b.addEventListener("click",function(){if(!d.canReport)return;var v=b.getAttribute("data-v");S.rp[id]={state:v,reason:(S.rp[id]&&S.rp[id].reason)||""};paintReport(host)})});
    row.querySelectorAll(".why button").forEach(function(b){b.addEventListener("click",function(){S.rp[id].reason=b.getAttribute("data-w");paintReport(host)})})});
  var hp=document.getElementById("hp");if(hp)hp.addEventListener("change",function(){S.rpHelp=hp.checked;paintReport(host)});
  var sv=document.getElementById("rps");if(sv)sv.addEventListener("click",function(){sv.disabled=true;showErr("rperr","");
    var answers=Object.keys(S.rp).map(function(k){return{courseId:Number(k),state:S.rp[k].state,reason:S.rp[k].state==="stuck"?(S.rp[k].reason||"other"):S.rp[k].reason}});
    var body={answers:answers};if(anyStuck&&S.rpHelp){body.help=(S.state.profile&&S.state.profile.hasIdentity)?true:{name:(document.getElementById("hn")||{}).value||"",civil:(document.getElementById("hc")||{}).value||""}}
    api("POST","/api/public/me/report",body).then(function(r){sv.disabled=false;if(!r.ok){showErr("rperr",r.d.error||"تعذّر الإرسال");return}
      var m='<p class="lead">شكراً — سُجّل جوابك.</p>';(r.d.cases||[]).forEach(function(c){m+='<p class="muted">حالتك لدى '+esc(c.sectionName)+'؛ رقمها:</p><div class="ref">'+esc(c.caseRef)+'</div>'});
      document.getElementById("rpdone").innerHTML=m;toast("وصل جوابك")})})}
/* ── ماذا لو: فصولُ التخرّج بحسب وحداتك في الفصل، ومع الصيفي أو بدونه. تقديرٌ يتحرّك أمام الطالب لا موعدٌ رسمي. ── */
var SUMMER_UNITS=6;
function whatIf(remaining,units,summer){var left=Number(remaining)||0,u=Number(units)||0,regular=0,summers=0,i=0;
  if(left<=0||u<=0)return{regular:0,summers:0,total:0,years:0};
  while(left>0&&i<60){var slot=summer?i%3:i%2;if(summer&&slot===2){left-=SUMMER_UNITS;summers++}else{left-=u;regular++}i++}
  return{regular:regular,summers:summers,total:regular+summers,years:Math.ceil(i/(summer?3:2))}}
function whatIfLine(w,units,summer){if(!w.total)return"أكملت وحدات الصحيفة.";
  return "بمعدل "+countOf(units,AR.unit)+" في الفصل: "+countOf(w.regular,AR.term)+(summer&&w.summers?" عاديّة + "+countOf(w.summers,AR.term)+" صيفية":"")+" · نحو "+countOf(w.years,AR.year)+"."}
/* ── منتقي الوحدات: − رقمٌ كبير + ومسطرة. الحدّان من الخادم (الأدنى والسقف الجامعي)، فيبقى جميلاً وكلُّ هدفٍ ٤٤px فأكثر عند أيّ سقف. ── */
function unitPicker(id,val,small){var lo=lim("wishUnitsMin",12),hi=lim("wishUnitsMax",15);val=Math.max(lo,Math.min(hi,Math.round(Number(val))||lo));
  return '<div class="up'+(small?' sm':'')+'" id="'+id+'" role="group" aria-label="وحداتي في الفصل"><button type="button" class="up-b" data-d="-1" aria-label="وحدةٌ أقل">'+ic("minus")+'</button><div class="up-n"><b aria-hidden="true">'+val+'</b><small>'+nounFor(val,AR.unit)+'</small></div><button type="button" class="up-b" data-d="1" aria-label="وحدةٌ أكثر">'+ic("plus")+'</button>'
   +'<input type="range" class="up-r" min="'+lo+'" max="'+hi+'" step="1" value="'+val+'" aria-label="وحداتي في الفصل" aria-valuetext="'+esc(countOf(val,AR.unit))+'"><div class="up-s" aria-hidden="true"><span><b>'+lo+'</b> الأدنى</span><span>السقف <b>'+hi+'</b></span></div></div>'}
function wireUnitPicker(id,cb){var box=document.getElementById(id);if(!box)return;var r=box.querySelector(".up-r"),lo=Number(r.min),hi=Number(r.max),bs=box.querySelectorAll(".up-b");
  function set(v,quiet){v=Math.max(lo,Math.min(hi,Math.round(Number(v))||lo));r.value=String(v);r.setAttribute("aria-valuetext",countOf(v,AR.unit));box.querySelector(".up-n b").textContent=v;box.querySelector(".up-n small").textContent=nounFor(v,AR.unit);
    r.style.setProperty("--p",(hi>lo?(v-lo)/(hi-lo)*100:100)+"%");bs[0].disabled=v<=lo;bs[1].disabled=v>=hi;if(!quiet&&cb)cb(v)}
  box.addEventListener("click",function(e){var b=e.target.closest(".up-b");if(!b||b.disabled)return;set(Number(r.value)+Number(b.getAttribute("data-d")))});
  r.addEventListener("input",function(){set(r.value)});set(r.value,true)}
function wireWhatIf(remaining){var box=document.getElementById("whatif");if(!box)return;var st={u:defaultUnits(),s:false};
  var sw=box.querySelector("[data-wi=summer]"),out=box.querySelector("[data-wi=out]");
  function paint(){var w=whatIf(remaining,st.u,st.s);out.textContent=whatIfLine(w,st.u,st.s);sw.setAttribute("aria-checked",st.s?"true":"false")}
  wireUnitPicker("wiu",function(n){st.u=n;paint()});
  sw.addEventListener("click",function(){st.s=!st.s;paint()});paint()}
function whatIfHtml(){
  return '<div class="wi" id="whatif"><span class="lbl">ماذا لو؟ وحداتي في الفصل</span><div data-wi="units">'+unitPicker("wiu",defaultUnits(),true)+'</div><button type="button" class="sw" role="switch" data-wi="summer" aria-checked="false"><span class="t">أضيف فصلاً صيفياً كل سنة<small>نحو '+countOf(SUMMER_UNITS,AR.unit)+' في الصيفي</small></span><span class="tg"></span></button><p class="lead" data-wi="out" role="status" aria-live="polite"></p></div>'}
/* ── تذكيرٌ في التقويم: ملفُّ ICS يُخدَم من الخادم بجلسة الطالب (‎/api/public/me/reminder?kind=next|round‎)؛ العنوانُ والتاريخ من الخادم. ── */
function downloadBlob(blob,name){var url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(url)},1500)}
/* M3: آيفون لا يفتح Blob‎ ‎.ics‎ من ‎a.download‎ (يحفظه في «الملفات»، ولا شيء في وضع التطبيق المثبّت)؛
   الملفُّ يُخدَم من الخادم ‎text/calendar‎ inline فيفتح نافذة «أضف إلى التقويم» على كل جهاز. */
function addToCalendar(kind){if(kind!=="next"&&kind!=="round")return;
  location.href="/api/public/me/reminder?kind="+kind;
  toast("يُفتح التذكير في تقويمك")}
/* ── شارك جدولك صورة: تُرسم على الجهاز بلا اسمٍ ولا رقم؛ القسمُ وحده. ── */
function tkShareImage(cur){var items=tkItems(cur).filter(function(i){return i.timesVisible&&(i.slots||[]).length});if(!items.length){toast("لا مواعيد معتمدة لتُشارَك بعد",true);return}
  var lo=1440,hi=0;items.forEach(function(it){it.slots.forEach(function(s){lo=Math.min(lo,s.start);hi=Math.max(hi,s.end)})});lo=Math.floor(lo/60)*60;hi=Math.ceil(hi/60)*60;
  var W=1080,pad=44,tw=64,H=100,top=250,rows=(hi-lo)/60,colW=(W-pad*2-tw)/5,Ht=top+rows*H+130,cv=document.createElement("canvas");cv.width=W;cv.height=Ht;var g=cv.getContext("2d");
  if(!g){toast("تعذّر تجهيز الصورة",true);return}
  var FONT="'Plex Arabic','Noto Sans Arabic',Tahoma,sans-serif";g.direction="rtl";g.textBaseline="middle";
  g.fillStyle="#f2f3ef";g.fillRect(0,0,W,Ht);g.fillStyle="#1f6b5c";g.fillRect(0,0,W,170);
  g.fillStyle="#fff";g.textAlign="right";g.font="700 56px "+FONT;g.fillText("جدولي المقترح",W-pad,66);
  g.font="500 30px "+FONT;g.fillStyle="rgba(255,255,255,.92)";g.fillText(((S.state&&S.state.profile&&S.state.profile.sectionName)||"")+" · "+((S.state&&S.state.term&&S.state.term.name)||""),W-pad,124);
  g.textAlign="center";g.font="700 28px "+FONT;
  for(var d=0;d<5;d++){var x=W-pad-tw-(d+1)*colW;g.fillStyle="#131817";g.fillText(DAYN[d],x+colW/2,top-34);g.fillStyle="#fff";g.fillRect(x+3,top,colW-6,rows*H);g.strokeStyle="#e3e6e0";g.lineWidth=2;for(var r=0;r<=rows;r++){g.beginPath();g.moveTo(x+3,top+r*H);g.lineTo(x+colW-3,top+r*H);g.stroke()}}
  g.fillStyle="#5b6660";g.font="500 24px "+FONT;g.textAlign="center";for(var t=0;t<rows;t++)g.fillText(String((lo/60)+t),W-pad-tw/2,top+t*H+16);
  function fit(txt,max){var s=String(txt);while(s.length>2&&g.measureText(s).width>max)s=s.slice(0,-1);return s===String(txt)?s:s+"…"}
  items.forEach(function(it){it.slots.forEach(function(s){var x=W-pad-tw-(s.day+1)*colW+7,y=top+(s.start-lo)/60*H+4,w=colW-14,h=(s.end-s.start)/60*H-8;
    g.fillStyle=tkColor(it.courseId);g.beginPath();if(g.roundRect)g.roundRect(x,y,w,h,14);else g.rect(x,y,w,h);g.fill();g.fillStyle="#fff";g.textAlign="center";
    g.font="700 26px "+FONT;g.fillText(fit(it.code,w-14),x+w/2,y+30);g.font="500 22px "+FONT;if(h>78)g.fillText(fit(it.name,w-14),x+w/2,y+62)})});
  g.fillStyle="#5b6660";g.font="500 26px "+FONT;g.textAlign="center";g.fillText("مساري · اقتراحٌ يتغيّر مع الشعب المتاحة ولا يحجز مقعداً",W/2,Ht-60);
  cv.toBlob(function(b){if(!b){toast("تعذّر تجهيز الصورة",true);return}var f=null;try{f=new File([b],"jadwali.png",{type:"image/png"})}catch(e){}
    if(f&&navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f],title:"جدولي المقترح"}).catch(function(){})}else downloadBlob(b,"jadwali.png")},"image/png")}
/* ── خطتي: بطاقةٌ واحدة — ماذا أسجّل، وأين طريقي إلى التخرّج، وما المطروح لي. (كانت بطاقتين متداخلتين.) ── */
function roadmap(a){
  if(a.termsAfter===null||a.done)return "";
  var h='<ol class="track" aria-label="طريقي إلى التخرّج"><li class="stp now"><span class="d">'+ic("book")+'</span><b>هذا الفصل</b><small>'+countOf(a.units,AR.unit)+'</small></li>',n=a.path.length,show=Math.min(n,4);
  for(var i=0;i<show;i++)h+='<li class="stp unset"><span class="d num">'+(i+2)+'</span><b>الفصل</b><small>'+countOf(a.path[i],AR.unit)+'</small></li>';
  if(n>show)h+='<li class="stp unset"><span class="d">…</span><b>+'+(n-show)+'</b></li>';
  return h+'<li class="stp goal"><span class="d">'+ic("flag")+'</span><b>التخرّج</b></li></ol>'}
/* «يريده ٨ طلاب»: من رغبات زملاء القسم، يُرسل الخادمُ العددَ بعد حدٍّ أدنى وفي القسم الكبير وحده. */
function peerTag(id){var p=S.peers;if(!p||!p.show||!p.byCourse)return"";var n=p.byCourse[id];return n?'<span class="peer">'+ic("user","")+' يريده '+countOf(n,AR.student)+'</span>':""}
function planCard(a,o){
  var locked=function(c){return c.needs&&c.needs.length},okList=o?o.courses.filter(function(c){return!locked(c)}):[],now=okList.filter(function(c){return c.sections}).length;
  var h='<section class="card adv fade"><h2><span class="b">'+ic(a?"spark":"layers")+'</span>'+(a?"مقترحي لك":"المطروح لي")+(a&&!a.hasRules?'<span class="chip gold">بلا شروط معتمدة</span>':'')+'</h2>';
  if(a){
    h+='<p class="lead big">'+esc(a.line)+'</p>';
    a.picks.forEach(function(p){h+='<div class="ln"><span class="ic">'+ic("book")+'</span><span class="tx"><b>'+esc(p.name)+'</b><small>'+esc(p.why)+'</small></span><span class="code">'+esc(p.code)+'</span></div>'});
    h+=roadmap(a);
    if(!a.picks.length||a.termsAfter===null)h+='<p class="muted">'+esc(a.tail)+'</p>';
    if(a.notOffered&&a.notOffered.length)h+='<div class="note">'+ic("info")+'<span>غير مطروحة هذا الفصل: '+a.notOffered.map(esc).join("، ")+'</span></div>';
    if(a.waiting&&a.waiting.length)h+='<details class="more"><summary>'+ic("lock")+' تنتظر مسبقاً ('+a.waiting.length+')</summary><div class="list" style="margin-block-start:6px">'+a.waiting.map(function(x){return '<div class="opt off"><span class="tx"><b>'+esc(x.name)+'</b><small class="need">'+esc(x.reason)+'</small></span></div>'}).join("")+'</div></details>';
    if(a.picks.length&&S.state.phase&&S.state.phase.canEditWishes)h+='<button class="btn" id="advw">'+ic("heart")+'أضف إلى رغباتي</button>'}
  if(o){
    if(noPlan())h+='<p class="lead">لا مقررات في صحيفتك الحالية.</p><button type="button" class="btn alt small" data-replan="1">'+ic("layers")+'اختر صحيفتي</button>';
    else if(!o.remainingCount){if(!a)h+='<p class="lead">أنجزت كل مقررات صحيفتك. مبارك!</p>'}
    else h+='<div class="offrow">'+ring(o.remainingCount?Math.round(now/o.remainingCount*100):0)+'<div class="offt"><b>'+now+' <small>تستطيع تسجيلها الآن</small></b><span class="muted">من '+o.remainingCount+' متبقية</span></div></div>'
      +'<details class="more"><summary>'+ic("down")+' المطروح لي ('+okList.length+')</summary><div class="list" style="margin-block-start:6px">'+critLegend(okList.map(function(c){return c.id}))+(okList.map(function(c){return '<div class="opt'+(c.sections?"":" off")+'"><span class="tx"><b>'+esc(c.name)+'</b><small><span class="code">'+esc(c.code)+'</span> · '+countOf(c.credit,AR.unit)+'</small>'+critTag(c.id)+peerTag(c.id)+'</span><span class="chip'+(c.sections?" ok":"")+'">'+(c.sections?countOf(c.sections,AR.section):c.offering?esc(c.offering.icon+" "+c.offering.line):"غير مطروح")+'</span></div>'}).join("")||'<p class="muted">لا مقررات متاحة الآن.</p>')+'</div></details>'}
  return h+'<p class="fine">'+ic("shield","")+' اقتراح فقط — لا يحجز مقعداً.</p></section>'}
/* «حرج»: من مسبقات الخريطة نفسها (KM.crit)، ولا شيء إن لم تُعتمد للصحيفة مسبقات. */
function critTag(id){return typeof KM!=="undefined"&&KM.crit&&KM.crit[id]?'<span class="crit" title="تأخيره يؤخر تخرّجك فصلاً">'+ic("flame","")+'حرج</span>':""}
function critLegend(ids){if(typeof KM==="undefined"||!KM.crit)return"";for(var i=0;i<ids.length;i++)if(KM.crit[ids[i]])return '<p class="crit-note"><span class="crit">'+ic("flame","")+'حرج</span>تأخيره يؤخر تخرّجك فصلاً</p>';return""}
function loadPlan(fresh){var host=document.getElementById("advice");if(!host)return;
  host.innerHTML='<div class="skel"></div>';
  Promise.all([homePart("advice",fresh),homePart("offered",fresh),homePart("map",fresh),api("GET","/api/public/me/wishes-count")]).then(function(rs){S.peers=rs[3].ok&&rs[3].d.ready?rs[3].d:null;
    if(failed(rs[0])&&failed(rs[1])&&failed(rs[2])){quietFail(host,"خطتي",function(){loadPlan(true)});return}
    var a=rs[0].ok&&rs[0].d.ready?rs[0].d:null,o=rs[1].ok&&rs[1].d.ready?rs[1].d:null,mp=rs[2].ok&&rs[2].d.ready?rs[2].d:null;S.offered=o;
    if(mp){KM.hasRules=!!mp.hasRules;kmInit(mp.model,a,rs[2].d.changes||null);kmMount(host);var ap=document.querySelector(".app");if(ap)ap.classList.toggle("km-on",S.tab==="plan")}
    else if(!a&&!o){host.innerHTML=""}else{host.innerHTML=planCard(a,o);animateRings();markOverflow()}
    var kt=document.getElementById("kt"),ks=document.getElementById("kts");
    if(a&&kt&&a.done&&!noPlan()){kt.textContent="✓";ks.textContent="أكملت الصحيفة"}
    var rp=host.querySelector("[data-replan]");if(rp)rp.addEventListener("click",rePickPlan);
    var b=document.getElementById("advw");if(b&&a)b.addEventListener("click",function(){saveWishCourses(a.picks.map(function(p){return p.courseId}),{mode:"merge",units:a.units,btn:b})});
    if(S.state.phase.mode==="wishes")renderWishes()})}
${STUDENT_MAP_SCRIPT}
/* ── الرغبات: ثلاث بطاقاتٍ تمرّرها (كم وحدة ← ما لا يناسبك ← مقررات بعينها) ثم «وصلت» وعدّادُ زملائك. ── */
function wishState(){if(S.wDraft)return S.wDraft;var s=S.state,w=curWishes();
  var cur=w||{courseIds:[],constraints:{}};
  S.wDraft={targetUnits:fitUnits(cur.targetUnits),courseIds:cur.courseIds.slice(),constraints:{noMorning:!!cur.constraints.noMorning,noAfternoon:!!cur.constraints.noAfternoon,freeDay:!!cur.constraints.freeDay}};return S.wDraft}
/* «مقرر بعينه · مقرران بعينهما · ٣ مقررات بعينها · ١١ مقرراً بعينه»: المطابقةُ في العدد والجنس. */
function chosenCourses(n){return n===1?"مقرر بعينه":n===2?"مقرران بعينهما":countOf(n,AR.course)+(n<=10?" بعينها":" بعينه")}
function wishChips(w){var h='<span class="chip ok">'+countOf(w.targetUnits,AR.unit)+'</span>';
  if(w.constraints.noMorning)h+='<span class="chip">'+ic("sun","")+' لا صباحاً</span>';
  if(w.constraints.noAfternoon)h+='<span class="chip">'+ic("moon","")+' لا بعد الظهر</span>';
  if(w.constraints.freeDay)h+='<span class="chip">يومٌ فارغ '+ic("calx","")+'</span>';
  if(w.courseIds&&w.courseIds.length)h+='<span class="chip">'+chosenCourses(w.courseIds.length)+'</span>';
  return h}
function wishesDone(host,w,edit){var ph=S.state.phase;
  host.innerHTML='<section class="card fade"><h2><span class="b">'+ic("heart")+'</span>رغباتي لهذا الفصل'+(edit?'<span class="chip ok'+(S.wPulse?' pulse':'')+'">'+ic("check","")+' وصلت</span>':'<span class="chip">للقراءة</span>')+'</h2><div class="tags">'+wishChips({targetUnits:w.targetUnits,constraints:w.constraints||{},courseIds:w.courseIds||[]})+'</div><p class="muted">هذا ما تريده هذا الفصل. جدولك المقترح يُبنى عليه، ولا تتغيّر رغباتك إلا حين تحفظها.</p><p class="muted" id="wcnt"></p>'
    +(edit?'<button class="btn alt small" id="wed" style="inline-size:auto">'+ic("edit")+'عدّل رغباتي</button><p class="hint">'+(ph.until?(ph.until===ph.today?"تعدّلها حتى نهاية اليوم":"تعدّلها حتى "+esc(fmtShort(ph.until))):"تعدّلها متى شئت")+'</p>':'')+'</section>';
  S.wPulse=false;var ed=document.getElementById("wed");if(ed)ed.addEventListener("click",function(){S.wEdit=true;S.wStep=0;renderWishes()});
  if(edit){var put=function(c){var el=document.getElementById("wcnt");if(el)el.innerHTML=c}
    if(S.wCount)put(S.wCount);
    else api("GET","/api/public/me/wishes-count").then(function(r){if(!r.ok||!r.d.ready||!r.d.mine)return;S.wCount=r.d.show?ic("user","")+(Number(r.d.n)<=1?' أنت أول من أرسل رغباته في قسمك.':' أرسل '+countOf(r.d.n,AR.student)+' رغباتهم في قسمك، وأنت منهم.'):ic("shield","")+' رغباتك تساعد قسمك على فتح الشعب التي يحتاجها الطلبة.';put(S.wCount)})}}
function renderWishes(){nextStepPaint();var host=document.getElementById("wishes"),s=S.state,ph=s.phase,w=s.profile.wishes;if(w&&s.term&&w.termId!==s.term.id)w=null;if(!host)return;
  if(ph.mode!=="wishes"&&!(w&&ph.mode==="frozen")){host.innerHTML="";return}
  var edit=ph.mode==="wishes";
  if(!edit||(w&&!S.wEdit)){wishesDone(host,w,edit);return}
  var state=wishState(),step=Math.max(0,Math.min(2,S.wStep||0));
  var remaining=(S.offered&&S.offered.courses)||[];
  var allowedNow=remaining.filter(function(c){return!(c.needs&&c.needs.length)}),lockedNow=remaining.filter(function(c){return c.needs&&c.needs.length});
  var row=function(c){return '<div class="opt'+(c.sections?"":" off")+'" role="checkbox" tabindex="0" aria-checked="'+(state.courseIds.indexOf(c.id)>=0?"true":"false")+'" data-id="'+c.id+'"><span class="box">'+ic("check")+'</span><span class="tx"><b>'+esc(c.name)+'</b><small><span class="code">'+esc(c.code)+'</span> · '+countOf(c.credit,AR.unit)+(c.sections?"":c.offering?" · "+esc(c.offering.icon+" "+c.offering.line):" · غير مطروح هذا الفصل")+'</small>'+critTag(c.id)+peerTag(c.id)+'</span></div>'};
  var h='<section class="card fade wz"><h2><span class="b">'+ic("heart")+'</span>رغباتي لهذا الفصل<span class="chip">ليس تسجيلاً</span></h2>';
  h+='<div class="sl" data-i="0"><span class="lbl">كم وحدةً تريد هذا الفصل؟</span>'+unitPicker("wu",state.targetUnits,false)+'</div>';
  h+='<div class="sl" data-i="1" hidden><span class="lbl">ما الذي لا يناسبك؟ <small class="muted">اختياري</small></span><div class="tags" id="wc">'
   +'<button type="button" class="tag" data-k="noMorning" aria-pressed="'+(state.constraints.noMorning?"true":"false")+'">'+ic("sun")+'لا أستطيع الصباح الباكر</button>'
   +'<button type="button" class="tag" data-k="noAfternoon" aria-pressed="'+(state.constraints.noAfternoon?"true":"false")+'">'+ic("moon")+'لا أستطيع بعد الظهر</button>'
   +'<button type="button" class="tag" data-k="freeDay" aria-pressed="'+(state.constraints.freeDay?"true":"false")+'">'+ic("calx")+'أحتاج يوماً فارغاً</button></div></div>';
  h+='<div class="sl" data-i="2" hidden><span class="lbl">مقرراتٌ بعينها؟ <small class="muted">اختياري · <span id="wn">'+state.courseIds.length+'</span></small></span>'
   +(allowedNow.length?critLegend(allowedNow.map(function(c){return c.id}))+'<div class="list wl" id="wl">'+allowedNow.map(row).join("")+'</div>':'<p class="muted">لا مقررات تستطيع طلبها الآن.</p>')
   +(lockedNow.length?'<details class="more"><summary>'+ic("down")+' مقفلة — ينقصك مسبق ('+lockedNow.length+')</summary><div class="list" style="margin-block-start:6px">'+lockedNow.map(function(c){return '<div class="opt off"><span class="tx"><b>'+esc(c.name)+'</b><small class="need">'+ic("lock","")+' يلزمك أولاً: '+esc(c.needs.join(" + "))+'</small></span></div>'}).join("")+'</div></details>':'')+'</div>';
  h+='<div class="dots" aria-hidden="true"><i></i><i></i><i></i></div>'+errBox("werr")
   +'<div class="row" style="gap:8px"><button type="button" class="btn alt" id="wprev" style="inline-size:auto;min-inline-size:96px">رجوع</button><button type="button" class="btn" id="wnext"></button></div></section>';
  host.innerHTML=h;
  var slides=host.querySelectorAll(".sl"),dots=host.querySelectorAll(".dots i"),next=document.getElementById("wnext"),prev=document.getElementById("wprev");
  function go(n){step=Math.max(0,Math.min(2,n));S.wStep=step;for(var i=0;i<slides.length;i++){slides[i].hidden=i!==step;dots[i].className=i<step?"on":i===step?"now":""}
    prev.hidden=step===0;next.innerHTML=step<2?'التالي '+ic("fwd"):ic("check")+' '+(s.profile.wishes?"حدّث رغباتي":"أرسل رغباتي");showErr("werr","")}
  go(step);
  next.addEventListener("click",function(){if(step<2)return go(step+1);var b=next;b.disabled=true;
    api("PUT","/api/public/me/wishes",state).then(function(r){b.disabled=false;if(!r.ok){if(!signedOut(r))showErr("werr",r.d.error||"تعذّر الحفظ");return}
      wishesSaved(r.d.wishes,"وصلت رغباتك")})});
  prev.addEventListener("click",function(){go(step-1)});
  /* السحبُ يقلّب البطاقات، إلا على مسطرة الوحدات (سحبُها يغيّر الرقم). */
  var ts=null;host.addEventListener("touchstart",function(e){ts=e.touches.length===1&&!(e.target.closest&&e.target.closest(".up"))?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
  host.addEventListener("touchend",function(e){if(!ts)return;var t=e.changedTouches[0],dx=t.clientX-ts.x,dy=t.clientY-ts.y;ts=null;if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.6)return;go(dx>0?step+1:step-1)},{passive:true});
  wireUnitPicker("wu",function(n){state.targetUnits=n});
  document.getElementById("wc").addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;var k=b.getAttribute("data-k");state.constraints[k]=!state.constraints[k];b.setAttribute("aria-pressed",state.constraints[k]?"true":"false")});
  var wl=document.getElementById("wl");if(wl){var tg=function(el){var id=Number(el.getAttribute("data-id")),at=state.courseIds.indexOf(id);if(at>=0)state.courseIds.splice(at,1);else if(state.courseIds.length<12)state.courseIds.push(id);else{toast("حتى 12 مقرراً",true);return}el.setAttribute("aria-checked",state.courseIds.indexOf(id)>=0?"true":"false");document.getElementById("wn").textContent=state.courseIds.length};
    wl.addEventListener("click",function(e){var el=e.target.closest(".opt");if(el)tg(el)});wl.addEventListener("keydown",function(e){if(e.key===" "||e.key==="Enter"){var el=e.target.closest(".opt");if(el){e.preventDefault();tg(el)}}})}
}

/* ── أوراق: الرمز والحذف ── */
function sheetName(){var cur=(S.state.profile.identity||{}).name||"";
  sheet('<h3>تصحيح الاسم</h3><p class="lead">اكتب اسمك الثلاثي كما في الجامعة. هو ما يصل قسمك إن طلبتَ مساعدته.</p><div class="field"><label for="nm2">الاسم الثلاثي</label><input class="inp" id="nm2" maxlength="80" autocomplete="name"></div>'+errBox("nerr")+'<button class="btn" id="ns">احفظ</button><button class="btn alt" id="nc">إلغاء</button>');
  var inp=document.getElementById("nm2");inp.value=cur;document.getElementById("nc").addEventListener("click",closeSheet);
  document.getElementById("ns").addEventListener("click",function(){var b=this;b.disabled=true;api("PUT","/api/public/me/name",{name:inp.value}).then(function(r){b.disabled=false;if(!r.ok){showErr("nerr",r.d.error||"تعذّر الحفظ");return}closeSheet();S.state.profile=r.d;toast("تم تصحيح الاسم");render()})})}
/* الرمزُ الجديد يُكتب مرتين، وعينٌ تُظهره، وعدمُ التطابق يُقال في مكانه. وعمرُ الجلسة الجديدة عمرُ الحالية («هذا جهازي» من الخادم)، فلا تقصر جلسةُ ١٨٠ يوماً بعد التغيير. */
function sheetCode(){sheet('<h3>تغيير الرمز</h3><div class="field" id="kbox" data-reveal="0">'+otp("o1","رمزك الحالي")+otp("o2","الرمز الجديد")+'<div id="o3w" hidden>'+otp("o3","أعد كتابة الرمز الجديد")+'<p class="hint" id="o3h" role="status"></p></div>'+eyeBtn("keye")+'</div>'+errBox("kerr")+'<button class="btn" id="ks" disabled>احفظ الرمز الجديد</button><button class="btn alt" id="kc">إلغاء</button>');
  var a="",b="",c="",ks=document.getElementById("ks"),hint=document.getElementById("o3h");
  function sync(){var ok=a.length===6&&b.length===6&&c.length===6&&b===c&&a!==b;ks.disabled=!ok;hint.className="hint";hint.textContent="";
    if(b.length===6&&c.length===6){if(b!==c){hint.className="hint bad";hint.textContent="الرمزان الجديدان غير متطابقين"}else if(a===b){hint.className="hint bad";hint.textContent="الرمز الجديد مثل الحالي — اختر غيره"}else{hint.className="hint ok";hint.innerHTML='<span class="otp-ok">'+ic("check","")+' متطابقان</span>'}}}
  wireOtp("o1",function(v){a=v;sync()});
  wireOtp("o2",function(v){b=v;var w=document.getElementById("o3w");if(v.length===6&&w&&w.hidden){w.hidden=false;var i=document.getElementById("o3");if(i)i.focus()}sync()});
  wireOtp("o3",function(v){c=v;sync()});wireEye("keye",document.getElementById("kbox"));
  document.getElementById("kc").addEventListener("click",closeSheet);
  ks.addEventListener("click",function(){if(b!==c)return;ks.disabled=true;var keep=!!(S.state&&S.state.session&&S.state.session.remember);
    api("POST","/api/public/me/code",{oldCode:a,newCode:b,remember:keep}).then(function(r){ks.disabled=false;if(!r.ok){if(!signedOut(r))showErr("kerr",r.d.error||"تعذّر التغيير");return}closeSheet();toast("تم تغيير الرمز")})})}
function sheetForget(){sheet('<h3>حذف ملفّي</h3><p class="lead">يُحذف ملفّك نهائياً: قسمك ومقرراتك المنجزة ورغباتك. لا رجعة فيه، ويمكنك إنشاء ملفٍّ جديد بعده.</p>'+otp("f1","رمزك للتأكيد")+errBox("ferr")+'<button class="btn danger" id="fs" disabled>احذف ملفّي نهائياً</button><button class="btn alt" id="fc">تراجع</button>');
  var a="",fs=document.getElementById("fs");wireOtp("f1",function(v){a=v;fs.disabled=v.length!==6});document.getElementById("fc").addEventListener("click",closeSheet);
  fs.addEventListener("click",function(){fs.disabled=true;api("POST","/api/public/me/forget",{code:a}).then(function(r){fs.disabled=false;if(!r.ok){showErr("ferr",r.d.error||"تعذّر الحذف");return}closeSheet();S.state.signedIn=false;S.state.profile=null;S.civil="";S.draft=null;toast("حُذف ملفّك");setView("gate")})})}

${MASARI_ACK_JS}
${STUDENT_RECOVERY_SCRIPT}
${STUDENT_EXTRAS_SCRIPT}
function render(){
  closeSheet();window.scrollTo(0,0);var oldNav=topEl.querySelector("nav.tabs");if(oldNav)oldNav.remove();if(S.view!=="setup")dockEl.innerHTML="";
  var appEl=document.querySelector(".app");if(appEl)appEl.setAttribute("data-view",S.view);
  /* شريطُ «مقترح · غير نهائي» للرئيسية وحدها: لا يبقى فوق الباب أو الإعداد بعد الخروج. */
  if(S.view!=="home"){var rb=document.getElementById("mribbon");if(rb)rb.remove()}
  var v=S.view;
  if(v==="boot"){app.innerHTML='<div class="skel"></div><div class="skel"></div>';return}
  if(v==="gate")return viewGate();
  if(v==="code")return viewCode();
  if(v==="create")return viewCreate();
  if(v==="setup")return viewSetup();
  if(v==="expired")return viewExpired();
  /* M2: بطاقة «مقترحات فقط» مرّةً لكل فصل/مسار، ثم شريطٌ ثابت. */
  if(v==="home"){if(!masariAcked())return viewAck();viewHome();masariRibbon();return}
}
function boot(){setView("boot");api("GET","/api/public/me/state").then(function(r){
  if(!r.ok){app.innerHTML='<section class="card"><p class="err">'+esc(r.d.error||"تعذّر فتح الصفحة")+'</p><button class="btn" id="retry">أعد المحاولة</button></section>';document.getElementById("retry").addEventListener("click",function(){location.reload()});return}
  S.state=r.d;applyDevice();setTop();
  if(S.state.signedIn&&S.state.profile){S.restore=rescueTake();rescueRestore(function(){setView(S.state.profile.setupDone?"home":"setup")})}else setView("gate")})}
boot();
})();
`;

/* المظهر (FR-ACC-065): الاختيارُ نفسه الذي يحفظه التطبيق (schedule-theme-pref)، و«تلقائي» يتبع الجهاز. يُطبَّق قبل أول رسم. */
const THEME_HEAD_SCRIPT = `(function(){var K="schedule-theme-pref",q=window.matchMedia?matchMedia("(prefers-color-scheme: dark)"):null;
function pref(){try{var p=localStorage.getItem(K);return p==="light"||p==="dark"?p:"auto"}catch(e){return "auto"}}
function apply(){var p=pref(),t=p==="auto"?(q&&q.matches?"dark":"light"):p,r=document.documentElement;r.setAttribute("data-theme",t);
var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="dark"?"${PUBLIC_DARK_THEME_COLOR}":"${PUBLIC_THEME_COLOR}");
var b=document.querySelectorAll(".thm button");for(var i=0;i<b.length;i++)b[i].setAttribute("aria-pressed",String(b[i].getAttribute("data-t")===p))}
apply();if(q){q.addEventListener?q.addEventListener("change",apply):q.addListener&&q.addListener(apply)}
window.addEventListener("storage",apply);
document.addEventListener("click",function(e){var b=e.target&&e.target.closest?e.target.closest(".thm button"):null;if(!b)return;try{localStorage.setItem(K,b.getAttribute("data-t"))}catch(x){}apply()});
document.addEventListener("DOMContentLoaded",apply)})();`;

export function studentHomePage(nonce: string, track: "boys" | "girls" | "" = ""): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="${PUBLIC_THEME_COLOR}">
<meta name="robots" content="noindex,nofollow">
<title>مساري · القرار الأكاديمي</title>
<script nonce="${nonce}">${THEME_HEAD_SCRIPT}</script>
<link rel="icon" href="/schedule-icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/schedule-icon-192.png">
<link rel="manifest" href="/me.webmanifest">
<style>/* SCHEDULE_PUBLIC_PLEX_ARABIC */${PUBLIC_FONT_FACES}${STUDENT_HOME_CSS}${MASARI_ACK_CSS}${STUDENT_RECOVERY_CSS}${STUDENT_EXTRAS_CSS}</style>
</head>
<body>
${SPRITE}
<div class="app">
<header class="top" id="top"><span class="mark">القرار الأكاديمي</span><span class="topr"><a class="jrn" href="/?journey=1&amp;back=/me" aria-label="افتح التعريف بنظام القرار الأكاديمي"><svg class="i" aria-hidden="true"><use href="#i-spark"/></svg><span>عن النظام</span></a></span></header>
<main id="app"><div class="skel"></div></main>
<div class="thm" role="group" aria-label="المظهر"><button type="button" data-t="auto" aria-pressed="true">تلقائي</button><button type="button" data-t="light" aria-pressed="false">نهاري</button><button type="button" data-t="dark" aria-pressed="false">ليلي</button></div>
</div>
<div class="dock" id="dock"></div>
<noscript><p style="padding:24px;text-align:center">يلزم تفعيل JavaScript لفتح مساري.</p></noscript>
<script nonce="${nonce}">window.__SCHEDULE_TRACK=${JSON.stringify(track)};</script><script nonce="${nonce}">${STUDENT_HOME_SCRIPT}</script>
</body>
</html>`;
}
