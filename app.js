// 每日感恩祝福卡：資料全部存在使用者自己的瀏覽器（localStorage），不上傳任何地方
(() => {
  const $ = s => document.querySelector(s);
  const KEY = 'gb_entries', PKEY = 'gb_profile';
  const N = 5;
  // 四個區：感恩 5 件、祝福 5 件、懺悔 3 件、發願 3 件（發願底下另有「行動方案」，只存手機）
  const KINDS = [['thanks', '感恩', 5], ['bless', '祝福', 5], ['repent', '懺悔', 3], ['vow', '發願', 3]];
  const LEN = { thanks: 5, bless: 5, repent: 3, vow: 3 };
  const STAR = { thanks: 'starT', bless: 'starB', repent: 'starR', vow: 'starV' };
  const WEEK = ['Sun.', 'Mon.', 'Tue.', 'Wed.', 'Thu.', 'Fri.', 'Sat.'];
  const SITE_URL = 'https://1688-thanks.vercel.app';
  const KEYCAP =['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('手機空間不足，存不進去'); } };

  const pad = n => String(n).padStart(2, '0');
  const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => dateStr();

  let entries = load(KEY, {});
  const profile = Object.assign({ name: '', suffix: '的能量調頻事件簿', mascot: 'stone', theme: 'dot', font: 'kai' }, load(PKEY, {}));

  // 節日自動裝飾：12 月聖誕帽、1～2 月新年福
  const defaultDeco = s => { const m = parseDate(s).getMonth() + 1; return m === 12 ? 'santa' : (m <= 2 ? 'fu' : 'none'); };
  const blank = s => ({
    name: profile.name, suffix: profile.suffix, mascot: profile.mascot, deco: profile.mascot === 'photo' ? 'none' : defaultDeco(s),
    theme: profile.theme, weather: 'sun', font: profile.font,
    thanks: Array(5).fill(''), bless: Array(5).fill(''), repent: Array(3).fill(''), vow: Array(3).fill(''), plan: '',
  });
  const fix = (arr, n) => Array.from({ length: n }, (_, i) => (arr && arr[i]) || '');
  const getEntry = s => {
    const e = Object.assign(blank(s), entries[s] || {});
    KINDS.forEach(([k, , n]) => { e[k] = fix(e[k], n); });
    return e;
  };
  const hasContent = e => !!e && (KINDS.some(([k]) => (e[k] || []).some(t => t && t.trim())) || !!(e.plan || '').trim());

  let cur = today();
  let E = getEntry(cur);

  function commit() {
    if (hasContent(E)) { E.updated = Date.now(); entries[cur] = E; } else delete entries[cur];
    store(KEY, entries);
    schedulePreview();
    schedulePublish();
    // 今天第一次寫內容，記一次「寫卡」
    if (cur === today() && hasContent(E) && localStorage.getItem('gb_ev_write') !== cur) {
      try { localStorage.setItem('gb_ev_write', cur); } catch {}
      track('write');
    }
  }

  // ---------- 感恩牆（匿名，每人每天感恩、祝福、懺悔各 1 則）----------
  const vid = (() => {
    let v = localStorage.getItem('gb_vid');
    if (!/^[a-z0-9]{16}$/.test(v || '')) {
      const a = new Uint8Array(16); crypto.getRandomValues(a);
      v = Array.from(a, n => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join('');
      try { localStorage.setItem('gb_vid', v); } catch {}
    }
    return v;
  })();
  // 後台「使用流量」：只送手機代號和動作名稱，不送內容
  function track(type) {
    try { fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vid, type }), keepalive: true }).catch(() => {}); } catch {}
  }
  if (profile.share === undefined) profile.share = true; // 預設公開，可以取消
  const starOf = kind => E[STAR[kind]] || 0;
  // 選的那則是空的，就用第一則有寫的
  const pickOf = kind => {
    const arr = E[kind].map(s => (s || '').trim());
    return arr[starOf(kind)] || arr.find(Boolean) || '';
  };
  function renderShare() {
    const isToday = cur === today();
    $('#shareBox').hidden = !isToday;
    $('#shareWall').checked = !!profile.share;
    document.querySelectorAll('.star').forEach(b => {
      b.hidden = !isToday || !profile.share;
      const arr = E[b.dataset.star].map(s => (s || '').trim());
      const eff = arr[starOf(b.dataset.star)] ? starOf(b.dataset.star) : arr.findIndex(Boolean);
      b.classList.toggle('on', +b.dataset.i === eff);
    });
  }
  function wallMsg(text, warn) { const el = $('#wallStatus'); el.textContent = text; el.classList.toggle('warn', !!warn); }

  let pubT = 0;
  function schedulePublish(now) {
    clearTimeout(pubT);
    if (cur !== today()) return;
    pubT = setTimeout(publish, now ? 0 : 2000);
  }
  async function publish() {
    if (cur !== today()) return;
    const body = { vid, day: today() };
    KINDS.forEach(([k]) => { body[k] = profile.share ? pickOf(k) : ''; });
    const sig = JSON.stringify(body);
    const last = load('gb_wall_sent', {});
    if (last.sig === sig) { if (profile.share && KINDS.some(([k]) => body[k])) wallMsg(last.msg || '✓ 已放上今天的感恩牆'); return; }
    try {
      const r = await fetch('/api/wall', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: sig });
      const d = await r.json();
      if (!r.ok) throw 0;
      let msg = '', warn = false;
      if (d.reason) { msg = `有一則沒有放上感恩牆：${d.reason}`; warn = true; }
      else if (!profile.share) msg = '不放上感恩牆，只存在這支手機';
      else if (KINDS.some(([k]) => d[k] === 'ok')) msg = '✓ 已放上今天的感恩牆（匿名）';
      wallMsg(msg, warn);
      if (d.ok) store('gb_wall_sent', { sig, msg });
    } catch { wallMsg('網路不穩，等一下會再試著放上感恩牆', true); }
  }
  $('#shareWall').addEventListener('change', ev => {
    profile.share = ev.target.checked; store(PKEY, profile);
    renderShare(); schedulePublish(true);
  });

  const ago = iso => {
    const m = Math.floor((Date.now() - new Date(iso)) / 60000);
    return m < 1 ? '剛剛' : m < 60 ? `${m} 分鐘前` : `${Math.floor(m / 60)} 小時前`;
  };
  async function loadWall() {
    $('#wallInfo').textContent = '讀取中……';
    try {
      const r = await fetch('/api/wall');
      const d = await r.json();
      if (!r.ok) throw 0;
      $('#wallInfo').textContent = d.people
        ? `今天已經有 ${d.people} 位朋友一起寫，顯示最新的 ${Math.max(...KINDS.map(([k]) => (d[k] || []).length))} 則（不顯示名字）`
        : '今天還沒有人放上感恩牆，寫下你的第一則吧！';
      for (const [kind, id] of [['thanks', '#wallThanks'], ['bless', '#wallBless'], ['repent', '#wallRepent'], ['vow', '#wallVow']]) {
        const ul = $(id); ul.innerHTML = '';
        d[kind] = d[kind] || [];
        if (!d[kind].length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = '還沒有'; ul.appendChild(li); continue; }
        d[kind].forEach(p => {
          const li = document.createElement('li');
          const s = document.createElement('span'); s.textContent = p.body;
          const t = document.createElement('small'); t.textContent = ago(p.at);
          li.append(s, t); ul.appendChild(li);
        });
      }
    } catch { $('#wallInfo').textContent = '暫時讀不到感恩牆，請稍後按「重新整理」'; }
  }
  $('#wallRefresh').addEventListener('click', loadWall);

  // ---------- 祝福交換 ----------
  let LX = null;
  function renderLetter(d) {
    LX = d;
    const sent = !!d.sent;
    $('#lxWrite').hidden = sent;
    $('#lxFly').hidden = true;
    $('#lxGot').hidden = !sent;
    if (sent) {
      $('#lxMine').textContent = `今天你寄出的祝福：「${d.sent}」　明天可以再交換一次 ✨`;
      renderEnvelopes();
    }
    $('#lxStats').hidden = !d.letters;
    if (d.letters) $('#lxStats').textContent = `你寄出的 ${d.letters} 封祝福，已經送到 ${d.reached} 位朋友手上，收到 ${d.thanks} 個謝謝 ❤️`;
  }
  async function loadLetter() {
    try {
      const r = await fetch('/api/letter?vid=' + vid);
      const d = await r.json();
      if (r.ok) renderLetter(d);
    } catch {}
  }
  $('#lxText').addEventListener('input', () => { $('#lxCount').textContent = `${$('#lxText').value.length} / 100`; });
  $('#lxIdea').addEventListener('click', () => {
    const pool = PHRASES.letter || PHRASES.bless;
    $('#lxText').value = pool[Math.floor(Math.random() * pool.length)];
    $('#lxText').dispatchEvent(new Event('input'));
  });
  $('#lxSend').addEventListener('click', async () => {
    const body = $('#lxText').value.trim();
    if (!body) return toast('先寫一句祝福喔');
    $('#lxWrite').hidden = true; $('#lxFly').hidden = false;
    const wait = new Promise(r => setTimeout(r, 1400)); // 讓信封飛完
    try {
      const r = await fetch('/api/letter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vid, action: 'send', body }) });
      const d = await r.json();
      await wait;
      if (d.sent) { $('#lxText').value = ''; renderLetter(d); if (d.reason) toast(d.reason); }
      else { $('#lxFly').hidden = true; $('#lxWrite').hidden = false; toast(d.reason || '寄信失敗，請稍後再試'); }
    } catch {
      await wait; $('#lxFly').hidden = true; $('#lxWrite').hidden = false; toast('網路不穩，請稍後再試');
    }
  });
  // 拆過哪幾封（存在手機）
  const openedSlots = () => { const o = load('gb_lx_open', {}); return LX && o.day === LX.day && Array.isArray(o.slots) ? o.slots : []; };
  function renderEnvelopes() {
    const rec = (LX && LX.received) || [];
    const opened = openedSlots();
    $('#lxEnvs').innerHTML = rec.map((r, i) => `<button class="lx-env ${opened.includes(r.slot) ? 'opened' : 'closed'}" data-slot="${r.slot}">
      <span class="env">${opened.includes(r.slot) ? '📭' : '✉️'}</span>第 ${i + 1} 封</button>`).join('');
    const box = $('#lxPapers'); box.innerHTML = '';
    rec.filter(r => opened.includes(r.slot)).forEach(r => {
      const p = document.createElement('div');
      p.className = 'lx-paper';
      p.innerHTML = `<div class="lx-from">一位朋友寫給你：</div><div class="lx-body"></div>` +
        (r.thanked ? '<p class="lx-thanked">❤️ 已經把謝謝送給對方了</p>' : `<button class="big lx-thank" data-slot="${r.slot}">❤️ 謝謝你</button>`);
      p.querySelector('.lx-body').textContent = r.body;
      box.appendChild(p);
    });
  }
  $('#lxEnvs').addEventListener('click', ev => {
    const b = ev.target.closest('.lx-env');
    if (!b || !LX) return;
    const slot = +b.dataset.slot, slots = openedSlots();
    if (!slots.includes(slot)) store('gb_lx_open', { day: LX.day, slots: [...slots, slot] });
    renderEnvelopes();
  });
  $('#lxPapers').addEventListener('click', async ev => {
    const b = ev.target.closest('.lx-thank');
    if (!b) return;
    const slot = +b.dataset.slot;
    const r = LX.received.find(x => x.slot === slot); if (r) r.thanked = true;
    renderEnvelopes();
    try {
      const res = await fetch('/api/letter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vid, action: 'thank', slot }) });
      const d = await res.json();
      if (d.ok) renderLetter(d);
    } catch {}
  });

  // ---------- 表單 ----------
  function buildRows(kind) {
    const box = $('#' + kind + 'Rows');
    box.innerHTML = '';
    const [, word, n] = KINDS.find(k => k[0] === kind);
    for (let i = 0; i < n; i++) {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span class="num">${i + 1}</span>
        <input maxlength="40" placeholder="${word}……" data-kind="${kind}" data-i="${i}">
        <button class="icon-btn star" title="選這則放上感恩牆" data-star="${kind}" data-i="${i}">★</button>
        <button class="icon-btn" title="給我靈感" data-idea="${kind}" data-i="${i}">💡</button>`;
      box.appendChild(row);
    }
  }
  function fillForm() {
    $('#name').value = E.name || '';
    $('#suffix').value = E.suffix || '';
    $('#plan').value = E.plan || '';
    $('#planCount').textContent = `${(E.plan || '').length} / 100`;
    document.querySelectorAll('.row input').forEach(inp => { inp.value = E[inp.dataset.kind][inp.dataset.i] || ''; });
    const isToday = cur === today();
    $('#editBanner').hidden = isToday;
    if (!isToday) { const d = parseDate(cur); $('#editDate').textContent = `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`; }
    renderPickers();
    renderShare();
    schedulePreview();
  }

  function pickIdea(kind, exclude) {
    const pool = PHRASES[kind].filter(p => !exclude.includes(p));
    return pool[Math.floor(Math.random() * pool.length)] || '';
  }

  document.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset.kind) { E[t.dataset.kind][t.dataset.i] = t.value; renderShare(); commit(); }
    else if (t.id === 'name') { E.name = t.value.trim(); profile.name = E.name; store(PKEY, profile); commit(); }
    else if (t.id === 'plan') { E.plan = t.value; $('#planCount').textContent = `${t.value.length} / 100`; commit(); }
    else if (t.id === 'suffix') { E.suffix = t.value; profile.suffix = t.value; store(PKEY, profile); commit(); }
  });

  document.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.star) {
      const kind = b.dataset.star, i = +b.dataset.i;
      if (!(E[kind][i] || '').trim()) return toast('這一行還沒寫，先寫好再按 ★');
      E[STAR[kind]] = i;
      renderShare(); commit();
      toast(`已選第 ${i + 1} 則放上感恩牆`);
    } else if (b.dataset.idea) {
      const kind = b.dataset.idea, i = +b.dataset.i;
      E[kind][i] = pickIdea(kind, E[kind]);
      document.querySelector(`.row input[data-kind="${kind}"][data-i="${i}"]`).value = E[kind][i];
      renderShare(); commit();
    } else if (b.dataset.fill) {
      const kind = b.dataset.fill;
      let n = 0;
      E[kind].forEach((v, i) => { if (!v.trim()) { E[kind][i] = pickIdea(kind, E[kind]); n++; } });
      if (!n) return toast(`${LEN[kind]} 件都寫好了，想換可以按每行的 💡`);
      fillForm(); commit();
    } else if (b.dataset.pick) {
      const k = b.dataset.pick, v = b.dataset.val;
      E[k] = v;
      if (['mascot', 'theme', 'font'].includes(k)) { profile[k] = v; store(PKEY, profile); }
      renderPickers(); commit();
    }
  });

  // ---------- 自己的照片當頭像（只存在這支手機）----------
  ART.setPhoto(localStorage.getItem('gb_photo') || '');
  async function readPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const S = 360, side = Math.min(img.naturalWidth, img.naturalHeight);
      const cv = document.createElement('canvas'); cv.width = cv.height = S;
      const c = cv.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, S, S);
      // 取中間的正方形（直的照片稍微偏上，臉比較不會被切到）
      const sx = (img.naturalWidth - side) / 2, sy = img.naturalHeight > img.naturalWidth ? (img.naturalHeight - side) * 0.3 : 0;
      c.drawImage(img, sx, sy, side, side, 0, 0, S, S);
      return cv.toDataURL('image/jpeg', 0.85);
    } finally { URL.revokeObjectURL(url); }
  }
  $('#photoFile').addEventListener('change', async ev => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try {
      const p = await readPhoto(f);
      localStorage.setItem('gb_photo', p);
      ART.setPhoto(p);
      E.mascot = 'photo'; E.deco = 'none';
      profile.mascot = 'photo'; store(PKEY, profile);
      renderPickers(); commit();
      toast('已換成你的照片 😊');
    } catch { toast('這張照片讀不出來，換一張試試'); }
  });
  $('#photoDel').addEventListener('click', () => {
    localStorage.removeItem('gb_photo'); ART.setPhoto('');
    if (E.mascot === 'photo') E.mascot = 'stone';
    if (profile.mascot === 'photo') { profile.mascot = 'stone'; store(PKEY, profile); }
    renderPickers(); commit();
    toast('照片已刪除');
  });

  // ---------- 樣式選擇 ----------
  function renderPickers() {
    const hasPhoto = !!localStorage.getItem('gb_photo');
    $('#photoDel').hidden = !hasPhoto;
    $('#photoBtn').firstChild.textContent = hasPhoto ? '📷 換照片' : '📷 上傳我的照片';
    const opt = (k, v, inner, label) =>
      `<button class="opt ${E[k] === v ? 'on' : ''}" data-pick="${k}" data-val="${v}">${inner}<span>${label}</span></button>`;
    const svgThumb = svg => `<img class="thumb" alt="" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}">`;
    $('#pickMascot').innerHTML = (hasPhoto ? opt('mascot', 'photo', svgThumb(ART.mascotSvg('photo', E.deco)), '我的照片') : '') +
      Object.entries(ART.mascots).map(([k, m]) => opt('mascot', k, svgThumb(ART.mascotSvg(k, E.deco)), m.name)).join('');
    $('#pickDeco').innerHTML = Object.entries(ART.decos).map(([k, d]) => opt('deco', k, svgThumb(ART.mascotSvg(E.mascot, k)), d.name)).join('');
    $('#pickWeather').innerHTML = Object.entries(ART.weathers).map(([k, w]) => opt('weather', k, svgThumb(ART.weatherSvg(k)), w.name)).join('');
    $('#pickTheme').innerHTML = Object.entries(ART.themes).map(([k, t]) =>
      opt('theme', k, `<span class="swatch" style="background:${t.bg} radial-gradient(${t.dot} 1.5px, transparent 2px) 0 0/8px 8px"></span>`, t.name)).join('');
    $('#pickFont').innerHTML = Object.entries(ART.fonts).map(([k, f]) =>
      opt('font', k, `<span style="font-family:${f.family.replace(/"/g, "'")};font-size:20px">感恩</span>`, f.name)).join('');
  }

  // ---------- 畫圖卡 ----------
  const imgCache = {};
  function svgImg(svg) {
    if (imgCache[svg]) return imgCache[svg];
    return (imgCache[svg] = new Promise(r => {
      const i = new Image();
      i.onload = () => r(i); i.onerror = () => r(null);
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }));
  }
  const items = arr => arr.map(s => (s || '').trim()).filter(Boolean);
  const titleOf = e => `${e.name || '我'}${e.suffix || ''}`;

  function wrapText(ctx, text, maxW) {
    const lines = []; let line = '';
    for (const ch of text) {
      if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
      else line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  async function render(e, cv) {
    const font = ART.fonts[e.font] || ART.fonts.kai;
    const th = ART.themes[e.theme] || ART.themes.dot;
    const title = titleOf(e);
    const all = KINDS.map(([k]) => items(e[k] || [])).flat().join('');
    if (font.web && document.fonts) {
      try { await document.fonts.load(`40px "${font.web}"`, title + all + '感恩祝福懺悔發願'); } catch {}
    }
    const W = 1080, F = 42, LH = 66, TX = 168, MAXW = W - TX - 96;
    const ctx = cv.getContext('2d');
    ctx.font = `${F}px ${font.family}`;
    const sections = [];
    KINDS.forEach(([k, label]) => {
      const list = items(e[k] || []);
      if (list.length) sections.push({ label, list: list.map(t => wrapText(ctx, t, MAXW)) });
    });

    const TOP = 500;
    let h = TOP;
    sections.forEach((s, si) => { h += 72; s.list.forEach(ls => { h += ls.length * LH + 10; }); if (si < sections.length - 1) h += 44; });
    if (!sections.length) h += 120;
    const H = h + 100;

    cv.width = W; cv.height = H;
    // 底色＋點點
    ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = th.dot;
    for (let y = 22; y < H; y += 44) for (let x = 22; x < W; x += 44) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
    // 外框
    ctx.strokeStyle = th.border; ctx.lineWidth = 5; ctx.strokeRect(34, 34, W - 68, H - 68);

    // 日期
    const d = parseDate(cur === e._date ? cur : (e._date || cur));
    ctx.fillStyle = '#2f2f2f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `44px Arial, sans-serif`;
    ctx.fillText(WEEK[d.getDay()], 178, 118);
    ctx.fillRect(98, 156, 160, 3);
    ctx.fillText(`${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, 178, 200);

    // 天氣、頭像
    const usePhoto = e.mascot === 'photo' && ART.getPhoto();
    const [wImg, mImg, pImg] = await Promise.all([
      svgImg(ART.weatherSvg(e.weather)),
      svgImg(usePhoto ? ART.decoSvg(e.deco) : ART.mascotSvg(e.mascot, e.deco)),
      usePhoto ? new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = ART.getPhoto(); }) : null,
    ]);
    if (wImg && e.weather !== 'none') ctx.drawImage(wImg, 900, 100, 92, 92);
    if (pImg) {
      // 圓形照片直接畫（不包在 SVG 裡，iPhone 才能存圖）；位置對齊 200×200 頭像座標：圓心 (100,110)、半徑 68
      const k = 280 / 200, cx = 400 + 100 * k, cy = 64 + 110 * k;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 74 * k, 0, 7); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 68 * k, 0, 7); ctx.clip();
      ctx.drawImage(pImg, cx - 68 * k, cy - 68 * k, 136 * k, 136 * k); ctx.restore();
    }
    if (mImg) ctx.drawImage(mImg, 400, 64, 280, 280);

    // 標題＋螢光筆
    ctx.font = `48px ${font.family}`;
    const tw = Math.min(ctx.measureText(title).width, W - 200);
    const hx = W / 2 - tw / 2 - 34, hw = tw + 68;
    ctx.fillStyle = th.hl; roundRect(ctx, hx, 414, hw, 34, 6); ctx.fill();
    ctx.fillStyle = th.hlEdge; roundRect(ctx, hx - 2, 410, 14, 40, 6); ctx.fill();
    ctx.fillStyle = '#2f2f2f'; ctx.fillText(title, W / 2, 410, W - 200);

    // 感恩／祝福內容
    let y = TOP;
    ctx.textAlign = 'left';
    sections.forEach((s, si) => {
      ctx.font = `42px ${font.family}`; ctx.fillStyle = '#3a3a3a';
      ctx.fillText(s.label, 96, y + 30);
      y += 72;
      s.list.forEach((ls, i) => {
        // 藍色數字方塊
        const g = ctx.createLinearGradient(0, y + 8, 0, y + 58);
        g.addColorStop(0, '#72b0f2'); g.addColorStop(1, '#3a7bd0');
        ctx.fillStyle = g; roundRect(ctx, 96, y + 9, 52, 52, 9); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 36px Arial, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), 122, y + 37);
        ctx.textAlign = 'left'; ctx.fillStyle = '#2f2f2f'; ctx.font = `${F}px ${font.family}`;
        ls.forEach((ln, li) => ctx.fillText(ln, TX, y + 35 + li * LH));
        y += ls.length * LH + 10;
      });
      if (si < sections.length - 1) y += 44;
    });
    if (!sections.length) {
      ctx.textAlign = 'center'; ctx.fillStyle = '#9a948a'; ctx.font = `38px ${font.family}`;
      ctx.fillText('在上面寫下今天的感恩與祝福吧 ✍', W / 2, y + 60);
    }
    // 小落款
    ctx.textAlign = 'right'; ctx.fillStyle = '#a7a196'; ctx.font = `24px ${font.family}`;
    ctx.fillText('每日感恩祝福卡', W - 64, H - 64);
  }

  let pv = 0;
  function schedulePreview() {
    clearTimeout(pv);
    pv = setTimeout(() => render(Object.assign({ _date: cur }, E), $('#preview')), 250);
  }

  // ---------- 圖卡、分享、文字版 ----------
  let lastBlob = null;
  const fileName = () => `感恩祝福卡-${cur}.png`;
  $('#makeBtn').addEventListener('click', async () => {
    if (!hasContent(E)) return toast('先寫至少 1 件感恩或祝福喔');
    const cv = document.createElement('canvas');
    await render(Object.assign({ _date: cur }, E), cv);
    lastBlob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const img = $('#cardImg');
    if (img.src) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(lastBlob);
    const file = new File([lastBlob], fileName(), { type: 'image/png' });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    $('#shareBtn').hidden = !canShare;
    $('#shareHelp').hidden = canShare;
    $('#modal').hidden = false;
    track('card');
  });
  $('#lineTextBtn').addEventListener('click', () => {
    // LINE 官方分享網址：會打開 LINE 讓使用者選要傳給誰
    track('linetext');
    location.href = 'https://line.me/R/share?text=' + encodeURIComponent(textVersion(E));
  });
  $('#closeModal').addEventListener('click', () => { $('#modal').hidden = true; });
  $('#modal').addEventListener('click', ev => { if (ev.target.id === 'modal') $('#modal').hidden = true; });
  $('#shareBtn').addEventListener('click', async () => {
    const file = new File([lastBlob], fileName(), { type: 'image/png' });
    try {
      // 圖片＋網址一起分享；有些手機帶文字會失敗，就只分享圖片
      try { await navigator.share({ files: [file], text: '🌿 一起來寫每日感恩祝福卡 ' + SITE_URL }); }
      catch (err) { if (err.name === 'AbortError') throw err; await navigator.share({ files: [file] }); }
      track('share');
    } catch (err) {
      if (err.name !== 'AbortError') { $('#shareHelp').hidden = false; toast('沒辦法直接分享，請照下面的步驟傳'); }
    }
  });
  $('#downloadBtn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = $('#cardImg').src; a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    toast('已存檔；如果沒反應，請長按圖片儲存');
    track('download');
  });

  function textVersion(e) {
    const d = parseDate(cur);
    const out = [`${WEEK[d.getDay()]} ${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, titleOf(e)];
    KINDS.forEach(([k, label]) => {
      const list = items(e[k] || []);
      if (list.length) out.push('', label, ...list.map((t, i) => KEYCAP[i] + t));
    });
    out.push('', '🌿 一起來寫每日感恩祝福卡', SITE_URL);
    return out.join('\n');
  }
  $('#copyBtn').addEventListener('click', async () => {
    if (!hasContent(E)) return toast('先寫至少 1 件感恩或祝福喔');
    const text = textVersion(E);
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta);
      ta.select(); document.execCommand('copy'); ta.remove();
    }
    toast('已複製，可以貼到 LINE 了');
    track('copy');
  });

  // ---------- 分頁 ----------
  function showTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === name));
    $('#write').hidden = name !== 'write';
    $('#history').hidden = name !== 'history';
    $('#wall').hidden = name !== 'wall';
    if (name === 'history') renderHistory();
    if (name === 'wall') { loadWall(); loadLetter(); }
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
    if (t.dataset.tab === 'write' && cur !== today()) openDate(today());
    showTab(t.dataset.tab);
  }));
  function openDate(s) { cur = s; E = getEntry(s); fillForm(); }
  $('#backToday').addEventListener('click', () => openDate(today()));

  // ---------- 紀錄 ----------
  let calMonth = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
  function streak() {
    const d = new Date();
    if (!hasContent(entries[dateStr(d)])) d.setDate(d.getDate() - 1);
    let n = 0;
    while (hasContent(entries[dateStr(d)])) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function renderHistory() {
    const written = Object.keys(entries).filter(k => hasContent(entries[k]));
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    const prefix = `${y}-${pad(m + 1)}-`;
    $('#streak').textContent = streak();
    $('#total').textContent = written.length;
    $('#monthCount').textContent = written.filter(k => k.startsWith(prefix)).length;
    $('#calTitle').textContent = `${y} 年 ${m + 1} 月`;
    const t = today();
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    let html = '日一二三四五六'.split('').map(w => `<div class="wd">${w}</div>`).join('');
    for (let i = 0; i < first; i++) html += '<div class="blank"></div>';
    for (let dd = 1; dd <= days; dd++) {
      const s = prefix + pad(dd);
      const cls = ['d', hasContent(entries[s]) ? 'has' : '', s === t ? 'today' : ''].join(' ');
      html += `<button class="${cls}" data-date="${s}" ${s > t ? 'disabled' : ''}>${dd}</button>`;
    }
    $('#cal').innerHTML = html;
    $('#nextMonth').disabled = new Date(y, m + 1, 1) > new Date();
  }
  $('#cal').addEventListener('click', ev => {
    const b = ev.target.closest('button[data-date]');
    if (!b) return;
    openDate(b.dataset.date);
    showTab('write');
  });
  $('#prevMonth').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderHistory(); });
  $('#nextMonth').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderHistory(); });

  // ---------- 備份 ----------
  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'gratitude-card', version: 1, profile, entries }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `感恩祝福卡備份-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#importFile').addEventListener('change', async ev => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data || typeof data.entries !== 'object') throw 0;
      let n = 0;
      for (const [k, v] of Object.entries(data.entries)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !hasContent(v)) continue;
        // 同一天兩邊都有，留比較新的
        if (!entries[k] || (v.updated || 0) > (entries[k].updated || 0)) { entries[k] = v; n++; }
      }
      store(KEY, entries);
      E = getEntry(cur); fillForm(); renderHistory();
      toast(`已讀回 ${n} 天的紀錄`);
    } catch { toast('這個檔案看不懂，請選感恩祝福卡的備份檔'); }
  });

  // ---------- 小提示 ----------
  let tt = 0;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // ---------- 開始 ----------
  KINDS.forEach(([k]) => buildRows(k));
  track('open');
  fillForm();
  if (hasContent(E)) schedulePublish();
  if (document.fonts) document.fonts.ready.then(schedulePreview);
  // 半夜跨日後回到頁面，自動換成新的一天
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && $('#editBanner').hidden && cur !== today()) openDate(today());
  });
})();
