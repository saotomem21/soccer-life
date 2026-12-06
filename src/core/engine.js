import { CONFIG } from './config.js';
import { POSITIONS } from '../data/positions.js';
import { CLUBS, CATEGORIES, clubById } from '../data/clubs.js';
import { seedNumber, random, integer, weighted, pick, clamp } from './random.js';
import { grow } from './growth.js';
import { abilityRating, playSeason, playTournament, scoutRating } from './matches.js';
import { generateOffers } from './pathways.js';
export { resultOf, currentRank } from './ranking.js';
export { abilityRating, scoutRating } from './matches.js';

export function createLife({ name = '青空 ハル', position = 'MF', seed = Date.now() } = {}, config = CONFIG) {
  if (!POSITIONS[position]) throw new Error('Unknown position');
  const s = { version: 1, seed: seedNumber(seed), rng: seedNumber(seed), name: String(name).trim().slice(0, 12) || '青空 ハル',
    position, age: 6, phase: 'playing', route: 'elementary', team: config.routes.elementary.label, clubId: null, contract: 'amateur',
    abilities: {}, aptitudes: {}, rush: 0, nextReview: 15, seasons: [], tournaments: [], offers: [],
    path: [{ age: 6, kind: 'start', route: 'elementary', text: '地元の少年団でボールを蹴り始める' }],
    firstPro: null, caps: 0, nationalDebut: false, world: Object.fromEntries(CLUBS.map(c => [c.id,c.category])) };
  s.talent = Number(weighted(s, config.initial.talentWeights.map((w,i) => [i + 1,w])));
  s.curve = weighted(s, [['early', .25], ['standard', .5], ['late', .25]]);
  s.ceiling = 53 + s.talent * 8 + random(s) * 7;
  for (const {id} of POSITIONS[position].abilities) {
    s.abilities[id] = +(config.initial.base + s.talent * config.initial.talentBonus + random(s) * config.initial.spread + (POSITIONS[position].bias.includes(id) ? config.initial.positionBonus : 0)).toFixed(2);
    s.aptitudes[id] = integer(s, 1, 5);
  }
  return s;
}
export function yearLabel(age) {
  return age <= 12 ? `小学${age - 6}年` : age <= 15 ? `中学${age - 12}年` : age <= 18 ? `高校年代 ${age - 15}年` : `${age}歳`;
}
export function advanceYear(state, config = CONFIG) {
  if (state.phase !== 'playing') throw new Error('A year can only advance while playing');
  const s = structuredClone(state);
  s.age++;
  const growth = grow(s, config);
  const route = config.routes[s.route];
  const season = playSeason(s, route.category, route.competition, route.games);
  s.seasons.push(season);
  let tournament = null;
  if ([12,15,18].includes(s.age)) {
    tournament = playTournament(s, season); s.tournaments.push(tournament); s.phase = 'tournament';
    if (s.age !== 12) s.offers = generateOffers(s, config);
  } else if (s.age >= 19 && s.age >= s.nextReview) { s.phase = 'decision'; s.offers = generateOffers(s, config); }
  return { state: s, event: { age: s.age, growth, season, tournament, scout: scoutRating(s, config) } };
}
export function finishTournament(state, config = CONFIG) {
  if (state.phase !== 'tournament') throw new Error('No tournament to finish');
  const s = structuredClone(state);
  if (s.age === 12) {
    s.route = 'middle'; s.team = config.routes.middle.label; s.phase = 'playing';
    s.path.push({ age: 12, kind: 'path', route: 'middle', text: '地元中学校のサッカー部へ' });
  } else s.phase = 'decision';
  return s;
}
export function chooseOffer(state, offerId, config = CONFIG) {
  if (state.phase !== 'decision') throw new Error('No career decision is pending');
  const offer = state.offers.find(o => o.id === offerId);
  if (!offer) throw new Error('This offer was not received');
  const s = structuredClone(state);
  s.offers = [];
  if (offer.kind === 'retire') { s.phase = 'done'; return s; }
  if (offer.kind === 'pro') {
    s.firstPro = { age: s.age, clubId: offer.clubId, name: offer.name, category: offer.category, from: s.route };
    s.contract = 'pro'; s.phase = 'contract'; s.route = 'pro'; s.clubId = offer.clubId; s.team = offer.name;
    s.path.push({ age: s.age, kind: 'pro', route: 'pro', text: `${offer.name}で初プロ契約（${offer.category}）` });
    return s;
  }
  const continuing = s.route === offer.route && s.team === offer.name;
  s.route = offer.route; s.team = offer.name; s.clubId = offer.clubId || null; s.phase = 'playing';
  s.nextReview = s.age === 15 ? 18 : offer.route === 'university' ? 22 : s.age + config.pathways.reviewGap;
  if (!continuing) s.path.push({ age: s.age, kind: 'path', route: offer.route, text: `${offer.name}${offer.route === 'jfl' ? 'へ（アマチュア）' : 'へ'}` });
  return s;
}
export function beginPro(state) {
  if (state.phase !== 'contract') throw new Error('No first contract to announce');
  return { ...structuredClone(state), phase: 'pro', rush: 0 };
}

