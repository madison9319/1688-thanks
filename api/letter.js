// 祝福交換：每人每天寄出 1 封祝福、收到 3 封別人的祝福（匿名）
// GET ?vid=…        讀自己今天寄的、收到的 3 封，以及「我的祝福被幾人收到、幾個謝謝」
// POST {vid, action:'send', body}        寄信，同時抽 3 封給自己
// POST {vid, action:'thank', slot}       對收到的第幾封說謝謝
import { json, store, twToday, badReason } from './_db.js';
import { SEEDS } from './_seeds.js';

const PER_DAY = 3; // 每天收到幾封
const okVid = v => /^[a-z0-9]{16}$/.test(v || '');
const clean = v => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 100) : '');
const dup = e => /duplicate|23505/.test(String(e));

async function state(s, vid, day) {
  const [mine, rcs, stats] = await Promise.all([s.myLetter(vid, day), s.myReceipts(vid, day), s.letterStats(vid)]);
  return {
    day,
    sent: mine ? mine.body : null,
    received: rcs.map(rc => ({
      slot: rc.slot || 0,
      body: (rc.letter_id ? rc.letter && rc.letter.body : SEEDS[rc.seed_idx % SEEDS.length]) || SEEDS[0],
      thanked: !!rc.thanked,
    })),
    reached: stats.reduce((a, r) => a + (r.sent_count || 0), 0),   // 我的祝福被幾位朋友收到
    thanks: stats.reduce((a, r) => a + (r.thanks || 0), 0),         // 收到幾個謝謝
    letters: stats.length,
  };
}

// 補滿今天的 3 封：最近 7 天、不是自己寫的、沒收過的；優先抽還沒被人收到過的；不夠就用底信
async function fill(s, vid, day) {
  const have = await s.myReceipts(vid, day);
  const used = new Set(have.map(r => r.slot || 0));
  const slots = Array.from({ length: PER_DAY }, (_, i) => i).filter(i => !used.has(i));
  if (!slots.length) return;
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [cands, got] = await Promise.all([s.candidates(vid, since), s.receivedIds(vid)]);
  const pool = cands.filter(c => !got.includes(c.id));
  // 依「被收到次數」由少到多，同樣次數的打散
  pool.sort((a, b) => a.sent_count - b.sent_count || Math.random() - 0.5);
  const usedSeeds = new Set(have.filter(r => !r.letter_id).map(r => r.seed_idx));
  for (const slot of slots) {
    const pick = pool.shift();
    let seed = null;
    if (!pick) {
      const free = SEEDS.map((_, i) => i).filter(i => !usedSeeds.has(i));
      seed = free[Math.floor(Math.random() * free.length)] ?? 0;
      usedSeeds.add(seed);
    }
    try { await s.addReceipt(vid, day, slot, pick || null, seed); } catch (e) { if (!dup(e)) throw e; }
  }
}

export async function GET(request) {
  const vid = new URL(request.url).searchParams.get('vid');
  if (!okVid(vid)) return json({ error: 'bad' }, 400);
  const s = store(), day = twToday();
  try {
    // 今天已寄信、但之前只收到 1 封的，補滿 3 封
    if (await s.myLetter(vid, day)) await fill(s, vid, day);
    return json(await state(s, vid, day));
  } catch (e) { console.error(e); return json({ error: '暫時讀不到信箱' }, 500); }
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
      if (await s.myLetter(b.vid, day)) {
        await fill(s, b.vid, day);
        return json({ ok: false, reason: '今天已經寄過了，明天再來 ✨', ...(await state(s, b.vid, day)) });
      }
      try { await s.addLetter(b.vid, day, text); } catch (e) { if (!dup(e)) throw e; }
      await fill(s, b.vid, day);
      return json({ ok: true, ...(await state(s, b.vid, day)) });
    }
    if (b.action === 'thank') {
      await s.thank(b.vid, day, Number(b.slot) || 0);
      return json({ ok: true, ...(await state(s, b.vid, day)) });
    }
    return json({ ok: false }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, reason: '信箱暫時忙碌，請稍後再試' }, 500);
  }
}
