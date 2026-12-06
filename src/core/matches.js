import { CONFIG } from './config.js';
import { POSITIONS } from '../data/positions.js';
import { random, integer, clamp } from './random.js';

export function abilityRating(s) {
  return Object.entries(POSITIONS[s.position].weights).reduce((sum, [id, weight]) => sum + s.abilities[id] * weight, 0);
}
export function roleOutlook(s, competition) {
  const diff = abilityRating(s) - competition;
  return diff > 7 ? '先発の有力候補' : diff > -4 ? '先発争い' : '控えからの挑戦';
}
export function playSeason(s, category, competition, games) {
  const profile = POSITIONS[s.position], ability = abilityRating(s);
  const opportunity = clamp(.60 + (ability - competition) / 38 + (random(s) - .5) * .30, .05, .98);
  const appearances = clamp(Math.round(games * opportunity), 0, games);
  const starts = Math.round(appearances * clamp(.65 + (ability - competition) / 45, .08, .95));
  const form = clamp(.85 + (ability - competition) / 65 + (random(s) - .5) * .65, .15, 1.7);
  const performance = clamp(form / 1.55 + (random(s) - .5) * .15, .08, 1);
  // Existing positions retain their original formulas and draw order. A position with
  // different abilities can supply only its position-specific season stat line.
  const seasonStats = profile.matchModel?.seasonStats
    ? profile.matchModel.seasonStats(s, { category, competition, games, ability, opportunity, appearances, starts, form, performance,
      random: () => random(s), integer: (min, max) => integer(s, min, max) })
    : {
      goals: Math.round(appearances * profile.match.goals * form * (.45 + s.abilities.shoot / 100)),
      assists: Math.round(appearances * profile.match.assists * form * (.45 + s.abilities.pass / 100)),
      duels: Math.round(appearances * profile.match.wins * form * (.45 + s.abilities.defense / 100)),
      cleanSheets: Math.round(appearances * clamp(.12 + form * .13 + s.abilities.defense / 650, .1, .55)),
    };
  return { age: s.age, route: s.route, clubId: s.clubId, team: s.team, category, contract: s.contract,
    games, appearances, starts, ...seasonStats, performance, opportunity, ability: +ability.toFixed(2),
    role: starts >= games * .55 ? '先発' : appearances >= games * .35 ? 'ローテーション' : '控え', events: [], caps: 0 };
}
export function playTournament(s, season) {
  const age = s.age, strength = s.route === 'elite' || s.route === 'youth' ? .22 : 0;
  const label = age === 12 ? '小学生 最後の大会' : age === 15 ? '中学 最後の大会' : s.route === 'youth' ? 'ユース 最後の全国への道' : '高校 最後の全国への道';
  const rounds = [], stages = ['地区1回戦', '地区準決勝', '地区決勝', '県大会', '全国1回戦', '全国準々決勝', '全国準決勝', '全国決勝'];
  let goals = 0, assists = 0, duels = 0, played = 0;
  for (let i = 0; i < stages.length; i++) {
    const playedMatch = random(s) < season.opportunity;
    const win = random(s) < clamp(.63 + strength + (season.performance - .5) * .18 - i * .052, .15, .88);
    const scoreFor = win ? integer(s, 1, 4) : integer(s, 0, 1);
    const scoreAgainst = win ? integer(s, 0, scoreFor - 1) : scoreFor + integer(s, 1, 2);
    const personalGoals = playedMatch ? Math.min(scoreFor, random(s) < POSITIONS[s.position].match.goals * season.performance ? integer(s, 1, 2) : 0) : 0;
    const personalAssists = playedMatch ? Math.min(scoreFor - personalGoals, random(s) < POSITIONS[s.position].match.assists ? 1 : 0) : 0;
    const personalDuels = playedMatch ? Math.round(POSITIONS[s.position].match.wins * (.5 + random(s))) : 0;
    rounds.push({ stage: stages[i], win, score: `${scoreFor} − ${scoreAgainst}`, played: playedMatch, goals: personalGoals, assists: personalAssists, duels: personalDuels });
    if (playedMatch) played++;
    goals += personalGoals; assists += personalAssists; duels += personalDuels;
    if (!win) break;
  }
  const wins = rounds.filter(r => r.win).length;
  const result = wins === 8 ? '全国優勝' : wins >= 4 ? `全国${wins === 7 ? '準優勝' : wins === 6 ? 'ベスト4' : wins === 5 ? 'ベスト8' : '出場'}` : wins === 3 ? '県大会出場' : `${rounds.at(-1).stage}敗退`;
  const personalImpact = played ? clamp((goals * 1.2 + assists + duels / 7) / played + season.performance * .3, 0, 1) : 0;
  return { age, label, rounds, wins, teamResult: result, appearances: played, goals, assists, duels, personalImpact,
    personalText: played === 0 ? '出場なし。ベンチから仲間を支えた。' : `${played}試合出場 · ${s.position === 'DF' ? `${duels}対人勝利` : `${goals}ゴール・${assists}アシスト`}` };
}
export function scoutRating(s, config = CONFIG) {
  const recent = s.seasons.slice(-3), n = recent.length || 1;
  const opportunity = recent.reduce((a, y) => a + y.opportunity, 0) / n;
  const performance = recent.reduce((a, y) => a + y.performance, 0) / n;
  const c = config.scout, base = abilityRating(s) * c.abilityWeight;
  const recentCup = s.tournaments.filter(t => s.age - t.age <= c.tournamentWindow).at(-1);
  const proximity = clamp((abilityRating(s) - c.nearPro + 7) / 10, 0, 1);
  const cupBonus = (recentCup?.personalImpact || 0) * c.tournamentWeight * proximity;
  return +(base + opportunity * c.opportunityWeight + performance * c.performanceWeight + cupBonus).toFixed(2);
}
