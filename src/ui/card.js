import { POSITIONS } from '../data/positions.js';
export function shareText(r) {
  const stats = POSITIONS[r.position].stats;
  return `私のサッカー人生は「${r.title}」。${r.name} / ${r.position} / ${r.age}歳で引退。最高到達 ${r.highest}、通算${r.totals.appearances}試合・${r.totals[stats[0][0]]}${stats[0][1]}。同世代${r.cohort.toLocaleString()}人中${r.rank.toLocaleString()}位（生涯・ゲーム内推定）。 #サッカー人生スロット`;
}
export const shareURL = r => `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText(r))}`;

const TITLE_LINE_BREAKS = new Map([
  ['スタンドに愛されたレジェンド', ['スタンドに愛された', 'レジェンド']],
  ['あの夏、全国のピッチへ', ['あの夏、', '全国のピッチへ']],
  ['世界へ渡ったフットボーラー', ['世界へ渡った', 'フットボーラー']],
  ['全国の舞台で、夢をつないだ', ['全国の舞台で、', '夢をつないだ']],
  ['サッカーを手放さなかった人', ['サッカーを', '手放さなかった人']],
]);
export function titleParts(title) {
  return TITLE_LINE_BREAKS.get(title) || [title];
}

// Card rarity follows how far the career went: n (gray) / r (blue) / sr (gold) / ssr (rainbow) / ur (black rainbow).
export function cardTier(r) {
  if (r.caps >= 15 || r.highest === '海外' || r.proTotals.appearances >= 250) return 'ur';
  if (r.firstPro && (['J1', 'J2'].includes(r.highest) || r.caps > 0)) return 'ssr';
  if (r.firstPro || r.rank / r.cohort <= .03) return 'sr';
  if (r.rank / r.cohort <= .3) return 'r';
  return 'n';
}
const gradeOf = v => v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : v >= 30 ? 'F' : 'G';
const GRADE_COLORS = { S: '#ff6bd6', A: '#ff4d6d', B: '#ff8a3d', C: '#ffc93c', D: '#e8e357', E: '#5fe08a', F: '#59a8ff', G: '#9aa3c0' };
const FRAMES = {
  n: ['#9aa3c0', '#5b6380', '#c9cfe6'], r: ['#8fc1ff', '#2b5fd9', '#cfe4ff'], sr: ['#fff3a8', '#c97a12', '#ffd54a'],
  ssr: ['#ff4d6d', '#ffb21c', '#fff35c', '#3ee07c', '#3ec7ff', '#8a6bff', '#ff6bd6'], ur: ['#ff4d6d', '#111', '#3ec7ff', '#111', '#fff35c', '#111', '#8a6bff'],
};
const ACCENT = { n: '#c9cfe6', r: '#8fc1ff', sr: '#ffd54a', ssr: '#fff35c', ur: '#ffffff' };
const SHORT = { speed: 'スピード', shoot: 'シュート', pass: 'パス', dribble: 'ドリブル', defense: '守備', physical: 'フィジカル', intelligence: '戦術眼', mentality: 'メンタル' };

