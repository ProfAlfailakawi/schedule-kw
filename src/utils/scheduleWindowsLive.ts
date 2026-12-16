import { useEffect } from 'react';

type Row = { status?: string; round?: number; pendingAdditions?: number; extensionRequest?: unknown;
  updatedAt?: string; deadline?: { effective?: string } };
type Card = { key: string; title: string; detail: string; priority: number; rank: number; expiresAt: number };
const maker = ['committeeChair', 'standard'];
const registrar = ['registrarHead', 'collegeRegistrar', 'registrarStaff'];
const leader = ['registrarDean', 'dean', 'viceDean'];
const eligible = (role: string) => [...maker, 'departmentHead', ...registrar, ...leader].includes(role);
function days(value: string | undefined, now: number) {
  const day = value?.slice(0, 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return Infinity;
  const d = Date.parse(day + 'T00:00:00+03:00');
  if (!Number.isFinite(d) || new Date(d + 10800000).toISOString().slice(0, 10) !== day) return Infinity;
  return Math.floor((d + 10800000) / 86400000) - Math.floor((now + 10800000) / 86400000);
}

/** Fixed text and counts only. The inbox's names and notes never enter the desktop bridge. */
export function windowsScheduleCard(role: string, rows: Row[], deadline: string, now: number, hidden: string[]): Card | null {
  if (!eligible(role) || !rows.length) return null;
  const cards: Card[] = [];
  const add = (key: string, title: string, detail: string, priority: number, rank: number, expiresAt = now + 5400000) =>
    cards.push({ key, title, detail, priority, rank, expiresAt });
  const stamp = (r: Row) => Date.parse(r.updatedAt || '') || 0;
  if (maker.includes(role) || role === 'departmentHead') {
    const open = rows.filter(r => ['draft', 'drafting', 'committee', 'head', 'returned'].includes(r.status || ''));
    const due = open.map(r => r.deadline?.effective || deadline).sort((a, b) => days(a, now) - days(b, now))[0];
    const left = days(due, now);
    if (left >= -3 && left <= 7) add('deadline:' + due.slice(0, 10) + ':' + (left < 0 ? 'p' : left <= 3 ? 'n' : 'f'),
      'موعد تسليم الجدول', left < 0 ? 'انتهى الموعد' : left === 0 ? 'اليوم' : 'الأيام المتبقية ' + left, left <= 3 ? 200 : 100, 3);
    const returned = rows.filter(r => r.status === 'returned').sort((a, b) => stamp(b) - stamp(a))[0];
    const moving = rows.filter(r => ['committee', 'head', 'submitted'].includes(r.status || '') && stamp(r) > 0 &&
      stamp(r) <= now + 300000 && now - stamp(r) < 21600000).sort((a, b) => Number(b.status === 'committee') - Number(a.status === 'committee'))[0];
    if (returned) add('path:returned:' + (returned.round || 0), 'أُعيد بملاحظات', 'عند اللجنة', 300, 0);
    else if (moving) add('path:' + moving.status + ':' + (moving.round || 0), 'مسار الاعتماد',
      moving.status === 'committee' ? 'عند رئيس القسم' : 'عند التسجيل', 100, 0, Math.min(now + 5400000, stamp(moving) + 21600000));
    else if (rows.every(r => r.status === 'accepted')) {
      const last = Math.max(...rows.map(stamp));
      if (last > 0 && last <= now + 300000 && now - last < 600000)
        add('path:accepted:' + Math.max(...rows.map(r => r.round || 0)), 'اعتُمد الجدول', 'اكتمل الاعتماد', 100, 0, Math.min(now + 5400000, last + 600000));
    }
  }
  if (role === 'departmentHead' || registrar.includes(role)) {
    const waiting = rows.filter(r => role === 'departmentHead' ? r.status === 'committee' || !!r.pendingAdditions : r.status === 'submitted');
    if (waiting.length) add('inbox:' + Math.max(...waiting.map(stamp)) + ':' + waiting.length,
      role === 'departmentHead' ? 'توقيع ينتظرك' : 'مراجعة تنتظرك', 'العدد ' + waiting.length, 300, 1);
    const extensions = rows.filter(r => !!r.extensionRequest);
    if (['registrarHead', 'collegeRegistrar'].includes(role) && extensions.length)
      add('extension:' + Math.max(...extensions.map(stamp)) + ':' + extensions.length, 'طلبات تمديد', 'العدد ' + extensions.length, 300, 2);
  }
  if ([...registrar, ...leader].includes(role)) {
    const left = days(deadline, now), done = rows.filter(r => ['submitted', 'accepted'].includes(r.status || '')).length;
    if (done < rows.length && left >= -3 && left <= 7) add('delivery:' + deadline.slice(0, 10),
      'تسليم الجداول', done + ' / ' + rows.length, registrar.includes(role) ? 200 : 100, 4);
  }
  return cards.filter(c => !hidden.includes(c.key) && !hidden.includes('kind:' + c.key.split(':')[0]))
    .sort((a, b) => b.priority - a.priority || a.rank - b.rank)[0] || null;
}

export function useWindowsScheduleLive(ready: boolean, userId: number, role: string, demo: boolean) {
  useEffect(() => {
    const win = window as unknown as { __scheduleWindowsShell?: boolean; chrome?: { webview?: { postMessage: (s: string) => void } } };
    const bridge = win.chrome?.webview;
    if (!win.__scheduleWindowsShell || !bridge || !ready) return;
    let active = true;
    const post = (data: unknown) => bridge.postMessage(JSON.stringify({ type: 'schedule-live-card', data }));
    const storage = 'schedule.windows.hidden.' + userId;
    const readHidden = (): string[] => { try { return JSON.parse(localStorage.getItem(storage) || '[]'); } catch { return []; } };
    const refresh = async () => {
      if (!userId || demo || !eligible(role)) { post(null); return; }
      try {
        const get = async (path: string) => {
          const r = await fetch(path, { credentials: 'include', cache: 'no-store' });
          if (!r.ok) throw new Error('unavailable');
          return r.json();
        };
        const me = await get('/api/auth/me');
        if (!me.user || me.user.SystemUserId !== userId || me.user.IsDemo || me.user.IsAdminUser ||
          me.user.IsRootAdmin || !eligible(me.role?.id)) { if (active) post(null); return; }
        const terms = await get('/api/terms') as { AdTermId: number; AdTermClosed?: boolean }[];
        const term = terms.sort((a, b) => Number(!!a.AdTermClosed) - Number(!!b.AdTermClosed) || b.AdTermId - a.AdTermId)[0];
        if (!term) { if (active) post(null); return; }
        const inbox = await get('/api/approvals/inbox?termId=' + term.AdTermId);
        const card = windowsScheduleCard(me.role.id, inbox.rows || [], inbox.termDeadline || '', Date.now(), readHidden());
        if (active) post(card);
      } catch { if (active) post(null); }
    };
    const hide = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      if (typeof key !== 'string') return;
      try { localStorage.setItem(storage, JSON.stringify([...new Set([...readHidden(), key])])); } catch {}
      void refresh();
    };
    post(null); void refresh();
    const timer = window.setInterval(refresh, 600000);
    window.addEventListener('schedule-live-hide', hide);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('schedule-live-hide', hide); post(null); };
  }, [ready, userId, role, demo]);
}
