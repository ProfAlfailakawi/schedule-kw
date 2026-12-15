/*
 * عدستان زجاجيتان — بصريتان فقط، لا تمسّان أي ميزة.
 *
 * ١) عدسة «نافذة اليوم»: على الشاشات ذات المؤشّر تتبع الساعة التي يمرّ عليها المؤشّر أو يقف عليها
 *    التركيز، وتُظهر فوقها سطر الساعة نفسه (من aria-label الزرّ). وحين لا شيء تحت المؤشّر تستقرّ
 *    خافتةً على الساعة الجارية إن وُجدت. لا تلتقط نقرة: pointer-events:none، والنقر يبقى للساعة.
 * ٢) عدسة القائمة الجانبية (الحاسوب): خلفيةٌ واحدة للوجهة النشطة تنزلق إلى الصفّ الذي يمرّ عليه
 *    المؤشّر وتعود إلى النشط حين يغادر.
 *
 * لا عقدة تُضاف إلى شجرة React: العدستان عنصرا ::before/::after في CSS (107-visual-perfect.css)،
 * وهذا الملف يكتب لهما متغيّرات الموضع وسمة data-vp-lens فقط. «تقليل الحركة» يجعل الانتقال فوريًّا
 * من CSS نفسه.
 */

const DAY = ".schedule-atlas-home .daybar.sky-strip";
const HOUR = ".daybar-hour";
const NAV = "#app-sidebar .side-nav";
const LINK = ".side-nav-link";
const ACTIVE = '.side-nav-link.active,.side-nav-link[aria-current="page"]';

