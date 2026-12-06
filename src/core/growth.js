import { CONFIG } from './config.js';
import { POSITIONS } from '../data/positions.js';
import { random, integer, pick, clamp } from './random.js';

export function grow(s, config = CONFIG, professional = false) {
  const cfg = config.growth, curve = cfg.curves[s.curve];
  const ids = POSITIONS[s.position].abilities.map(a => a.id);
  const wasRush = s.rush > 0;
  const startsRush = !professional && !wasRush && random(s) < cfg.rushChance;
  if (startsRush) s.rush = integer(s, ...cfg.rushYears);
  const rush = s.rush > 0;
  const spike = !professional && random(s) < cfg.spikeChance ? pick(s, ids) : null;
  const ageBand = s.age <= 15 ? 'youth' : s.age <= 22 ? 'young' : 'adult';
  const ageCurve = curve[ageBand] * (ageBand === 'adult' ? .65 : 1);
  const gains = {}, before = { ...s.abilities };
  for (const id of ids) {
    if (random(s) < cfg.aptitudeDrift) s.aptitudes[id] = clamp(s.aptitudes[id] + (random(s) < .5 ? -1 : 1), 1, 5);
    const [abilityFactor, declineAge, declineSlope] = cfg.abilities[id] ?? cfg.defaultAbility;
    const ageFactor = ageCurve * (cfg.ageBands[id]?.[ageBand] ?? 1);
    const environment = professional ? 1.1 : config.routes[s.route].environment;
    const headroom = clamp((s.ceiling - s.abilities[id]) / 28, .06, 1);
    let gain = cfg.base * (1 + (s.talent - 3) * cfg.talentStep) * (.55 + s.aptitudes[id] * cfg.aptitudeStep)
      * ageFactor * abilityFactor * environment * (.5 + random(s)) * headroom * (rush ? cfg.rushMultiplier : 1);
    if (id === spike) gain += integer(s, ...cfg.spikeGain);
    gain -= Math.max(0, s.age - declineAge - curve.declineShift) * declineSlope;
    // Intelligence and mentality have positive fractional growth even late in life.
    const enduring = id === 'intelligence' || id === 'mentality';
    if (enduring) gain = Math.max(.15, gain);
    s.abilities[id] = +clamp(s.abilities[id] + gain, 1, enduring ? Infinity : 100).toFixed(2);
    gains[id] = +(s.abilities[id] - before[id]).toFixed(2);
  }
  if (s.rush > 0) s.rush--;
  return { gains, before, spike, rush, startsRush, rushRemaining: s.rush };
}
