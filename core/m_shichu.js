/* そよぎ式・複合占い 四柱推命の部品(FukugoM.shichu)
   ・mode 'meishiki'(命式: 生まれの四柱・蔵干・通変星・十二運・五行・空亡・身の強さ・大運)と、
     mode 'un'(運の流れ: 期間のこまごとの干支を、日干から見て読む。点数あり)。
   ・四柱は FukugoKoyomi.fourPillars を使う(core/koyomi.js は変えない)。設定 ziMode(初め switch23)と solarTime(初め false)は ctx.settings から。
     真太陽時のときは生まれの場所の緯度経度(profile.birth.lat / lon)。時刻が分からない人は時柱を出さない(三柱で読む)。
   ・表は全部この中に持つ(端末に置く data/ は要らない。調べの元は data/sources/shichu.json で、試験が照らす)。load() は要らない。
   ・乱数は使わない。同じ入力(と同じ ctx.now)なら同じ結果。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。

   ■ 使った表と出典(調べの記録は docs/research/shichu.md。S01 などの呼び名はそこにある)
   ・蔵干(余気・中気・本気): 日本で通行する「月律分野蔵干」の表(日本語版ウィキペディア S09 が書く形、星平會海の系統)を使った。
       干の組は 淵海子平「又地支藏遁歌」(S02)・子平真詮(S05)と矛盾しない。違いは 子(S02 は癸だけ)・卯(乙だけ)・酉(辛だけ)・午(丙が無い)の余気だけで、
       日本の通行に合わせて余気を置いた。日数の配分は「日本で通行している配分」で、古典で確かめたのは 寅 戊7・丙7・甲16 だけ(滴天髓闡微 十五・月令の原注 S04)。
       ほかの月は S09 の区切り(子・卯 10と20、午 10・10・10、酉 10と20、丑辰未戌 9・3・18、寅巳申亥 7・7・16)で、古典の裏づけは無い
       (淵海子平 論天干地支暗藏總訣の日数の歌は寅以外の節気ごとの日数を持ち、この配分と合わない。確度は低。日数は人元司令を見る目安にだけ使い、通変星は本気で出す)。
       午の日数(10・10・10)・酉の区切り(庚10・辛20)・申の余気(戊)は暫定の値。設定で両案から選べる形にはせず、この値で出し、画面の知らせ(lab.noteZokan)と docs に暫定と書く。
       (申の余気: S09 の表は「己戊」で、三命通會 S01 の2つの表も「坤土」「己七日 戊三日」で割れる。未確認。)
   ・通変星: 日干から見た相手の干の五行の関係と陰陽の同異で10に分ける(淵海子平 S02 の甲日・乙日の記述と照合済み)。名は日本語の偏官・印綬を使い、
       七殺・正印は古典に出てくる別名として、名前の横に添える(S01 S02 S05 の語の数で確かめた)。近現代の中国・台湾での使われ方は未確認なので、「中国・台湾では〜が多い」とは書かない(日本語の画面だけ)。
   ・十二運: 陽干は長生から順に十二支を進み、陰干は逆に戻る(陽生陰死。三命通會 論天干隂陽生死 S01・淵海子平 五行元理消息賦 S02・子平真詮 論陰陽生死 S05。日本の通行もこの表)。
       ただし古典の論は割れている。「陰陽同生同死」(陰干も陽干と同じ表)は 三命通會 卷06 隂藉陽生・滴天髓 S03・滴天髓闡微 S04 が明言する。確度は中。標準は陽順陰逆のまま。
       土は火土同根(戊は丙と同じ寅で長生、己は丁と同じ酉で長生。S01「戊生寅己生酉」)。流派で割れる「陰陽同生同死」と「水土同根」は、
       設定 shichuJnYin='same' と shichuEarth='water' で選べる(初めはどちらも使わない)。名は臨官を建禄と書く(日本の表記)。
   ・空亡: 日柱の旬の、2つの支を両方使う(三命通會 論空亡 S01・五行精紀 S06)。年・月・時の柱の地支が当たるかを見る(初めの見方)。
       古典は日柱が主としつつ「論空亡止以年日所在」(林開五命)と年と日の所在も見るので、年柱の旬の空亡(chart.kubou.yearGroup・yearBranches・yearHits)と、
       互換空亡(年と日が互いの旬の空亡に当たる組。林開五命が列挙する12組=KUBOU_MUTUAL。三命通會 卷03「若太歲與日互換空亡更不佳」)を、命式のじっくりに並べて出す。
       12組は「年が旬の初め(甲・乙)で日が前の旬の終わり(壬・癸)」か、その逆。広く「互いの旬の空亡に当たる組」を数えると60組あり、12組はその一部(古典が挙げる組だけを使う)。
   ・大運: 年干が陽の男と年干が陰の女は順行(生まれのあとの次の節入りまで数える)、年干が陰の男と年干が陽の女は逆行(生まれの前の節入りまで数える)(五行精紀 論大運 S06)。
       立運は 節入りまでの日数 ÷ 3 年(3日=1年、1日=4か月、2時間=10日。「運行則一辰十歲、折除乃三日為年」)。数えるのは節(中気は使わない)で、
       節入りの時刻は FukugoKoyomi の節気(太陽の黄経から出す)。出生との差は標準時どうしでなく絶対の時刻で比べる(真太陽時は節入りに使わない)。
       最初の大運は月柱の次(順行)か前(逆行)の干支(現代の通行)。ただし古典の例(五行精紀 論大運)は甲子年十二月生まれの最初の運を「起於丁醜」と書き、月柱そのものと読める。
       未確定なので、大運の説明に短い注(lab.noteDaiunStart)を出す。丸めずに年・月・日まで出す。
       プロフィールの daiunDir が null のときは、順行と逆行の両方を出す(性別を聞かずに済む形)。
   ・身の強さ(このアプリの数え方。古典の決まりではない): 日干以外の天干(年・月・時)を1つずつ、地支の本気を 年1・月2(月令が一番大事=子平真詮)・日1・時1 として、
       日干と同じ五行か、日干を生む五行(印)のものを「助ける」として重みを足し、全体の重みで割る。比が 0.55 以上=強い、0.35 以下=弱い、その間=中ほど。
       時刻が分からないときは時柱の分を除く。
   ・向き(しるし): 身が弱いときは印と比劫、身が強いときは食傷・財・官に + を付ける(設計書の案)。テーマは 財=お金・官=仕事・食傷=恋愛と表現・比劫=人との関係・印=健康と学び。
       十二運は勢いのたとえとして小さく足す。病・死・墓・絶も弱く下げる程度で、文では休む・内に向かう・蓄える・切り替える時として読む。
   ・子の刻: 設定どおり(初めは23時に日を替える)。根拠は「日本の公開資料での通行の形」。日の境を書いた古典(革象新書・三命通會 論時刻)は夜半(0時)で替える。
       23時台生まれは、もう一つの決め方での日柱を data.alt.zi に持つ(時柱の干支は2つの決め方で同じ)。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./koyomi.js'), require('./period.js'), require('./reading.js'), require('./profile.js'), require('./place.js'));
  else { root.FukugoM = root.FukugoM || {}; root.FukugoM.shichu = factory(root.FukugoKoyomi, root.FukugoPeriod, root.FukugoReading, root.FukugoProfile, root.FukugoPlace); }
})(this, function (Koyomi, Period, Reading, Profile, Place) {
  'use strict';
  var ID = 'shichu';
  var MODES = ['meishiki', 'un'];
  var DAY = 86400000, HOUR = 3600000;
  var POS = ['year', 'month', 'day', 'hour'];
  var THEMES = Reading.THEMES;
  var EL = ['wood', 'fire', 'earth', 'metal', 'water'];             // 木火土金水(相生の順)
  var TS = ['hiken', 'gouzai', 'shokujin', 'shoukan', 'henzai', 'seizai', 'henkan', 'seikan', 'henin', 'inju'];
  var JN = ['chousei', 'mokuyoku', 'kantai', 'kenroku', 'teiou', 'sui', 'byou', 'shi', 'bo', 'zetsu', 'tai', 'you'];
  var ROLE3 = ['yoki', 'chuuki', 'honki'], ROLE2 = ['yoki', 'honki'];
  var STEM_EL = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  var NODE_COUNT = 11;           // 大運の数(10年×11 = 110年)
  var MAX_SLICES = 400;

  /* ---- 蔵干(余気・中気・本気の順に [干の番号, 日数]) ---- */
  var ZOKAN = [
    [[8, 10], [9, 20]],                    // 子 壬 癸
    [[9, 9], [7, 3], [5, 18]],             // 丑 癸 辛 己
    [[4, 7], [2, 7], [0, 16]],             // 寅 戊 丙 甲
    [[0, 10], [1, 20]],                    // 卯 甲 乙
    [[1, 9], [9, 3], [4, 18]],             // 辰 乙 癸 戊
    [[4, 7], [6, 7], [2, 16]],             // 巳 戊 庚 丙
    [[2, 10], [5, 10], [3, 10]],           // 午 丙 己 丁
    [[3, 9], [1, 3], [5, 18]],             // 未 丁 乙 己
    [[4, 7], [8, 7], [6, 16]],             // 申 戊 壬 庚
    [[6, 10], [7, 20]],                    // 酉 庚 辛
    [[7, 9], [3, 3], [4, 18]],             // 戌 辛 丁 戊
    [[4, 7], [0, 7], [8, 16]]              // 亥 戊 甲 壬
  ];
  /* ---- 十二運の長生の支(甲亥・乙午・丙寅・丁酉・戊寅・己酉・庚巳・辛子・壬申・癸卯) ---- */
  var JN_START = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
  /* ---- 十二運の勢い(しるしの小さな足し算と、文の向き)。病・死・墓・絶も弱く下げるだけ ---- */
  var JN_TONE = [0.8, 0.2, 0.8, 1, 1, -0.2, -0.4, -0.5, -0.3, -0.4, 0.3, 0.5];
  var JN_MAIN_TH = ['work', 'love', 'people', 'money', 'work', 'health', 'health', 'health', 'money', 'people', 'love', 'health'];
  /* ---- 通変星のテーマ ---- */
  var TS_MAIN = ['people', 'people', 'love', 'love', 'money', 'money', 'work', 'work', 'health', 'health'];
  var TS_SECOND = [null, null, 'work', 'work', 'work', null, null, null, 'work', 'work'];
  /* ---- 身の強さに合う星(+)・合わない星(−)。順番は TS ---- */
  var FAV = {
    weak:   [1, 0.8, -0.3, -0.5, -0.5, -0.3, -0.7, -0.4, 0.8, 1],
    mid:    [0.3, -0.1, 0.5, 0.2, 0.4, 0.5, 0, 0.5, 0.1, 0.4],
    strong: [-0.6, -0.8, 1, 0.8, 1, 0.9, 0.7, 0.9, -0.3, -0.4]
  };
  /* 点数に直すときの倍率。運のこまは、こまの柱と一回り大きな柱を同じ重みで重ねる。どちらも散らばりを SPREAD にそろえてあるので、
     重ねた値の散らばりは柱ひとつのときのおよそ7割(√2分の1)に縮む(年の運は1と0.6で、およそ7割強)。1.4 はおよそ √2。
     ほかの時の運の占い(西洋占星術の星の動き)と点の散らばりをそろえるために掛ける(tools/score_dist.js で確かめた値)。しるしの強さは変えない */
  var W_SCORE = 1.4;
  var FLOW_OF_TS = ['connect', 'connect', 'expand', 'change', 'expand', 'settle', 'advance', 'advance', 'pause', 'settle'];

  function round3(x) { return Math.round(x * 1000) / 1000; }
  function round1(x) { return Math.round(x * 10) / 10; }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }
  function K(name) { return ID + '.' + name; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(ms, tz) { var p = Period.parts(ms, tz); return p.y + '-' + pad2(p.m) + '-' + pad2(p.d); }

  /* ---- 干支の番号(0〜59)から干と支 ---- */
  function stemOf(idx) { return mod(idx, 10); }
  function branchOf(idx) { return mod(idx, 12); }
  function pillar(idx) { idx = mod(idx, 60); return { idx: idx, stem: idx % 10, branch: idx % 12 }; }
  function yearIdx(y) { return mod(y - 4, 60); }

  /* ---- 通変星(日干 dm から見た相手の干 o)。番号は TS の順 ---- */
  function tsOf(dm, o) {
    var rel = mod(STEM_EL[o] - STEM_EL[dm], 5);
    var same = (o % 2) === (dm % 2);
    return rel * 2 + (same ? 0 : 1);
  }
  function mainStem(b) { var z = ZOKAN[b]; return z[z.length - 1][0]; }

  /* ---- 十二運(日干 dm から見た地支 b)。opts: { jnYin: 'same', earth: 'water' } ---- */
  function jnOf(dm, b, opts) {
    var s = dm, forward = (dm % 2 === 0);
    if (opts && opts.jnYin === 'same' && dm % 2 === 1) { s = dm - 1; forward = true; }
    if (opts && opts.earth === 'water' && (dm === 4 || dm === 5)) {
      if (dm === 4) { s = 8; forward = true; }
      else if (opts.jnYin === 'same') { s = 8; forward = true; }
      else { s = 9; forward = false; }
    }
    var st = JN_START[s];
    return forward ? mod(b - st, 12) : mod(st - b, 12);
  }

  /* ---- 空亡: 日柱の旬(0=甲子旬〜5=甲寅旬)と、その2つの支 ---- */
  function kubouGroup(dayIdx) { return Math.floor(mod(dayIdx, 60) / 10); }
  function kubouBranches(g) { var a = mod(10 - 2 * g, 12); return [a, mod(a + 1, 12)]; }
  /* 互換空亡: 年と日が互いの旬の空亡に当たる組のうち、林開五命(五行精紀 論空亡)が列挙する12組。干支の番号([旬の初めの甲か乙, 前の旬の終わりの壬か癸])。
     甲子と壬戌、乙丑と癸亥、甲戌と壬申 … の並び。年と日はどちらがどちらでもよい(互いの関係) */
  var KUBOU_MUTUAL = [[0, 58], [1, 59], [10, 8], [11, 9], [20, 18], [21, 19], [30, 28], [31, 29], [40, 38], [41, 39], [50, 48], [51, 49]];
  function kubouMutual(a, b) {
    var i;
    a = mod(a, 60); b = mod(b, 60);
    for (i = 0; i < KUBOU_MUTUAL.length; i++) {
      if ((KUBOU_MUTUAL[i][0] === a && KUBOU_MUTUAL[i][1] === b) || (KUBOU_MUTUAL[i][0] === b && KUBOU_MUTUAL[i][1] === a)) return true;
    }
    return false;
  }

  /* ---- 身の強さ ---- */
  function strengthOf(p, hourKnown) {
    var dm = p.day.stem, dmEl = STEM_EL[dm], helpers = 0, total = 0;
    function add(stem, w) {
      var e = STEM_EL[stem];
      total += w;
      if (e === dmEl || e === mod(dmEl - 1, 5)) helpers += w;
    }
    add(p.year.stem, 1); add(p.month.stem, 1);
    add(mainStem(p.year.branch), 1); add(mainStem(p.month.branch), 2); add(mainStem(p.day.branch), 1);
    if (hourKnown) { add(p.hour.stem, 1); add(mainStem(p.hour.branch), 1); }
    var ratio = helpers / total;
    var level = ratio >= 0.55 ? 'strong' : (ratio <= 0.35 ? 'weak' : 'mid');
    return { level: level, ratio: round3(ratio), helpers: helpers, total: total };
  }

  /* ---- 節入り(月柱が替わる12の節)。前後の年から集めて並べる ---- */
  function nodesNear(ms) {
    var y = new Date(ms).getUTCFullYear(), out = [], yy, i, list;
    for (yy = y - 1; yy <= y + 1; yy++) {
      list = Koyomi.termsOfYear(yy);
      for (i = 0; i < list.length; i++) if (list[i].k % 2 === 0) out.push(list[i].ms);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  /* ---- 立運: 生まれから節入りまでの日数(順行は次の節、逆行は前の節)。3日=1年・1日=4か月 ---- */
  function startOf(birthMs, forward) {
    var nodes = nodesNear(birthMs), i, node = null;
    if (forward) { for (i = 0; i < nodes.length; i++) if (nodes[i] > birthMs) { node = nodes[i]; break; } }
    else { for (i = nodes.length - 1; i >= 0; i--) if (nodes[i] <= birthMs) { node = nodes[i]; break; } }
    var days = Math.abs(node - birthMs) / DAY;
    return splitDays(days, node);
  }
  /* days 日 → 立運の年・月・日(1日=4か月、3日=1年) */
  function splitDays(days, nodeMs) {
    var y = Math.floor(days / 3 + 1e-9), rem = days - 3 * y;
    var mf = rem * 4, m = Math.floor(mf + 1e-9), d = Math.round((mf - m) * 30);
    if (d >= 30) { d -= 30; m += 1; }
    if (m >= 12) { m -= 12; y += 1; }
    return { days: days, years: days / 3, y: y, m: m, d: d, nodeMs: nodeMs == null ? null : nodeMs };
  }

  /* ---- 大運の並び(1本の向き) ---- */
  function daiunTrack(birthMs, tz, monthIdx, forward, dm, opts) {
    var st = startOf(birthMs, forward);
    var steps = [], n, idx, a, b, tsx, jnx;
    for (n = 0; n < NODE_COUNT; n++) {
      idx = mod(monthIdx + (forward ? 1 : -1) * (n + 1), 60);
      var m0 = st.days * 4 + 120 * n, m1 = m0 + 120;
      a = Period.addMonths(birthMs, Math.floor(m0), tz) + Math.round((m0 - Math.floor(m0)) * 30 * DAY);
      b = Period.addMonths(birthMs, Math.floor(m1), tz) + Math.round((m1 - Math.floor(m1)) * 30 * DAY);
      tsx = tsOf(dm, stemOf(idx)); jnx = jnOf(dm, branchOf(idx), opts);
      steps.push({ n: n, idx: idx, stem: stemOf(idx), branch: branchOf(idx), startAge: round3(st.years + 10 * n), startMs: a, endMs: b, ts: tsx, jn: jnx });
    }
    return { dir: forward ? 'fwd' : 'rev', forward: forward, startYears: st.years, y: st.y, m: st.m, d: st.d, days: st.days, nodeMs: st.nodeMs, steps: steps };
  }
  function stepAt(track, ms) {
    for (var i = 0; i < track.steps.length; i++) if (ms >= track.steps[i].startMs && ms < track.steps[i].endMs) return track.steps[i];
    return null;
  }

  /* ---- 命式 ---- */
  function settingsOf(ctx) {
    var s = (ctx && ctx.settings) || {};
    return { ziMode: s.ziMode === 'midnight' ? 'midnight' : 'switch23', solarTime: !!s.solarTime, jnYin: s.shichuJnYin === 'same' ? 'same' : null, earth: s.shichuEarth === 'water' ? 'water' : null };
  }

  function chartOf(profile, ctx) {
    var b = profile.birth, set = settingsOf(ctx);
    var birthMs = Profile.birthMs(profile), off = Place.tzOffsetMinutes(b.tz, birthMs);
    var timeKnown = !!b.timeKnown;
    var solar = (set.solarTime && timeKnown && b.lat != null && b.lon != null) ? { lat: +b.lat, lon: +b.lon } : null;
    var fp = Koyomi.fourPillars(birthMs, off, solar ? { ziMode: set.ziMode, solarTime: solar } : { ziMode: set.ziMode });
    var p = { year: pillar(fp.year), month: pillar(fp.month), day: pillar(fp.day), hour: timeKnown ? pillar(fp.hour) : null };
    var dm = p.day.stem;
    var hit = [];
    var jopts = { jnYin: set.jnYin, earth: set.earth };
    var hidden = {}, tsx = {}, jnx = {}, i, j;
    for (i = 0; i < POS.length; i++) {
      var pos = POS[i], q = p[pos];
      if (!q) { hidden[pos] = null; tsx[pos] = null; jnx[pos] = null; continue; }
      var z = ZOKAN[q.branch], roles = z.length === 3 ? ROLE3 : ROLE2, hs = [];
      for (j = 0; j < z.length; j++) hs.push({ stem: z[j][0], role: roles[j], days: z[j][1], ts: tsOf(dm, z[j][0]), main: j === z.length - 1 });
      hidden[pos] = hs;
      tsx[pos] = { stem: pos === 'day' ? null : tsOf(dm, q.stem), main: tsOf(dm, mainStem(q.branch)) };
      jnx[pos] = jnOf(dm, q.branch, jopts);
    }
    // 五行の数(天干と、地支の本気)
    var counts = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (i = 0; i < POS.length; i++) {
      if (!p[POS[i]]) continue;
      counts[EL[STEM_EL[p[POS[i]].stem]]]++;
      counts[EL[STEM_EL[mainStem(p[POS[i]].branch)]]]++;
    }
    // 空亡(日柱の旬)
    var g = kubouGroup(p.day.idx), kb = kubouBranches(g);
    for (i = 0; i < POS.length; i++) if (p[POS[i]] && POS[i] !== 'day' && kb.indexOf(p[POS[i]].branch) >= 0) hit.push(POS[i]);
    // 年柱の旬の空亡(月・日・時の柱が当たるか)と、年と日の互換空亡
    var yg = kubouGroup(p.year.idx), ykb = kubouBranches(yg), yhit = [];
    for (i = 0; i < POS.length; i++) if (p[POS[i]] && POS[i] !== 'year' && ykb.indexOf(p[POS[i]].branch) >= 0) yhit.push(POS[i]);
    // 人元司令(月の節入りから数えて、いま司令している蔵干)
    var shirei = null;
    (function () {
      var nodes = nodesNear(birthMs), last = null, k;
      for (k = 0; k < nodes.length; k++) if (nodes[k] <= birthMs) last = nodes[k];
      var d0 = Math.floor((birthMs - last) / DAY), acc = 0, zz = ZOKAN[p.month.branch];
      for (k = 0; k < zz.length; k++) { acc += zz[k][1]; if (d0 < acc || k === zz.length - 1) { shirei = zz[k][0]; break; } }
    })();
    // 大運
    var gender = profile.daiunDir === 'm' || profile.daiunDir === 'f' ? profile.daiunDir : null;
    var tracks = [], yangYear = (p.year.stem % 2) === 0;
    if (gender) tracks.push(daiunTrack(birthMs, b.tz, p.month.idx, gender === 'm' ? yangYear : !yangYear, dm, jopts));
    else { tracks.push(daiunTrack(birthMs, b.tz, p.month.idx, true, dm, jopts)); tracks.push(daiunTrack(birthMs, b.tz, p.month.idx, false, dm, jopts)); }
    // もう一つの決め方(23時台の日柱・真太陽時)
    var alt = { zi: null, solar: null };
    if (timeKnown) {
      var other = set.ziMode === 'midnight' ? 'switch23' : 'midnight';
      var fp2 = Koyomi.fourPillars(birthMs, off, solar ? { ziMode: other, solarTime: solar } : { ziMode: other });
      if (fp2.day !== fp.day) alt.zi = { mode: other, day: fp2.day, hour: fp2.hour };
      if (b.lat != null && b.lon != null) {
        var fp3 = Koyomi.fourPillars(birthMs, off, solar ? { ziMode: set.ziMode } : { ziMode: set.ziMode, solarTime: { lat: +b.lat, lon: +b.lon } });
        if (fp3.day !== fp.day || fp3.hour !== fp.hour) alt.solar = { on: !solar, day: fp3.day, hour: fp3.hour };
      }
    }
    return {
      tz: b.tz, birthMs: birthMs, timeKnown: timeKnown, solar: !!solar, ziMode: set.ziMode,
      pillars: p, dm: dm, hidden: hidden, ts: tsx, jn: jnx, counts: counts, total: timeKnown ? 8 : 6,
      strength: strengthOf(p, timeKnown), kubou: { group: g, branches: kb, hits: hit, yearGroup: yg, yearBranches: ykb, yearHits: yhit, mutual: kubouMutual(p.year.idx, p.day.idx) }, shirei: shirei,
      daiun: { dir: gender, tracks: tracks }, alt: alt, opts: jopts
    };
  }

  /* ---- 柱(干と支)がその人に与える、テーマごとの強さ(−2〜+2) ----
     FAV と JN_TONE はこのアプリの目安で、古典の数ではない。そのままだと身の強さによって平均が上下し、
     生まれで点の高い人と低い人が分かれてしまう。そこで、60の干支すべての平均をその人の「ふだん」として引き、
     だれでも長い目で見た平均が真ん中(点数の50)になるようにする。
     散らばりも身の強さで違う(中くらいの人は FAV の幅が小さく、強い・弱い人の6割ほどしか動かない)。そのままだと
     「高い日・低い日がよく来る人」と「ほとんど来ない人」に分かれるので、60の干支での散らばり(標準偏差)も
     テーマごとに SPREAD にそろえる(SPREAD は、強い人と弱い人のもとの散らばりの間くらい) */
  function rawThemeValues(stem, branch, dm, level, opts) {
    var ts = tsOf(dm, stem), jn = jnOf(dm, branch, opts);
    var fav = FAV[level][ts], jt = JN_TONE[jn], out = {}, i;
    for (i = 0; i < THEMES.length; i++) {
      var th = THEMES[i];
      var w = th === 'general' ? 0.8 : (th === TS_MAIN[ts] ? 1 : (th === TS_SECOND[ts] ? 0.7 : 0.4));
      out[th] = fav * w * 1.2 + jt * (th === 'general' ? 0.8 : 0.4);
    }
    return out;
  }
  var SPREAD = { general: 0.8, other: 0.55 };
  var BASE_CACHE = {};
  function baseOf(chart) {
    var key = chart.dm + '|' + chart.strength.level + '|' + (chart.opts && chart.opts.jnYin || '') + '|' + (chart.opts && chart.opts.earth || '');
    if (BASE_CACHE[key]) return BASE_CACHE[key];
    var raws = [], mean = {}, mul = {}, i, j, th;
    for (i = 0; i < 60; i++) raws.push(rawThemeValues(i % 10, i % 12, chart.dm, chart.strength.level, chart.opts));
    for (j = 0; j < THEMES.length; j++) {
      th = THEMES[j];
      var s = 0, q = 0;
      for (i = 0; i < 60; i++) s += raws[i][th];
      mean[th] = s / 60;
      for (i = 0; i < 60; i++) q += (raws[i][th] - mean[th]) * (raws[i][th] - mean[th]);
      var sd = Math.sqrt(q / 60);
      mul[th] = sd > 0.05 ? (th === 'general' ? SPREAD.general : SPREAD.other) / sd : 1;
    }
    /* そろえた後の60の干支の値(テーマごと)。値の偏り(上に長く伸びる人・下に長く伸びる人)は身の強さで逆向きに残るので、
       見どころを選ぶときは、値そのものでなく、その人の60の干支の中での順位(rankOf)で比べる */
    var all = {};
    for (j = 0; j < THEMES.length; j++) {
      th = THEMES[j]; all[th] = [];
      for (i = 0; i < 60; i++) all[th].push(round3(clamp((raws[i][th] - mean[th]) * mul[th], -2, 2)));
    }
    var hi = {}, lo = {};
    for (j = 0; j < THEMES.length; j++) {
      th = THEMES[j]; hi[th] = 0.05; lo[th] = 0.05;
      for (i = 0; i < 60; i++) { if (all[th][i] > hi[th]) hi[th] = all[th][i]; if (-all[th][i] > lo[th]) lo[th] = -all[th][i]; }
    }
    BASE_CACHE[key] = { mean: mean, mul: mul, all: all, hi: hi, lo: lo };
    return BASE_CACHE[key];
  }
  /* その人の60の干支の中での順位を −1〜+1 にしたもの(同じ値は真ん中の順位。0 がちょうど真ん中) */
  function rankOf(v, th, base) {
    var a = base.all[th], below = 0, same = 0, i;
    for (i = 0; i < a.length; i++) { if (a[i] < v - 1e-9) below++; else if (a[i] <= v + 1e-9) same++; }
    return 2 * (below + same / 2) / a.length - 1;
  }
  /* その人の幅で割った値(上側は60の干支の最大で、下側は最小の大きさで割る。−1〜+1)。段落の重みに使う */
  function sideNorm(v, th, base) { return v >= 0 ? v / base.hi[th] : v / base.lo[th]; }
  /* 運の段落の向き(色の よい・整える)。値の正負でなく、その人の60の干支の中での順位で決める(−1.5〜+1.5)。
     値の正負で決めると、値の偏りで「よい」が出やすい人・出にくい人に分かれる(身の強さで逆向き)。順位なら、だれでも半々 */
  function toneOf(v, th, chart) { return round1(1.5 * rankOf(v, th, baseOf(chart))); }
  function themeValues(stem, branch, chart) {
    var r = rawThemeValues(stem, branch, chart.dm, chart.strength.level, chart.opts), base = baseOf(chart), out = {}, i, th;
    for (i = 0; i < THEMES.length; i++) { th = THEMES[i]; out[th] = round3(clamp((r[th] - base.mean[th]) * base.mul[th], -2, 2)); }
    return out;
  }
  function blendThemes(a, b, wa, wb) {
    var out = {}, i;
    for (i = 0; i < THEMES.length; i++) out[THEMES[i]] = round3((a[THEMES[i]] * wa + b[THEMES[i]] * wb) / (wa + wb));
    return out;
  }
  function meanOf(list) {
    var out = {}, i, j;
    for (i = 0; i < THEMES.length; i++) {
      var s = 0;
      for (j = 0; j < list.length; j++) s += list[j][THEMES[i]];
      out[THEMES[i]] = list.length ? round3(s / list.length) : 0;
    }
    return out;
  }
  function flowOf(stem, branch, chart) {
    var ts = tsOf(chart.dm, stem), jn = jnOf(chart.dm, branch, chart.opts);
    if (jn === 6 || jn === 7 || jn === 8 || jn === 9) return 'pause';
    return FLOW_OF_TS[ts];
  }

  /* ---- 段落の作り ---- */
  function P(k, w, th, tone, v) { return Reading.para(K(k), w, th, tone, v); }
  function B(id, head, paras, vis, hv) { return Reading.block(id, head ? K(head) : null, paras, vis || null, hv || null); }
  function tsName(i) { return TS[i]; }
  function jnName(i) { return JN[i]; }

  function elementSigns(chart) {
    var c = chart.counts;
    return { system: 'east', wood: c.wood, fire: c.fire, earth: c.earth, metal: c.metal, water: c.water };
  }

  /* ---- 命式の読み ---- */
  function natalBlocks(chart, withDaiun, now) {
    var blocks = [], p = chart.pillars, dm = chart.dm, i, j;
    blocks.push(B('chart', 'lab.blockChart', [], 'chart'));
    blocks.push(B('dm', 'lab.blockDm', [P('dm.' + dm, 1, 'general', null)], null));
    blocks.push(B('nc', 'lab.blockNc', [P('nc.' + p.day.idx, 0.7, 'general', null)], null));
    blocks.push(B('strength', 'lab.blockStrength', [P('lab.strengthNote_' + chart.strength.level, 0.5, 'general', null)], null));
    // 通変星(年・月・日支・時)
    var tsParas = [], seen = {}, wts = { year: 0.5, month: 0.8, day: 0.7, hour: 0.5 };
    for (i = 0; i < POS.length; i++) {
      var pos = POS[i], t = chart.ts[pos];
      if (!t) continue;
      var cand = [];
      if (pos === 'month') { cand.push([t.main, 0.85]); cand.push([t.stem, wts[pos]]); }
      else if (pos === 'day') cand.push([t.main, wts[pos]]);
      else { cand.push([t.stem, wts[pos]]); cand.push([t.main, wts[pos] - 0.05]); }
      for (j = 0; j < cand.length; j++) {
        var key = 'ts.' + tsName(cand[j][0]) + '.' + pos;
        if (seen[key]) continue;
        seen[key] = true;
        tsParas.push(P(key, cand[j][1], TS_MAIN[cand[j][0]], null));
      }
    }
    blocks.push(B('ts', 'lab.blockTs', tsParas, null));
    // 十二運
    var jnParas = [], wjn = { year: 0.4, month: 0.6, day: 0.6, hour: 0.4 };
    for (i = 0; i < POS.length; i++) if (chart.jn[POS[i]] != null) jnParas.push(P('jn.' + jnName(chart.jn[POS[i]]) + '.' + POS[i], wjn[POS[i]], 'general', JN_TONE[chart.jn[POS[i]]]));
    blocks.push(B('jn', 'lab.blockJn', jnParas, null));
    // 五行の偏り
    var gp = [];
    for (i = 0; i < EL.length; i++) {
      var n = chart.counts[EL[i]];
      if (n >= 3) gp.push(P('gogyo.' + EL[i] + '.many', 0.7, 'general', null));
      else if (n === 0) gp.push(P('gogyo.' + EL[i] + '.none', 0.6, 'general', null));
      else if (n === 1) gp.push(P('gogyo.' + EL[i] + '.few', 0.4, 'general', null));
    }
    blocks.push(B('gogyo', 'lab.blockGogyo', gp, 'gogyo'));
    // 空亡
    var g = chart.kubou.group;
    var kp = [P('kubou.' + g, 0.5, 'general', null), P('kubou.' + g + '.way', 0.4, 'general', null)];
    // 古典に根拠のある、もう一つの見方(年柱の旬の空亡。年と日が互いの旬の空亡に当たる互換空亡)。日柱の旬と同じ旬なら、年柱の段落は出さない
    if (chart.kubou.yearGroup !== g) kp.push(P('kubou.xn.' + chart.kubou.yearGroup, 0.35, 'general', null));
    if (chart.kubou.mutual) kp.push(P('kubou.gokan', 0.45, 'general', null));
    blocks.push(B('kubou', 'lab.blockKubou', kp, null));
    // 大運
    if (withDaiun) {
      var tr = chart.daiun.tracks, dp;
      for (i = 0; i < tr.length; i++) {
        dp = [];
        var cur = stepAt(tr[i], now);
        if (cur) {
          dp.push(P('daiun.' + tsName(cur.ts), 0.6, TS_MAIN[cur.ts], null, { n: Math.floor(cur.startAge) }));
          dp.push(P('daiun.jn.' + jnName(cur.jn), 0.4, 'general', JN_TONE[cur.jn], { n: Math.floor(cur.startAge) }));
        }
        if (i === 0) dp.push(P('lab.noteDaiunStart', 0.3, 'general', null));   // 最初の大運の干支は未確定(月柱の次か、月柱そのものか)という短い注
        blocks.push(B(tr.length === 1 ? 'daiun' : 'daiun_' + tr[i].dir, tr.length === 1 ? 'lab.blockDaiun' : (tr[i].dir === 'fwd' ? 'lab.blockDaiunFwd' : 'lab.blockDaiunRev'), dp, i === 0 ? 'daiun' : null));
      }
    }
    // 知らせ
    var notes = [];
    if (!chart.timeKnown) notes.push(P('lab.noteNoHour', 0.3, 'general', null));
    if (chart.alt.zi) notes.push(P('lab.noteZiAlt', 0.3, 'general', null));
    if (chart.alt.solar) notes.push(P('lab.noteSolarAlt', 0.3, 'general', null));
    if (withDaiun && chart.daiun.tracks.length === 2) notes.push(P('lab.noteDaiunBoth', 0.3, 'general', null));
    notes.push(P('lab.noteStrength', 0.2, 'general', null));
    notes.push(P('lab.noteZokan', 0.2, 'general', null));
    blocks.push(B('note', 'lab.blockNote', notes, null));
    return blocks;
  }

  /* ---- 運の読み: こまの作り ---- */
  /* 2時間こま(時辰)。時辰は 23-1, 1-3, ... なので、期間の端で切った時辰の並びにする */
  function hourSlices(period, chart, ziMode) {
    var tz = period.tz, out = [], t = period.start, guard = 0;
    while (t < period.end && guard++ < 40) {
      var pp = Period.parts(t, tz);
      var nb = (pp.h % 2 === 1) ? pp.h + 2 : pp.h + 1;
      var next = Period.at(pp.y, pp.m, pp.d, nb, 0, tz);
      if (next <= t) next = t + HOUR;
      var e = Math.min(next, period.end), mid = Math.floor((t + e) / 2);
      var fp = Koyomi.fourPillars(mid, Place.tzOffsetMinutes(tz, mid), { ziMode: ziMode });
      out.push({ start: t, end: e, kind: 'hour', idx: fp.hour, day: fp.day });
      t = next;
    }
    return out;
  }
  function daySlices(period) {
    var out = [], i, sl = period.slices;
    for (i = 0; i < sl.length; i++) {
      var pp = Period.parts(sl[i].start, period.tz);
      out.push({ start: sl[i].start, end: sl[i].end, kind: 'day', idx: Koyomi.dayGanzhi(pp.y, pp.m, pp.d) });
    }
    return out;
  }
  function monthSlices(period) {
    var out = [], i, sl = period.slices;
    for (i = 0; i < sl.length; i++) {
      var mid = Math.floor((sl[i].start + sl[i].end) / 2);
      out.push({ start: sl[i].start, end: sl[i].end, kind: 'month', idx: Koyomi.monthPillar(mid).index });
    }
    return out;
  }
  function yearSlices(period) {
    var out = [], i, sl = period.slices;
    for (i = 0; i < sl.length; i++) {
      var pp = Period.parts(sl[i].start, period.tz);
      out.push({ start: sl[i].start, end: sl[i].end, kind: 'year', idx: yearIdx(pp.y), year: pp.y });
    }
    return out;
  }

  /* 年の運(年柱に、その時の大運を重ね合わせた形。大運の向きが決まらないときは両方の平均)。
     最初の大運が始まる前(立運より前)は、大運の代わりに命式の月柱を重ねる(大運は月柱から先へ進む柱なので、その手前は月柱。
     重ねないと、幼い時期の年だけ値が縮まずに大きく振れる) */
  function yearLuck(yIdx, mid, chart) {
    var pl = pillar(yIdx), v = themeValues(pl.stem, pl.branch, chart), ds = [], i, st;
    for (i = 0; i < chart.daiun.tracks.length; i++) { st = stepAt(chart.daiun.tracks[i], mid); if (st) ds.push(themeValues(st.stem, st.branch, chart)); }
    if (!ds.length) { var mp = chart.pillars.month; ds.push(themeValues(mp.stem, mp.branch, chart)); }
    return blendThemes(v, meanOf(ds), 1, 0.6);
  }
  /* こまの柱そのものの値(文の選び方と向きに使う)。年のこまは年の運 */
  function sliceValues(sl, chart) {
    if (sl.kind === 'year') return yearLuck(sl.idx, Math.floor((sl.start + sl.end) / 2), chart);
    var pl = pillar(sl.idx);
    return themeValues(pl.stem, pl.branch, chart);
  }
  /* 点数と流れの棒に使う値。こまの柱に、それを包む一回り大きな柱を同じ重みで重ねる
     (2時間のこま=時柱と日柱、日のこま=日柱と月柱、月のこま=月柱と年の運。年は立春で替わる)。
     期間の点は、このこまの値の平均なので、大きな数字と棒がそろう。年のこま(10年・一生涯)は年の運のまま */
  function scoreValues(sl, own, chart) {
    if (sl.kind === 'year') return own;
    var mid = Math.floor((sl.start + sl.end) / 2), outer, pl;
    if (sl.kind === 'hour') { pl = pillar(sl.day); outer = themeValues(pl.stem, pl.branch, chart); }
    else if (sl.kind === 'day') { pl = pillar(Koyomi.monthPillar(mid).index); outer = themeValues(pl.stem, pl.branch, chart); }
    else outer = yearLuck(Koyomi.yearPillar(mid).index, mid, chart);
    return blendThemes(own, outer, 1, 1);
  }

  function unSigns(slices, vals, chart) {
    var themes = meanOf(vals), i, outSl = [];
    var best = -1, bestAbs = -1;
    for (i = 0; i < slices.length; i++) {
      var pl = pillar(slices[i].idx);
      outSl.push({ start: slices[i].start, end: slices[i].end, themes: vals[i], flow: flowOf(pl.stem, pl.branch, chart) });
      if (Math.abs(vals[i].general) > bestAbs) { bestAbs = Math.abs(vals[i].general); best = i; }
    }
    return { themes: themes, flow: best >= 0 ? outSl[best].flow : null, slices: outSl, dates: null, element: elementSigns(chart), timeLuck: true, gain: W_SCORE };
  }

  /* テーマごとの見どころ = 期間のこまの中で、そのテーマが一番よく出るこま(その人の60の干支の中での順位が一番上のこま)。
     日のこま(週・1か月)と月のこま(3か月〜来年)用。見出しにその日(月のこまは、月の運のまとまりと同じ、その月柱の最初のこまの日)を添える。
     3か月と半年のこまは週で、同じ月柱の週が並ぶので、月柱ごとに最初のこまだけを候補にする。
     「一番はっきり出るこま(上でも下でも)」を一つ選ぶ形だと、値の偏り(上に長く伸びる人・下に長く伸びる人)やこまの数の少なさで、
     身の強さによって「いつもよい側」「いつも整える側」に分かれた(1か月 70%・59%・41%、今年 jnYin 'same' で 68%・36%・16%)。
     一番よいこまだけを選べば、だれでもテーマごとに1つずつで、向きは順位で決まる(期間のこまが全部その人のふだんより下なら、整える色になる)。
     同じ順位のこまが並んだときは、生まれと期間の始まりから決まる番号で選ぶ(先のこまに寄せない)。よい日(dates)は順位が DATE_MIN より上のとき。
     段落の重みは、その人の幅の中での高さ(sideNorm)で決め、同じ重みになったときの順(ひとこと・要点に先に出るテーマ)も、
     同じ番号でテーマを回して決める(いつも総合・恋愛・仕事の順にならないように) */
  var DATE_MIN = 0.2;
  function seedOf(chart, slices) {
    var a = Math.floor(chart.birthMs / 60000) % 9973, b = Math.floor(slices[0].start / 60000) % 9973;
    if (a < 0) a += 9973;
    if (b < 0) b += 9973;
    return a * 31 + b * 17;
  }
  function highlightBlocks(slices, vals, chart, tz, dates, monthly) {
    var blocks = [], ti, i, base = baseOf(chart), seed = seedOf(chart, slices), rot = seed % THEMES.length;
    for (ti = 0; ti < THEMES.length; ti++) {
      var th = THEMES[ti], top = -2, cands = [];
      for (i = 0; i < slices.length; i++) {
        if (monthly && i > 0 && slices[i].idx === slices[i - 1].idx) continue;   // 同じ月柱の続きの週は、その月柱の最初のこまで代表する
        var r = rankOf(vals[i][th], th, base);
        if (r > top + 1e-9) { top = r; cands = [i]; } else if (r > top - 1e-9) cands.push(i);
      }
      var bi = cands[(seed + ti * 131) % cands.length], tie = 0.001 * (THEMES.length - (ti + rot) % THEMES.length);
      var sl = slices[bi], pl = pillar(sl.idx), ts = tsOf(chart.dm, pl.stem), jn = jnOf(chart.dm, pl.branch, chart.opts);
      var d = isoDate(sl.start, tz), mag = Math.min(1, Math.abs(sideNorm(vals[bi][th], th, base))), tone = toneOf(vals[bi][th], th, chart);
      var wv = { d: d, at: sl.start, when: monthly ? 'month' : 'day' };   // at と when: ひとことと要点の行に添える日付の印(ui/result.js)
      var ps = [P('un.' + tsName(ts) + '.' + th, round3(0.3 + 0.25 * mag + tie), th, tone, wv)];
      if (th !== 'general') ps.push(P('unjn.' + jnName(jn) + '.' + th, round3(0.25 + 0.2 * mag + tie), th, JN_TONE[jn], wv));
      blocks.push(B('th_' + th, (monthly ? 'lab.blockThemeM_' : 'lab.blockThemeD_') + th, ps, null, { d: d }));
      if (dates && top > DATE_MIN) dates.push({ ms: sl.start, th: th, tone: tone, k: K('un.' + tsName(ts) + '.' + th) });
    }
    return blocks;
  }

  /* 月柱の流れ(月・週のこま): 続く同じ月柱を1つにして、その月の運の段落を出す */
  function monthPillarBlocks(slices, chart, tz) {
    var blocks = [], last = -1, i;
    for (i = 0; i < slices.length; i++) {
      if (slices[i].idx === last) continue;
      last = slices[i].idx;
      var pl = pillar(slices[i].idx), ts = tsOf(chart.dm, pl.stem), jn = jnOf(chart.dm, pl.branch, chart.opts);
      var d = isoDate(slices[i].start, tz), mv = function () { return { d: d, at: slices[i].start, when: 'month' }; };
      blocks.push(B('m' + i, 'lab.blockMonthPillar', [
        P('un.' + tsName(ts) + '.general', 0.5, 'general', toneOf(themeValues(pl.stem, pl.branch, chart).general, 'general', chart), mv()),
        P('un.' + tsName(ts) + '.' + TS_MAIN[ts], 0.45, TS_MAIN[ts], toneOf(themeValues(pl.stem, pl.branch, chart)[TS_MAIN[ts]], TS_MAIN[ts], chart), mv()),
        P('unjn.' + jnName(jn) + '.' + JN_MAIN_TH[jn], 0.35, JN_MAIN_TH[jn], JN_TONE[jn], mv())
      ], null, { d: d }));
    }
    return blocks;
  }

  /* 歳運の段落(年の干支) */
  /* 運の段落の差しこみ。ひとことと要点の行に添える印(ui/result.js の whenMark)のために、どの時の話かを持たせる。
     見どころと月の運は at(こまの始まりの時刻)と when('day' か 'month')、歳運と大運は wk(印の文のキー)。
     月のこまの期間の要点では、見どころ・月の運・歳運・大運の行が同じテーマの行に並ぶので、どれにも印がないと、
     印のない行が上の行と同じ時の話に見える */
  function vYear(y) { return { n: y, wk: K('lab.whenSaiun') }; }
  /* 大運の向きが2つ(性別を選ばない人)のときは、印に向きを入れる(同じ歳から始まる順行と逆行の大運を取り違えないように) */
  function vDaiun(age, dir) { return { n: age, wk: K(dir === 'fwd' ? 'lab.whenDaiunFwd' : dir === 'rev' ? 'lab.whenDaiunRev' : 'lab.whenDaiun') }; }
  function saiunParas(y, chart) {
    var pl = pillar(yearIdx(y)), ts = tsOf(chart.dm, pl.stem), jn = jnOf(chart.dm, pl.branch, chart.opts);
    var ps = [P('saiun.' + tsName(ts), 0.5, TS_MAIN[ts], null, vYear(y)), P('saiun.jn.' + jnName(jn), 0.35, 'general', JN_TONE[jn], vYear(y))];
    if (chart.kubou.branches.indexOf(pl.branch) >= 0) ps.push(P('kubou.' + chart.kubou.group + '.year', 0.4, 'general', null, vYear(y)));
    return ps;
  }
  /* 大運の段落(期間にかかる大運) */
  function daiunBlocks(chart, period, withPre) {
    var blocks = [], tr = chart.daiun.tracks, i, j;
    for (i = 0; i < tr.length; i++) {
      var ps = [];
      for (j = 0; j < tr[i].steps.length; j++) {
        var s = tr[i].steps[j];
        if (s.endMs <= period.start || s.startMs >= period.end) continue;
        var dd = tr.length > 1 ? tr[i].dir : null;
        ps.push(P('daiun.' + tsName(s.ts), 0.55, TS_MAIN[s.ts], null, vDaiun(Math.floor(s.startAge), dd)));
        ps.push(P('daiun.jn.' + jnName(s.jn), 0.35, 'general', JN_TONE[s.jn], vDaiun(Math.floor(s.startAge), dd)));
      }
      if (i === 0 && ps.length) ps.push(P('lab.noteDaiunStart', 0.25, 'general', null));
      blocks.push(B(tr.length === 1 ? 'daiun' : 'daiun_' + tr[i].dir, tr.length === 1 ? 'lab.blockDaiun' : (tr[i].dir === 'fwd' ? 'lab.blockDaiunFwd' : 'lab.blockDaiunRev'), ps, i === 0 ? 'daiun' : null));
    }
    return blocks;
  }

  function periodOf(input, ctx, profile) {
    if (ctx.period) return ctx.period;
    return Period.resolve(input.period || 'today', { now: ctx.now, tz: ctx.tz || Period.defaultTz(), birthMs: Profile.birthMs(profile) });
  }

  function needProfile(p) { if (!p || !p.birth) throw new Error('FukugoM.shichu: profile が要る'); }

  function runMeishiki(input, ctx) {
    needProfile(input.profile);
    var chart = chartOf(input.profile, ctx);
    var blocks = natalBlocks(chart, true, ctx.now);
    var sg = { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: elementSigns(chart), timeLuck: false };
    return { v: 1, method: ID, mode: 'meishiki', at: ctx.now, period: null, input: { profile: clone(input.profile) },
      data: { chart: chart, now: ctx.now }, blocks: blocks, signs: sg, score: Reading.scoreOf(sg) };
  }

  function runUn(input, ctx) {
    needProfile(input.profile);
    var chart = chartOf(input.profile, ctx);
    var period = periodOf(input, ctx, input.profile), tz = period.tz;
    var set = settingsOf(ctx), unit = period.unit, kind, slices, i;
    if (unit === '2h') { kind = 'hour'; slices = hourSlices(period, chart, set.ziMode); }
    else if (unit === 'day') { kind = 'day'; slices = daySlices(period); }
    else if (unit === 'week' || unit === 'month') { kind = 'month'; slices = monthSlices(period); }
    else { kind = 'year'; slices = yearSlices(period); }
    var vals = [], svals = [];
    for (i = 0; i < slices.length; i++) { vals.push(sliceValues(slices[i], chart)); svals.push(scoreValues(slices[i], vals[i], chart)); }
    var sg = unSigns(slices, svals, chart);
    var blocks = [], dates = [];
    if (kind === 'hour') {
      var first = pillar(slices[0].day);
      var dayTs = tsOf(chart.dm, first.stem);
      blocks.push(B('flow', 'lab.blockFlowHour', [], 'unflow'));
      blocks.push(B('day', 'lab.blockDayPillar', [P('un.' + tsName(dayTs) + '.general', 0.5, 'general', toneOf(themeValues(first.stem, first.branch, chart).general, 'general', chart), { d: isoDate(slices[0].start, tz) })], null, { d: isoDate(slices[0].start, tz) }));
      for (i = 0; i < slices.length; i++) {
        var pl = pillar(slices[i].idx), ts = tsOf(chart.dm, pl.stem), jn = jnOf(chart.dm, pl.branch, chart.opts);
        var thj = JN_MAIN_TH[jn], d = isoDate(slices[i].start, tz);
        blocks.push(B('h' + i, 'lab.blockHourB_' + pl.branch, [
          P('un.' + tsName(ts) + '.' + TS_MAIN[ts], 0.4, TS_MAIN[ts], toneOf(vals[i][TS_MAIN[ts]], TS_MAIN[ts], chart), { d: d }),
          P('unjn.' + jnName(jn) + '.' + thj, 0.3, thj, JN_TONE[jn], { d: d })
        ], null));
      }
    } else if (kind === 'day') {
      blocks.push(B('flow', 'lab.blockFlowDay', [], 'unflow'));
      blocks = blocks.concat(highlightBlocks(slices, vals, chart, tz, dates));
      sg.dates = dates;
    } else if (kind === 'month') {
      blocks.push(B('flow', 'lab.blockFlowMonth', [], 'unflow'));
      blocks = blocks.concat(monthPillarBlocks(slices, chart, tz));
      blocks = blocks.concat(highlightBlocks(slices, vals, chart, tz, null, true));
      // 期間の年の歳運
      var ys = {}, ylist = [];
      for (i = 0; i < slices.length; i++) {
        var yy = Period.parts(Math.floor((slices[i].start + slices[i].end) / 2), tz).y;
        if (!ys[yy]) { ys[yy] = true; ylist.push(yy); }
      }
      for (i = 0; i < ylist.length; i++) blocks.push(B('y' + ylist[i], 'lab.blockSaiun', saiunParas(ylist[i], chart), null, { n: ylist[i] }));
      // 期間の真ん中の大運
      var midMs = Math.floor((period.start + period.end) / 2), tr = chart.daiun.tracks, dp = [];
      for (i = 0; i < tr.length; i++) {
        var st = stepAt(tr[i], midMs);
        var ps = [];
        var dd2 = tr.length > 1 ? tr[i].dir : null;
        if (st) { ps.push(P('daiun.' + tsName(st.ts), 0.4, TS_MAIN[st.ts], null, vDaiun(Math.floor(st.startAge), dd2))); ps.push(P('daiun.jn.' + jnName(st.jn), 0.3, 'general', JN_TONE[st.jn], vDaiun(Math.floor(st.startAge), dd2))); }
        if (ps.length) dp.push(B(tr.length === 1 ? 'daiun' : 'daiun_' + tr[i].dir, tr.length === 1 ? 'lab.blockDaiun' : (tr[i].dir === 'fwd' ? 'lab.blockDaiunFwd' : 'lab.blockDaiunRev'), ps, null));
      }
      blocks = blocks.concat(dp);
    } else if (period.scale === 'decade') {
      blocks.push(B('flow', 'lab.blockFlowYear', [], 'unflow'));
      blocks = blocks.concat(daiunBlocks(chart, period, false));
      for (i = 0; i < slices.length; i++) blocks.push(B('y' + slices[i].year, 'lab.blockSaiun', saiunParas(slices[i].year, chart), null, { n: slices[i].year }));
    } else {
      // 一生涯: 命式の図と日干、大運の並び、いまの年の歳運
      blocks.push(B('chart', 'lab.blockChart', [], 'chart'));
      blocks.push(B('dm', 'lab.blockDm', [P('dm.' + chart.dm, 0.8, 'general', null)], null));
      blocks = blocks.concat(daiunBlocks(chart, period, true));
      var nowY = Period.parts(ctx.now, tz).y;
      for (i = 0; i < slices.length; i++) if (slices[i].year === nowY) { blocks.push(B('ynow', 'lab.blockSaiun', saiunParas(nowY, chart), null, { n: nowY })); break; }
    }
    var dataSlices = [];
    for (i = 0; i < slices.length; i++) dataSlices.push({ start: slices[i].start, end: slices[i].end, idx: slices[i].idx, kind: slices[i].kind, g: svals[i].general });
    return { v: 1, method: ID, mode: 'un', at: ctx.now, period: period, input: { profile: clone(input.profile), period: period.kind },
      data: { chart: chart, kind: kind, slices: dataSlices, scale: period.scale, unit: unit, now: ctx.now },
      blocks: blocks, signs: sg, score: Reading.scoreOf(sg) };
  }

  /* ---- 入力の欄 ---- */
  function form(mode) {
    if (mode === 'meishiki') return [{ id: 'profile', type: 'profile', label: K('lab.f_profile') }];
    if (mode === 'un') return [
      { id: 'profile', type: 'profile', label: K('lab.f_profile') },
      { id: 'period', type: 'period', label: K('lab.f_period'), def: 'today' }
    ];
    throw new Error('FukugoM.shichu: 知らない占い方 ' + mode);
  }

  function run(mode, input, ctx) {
    if (MODES.indexOf(mode) < 0) throw new Error('FukugoM.shichu: 知らない占い方 ' + mode);
    input = input || {};
    ctx = ctx || {};
    if (ctx.now == null) ctx = { now: Date.now(), period: ctx.period, settings: ctx.settings, rand: ctx.rand, history: ctx.history, tz: ctx.tz };
    return mode === 'meishiki' ? runMeishiki(input, ctx) : runUn(input, ctx);
  }

  return {
    id: ID, modes: MODES.slice(), form: form, run: run,
    needs: { meishiki: ['profile'], un: ['profile', 'period'] },
    /* 試験と文の一覧を作る道具のための、表と小さな計算 */
    tables: { ZOKAN: ZOKAN, JN_START: JN_START, JN_TONE: JN_TONE, TS: TS, JN: JN, EL: EL, TS_MAIN: TS_MAIN, JN_MAIN_TH: JN_MAIN_TH, FAV: FAV, KUBOU_MUTUAL: KUBOU_MUTUAL },
    tsOf: tsOf, jnOf: jnOf, mainStem: mainStem, kubouGroup: kubouGroup, kubouBranches: kubouBranches, kubouMutual: kubouMutual,
    chartOf: chartOf, splitDays: splitDays, startOf: startOf, strengthOf: strengthOf, themeValues: themeValues
  };
});
