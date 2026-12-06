import { CONFIG } from '../core/config.js';
import { POSITIONS } from '../data/positions.js';
import { createLife, advanceYear, finishTournament, chooseOffer, beginPro, advanceProYear, yearLabel, abilityRating, scoutRating, resultOf, currentRank as rankNow } from '../core/engine.js';
import { StadiumAudio } from './audio.js';
import { createCardPNG, shareURL, titleParts, cardTier } from './card.js';
import { createFx, GOLDS, RAINBOW } from './fx.js';

const $ = selector => document.querySelector(selector), $$ = selector => [...document.querySelectorAll(selector)];
const app = $('#app'), phone = $('#phone'), audio = new StadiumAudio(), fx = createFx($('#fx'));
const STORAGE_KEY = 'soccer-life:v1', LIVES_KEY = 'soccer-life:lives';
let life = null, busy = false, selectedPosition = 'MF', lastEvent = null, fastPro = false, imageURL = null, pngPromise = null, toastTimer, pickedOffer = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = CONFIG.presentation;
const sleep = ms => new Promise(resolve => setTimeout(resolve, reduced ? Math.min(ms, 80) : ms));
// Tapping the slot screen mid-spin hurries ordinary pauses; "hard" pauses (big hits) always play out.
let skip = false;
const wait = (ms, hard = false) => sleep(skip && !hard ? Math.min(ms, 25) : ms);
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = number => Math.round(number).toLocaleString('ja-JP');
const abilityList = () => POSITIONS[life.position].abilities;
const SHORT = { speed: 'スピード', shoot: 'シュート', pass: 'パス', dribble: 'ドリブル', defense: '守備', physical: 'フィジカル', intelligence: '戦術眼', mentality: 'メンタル' };
const shortLabel = a => SHORT[a.id] || a.label;
const COHORT = CONFIG.ranking.cohort;