export async function createCardPNG(r) {
  if (document.fonts?.ready) await document.fonts.ready;
  const tier = cardTier(r), accent = ACCENT[tier];
  const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1550;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Canvas is unavailable');
  const sans = '"Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif', num = 'Rajdhani,"Arial Narrow",Arial,sans-serif', mincho = '"Shippori Mincho","Hiragino Mincho ProN","Yu Mincho",serif';
  const write = (text, x, y, size = 28, color = '#f4f6ff', weight = 700, font = sans, align = 'left') => { c.textAlign = align; c.fillStyle = color; c.font = `${weight} ${size}px ${font}`; c.fillText(String(text), x, y); c.textAlign = 'left'; };
  const wrap = (text, width, size, weight = 700, font = sans) => {
    c.font = `${weight} ${size}px ${font}`; const lines = []; let row = '';
    for (const char of Array.from(text)) { if (c.measureText(row + char).width > width && row) { lines.push(row); row = char; } else row += char; }
    if (row) lines.push(row); return lines;
  };
  const round = (x, y, w, h, rr) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, rr) : c.rect(x, y, w, h); };
  const profile = POSITIONS[r.position];
  const titleLines = titleParts(r.title).flatMap(line => wrap(line, 720, 64, 800, mincho));
  const hist = r.path.filter(p => p.route && p.route !== 'elementary').slice(-6).map(p => ({ ...p, rows: wrap(p.text, 830, 26) }));
  const histHeight = hist.reduce((s, p) => s + p.rows.length * 36 + 10, 0);
  canvas.height = Math.max(1550, 700 + titleLines.length * 76 + 380 + histHeight + 330);
  const H = canvas.height;

  // frame and background
  c.fillStyle = '#02040d'; c.fillRect(0, 0, 1080, H);
  const frame = c.createLinearGradient(0, 0, 1080, H); FRAMES[tier].forEach((col, i, a) => frame.addColorStop(i / (a.length - 1), col));
  round(24, 24, 1032, H - 48, 44); c.fillStyle = frame; c.fill();
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, tier === 'ur' ? '#1a0a2c' : '#13204a'); bg.addColorStop(.45, tier === 'ur' ? '#0a0614' : '#0a1029'); bg.addColorStop(1, '#050817');
  round(34, 34, 1012, H - 68, 36); c.fillStyle = bg; c.fill();
  c.save(); round(34, 34, 1012, H - 68, 36); c.clip();
  const shine = c.createRadialGradient(980, 60, 10, 980, 60, 620); shine.addColorStop(0, `${accent}33`); shine.addColorStop(1, 'transparent'); c.fillStyle = shine; c.fillRect(0, 0, 1080, 700);
  // jersey watermark
  c.globalAlpha = .12; c.fillStyle = accent; c.translate(690, 120); c.scale(1.9, 1.9);
  c.fill(new Path2D('M62 25 L82 15 Q100 33 118 15 L138 25 L185 65 L156 102 L141 88 L145 200 L55 200 L59 88 L44 102 L15 65 Z'));
  c.globalAlpha = .9; c.fillStyle = '#0a1029'; c.font = `700 78px ${num}`; c.textAlign = 'center'; c.fillText(profile.number, 100, 150); c.textAlign = 'left';
  c.restore();

  let y = 110;
  write('サッカー人生スロット', 84, y, 30, '#f4f6ff', 900);
  write(tier.toUpperCase(), 540, y, 34, accent, 700, num, 'center');
  write(`${r.lives || 1}回目の人生`, 996, y, 26, '#c6cff0', 800, sans, 'right');
  y += 60;
  // emblem
  c.beginPath(); c.arc(150, y + 70, 62, 0, Math.PI * 2); c.fillStyle = '#0b1430'; c.fill(); c.lineWidth = 6; c.strokeStyle = accent; c.stroke();
  c.beginPath(); c.arc(150, y + 70, 42, 0, Math.PI * 2); c.fillStyle = '#f1ece2'; c.fill();
  c.beginPath(); for (let i = 0; i < 5; i++) { const a = (-90 + i * 72) * Math.PI / 180; c.lineTo(150 + Math.cos(a) * 16, y + 70 + Math.sin(a) * 16); } c.closePath(); c.fillStyle = '#1b1f2e'; c.fill();
  const titleFill = c.createLinearGradient(0, y, 0, y + titleLines.length * 76);
  if (tier === 'n' || tier === 'r') { titleFill.addColorStop(0, '#fff'); titleFill.addColorStop(1, accent); } else { titleFill.addColorStop(0, '#fffbe0'); titleFill.addColorStop(.5, '#ffd54a'); titleFill.addColorStop(1, '#ff9a1c'); }
  titleLines.forEach((line, i) => write(line, 240, y + 66 + i * 76, 64, titleFill, 800, mincho));
  y += 66 + titleLines.length * 76;
  write(r.name, 240, y + 4, 38, '#fff', 900);
  c.font = `900 38px ${sans}`; const nameW = c.measureText(r.name).width;
  round(240 + nameW + 18, y - 30, 78, 44, 8); c.strokeStyle = accent; c.lineWidth = 3; c.stroke(); write(r.position, 240 + nameW + 57, y + 4, 32, accent, 700, num, 'center');
  y = Math.max(y + 50, 380);

  // score boxes
  round(84, y, 260, 140, 18); c.fillStyle = '#00000066'; c.fill();
  round(364, y, 632, 140, 18); c.fill();
  write('総合', 108, y + 40, 24, '#b9c3e6', 800); write(r.rating ?? '', 108, y + 120, 84, '#fff', 700, num);
  write(`生涯 · 同世代 ${r.cohort.toLocaleString()}人中 · ゲーム内推定`, 388, y + 40, 24, '#b9c3e6', 800);
  write(r.rank.toLocaleString(), 388, y + 120, 84, '#ffc93c', 700, num); c.font = `700 84px ${num}`;
  write('位', 398 + c.measureText(r.rank.toLocaleString()).width, y + 118, 34, '#ffc93c', 900);
  y += 180;

  // radar
  const abilities = profile.abilities, n = abilities.length, cx = 250, cy = y + 175, R = 140;
  const pt = (i, rr) => { const a = (-90 + i * 360 / n) * Math.PI / 180; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
  c.strokeStyle = '#ffffff26'; c.lineWidth = 2;
  for (const k of [1, .75, .5, .25]) { c.beginPath(); abilities.forEach((_, i) => c.lineTo(...pt(i, R * k))); c.closePath(); c.stroke(); }
  c.beginPath(); abilities.forEach((a, i) => c.lineTo(...pt(i, R * Math.min(1.2, Math.max(.04, r.abilities[a.id] / 100))))); c.closePath();
  c.fillStyle = `${accent}55`; c.fill(); c.strokeStyle = accent; c.lineWidth = 4; c.stroke();
  abilities.forEach((a, i) => { const [x, yy] = pt(i, R + 26); write(a.short, x, yy + 8, 24, '#b9c3e6', 700, num, 'center'); });
  abilities.forEach((a, i) => {
    const x = 470 + (i % 2) * 270, yy = y + 50 + Math.floor(i / 2) * 82, v = r.abilities[a.id], g = gradeOf(v);
    write(SHORT[a.id] || a.label, x, yy, 24, '#c6cff0', 800);
    write(g, x + 180, yy + 2, 36, GRADE_COLORS[g], 700, num, 'right'); write(Math.round(v), x + 246, yy + 2, 32, '#fff', 700, num, 'right');
    c.fillStyle = '#ffffff1c'; c.fillRect(x, yy + 18, 246, 2);
  });
  y += 410;

  // history
  for (const p of hist) {
    round(84, y - 28, 92, 38, 8); c.fillStyle = p.kind === 'pro' ? '#ffc93c' : '#2a1d0699'; c.fill();
    write(`${p.age}歳`, 130, y, 22, p.kind === 'pro' ? '#1a0d02' : '#f3d98a', 800, sans, 'center');
    p.rows.forEach((row, i) => write(row, 196, y + i * 36, 26, '#f4f6ff', 700));
    y += p.rows.length * 36 + 10;
  }
  y += 20;
  // stats
  c.fillStyle = '#ffffff22'; c.fillRect(84, y, 912, 2); c.fillRect(84, y + 150, 912, 2);
  const stats = [['appearances', '通算出場'], ...profile.stats];
  stats.forEach(([key, label], i) => { const x = 84 + 912 / stats.length * (i + .5); write(r.totals[key].toLocaleString(), x, y + 88, 64, '#fff', 700, num, 'center'); write(label, x, y + 128, 22, '#b9c3e6', 800, sans, 'center'); });
  y += 210;
  write(`${r.curve} · ${r.age}歳で引退 · プロ${r.proYears}年 · 代表${r.caps}`, 84, y, 24, '#b9c3e6', 800);
  write(`最高到達 ${r.highest}`, 996, y, 28, '#fff', 900, sans, 'right');
  write('すべての人生に、ひとつの称号を。', 540, H - 150, 34, '#f3d98a', 700, mincho, 'center');
  write('SOCCER LIFE. · 2025 CLUB DATA · FICTIONAL CAREERS', 540, H - 80, 20, '#7f8bb5', 700, num, 'center');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG conversion failed')), 'image/png'));
}
