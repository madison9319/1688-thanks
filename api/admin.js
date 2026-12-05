// 感恩牆管理：要帶密碼（Vercel 環境變數 ADMIN_PASSWORD）
import { timingSafeEqual } from 'node:crypto';
import { json, store, twToday } from './_db.js';

function okPassword(given) {
  const real = process.env.ADMIN_PASSWORD || '';
  if (!real || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}
const deny = async () => { await new Promise(r => setTimeout(r, 800)); return json({ error: '密碼錯誤' }, 401); }; // 拖慢亂猜密碼

export async function GET(request) {
  if (!okPassword(request.headers.get('x-admin-password'))) return deny();
  const q = new URL(request.url).searchParams;
  if (q.get('view') === 'stats') {
    try {
      // 最近 30 天，沒有紀錄的日子補 0
      const rows = await store().daily(30);
      const by = Object.fromEntries(rows.map(r => [String(r.day).slice(0, 10), r]));
      const t = Date.parse(twToday());
      const days = Array.from({ length: 30 }, (_, i) => {
        const d = new Date(t - i * 864e5).toISOString().slice(0, 10);
        const r = by[d] || {};
        const n = k => Number(r[k]) || 0;
        return { day: d, visitors: n('visitors'), opens: n('opens'), writers: n('writers'), cards: n('cards'), shares: n('shares'), downloads: n('downloads'), copies: n('copies'), linetexts: n('linetexts') };
      });
      return json({ today: twToday(), days });
    } catch (e) {
      console.error(e);
      return json({ error: '讀取失敗' }, 500);
    }
  }
  const day =/^\d{4}-\d{2}-\d{2}$/.test(q.get('day') || '') ? q.get('day') : twToday();
  try {
    if (q.get('view') === 'letters') {
      const rows = await store().listLetters(day);
      return json({ day, today: twToday(), rows: rows.map(r => ({ id: r.id, who: r.vid.slice(0, 6), body: r.body, hidden: r.hidden, sent: r.sent_count, thanks: r.thanks, at: r.created_at })) });
    }
    const rows = await store().list(day, { withHidden: true });
    // 手機代號只給後台看前 6 碼，方便認出同一個人
    return json({ day, today: twToday(), rows: rows.map(r => ({ id: r.id, who: r.vid.slice(0, 6), kind: r.kind, body: r.body, hidden: r.hidden, at: r.created_at })) });
  } catch (e) {
    console.error(e);
    return json({ error: '讀取失敗' }, 500);
  }
}

export async function POST(request) {
  if (!okPassword(request.headers.get('x-admin-password'))) return deny();
  let b;
  try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  try {
    const s = store();
    if (b.action === 'hide' || b.action === 'show') { await s.setHidden(b.id, b.action === 'hide'); return json({ ok: true }); }
    if (b.action === 'lhide' || b.action === 'lshow') { await s.setLetterHidden(b.id, b.action === 'lhide'); return json({ ok: true }); }
    if (b.action === 'lban') {
      const row = (await s.listLetters(b.day || twToday())).find(r => r.id === Number(b.id));
      if (!row) return json({ ok: false }, 404);
      await s.ban(row.vid);
      return json({ ok: true });
    }
    if (b.action === 'ban') {
      const rows = await s.list(b.day || twToday(), { withHidden: true });
      const row = rows.find(r => r.id === Number(b.id));
      if (!row) return json({ ok: false }, 404);
      await s.ban(row.vid);
      return json({ ok: true });
    }
    return json({ ok: false }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
}
