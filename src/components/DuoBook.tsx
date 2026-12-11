/* iPhone Duo مفتوحاً بالعرض — «كتاب مفتوح»: القائمة في صفحة والموعد المختار في الصفحة المقابلة.
   هذا ما يتصدّر الصفحة المقابلة قبل الاختيار: من صفوف القائمة نفسها وحدها، ولا رقمٌ من غيرها.
   العرض فقط (106-duo-book.css)؛ كل سطرٍ يفتح تفاصيل موعده كما يفتحها صفُّ القائمة. */
import { AlertTriangle, BookOpen, ChevronLeft, Clock3 } from "lucide-react";

export type DuoBookRow = { id: number; title: string; meta: string; time: string };

export default function DuoBookEmpty({ total, now, clashes, dayLoad, onOpen }: {
  total: string;
  now: { running: boolean; row: DuoBookRow } | null;
  clashes: { count: string; rows: DuoBookRow[] };
  dayLoad: Array<{ key: string; label: string; count: number }>;
  onOpen: (id: number) => void;
}) {
  const peak = Math.max(1, ...dayLoad.map(day => day.count));
  const line = (row: DuoBookRow) => (
    <button key={row.id} type="button" className="duo-book-line" data-guide-ignore="يعرض تفاصيل الموعد في الصفحة المقابلة؛ قراءة فقط" onClick={() => onOpen(row.id)}>
      <span><strong>{row.title}</strong><small>{row.meta}</small></span>
      <bdi dir="ltr">{row.time}</bdi>
      <ChevronLeft aria-hidden="true" />
    </button>
  );
  return (
    <aside className="duo-book-empty no-print" aria-label="ملخص المواعيد المعروضة">
      <header>
        <span aria-hidden="true"><BookOpen /></span>
        <div>
          <h2>اختر موعداً</h2>
          <p>تُقرأ تفاصيله هنا، وتبقى القائمة أمامك · {total}</p>
        </div>
      </header>
      {now ? (
        <section data-kind="now">
          <h3><Clock3 aria-hidden="true" />{now.running ? "جارية الآن" : "التالية"}</h3>
          {line(now.row)}
        </section>
      ) : null}
      {clashes.rows.length ? (
        <section data-kind="clash">
          <h3><AlertTriangle aria-hidden="true" />{clashes.count}</h3>
          {clashes.rows.map(line)}
        </section>
      ) : null}
      {dayLoad.some(day => day.count) ? (
        <section data-kind="days">
          <h3>توزيعها على الأيام</h3>
          <div className="duo-book-days">
            {dayLoad.map(day => (
              <div key={day.key}>
                <b className="num">{day.count.toLocaleString("ar-KW-u-nu-latn")}</b>
                <i style={{ blockSize: `${Math.round((day.count / peak) * 56) + 4}px` }} aria-hidden="true" />
                <small>{day.label}</small>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </aside>
  );
}
