/* そよぎ式・複合占い 六曜の部品(FukugoM.rokuyo)
   ・日本の旧暦(UTC+9)で、日ごとの六曜を出す。六曜は (旧暦の月 + 日) を6で割った余りの順(core/koyomi.js)。
   ・日付は「その人の時間帯の日付」(FukugoPeriod.parts)。日付が決まれば六曜はどの時間帯でも同じ。
   ・期間の端: 終わりの時刻はふくまない(今日=その日の0時から翌日の0時まで=1日)。始まりと終わりの日の一部でもかかる日は数える。
   ・長い期間(10年・一生涯・2年を超える自由な期間)は六曜を使わない(設計書 5-5)。点数も付けない。
   ・しるし: 大安 +1・先勝 +0.5・友引 +0.5・先負 0・赤口 -0.3・仏滅 -0.3 を総合に。強く出る日は大安の日。
   ・しるしのこま(signs.slices)と点の流れ(score.series): 六曜は1日の中で変わらないので、今日・明日・半日(scale が day か halfday)は
     期間の 2時間こま(period.slices)を使わず、日ごとに期間の端で切ったこまにする(今日・明日は1こま、15時からの半日は2こま)。
     1こまのとき FukugoReading.compose は best を出さず、点の流れの棒も描かれない。日〜週(days)と月〜年(months)は period.slices のまま。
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
  /* 段落の重み(ひとことで上から選ぶとき用)。その六曜の日が期間の中で多いほど大きい */
  var W_MEANING = [0.3, 0.4], W_WAY = [0.4, 0.5];
  /* 点数での六曜の強さ(重みは小さく)。しるしの強さは VAL のまま、点数に直すときに W_SCORE を掛ける(gain)。
     六曜は総合だけを語るので、点数も総合のテーマだけで出す(rated)。恋愛やお金の棒は出さない。
     6日で巡る暦なので、期間をならすと、始まりの日が少し違うだけのほぼ同じ点になる。1日と半日だけ点を出し、週と月は日ごとの流れ(flowOnly)、
     3か月以上の期間は、流れも出さず日の一覧で見せる(flowList)。月ごとの棒はほぼ同じ高さで、週ごとの棒が動くのは
     主に期間の端の短い週と、巡りと週の区切りのずれのため(docs/stage1_spec.md 4章) */
  var W_SCORE = 0.3;

  function round3(x) { return Math.round(x * 1000) / 1000; }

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
      out.push({
        y: g.y, m: g.m, d: g.d, wd: (j + 1) % 7, idx: r.index,
        lm: r.lunar.month, ld: r.lunar.day, leap: r.lunar.leap ? 1 : 0,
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

  function buildBlocks(layout, days) {
    var counts = [0, 0, 0, 0, 0, 0], first = [-1, -1, -1, -1, -1, -1], i;
    for (i = 0; i < days.length; i++) { counts[days[i].idx]++; if (first[days[i].idx] < 0) first[days[i].idx] = i; }
    var order = [];
    for (i = 0; i < 6; i++) if (counts[i]) order.push(i);
    if (layout === 'cards') order.sort(function (a, b) { return first[a] - first[b]; });          // 日の順
    else order.sort(function (a, b) { return (counts[b] - counts[a]) || (a - b); });               // 多い順
    var blocks = [Reading.block('calendar', layout === 'months' ? 'rokuyo.lab.blockCalendarMonths' : 'rokuyo.lab.blockCalendar', [], 'calendar', null)];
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
    var signs, blocks;
    if (unused) {
      signs = { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false };
      blocks = unusedBlocks();
    } else {
      signs = buildSigns(period, days);
      blocks = buildBlocks(layout, days);
    }
    return {
      v: 1, method: 'rokuyo', mode: 'days', at: now, period: period,
      input: { period: period.kind },
      data: { tz: period.tz, scale: period.scale, layout: layout, unused: unused, days: days, counts: counts },
      blocks: blocks, signs: signs,
      score: signs.timeLuck ? Reading.scoreOf(signs) : null
    };
  }

  return { id: 'rokuyo', modes: ['days'], needs: { days: ['period'] }, form: form, load: load, run: run, VAL: VAL, FLOW: FLOW };
});
