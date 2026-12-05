// 伺服器端共用：感恩牆資料存取
// 正式站連 Supabase（service role 金鑰只放在 Vercel 環境變數，不會送到瀏覽器）
// 本機測試 .env 設 LOCAL_STORE=1 時，資料存在 local-data.json，不碰正式資料庫
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// 台灣今天 yyyy-mm-dd
export const twToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

// ---------- Supabase ----------
async function sb(pathq, opt = {}) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('尚未設定 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${url}/rest/v1/${pathq}`, {
    ...opt,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(opt.headers || {}) },
  });
  if (!r.ok) throw new Error(`${pathq} ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const enc = encodeURIComponent;

const remote = {
  async isBanned(vid) { return (await sb(`gt_banned?select=vid&vid=eq.${enc(vid)}`)).length > 0; },
  async upsert(vid, day, kind, body) {
    await sb('gt_posts?on_conflict=vid,day,kind', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ vid, day, kind, body, updated_at: new Date().toISOString() }),
    });
  },
  async remove(vid, day, kind) { await sb(`gt_posts?vid=eq.${enc(vid)}&day=eq.${day}&kind=eq.${kind}`, { method: 'DELETE' }); },
  async list(day, { withHidden = false } = {}) {
    return sb(`gt_posts?select=id,vid,kind,body,hidden,created_at&day=eq.${day}${withHidden ? '' : '&hidden=eq.false'}&order=created_at.desc&limit=2000`);
  },
  async setHidden(id, hidden) { await sb(`gt_posts?id=eq.${Number(id)}`, { method: 'PATCH', body: JSON.stringify({ hidden }) }); },
  async ban(vid) {
    await sb('gt_banned?on_conflict=vid', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ vid }) });
    await sb(`gt_posts?vid=eq.${enc(vid)}`, { method: 'PATCH', body: JSON.stringify({ hidden: true }) });
    await sb(`gt_letters?vid=eq.${enc(vid)}`, { method: 'PATCH', body: JSON.stringify({ hidden: true }) });
  },
  // ----- 祝福交換 -----
  async myLetter(vid, day) { return (await sb(`gt_letters?select=id,body&vid=eq.${enc(vid)}&day=eq.${day}`))[0] || null; },
  async addLetter(vid, day, body) {
    return (await sb('gt_letters', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ vid, day, body }) }))[0];
  },
  async myReceipts(vid, day) {
    return sb(`gt_receipts?select=slot,letter_id,seed_idx,thanked,letter:gt_letters(body)&vid=eq.${enc(vid)}&day=eq.${day}&order=slot.asc`);
  },
  async receivedIds(vid) { return (await sb(`gt_receipts?select=letter_id&vid=eq.${enc(vid)}&letter_id=not.is.null`)).map(r => r.letter_id); },
  async candidates(vid, sinceIso) {
    return sb(`gt_letters?select=id,body,sent_count&hidden=eq.false&vid=neq.${enc(vid)}&created_at=gte.${enc(sinceIso)}&order=sent_count.asc,created_at.desc&limit=200`);
  },
  async addReceipt(vid, day, slot, letter, seedIdx) {
    await sb('gt_receipts', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ vid, day, slot, letter_id: letter ? letter.id : null, seed_idx: letter ? null : seedIdx }) });
    if (letter) await sb(`gt_letters?id=eq.${letter.id}`, { method: 'PATCH', body: JSON.stringify({ sent_count: (letter.sent_count || 0) + 1 }) });
  },
  async thank(vid, day, slot) {
    const r = (await sb(`gt_receipts?vid=eq.${enc(vid)}&day=eq.${day}&slot=eq.${Number(slot)}&thanked=eq.false`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ thanked: true }) }))[0];
    if (r && r.letter_id) {
      const l = (await sb(`gt_letters?select=thanks&id=eq.${r.letter_id}`))[0];
      if (l) await sb(`gt_letters?id=eq.${r.letter_id}`, { method: 'PATCH', body: JSON.stringify({ thanks: l.thanks + 1 }) });
    }
    return !!r;
  },
  async letterStats(vid) { return sb(`gt_letters?select=sent_count,thanks&vid=eq.${enc(vid)}`); },
  async listLetters(day) { return sb(`gt_letters?select=id,vid,body,hidden,sent_count,thanks,created_at&day=eq.${day}&order=created_at.desc&limit=2000`); },
  async setLetterHidden(id, hidden) { await sb(`gt_letters?id=eq.${Number(id)}`, { method: 'PATCH', body: JSON.stringify({ hidden }) }); },
  async logEvent(vid, day, type) {
    await sb('gt_events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ vid, day, type }) });
  },
  async daily(days) { return sb('rpc/gt_daily', { method: 'POST', body: JSON.stringify({ p_days: days }) }); },
};

// ---------- 本機測試用 ----------
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'local-data.json');
const readL = () => { let d; try { d = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { d = { posts: [], banned: [], seq: 0 }; } d.events = d.events || []; d.letters = d.letters || []; d.receipts = d.receipts || []; return d; };
const writeL = d => fs.writeFileSync(FILE, JSON.stringify(d, null, 1));
const local = {
  async isBanned(vid) { return readL().banned.includes(vid); },
  async upsert(vid, day, kind, body) {
    const d = readL(), now = new Date().toISOString();
    const p = d.posts.find(x => x.vid === vid && x.day === day && x.kind === kind);
    if (p) { p.body = body; p.updated_at = now; }
    else d.posts.push({ id: ++d.seq, vid, day, kind, body, hidden: false, created_at: now, updated_at: now });
    writeL(d);
  },
  async remove(vid, day, kind) { const d = readL(); d.posts = d.posts.filter(x => !(x.vid === vid && x.day === day && x.kind === kind)); writeL(d); },
  async list(day, { withHidden = false } = {}) {
    return readL().posts.filter(x => x.day === day && (withHidden || !x.hidden)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async setHidden(id, hidden) { const d = readL(); const p = d.posts.find(x => x.id === Number(id)); if (p) p.hidden = hidden; writeL(d); },
  async ban(vid) { const d = readL(); if (!d.banned.includes(vid)) d.banned.push(vid); [...d.posts, ...d.letters].forEach(x => { if (x.vid === vid) x.hidden = true; }); writeL(d); },
  async myLetter(vid, day) { return readL().letters.find(x => x.vid === vid && x.day === day) || null; },
  async addLetter(vid, day, body) {
    const d = readL();
    if (d.letters.some(x => x.vid === vid && x.day === day)) throw new Error('duplicate key');
    const l = { id: ++d.seq, vid, day, body, hidden: false, sent_count: 0, thanks: 0, created_at: new Date().toISOString() };
    d.letters.push(l); writeL(d); return l;
  },
  async myReceipts(vid, day) {
    const d = readL();
    return d.receipts.filter(x => x.vid === vid && x.day === day).sort((a, b) => a.slot - b.slot).map(r => {
      const l = d.letters.find(x => x.id === r.letter_id);
      return { ...r, letter: l ? { body: l.body } : null };
    });
  },
  async receivedIds(vid) { return readL().receipts.filter(x => x.vid === vid && x.letter_id).map(x => x.letter_id); },
  async candidates(vid, sinceIso) {
    return readL().letters.filter(x => !x.hidden && x.vid !== vid && x.created_at >= sinceIso)
      .sort((a, b) => a.sent_count - b.sent_count || b.created_at.localeCompare(a.created_at)).slice(0, 200);
  },
  async addReceipt(vid, day, slot, letter, seedIdx) {
    const d = readL();
    if (d.receipts.some(x => x.vid === vid && x.day === day && x.slot === slot)) throw new Error('duplicate key');
    d.receipts.push({ vid, day, slot, letter_id: letter ? letter.id : null, seed_idx: letter ? null : seedIdx, thanked: false });
    if (letter) { const l = d.letters.find(x => x.id === letter.id); if (l) l.sent_count++; }
    writeL(d);
  },
  async thank(vid, day, slot) {
    const d = readL(), r = d.receipts.find(x => x.vid === vid && x.day === day && x.slot === Number(slot) && !x.thanked);
    if (!r) return false;
    r.thanked = true;
    const l = d.letters.find(x => x.id === r.letter_id); if (l) l.thanks++;
    writeL(d); return true;
  },
  async letterStats(vid) { return readL().letters.filter(x => x.vid === vid); },
  async listLetters(day) { return readL().letters.filter(x => x.day === day).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
  async setLetterHidden(id, hidden) { const d = readL(); const l = d.letters.find(x => x.id === Number(id)); if (l) l.hidden = hidden; writeL(d); },
  async logEvent(vid, day, type) { const d = readL(); d.events.push({ vid, day, type }); writeL(d); },
  // 跟 SQL 的 gt_daily 算法一樣
  async daily(days) {
    const from = new Date(Date.parse(twToday()) - days * 864e5).toISOString().slice(0, 10);
    const by = {};
    for (const e of readL().events) {
      if (e.day <= from) continue;
      const r = by[e.day] ||= { day: e.day, v: new Set(), w: new Set(), opens: 0, cards: 0, shares: 0, downloads: 0, copies: 0, linetexts: 0 };
      if (e.type === 'open') { r.v.add(e.vid); r.opens++; }
      if (e.type === 'write') r.w.add(e.vid);
      const k = { card: 'cards', share: 'shares', download: 'downloads', copy: 'copies', linetext: 'linetexts' }[e.type];
      if (k) r[k]++;
    }
    return Object.values(by).sort((a, b) => b.day.localeCompare(a.day))
      .map(({ v, w, ...r }) => ({ ...r, visitors: v.size, writers: w.size }));
  },
};

export const store = () => (process.env.LOCAL_STORE === '1' ? local : remote);

// ---------- 不適合公開的內容 ----------
const BAD = [
  '幹你', '幹妳', '幹他', '幹她', '幹恁', '幹林', '幹拎', '操你', '操妳', '操他', '肏', '靠北', '靠杯', '靠腰', '機掰', '雞掰', '機歪', '雞歪', '老機',
  '白痴', '白癡', '智障', '腦殘', '去死', '死全家', '他媽', '他馬', '你媽的', '妳媽的', '媽的', '婊', '賤人', '賤貨', '屌', '王八', '混蛋', '廢物', '垃圾人',
  '人渣', '畜生', '狗娘', '雜種', '屁眼', '做愛', '打炮', '約炮', '色情', '裸聊', '援交', '賭博', '博弈', '娛樂城', '百家樂', '六合彩', '老虎機',
  '飆股', '投資群', '帶單', '保證獲利', '穩賺', '加賴', '加line', '加 line', '私訊我', '貸款', '代辦',
];
export function badReason(text) {
  const t = text.toLowerCase().replace(/\s+/g, ' ');
  if (/https?:|www\.|\.com|\.net|\.tw\b|line\.me|@\w{3,}/i.test(t)) return '不能放網址或帳號';
  if (/\d{7,}/.test(t.replace(/[-\s]/g, ''))) return '不能放電話號碼';
  if (BAD.some(w => t.includes(w))) return '內容不適合公開';
  return '';
}
