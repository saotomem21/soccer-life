import { CONFIG } from '../core/config.js';
import { POSITIONS } from '../data/positions.js';
import { createLife, advanceYear, finishTournament, chooseOffer, beginPro, advanceProYear, yearLabel, abilityRating, scoutRating, resultOf } from '../core/engine.js';
import { StadiumAudio } from './audio.js';
import { createCardPNG, shareURL, titleParts } from './card.js';

const $ = selector => document.querySelector(selector), app = $('#app'), audio = new StadiumAudio();
const STORAGE_KEY = 'soccer-life:v1';
let life = null, busy = false, selectedPosition = 'MF', lastEvent = null, fastPro = false, imageURL = null, pngPromise = null, toastTimer;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const timing = CONFIG.presentation;
const sleep = ms => new Promise(resolve => setTimeout(resolve, reduced ? Math.min(ms,80) : ms));
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = number => Math.round(number).toLocaleString('ja-JP');
const abilityList = () => POSITIONS[life.position].abilities;

function toast(message) { $('#toast').textContent=message; $('#toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3000); }
function savedLife() {
  try {
    const s=JSON.parse(localStorage.getItem(STORAGE_KEY));
    if(s?.version===1 && POSITIONS[s.position] && ['playing','tournament','decision','contract','pro','done'].includes(s.phase) && Array.isArray(s.seasons) && s.abilities && typeof s.rng==='number' && s.age>=6 && s.age<=39) return s;
  } catch {}
  return null;
}
function save() { try { localStorage.setItem(STORAGE_KEY,JSON.stringify(life)); } catch { toast('このブラウザでは途中保存ができません。画面を閉じずに遊べます。'); } }
function top() { if(window.innerWidth<=760) window.scrollTo({top:0,behavior:'instant'}); }
function statsHTML(season, includeStarts=false) {
  const stats=[['appearances','出場'],...POSITIONS[life.position].stats];
  if(includeStarts) stats.splice(1,0,['starts','先発']);
  return stats.map(([id,label])=>`<div class="stat"><b>${fmt(season[id])}</b><span>${label}</span></div>`).join('');
}
function headHTML() {
  return `<div class="player-head"><div class="player-identity"><span class="position-badge">${life.position}</span><div><div class="player-name">${esc(life.name)}</div><div class="player-team">${esc(life.team)}${life.route==='jfl'?' · アマチュア':''}</div></div></div><div class="overall"><small>OVERALL</small><b>${Math.round(abilityRating(life))}</b></div></div>`;
}

function renderSetup() {
  const saved=savedLife();busy=false;lastEvent=null;audio.stop();
  app.innerHTML=`<div class="screen setup-screen"><div class="setup-head"><div class="eyebrow">YOUR FOOTBALL, YOUR LIFE.</div><h2>サッカー人生<br>スロット<span style="color:var(--lime)">.</span></h2><p class="screen-lead">1タップで、1年分の未来。<br>小さなグラウンドから、物語をはじめよう。</p><span class="edition-tag">小1から引退まで · 1周 約3〜5分</span></div>
    ${saved?`<div class="resume"><p>${esc(saved.name)} · ${saved.age}歳 ${saved.phase==='done'?'のキャリアカード':'から再開できます'}</p><button class="secondary" id="resume-button">${saved.phase==='done'?'前の結果を見る':'続きから遊ぶ'}</button></div>`:''}
    <form id="create-form"><label class="field-label" for="player-name">選手の名前 <small>12文字まで</small></label><input id="player-name" name="playerName" maxlength="12" autocomplete="off" enterkeyhint="done" placeholder="青空 ハル" aria-label="選手の名前">
    <span class="field-label" id="position-label">ポジション <small>どこで夢を見る？</small></span><div class="position-picker" role="group" aria-labelledby="position-label">${Object.entries(POSITIONS).map(([id,p])=>`<button type="button" class="position" data-position="${id}" aria-pressed="${id===selectedPosition}"><strong>${id}</strong><small>${p.name}</small></button>`).join('')}</div><p class="position-concept" id="position-concept">${POSITIONS[selectedPosition].concept}</p>
    <button type="submit" class="primary" id="start-button">この選手ではじめる <small>KICK OFF</small></button><p class="setup-note">才能はまだ、誰も知らない。<br>途中の人生は、このブラウザに自動保存されます。</p></form></div>`;
  if(saved) $('#resume-button').onclick=()=>{life=saved;render();};
  document.querySelectorAll('[data-position]').forEach(button=>button.onclick=()=>{
    selectedPosition=button.dataset.position;document.querySelectorAll('[data-position]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('#position-concept').textContent=POSITIONS[selectedPosition].concept;$('#jersey-number').textContent=POSITIONS[selectedPosition].number;
  });
  $('#create-form').onsubmit=async e=>{
    e.preventDefault();
    const seed=new URLSearchParams(location.search).get('seed') ?? crypto.getRandomValues(new Uint32Array(1))[0];
    life=createLife({name:$('#player-name').value,position:selectedPosition,seed});
    // Numeric replay seeds should map to the same engine seed used by the simulator.
    if(/^\d+$/.test(String(seed))) life=createLife({name:$('#player-name').value,position:selectedPosition,seed:Number(seed)});
    save();await audio.unlock();audio.press();render();top();
  };
}
function renderGame(growth=null, currentAge=null) {
  const age=currentAge??life.age+1, before=growth?.before||life.abilities, latest=life.seasons.at(-1);
  app.innerHTML=`<div class="screen game-screen ${life.rush>0?'rush':''}">${headHTML()}<div class="year-head"><h2>${esc(yearLabel(age))}</h2><span class="age">${age}歳のシーズン</span></div>
    <div class="year-steps" aria-label="高校年代までの進行">${Array.from({length:12},(_,i)=>`<i class="${life.age>=i+7?'done':age===i+7?'current':''}"></i>`).join('')}</div>
    <div class="slot-status" role="status" aria-live="polite"><strong id="slot-message">${life.rush>0?'成長期が続いている。':growth?'未来が、動き出す。':'次の1年、どんな自分になる？'}</strong><span id="rush-label" class="rush-status">${life.rush>0?`成長期 あと${life.rush}年`:''}</span></div>
    <div class="reels ${life.rush>0?'is-rush':''}">${abilityList().map(a=>`<div class="reel" data-ability="${a.id}" aria-label="${a.label} ${Math.round(before[a.id])}"><div class="reel-top"><span>${a.short}</span><span class="reel-current" hidden>${Math.round(before[a.id])}</span></div><div class="reel-window"><div class="reel-value">${Math.round(before[a.id])}</div></div><span class="reel-gain">${lastEvent&&!growth?`${lastEvent.growth.gains[a.id]>=0?'+':''}${Math.round(lastEvent.growth.gains[a.id])}`:'—'}</span><div class="reel-label">${a.label}</div></div>`).join('')}</div>
    <div class="season-box" id="season-box">${latest&&!growth?seasonHTML(latest):'<p class="spin-prompt">8つの能力が、あなたの武器になる。<br>1タップで、成長とその年の成績を抽選。</p>'}</div>
    <div class="spin-control"><button class="primary" id="spin-button" ${busy?'disabled':''}><img class="ball-mini" src="./assets/ball.svg" alt=""><span>${busy?'1年を回しています':'1年を回す'}</span><small>${yearLabel(age)}</small></button></div>
    <div class="sub-controls"><span>成績・進路は自動保存</span><button class="text-button" id="history-button">これまでの歩み</button></div></div>`;
  $('#spin-button').onclick=spin;
  $('#history-button').onclick=showHistory;
}
function seasonHTML(season) {
  return `<div class="section-label"><span>${esc(yearLabel(season.age))} の記録</span><span>${season.role} · ${season.starts}先発</span></div><div class="season-stats">${statsHTML(season)}</div><p class="season-note">${season.appearances} / ${season.games}試合出場 · ${season.performance>.75?'ピッチで強い存在感を示した。':season.role==='控え'?'限られた時間で、次の出番を待った。':'積み重ねた経験が、次の年につながる。'}</p>`;
}
async function announce(kicker,title,subtitle,kind='green',duration=1000) {
  const overlay=$('#announcement');overlay.className=`announcement ${kind}`;
  overlay.innerHTML=`<div class="burst-lines"></div><div class="reveal"><div class="eyebrow">${esc(kicker)}</div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div>`;overlay.hidden=false;
  await sleep(duration);overlay.hidden=true;
}
async function spin() {
  if(busy||life?.phase!=='playing')return;
  busy=true;await audio.unlock();audio.press();
  try {
    const rolled=advanceYear(life);life=rolled.state;save();lastEvent=rolled.event;
    const growth=rolled.event.growth;renderGame(growth,life.age);
    $('.game-screen').classList.add('busy');
    if(growth.startsRush){audio.rush();await announce('GROWTH SEASON','成長期、開幕。','しばらくの間、8つの能力が伸びやすくなる。','green',timing.rushHold);}
    const reels=[...document.querySelectorAll('.reel')];
    reels.forEach(reel=>{reel.classList.add('spinning');reel.querySelector('.reel-value').textContent='+2';reel.querySelector('.reel-gain').textContent='';});
    audio.startSpin();await sleep(timing.spinLead);
    const ids=abilityList().map(a=>a.id).sort((a,b)=>(a===growth.spike?1:0)-(b===growth.spike?1:0));
    for(const [index,id] of ids.entries()) {
      const reel=document.querySelector(`[data-ability="${id}"]`),gain=Math.round(growth.gains[id]);
      if(id===growth.spike){$('.game-screen').classList.add('anticipating');reel.classList.add('reach');$('#slot-message').textContent='その才能が、目を覚ます。';audio.anticipation();await sleep(timing.anticipation);}
      reel.classList.remove('spinning','reach');reel.classList.add('landed');
      const currentValue=Math.round(life.abilities[id]);
      reel.querySelector('.reel-current').textContent=currentValue;
      reel.querySelector('.reel-current').hidden=false;
      reel.querySelector('.reel-value').textContent=`${gain>=0?'+':''}${gain}`;
      reel.querySelector('.reel-gain').textContent='';
      reel.setAttribute('aria-label',`${abilityList().find(a=>a.id===id).label} ${currentValue} ${gain>=0?'プラス':''}${gain}`);
      audio.stopReel(index,gain);
      if(id===growth.spike){reel.classList.add('hit');audio.hit();$('#slot-message').textContent=`${abilityList().find(a=>a.id===id).label}、ブレイクスルー！`;await sleep(timing.hitHold);}
      else await sleep(timing.stopGap);
    }
    audio.stopTicks();$('#season-box').innerHTML=seasonHTML(rolled.event.season);
    await sleep(100);busy=false;
    if(life.phase==='playing'){
      $('#spin-button').disabled=false;$('#spin-button span').textContent='次の1年を回す';$('#spin-button small').textContent=yearLabel(life.age+1);
      $('.game-screen').classList.remove('busy','anticipating');
      if(!growth.spike)$('#slot-message').textContent=growth.rush?'この1年、成長期の追い風。':'また一歩、うまくなった。';
    } else {await sleep(300);render();top();}
  } catch(error){busy=false;audio.stop();toast('進行を保存しました。続きを再開します。');console.error(error);render();}
}
function renderTournament() {
  const t=life.tournaments.at(-1);
  app.innerHTML=`<div class="screen"><div class="eyebrow">THE LAST TOURNAMENT</div><h2 class="tournament-title">${esc(t.label)}</h2><p class="screen-lead">${esc(life.team)} · ${life.age}歳</p><ol class="tournament-rounds">${t.rounds.map((r,i)=>`<li style="animation-delay:${reduced?0:i*.16}s"><span>${r.stage}<br><small>${r.played?'出場':'出場なし'}</small></span><b>${r.score}</b><span class="${r.win?'win':''}">${r.win?'WIN':'LOSE'}</span></li>`).join('')}</ol><div class="tournament-summary"><div class="section-label">チームの結果</div><h3>${esc(t.teamResult)}</h3><div class="section-label">あなたの活躍</div><p>${esc(t.personalText)}</p><small>チームの勝ち上がりと個人の活躍を、それぞれ記録。</small></div><button class="primary" id="tournament-next">${life.age===12?'中学のサッカー部へ':'進路のオファーを見る'}</button></div>`;
  $('#tournament-next').onclick=()=>{life=finishTournament(life);lastEvent=null;save();audio.press();render();top();};
}
function renderDecision() {
  const pro=life.offers.some(o=>o.kind==='pro');
  app.innerHTML=`<div class="screen"><div class="eyebrow">${life.age} YEARS OLD / THE NEXT CHAPTER</div><h2 class="screen-title" style="margin-top:14px">${pro?'その努力に、オファーが届いた。':life.age===15?'次は、どこで夢を見る？':'サッカー人生は、<br>まだ続く。'}</h2><p class="screen-lead">${life.age===15?'進む場所で、出場機会と育つ環境が変わります。':'届いたオファーから、あなたの次の道を。'}</p><div class="offer-list">${life.offers.map(o=>`<button class="offer ${o.kind==='pro'?'pro-offer':''} ${o.kind==='retire'?'retire-offer':''}" data-offer="${o.id}"><span class="offer-kind">${o.kind==='pro'?`${o.category} · PRO CONTRACT`:o.kind==='retire'?'YOUR CHOICE':`${o.category} · ${life.age===15?'NEXT STAGE':'AMATEUR'}`}</span><h3>${esc(o.name)}</h3><p>${esc(o.description)}</p>${o.outlook?`<span class="outlook">見込み：${o.outlook}</span>`:''}</button>`).join('')}</div><p class="scout-note">スカウト評価 ${scoutRating(life).toFixed(1)}<br>ポジションに必要な能力、出場機会、実戦での活躍を評価。先発・控えの見込みは保証ではありません。</p></div>`;
  document.querySelectorAll('[data-offer]').forEach(button=>button.onclick=()=>{
    if(busy)return;
    life=chooseOffer(life,button.dataset.offer);lastEvent=null;save();audio.press();render();top();
  });
}
async function showContract() {
  if(busy)return;busy=true;await audio.unlock();audio.stop();
  const first=life.firstPro;
  app.innerHTML=`<div class="screen contract-screen"><div class="eyebrow" style="justify-content:center">THE MOMENT OF YOUR LIFE</div><h2>届いたのは、<br>一枚の契約書。</h2><p>あの日の少年が、夢の入口に立つ。</p></div>`;
  await sleep(timing.contractSilence);
  audio.contract();await announce('FIRST PROFESSIONAL CONTRACT','プロサッカー選手に。',`${first.name} · ${first.category} · ${first.age}歳`,'gold',timing.contractHold);
  life=beginPro(life);save();busy=false;renderPro();runPro();
}
function proRow(y) {
  const stats=POSITIONS[life.position].stats;
  return `<div class="pro-row"><div class="pro-row-header"><strong>${y.age}歳 · ${y.category}</strong><span>${esc(y.team)}</span></div><p>${y.appearances}試合 / ${stats.map(([id,label])=>`${y[id]}${label}`).join(' · ')}</p>${y.events.map(e=>`<span class="pro-event">${esc(e.text)}</span>`).join('')}${y.caps?`<span class="pro-event">日本代表 ${y.caps}試合出場</span>`:''}</div>`;
}
function renderPro() {
  const rows=life.seasons.filter(s=>s.contract==='pro'),latest=rows.at(-1);
  app.innerHTML=`<div class="screen"><div class="pro-top"><h2>夢の、その先へ。</h2><span class="auto-chip">AUTO PLAY</span></div><p class="screen-lead">プロとしての季節が、自動で進みます。</p><div class="pro-current"><div class="year-large">${latest?.age??life.age}<small>歳</small></div><h3>${esc(life.team)}</h3><div class="season-stats">${latest?statsHTML(latest):'<span class="screen-lead">新しいユニフォームに、袖を通す。</span>'}</div></div><div class="section-label">PROFESSIONAL CAREER</div><div class="pro-feed" aria-live="polite">${rows.map(proRow).join('')}</div><div class="pro-actions"><button class="secondary" id="fast-pro" aria-pressed="${fastPro}">${fastPro?'テンポを戻す':'ダイジェストを早送り'}</button></div></div>`;
  $('#fast-pro').onclick=()=>{fastPro=!fastPro;$('#fast-pro').textContent=fastPro?'テンポを戻す':'ダイジェストを早送り';$('#fast-pro').setAttribute('aria-pressed',String(fastPro));};
  const feed=$('.pro-feed');feed.scrollTop=feed.scrollHeight;
}
async function runPro() {
  if(busy)return;busy=true;
  try {
    while(life.phase==='pro') {
      const step=advanceProYear(life);life=step.state;save();renderPro();
      if(step.event.events.some(e=>e.kind==='overseas'||e.kind==='national'))audio.hit();else audio.season();
      await sleep(fastPro?80:step.event.events.length?timing.proTurningPoint:timing.proYear);
    }
    await sleep(500);busy=false;audio.finish();renderResult();top();
  } catch(error){busy=false;audio.stop();console.error(error);toast('続きは自動保存されています。再読み込みで再開できます。');}
}
function renderResult() {
  const r=resultOf(life),profile=POSITIONS[r.position];
  const cardStats=[['appearances','通算出場'],...profile.stats];
  if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null;}
  pngPromise=createCardPNG(r);
  // Attach immediately so a failed export never becomes an unhandled rejection.
  pngPromise.catch(()=>{});
  const moments=r.moments.length>2?[r.moments[0],r.moments.at(-1)]:r.moments;
  app.innerHTML=`<div class="screen result-screen"><div class="result-intro"><span>ひとつの人生が、ここに。</span><span>CAREER COMPLETE</span></div><article class="result-card" id="result-card"><div class="card-eyebrow">SOCCER LIFE. / YOUR CAREER ARCHIVE</div><h2 class="result-title">${titleParts(r.title).map(esc).join('<br>')}</h2><div class="result-player"><div><b>${esc(r.name)}</b><small>${r.age}歳で引退 · ${r.curve}</small></div><span class="position-badge">${r.position}</span></div><div class="card-rank"><div><div class="label">同世代順位</div><b>${fmt(r.rank)}<small>位</small></b><div class="rank-total">/ ${fmt(r.cohort)}人 · ゲーム内推定</div></div><div><div class="label">最高到達</div><div class="stage">${r.highest}</div></div></div><div class="card-totals">${cardStats.map(([key,label])=>`<div class="stat"><b>${fmt(r.totals[key])}</b><span>${label}</span></div>`).join('')}</div><div class="card-section-label">歩いてきた道</div><ol class="card-path">${r.path.filter(p=>p.route!=='elementary').map(p=>`<li><time>${p.age}歳</time><span>${esc(p.text)}</span></li>`).join('')}</ol><div class="card-section-label">忘れられない瞬間</div>${moments.map(m=>`<p class="card-moment">${m.age}歳 · ${esc(m.text)}</p>`).join('')}<div class="card-bottom"><span>PRO ${r.proYears} YEARS / ${r.proTotals.appearances} APPS</span><span>JAPAN ${r.caps} CAPS</span></div></article>
    <div class="result-actions"><button class="primary" id="save-png">PNGで保存</button><a class="secondary" id="share-x" href="${esc(shareURL(r))}" target="_blank" rel="noopener noreferrer">Xで結果をシェア</a></div><div id="png-fallback" class="png-fallback" hidden></div><button class="again-button" id="again-button">もうひとつの人生をはじめる</button>
    <details class="result-detail"><summary>能力とキャリアの全記録</summary><p>成長タイプ：${r.curve} / キャリアスコア：${fmt(r.score)}</p><div class="ability-table">${profile.abilities.map(a=>`<div><span>${a.label}</span><b>${Math.round(r.abilities[a.id])}</b></div>`).join('')}</div><p style="margin-top:18px">プロ通算 ${r.proTotals.appearances}試合 / ${profile.stats.map(([id,label])=>`${r.proTotals[id]}${label}`).join(' · ')}</p><div class="career-table-wrap"><table><thead><tr><th>年齢</th><th>所属・カテゴリ</th><th>出場</th>${profile.stats.map(([,label])=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${r.seasons.map(y=>`<tr><td>${y.age}</td><td>${esc(y.team)}<br>${y.category} · ${y.contract==='pro'?'プロ':'アマ'}</td><td>${y.appearances}</td>${profile.stats.map(([id])=>`<td>${y[id]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${r.tournaments.map(t=>`<p style="margin-top:14px">${t.age}歳：${t.teamResult}<br>${t.personalText}</p>`).join('')}<p style="margin-top:18px">年間成績と大会成績は別集計です。順位は架空の同世代との推定比較です。<br>再現用シード：${life.seed}</p></details></div>`;
  $('#save-png').onclick=async()=>{
    const button=$('#save-png');button.disabled=true;button.textContent='画像を作成中…';
    try {
      const blob=await pngPromise;
      if(!imageURL)imageURL=URL.createObjectURL(blob);
      const anchor=document.createElement('a');anchor.href=imageURL;anchor.download=`soccer-life-${life.seed}.png`;document.body.append(anchor);anchor.click();anchor.remove();
      const fallback=$('#png-fallback');fallback.hidden=false;fallback.innerHTML=`<p>保存できない場合は、画像を長押しして保存できます。</p><img src="${imageURL}" alt="${esc(r.name)}のキャリアカード">`;
      toast('キャリアカードをPNGにしました。');
    } catch { toast('画像の作成に失敗しました。もう一度お試しください。');pngPromise=createCardPNG(r);pngPromise.catch(()=>{}); }
    finally{button.disabled=false;button.textContent='PNGで保存';}
  };
  $('#again-button').onclick=()=>{renderSetup();top();};
}
function showHistory() {
  const dialog=document.createElement('dialog');
  dialog.innerHTML=`<div class="dialog-head"><span class="eyebrow">YOUR JOURNEY</span><button class="text-button">閉じる</button></div><h2>${esc(life.name)}の歩み</h2>${life.path.map(p=>`<p>${p.age}歳 · ${esc(p.text)}</p>`).join('')}${life.tournaments.map(t=>`<p>${t.age}歳 · ${t.teamResult}<br>${t.personalText}</p>`).join('')}`;
  document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();
}
function render() {
  if(!life)return renderSetup();
  if(life.phase==='playing')renderGame();
  else if(life.phase==='tournament')renderTournament();
  else if(life.phase==='decision')renderDecision();
  else if(life.phase==='contract')showContract();
  else if(life.phase==='pro'){renderPro();runPro();}
  else renderResult();
}
$('#about-button').onclick=()=>$('#about-dialog').showModal();
$('#close-about').onclick=()=>$('#about-dialog').close();
$('#sound-button').onclick=async()=>{const on=await audio.toggle();$('#sound-button').setAttribute('aria-pressed',String(on));$('#sound-button').setAttribute('aria-label',`サウンドを${on?'オフ':'オン'}にする`);$('#sound-button span').textContent=on?'ON':'OFF';if(on)audio.press();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.stop();});
document.addEventListener('keydown',e=>{if(e.code==='Space'&&life?.phase==='playing'&&!busy&&!document.querySelector('dialog[open]')&&!['INPUT','BUTTON','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();spin();}});
renderSetup();
