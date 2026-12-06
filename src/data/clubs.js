export const REFERENCE_SEASON = 2025;
export const CLUB_SOURCES = [
  { title: 'Jリーグ 2025クラブ編成', url: 'https://www.jleague.jp/news/article/29652/' },
  { title: '第27回JFL 2025チーム一覧', url: 'https://www.jfl.or.jp/jfl-pc/view/s.php?a=2402' },
];
const byCategory = {
  J1: ['鹿島アントラーズ','浦和レッズ','柏レイソル','FC東京','東京ヴェルディ','FC町田ゼルビア','川崎フロンターレ','横浜F・マリノス','横浜FC','湘南ベルマーレ','アルビレックス新潟','清水エスパルス','名古屋グランパス','京都サンガF.C.','ガンバ大阪','セレッソ大阪','ヴィッセル神戸','ファジアーノ岡山','サンフレッチェ広島','アビスパ福岡'],
  J2: ['北海道コンサドーレ札幌','ベガルタ仙台','ブラウブリッツ秋田','モンテディオ山形','いわきFC','水戸ホーリーホック','RB大宮アルディージャ','ジェフユナイテッド千葉','ヴァンフォーレ甲府','カターレ富山','ジュビロ磐田','藤枝MYFC','レノファ山口FC','徳島ヴォルティス','愛媛FC','FC今治','サガン鳥栖','V・ファーレン長崎','ロアッソ熊本','大分トリニータ'],
  J3: ['ヴァンラーレ八戸','福島ユナイテッドFC','栃木SC','栃木シティ','ザスパ群馬','SC相模原','松本山雅FC','AC長野パルセイロ','ツエーゲン金沢','アスルクラロ沼津','FC岐阜','FC大阪','奈良クラブ','ガイナーレ鳥取','カマタマーレ讃岐','高知ユナイテッドSC','ギラヴァンツ北九州','テゲバジャーロ宮崎','鹿児島ユナイテッドFC','FC琉球'],
  JFL: ['Y.S.C.C.横浜','いわてグルージャ盛岡','FCティアモ枚方','レイラック滋賀','ヴィアティン三重','ヴェルスパ大分','Honda FC','ブリオベッカ浦安・市川','沖縄SV','ラインメール青森','アトレチコ鈴鹿','FCマルヤス岡崎','クリアソン新宿','横河武蔵野FC','ミネベアミツミFC','飛鳥FC'],
};
export const CLUBS = Object.entries(byCategory).flatMap(([category, names]) => names.map((name, index) => ({ id: `${category.toLowerCase()}-${index + 1}`, name, category })));
export const clubById = id => CLUBS.find(club => club.id === id);
export const CATEGORIES = ['JFL', 'J3', 'J2', 'J1', '海外'];
