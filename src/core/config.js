// All gameplay coefficients live here. These are provisional game rules, not forecasts.
export const CONFIG = {
  initial: { talentWeights: [.25, .39, .24, .10, .02], base: 7, talentBonus: 1.6, spread: 8, positionBonus: 3 },
  growth: {
    base: 1.8, talentStep: .16, aptitudeStep: .19, aptitudeDrift: .12,
    spikeChance: .065, spikeGain: [7, 13], rushChance: .065, rushYears: [2, 3], rushMultiplier: 1.65,
    // Fallback for abilities added by a position profile (for example, a future goalkeeper profile).
    defaultAbility: [1, 28, .2],
    curves: {
      early: { label: '早熟', youth: 1.28, young: .70, adult: .42, declineShift: -2 },
      standard: { label: '標準', youth: 1, young: 1, adult: .68, declineShift: 0 },
      late: { label: '晩成', youth: .80, young: 1.3, adult: 1.05, declineShift: 2 },
    },
    // Per-ability age-band multiplier, followed by the independent decline rule below.
    // Age bands: youth (through 15), young (16–22), and adult (23+).
    ageBands: { speed: { youth: 1.08, young: 1, adult: .85 }, shoot: { youth: 1, young: 1.02, adult: .95 }, pass: { youth: .96, young: 1, adult: 1.06 }, dribble: { youth: 1.05, young: 1, adult: .90 }, defense: { youth: .95, young: 1, adult: 1.05 }, physical: { youth: 1, young: 1.08, adult: .92 }, intelligence: { youth: .90, young: 1, adult: 1.15 }, mentality: { youth: .90, young: 1, adult: 1.15 } },
    // [ability-specific baseline multiplier, age at which decline begins, annual decline slope]
    abilities: { speed: [1, 27, .35], shoot: [1, 30, .20], pass: [.96, 32, .15], dribble: [1, 29, .25], defense: [.98, 32, .15], physical: [1.05, 29, .28], intelligence: [.83, 99, 0], mentality: [.80, 99, 0] },
  },
  routes: {
    elementary: { label: '地元の少年団', environment: 1, competition: 12, games: 16, category: '育成年代' },
    middle: { label: '地元中学校', environment: 1, competition: 28, games: 22, category: '育成年代' },
    local: { label: '地元高校', environment: 1, competition: 40, games: 26, category: '高校' },
    elite: { label: '全国を目指す強豪校', environment: 1.16, competition: 53, games: 30, category: '高校' },
    youth: { label: 'クラブユース', environment: 1.22, competition: 57, games: 30, category: 'ユース' },
    university: { label: '大学サッカー部', environment: 1.08, competition: 54, games: 22, category: '大学' },
    corporate: { label: '地元の社会人クラブ', environment: .82, competition: 47, games: 20, category: '社会人' },
    jfl: { label: 'JFL', environment: 1.02, competition: 61, games: 30, category: 'JFL' },
  },
  scout: { abilityWeight: .84, opportunityWeight: 6, performanceWeight: 8, tournamentWeight: 4, nearPro: 56, tournamentWindow: 4 },
  pathways: { eliteThreshold: 39, eliteChance: .52, youthThreshold: 44, youthChance: .11, jflThreshold: 49, jflChance: .42, amateurMaxAge: 32, reviewGap: 2 },
  contracts: {
    threshold: 53, softness: 4.8,
    // Probability = route base * sigmoid((scout-threshold)/softness).
    // Calibrated across a full career, never interpreted as an observed probability.
    routeBase: { local: .0022, elite: .0026, youth: .0056, university: .0074, corporate: .0011, jfl: .0025 },
    categoryWeights: { J1: .08, J2: .24, J3: .53, JFL: .15 },
  },
  pro: { competition: { JFL: 59, J3: 64, J2: 71, J1: 78, 海外: 85 }, games: { JFL: 30, J3: 38, J2: 38, J1: 38, 海外: 34 },
    promotionChance: .13, relegationChance: .13, transferChance: .20, overseasChance: .025, overseasThreshold: 77,
    nationalChance: .06, nationalThreshold: 78, retirementAge: 31, retirementChance: .12, maxAge: 39 },
  ranking: { cohort: 51321, arrival: { 育成年代: 0, 高校: 80, ユース: 100, 大学: 180, 社会人: 150, JFL: 550, J3: 1000, J2: 1700, J1: 2600, 海外: 3500 },
    appearance: { 育成年代: .1, 高校: .6, ユース: .8, 大学: 1, 社会人: 1, JFL: 2.5, J3: 4, J2: 7, J1: 10, 海外: 14 },
    contribution: 2.4, proBonus: 900, capPoints: 35,
    // Provisional CDF anchors; compare with docs/simulation.json when tuning.
    percentiles: [[0,1],[140,.9],[230,.7],[360,.45],[600,.2],[900,.08],[1300,.025],[1900,.006],[2800,.003],[5000,.0015],[8500,.0004],[15000,.00002]] },
  presentation: { spinLead: 260, stopGap: 65, anticipation: 850, hitHold: 380, rushHold: 1000, contractSilence: 1250, contractHold: 1800, proYear: 400, proTurningPoint: 700 },
};
