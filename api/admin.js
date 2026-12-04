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
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q.get('day') || '') ? q.get('day') : twToday();
  try {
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