const px = (n: number) => `${Math.round(n * 10) / 10}px`;
/** نصٌّ صالح قيمةً لـ content في CSS: بين علامتي تنصيص، بلا أسطر. */
const cssString = (text: string) => `"${text.replace(/[\r\n]+/g, " ").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const hoverable = () => typeof matchMedia === "function" && matchMedia("(hover:hover) and (pointer:fine)").matches;
const wide = () => typeof matchMedia === "function" && matchMedia("(min-width:1120px)").matches;
const duo = () => document.documentElement.getAttribute("data-device") === "duo";

/* ── عدسة نافذة اليوم ─────────────────────────────────────────────────────────── */
type DayState = { strip: HTMLElement; hover: HTMLElement | null; titled: HTMLElement | null };
const days = new WeakMap<HTMLElement, DayState>();

function dayState(strip: HTMLElement): DayState {
  let s = days.get(strip);
  if (!s) { s = { strip, hover: null, titled: null }; days.set(strip, s); }
  return s;
}

/** يُرجع عنوان الساعة الأصلي (title) إن كنّا أخفيناه أثناء ظهور العدسة، ولا يكتب فوق عنوانٍ أحدث. */
function restoreTitle(s: DayState) {
  const el = s.titled;
  s.titled = null;
  if (!el) return;
  const saved = el.getAttribute("data-vp-title");
  el.removeAttribute("data-vp-title");
  if (saved !== null && !el.hasAttribute("title")) el.setAttribute("title", saved);
}

function placeDay(strip: HTMLElement) {
  const s = dayState(strip);
  if (s.hover && !strip.contains(s.hover)) { restoreTitle(s); s.hover = null; }
  const target = s.hover || strip.querySelector<HTMLElement>(`${HOUR}.now`);
  if (!target || target.offsetWidth === 0) { strip.removeAttribute("data-vp-lens"); return; }
  const box = strip.getBoundingClientRect(), r = target.getBoundingClientRect();
  const x = r.left - box.left - strip.clientLeft + strip.scrollLeft;
  const y = r.top - box.top - strip.clientTop + strip.scrollTop;
  strip.style.setProperty("--vp-lx", px(x + r.width / 2));
  strip.style.setProperty("--vp-ly", px(y + r.height / 2));
  strip.style.setProperty("--vp-lw", px(r.width));
  strip.style.setProperty("--vp-lh", px(r.height));
  if (s.hover) {
    strip.style.setProperty("--vp-tip", cssString(target.getAttribute("aria-label") || ""));
    // لا تلميحان فوق بعض: التلميح الأصلي يُخفى ما دامت العدسة تقول السطر نفسه، ويعود بعدها.
    if (s.titled !== target) {
      restoreTitle(s);
      const title = target.getAttribute("title");
      if (title !== null) { target.setAttribute("data-vp-title", title); target.removeAttribute("title"); s.titled = target; }
    }
  }
  strip.setAttribute("data-vp-lens", s.hover ? "on" : "rest");
}

function hourFrom(e: Event): { strip: HTMLElement; hour: HTMLElement } | null {
  const t = e.target instanceof Element ? e.target : null;
  const hour = t?.closest<HTMLElement>(HOUR);
  const strip = hour?.closest<HTMLElement>(DAY);
  return hour && strip ? { strip, hour } : null;
}

/* ── عدسة القائمة الجانبية ───────────────────────────────────────────────────── */
const navHover = new WeakMap<HTMLElement, HTMLElement | null>();

function placeNav(nav: HTMLElement) {
  if (!wide() || duo()) { nav.removeAttribute("data-vp-lens"); return; }
  let target = navHover.get(nav) || null;
  if (target && !nav.contains(target)) { target = null; navHover.set(nav, null); }
  target = target || nav.querySelector<HTMLElement>(ACTIVE);
  if (!target || target.offsetWidth === 0) { nav.removeAttribute("data-vp-lens"); return; }
  const box = nav.getBoundingClientRect(), r = target.getBoundingClientRect();
  nav.style.setProperty("--vp-nx", px(r.left - box.left - nav.clientLeft + nav.scrollLeft));
  nav.style.setProperty("--vp-ny", px(r.top - box.top - nav.clientTop + nav.scrollTop));
  nav.style.setProperty("--vp-nw", px(r.width));
  nav.style.setProperty("--vp-nh", px(r.height));
  nav.setAttribute("data-vp-lens", target.matches(ACTIVE) ? "on" : "hover");
}

/* ── التركيب ──────────────────────────────────────────────────────────────────── */
export function installGlassLenses() {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined") return;
  const watched = new WeakSet<Element>();
  let frame = 0, until = 0;

  const placeAll = () => {
    document.querySelectorAll<HTMLElement>(DAY).forEach(placeDay);
    document.querySelectorAll<HTMLElement>(NAV).forEach(placeNav);
  };
  /* القائمة المطويّة تتّسع بانتقالٍ عند المرور: نقيس كل إطارٍ حتى يستقرّ العرض. */
  const settle = (ms = 0) => {
    until = Math.max(until, performance.now() + ms);
    if (frame) return;
    const tick = () => {
      frame = 0;
      placeAll();
      if (performance.now() < until) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  const resize = new ResizeObserver(() => settle(450));
  const scan = () => {
    document.querySelectorAll<HTMLElement>(`${DAY},${NAV}`).forEach((el) => {
      if (watched.has(el)) return;
      watched.add(el);
      resize.observe(el);
    });
    settle();
  };

  document.addEventListener("pointerover", (e) => {
    if ((e as PointerEvent).pointerType !== "mouse" && (e as PointerEvent).pointerType !== "pen") return;
    const hit = hourFrom(e);
    if (hit && hoverable()) { dayState(hit.strip).hover = hit.hour; placeDay(hit.strip); }
    const link = e.target instanceof Element ? e.target.closest<HTMLElement>(LINK) : null;
    const nav = link?.closest<HTMLElement>(NAV);
    if (link && nav) { navHover.set(nav, link); placeNav(nav); }
  }, { passive: true });

  document.addEventListener("pointerout", (e) => {
    const to = (e as PointerEvent).relatedTarget instanceof Element ? (e as PointerEvent).relatedTarget as Element : null;
    const from = e.target instanceof Element ? e.target : null;
    const strip = from?.closest<HTMLElement>(DAY);
    // بين ساعتين فجوةٌ صغيرة: العدسة تبقى على آخر ساعة حتى يغادر المؤشّر النافذة كلها.
    if (strip && !(to && strip.contains(to))) {
      const s = dayState(strip);
      if (s.hover) { restoreTitle(s); s.hover = null; placeDay(strip); }
    }
    const nav = from?.closest<HTMLElement>(NAV);
    if (nav && !(to && nav.contains(to))) { navHover.set(nav, null); placeNav(nav); }
  }, { passive: true });

  document.addEventListener("focusin", (e) => {
    const hit = hourFrom(e);
    let visible = true;
    try { visible = Boolean(hit?.hour.matches(":focus-visible")); } catch { /* متصفحٌ أقدم: كل تركيزٍ يُظهرها */ }
    if (hit && visible) { dayState(hit.strip).hover = hit.hour; placeDay(hit.strip); }
  });
  document.addEventListener("focusout", (e) => {
    const hit = hourFrom(e);
    if (!hit) return;
    const s = dayState(hit.strip);
    if (s.hover === hit.hour) { restoreTitle(s); s.hover = null; placeDay(hit.strip); }
  });

  /* الساعة الجارية والوجهة النشطة تتغيّران بالصنف وaria-current؛ والصفحات تُركَّب وتُزال. */
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "childList") { scan(); return; }
    }
    settle();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-current"] });
  window.addEventListener("resize", () => settle(200), { passive: true });
  scan();
}
