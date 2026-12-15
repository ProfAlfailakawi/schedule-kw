/*
 * حركة شريط التنقّل — بصرية فقط، لا تمسّ التنقّل نفسه.
 *
 * ١) مؤشّرٌ واحد للوجهة النشطة ينزلق بين الأيقونات (يتمدّد قليلًا في الطريق ثم يستقرّ)،
 *    ولا يتحرّك إلا بعد أن تتغيّر الوجهة فعلًا (يراقب الصنف النشط، لا النقرة).
 * ٢) ضغطةٌ فورية خفيفة تحت الإصبع، وعودةٌ ناعمة عند الرفع أو الإلغاء.
 * ٣) حين يتغيّر شكل الشريط (تدوير، فتح الدوو أو طيّه): الكبسولة تنفرد إلى شريط أو العكس،
 *    وكل أيقونة تسافر إلى مكانها الجديد بدل أن تختفي وتظهر.
 * ٤) يتنحّى عن لوحة المفاتيح ويعود بعدها.
 * «تقليل الحركة» يجعل كل ذلك فوريًّا. الألوان من متغيّرات CSS لكل موقع (--dm-ind-*).
 * وفي آخر الملف عدستا الزجاج (installGlassLenses): نافذة اليوم في الرئيسية والقائمة الجانبية.
 */
export type DockMotionOptions = {
  /** محدِّد الشريط نفسه */
  dock: string;
  /** محدِّد كل زرّ أو رابط في الشريط */
  link: string;
  /** محدِّد الزرّ النشط داخل الشريط */
  active: string;
};

type Box = { x: number; y: number; w: number; h: number };

const EASE = "cubic-bezier(.32,.72,0,1)";
const MOVE_MS = 380;
const SHAPE_MS = 420;

const reduced = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;


/* القياس بمقاييس التخطيط (offset*) لا بـgetBoundingClientRect: فلا يتأثّر بتحويلٍ جارٍ على الشريط
   (إخفاءٌ بالتمرير، أو حركة الضغط والانتقال نفسها) فلا يقفز المؤشّر. */
