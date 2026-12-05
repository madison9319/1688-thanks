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
  },
  async logEvent(vid, day, type) {
    await sb('gt_events', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ vid, day, type }) });
  },
  async daily(days) { return sb('rpc/gt_daily', { method: 'POST', body: JSON.stringify({ p_days: days }) }); },
};

// ---------- 本機測試用 ----------
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'local-data.json');
const readL = () => { let d; try { d = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { d = { posts: [], banned: [], seq: 0 }; } d.events = d.events || []; return d; };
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
  async ban(vid) { const d = readL(); if (!d.banned.includes(vid)) d.banned.push(vid); d.posts.forEach(x => { if (x.vid === vid) x.hidden = true; }); writeL(d); },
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
