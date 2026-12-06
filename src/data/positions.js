export const ABILITIES = [
  ['speed', 'スピード', 'SPD'], ['shoot', 'シュート', 'SHT'],
  ['pass', 'パス', 'PAS'], ['dribble', 'ドリブル', 'DRB'],
  ['defense', 'ディフェンス', 'DEF'], ['physical', 'フィジカル', 'PHY'],
  ['intelligence', 'インテリジェンス', 'INT'], ['mentality', 'メンタリティ', 'MNT'],
].map(([id, label, short]) => ({ id, label, short }));

// A position owns its ability set, scouting weights, match production and displayed stats.
// GK can add keeping-specific abilities and a match model without changing the renderer.
export const POSITIONS = {
  FW: {
    name: 'フォワード', concept: '一瞬で、試合を変える。', number: '09',
    abilities: ABILITIES,
    weights: { speed: .15, shoot: .29, pass: .07, dribble: .15, defense: .02, physical: .12, intelligence: .09, mentality: .11 },
    bias: ['shoot', 'speed'], match: { goals: .34, assists: .12, wins: .8 },
    stats: [['goals', 'ゴール'], ['assists', 'アシスト']],
    amateurTitle: '地元が覚えたストライカー',
  },
  MF: {
    name: 'ミッドフィルダー', concept: 'ひとつのパスで、未来を変える。', number: '08',
    abilities: ABILITIES,
    weights: { speed: .09, shoot: .10, pass: .25, dribble: .16, defense: .08, physical: .08, intelligence: .16, mentality: .08 },
    bias: ['pass', 'intelligence'], match: { goals: .15, assists: .27, wins: 1.6 },
    stats: [['goals', 'ゴール'], ['assists', 'アシスト']],
    amateurTitle: 'グラウンドの指揮者',
  },
  DF: {
    name: 'ディフェンダー', concept: '仲間の夢を、最後尾で守る。', number: '04',
    abilities: ABILITIES,
    weights: { speed: .11, shoot: .02, pass: .10, dribble: .04, defense: .30, physical: .18, intelligence: .16, mentality: .09 },
    bias: ['defense', 'physical'], match: { goals: .045, assists: .065, wins: 3.8 },
    stats: [['duels', '対人勝利'], ['cleanSheets', '無失点出場']],
    amateurTitle: '仲間が信じた最後の砦',
  },
};

export const STAT_LABELS = { appearances: '出場', starts: '先発', goals: 'ゴール', assists: 'アシスト', duels: '対人勝利', cleanSheets: '無失点出場', caps: '代表出場' };