function local(el: HTMLElement, dock: HTMLElement): Box {
  if (el.offsetParent === dock) return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
  let x = 0, y = 0, n: HTMLElement | null = el;
  while (n && n !== dock) {
    x += n.offsetLeft; y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  if (n === dock) return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  const r = el.getBoundingClientRect(), d = dock.getBoundingClientRect();
  return { x: r.left - d.left - dock.clientLeft, y: r.top - d.top - dock.clientTop, w: r.width, h: r.height };
}

/** موضع الشريط على الشاشة دون تحويلاته. */
function dockLayout(dock: HTMLElement): Box {
  let x = 0, y = 0, n: HTMLElement | null = dock;
  while (n) {
    x += n.offsetLeft - (n === dock ? 0 : n.scrollLeft);
    y += n.offsetTop - (n === dock ? 0 : n.scrollTop);
    n = n.offsetParent as HTMLElement | null;
  }
  if (getComputedStyle(dock).position !== "fixed") { x -= scrollX; y -= scrollY; }
  return { x, y, w: dock.offsetWidth, h: dock.offsetHeight };
}

function visible(el: HTMLElement) {
  return el.offsetWidth > 0 && el.offsetHeight > 0 && getComputedStyle(el).visibility !== "hidden";
}

function attach(dock: HTMLElement, o: DockMotionOptions) {
  dock.dataset.dm = "1";
  // لا نكتب موضع الشريط في سطره: قاعدةٌ مضمَّنة كانت ستغلب «fixed» في صفحات الموقع. الموقع يضمن أن الشريط مُموضَع.

  const ind = document.createElement("span");
  ind.className = "dm-ind";
  ind.setAttribute("aria-hidden", "true");
  dock.prepend(ind);

  let indBox: Box | null = null;
  let dockBox: Box | null = visible(dock) ? dockLayout(dock) : null;
  let linkBoxes = new Map<HTMLElement, Box>();
  let moveAnim: Animation | null = null;

  const links = () => Array.from(dock.querySelectorAll<HTMLElement>(o.link));
  const remember = () => {
    linkBoxes = new Map(links().map((l) => [l, local(l, dock)]));
    dockBox = visible(dock) ? dockLayout(dock) : null;
  };

  const setInd = (b: Box) => {
    ind.style.left = `${b.x}px`;
    ind.style.top = `${b.y}px`;
    ind.style.width = `${b.w}px`;
    ind.style.height = `${b.h}px`;
  };

  /** يضع المؤشّر تحت الزرّ النشط؛ animate=false يضعه فورًا. */
  const place = (animate: boolean) => {
    const act = dock.querySelector<HTMLElement>(o.active);
    if (!act || !visible(dock)) {
      ind.style.opacity = "0";
      indBox = null;
      return;
    }
    const to = local(act, dock);
    const from = indBox;
    indBox = to;
    setInd(to);
    const wasHidden = ind.style.opacity === "0";
    ind.style.opacity = "1";
    moveAnim?.cancel();
    if (!animate || !from || reduced()) {
      if (wasHidden && !reduced()) ind.animate([{ opacity: 0, transform: "scale(.86)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: EASE });
      return;
    }
    if (Math.abs(from.x - to.x) < 1 && Math.abs(from.y - to.y) < 1 && Math.abs(from.w - to.w) < 1) return;
    // في منتصف الطريق يمتدّ المؤشّر فوق المسافة بين الزرّين ويرقّ قليلًا، ثم ينكمش على وجهته.
    const x0 = Math.min(from.x, to.x), y0 = Math.min(from.y, to.y);
    const x1 = Math.max(from.x + from.w, to.x + to.w), y1 = Math.max(from.y + from.h, to.y + to.h);
    const horiz = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
    const mid: Box = horiz
      ? { x: x0 + (x1 - x0) * 0.08, y: to.y + to.h * 0.06, w: (x1 - x0) * 0.84, h: to.h * 0.88 }
      : { x: to.x + to.w * 0.06, y: y0 + (y1 - y0) * 0.08, w: to.w * 0.88, h: (y1 - y0) * 0.84 };
    const kf = (b: Box, offset?: number) => ({ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, ...(offset == null ? {} : { offset }) });
    moveAnim = ind.animate([kf(from), kf(mid, 0.42), kf(to)], { duration: MOVE_MS, easing: EASE });
  };

  /** تغيّر شكل الشريط أو موضعه: كل أيقونة تنتقل من مكانها السابق، والشريط ينفرد من حدوده السابقة. */
  const reflow = () => {
    const prevLinks = linkBoxes;
    const prevDock = dockBox;
    const prevInd = indBox;
    remember();
    const nowDock = dockBox;
    if (!prevDock || !nowDock || reduced()) {
      place(false);
      return;
    }
    const moved = Math.abs(prevDock.x - nowDock.x) + Math.abs(prevDock.y - nowDock.y) + Math.abs(prevDock.w - nowDock.w) + Math.abs(prevDock.h - nowDock.h);
    if (moved < 3) {
      place(true);
      return;
    }
    const reshaped = Math.abs(prevDock.w - nowDock.w) > 24 || Math.abs(prevDock.h - nowDock.h) > 24;
    // الشريط: يبدأ من حدوده القديمة (قصٌّ مستدير) ثم يتّسع أو ينكمش إلى حدوده الجديدة.
    const dx = prevDock.x - nowDock.x, dy = prevDock.y - nowDock.y;
    if (reshaped) {
      const radius = getComputedStyle(dock).borderTopLeftRadius || "0px";
      const t = Math.max(0, prevDock.y - nowDock.y), l = Math.max(0, prevDock.x - nowDock.x);
      const b = Math.max(0, nowDock.y + nowDock.h - (prevDock.y + prevDock.h));
      const r = Math.max(0, nowDock.x + nowDock.w - (prevDock.x + prevDock.w));
      dock.animate(
        [{ clipPath: `inset(${t}px ${r}px ${b}px ${l}px round ${radius})` }, { clipPath: `inset(0px 0px 0px 0px round ${radius})` }],
        { duration: SHAPE_MS, easing: EASE },
      );
    } else {
      dock.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: SHAPE_MS, easing: EASE });
    }
    // الأيقونات: من موضعها القديم على الشاشة إلى الجديد.
    for (const [l, now] of linkBoxes) {
      const was = prevLinks.get(l);
      if (!was) continue;
      const ox = reshaped ? prevDock.x + was.x - (nowDock.x + now.x) : was.x - now.x;
      const oy = reshaped ? prevDock.y + was.y - (nowDock.y + now.y) : was.y - now.y;
      if (Math.abs(ox) < 1 && Math.abs(oy) < 1) continue;
      l.animate([{ transform: `translate(${ox}px,${oy}px)` }, { transform: "none" }], { duration: SHAPE_MS, easing: EASE });
    }
    // المؤشّر يسافر مع أيقونته.
    const act = dock.querySelector<HTMLElement>(o.active);
    if (act && prevInd && reshaped) {
      const to = local(act, dock);
      indBox = to;
      setInd(to);
      ind.style.opacity = "1";
      const from: Box = { x: prevDock.x + prevInd.x - nowDock.x, y: prevDock.y + prevInd.y - nowDock.y, w: prevInd.w, h: prevInd.h };
      moveAnim?.cancel();
      moveAnim = ind.animate(
        [{ left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px` }, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.w}px`, height: `${to.h}px` }],
        { duration: SHAPE_MS, easing: EASE },
      );
    } else {
      place(false);
    }
  };

  // ── الضغط: فوريّ عند اللمس، ويعود بنعومة عند الرفع أو خروج الإصبع (المتصفّح نفسه يلغي النقرة حينها). ──
  let pressed: HTMLElement | null = null;
  const release = () => {
    if (!pressed) return;
    pressed.classList.remove("dm-press");
    ind.classList.remove("dm-press");
    pressed = null;
  };
  dock.addEventListener("pointerdown", (e) => {
    const l = (e.target as Element).closest<HTMLElement>(o.link);
    if (!l || !dock.contains(l)) return;
    release();
    pressed = l;
    l.classList.add("dm-press");
    if (l.matches(o.active)) ind.classList.add("dm-press");
  }, { passive: true });
  for (const ev of ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"]) dock.addEventListener(ev, release, { passive: true });
  addEventListener("blur", release);

  // ── الوجهة النشطة: المؤشّر يتبع تغيّر الصنف بعد قبول التنقّل، والنقرات المتتابعة تستقرّ على آخرها. ──
  let raf = 0;
  const schedule = (fn: () => void) => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fn);
  };
  new MutationObserver(() => schedule(() => {
    if (!ind.isConnected) dock.prepend(ind);
    linkBoxes = new Map(links().map((l) => [l, local(l, dock)]));
    place(true);
  })).observe(dock, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "aria-current"] });

  // ── الشكل والمقاس: تدوير، فتح أو طيّ، تغيّر المساحة. ──
  let shapeRaf = 0;
  const onShape = () => {
    cancelAnimationFrame(shapeRaf);
    shapeRaf = requestAnimationFrame(() => requestAnimationFrame(reflow));
  };
  new ResizeObserver(onShape).observe(dock);
  addEventListener("resize", onShape, { passive: true });
  addEventListener("orientationchange", onShape, { passive: true });

  // ── لوحة المفاتيح: يتنحّى الشريط ما دام حقلٌ نشطًا والمساحة المرئية تقلّصت. ──
  const vv = window.visualViewport;
  const kb = () => {
    const a = document.activeElement as HTMLElement | null;
    const typing = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !/^(checkbox|radio|button|submit|range|color|file)$/.test((a as HTMLInputElement).type || "");
    const shrunk = !!vv && vv.height < innerHeight * 0.78;
    dock.classList.toggle("dm-kb", typing && shrunk);
  };
  vv?.addEventListener("resize", kb, { passive: true });
  document.addEventListener("focusin", () => setTimeout(kb, 60));
  document.addEventListener("focusout", () => setTimeout(kb, 60));

  remember();
  place(false);
  dock.dataset.dmReady = "1";
}

