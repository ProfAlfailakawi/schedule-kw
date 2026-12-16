import React, { useEffect, useState } from "react";
import { scheduleLive } from "../utils/scheduleLive";

const labels: Record<string, string> = {
  path: "مسار الاعتماد", inbox: "التوقيعات والمراجعات", extension: "طلبات التمديد",
  deadline: "موعد التسليم", delivery: "تسليم الجداول",
};

export default function ScheduleLiveSettings() {
  const plugin = scheduleLive();
  const [state, setState] = useState<{ enabled: boolean; disabled: string[]; suggestion: string } | null>(null);
  useEffect(() => {
    if (plugin) void plugin.settings().then(setState).catch(() => undefined);
  }, [plugin]);
  if (!plugin || !state) return null;
  const update = async (action: () => Promise<void>) => {
    try { await action(); setState(await plugin.settings()); await plugin.refresh(); } catch { /* Keep the last confirmed setting. */ }
  };
  return (
    <section className="notify-live-settings" aria-label="بطاقات الاعتماد الحية">
      <h3>بطاقات الاعتماد الحية</h3>
      <label><input type="checkbox" checked={state.enabled}
        onChange={e => void update(() => plugin.setEnabled({ enabled: e.target.checked }))} /> إظهار البطاقات</label>
      {state.enabled && Object.entries(labels).map(([kind, label]) => (
        <label key={kind}><input type="checkbox" checked={!state.disabled.includes(kind)}
          onChange={e => void update(() => plugin.setKind({ kind, enabled: e.target.checked }))} /> {label}</label>
      ))}
      {state.enabled && labels[state.suggestion] && <div>
        <p>أخفيت بطاقة {labels[state.suggestion]} عدة مرات. هل تريد إيقافها؟</p>
        <button type="button" data-guide-ignore="يؤكد إيقاف نوع البطاقة من إعداداتها" onClick={() => void update(async () => {
          await plugin.setKind({ kind: state.suggestion, enabled: false });
          await plugin.acknowledge({ kind: state.suggestion });
        })}>إيقاف</button>
        <button type="button" data-guide-ignore="يغلق اقتراح الإيقاف ويبقي البطاقة مفعلة" onClick={() => void update(() => plugin.acknowledge({ kind: state.suggestion }))}>الإبقاء</button>
      </div>}
    </section>
  );
}
