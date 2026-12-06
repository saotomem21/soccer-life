import { createLife, advanceYear, finishTournament, chooseOffer, beginPro, advanceProYear, resultOf } from '../src/core/engine.js';
import { writeFile } from 'node:fs/promises';
const n = Number(process.argv[2] || 20000);
export function simulate(seed, position = 'MF', policy = 'continue') {
  let s = createLife({ seed, position }), guard = 0;
  while (s.phase !== 'done' && guard++ < 150) {
    if (s.phase === 'playing') s = advanceYear(s).state;
    else if (s.phase === 'tournament') s = finishTournament(s);
    else if (s.phase === 'decision') {
      const priorities = s.age === 15 ? ['youth','elite','local'] : policy === 'retire18' ? ['retire'] : ['pro','university','jfl','corporate','retire'];
      s = chooseOffer(s, priorities.find(id => s.offers.some(o => o.id === id)));
    } else if (s.phase === 'contract') s = beginPro(s);
    else s = advanceProYear(s).state;
  }
  if (s.phase !== 'done') throw new Error('Unfinished simulation');
  return s;
}
if (process.argv[1]?.endsWith('/simulate.mjs')) {
  const counts = {}, firstCategory = {}, scores = [], seeds = {};
  let pro = 0, college = 0, jfl = 0, overseas = 0, national = 0;
  for (let i = 1; i <= n; i++) {
    const s = simulate(i, ['FW','MF','DF'][i % 3]);
    if (s.firstPro) { pro++; counts[s.firstPro.from] = (counts[s.firstPro.from] || 0) + 1; firstCategory[s.firstPro.category] = (firstCategory[s.firstPro.category] || 0) + 1; seeds[s.firstPro.from] ??= i; }
    if (s.path.some(p => p.route === 'university')) college++;
    if (s.path.some(p => p.route === 'jfl')) { jfl++; seeds.jflAmateur ??= i; }
    if (s.path.some(p => p.kind === 'overseas')) overseas++;
    if (s.caps) national++;
    scores.push(resultOf(s).score);
  }
  scores.sort((a,b) => a-b);
  const percentiles = [0,.1,.3,.5,.7,.9,.95,.99,.995,.999,1].map(q => [q,scores[Math.min(n-1,Math.floor(q*n))]]);
  const report = { n, policy: 'best youth offer; accept pro; otherwise university → JFL → corporate → retire at limit', firstPro: pro, rate: pro/n, byRoute: counts, byFirstCategory: firstCategory, college, jfl, overseas, national, seeds, scoreQuantiles: percentiles };
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes('--save')) await writeFile(new URL('../docs/simulation.json', import.meta.url), JSON.stringify(report,null,2)+'\n');
}