export function installDockMotion(o: DockMotionOptions) {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined" || !("animate" in Element.prototype)) return;
  const seen = new WeakSet<Element>();
  const scan = () => {
    document.querySelectorAll<HTMLElement>(o.dock).forEach((d) => {
      if (seen.has(d)) return;
      seen.add(d);
      attach(d, o);
    });
  };
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
}

/* ══ عدستان زجاجيتان — بصريتان فقط، لا تمسّان أي ميزة ══════════════════════════
 *
 * ١) عدسة «نافذة اليوم»: على الشاشات ذات المؤشّر تتبع الساعة التي يمرّ عليها المؤشّر أو يقف عليها
 *    التركيز، وتُظهر فوقها سطر الساعة نفسه (من aria-label الزرّ). وحين لا شيء تحت المؤشّر تستقرّ
 *    خافتةً على الساعة الجارية إن وُجدت. لا تلتقط نقرة: pointer-events:none، والنقر يبقى للساعة.
 * ٢) عدسة القائمة الجانبية (الحاسوب): خلفيةٌ واحدة للوجهة النشطة تنزلق إلى الصفّ الذي يمرّ عليه
 *    المؤشّر وتعود إلى النشط حين يغادر.
 *
 * لا عقدة تُضاف إلى شجرة React: العدستان عنصرا ::before/::after في CSS (109-glass-lenses.css)،
 * وهذا القسم يكتب لهما متغيّرات الموضع وسمة data-vp-lens فقط. «تقليل الحركة» يجعل الانتقال فوريًّا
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
