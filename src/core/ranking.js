import { CONFIG } from './config.js';
import { POSITIONS } from '../data/positions.js';
import { clamp } from './random.js';
import { AGE_RANKS } from '../data/age-ranks.js';

export function careerScore(s, config = CONFIG) {
  const c = config.ranking;
  const arrival = Math.max(0, ...s.seasons.map(y => c.arrival[y.category] || 0));
  const accumulated = s.seasons.reduce((total, y) => total + (c.appearance[y.category] || 0) * (y.appearances + y.starts * .25 + y.appearances * y.performance * c.contribution), 0);
  return Math.round(arrival + accumulated + (s.firstPro ? c.proBonus : 0) + s.caps * c.capPoints);
}
// Log-linear interpolation over [score, fraction] anchors sorted by score.
function fractionAt(anchors, score) {
  if (score <= anchors[0][0]) return anchors[0][1];
  for (let i = 1; i < anchors.length; i++) {
    if (score <= anchors[i][0]) {
      const [a, p] = anchors[i - 1], [b, q] = anchors[i];
      const t = (score - a) / (b - a);
      return Math.exp(Math.log(p) * (1 - t) + Math.log(q) * t);
    }
  }
  return anchors.at(-1)[1];
}
const toRank = (fraction, config) => clamp(Math.round(config.ranking.cohort * fraction) + 1, 1, config.ranking.cohort);
/** Lifetime rank: the finished career against the cohort's finished careers (result card). */
export function careerRank(score, config = CONFIG) {
  return clamp(Math.round(config.ranking.cohort * fractionAt(config.ranking.percentiles, score)), 1, config.ranking.cohort);
}
/** Career score counting only seasons played up to and including `age`. */
export function careerScoreAt(s, age, config = CONFIG) {
  const seasons = s.seasons.filter(y => y.age <= age);
  return careerScore({ seasons, firstPro: s.firstPro?.age <= age ? s.firstPro : null, caps: seasons.reduce((t, y) => t + (y.caps || 0), 0) }, config);
}
/** In-play rank: the career so far against the simulated cohort at the same age. Null before the first season. */
export function currentRank(s, config = CONFIG, table = AGE_RANKS) {
  const age = s.seasons.at(-1)?.age;
  if (age == null) return null;
  const ages = Object.keys(table).map(Number);
  if (!ages.length) return null;
  const anchors = table[clamp(age, Math.min(...ages), Math.max(...ages))];
  return toRank(fractionAt(anchors, careerScore(s, config)), config);
}
export function resultOf(s, config = CONFIG) {
  const totalKeys = [...new Set(['appearances','starts','goals','assists','duels','cleanSheets', ...POSITIONS[s.position].stats.map(([id]) => id)])];
  const total = rows => rows.reduce((sum, y) => {
    for (const key of totalKeys) sum[key] = (sum[key] ?? 0) + (y[key] ?? 0);
    return sum;
  }, Object.fromEntries(totalKeys.map(key => [key, 0])));
  const highest = [...s.seasons].sort((a,b) => config.ranking.arrival[b.category] - config.ranking.arrival[a.category])[0]?.category || '育成年代';
  const proSeasons = s.seasons.filter(y => y.contract === 'pro');
  const proTotals = total(proSeasons), totals = total(s.seasons), score = careerScore(s, config);
  const byCategory = {};
  for (const row of s.seasons) byCategory[row.category] = (byCategory[row.category] || 0) + row.appearances;
  let title = POSITIONS[s.position].amateurTitle;
  if (s.caps >= 15) title = '青いユニフォームの誇り';
  else if (highest === '海外') title = '世界へ渡ったフットボーラー';
  else if (proTotals.appearances >= 250) title = 'スタンドに愛されたレジェンド';
  else if ((byCategory.J2 || 0) >= 100) title = 'J2にその名を刻んだ';
  else if (s.firstPro && s.firstPro.age >= 22) title = '遠回りの先に咲いた夢';
  else if (s.firstPro) title = '夢のピッチに立った日';
  else if (s.tournaments.some(t => t.wins >= 4)) title = 'あの夏、全国のピッチへ';
  else if (s.route === 'jfl') title = '全国の舞台で、夢をつないだ';
  else if (s.age >= 25) title = 'サッカーを手放さなかった人';
  else if (s.path.some(p => p.route === 'university')) title = '四年間で見つけた自分';
  const moments = s.path.filter(p => p.kind === 'pro' || p.kind === 'transfer' || p.kind === 'promotion' || p.kind === 'relegation' || p.kind === 'national' || p.kind === 'overseas');
  const fallback = [...s.tournaments].sort((a,b) => b.wins - a.wins)[0];
  return { name: s.name, position: s.position, title, age: s.age, highest, score, rank: careerRank(score, config), cohort: config.ranking.cohort,
    curve: config.growth.curves[s.curve].label, abilities: { ...s.abilities }, totals, proTotals, proYears: proSeasons.length, caps: s.caps,
    firstPro: s.firstPro, path: s.path.filter(p => p.kind === 'start' || p.kind === 'path' || p.kind === 'pro'),
    moments: moments.length ? moments : fallback ? [{ age: fallback.age, text: `${fallback.teamResult} · ${fallback.personalText}` }] : [],
    seasons: s.seasons, tournaments: s.tournaments, byCategory };
}