// A club's move changes the world table; a player's move changes clubId.
// A partner club is exchanged to keep all league sizes constant.
function moveClub(s, target, eventType) {
  const current = s.world[s.clubId];
  const partner = pick(s, CLUBS.filter(c => s.world[c.id] === target));
  if (!partner) return null;
  s.world[partner.id] = current; s.world[s.clubId] = target;
  return { kind: eventType, age: s.age, text: `${s.team}が${target}へ${eventType === 'promotion' ? '昇格' : '降格'}`, from: current, to: target, clubId: s.clubId };
}
export function advanceProYear(state, config = CONFIG) {
  if (state.phase !== 'pro') throw new Error('Not a professional career');
  const s = structuredClone(state), events = [];
  s.age++;
  grow(s, config, true);
  let category = s.clubId === 'overseas' ? '海外' : s.world[s.clubId];
  const previous = s.seasons.at(-1);
  if (s.seasons.some(y => y.contract === 'pro') && category !== '海外') {
    const index = CATEGORIES.indexOf(category), roll = random(s);
    if (index < 3 && roll < config.pro.promotionChance) events.push(moveClub(s, CATEGORIES[index + 1], 'promotion'));
    else if (index > 0 && roll > 1 - config.pro.relegationChance) events.push(moveClub(s, CATEGORIES[index - 1], 'relegation'));
    category = s.world[s.clubId];
    if (random(s) < config.pro.transferChance) {
      const direction = abilityRating(s) + (previous.performance - .5) * 12 > config.pro.competition[category] + 2 ? 1 : -1;
      const target = CATEGORIES[clamp(CATEGORIES.indexOf(category) + direction, 0, 3)];
      const club = pick(s, CLUBS.filter(c => s.world[c.id] === target && c.id !== s.clubId));
      if (club) {
        events.push({ age: s.age, kind: 'transfer', text: `${s.team} → ${club.name}（${category} → ${target}）`, from: category, to: target, oldClubId: s.clubId, clubId: club.id });
        s.clubId = club.id; s.team = club.name; category = target;
      }
    }
    if (abilityRating(s) >= config.pro.overseasThreshold && s.age <= 30 && random(s) < config.pro.overseasChance) {
      events.push({ age: s.age, kind: 'overseas', text: '海を渡り、欧州のクラブへ移籍', from: category, to: '海外' });
      s.clubId = 'overseas'; s.team = '欧州クラブ'; category = '海外';
    }
  }
  const season = playSeason(s, category, config.pro.competition[category], config.pro.games[category]);
  if (['J1','海外'].includes(category) && abilityRating(s) >= config.pro.nationalThreshold && random(s) < config.pro.nationalChance) {
    season.caps = integer(s, 1, 9); s.caps += season.caps;
    if (!s.nationalDebut) { s.nationalDebut = true; events.push({ age: s.age, kind: 'national', text: '日本代表デビュー。青いユニフォームに袖を通す' }); }
  }
  season.events = events.filter(Boolean); s.path.push(...season.events); s.seasons.push(season);
  const retirementChance = config.pro.retirementChance + Math.max(0, s.age - config.pro.retirementAge) * .07 + (season.appearances < 8 ? .10 : 0);
  if (s.age >= config.pro.maxAge || s.age >= config.pro.retirementAge && random(s) < retirementChance) s.phase = 'done';
  return { state: s, event: season };
}
