// 今天大家的感恩牆
// GET：讀今天的感恩、祝福（不顯示名字，也不回傳手機代號）
// POST：把自己選的那一則放上牆（每人每天感恩、祝福、懺悔、發願各 1 則；傳 null 代表撤下）
import { json, store, twToday, badReason } from './_db.js';

const BASE = 20, MAX = 30; // 平常顯示 20 則；當天超過 20 位朋友寫，就顯示 30 則

export async function GET() {
  try {
    const rows = await store().list(twToday());
    const people = new Set(rows.map(r => r.vid)).size;
    const limit = people > BASE ? MAX : BASE;
    const pick = kind => rows.filter(r => r.kind === kind).slice(0, limit).map(r => ({ body: r.body, at: r.created_at }));
    return new Response(JSON.stringify({ day: twToday(), people, thanks: pick('thanks'), bless: pick('bless'), repent: pick('repent'), vow: pick('vow') }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=15' },
    });
  } catch (e) {
    console.error(e);
    return json({ error: '暫時讀不到感恩牆' }, 500);
  }
}

const clean = v => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60) : '');

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  if (!b || !/^[a-z0-9]{16}$/.test(b.vid || '')) return json({ ok: false }, 400);
  const day = twToday();
  // 只收「今天」的卡片（手機時間跟台灣差一天的不收）
  if (b.day && b.day !== day) return json({ ok: false, reason: '只有今天的卡片會放上感恩牆' });
  try {
    const s = store();
    if (await s.isBanned(b.vid)) return json({ ok: false, reason: '' });
    const result = {};
    for (const kind of ['thanks', 'bless', 'repent', 'vow']) {
      if (!(kind in b)) continue;
      const text = clean(b[kind]);
      if (!text) { await s.remove(b.vid, day, kind); result[kind] = 'removed'; continue; }
      const bad = badReason(text);
      if (bad) { await s.remove(b.vid, day, kind); result[kind] = 'rejected'; result.reason = bad; continue; }
      await s.upsert(b.vid, day, kind, text);
      result[kind] = 'ok';
    }
    return json({ ok: true, ...result });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
}
