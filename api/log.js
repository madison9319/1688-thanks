// 前台動作紀錄（給後台「使用流量」）：進站、寫卡、做圖卡、分享、存圖、複製文字、LINE 傳文字
// 只記手機代號（隨機）和動作，不記內容、不記名字
import { json, store, twToday } from './_db.js';

const TYPES = ['open', 'write', 'card', 'share', 'download', 'copy', 'linetext'];

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  if (!b || !/^[a-z0-9]{16}$/.test(b.vid || '') || !TYPES.includes(b.type)) return json({ ok: false }, 400);
  const ua = request.headers.get('user-agent') || '';
  // 機器人不記：爬蟲、無頭瀏覽器、Vercel 部署檢查（真人都是手機或一般電腦）
  const human = /Android|iPhone|iPad|Windows|Macintosh/.test(ua) && !/bot|crawl|spider|headless|lighthouse|vercel/i.test(ua);
  if (!human) return json({ ok: true, skipped: true });
  try {
    await store().logEvent(b.vid, twToday(), b.type);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
}
