// 頭像、裝飾、天氣圖示（全部是 SVG，網頁上顯示和畫進圖卡共用）
const ART = (() => {
  const wrap = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${inner}</svg>`;

  // 臉的五官：e=眼睛位置、n=鼻子樣式
  const dotEyes = (y = 104, dx = 20, cx = 100) =>
    `<circle cx="${cx - dx}" cy="${y}" r="5" fill="#2b2b2b"/><circle cx="${cx + dx}" cy="${y - 2}" r="5" fill="#2b2b2b"/>`;
  const smileEyes = (y = 100) =>
    `<path d="M72 ${y} q8 -9 16 0 M112 ${y} q8 -9 16 0" stroke="#2b2b2b" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;
  const cheeks = (y = 122, c = '#f6a6a6') =>
    `<ellipse cx="66" cy="${y}" rx="11" ry="7" fill="${c}" opacity=".7"/><ellipse cx="134" cy="${y}" rx="11" ry="7" fill="${c}" opacity=".7"/>`;
  const smile = (y = 128) => `<path d="M88 ${y} q12 12 24 0" stroke="#2b2b2b" stroke-width="4.5" fill="none" stroke-linecap="round"/>`;

  const mascots = {
    stone: { name: '灰灰', svg:
      `<path d="M100 34 C150 30 178 66 176 112 C174 158 140 182 98 180 C55 178 24 150 26 106 C28 62 56 36 100 34Z" fill="#ada79c"/>` +
      dotEyes(106, 22) +
      `<circle cx="102" cy="124" r="9" fill="#e02a2a"/>` +
      `<ellipse cx="100" cy="146" rx="6" ry="5" fill="none" stroke="#2b2b2b" stroke-width="3.5"/>` },
    sun: { name: '小太陽', svg:
      Array.from({ length: 12 }, (_, i) => {
        const a = i * Math.PI / 6, x1 = 100 + Math.cos(a) * 74, y1 = 110 + Math.sin(a) * 74, x2 = 100 + Math.cos(a) * 90, y2 = 110 + Math.sin(a) * 90;
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#f5b82e" stroke-width="7" stroke-linecap="round"/>`;
      }).join('') +
      `<circle cx="100" cy="110" r="62" fill="#ffd24d"/>` + smileEyes(106) + cheeks(124) + smile(130) },
    bunny: { name: '小兔', svg:
      `<ellipse cx="74" cy="50" rx="15" ry="40" fill="#fff" stroke="#d9d2c6" stroke-width="3"/><ellipse cx="74" cy="52" rx="7" ry="28" fill="#f8c6cf"/>` +
      `<ellipse cx="126" cy="50" rx="15" ry="40" fill="#fff" stroke="#d9d2c6" stroke-width="3"/><ellipse cx="126" cy="52" rx="7" ry="28" fill="#f8c6cf"/>` +
      `<circle cx="100" cy="122" r="60" fill="#fff" stroke="#d9d2c6" stroke-width="3"/>` +
      dotEyes(118, 22) + cheeks(134) + `<path d="M95 132 l5 5 l5 -5z" fill="#f08a9b"/>` + smile(138) },
    cat: { name: '小橘貓', svg:
      `<path d="M48 82 L58 28 L92 62Z M152 82 L142 28 L108 62Z" fill="#f4a259"/><path d="M58 70 L62 42 L80 60Z M142 70 L138 42 L120 60Z" fill="#fbd1a8"/>` +
      `<circle cx="100" cy="114" r="62" fill="#f4a259"/>` +
      `<path d="M100 56 v18 M86 60 v12 M114 60 v12" stroke="#d9823d" stroke-width="5" stroke-linecap="round"/>` +
      dotEyes(110, 22) + cheeks(128, '#f27b6b') +
      `<path d="M95 124 l5 5 l5 -5z" fill="#c0504d"/><path d="M100 129 q-7 9 -14 3 M100 129 q7 9 14 3" stroke="#2b2b2b" stroke-width="3.5" fill="none" stroke-linecap="round"/>` +
      `<path d="M40 120 h26 M42 132 l24 -4 M160 120 h-26 M158 132 l-24 -4" stroke="#7a4a24" stroke-width="2.5" stroke-linecap="round"/>` },
    cloud: { name: '小雲朵', svg:
      `<path d="M52 160 C22 160 18 118 48 110 C44 78 82 62 100 82 C112 56 156 62 154 96 C186 96 190 160 152 160Z" fill="#eaf4ff" stroke="#9cc3ea" stroke-width="4" stroke-linejoin="round"/>` +
      dotEyes(122, 20) + cheeks(136, '#f7b4c4') + smile(138) },
    sprout: { name: '小芽', svg:
      `<path d="M100 66 C100 50 100 44 100 36" stroke="#5c9e4a" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M100 44 C84 22 58 26 56 34 C66 50 88 52 100 44Z" fill="#7cc36a"/><path d="M100 40 C114 16 142 18 146 26 C136 44 112 48 100 40Z" fill="#8fd17c"/>` +
      `<ellipse cx="100" cy="122" rx="66" ry="60" fill="#b6e0a3"/>` + dotEyes(118, 22) + cheeks(134) + smile(138) },
  };

  const decos = {
    none: { name: '不要', svg: '' },
    santa: { name: '聖誕帽', svg:
      `<g transform="rotate(18 140 40)"><path d="M112 58 C118 26 140 8 168 18 C160 26 156 40 160 58Z" fill="#d9333f"/>` +
      `<rect x="106" y="52" width="60" height="14" rx="7" fill="#fff" stroke="#e4e0da" stroke-width="2"/><circle cx="170" cy="18" r="9" fill="#fff" stroke="#e4e0da" stroke-width="2"/></g>` },
    elf: { name: '精靈帽', svg:
      `<g transform="rotate(14 140 40)"><path d="M114 56 C122 30 150 14 176 26 C162 32 156 44 162 56Z" fill="#2e9e55"/>` +
      `<path d="M112 56 h52" stroke="#1f7a40" stroke-width="7" stroke-linecap="round"/><circle cx="178" cy="26" r="7" fill="#f39a2b"/></g>` },
    flower: { name: '小花', svg:
      `<g transform="translate(146 50)">` +
      [0, 72, 144, 216, 288].map(r => `<ellipse cx="0" cy="-13" rx="9" ry="13" fill="#ff9fb6" transform="rotate(${r})"/>`).join('') +
      `<circle r="8" fill="#ffd34d"/></g>` },
    bow: { name: '蝴蝶結', svg:
      `<g transform="translate(144 48) rotate(-12)"><path d="M0 0 L-28 -16 L-28 16Z M0 0 L28 -16 L28 16Z" fill="#ff6f91" stroke="#e04e75" stroke-width="3" stroke-linejoin="round"/><circle r="8" fill="#e04e75"/></g>` },
    crown: { name: '皇冠', svg:
      `<g transform="translate(100 44)"><path d="M-36 14 L-36 -16 L-18 0 L0 -24 L18 0 L36 -16 L36 14Z" fill="#ffc83d" stroke="#e0a31a" stroke-width="3" stroke-linejoin="round"/>` +
      `<circle cx="0" cy="2" r="5" fill="#e2405a"/><circle cx="-22" cy="6" r="4" fill="#3d8fe0"/><circle cx="22" cy="6" r="4" fill="#3d8fe0"/></g>` },
    fu: { name: '新年福', svg:
      `<g transform="translate(148 48) rotate(45)"><rect x="-20" y="-20" width="40" height="40" fill="#d8262f" stroke="#f3c64a" stroke-width="3"/></g>` +
      `<text x="148" y="58" text-anchor="middle" font-size="28" font-weight="bold" fill="#f7d35a" font-family="serif">福</text>` },
  };

  const weathers = {
    sun: { name: '晴天', svg:
      `<circle cx="100" cy="100" r="30" fill="none" stroke="#2b2b2b" stroke-width="9"/>` +
      Array.from({ length: 8 }, (_, i) => {
        const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
        return `<line x1="${(100 + c * 50).toFixed(1)}" y1="${(100 + s * 50).toFixed(1)}" x2="${(100 + c * 70).toFixed(1)}" y2="${(100 + s * 70).toFixed(1)}" stroke="#2b2b2b" stroke-width="9" stroke-linecap="round"/>`;
      }).join('') },
    cloudy: { name: '多雲', svg:
      `<circle cx="82" cy="78" r="22" fill="none" stroke="#2b2b2b" stroke-width="8"/>` +
      `<path d="M62 150 C34 150 34 112 62 110 C64 84 104 78 114 100 C140 90 166 108 156 132 C170 138 164 150 150 150Z" fill="#fff" stroke="#2b2b2b" stroke-width="9" stroke-linejoin="round"/>` },
    rain: { name: '下雨', svg:
      `<path d="M58 120 C30 120 30 82 58 80 C60 54 100 48 110 70 C136 60 162 78 152 102 C166 108 160 120 146 120Z" fill="#fff" stroke="#2b2b2b" stroke-width="9" stroke-linejoin="round"/>` +
      `<path d="M70 140 l-8 22 M100 140 l-8 22 M130 140 l-8 22" stroke="#2b2b2b" stroke-width="8" stroke-linecap="round"/>` },
    snow: { name: '好冷', svg:
      [0, 60, 120].map(r => `<line x1="100" y1="40" x2="100" y2="160" stroke="#2b2b2b" stroke-width="9" stroke-linecap="round" transform="rotate(${r} 100 100)"/>`).join('') +
      [0, 60, 120, 180, 240, 300].map(r => `<path d="M88 56 L100 68 L112 56" fill="none" stroke="#2b2b2b" stroke-width="7" stroke-linecap="round" transform="rotate(${r} 100 100)"/>`).join('') },
    none: { name: '不顯示', svg: '' },
  };

  const themes = {
    dot:   { name: '米白點點', bg: '#f3f1ea', dot: '#d9d6cc', hl: '#c4dbf7', hlEdge: '#8db8ec', border: '#3d3d3d' },
    pink:  { name: '粉嫩',     bg: '#fdf0f1', dot: '#f1d3d6', hl: '#ffd0dc', hlEdge: '#f59cb3', border: '#5a4447' },
    green: { name: '抹茶',     bg: '#eef5ea', dot: '#d1e3cb', hl: '#cdeec7', hlEdge: '#8fcf86', border: '#3f4a3c' },
    blue:  { name: '天空',     bg: '#ecf3fb', dot: '#cfdff0', hl: '#cde0ff', hlEdge: '#8db1ee', border: '#3a4350' },
    milk:  { name: '奶茶',     bg: '#f7eee1', dot: '#e6d8c2', hl: '#f9dcae', hlEdge: '#ecb867', border: '#4d4236' },
  };

  const fonts = {
    kai:  { name: '手寫楷體', family: '"LXGW WenKai TC", "Kaiti TC", "DFKai-SB", serif', web: 'LXGW WenKai TC' },
    sans: { name: '一般黑體', family: '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif' },
  };

  // 自己上傳的照片（只存在手機）：剪成圓形，裝飾一樣可以戴在上面
  let photo = '';
  const setPhoto = p => { photo = p || ''; };
  const photoSvg = () =>
    `<defs><clipPath id="pc"><circle cx="100" cy="110" r="68"/></clipPath></defs>` +
    `<circle cx="100" cy="110" r="74" fill="#fff" stroke="#e4e0da" stroke-width="2"/>` +
    `<image href="${photo}" x="32" y="42" width="136" height="136" preserveAspectRatio="xMidYMid slice" clip-path="url(#pc)"/>`;
  const mascotSvg = (m, d) => wrap((m === 'photo' && photo ? photoSvg() : (mascots[m] || mascots.stone).svg) + ((decos[d] || decos.none).svg));
  const weatherSvg = w => wrap((weathers[w] || weathers.none).svg);
  return { mascots, decos, weathers, themes, fonts, mascotSvg, weatherSvg, wrap, setPhoto, getPhoto: () => photo, decoSvg: d => wrap((decos[d] || decos.none).svg) };
})();
