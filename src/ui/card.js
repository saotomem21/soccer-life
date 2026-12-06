import { POSITIONS } from '../data/positions.js';
export function shareText(r) {
  const stats = POSITIONS[r.position].stats;
  return `私のサッカー人生は「${r.title}」。${r.name} / ${r.position} / ${r.age}歳で引退。最高到達 ${r.highest}、通算${r.totals.appearances}試合・${r.totals[stats[0][0]]}${stats[0][1]}。同世代${r.cohort.toLocaleString()}人中${r.rank.toLocaleString()}位（ゲーム内推定）。 #サッカー人生スロット`;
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

export async function createCardPNG(r) {
  if (document.fonts?.ready) await document.fonts.ready;
  const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1550;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Canvas is unavailable');
  const sans = '"Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif', mono = 'Arial,sans-serif';
  const ink = '#163323', muted = '#516b48';
  const write = (text,x,y,size=28,color=ink,weight=500,font=sans) => { c.fillStyle=color; c.font=`${weight} ${size}px ${font}`; c.fillText(String(text),x,y); };
  const line = y => { c.strokeStyle='#16332330'; c.lineWidth=2; c.beginPath(); c.moveTo(76,y); c.lineTo(1004,y); c.stroke(); };
  const wrap = (text,width,size,weight=500) => {
    c.font=`${weight} ${size}px ${sans}`; const lines=[]; let row='';
    for (const char of Array.from(text)) { if (c.measureText(row+char).width>width && row) {lines.push(row);row=char;} else row+=char; }
    if (row) lines.push(row); return lines;
  };
  const titleLines=titleParts(r.title).flatMap(line=>wrap(line,920,74,900));
  const path=r.path.filter(p=>p.route && p.route!=='elementary');
  const pathRows=path.map(p=>({ ...p, rows:wrap(p.text,825,24) }));
  const moment=r.moments.find(m=>m.kind==='national') || r.moments.find(m=>m.kind==='overseas') || r.moments[0];
  const momentRows=moment?wrap(`${moment.age}歳  ${moment.text}`,918,23):[];
  // Measure before drawing so long club names and later-career routes never clip.
  const contentEnd=746+titleLines.length*94+pathRows.reduce((sum,p)=>sum+p.rows.length*32+10,0)+46+momentRows.length*32;
  canvas.height=Math.max(1550,Math.ceil(Math.max(contentEnd+35,1220)+260));
  const gradient=c.createLinearGradient(0,0,1080,canvas.height); gradient.addColorStop(0,'#edf3dd');gradient.addColorStop(1,'#dce8c6');c.fillStyle=gradient;c.fillRect(0,0,1080,canvas.height);
  c.fillStyle='#173e2b';c.fillRect(0,0,1080,22);c.fillStyle='#d5ff56';c.fillRect(0,0,290,22);
  c.save();c.strokeStyle='#24482b12';c.lineWidth=3;c.strokeRect(790,50,400,470);c.beginPath();c.arc(990,285,140,0,Math.PI*2);c.stroke();c.restore();
  write('SOCCER LIFE.   /   YOUR CAREER ARCHIVE',76,88,23,muted,700,mono);
  titleLines.forEach((line,i)=>write(line,76,195+i*94,74,ink,900));
  let y=205+titleLines.length*94;
  line(y);y+=67;
  write(r.name,76,y,44,ink,800);write(r.position,880,y,52,ink,900,mono);
  write(`${r.age}歳で引退  /  ${r.curve}  /  最高到達 ${r.highest}`,76,y+45,25,muted);y+=78;line(y);y+=56;
  write('同世代順位',76,y,24,muted);write('CAREER RANK',740,y,20,muted,700,mono);y+=65;
  write(r.rank.toLocaleString(),76,y,64,ink,900,mono);write(`位 / ${r.cohort.toLocaleString()}人`,340,y,26,muted);
  write('ゲーム内の推定順位',740,y,21,muted);y+=40;line(y);y+=52;
  const stats=[['appearances','通算出場'],...POSITIONS[r.position].stats];
  stats.forEach(([key,label],i)=>{write(r.totals[key].toLocaleString(),76+i*320,y,59,ink,900,mono);write(label,76+i*320,y+37,24,muted);});y+=73;
  write(`プロ ${r.proYears}年・${r.proTotals.appearances}試合  /  日本代表 ${r.caps}試合`,76,y,23,muted);y+=30;line(y);y+=43;
  write('歩いてきた道',76,y,24,muted,700);y+=37;
  for (const p of pathRows) {
    write(`${p.age}歳`,76,y,22,muted);
    p.rows.forEach((row,i)=>write(row,170,y+i*32,24));y+=32*p.rows.length+10;
  }
  y+=10;write('忘れられない瞬間',76,y,24,muted,700);y+=36;
  for(const row of momentRows){write(row,76,y,23);y+=32;}
  y=Math.max(y+35,1220);line(y-18);
  POSITIONS[r.position].abilities.forEach((a,i)=>{
    const x=76+(i%2)*480, yy=y+25+Math.floor(i/2)*44;
    write(a.label,x,yy,22,muted);write(Math.round(r.abilities[a.id]),x+355,yy,26,ink,700,mono);
  });
  line(canvas.height-88);write('SOCCER LIFE.  /  2025 CLUB DATA',76,canvas.height-40,20,muted,700,mono);write('すべての人生に、ひとつの称号を。',600,canvas.height-40,20,muted);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG conversion failed')),'image/png'));
}
