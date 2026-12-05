// 祝福交換：每人每天寄出 1 封祝福、收到 1 封別人的祝福（匿名）
// GET ?vid=…        讀自己今天寄的、收到的，以及「我的祝福被幾人收到、幾個謝謝」
// POST {vid, action:'send', body}   寄信，同時抽一封給自己
// POST {vid, action:'thank'}        對今天收到的那封說謝謝
import { json, store, twToday, badReason } from './_db.js';
import { SEEDS } from './_seeds.js';

const okVid = v => /^[a-z0-9]{16}$/.test(v || '');
const clean = v => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 100) : '');

async function state(s, vid, day) {
  const [mine, rc, stats] = await Promise.all([s.myLetter(vid, day), s.myReceipt(vid, day), s.letterStats(vid)]);
  let received = null;
  if (rc) {
    const body = rc.letter_id ? (rc.letter && rc.letter.body) : SEEDS[rc.seed_idx % SEEDS.length];
    received = { body: body || SEEDS[0], thanked: !!rc.thanked };
  }
  return {
    day,
    sent: mine ? mine.body : null,
    received,
    reached: stats.reduce((a, r) => a + (r.sent_count || 0), 0),   // 我的祝福被幾位朋友收到
    thanks: stats.reduce((a, r) => a + (r.thanks || 0), 0),         // 收到幾個謝謝
    letters: stats.length,
  };
}

// 抽一封：最近 7 天、不是自己寫的、沒收過的；優先抽還沒被人收到過的
async function draw(s, vid, day) {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [cands, got] = await Promise.all([s.candidates(vid, since), s.receivedIds(vid)]);
  const pool = cands.filter(c => !got.includes(c.id));
  if (pool.length) {
    const least = pool[0].sent_count;
    const top = pool.filter(c => c.sent_count === least);
    const pick = top[Math.floor(Math.random() * top.length)];
    await s.addReceipt(vid, day, pick, null);
  } else {
    await s.addReceipt(vid, day, null, Math.floor(Math.random() * SEEDS.length));
  }
}

export async function GET(request) {
  const vid = new URL(request.url).searchParams.get('vid');
  if (!okVid(vid)) return json({ error: 'bad' }, 400);
  try { return json(await state(store(), vid, twToday())); }
  catch (e) { console.error(e); return json({ error: '暫時讀不到信箱' }, 500); }
}

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  if (!b || !okVid(b.vid)) return json({ ok: false }, 400);
  const s = store(), day = twToday();
  try {
    if (b.action === 'send') {
      const text = clean(b.body);
      if (!text) return json({ ok: false, reason: '先寫一句祝福喔' });
      const bad = badReason(text);
      if (bad) return json({ ok: false, reason: bad });
      if (await s.isBanned(b.vid)) return json({ ok: false, reason: '暫時無法寄信' });
      if (await s.myLetter(b.vid, day)) return json({ ok: false, reason: '今天已經寄過了，明天再來 ✨', ...(await state(s, b.vid, day)) });
      try { await s.addLetter(b.vid, day, text); }
      catch (e) { if (!/duplicate|23505/.test(String(e))) throw e; }
      if (!(await s.myReceipt(b.vid, day))) {
        try { await draw(s, b.vid, day); } catch (e) { if (!/duplicate|23505/.test(String(e))) throw e; }
      }
      return json({ ok: true, ...(await state(s, b.vid, day)) });
    }
    if (b.action === 'thank') {
      await s.thank(b.vid, day);
      return json({ ok: true, ...(await state(s, b.vid, day)) });
    }
    return json({ ok: false }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, reason: '信箱暫時忙碌，請稍後再試' }, 500);
  }
}