/* ---------- small helpers ---------- */
function toast(message) { const t = $('#toast'); t.textContent = message; t.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('visible'), 3000); }
function savedLife() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (s?.version === 1 && POSITIONS[s.position] && ['playing', 'tournament', 'decision', 'contract', 'pro', 'done'].includes(s.phase) && Array.isArray(s.seasons) && s.abilities && typeof s.rng === 'number' && s.age >= 6 && s.age <= 39) return s;
  } catch {}
  return null;
}
function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(life)); } catch { toast('このブラウザでは途中保存ができません。画面を閉じずに遊べます。'); } }
function lives() { try { return Math.max(1, Number(localStorage.getItem(LIVES_KEY)) || 1); } catch { return 1; } }
function bumpLives() { try { localStorage.setItem(LIVES_KEY, String(lives() + 1)); } catch {} }
export function tierOf(gain, spike = false) {
  const g = Math.round(gain);
  // 0 = plain (+1/+2), 1 = gray (+0), then blue / green / red / gold / rainbow.
  let t = g <= 0 ? 1 : g <= 2 ? 0 : g === 3 ? 2 : g === 4 ? 3 : g <= 6 ? 4 : g <= 9 ? 5 : 6;
  if (spike) t = Math.max(t, 5);
  return t;
}
export const gradeOf = v => v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : v >= 30 ? 'F' : 'G';
const gradeHTML = v => `<b class="g-${gradeOf(v)}">${gradeOf(v)}</b><span>${Math.round(v)}</span>`;
function displayYear(age) {
  if (life.route === 'university' && age >= 19 && age <= 22) return `大学${age - 18}年`;
  return yearLabel(age).replace('高校年代 ', '高校');
}
function center(el) {
  const a = el.getBoundingClientRect(), p = phone.getBoundingClientRect();
  return { x: a.left - p.left + a.width / 2, y: a.top - p.top + a.height / 2 };
}
function retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function flash(kind = '', long = false) { const el = $('#ov-flash'); el.className = `ov-flash ${kind}${long ? ' long' : ''}`; retrigger(el, 'go'); }
function edge(color) { const el = $('#ov-edge'); el.style.setProperty('--edge', color); retrigger(el, 'go'); }
function shake(level = '') { phone.classList.remove('shake', 'shake-l', 'shake-xl'); if (!reduced) retrigger(phone, level === 'xl' ? 'shake-xl' : level ? 'shake-l' : 'shake'); }
const glowTimers = {};
function glow(cls, ms) { phone.classList.add(cls); clearTimeout(glowTimers[cls]); glowTimers[cls] = setTimeout(() => phone.classList.remove(cls), ms); }
function cutIn(tier, text) {
  const el = $('#ov-cut'); el.dataset.c = tier; $('#ov-cut-text').textContent = text; retrigger(el, 'go'); audio.cutIn();
}
function party(tier, at = null) {
  const c = at || { x: phone.clientWidth / 2, y: phone.clientHeight * .42 };
  if (tier >= 6) { flash('rainbow'); fx.rain(RAINBOW, 150); fx.burst(c.x, c.y, { count: 120, colors: RAINBOW, speed: 700, life: 1.2 }); glow('fx-rainbow', 4000); shake('l'); }
  else { flash('gold'); fx.rain(GOLDS, 90); fx.burst(c.x, c.y, { count: 80, colors: GOLDS, speed: 600, life: 1.1 }); glow('fx-gold', 3000); shake(); }
}
async function word(title, sub = '', kind = 'gold', ms = 1500, { kicker = '', dim = false, hold = false, long = false } = {}) {
  const el = $('#announcement');
  el.className = `announcement ${kind}${dim ? ' dim' : ''}${hold ? ' hold' : ''}`;
  // \n breaks the line, | marks an optional break point.
  const html = esc(title).replaceAll('\n', '<br>').replaceAll('|', '<wbr>'), plain = title.replaceAll('|', '\u200b');
  el.innerHTML = `<div class="word" style="animation-duration:${reduced ? 80 : ms}ms">${kicker ? `<span class="kicker">${esc(kicker)}</span>` : ''}<h2 class="${long ? 'long' : ''}" data-text="${esc(plain)}"><span>${html}</span></h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
  el.hidden = false;
  await sleep(ms);
  el.hidden = true;
}
function clearStage() { fx.clear(); phone.classList.remove('is-rush', 'fx-gold', 'fx-rainbow'); $('#ov-black').classList.remove('on'); $('#announcement').hidden = true; }

/* ---------- SVG parts ---------- */
const poly = (cx, cy, r, n = 5, rot = -90) => Array.from({ length: n }, (_, i) => { const a = (rot + i * 360 / n) * Math.PI / 180; return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
function ballSVG(cx, cy, r, cls = '') {
  const spokes = Array.from({ length: 5 }, (_, i) => { const a = (-90 + i * 72) * Math.PI / 180; return `<line x1="${cx + Math.cos(a) * r * .36}" y1="${cy + Math.sin(a) * r * .36}" x2="${cx + Math.cos(a) * r * .78}" y2="${cy + Math.sin(a) * r * .78}"/>`; }).join('');
  const patches = Array.from({ length: 5 }, (_, i) => { const a = (-90 + i * 72) * Math.PI / 180; return `<polygon points="${poly(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02, r * .34, 5, -90 + i * 72 + 36)}"/>`; }).join('');
  return `<g class="${cls}"><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#sm-ball)" stroke="#b9b2a4" stroke-width="1.5"/><g clip-path="url(#sm-ballclip)" fill="#1b1f2e">${patches}</g><polygon points="${poly(cx, cy, r * .36)}" fill="#1b1f2e"/><g stroke="#1b1f2e" stroke-width="2">${spokes}</g></g>`;
}
function medalSVG() {
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><defs>
    <linearGradient id="sm-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a78"/><stop offset=".45" stop-color="#e3261b"/><stop offset="1" stop-color="#8c0c11"/></linearGradient>
    <linearGradient id="sm-groove" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c0c11"/><stop offset="1" stop-color="#ff7a5c"/></linearGradient>
    <radialGradient id="sm-face" cx="38%" cy="28%" r="85%"><stop offset="0" stop-color="#ff7d58"/><stop offset=".45" stop-color="#e5291c"/><stop offset="1" stop-color="#a00f14"/></radialGradient>
    <linearGradient id="sm-gold" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff8a1c"/><stop offset=".5" stop-color="#ffc93c"/><stop offset="1" stop-color="#fff3a8"/></linearGradient>
    <radialGradient id="sm-ball" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#f1ece2"/><stop offset="1" stop-color="#cfc6b4"/></radialGradient>
    <clipPath id="sm-face-clip"><circle cx="100" cy="100" r="79"/></clipPath><clipPath id="sm-ballclip"><circle cx="104" cy="72" r="30"/></clipPath></defs>
    <circle cx="100" cy="100" r="98" fill="#5e060b"/><circle cx="100" cy="100" r="95" fill="url(#sm-rim)"/><circle cx="100" cy="100" r="85" fill="url(#sm-groove)"/><circle cx="100" cy="100" r="81" fill="#7d0a0f"/><circle cx="100" cy="100" r="79" fill="url(#sm-face)"/>
    <g clip-path="url(#sm-face-clip)"><path d="M30 120 Q100 190 170 96" fill="none" stroke="#9c0f0c" stroke-width="18" stroke-linecap="round" opacity=".5"/><path d="M32 114 Q100 180 166 98" fill="none" stroke="url(#sm-gold)" stroke-width="11" stroke-linecap="round"/><path d="M160 84 L184 78 L170 104 Z" fill="url(#sm-gold)" stroke="#b34a00" stroke-width="2" stroke-linejoin="round"/><ellipse cx="74" cy="48" rx="64" ry="30" fill="#fff" opacity=".17" transform="rotate(-24 74 48)"/></g>
    <circle cx="107" cy="77" r="30" fill="#7a0e0b" opacity=".35"/>${ballSVG(104, 72, 30, 'md-ball')}
    <path d="M48 42 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z" fill="#fff"/><path d="M158 124 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z" fill="#fff" opacity=".85"/>
    <text class="md-label" x="100" y="160" text-anchor="middle" fill="#fff" stroke="#5d070c" stroke-width="12" stroke-linejoin="round" paint-order="stroke">回す</text>
    <text class="md-label" x="100" y="160" text-anchor="middle" fill="#fff" stroke="#b3120f" stroke-width="6" stroke-linejoin="round" paint-order="stroke">回す</text>
    <path d="M20 84 A82 82 0 0 1 84 21" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/></svg>`;
}
const ICONS = {
  school: '<svg viewBox="0 0 48 48"><path d="M24 6 4 16v4h40v-4zM8 22h4v16H8zm10 0h4v16h-4zm8 0h4v16h-4zm10 0h4v16h-4zM4 40h40v4H4z"/></svg>',
  elite: '<svg viewBox="0 0 48 48"><path d="M24 4l5 10 11 1.6-8 7.8 2 11L24 29l-10 5.4 2-11-8-7.8L19 14z"/><path d="M10 40h28v4H10z"/></svg>',
  youth: '<svg viewBox="0 0 48 48"><path d="M24 3 6 9v14c0 11 8 19 18 22 10-3 18-11 18-22V9z"/><circle cx="24" cy="23" r="8" fill="#0b1430"/><circle cx="24" cy="23" r="5"/></svg>',
  university: '<svg viewBox="0 0 48 48"><path d="M24 8 2 18l22 10 18-8.2V32h4V18z"/><path d="M11 25v8c0 4 6 7 13 7s13-3 13-7v-8l-13 6z"/></svg>',
  corporate: '<svg viewBox="0 0 48 48"><path d="M17 10h14v5h11v25H6V15h11zm4 4v1h6v-1zM6 24h36v3H6z"/></svg>',
  jfl: '<svg viewBox="0 0 48 48"><path d="M4 18c6-6 34-6 40 0v14c-6 6-34 6-40 0z"/><ellipse cx="24" cy="24" rx="14" ry="5" fill="#0b1430"/><path d="M8 6h2v12H8zm30 0h2v12h-2z"/><circle cx="9" cy="6" r="3"/><circle cx="39" cy="6" r="3"/></svg>',
  pro: '<svg viewBox="0 0 48 48"><path d="M12 6h24v6h6c0 8-4 12-9 13-2 4-5 6-7 6v5h7v6H15v-6h7v-5c-2 0-5-2-7-6-5-1-9-5-9-13h6zm-2 10c1 3 2 4 3 4l-1-4zm28 0h-2l-1 4c1 0 2-1 3-4z"/></svg>',
  retire: '<svg viewBox="0 0 48 48"><path d="M6 30c8 0 10-4 12-12l8 2c0 4 2 7 6 8l10 3c2 1 2 7 0 7H6z"/><path d="M6 40h36v3H6z"/></svg>',
};
const ART = { local: 'linear-gradient(160deg,#3a5aa8,#13204a)', elite: 'linear-gradient(160deg,#c9302c,#5a0d12)', youth: 'linear-gradient(160deg,#1d7a4a,#0a2a1a)',
  university: 'linear-gradient(160deg,#5a3aa8,#1a1040)', corporate: 'linear-gradient(160deg,#4a6078,#141c28)', jfl: 'linear-gradient(160deg,#a86a1a,#3a2008)' };
function jerseySVG(number, position) {
  return `<svg viewBox="0 0 200 220"><path d="M62 25 L82 15 Q100 33 118 15 L138 25 L185 65 L156 102 L141 88 L145 200 L55 200 L59 88 L44 102 L15 65 Z"/><text x="100" y="150" text-anchor="middle" font-size="78">${esc(number)}</text><text x="100" y="185" text-anchor="middle" font-size="20" letter-spacing="4">${esc(position)}</text></svg>`;
}
function emblemSVG(tier) {
  const fill = { n: '#9aa3c0', r: '#6fb2ff', sr: '#ffc93c', ssr: 'url(#em-rb)', ur: 'url(#em-rb)' }[tier];
  const leaves = Array.from({ length: 6 }, (_, i) => `<ellipse cx="${18 - i * .6}" cy="${52 - i * 7}" rx="3.2" ry="6.5" transform="rotate(${-30 + i * 9} ${18 - i * .6} ${52 - i * 7})"/><ellipse cx="${82 + i * .6}" cy="${52 - i * 7}" rx="3.2" ry="6.5" transform="rotate(${30 - i * 9} ${82 + i * .6} ${52 - i * 7})"/>`).join('');
  return `<svg class="card-emblem" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="em-rb" x1="0" x2="1"><stop offset="0" stop-color="#ff8fb0"/><stop offset=".35" stop-color="#ffd36a"/><stop offset=".65" stop-color="#8cf5b5"/><stop offset="1" stop-color="#8fa8ff"/></linearGradient>
    <radialGradient id="sm-ball" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfc6b4"/></radialGradient><clipPath id="sm-ballclip"><circle cx="50" cy="48" r="20"/></clipPath></defs>
    <g fill="${fill}">${leaves}<path d="M30 76h40l-4 8H34z"/></g><circle cx="50" cy="48" r="26" fill="#0b1430" stroke="${fill}" stroke-width="3"/>${ballSVG(50, 48, 20)}</svg>`;
}
function radarSVG(abilities, values, accent) {
  const n = abilities.length, cx = 100, cy = 100, R = 66;
  const pt = (i, r) => { const a = (-90 + i * 360 / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const ring = k => abilities.map((_, i) => pt(i, R * k).map(v => v.toFixed(1)).join(',')).join(' ');
  const shape = abilities.map((a, i) => pt(i, R * Math.min(1.2, Math.max(.04, values[a.id] / 100))).map(v => v.toFixed(1)).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 200 200" aria-hidden="true">${[1, .75, .5, .25].map(k => `<polygon points="${ring(k)}" fill="${k === 1 ? '#ffffff08' : 'none'}" stroke="#ffffff22" stroke-width="1"/>`).join('')}
    ${abilities.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#ffffff18"/>`; }).join('')}
    <polygon class="shape" points="${shape}" fill="${accent}55" stroke="${accent}" stroke-width="2.5" stroke-linejoin="round"/>
    ${abilities.map((a, i) => { const [x, y] = pt(i, R + 18); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" font-family="Rajdhani, Arial, sans-serif" fill="#b9c3e6">${esc(a.short)}</text>`; }).join('')}</svg>`;
}

/* ---------- title ---------- */
function renderSetup() {
  const saved = savedLife(); busy = false; lastEvent = null; audio.stop(); clearStage();
  app.innerHTML = `<section class="scr scr-title">
    <div class="tt-top"><p class="tt-lead">同世代のサッカー少年 ${fmt(COHORT)}人</p>
      <h1 class="tt-logo" aria-label="サッカー人生スロット"><span class="back" aria-hidden="true">サッカー人生<br>スロット</span><span class="front" aria-hidden="true">サッカー人生<br>スロット</span></h1>
      <p class="tt-sub">1タップで1年。小1から引退まで、約3〜5分。</p></div>
    <form class="tt-form" id="create-form" autocomplete="off">
      ${saved ? `<div class="tt-resume"><p>${esc(saved.name)} · ${saved.age}歳${saved.phase === 'done' ? 'のカード' : 'から再開'}</p><button type="button" class="btn-ghost" id="resume-button">${saved.phase === 'done' ? '前の結果を見る' : '続きから遊ぶ'}</button></div>` : ''}
      <div class="tt-field"><label for="player-name">名前 <small>12文字まで</small></label><input id="player-name" name="playerName" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="空欄なら「青空 ハル」"></div>
      <div class="tt-field"><span id="position-label">ポジション</span><div class="seg" role="group" aria-labelledby="position-label">${Object.entries(POSITIONS).map(([id, p]) => `<button type="button" data-position="${id}" aria-pressed="${id === selectedPosition}"><strong>${id}</strong><small>${p.name}</small></button>`).join('')}</div>
        <p class="tt-concept" id="position-concept">${POSITIONS[selectedPosition].concept}</p></div>
      <button type="submit" class="btn-red" id="start-button"><b>はじめる</b><small>${lives()}回目の人生</small></button>
    </form>
    <div class="tt-foot"><span>2025 CLUB DATA · FICTIONAL CAREERS</span><span>非公式・ゲーム内推定</span></div></section>`;
  if (saved) $('#resume-button').onclick = () => { life = saved; render(); };
  $$('[data-position]').forEach(button => button.onclick = () => {
    selectedPosition = button.dataset.position;
    $$('[data-position]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    $('#position-concept').textContent = POSITIONS[selectedPosition].concept; audio.press();
  });
  $('#create-form').onsubmit = async e => {
    e.preventDefault(); $('#player-name').blur();
    const seed = new URLSearchParams(location.search).get('seed') ?? crypto.getRandomValues(new Uint32Array(1))[0];
    life = createLife({ name: $('#player-name').value, position: selectedPosition, seed });
    // Numeric replay seeds should map to the same engine seed used by the simulator.
    if (/^\d+$/.test(String(seed))) life = createLife({ name: $('#player-name').value, position: selectedPosition, seed: Number(seed) });
    life.rushAges = []; life.lamps = {};
    save(); await audio.unlock(); audio.start(); flash(); render();
  };
}

/* ---------- slot ---------- */
function roleChip() {
  const role = life.seasons.at(-1)?.role;
  return role === '先発' ? ['スタメン', 'star'] : role === 'ローテーション' ? ['ローテ', 'rot'] : role === '控え' ? ['ベンチ', 'bench'] : ['新入り', 'rookie'];
}
function railHTML(age) {
  let from, to, labels;
  if (age <= 18) { from = 7; to = 18; labels = [['小学', 7], ['中学', 13], [life.route === 'youth' ? 'ユース' : '高校', 16]]; }
  else {
    from = Math.max(19, (life.path.at(-1)?.age ?? age - 1) + 1); to = Math.max(age, life.nextReview || age);
    if (to - from > 13) from = to - 13;
    labels = [[CONFIG.routes[life.route]?.category ?? '', from], [`${to}歳で再判定`, to]];
  }
  const span = to - from + 1, rush = life.rushAges || [];
  const lamps = life.lamps || {};
  const bars = Array.from({ length: span }, (_, i) => { const a = from + i; return `<i class="${a < age ? 'done' : a === age ? 'now' : ''}${rush.includes(a) || (a === age && life.rush > 0) ? ' rush' : ''}"${a < age && lamps[a] != null ? ` data-t="${lamps[a]}"` : ''}></i>`; }).join('');
  const lbl = labels.map(([t, a], i) => { const pct = (a - from) / span * 100; return `<span style="${i && a === to && age > 18 ? 'right:0' : `left:${pct.toFixed(1)}%`}">${esc(t)}</span>`; }).join('');
  return `<div class="rail-bar">${bars}</div><div class="rail-labels">${lbl}</div>`;
}
function tickerHTML(season) {
  if (!season) return '<p>8つの能力が、あなたの武器になる。</p>';
  const stats = POSITIONS[life.position].stats;
  return `<p>${esc(displayYear(season.age))} <b>${season.appearances}</b>/${season.games}試合 · ${stats.map(([id, label]) => `<b>${fmt(season[id])}</b>${label}`).join(' ')}</p>`;
}
function currentRank() { try { return rankNow(life); } catch { return null; } }
const rankHTML = rank => rank == null ? '―<small>位</small>' : `${fmt(rank)}<small>位</small>`;
function renderGame() {
  const age = life.age + 1, prev = lastEvent?.growth;
  const [roleText, roleKind] = roleChip(), bias = POSITIONS[life.position].bias;
  phone.classList.toggle('is-rush', life.rush > 0);
  app.innerHTML = `<section class="scr scr-slot">
    <header class="hud"><div class="hud-top"><div><span class="year-main" id="year-main">${esc(displayYear(age))}</span><span class="year-team">${esc(life.team)}${life.route === 'jfl' ? ' · アマチュア' : ''}</span></div><span class="role" data-kind="${roleKind}" id="role-chip">${roleText}</span></div><div class="rail" id="rail">${railHTML(age)}</div></header>
    <div class="cab"><div class="marquee ${life.rush > 0 ? 'rush' : ''}" id="marquee"><span>${life.rush > 0 ? `成長期RUSH 継続中 · あと${life.rush}年` : `${esc(displayYear(age))}の成長`}</span></div>
      <div class="reels" id="reels">${abilityList().map(a => {
        const v = life.abilities[a.id], g = prev ? Math.round(prev.gains[a.id]) : null, t = prev ? tierOf(prev.gains[a.id], prev.spike === a.id) : 1;
        return `<div class="reel" data-ability="${a.id}" aria-label="${a.label} ${Math.round(v)}"><div class="reel-head"><span class="reel-name ${bias.includes(a.id) ? 'fav' : ''}">${esc(shortLabel(a))}</span><span class="grade">${gradeHTML(v)}</span></div>
          <div class="win landed" ${prev ? `data-t="${t}"` : ''}><div class="strip"><div class="cell"></div><div class="cell mid">${g === null ? '<span style="color:#59627f">?</span>' : `${g >= 0 ? '+' : ''}${g}`}</div><div class="cell"></div></div></div><div class="meter"><i style="--v:${Math.min(100, v).toFixed(1)}%"></i></div></div>`;
      }).join('')}</div></div>
    <div class="ticker" id="season-box">${tickerHTML(life.seasons.at(-1))}<button class="text-button" id="history-button">歩み</button></div>
    <footer class="console"><div class="total"><span class="k">総合</span><b class="total-num"><span id="total-num">${Math.round(abilityRating(life))}</span><i class="total-delta" id="total-delta"></i></b></div>
      <button class="spin" id="spin-button" aria-label="1年を回す" ${busy ? 'disabled' : ''}>${medalSVG()}</button>
      <div class="total-rank"><span class="rank-k"><span>いまの順位</span><span>同世代 ${fmt(COHORT)}人中</span></span><b id="rank-num">${rankHTML(currentRank())}</b></div></footer></section>`;
  sizeReels();
  $('#spin-button').onclick = spin;
  $('#history-button').onclick = showHistory;
  $('.scr-slot').addEventListener('pointerdown', () => { if (busy) skip = true; });
}
function sizeReels() { $$('.win').forEach(w => w.style.setProperty('--h', `${w.clientHeight}px`)); }
addEventListener('resize', sizeReels);
// Blurred strip cells carry their tier colour so a spinning reel flickers blue / red / gold like a real cabinet.
const CELL_W = [34, 8, 24, 16, 10, 6, 2], CELL_LO = [1, 0, 3, 4, 5, 7, 10], CELL_HI = [2, 0, 3, 4, 6, 9, 14];
function randomCell() {
  let r = Math.random() * 100, t = 0;
  while (r >= CELL_W[t]) { r -= CELL_W[t]; t++; }
  const g = CELL_LO[t] + Math.floor(Math.random() * (CELL_HI[t] - CELL_LO[t] + 1));
  return `<div class="cell t${t}">+${g}</div>`;
}
function marquee(text, kind = '') { const m = $('#marquee'); if (!m) return; m.className = 'marquee'; void m.offsetWidth; m.className = `marquee ${kind}`; m.innerHTML = `<span>${esc(text)}</span>`; }
function countUp(el, from, to, ms = 700) {
  const done = () => { el.textContent = to; retrigger(el.parentElement, 'bump'); };
  if (reduced || from === to) { done(); return; }
  const start = performance.now(); let shown = from;
  const tick = now => {
    const k = Math.min(1, (now - start) / ms), v = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    if (v !== shown) { el.textContent = v; shown = v; if (v % 2 === 0) audio.count(k); }
    if (k < 1) requestAnimationFrame(tick); else done();
  };
  requestAnimationFrame(tick);
}
// How loudly the cabinet hints before the reels stop. Weak years sometimes fake a red omen.
function omenLevel(best) {
  const r = Math.random();
  if (best === 6) return 6;
  if (best === 5) return r < .75 ? 5 : r < .88 ? 4 : 0;
  if (best === 4) return r < .5 ? 4 : r < .7 ? 3 : 0;
  if (best === 3) return r < .3 ? 3 : r < .45 ? 2 : 0;
  return r < .04 ? 4 : r < .12 ? 2 : 0;
}
const OMEN_EDGE = { 4: '#ff3d5a', 5: '#ffc93c', 6: '#d38bff' }, OMEN_CUT = { 4: '変わったな', 5: '本物だ', 6: '怪物か…' };
const ROLE_RANK = { rookie: 0, bench: 1, rot: 2, star: 3 };
const ROLE_UP = { bench: 'ベンチ入り', rot: '途中出場の切り札に', star: 'スタメンに抜てき' };
function landReel(reel, id, gain, tier, index, oldValue, { fake = false, quiet = false } = {}) {
  const win = reel.querySelector('.win'), value = life.abilities[id];
  win.classList.remove('spinning', 'slow', 'reach');
  win.querySelector('.strip').innerHTML = `${randomCell()}<div class="cell mid">${gain >= 0 ? '+' : ''}${gain}</div>${randomCell()}`;
  win.dataset.t = tier; win.classList.add('landed'); retrigger(win, 'land');
  if (fake) { audio.stopReel(index, 1); return; }
  const grade = reel.querySelector('.grade'), up = gradeOf(oldValue) !== gradeOf(value);
  grade.innerHTML = gradeHTML(value);
  if (gain > 0) retrigger(grade.querySelector('span'), 'bump');
  if (up) {
    retrigger(grade.querySelector('b'), 'pop'); setTimeout(() => audio.gradeUp(index), 120);
    const g = center(grade.querySelector('b'));
    fx.burst(g.x, g.y, { count: 12, colors: ['#fff', '#fff3a8', '#8fc1ff'], speed: 200, life: .55, gravity: 200, type: 'star', size: 5 });
  }
  reel.querySelector('.meter i').style.setProperty('--v', `${Math.min(100, value).toFixed(1)}%`);
  reel.setAttribute('aria-label', `${abilityList().find(a => a.id === id).label} ${Math.round(value)} ${gain >= 0 ? 'プラス' : ''}${gain}`);
  if (quiet) return;
  audio.stopReel(index, tier);
  const c = center(win);
  if (tier === 3) fx.burst(c.x, c.y, { count: 10, colors: ['#3ee07c', '#b9ffd9'], speed: 220, life: .5 });
  if (tier === 4) { fx.burst(c.x, c.y, { count: 30, colors: ['#ff2e4d', '#ff9aa8', '#fff'], speed: 420, life: .7 }); fx.ring(c.x, c.y, '#ff2e4d', 110, 8); shake(); }
  if (tier === 5) { fx.burst(c.x, c.y, { count: 80, colors: GOLDS, speed: 620, life: 1, size: 3.6 }); fx.burst(c.x, c.y, { count: 16, colors: GOLDS, speed: 300, life: .9, type: 'star', size: 9, gravity: 200 }); fx.ring(c.x, c.y, '#ffc93c', 220, 12); flash('gold'); edge('#ffc93c'); shake(); glow('fx-gold', 2200); }
  if (tier === 6) { fx.burst(c.x, c.y, { count: 130, colors: RAINBOW, speed: 760, life: 1.2, size: 4 }); fx.burst(c.x, c.y, { count: 26, colors: RAINBOW, speed: 340, life: 1.1, type: 'star', size: 11, gravity: 160 }); fx.ring(c.x, c.y, '#fff', 300, 14); fx.ring(c.x, c.y, '#9a6bff', 200, 10); flash('rainbow'); edge('#d38bff'); shake('l'); glow('fx-rainbow', 3200); fx.rain(RAINBOW, 90); }
}
// +0 lands, the reel flickers, the screen cuts out like an old TV, then the real value explodes in.
async function revive(reel, id, gain, index, oldValue) {
  const win = reel.querySelector('.win'), label = abilityList().find(a => a.id === id).label;
  await sleep(520);
  win.classList.add('dying'); audio.yokoku(3); await sleep(560);
  audio.cut(); const crt = $('#ov-crt'); retrigger(crt, 'on');
  await sleep(1350);
  crt.classList.remove('on'); win.classList.remove('dying');
  flash('rainbow', true); audio.boom(); shake('xl'); edge('#d38bff'); glow('fx-rainbow', 4200);
  landReel(reel, id, gain, 6, index, oldValue, { quiet: true });
  const c = center(win);
  fx.burst(c.x, c.y, { count: 240, colors: RAINBOW, speed: 1150, life: 1.5, size: 4.4, gravity: 520 });
  fx.burst(c.x, c.y, { count: 60, colors: ['#fff', '#fff7c9'], speed: 1500, life: .7, size: 3, gravity: 0 });
  fx.burst(c.x, c.y, { count: 40, colors: RAINBOW, speed: 420, life: 1.4, type: 'star', size: 12, gravity: 140 });
  fx.ring(c.x, c.y, '#fff', 520, 22); setTimeout(() => fx.ring(c.x, c.y, RAINBOW[0], 420, 16), 110); setTimeout(() => fx.ring(c.x, c.y, RAINBOW[1], 320, 12), 230);
  fx.rain(RAINBOW, 150);
  marquee(`${label} +${gain}！`, 'rush');
  await word('復活', `${label} +${gain}`, 't6', 2200);
}
function rushYear(age) { let n = 0; const set = new Set(life.rushAges || []); while (set.has(age - n)) n++; return n; }
async function spin() {
  if (life?.phase !== 'playing') return;
  if (busy) { skip = true; return; }
  busy = true; skip = false; await audio.unlock(); audio.press();
  const button = $('#spin-button'); button.disabled = true; button.classList.add('spinning');
  const cab = $('.cab'); cab.removeAttribute('data-edge');
  try {
    const beforeRating = Math.round(abilityRating(life)), beforeRank = currentRank(), beforeRole = roleChip()[1];
    const beforeAbilities = { ...life.abilities };
    const rolled = advanceYear(life); life = rolled.state; lastEvent = rolled.event;
    const growth = rolled.event.growth, age = life.age;
    if (growth.rush) life.rushAges = [...(life.rushAges || []), age];
    const ids = abilityList().map(a => a.id);
    const tiers = Object.fromEntries(ids.map(id => [id, tierOf(growth.gains[id], growth.spike === id)]));
    life.lamps = { ...(life.lamps || {}), [age]: Math.max(...Object.values(tiers)) };
    save();
    $('#rail').innerHTML = railHTML(age);
    retrigger($('#year-main'), 'pop');
    // Half of the breakthrough years disguise the spike as +0 and revive it at the end.
    const reviveId = growth.spike && !reduced && Math.random() < .5 ? growth.spike : null;
    const shown = { ...tiers }; if (reviveId) shown[reviveId] = 1;

    if (growth.startsRush) {
      if (!reduced && Math.random() < .5) { audio.cut(); $('#ov-black').classList.add('on'); await sleep(1700); $('#ov-black').classList.remove('on'); }
      phone.classList.add('is-rush'); marquee('成長期RUSH 突入！', 'rush'); audio.rush();
      flash('rainbow'); shake('xl'); fx.rain(RAINBOW, 110);
      await word('成長期\nRUSH', `これから${growth.rushRemaining + 1}年、金と虹が出やすい`, 'rainbow', Math.max(timing.rushHold, 1700));
    } else if (growth.rush) {
      const n = rushYear(age);
      marquee(`成長期RUSH ${n}年目 · あと${growth.rushRemaining + 1}年`, 'rush'); flash('rainbow'); audio.rushKeep();
      await word('継続', `RUSH ${n}年目`, 'rainbow', 1000);
    } else marquee(`${displayYear(age)}の成長`);

    const reels = Object.fromEntries($$('.reel').map(r => [r.dataset.ability, r]));
    sizeReels();
    for (const reel of Object.values(reels)) {
      const win = reel.querySelector('.win'); delete win.dataset.t; win.classList.remove('landed', 'land', 'dying');
      win.querySelector('.strip').innerHTML = Array.from({ length: 8 }, randomCell).join('');
      win.classList.add('spinning');
    }
    audio.startSpin();

    const level = omenLevel(Math.max(...Object.values(shown)));
    if (level) {
      audio.yokoku(level);
      if (level <= 5) { void cab.offsetWidth; cab.dataset.edge = level; }
      if (level >= 4) edge(OMEN_EDGE[level]);
      if (level === 6) glow('fx-rainbow', 2600);
      const cut = level === 6 || (level === 5 && Math.random() < .6) || (level === 4 && Math.random() < .35);
      if (cut) { cutIn(level, OMEN_CUT[level]); await wait(1050, level >= 5); } else await wait(level >= 4 ? 520 : 260);
    }
    await wait(timing.spinLead + 160);
    // Big hits stop last so the cabinet can build up to them.
    const order = ids.map((id, i) => ({ id, i })).sort((a, b) => (shown[a.id] >= 5) - (shown[b.id] >= 5) || a.i - b.i);
    for (const [step, { id }] of order.entries()) {
      const reel = reels[id], tier = shown[id], gain = Math.round(growth.gains[id]);
      if (id === reviveId) { landReel(reel, id, 0, 1, step, beforeAbilities[id], { fake: true }); await wait(timing.stopGap); continue; }
      if (tier >= 5) {
        audio.stopTicks();
        reel.querySelector('.win').classList.add('slow', 'reach');
        marquee(tier === 6 ? 'リーチ!? 何かが起きる…' : 'リーチ!?', 'reach'); audio.reach(tier === 6);
        await wait(timing.anticipation + (tier === 6 ? 400 : 100), true);
      }
      landReel(reel, id, gain, tier, step, beforeAbilities[id]);
      if (tier >= 5) {
        const label = abilityList().find(a => a.id === id).label;
        marquee(`${label} +${gain}！`, tier === 6 ? 'rush' : 'hit');
        if (tier === 6) await word('覚醒', `${label} +${gain}`, 't6', 1500);
        else await wait(timing.hitHold + 320, true);
      } else await wait(tier === 4 ? timing.stopGap + 160 : timing.stopGap + 70);
    }
    audio.stopTicks();
    if (reviveId) await revive(reels[reviveId], reviveId, Math.round(growth.gains[reviveId]), ids.length - 1, beforeAbilities[reviveId]);
    else if (ids.every(id => tiers[id] >= 2)) { party(5); audio.gold(); await word('全開花', 'すべての能力が大きく伸びた', 'gold', 1600); }

    const afterRating = Math.round(abilityRating(life)), diff = afterRating - beforeRating;
    countUp($('#total-num'), beforeRating, afterRating);
    const delta = $('#total-delta'); delta.textContent = diff > 0 ? `+${diff}` : ''; if (diff > 0) retrigger(delta, 'go');
    const rank = currentRank(), rankEl = $('#rank-num');
    rankEl.innerHTML = rankHTML(rank); if (rank != null && beforeRank != null && rank < beforeRank) retrigger(rankEl, 'up');
    $('#season-box p').outerHTML = tickerHTML(rolled.event.season);
    const [roleText, roleKind] = roleChip(), chip = $('#role-chip'); chip.textContent = roleText; chip.dataset.kind = roleKind;
    const seasons = life.seasons, newTeam = seasons.at(-2)?.team !== seasons.at(-1)?.team;
    let roleNews = '';
    if (ROLE_RANK[roleKind] > ROLE_RANK[beforeRole]) {
      roleNews = ROLE_UP[roleKind]; retrigger(chip, 'pop'); audio.win();
      const c = center(chip); fx.burst(c.x, c.y, { count: 16, colors: roleKind === 'star' ? GOLDS : ['#ff2e4d', '#fff'], speed: 260, life: .6, gravity: 300 });
    } else if (ROLE_RANK[roleKind] < ROLE_RANK[beforeRole] && !newTeam) roleNews = '控えに回った';
    if (growth.rush && growth.rushRemaining === 0) { phone.classList.remove('is-rush'); marquee('成長期RUSH 終了'); audio.rushEnd(); }
    else if (roleNews) marquee(roleNews, roleNews === '控えに回った' ? 'info' : 'up');
    else if (!growth.spike && !ids.some(id => tiers[id] >= 5)) marquee(growth.rush ? '成長期の追い風が吹いている' : ids.some(id => tiers[id] === 4) ? 'グンと伸びた一年' : 'また一歩、うまくなった');
    await sleep(skip ? 150 : 380);
    busy = false; skip = false; button.classList.remove('spinning');
    if (life.phase === 'playing') {
      button.disabled = false; $('#year-main').textContent = displayYear(life.age + 1);
      $('#rail').innerHTML = railHTML(life.age + 1);
    } else { await sleep(700); render(); }
  } catch (error) { busy = false; skip = false; audio.stop(); toast('進行を保存しました。続きを再開します。'); console.error(error); render(); }
}

/* ---------- tournament ---------- */
function jerseyNumber(role, age) {
  if (role === '先発') return POSITIONS[life.position].number.replace(/^0/, '');
  return role === 'ローテーション' ? String(12 + age % 8) : String(19 + age % 9);
}
function renderTournament() {
  const t = life.tournaments.at(-1), season = life.seasons.at(-1), role = season?.role || '控え';
  const number = jerseyNumber(role, life.age), kind = role === '先発' ? 'star' : role === 'ローテーション' ? 'rot' : 'bench';
  phone.classList.remove('is-rush');
  app.innerHTML = `<section class="scr scr-cup"><header class="cup-head"><span class="stage-k">${esc(displayYear(life.age))}</span><h2>${esc(t.label)}</h2><span class="team">${esc(life.team)}</span></header>
    <div class="num" id="num-box"><p>背番号</p><b id="num-val">?</b><span id="num-label">&nbsp;</span></div>
    <ol class="ladder" id="ladder">${t.rounds.map(r => `<li><span>${esc(r.stage)}<br><small>${r.played ? '出場' : '出場なし'}${r.goals ? ` · ${r.goals}G` : ''}${r.assists ? ` · ${r.assists}A` : ''}</small></span><b>—</b><em></em></li>`).join('')}</ol>
    <div class="cup-result" id="cup-result"><b class="${t.wins >= 4 ? 'gold-text' : ''}">${esc(t.teamResult)}</b><small>${esc(t.personalText)}</small></div>
    <p class="tap-hint" id="cup-hint">タップで早送り</p>
    <button class="btn-red cup-btn" id="tournament-next" hidden><b>${life.age === 12 ? '中学のサッカー部へ' : '進路のオファーを見る'}</b></button></section>`;
  $('#tournament-next').onclick = () => { life = finishTournament(life); lastEvent = null; save(); audio.press(); render(); };
  const screen = $('.scr-cup'); let fast = false;
  const hurry = () => { fast = true; }; screen.addEventListener('pointerdown', hurry);
  const w = ms => sleep(fast ? Math.min(ms, 60) : ms);
  (async () => {
    // Jersey-number roulette, then each match lights up in turn until the team falls.
    await w(450); const nb = $('#num-box'), val = $('#num-val'); if (!nb?.isConnected) return;
    audio.drum(); const t0 = performance.now();
    while (performance.now() - t0 < (fast ? 200 : 1350)) { val.textContent = 1 + Math.floor(Math.random() * 30); await sleep(60); }
    val.textContent = number; nb.dataset.kind = kind; $('#num-label').textContent = kind === 'star' ? 'スタメン' : kind === 'rot' ? '途中出場' : 'ベンチ'; retrigger(nb, 'reveal');
    const c = center(val);
    if (kind === 'star') { party(5); audio.gold(); }
    else if (kind === 'rot') { audio.stopReel(2, 4); fx.burst(c.x, c.y, { count: 50, colors: ['#ff2e4d', '#ff9aa8', '#fff'], speed: 480, life: .9 }); flash(); }
    else { audio.stopReel(2, 2); fx.burst(c.x, c.y, { count: 24, colors: ['#4f9bff', '#fff'], speed: 320, life: .7 }); }
    await w(1000);
    const rows = $$('#ladder li');
    for (const [i, r] of t.rounds.entries()) {
      const li = rows[i]; if (!li?.isConnected) return;
      li.classList.add('now'); audio.cupTick(); li.scrollIntoView({ block: 'nearest' }); await w(520); li.classList.remove('now');
      li.querySelector('b').textContent = r.score; li.querySelector('em').textContent = r.win ? 'WIN' : 'LOSE';
      li.classList.add(r.win ? 'won' : 'lose', 'in');
      if (r.win) { audio.win(); const p = center(li.querySelector('em')); fx.burst(p.x, p.y, { count: 10 + i * 4, colors: i >= t.rounds.length - 2 && t.wins >= 4 ? GOLDS : ['#fff', '#9fdcff'], speed: 260, life: .5, gravity: 200 }); await w(230); }
      else { audio.lose(); shake(); await w(500); }
    }
    screen.removeEventListener('pointerdown', hurry); $('#cup-hint')?.remove();
    $('#cup-result')?.classList.add('in');
    if (t.wins >= 8) { party(6); audio.rainbow(); word('全国制覇', t.label, 'rainbow', 1700); }
    else if (t.wins >= 4) { party(5); audio.gold(); word('全国大会', '出場', 'gold', 1500); }
    await sleep(fast ? 250 : 650);
    const next = $('#tournament-next'); if (next) next.hidden = false;
  })();
}

/* ---------- decision ---------- */
function forkCopy() {
  const offers = life.offers, has = id => offers.some(o => o.id === id || o.route === id);
  const score = scoutRating(life).toFixed(1);
  if (has('pro')) { const o = offers.find(x => x.kind === 'pro'); return ['pro', 'PRO OFFER', `${esc(o.category)}のクラブから<br>オファーが届いた`, '「うちで、プロとしてやらないか」']; }
  if (life.age === 15) {
    if (has('youth')) return ['', `スカウト評価 ${score}`, 'Jクラブのユースから<br>声がかかった', '「うちで、プロを目指さないか」'];
    if (has('elite')) return ['', `スカウト評価 ${score}`, '強豪校から<br>スカウトが来た', '「うちで、全国を目指さないか」'];
    return ['plain', `スカウト評価 ${score}`, '地元の高校で<br>新しい春', '「どこにいても、ボールは蹴れる」'];
  }
  if (has('jfl') && life.route !== 'jfl') return ['', `スカウト評価 ${score}`, 'JFLのクラブが<br>見に来ていた', '「全国リーグで、やってみないか」'];
  if (life.age === 18) return ['plain', `スカウト評価 ${score}`, 'ここからが、<br>本当の勝負', '「4年後に、もう一度見せてくれ」'];
  return ['plain', `スカウト評価 ${score}`, 'サッカー人生は、<br>まだ続く', '「次のチャンスは、2年後だ」'];
}
function offerCard(o, wide) {
  const route = o.kind === 'pro' ? 'pro' : o.kind === 'retire' ? 'retire' : o.route;
  const env = o.kind === 'pro' ? 1.1 : CONFIG.routes[o.route]?.environment ?? 1;
  const pips = env >= 1.2 ? 5 : env >= 1.06 ? 4 : env >= .95 ? 3 : 2, hot = env >= 1.1;
  const icon = ICONS[route === 'local' ? 'school' : route] || ICONS.school;
  const stamp = o.kind === 'pro' ? '契約' : o.kind === 'retire' ? '決断' : ['local', 'elite', 'university'].includes(o.route) ? '入部' : '入団';
  const cat = o.kind === 'pro' ? o.category : o.kind === 'retire' ? '' : o.category;
  return `<button class="fcard ${o.kind === 'pro' ? 'pro' : ''} ${o.kind === 'retire' ? 'retire wide' : wide ? 'wide' : ''}" data-offer="${o.id}" style="${ART[o.route] ? `--art:${ART[o.route]}` : ''}">
    <span class="fcard-art">${cat ? `<span class="fcard-cat ${o.kind === 'pro' ? `cat-${esc(o.category)}` : ''}">${esc(cat)}</span>` : ''}${icon}</span>
    <span class="fcard-body"><span class="fcard-name">${esc(o.name)}</span>
      ${o.kind === 'retire' ? '' : `<span class="fcard-row"><em>伸び</em><span class="pips ${hot ? 'hot' : ''}">${Array.from({ length: 5 }, (_, i) => `<i class="${i < pips ? '' : 'off'}"></i>`).join('')}</span></span>`}
      ${o.outlook ? `<span class="fcard-out">${esc(o.outlook)}</span>` : ''}<span class="fcard-note">${esc(o.description)}</span></span>
    <span class="fcard-stamp">${stamp}</span></button>`;
}
function renderDecision() {
  pickedOffer = null; phone.classList.remove('is-rush');
  const [kind, kicker, title, say] = forkCopy();
  const main = life.offers.filter(o => o.kind !== 'retire');
  const stage = life.offers.some(o => o.kind === 'pro') ? 'オファー到着' : life.age === 15 ? '高校進学' : life.age === 18 ? '進路選択' : `${life.age}歳の岐路`;
  app.innerHTML = `<section class="scr scr-fork scroll"><div class="fork-head"><span class="fork-stage">${stage}</span><span class="fork-ov">総合<b>${Math.round(abilityRating(life))}</b></span></div>
    <div class="fork-call ${kind}"><div class="fork-burst" aria-hidden="true"></div>
      <svg class="fork-scout" viewBox="0 0 120 140" aria-hidden="true"><path class="cap" d="M34 40c2-20 14-28 28-28s26 8 28 26c-12-5-44-5-56 2z"/><circle cx="62" cy="52" r="22"/><circle class="glass" cx="53" cy="52" r="7"/><circle class="glass" cx="71" cy="52" r="7"/><path d="M14 140c2-38 22-56 48-56s46 18 48 56z"/><rect class="pad" x="20" y="96" width="34" height="26" rx="3" transform="rotate(-12 37 109)"/></svg>
      <div class="fork-copy"><p class="fork-kicker">${esc(kicker)}</p><h2 class="fork-title">${title}</h2><p class="fork-say">${esc(say)}</p></div></div>
    <div class="fork-cards" id="fork-cards">${life.offers.map(o => offerCard(o, main.length === 1)).join('')}</div>
    <p class="fork-foot">どの道を選んでも、人生は続いていく</p>
    <button class="btn-red fork-btn" id="offer-confirm" disabled><b id="offer-confirm-label">どれかを選んでください</b></button></section>`;
  audio.forkIn(); flash(kind === 'pro' ? 'gold' : ''); if (kind !== 'plain') glow('fx-gold', 1800);
  if (kind === 'pro') { party(5); audio.gold(); }
  else if (kind !== 'plain') setTimeout(() => { const call = $('.fork-call'); if (!call) return; const c = center(call); fx.burst(c.x, c.y, { count: 60, colors: GOLDS, speed: 520, life: 1 }); fx.rain(GOLDS, 40, 'star'); }, 180);
  $$('[data-offer]').forEach(button => button.onclick = () => {
    if (busy || pickedOffer === button.dataset.offer) return;
    pickedOffer = button.dataset.offer; audio.cupTick();
    $$('[data-offer]').forEach(b => { b.classList.toggle('sel', b === button); b.classList.toggle('unsel', b !== button); });
    const o = life.offers.find(x => x.id === pickedOffer), confirm = $('#offer-confirm');
    confirm.disabled = false; retrigger(confirm, 'ready');
    $('#offer-confirm-label').textContent = o.kind === 'retire' ? 'ここで引退する' : o.kind === 'pro' ? 'プロ契約を結ぶ' : `${o.name}に決める`;
  });
  $('#offer-confirm').onclick = async () => {
    if (busy || !pickedOffer) return;
    busy = true; $('#offer-confirm').disabled = true;
    const card = $(`[data-offer="${pickedOffer}"]`), o = life.offers.find(x => x.id === pickedOffer);
    // Persist the choice first; the stamp animation is only presentation.
    life = chooseOffer(life, pickedOffer); lastEvent = null; save(); audio.press(); audio.stamp();
    $$('[data-offer]').forEach(b => { b.classList.remove('sel', 'unsel'); b.classList.add(b === card ? 'picked' : 'lost'); });
    const hot = o.kind === 'pro' || ['elite', 'youth', 'jfl'].includes(o.route), c = center(card);
    fx.burst(c.x, c.y, { count: 50, colors: o.kind === 'retire' ? ['#9aa3c0', '#fff'] : hot ? ['#ff2e4d', '#ffc93c', '#fff'] : ['#2ea8ff', '#9fdcff', '#fff'], speed: 520, life: .9 });
    fx.ring(c.x, c.y, hot ? '#ff2e4d' : '#2ea8ff', 240, 12);
    await sleep(1150); busy = false; flash(); render();
  };
}

/* ---------- contract ---------- */
async function showContract() {
  if (busy) return; busy = true; await audio.unlock(); audio.stop(); clearStage();
  const first = life.firstPro;
  app.innerHTML = `<section class="scr scr-contract"><div><div class="eyebrow">THE MOMENT OF YOUR LIFE</div><h2>届いたのは、<br>一枚の契約書。</h2><p>あの日の少年が、夢の入口に立つ。</p></div></section>`;
  await sleep(timing.contractSilence);
  audio.contract(); flash('gold', true); party(5); shake('xl');
  $('.scr-contract')?.classList.add('out');
  await word('プロサッカー|選手に。', `${first.name} · ${first.category} · ${first.age}歳`, 'gold', timing.contractHold + 600, { kicker: 'FIRST PROFESSIONAL CONTRACT', dim: true, hold: true, long: true });
  life = beginPro(life); save(); busy = false; renderPro(); runPro();
}

/* ---------- pro ---------- */
function proRow(y) {
  const stats = POSITIONS[life.position].stats, big = y.events.some(e => e.kind === 'overseas' || e.kind === 'national');
  const events = [...y.events.map(e => e.text), ...(y.caps ? [`日本代表 ${y.caps}試合出場`] : [])];
  return `<li class="${events.length ? 'turn' : ''} ${big ? 'big' : ''}"><span class="y">${y.age}<small>歳</small></span><span class="club"><i class="cat-${esc(y.category)}">${esc(y.category)}</i>${esc(y.team)}</span>
    <span class="line">${y.appearances}試合 · ${stats.map(([id, label]) => `${y[id]}${label}`).join(' · ')}</span>${events.map(t => `<span class="evt">★ ${esc(t)}</span>`).join('')}</li>`;
}
function proTotalsHTML() {
  const rows = life.seasons.filter(s => s.contract === 'pro'), stats = POSITIONS[life.position].stats;
  const sum = key => rows.reduce((a, y) => a + (y[key] || 0), 0);
  return [['appearances', '出場'], ...stats].map(([id, label]) => `<div><b>${fmt(sum(id))}</b><span>${label}</span></div>`).join('') + `<div><b>${life.caps}</b><span>代表</span></div>`;
}
function renderPro() {
  const rows = life.seasons.filter(s => s.contract === 'pro');
  app.innerHTML = `<section class="scr scr-pro"><header class="pro-head"><b id="pro-year">プロ${Math.max(1, rows.length)}年目</b><span class="age" id="pro-age">${rows.at(-1)?.age ?? life.age}歳</span><span class="team" id="pro-team">${esc(life.team)}</span></header>
    <div><span class="auto-chip">AUTO PLAY · 引退まで自動で進みます</span></div>
    <ol class="pro-list" id="pro-list" aria-live="polite">${rows.map(proRow).join('')}</ol>
    <div class="pro-total" id="pro-total">${proTotalsHTML()}</div>
    <button class="btn-ghost pro-btn" id="fast-pro" aria-pressed="${fastPro}">${fastPro ? 'テンポを戻す' : 'ダイジェストを早送り'}</button></section>`;
  $('#fast-pro').onclick = () => { fastPro = !fastPro; $('#fast-pro').textContent = fastPro ? 'テンポを戻す' : 'ダイジェストを早送り'; $('#fast-pro').setAttribute('aria-pressed', String(fastPro)); };
  const list = $('#pro-list'); list.scrollTop = list.scrollHeight;
}
async function runPro() {
  if (busy) return; busy = true;
  try {
    while (life.phase === 'pro') {
      const step = advanceProYear(life); life = step.state; save();
      const y = step.event, rows = life.seasons.filter(s => s.contract === 'pro');
      const list = $('#pro-list');
      if (!list) { renderPro(); } else {
        list.insertAdjacentHTML('beforeend', proRow(y)); list.scrollTop = list.scrollHeight;
        $('#pro-year').textContent = `プロ${rows.length}年目`; $('#pro-age').textContent = `${y.age}歳`; $('#pro-team').textContent = life.team; $('#pro-total').innerHTML = proTotalsHTML();
      }
      const kinds = y.events.map(e => e.kind);
      if (!fastPro && kinds.includes('overseas')) { audio.rainbow(); party(6); await word('海外移籍', '海を渡り、欧州のクラブへ', 't6', 1500); }
      else if (!fastPro && kinds.includes('national')) { audio.rainbow(); party(6); await word('日本代表', '青いユニフォームに袖を通す', 'blue', 1500); }
      else if (kinds.includes('promotion')) { audio.hit(); flash('gold'); }
      else if (kinds.length) audio.hit(); else audio.season();
      await sleep(fastPro ? 80 : kinds.length ? timing.proTurningPoint : timing.proYear);
    }
    await sleep(500); busy = false; audio.finish(); renderResult();
  } catch (error) { busy = false; audio.stop(); console.error(error); toast('続きは自動保存されています。再読み込みで再開できます。'); }
}

/* ---------- result ---------- */
function renderResult() {
  clearStage();
  const r = resultOf(life), profile = POSITIONS[r.position], tier = cardTier(r);
  const accent = { n: '#c9cfe6', r: '#8fc1ff', sr: '#ffd54a', ssr: '#fff35c', ur: '#ffffff' }[tier];
  if (imageURL) { URL.revokeObjectURL(imageURL); imageURL = null; }
  pngPromise = createCardPNG({ ...r, lives: lives(), rating: Math.round(abilityRating(life)) });
  // Attach immediately so a failed export never becomes an unhandled rejection.
  pngPromise.catch(() => {});
  const stats = [['appearances', '通算出場'], ...profile.stats];
  const hist = r.path.filter(p => p.route !== 'elementary').slice(-5);
  const after = r.moments.at(-1);
  app.innerHTML = `<section class="scr scr-result scroll">
    <article class="card" id="result-card" data-tier="${tier}"><div class="card-in">
      <div class="card-art" aria-hidden="true">${jerseySVG(profile.number, r.position)}</div><div class="card-holo" aria-hidden="true"></div>
      <div class="card-top"><span>サッカー人生スロット</span><span class="card-tier">${tier.toUpperCase()}</span><span class="card-life">${lives()}回目の人生</span></div>
      <div class="card-hero">${emblemSVG(tier)}<div><h2 class="card-title">${titleParts(r.title).map(esc).join('<br>')}</h2><p class="card-name"><span>${esc(r.name)}</span><span>${r.position}</span></p></div></div>
      <div class="card-score"><div class="cs"><span>総合</span><b>${Math.round(abilityRating(life))}</b></div><div class="cs cs-rank"><span>生涯 · 同世代${fmt(r.cohort)}人中（推定）</span><b>${fmt(r.rank)}<small>位</small></b></div></div>
      <div class="card-mid">${radarSVG(profile.abilities, r.abilities, accent)}<ul class="card-abil">${profile.abilities.map(a => `<li><span>${esc(shortLabel(a))}</span><b class="g-${gradeOf(r.abilities[a.id])}">${gradeOf(r.abilities[a.id])}</b><em>${Math.round(r.abilities[a.id])}</em></li>`).join('')}</ul></div>
      <ol class="card-hist">${hist.map(p => `<li class="${p.kind === 'pro' ? 'pro' : ''}"><time>${p.age}歳</time><span>${esc(p.text)}</span></li>`).join('')}</ol>
      <div class="card-stat">${stats.map(([key, label]) => `<div><b>${fmt(r.totals[key])}</b><span>${label}</span></div>`).join('')}</div>
      <div class="card-foot"><span>${esc(r.curve)} · ${r.age}歳で引退 · プロ${r.proYears}年 · 代表${r.caps}</span><span>最高到達 <span class="stage">${esc(r.highest)}</span></span></div>
    </div></article>
    ${after ? `<p class="after">その後 ― ${esc(after.text)}</p>` : ''}
    <div class="res-actions"><a class="btn-ghost" id="share-x" href="${esc(shareURL(r))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" d="M3 3h5.6l4.2 5.7L17.7 3H21l-6.6 7.6L22 21h-5.6l-4.6-6.2L6.4 21H3l7.2-8.3z"/></svg>でシェア</a><button class="btn-ghost" id="save-png">画像を保存</button></div>
    <div id="png-fallback" class="png-fallback" hidden></div>
    <button class="btn-red res-again" id="again-button"><b>もう1回</b><small>${lives() + 1}回目の人生へ</small></button>
    <details class="result-detail"><summary>能力とキャリアの全記録</summary><p>成長タイプ：${esc(r.curve)} / キャリアスコア：${fmt(r.score)}</p>
      <p>プロ通算 ${r.proTotals.appearances}試合 / ${profile.stats.map(([id, label]) => `${r.proTotals[id]}${label}`).join(' · ')}</p>
      <div class="career-table-wrap"><table><thead><tr><th>年齢</th><th>所属・カテゴリ</th><th>出場</th>${profile.stats.map(([, label]) => `<th>${label}</th>`).join('')}</tr></thead><tbody>${r.seasons.map(y => `<tr><td>${y.age}</td><td>${esc(y.team)}<br>${y.category} · ${y.contract === 'pro' ? 'プロ' : 'アマ'}</td><td>${y.appearances}</td>${profile.stats.map(([id]) => `<td>${y[id]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      ${r.tournaments.map(t => `<p>${t.age}歳：${esc(t.teamResult)}<br>${esc(t.personalText)}</p>`).join('')}
      <p>年間成績と大会成績は別集計です。プレイ中の順位は同じ年齢時点の同世代との比較、結果の順位は引退までの生涯での比較です。どちらも架空の同世代との推定です。<br>再現用シード：${life.seed}</p></details><div class="res-foot"></div></section>`;
  audio.cardIn(tier);
  setTimeout(() => {
    const card = $('#result-card'); if (!card) return;
    if (tier === 'ssr' || tier === 'ur') { party(6); audio.rainbow(); } else if (tier === 'sr') { party(5); audio.gold(); }
    else { const c = center(card); fx.burst(c.x, c.y * .7, { count: 30, colors: ['#fff', '#9fdcff'], speed: 400, life: .8 }); }
  }, reduced ? 0 : 780);
  $('#save-png').onclick = async () => {
    const button = $('#save-png'); button.disabled = true; button.textContent = '画像を作成中…';
    try {
      const blob = await pngPromise;
      if (!imageURL) imageURL = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = imageURL; anchor.download = `soccer-life-${life.seed}.png`; document.body.append(anchor); anchor.click(); anchor.remove();
      const fallback = $('#png-fallback'); fallback.hidden = false; fallback.innerHTML = `<p>保存できない場合は、画像を長押しして保存できます。</p><img src="${imageURL}" alt="${esc(r.name)}のキャリアカード">`;
      toast('キャリアカードをPNGにしました。');
    } catch { toast('画像の作成に失敗しました。もう一度お試しください。'); pngPromise = createCardPNG({ ...r, lives: lives(), rating: Math.round(abilityRating(life)) }); pngPromise.catch(() => {}); }
    finally { button.disabled = false; button.textContent = '画像を保存'; }
  };
  $('#again-button').onclick = () => { bumpLives(); audio.press(); renderSetup(); };
  // The card tilts toward the pointer and its holo glare follows it.
  const card = $('#result-card');
  card.addEventListener('pointermove', e => {
    const b = card.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height));
    card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    card.style.setProperty('--ry', `${((x - .5) * 14).toFixed(2)}deg`); card.style.setProperty('--rx', `${((.5 - y) * 10).toFixed(2)}deg`);
  });
  card.addEventListener('pointerleave', () => { ['--rx', '--ry'].forEach(k => card.style.setProperty(k, '0deg')); card.style.setProperty('--mx', '50%'); card.style.setProperty('--my', '30%'); });
}
function showHistory() {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `<div class="dialog-head"><span class="eyebrow">YOUR JOURNEY</span><button class="text-button">閉じる</button></div><h2>${esc(life.name)}の歩み</h2>${life.path.map(p => `<p>${p.age}歳 · ${esc(p.text)}</p>`).join('')}${life.tournaments.map(t => `<p>${t.age}歳 · ${esc(t.teamResult)}<br>${esc(t.personalText)}</p>`).join('')}`;
  document.body.append(dialog); dialog.querySelector('button').onclick = () => dialog.close(); dialog.onclose = () => dialog.remove(); dialog.showModal();
}
function render() {
  if (!life) return renderSetup();
  if (life.phase === 'playing') renderGame();
  else if (life.phase === 'tournament') renderTournament();
  else if (life.phase === 'decision') renderDecision();
  else if (life.phase === 'contract') showContract();
  else if (life.phase === 'pro') { renderPro(); runPro(); }
  else renderResult();
}
$('#about-button').onclick = () => $('#about-dialog').showModal();
$('#close-about').onclick = () => $('#about-dialog').close();
$('#sound-button').onclick = async () => {
  const on = await audio.toggle(), b = $('#sound-button');
  b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `サウンドを${on ? 'オフ' : 'オン'}にする`); b.querySelector('.sr-only').textContent = on ? 'ON' : 'OFF';
  if (on) audio.press();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.stop(); });
document.addEventListener('keydown', e => { if (e.code === 'Space' && life?.phase === 'playing' && !busy && !document.querySelector('dialog[open]') && !['INPUT', 'BUTTON', 'TEXTAREA'].includes(document.activeElement?.tagName)) { e.preventDefault(); spin(); } });
renderSetup();
