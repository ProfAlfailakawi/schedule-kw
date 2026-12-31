/**
 * «نزل أحدهما وبقي الآخر»: قطعتان تكتملان. النازلُ قطعةٌ ملوّنة ببروزها، والمنسيُّ مكانُه إطارٌ متقطّع ينتظرها.
 * الوقتُ يفتح «موعد» معبّأً بما لا يتعارض مع قرينه؛ لا يحفظ شيئاً. الحساب في src/utils/forgottenPairs.ts.
 */
import React from "react";
import { BellOff, Check, Link2, LockOpen } from "lucide-react";
import { AR, countOf } from "../utils/arabicCount";
import type { ForgottenCourse } from "../utils/forgottenPairs";
import type { AdviceSlot } from "../utils/sectionAdvice";
import { SlotChip, namesLine, type NewSectionSeed } from "./SectionAdvice";
import { SeatDots } from "./SeatRoom";
import "./forgotten-pairs.css";

const SEATS = 10;

export default function ForgottenPairs({ items, slots, onNew, onIgnore }: {
  items: readonly ForgottenCourse[];
  slots: ReadonlyMap<number, AdviceSlot>;
  onNew?: (seed: NewSectionSeed) => void;
  onIgnore?: (key: string) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="fp" aria-label="مقرراتٌ لم تُنزَّل وما يُؤخذ معها في الجدول">
      <h4>{items.length === 1 ? "نزل أحدهما وبقي الآخر" : <>نزل أحدهما وبقي الآخر <b>{items.length}</b></>}</h4>
      <ul>
        {items.map((item, index) => {
          const sections = item.peers.reduce((sum, peer) => sum + peer.sections, 0);
          return (
            <li key={item.key} style={{ "--fp-turn": index } as React.CSSProperties}>
              <div className="fp-pair">
                <div className="fp-piece is-in">
                  <SeatDots filled={SEATS} seats={SEATS} />
                  <b>{namesLine(item.peers.map(peer => peer.name))}</b>
                  <small><Check aria-hidden="true" />{countOf(sections, AR.section)}</small>
                  <i className="fp-knob" aria-hidden="true"><Link2 /></i>
                </div>
                <div className="fp-piece is-out">
                  <SeatDots filled={0} seats={SEATS} />
                  <b>{item.name}</b>
                  <small>لم يُنزَّل</small>
                </div>
              </div>
              <div className="fp-foot">
                <p><LockOpen aria-hidden="true" /><span>{item.peers.length === 1 ? "يُفتح بهما" : "يُفتح بها"} <b>{namesLine(item.opens)}</b></span></p>
                {onIgnore ? <button type="button" className="fp-mute" onClick={() => onIgnore(item.key)} title="تجاهل" aria-label={`تجاهل: ${item.name}`} data-guide-ignore="يخفي هذا التنبيه من الشاشة والشارة على هذا الجهاز؛ لا يغيّر الجدول"><BellOff aria-hidden="true" /></button> : null}
                {onNew ? <SlotChip item={item} slot={slots.get(item.courseId) || null} onNew={onNew} /> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
