import { CONFIG } from './config.js';
import { CLUBS } from '../data/clubs.js';
import { scoutRating, roleOutlook } from './matches.js';
import { random, pick, weighted } from './random.js';

function amateur(id, s, config, extra = {}) {
  const route = config.routes[id];
  return { id, kind: 'amateur', route: id, name: route.label, category: route.category, contract: 'amateur',
    outlook: roleOutlook(s, route.competition), ...extra };
}
export function contractChance(s, config = CONFIG) {
  const c = config.contracts;
  return (c.routeBase[s.route] || 0) / (1 + Math.exp(-(scoutRating(s, config) - c.threshold) / c.softness));
}
export function generateOffers(s, config = CONFIG) {
  const score = scoutRating(s, config), p = config.pathways;
  if (s.age === 15) {
    const offers = [amateur('local', s, config, { description: '出場機会をつかみやすい。地元の仲間と全国を目指す。' })];
    if (score >= p.eliteThreshold && random(s) < p.eliteChance) offers.push(amateur('elite', s, config, { description: '充実した育成環境と全国への道。ポジション争いは厳しい。' }));
    if (score >= p.youthThreshold && random(s) < p.youthChance) {
      const club = pick(s, CLUBS.filter(c => c.category === 'J1' || c.category === 'J2'));
      offers.push(amateur('youth', s, config, { name: `${club.name} U-18`, clubId: club.id, description: '高い育成水準。18歳でトップチーム昇格のチャンス。' }));
    }
    return offers;
  }
  const offers = [];
  if (s.age < p.amateurMaxAge) {
    if (s.age === 18) offers.push(amateur('university', s, config, { description: '4年間、もう一度伸びる。22歳でオファーを再判定。' }));
    offers.push(amateur('corporate', s, config, { name: s.route === 'corporate' ? s.team : config.routes.corporate.label,
      description: '働きながらサッカーを続ける。2年ごとに新しいチャンス。' }));
    if (s.route === 'jfl' || score >= p.jflThreshold && random(s) < p.jflChance) {
      const club = s.route === 'jfl' ? CLUBS.find(c => c.id === s.clubId) : pick(s, CLUBS.filter(c => s.world[c.id] === 'JFL'));
      offers.push(amateur('jfl', s, config, { name: club.name, clubId: club.id, description: 'アマチュア契約で全国リーグへ。2年ごとにプロ契約を再判定。' }));
    }
    if (random(s) < contractChance(s, config)) {
      let category = weighted(s, Object.entries(config.contracts.categoryWeights));
      let club = pick(s, CLUBS.filter(c => s.world[c.id] === category));
      if (s.route === 'youth' && s.clubId) { club = CLUBS.find(c => c.id === s.clubId); category = s.world[club.id]; }
      offers.unshift({ id: 'pro', kind: 'pro', route: 'pro', name: club.name, clubId: club.id, category, contract: 'pro',
        outlook: roleOutlook(s, config.pro.competition[category]), description: s.route === 'youth' ? 'トップチームからプロ契約のオファー。' : '届いた、初めてのプロ契約オファー。' });
    }
  }
  offers.push({ id: 'retire', kind: 'retire', name: 'ここで競技人生を終える', description: '歩いてきた道を、1枚のカードに。' });
  return offers;
}
