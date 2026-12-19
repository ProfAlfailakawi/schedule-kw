/**
 * ── لغةُ السؤال: التطبيعُ والمطابقةُ التقريبية ─────────────────────────────────
 *
 * الصوتُ يُكتب كما سُمع: «مقدمه» و«مقدمة»، «الفيلق أوي» لـ«الفيلكاوي»، «د احمد» بلا همزة.
 * فلا يُقارَن نصٌّ بنصٍّ حرفياً: يُطوى الطرفان إلى شكلٍ واحد، ثم يُقبل فرقُ حرفٍ أو حرفين
 * في الكلمة الطويلة، وتُقبل البادئةُ إن كانت كلمةً كاملةً تقريباً.
 *
 * دوالُّ نقيةٌ لا تعرف الشبكةَ ولا القاعدة، فتُختبر كما هي.
 */
import { toEnglishDigits } from "./naturalQuery";

/** يطوي النصّ إلى شكلٍ تُقارَن به الأسماء: أرقامٌ لاتينية، بلا تشكيلٍ ولا تطويل، وألفاتٌ وياءاتٌ وتاءاتٌ موحّدة. */
export function foldArabic(value: unknown): string {
  return toEnglishDigits(String(value ?? ""))
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[؟?!،,;؛"'«»()\[\]{}…]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** «الدكتور» و«د.» وأخواتها: ألقابٌ لا تُميّز أحداً. */
const TITLE_TOKENS = new Set(["د", "دكتور", "دكتوره", "الدكتور", "الدكتوره", "استاذ", "استاذه", "الاستاذ", "الاستاذه", "ا", "م", "مهندس", "المهندس", "دكتورنا"]);

/** كلماتُ السؤال والحشو: لا تدلّ على اسمٍ ولا مقرر. */
export const FILLER_TOKENS = new Set([
  "من", "في", "على", "عن", "الى", "ال", "ما", "هل", "كم", "منو", "مين", "شنو", "شو", "ايش", "وش", "وين", "فين", "متي", "متى", "ليش", "شلون", "كيف",
  "هذا", "هذي", "هاي", "هالمقرر", "لي", "لو", "عند", "عندي", "عندنا", "عنده", "عندها", "الي", "اللي", "الذي", "التي", "و", "او", "ثم", "هو", "هي", "ان", "انا",
  "اريد", "ابي", "ابغي", "ابغى", "بغيت", "ودي", "اعرف", "قولي", "قل", "خبرني", "طلعلي", "طلع", "اعرض", "عرض", "ورني", "وريني", "شوف", "شوفلي", "لقيلي",
  "الحين", "الان", "اليوم", "باجر", "بكره", "غدا", "امس", "يوم", "الساعه", "ساعه", "بعد", "قبل", "حق", "مال", "بس", "يعني", "لازم", "ممكن", "لو سمحت", "تكفى",
  "شعبه", "الشعبه", "سكشن", "مجموعه", "مقرر", "المقرر", "ماده", "الماده", "كورس",
  "جدول", "مواعيد", "محاضرات", "محاضره", "حصص", "حصه", "قاعه", "قاعات", "غرفه", "غرف", "فاضي", "فاضيه", "فارغ", "فارغه", "متاح", "متاحه", "شاغر", "شاغره",
  "فراغ", "فراغات", "فجوه", "فجوات", "اكثر", "اقل", "اعلي", "ادني", "الاكثر", "الاقل", "استاذ", "دكتور", "دكاتره", "اساتذه", "مدرس", "مدرسين", "الاساتذه",
  "الاحد", "الاثنين", "الثلاثاء", "الاربعاء", "الخميس", "احد", "اثنين", "ثلاثاء", "اربعاء", "خميس", "صباحا", "مساء", "عصرا", "الصبح", "العصر", "الظهر", "المغرب",
  "نقل", "انقل", "حرك", "رحل",
]);

const stripAl = (token: string) => (token.length > 4 && token.startsWith("ال") ? token.slice(2) : token);

export function tokensOf(value: unknown): string[] {
  return foldArabic(value).split(" ").filter(Boolean);
}

/** كلماتُ الاسم الدالّة: بلا ألقابٍ ولا حشو، وبلا «ال» التعريف. */
export function nameTokens(value: unknown): string[] {
  return tokensOf(value).filter(token => !TITLE_TOKENS.has(token) && !FILLER_TOKENS.has(token)).map(stripAl).filter(token => token.length > 1 && !/^\d+$/.test(token));
}

/** مسافةُ التحرير بين كلمتين قصيرتين، تتوقف حين تتجاوز الحدّ. */
export function editDistance(a: string, b: string, limit = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length];
}

/** 1 تطابقٌ تامّ، 0.9 بادئةٌ قريبة، 0.8 خطأٌ إملائيٌّ مقبول، وإلا 0. */
export function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const short = Math.min(a.length, b.length);
  if (short < 3) return 0;
  if (short >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 3) return 0.9;
  const limit = short >= 7 ? 2 : short >= 4 ? 1 : 0;
  return limit && editDistance(a, b, limit) <= limit ? 0.8 : 0;
}

export interface NameCandidate { id: number; name: string; extra?: string }
export interface NameMatch { id: number; name: string; score: number; covered: number; total: number }

/**
 * أيُّ المرشَّحين تذكره الجملة؟ الدرجةُ هي نسبةُ كلمات الاسم التي وردت في الجملة مضروبةً
 * في جودة تطابقها؛ ويُشترط أن تغطّي الجملةُ نصفَ الاسم على الأقل (أو كلمتين).
 */
export function matchNames(queryTokens: string[], candidates: readonly NameCandidate[], minSingle = 5): NameMatch[] {
  const query = queryTokens.map(stripAl).filter(token => token.length > 1);
  if (!query.length) return [];
  const out: NameMatch[] = [];
  for (const candidate of candidates) {
    const words = nameTokens(candidate.name);
    if (!words.length) continue;
    let covered = 0, quality = 0, longest = 0;
    for (const word of words) {
      let best = 0;
      for (const token of query) best = Math.max(best, tokenSimilarity(token, word));
      if (best > 0) { covered += 1; quality += best; longest = Math.max(longest, word.length); }
    }
    if (!covered) continue;
    /* كلمةٌ واحدةٌ تكفي إن كانت طويلةً تدلّ («الفيلكاوي»)، لا إن كانت قصيرةً شائعة. */
    if (covered < 2 && covered / words.length < 0.5 && longest < minSingle) continue;
    out.push({ id: candidate.id, name: candidate.name, score: (quality / words.length) * (covered > 1 ? 1.15 : 1), covered, total: words.length });
  }
  return out.sort((x, y) => y.score - x.score || x.total - y.total);
}
