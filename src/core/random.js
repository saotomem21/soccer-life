export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export function seedNumber(value) {
  if (typeof value === 'number') return value >>> 0;
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return hash >>> 0;
}
export function random(state) {
  state.rng = (state.rng + 0x6D2B79F5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
export const integer = (s, min, max) => min + Math.floor(random(s) * (max - min + 1));
export const pick = (s, list) => list[integer(s, 0, list.length - 1)];
export function weighted(s, entries) {
  let n = random(s) * entries.reduce((sum, [, weight]) => sum + weight, 0);
  return entries.find(([, weight]) => (n -= weight) < 0)?.[0] ?? entries.at(-1)[0];
}
