/**
 * سطرُ «ميزان المقرر» داخل «موعد»: الشعبةُ ومقررها في آخر كشف تسجيل رُفع على هذا الجهاز
 * (src/components/EnrollmentScale.tsx). يغيب إن لم يُرفع كشف أو لم يكن المقرر فيه. قراءةٌ وحدها.
 */
import React, { useMemo } from "react";
import { UsersRound } from "lucide-react";
import { readEnrollment, sectionInReport, FILLING_SHARE } from "../utils/enrollmentReport";
import "./enrollment-scale.css";

export default function EnrollmentLine({ sectionId, termId, courseCode, sectionCode }: { sectionId?: number; termId?: number; courseCode?: string; sectionCode?: string }) {
  const hit = useMemo(() => {
    if (!sectionId || !termId || !courseCode || typeof window === "undefined") return null;
    return sectionInReport(readEnrollment(window.localStorage, sectionId, termId), courseCode, sectionCode || "");
  }, [sectionId, termId, courseCode, sectionCode]);
  if (!hit) return null;
  const seats = hit.course.reduce((s, r) => s + (r.capacity || 0), 0);
  const enrolled = hit.course.reduce((s, r) => s + (r.enrolled || 0), 0);
  const full = hit.course.filter(r => r.capacity && (r.enrolled || 0) >= r.capacity).length;
  const row = hit.row;
  const share = row?.capacity ? (row.enrolled || 0) / row.capacity : seats ? enrolled / seats : 0;
  const tone = share >= 1 ? "is-full" : share >= FILLING_SHARE ? "is-filling" : "";
  const pct = (value: number) => `${Math.min(100, (value / Math.max(1, seats)) * 100)}%`;
  return (
    <div className={`es-line ${tone}`} role="status" aria-label="من آخر كشف تسجيل">
      <UsersRound aria-hidden="true" />
      {row ? <span>الشعبة <bdi dir="ltr">{row.enrolled ?? 0}/{row.capacity ?? "—"}</bdi></span> : null}
      <span className="es-bar" aria-hidden="true"><i className="es-seats" style={{ inlineSize: "100%" }} /><i className="es-fill" style={{ inlineSize: pct(enrolled) }} /></span>
      <span>المقرر <bdi dir="ltr">{enrolled}/{seats}</bdi>{full ? ` · ${full} من ${hit.course.length} ممتلئة` : ""}</span>
    </div>
  );
}
