/* そよぎ式・複合占い 六曜の絵(FukugoDraw.rokuyo)
   ・vis 'calendar': 日付と六曜の一覧。半日〜今日は大きなカード、週〜2か月は月ごとのカレンダー、
     3か月以上は月ごとに「大安・先勝・友引…の日」の一覧。
   ・暦の言い伝え(十二直・一粒万倍日・天赦日・不成就日・巳の日・己巳の日)も、カード・カレンダーのマス・月ごとの一覧に添える。
   ・vis 'unused': 長い期間では六曜を使わない、という一言。
   ・文は ctx.t で引くだけ。HTML に入れる文字は ctx.esc を通す。style 属性は使わない(CSP)。クラスは css/m_rokuyo.css。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.rokuyo = m; }
})(this, function () {
  'use strict';
  /* 一覧の行の順(よいとされる日から) */
  var ROW_ORDER = [0, 2, 3, 4, 1, 5];

  /* 暦の言い伝えの印。順番は 天赦日・一粒万倍日・己巳の日(巳の日)・不成就日。tc の日は mi も 1 なので、巳の日は tc でないときだけ */
  var FLAGS = [['ts', 'tensha'], ['ic', 'ichi'], ['tc', 'tsuchi'], ['mi', 'mi'], ['fj', 'fujo']];
  function flagsOf(d) {
    var out = [], i;
    for (i = 0; i < FLAGS.length; i++) {
      if (!d[FLAGS[i][0]]) continue;
      if (FLAGS[i][1] === 'mi' && d.tc) continue;
      out.push(FLAGS[i][1]);
    }
    return out;
  }
  function tagsHtml(d, T) {
    var f = flagsOf(d), s = '', i;
    if (!f.length) return '';
    for (i = 0; i < f.length; i++) s += '<span class="ry-tag ry-tag-' + f[i] + '">' + T.esc(T.t('rokuyo.lab.tag_' + f[i])) + '</span>';
    return '<div class="ry-card-tags">' + s + '</div>';
  }
  function marksHtml(d, T) {
    var f = flagsOf(d), s = '', i;
    for (i = 0; i < f.length; i++) s += '<span class="ry-mk ry-mk-' + f[i] + '">' + T.esc(T.t('rokuyo.lab.mk_' + f[i])) + '</span>';
    return s;
  }

  /* 十二直の番号(0〜11)。0.5.x で占った結果には無いので、数でないときは行・印を出さない */
  function hasJu(d) { return typeof d.ju === 'number' && isFinite(d.ju) && d.ju >= 0 && d.ju <= 11 && d.ju % 1 === 0; }

  function cls(idx) { return 'ry-r' + idx + (idx === 0 ? ' ry-good' : ''); }

  function cards(days, T) {
    var s = '<div class="ry-cards">', i;
    for (i = 0; i < days.length; i++) {
      var d = days[i];
      s += '<div class="ry-card ' + cls(d.idx) + '">' +
        '<div class="ry-card-date">' + T.esc(T.t('rokuyo.lab.dayFmt', { m: d.m, d: d.d })) + '<span class="ry-card-wd">' + T.esc(T.t('rokuyo.lab.wd_' + d.wd)) + '</span></div>' +
        '<div class="ry-card-name">' + T.esc(T.t('rokuyo.lab.name_' + d.idx)) + '</div>' +
        '<div class="ry-card-read">' + T.esc(T.t('rokuyo.lab.reading_' + d.idx)) + '</div>' +
        '<div class="ry-card-lunar">' + T.esc(T.t(d.leap ? 'rokuyo.lab.lunarLeap' : 'rokuyo.lab.lunar', { m: d.lm, d: d.ld })) + '</div>' +
        (hasJu(d) ? '<div class="ry-card-ju"><span class="ry-ju-l">' + T.esc(T.t('rokuyo.lab.juLabel')) + '</span><span class="ry-ju-n">' + T.esc(T.t('rokuyo.lab.ju_' + d.ju)) + '</span></div>' : '') +
        tagsHtml(d, T) +
        '</div>';
    }
    return s + '</div>';
  }

  /* 月ごとに分ける([{ y, m, days の並び }]) */
  function byMonth(days) {
    var out = [], i;
    for (i = 0; i < days.length; i++) {
      var d = days[i], last = out.length ? out[out.length - 1] : null;
      if (!last || last.y !== d.y || last.m !== d.m) { last = { y: d.y, m: d.m, days: [] }; out.push(last); }
      last.days.push(d);
    }
    return out;
  }
  function monthHead(mo, T) { return '<div class="ry-month-h">' + T.esc(T.t('rokuyo.lab.monthFmt', { y: mo.y, m: mo.m })) + '</div>'; }

  function tiles(days, T) {
    var months = byMonth(days), s = '', i, j, k;
    for (i = 0; i < months.length; i++) {
      var mo = months[i];
      s += '<div class="ry-month">' + monthHead(mo, T) + '<div class="ry-cal">';
      for (k = 0; k < 7; k++) s += '<div class="ry-wd">' + T.esc(T.t('rokuyo.lab.wd_' + k)) + '</div>';
      for (j = 0; j < mo.days[0].wd; j++) s += '<div class="ry-cell ry-blank"></div>';
      for (j = 0; j < mo.days.length; j++) {
        var d = mo.days[j];
        s += '<div class="ry-cell ' + cls(d.idx) + '"><span class="ry-d">' + T.esc(d.d) + '</span><span class="ry-n">' + T.esc(T.t('rokuyo.lab.name_' + d.idx)) + '</span>' +
          (hasJu(d) ? '<span class="ry-j">' + T.esc(T.t('rokuyo.lab.ju_' + d.ju)) + '</span>' : '') + '<span class="ry-ms">' + marksHtml(d, T) + '</span></div>';
      }
      s += '</div></div>';
    }
    return s;
  }

  function lists(days, T) {
    var months = byMonth(days), s = '', i, j, r;
    for (i = 0; i < months.length; i++) {
      var mo = months[i];
      s += '<div class="ry-month">' + monthHead(mo, T) + '<ul class="ry-list">';
      for (r = 0; r < 6; r++) {
        var idx = ROW_ORDER[r], ds = [];
        for (j = 0; j < mo.days.length; j++) if (mo.days[j].idx === idx) ds.push(mo.days[j].d);
        s += '<li class="ry-row ' + cls(idx) + '"><span class="ry-row-name">' + T.esc(T.t('rokuyo.lab.name_' + idx)) + '</span><span class="ry-row-days">';
        if (ds.length) for (j = 0; j < ds.length; j++) s += '<span class="ry-dn">' + T.esc(ds[j]) + '</span>';
        else s += '<span class="ry-none">' + T.esc(T.t('rokuyo.lab.none')) + '</span>';
        s += '</span><span class="ry-row-n">' + T.esc(T.t('rokuyo.lab.countN', { n: ds.length })) + '</span></li>';
      }
      s += '</ul>' + klist(mo, T) + '</div>';
    }
    return s;
  }

  /* 月ごとの、暦の言い伝えの日の一覧(一粒万倍日・天赦日・不成就日・巳の日)。巳の日のうち己巳の日は印を付ける */
  var KROWS = [['tensha', 'ts'], ['ichi', 'ic'], ['mi', 'mi'], ['fujo', 'fj']];
  function klist(mo, T) {
    var s = '<ul class="ry-list ry-klist">', r, j;
    for (r = 0; r < KROWS.length; r++) {
      var ds = [];
      for (j = 0; j < mo.days.length; j++) if (mo.days[j][KROWS[r][1]]) ds.push(mo.days[j]);
      s += '<li class="ry-krow ry-k-' + KROWS[r][0] + '"><span class="ry-row-name ry-kname">' + T.esc(T.t('rokuyo.lab.tag_' + KROWS[r][0])) + '</span><span class="ry-row-days">';
      if (ds.length) {
        for (j = 0; j < ds.length; j++) s += '<span class="ry-dn ry-kd">' + T.esc(ds[j].d) + (ds[j].tc && KROWS[r][0] === 'mi' ? '<span class="ry-tc">' + T.esc(T.t('rokuyo.lab.mk_tsuchi')) + '</span>' : '') + '</span>';
      } else s += '<span class="ry-none">' + T.esc(T.t('rokuyo.lab.none')) + '</span>';
      s += '</span><span class="ry-row-n">' + T.esc(T.t('rokuyo.lab.countN', { n: ds.length })) + '</span></li>';
    }
    return s + '</ul>';
  }

  function html(vis, result, ctx) {
    var T = { t: ctx.t, esc: ctx.esc };
    var d = result && result.data ? result.data : null;
    if (vis === 'unused') return '<p class="ry-note">' + T.esc(T.t('rokuyo.lab.unused')) + '</p>';
    if (vis !== 'calendar' || !d || d.unused || !d.days || !d.days.length) return '';
    var body = d.layout === 'cards' ? cards(d.days, T) : d.layout === 'tiles' ? tiles(d.days, T) : lists(d.days, T);
    return '<div class="ry">' + body + '<p class="ry-note">' + T.esc(T.t('rokuyo.lab.calNote')) + '</p></div>';
  }

  return { html: html };
});
