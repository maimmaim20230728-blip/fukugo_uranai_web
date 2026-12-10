/* そよぎ式・複合占い 六曜の部品(FukugoM.rokuyo)
   ・日本の旧暦(UTC+9)で、日ごとの六曜を出す。六曜は (旧暦の月 + 日) を6で割った余りの順(core/koyomi.js)。
   ・日付は「その人の時間帯の日付」(FukugoPeriod.parts)。日付が決まれば六曜はどの時間帯でも同じ。
   ・期間の端: 終わりの時刻はふくまない(今日=その日の0時から翌日の0時まで=1日)。始まりと終わりの日の一部でもかかる日は数える。
   ・長い期間(10年・一生涯・2年を超える自由な期間)は六曜を使わない(設計書 5-5)。点数も付けない。
   ・しるし: 大安 +1・先勝 +0.5・友引 +0.5・先負 0・赤口 -0.3・仏滅 -0.3 を総合に。強く出る日は大安の日。
   ・しるしのこま(signs.slices)と点の流れ(score.series): 六曜は1日の中で変わらないので、今日・明日・半日(scale が day か halfday)は
     期間の 2時間こま(period.slices)を使わず、日ごとに期間の端で切ったこまにする(今日・明日は1こま、15時からの半日は2こま)。
     1こまのとき FukugoReading.compose は best を出さず、点の流れの棒も描かれない。日〜週(days)と月〜年(months)は period.slices のまま。
   ・いまの時間帯の一文(案23): 今日と半日の占いで、占った時の now がその期間にあるとき、いまの時刻(その人の時間帯の時)が、その日の六曜の言い伝えで
     「よい時間帯」か「控えめにと言われる時間帯」かを、書いておいた短い一文で読みに添える(data.hour と読みのまとまり 'hour')。
     言い伝え: 先勝=午前がよく午後は控える・友引=朝と夕方がよく昼(午前11時から午後1時)は控える・先負=午前は控えて午後がよい・
     仏滅=一日を通して控えめ・大安=一日よい・赤口=正午ごろ(午前11時から午後1時)だけよい。友引で昼のほかの時間(夜も)は、よい側にまとめる。
   ・暦の言い伝え(案24): 十二直・一粒万倍日・天赦日・不成就日・巳の日(己巳の日)を、日ごとの一覧(data.days の ju・ic・ts・fj・mi・tc)と読み(まとまり 'rekichu')に足す。
     決まりは、少なくとも2つの別々の暦の資料で一致を確かめたもの(2026年・2027年の公表されている暦と照らした。tests/m_rokuyo.test.js)。
     ・日付は六曜と同じく、その人の時間帯の日付を、日本の暦の日付(UTC+9)として扱う。
     ・節月: 二十四節気の「節」(小寒・立春・啓蟄…=偶数の k)の日(日本時間の日付)から月が替わる。月の十二支は 立春=寅、啓蟄=卯、清明=辰、立夏=巳、
       芒種=午、小暑=未、立秋=申、白露=酉、寒露=戌、立冬=亥、大雪=子、小寒=丑。節の計算は core/koyomi.js(四柱推命と同じ)。
     ・十二直: 建・除・満・平・定・執・破・危・成・納・開・閉の12。その日の十二支が月の十二支と同じ日が「建」で、以後十二支の順に並ぶ。
       (日の十二支 − 月の十二支) を12で割った余りが十二直の番号。節入りの日に月が替わるので、節入りの日は前の日と同じ十二直が2日続く
       (Wikipedia「十二直」の「節月の最初の日に前の日の十二直を繰り返す」と同じ。koyominote・koyomishokunin・koyomil の2027年の表と一致)。
     ・一粒万倍日: 節月ごとに決まった日の十二支の日。寅月=丑・午、卯月=寅・酉、辰月=子・卯、巳月=卯・辰、午月=巳・午、未月=午・酉、
       申月=子・未、酉月=卯・申、戌月=午・酉、亥月=酉・戌、子月=子・亥、丑月=子・卯(Wikipedia「一粒万倍日」の節ごとの表。JR東日本・JALの2026年の表と一致)。
     ・天赦日: 春(寅卯辰の節月)=戊寅、夏(巳午未)=甲午、秋(申酉戌)=戊申、冬(亥子丑)=甲子の日。年に5〜6日(2026年=3/5・5/4・5/20・7/19・10/1・12/16)。
     ・不成就日(決まりが資料で分かれうる日): 旧暦の月日で決まる、いちばん広く使われている表を選んだ。国立国会図書館「日本の暦」と bestcalendar.jp が同じ表。
       旧暦の 1・7月=3,11,19,27日 / 2・8月=2,10,18,26日 / 3・9月=1,9,17,25日 / 4・10月=4,12,20,28日 / 5・11月=5,13,21,29日 / 6・12月=6,14,22,30日。
       閏月は、資料に定めが書かれていないので、六曜と同じく前の月と同じ番号の月として数える(2026年・2027年に閏月は無い)。
       ほかの決め方(日の干支と月の干支の五行から8日おきに置く、という成り立ちの説明はあるが、実際の暦は上の表)は選ばなかった。
     ・巳の日: 日の十二支が巳(12日に1度)。己巳の日: 日の干支が己巳(60日に1度。巳の日のうちの特によいとされる日)。
   ・文は書いておいた文を並べるだけ。言い伝えは言い伝えとして書く(結果の読みは i18n の rokuyo 部分)。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./koyomi.js'), require('./period.js'), require('./reading.js'));
  else { root.FukugoM = root.FukugoM || {}; root.FukugoM.rokuyo = factory(root.FukugoKoyomi, root.FukugoPeriod, root.FukugoReading); }
})(this, function (Koyomi, Period, Reading) {
  'use strict';
  /* 順番は FukugoKoyomi.ROKUYO(大安・赤口・先勝・友引・先負・仏滅) */
  var VAL = [1, -0.3, 0.5, 0.5, 0, -0.3];
  var FLOW = ['advance', 'pause', 'advance', 'connect', 'settle', 'change'];
  /* 期間の scale → 見せ方。ここに無い scale(decade・life)は六曜を使わない */
  var LAYOUT_OF = { halfday: 'cards', day: 'cards', days: 'tiles', months: 'months' };
  var PERIODS = ['halfday', 'today', 'tomorrow', 'week', 'month', '3months', 'halfyear', 'thisyear', 'nextyear'];
  var MAX_DAYS = 800;
  /* 暦の言い伝え(案24): 段落の重み。天赦日が少なく目立つ。いまの時間帯の一文は、占った時のことなので一番上 */
  var W_HOUR = 0.85, W_JU = 0.4;
  var W_FLAG = { tensha: 0.75, ichi: 0.6, tsuchi: 0.55, mi: 0.5, fujo: 0.45 };
  var TONE_FLAG = { tensha: 0.8, ichi: 0.5, tsuchi: 0.4, mi: 0.3, fujo: -0.2 };
  var FLAG_ORDER = ['tensha', 'ichi', 'tsuchi', 'mi', 'fujo'];
  /* 日の attribute 名(data.days の短い名前) */
  var FLAG_KEY = { tensha: 'ts', ichi: 'ic', tsuchi: 'tc', mi: 'mi', fujo: 'fj' };
  /* 十二直: 建 0 … 閉 11。節月(月の十二支)ごとの一粒万倍日の日の十二支(子0 丑1 寅2 卯3 辰4 巳5 午6 未7 申8 酉9 戌10 亥11) */
  var ICHI_BRANCH = { 2: [1, 6], 3: [2, 9], 4: [0, 3], 5: [3, 4], 6: [5, 6], 7: [6, 9], 8: [0, 7], 9: [3, 8], 10: [6, 9], 11: [9, 10], 0: [0, 11], 1: [0, 3] };
  /* 天赦日の干支(春=戊寅・夏=甲午・秋=戊申・冬=甲子)。月の十二支から季節を引く */
  var TENSHA_STEM_BRANCH = { spring: [4, 2], summer: [0, 6], autumn: [4, 8], winter: [0, 0] };
  /* 不成就日: 旧暦の月(1〜12)を6で割った並び。月が 1・7 → 0番目 … 6・12 → 5番目 */
  var FUJO_DAYS = [[3, 11, 19, 27], [2, 10, 18, 26], [1, 9, 17, 25], [4, 12, 20, 28], [5, 13, 21, 29], [6, 14, 22, 30]];
  /* 段落の重み(ひとことで上から選ぶとき用)。その六曜の日が期間の中で多いほど大きい */
  var W_MEANING = [0.3, 0.4], W_WAY = [0.4, 0.5];
  /* 点数での六曜の強さ(重みは小さく)。しるしの強さは VAL のまま、点数に直すときに W_SCORE を掛ける(gain)。
     六曜は総合だけを語るので、点数も総合のテーマだけで出す(rated)。恋愛やお金の棒は出さない。
     6日で巡る暦なので、期間をならすと、始まりの日が少し違うだけのほぼ同じ点になる。1日と半日だけ点を出し、週と月は日ごとの流れ(flowOnly)、
     3か月以上の期間は、流れも出さず日の一覧で見せる(flowList)。月ごとの棒はほぼ同じ高さで、週ごとの棒が動くのは
     主に期間の端の短い週と、巡りと週の区切りのずれのため(docs/stage1_spec.md 4章) */
  var W_SCORE = 0.3;

  function round3(x) { return Math.round(x * 1000) / 1000; }

  /* 干支の番号(0〜59) ← 天干と地支 */
  function ganzhiNo(stem, branch) { for (var i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i; return -1; }
  var TENSHA_NO = {};
  (function () { for (var k in TENSHA_STEM_BRANCH) TENSHA_NO[k] = ganzhiNo(TENSHA_STEM_BRANCH[k][0], TENSHA_STEM_BRANCH[k][1]); })();
  var TSUCHI_NO = ganzhiNo(5, 5);       // 己巳

  /* 節入り(月が替わる12の節)の日(日本時間の日付のユリウス通日)と、その月の十二支を、年ごとに覚える */
  var setsuCache = {};
  function setsuOf(y) {
    if (setsuCache[y]) return setsuCache[y];
    var out = [], yy, ts, i;
    for (yy = y - 1; yy <= y + 1; yy++) {
      ts = Koyomi.termsOfYear(yy);
      for (i = 0; i < ts.length; i++) if (ts[i].k % 2 === 0) out.push({ j: Koyomi.localJdn(ts[i].ms, 540), b: (ts[i].k / 2 + 1) % 12 });
    }
    out.sort(function (a, b) { return a.j - b.j; });
    setsuCache[y] = out;
    return out;
  }
  /* その日の節月の十二支(0〜11) */
  function monthBranch(y, j) {
    var list = setsuOf(y), b = list[0].b, i;
    for (i = 0; i < list.length; i++) { if (list[i].j <= j) b = list[i].b; else break; }
    return b;
  }
  /* 公暦の日付と旧暦(月・日)から、暦の言い伝えの印を出す。lm・ld は旧暦の月と日(閏月は前の月と同じ番号) */
  function koyomiInfo(y, m, d, lm, ld) {
    var j = Koyomi.jdn(y, m, d), gz = Koyomi.dayGanzhi(y, m, d), br = gz % 12, mb = monthBranch(y, j);
    var season = (mb >= 2 && mb <= 4) ? 'spring' : (mb >= 5 && mb <= 7) ? 'summer' : (mb >= 8 && mb <= 10) ? 'autumn' : 'winter';
    var ichi = ICHI_BRANCH[mb];
    var fj = FUJO_DAYS[(lm - 1) % 6], fjHit = 0, i;
    for (i = 0; i < fj.length; i++) if (fj[i] === ld) fjHit = 1;
    return {
      ju: ((br - mb) % 12 + 12) % 12,
      ic: (ichi[0] === br || ichi[1] === br) ? 1 : 0,
      ts: gz === TENSHA_NO[season] ? 1 : 0,
      fj: fjHit,
      mi: br === 5 ? 1 : 0,
      tc: gz === TSUCHI_NO ? 1 : 0
    };
  }

  /* いまの時間帯(案23): その日の六曜 idx と、その人の時間帯の時 h(0〜23)から 'good' か 'hold'。
     大安=一日よい・仏滅=一日控えめ・赤口=11時から13時だけよい・先勝=午前がよい・先負=午後がよい・友引=11時から13時だけ控える */
  function hourState(idx, h) {
    var noon = h >= 11 && h < 13;
    if (idx === 0) return 'good';
    if (idx === 5) return 'hold';
    if (idx === 1) return noon ? 'good' : 'hold';
    if (idx === 2) return h < 12 ? 'good' : 'hold';
    if (idx === 3) return noon ? 'hold' : 'good';
    return h < 12 ? 'hold' : 'good';      // 先負
  }

  /* 期間にかかる日(その人の時間帯の日付)を、前から並べる */
  function dayList(period) {
    var tz = period.tz;
    var a = Period.parts(period.start, tz);
    var b = Period.parts(Math.max(period.start, period.end - 1), tz);
    var j0 = Koyomi.jdn(a.y, a.m, a.d), j1 = Koyomi.jdn(b.y, b.m, b.d);
    var out = [];
    for (var j = j0; j <= j1; j++) {
      var g = Koyomi.fromJdn(j);
      var r = Koyomi.rokuyo(g.y, g.m, g.d, 540);
      var ms = Period.at(g.y, g.m, g.d, 0, 0, tz), end = Period.at(g.y, g.m, g.d + 1, 0, 0, tz);
      if (end <= ms) continue;     // 日付変更線を移して存在しなかった日(Pacific/Apia の 2011-12-30)は数えない
      var ki = koyomiInfo(g.y, g.m, g.d, r.lunar.month, r.lunar.day);
      out.push({
        y: g.y, m: g.m, d: g.d, wd: (j + 1) % 7, idx: r.index,
        lm: r.lunar.month, ld: r.lunar.day, leap: r.lunar.leap ? 1 : 0,
        ju: ki.ju, ic: ki.ic, ts: ki.ts, fj: ki.fj, mi: ki.mi, tc: ki.tc,
        ms: ms, end: end
      });
    }
    return out;
  }

  /* s〜e(終わりはふくまない)にかかる日の値の平均。かかった長さで重みを付ける */
  function avgOver(days, s, e) {
    var sum = 0, w = 0, k;
    for (k = 0; k < days.length; k++) {
      var o = Math.min(e, days[k].end) - Math.max(s, days[k].ms);
      if (o > 0) { sum += VAL[days[k].idx] * o; w += o; }
    }
    return w ? sum / w : 0;
  }
  /* s〜e でいちばん長くかかっている日の六曜 */
  function mainIdx(days, s, e) {
    var tot = [0, 0, 0, 0, 0, 0], k, best = -1, bi = 0;
    for (k = 0; k < days.length; k++) {
      var o = Math.min(e, days[k].end) - Math.max(s, days[k].ms);
      if (o > 0) tot[days[k].idx] += o;
    }
    for (k = 0; k < 6; k++) if (tot[k] > best) { best = tot[k]; bi = k; }
    return bi;
  }

  /* しるしのこま。日〜週・月〜年は期間のこまのまま。今日・明日・半日(1日の中で六曜が変わらない)は、
     日ごとに期間の端で切ったこま(今日・明日は1こま) */
  function sliceList(period, days) {
    if (period.scale !== 'day' && period.scale !== 'halfday') return period.slices;
    var out = [], i;
    for (i = 0; i < days.length; i++) {
      var s = Math.max(days[i].ms, period.start), e = Math.min(days[i].end, period.end);
      if (e > s) out.push({ start: s, end: e });
    }
    return out.length ? out : period.slices;
  }

  function buildSigns(period, days) {
    var themes = Reading.emptyThemes();
    themes.general = round3(avgOver(days, period.start, period.end));
    var slices = [], i, list = sliceList(period, days);
    for (i = 0; i < list.length; i++) {
      var sl = list[i], th = Reading.emptyThemes();
      th.general = round3(avgOver(days, sl.start, sl.end));
      slices.push({ start: sl.start, end: sl.end, themes: th, flow: FLOW[mainIdx(days, sl.start, sl.end)] });
    }
    var dates = [];
    for (i = 0; i < days.length; i++) if (days[i].idx === 0) dates.push({ ms: days[i].ms, th: 'general', tone: VAL[0], k: 'rokuyo.ry.0' });
    return {
      themes: themes, flow: FLOW[mainIdx(days, period.start, period.end)], slices: slices,
      dates: dates, element: null, timeLuck: true, rated: ['general'], gain: W_SCORE,
      flowOnly: period.scale !== 'day' && period.scale !== 'halfday', flowList: period.scale === 'months'
    };
  }

  function meaningPara(idx, share) {
    return Reading.para('rokuyo.ry.' + idx, W_MEANING[0] + (W_MEANING[1] - W_MEANING[0]) * share, 'general', VAL[idx]);
  }
  function wayPara(idx, share) {
    return Reading.para('rokuyo.ry.' + idx + '.way', W_WAY[0] + (W_WAY[1] - W_WAY[0]) * share, 'general', VAL[idx]);
  }

  /* いまの時間帯の一文(案23)。今日と半日(cards)で、now が期間の中にあるときだけ。無ければ null */
  function hourOf(period, layout, days, now) {
    if (layout !== 'cards' || now == null || now < period.start || now >= period.end) return null;
    var i, day = null;
    for (i = 0; i < days.length; i++) if (now >= days[i].ms && now < days[i].end) { day = days[i]; break; }
    if (!day) return null;
    var h = Period.parts(now, period.tz).h;
    return { idx: day.idx, h: h, state: hourState(day.idx, h) };
  }
  function hourBlock(hr) {
    return Reading.block('hour', 'rokuyo.lab.blockHour',
      [Reading.para('rokuyo.ry.hour.' + hr.idx + '.' + hr.state, W_HOUR, 'general', hr.state === 'good' ? 0.3 : -0.3)], null, null);
  }

  /* 暦の言い伝え(案24)のまとまり。今日・半日(cards)は日の十二直と印、週より長い期間は期間にある印だけ */
  function rekichuBlock(layout, days) {
    var paras = [], seen = {}, i, f;
    var present = { tensha: 0, ichi: 0, tsuchi: 0, mi: 0, fujo: 0 };
    for (i = 0; i < days.length; i++) {
      var d = days[i];
      if (layout === 'cards' && typeof d.ju === 'number' && isFinite(d.ju) && !seen['j' + d.ju]) { seen['j' + d.ju] = 1; paras.push(Reading.para('rokuyo.ry.ju.' + d.ju, W_JU, 'general', 0)); }
      if (d.ts) present.tensha = 1;
      if (d.ic) present.ichi = 1;
      if (d.tc) present.tsuchi = 1; else if (d.mi) present.mi = 1;
      if (d.fj) present.fujo = 1;
    }
    for (i = 0; i < FLAG_ORDER.length; i++) {
      f = FLAG_ORDER[i];
      if (present[f]) paras.push(Reading.para('rokuyo.ry.' + f, W_FLAG[f], 'general', TONE_FLAG[f]));
    }
    return paras.length ? Reading.block('rekichu', 'rokuyo.lab.blockRekichu', paras, null, null) : null;
  }

  function buildBlocks(layout, days, hr) {
    var counts = [0, 0, 0, 0, 0, 0], first = [-1, -1, -1, -1, -1, -1], i;
    for (i = 0; i < days.length; i++) { counts[days[i].idx]++; if (first[days[i].idx] < 0) first[days[i].idx] = i; }
    var order = [];
    for (i = 0; i < 6; i++) if (counts[i]) order.push(i);
    if (layout === 'cards') order.sort(function (a, b) { return first[a] - first[b]; });          // 日の順
    else order.sort(function (a, b) { return (counts[b] - counts[a]) || (a - b); });               // 多い順
    var blocks = [Reading.block('calendar', layout === 'months' ? 'rokuyo.lab.blockCalendarMonths' : 'rokuyo.lab.blockCalendar', [], 'calendar', null)];
    if (hr) blocks.push(hourBlock(hr));
    var rk = rekichuBlock(layout, days);
    if (rk) blocks.push(rk);
    for (i = 0; i < order.length; i++) {
      var idx = order[i], share = counts[idx] / days.length;
      blocks.push(Reading.block('ry' + idx,
        layout === 'cards' ? 'rokuyo.lab.blockOne_' + idx : 'rokuyo.lab.blockMany_' + idx,
        [meaningPara(idx, share), wayPara(idx, share)], null, layout === 'cards' ? null : { n: counts[idx] }));
    }
    return blocks;
  }

  /* 長い期間: 六曜は使わない。六曜そのものの紹介だけを出す */
  function unusedBlocks() {
    var p = [], i;
    for (i = 0; i < 6; i++) p.push(meaningPara(i, 0));
    return [Reading.block('about', 'rokuyo.lab.blockAbout', p, 'unused', null)];
  }

  function form(mode) {
    if (mode !== 'days') return [];
    return [{ id: 'period', type: 'period', label: 'rokuyo.lab.field_period', periods: PERIODS.slice(), def: 'today' }];
  }

  /* 計算に読み込むものは無い。呼ぶ側が一律に load を呼んでもよいように、すぐ終わる Promise を返す */
  function load() { return Promise.resolve(); }

  function run(mode, input, ctx) {
    input = input || {}; ctx = ctx || {};
    if (mode !== 'days') throw new Error('FukugoM.rokuyo: 知らない占い方 ' + mode);
    var now = ctx.now != null ? ctx.now : null;
    var period = ctx.period;
    if (!period) period = Period.resolve(input.period || 'today', { now: now != null ? now : Date.now(), tz: ctx.tz || Period.defaultTz() });
    if (now == null) now = period.start;
    var layout = LAYOUT_OF[period.scale] || null;
    var days = layout ? dayList(period) : [];
    if (days.length > MAX_DAYS) { layout = null; days = []; }
    var unused = !layout;
    var counts = [0, 0, 0, 0, 0, 0], i;
    for (i = 0; i < days.length; i++) counts[days[i].idx]++;
    var signs, blocks, hr = null;
    if (unused) {
      signs = { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false };
      blocks = unusedBlocks();
    } else {
      signs = buildSigns(period, days);
      hr = hourOf(period, layout, days, ctx.now != null ? ctx.now : null);
      blocks = buildBlocks(layout, days, hr);
    }
    return {
      v: 1, method: 'rokuyo', mode: 'days', at: now, period: period,
      input: { period: period.kind },
      data: { tz: period.tz, scale: period.scale, layout: layout, unused: unused, days: days, counts: counts, hour: hr },
      blocks: blocks, signs: signs,
      score: signs.timeLuck ? Reading.scoreOf(signs) : null
    };
  }

  return { id: 'rokuyo', modes: ['days'], needs: { days: ['period'] }, form: form, load: load, run: run, VAL: VAL, FLOW: FLOW,
    hourState: hourState, koyomiInfo: koyomiInfo, JU: ['建', '除', '満', '平', '定', '執', '破', '危', '成', '納', '開', '閉'] };
});
