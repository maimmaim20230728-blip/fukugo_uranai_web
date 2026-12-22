/* そよぎ式・複合占い 宿曜の絵(FukugoDraw.sukuyo)
   ・vis 'ring': 二十七宿の輪。外が宿の名前、内が自分の本命宿から数えた関係(命・栄・衰…)。本命宿に印。上に宿の名前の札。
   ・vis 'pair': 二人の輪。あなたとお相手の印を線で結び、互いから見た関係と、組・距離を添える。
     二人の関係には「よい・悪い」の色分けを付けない(sk-neutral)。経は日(宿直)の善悪と、星の犯逼(陵犯守逼)の善悪を逆に書くなど、
     善悪の向きが場面で変わるので、日の宿の色分け(relCls)を二人の相性に持ち込まない。色分けは日の宿(calendar)と本命宿の輪だけ。
   ・vis 'calendar': 日の宿の一覧。半日〜今日は大きな札、週〜2か月は月ごとのカレンダー、3か月以上は月ごとに「栄の日・親の日…」の一覧。
   ・vis 'unused': 10年のような長い期間では日の宿を使わない、という一言。
   ・文は ctx.t で引くだけ。HTML に入れる文字は ctx.esc を通す。style 属性は使わない(CSP)。クラスは css/m_sukuyo.css。動きはない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.sukuyo = m; }
})(this, function () {
  'use strict';
  var K = 'sukuyo.';
  /* 一覧の行の順(よいとされる日から) */
  var ROW_ORDER = ['ei', 'shin', 'an', 'sei', 'yu', 'ki', 'sui', 'kai', 'mei', 'gyo', 'tai'];
  /* 宿の字。輪とカレンダーの小さな升には、言語によらずこの字を出す(英語などでは読みが重なる宿があり、字なら見分けられる)。
     日本語の名前(sukuyo.lab.sN)はこの字と同じなので、日本語の見た目は変わらない */
  var GLYPH = ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '女', '虛', '危', '室', '壁', '奎', '婁', '胃', '昴', '畢', '觜', '參', '井', '鬼', '柳', '星', '張', '翼', '軫'];
  /* 中国語(簡体字)の画面では、中国本土の字の形で出す(虛→虚・婁→娄・畢→毕・參→参・張→张・軫→轸) */
  var GLYPH_ZH = ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'];
  function glyph(i, T) { return ((T && T.I && T.I.lang && T.I.lang() === 'zh') ? GLYPH_ZH : GLYPH)[i] || ''; }
  /* 名前と「宿」のあいだ(日本語と中国語は空けない) */
  function sufSep(T) { return T.I && T.I.sentSep ? T.I.sentSep() : ''; }
  var TOP = { ei: 1, shin: 1 }, GOOD = { an: 1, sei: 1, yu: 1 }, QUIET = { mei: 1, gyo: 1, tai: 1 };

  function plainEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  /* 二人の関係には善悪の色を付けない(関係の名前だけ) */
  function neutralCls(rel) { return 'sk-r-' + rel + ' sk-neutral'; }
  function relCls(rel) { return 'sk-r-' + rel + (TOP[rel] ? ' sk-top' : GOOD[rel] ? ' sk-good' : QUIET[rel] ? ' sk-quiet' : rel === 'ki' ? ' sk-mid' : ' sk-care'); }

  /* 宿の名前と「宿」にあたる語。フランス語・スペイン語・ポルトガル語・タイ語は語が先(demeure Ki・mansión Ki・ฤกษ์ดาวจิตรา。「Ki demeure」は動詞に読める)、ほかの言語は名前が先 */
  function sufFirst(T) { var l = (T.I && T.I.lang) ? T.I.lang() : ''; return l === 'fr' || l === 'es' || l === 'pt' || l === 'th'; }
  function nameHtml(star, T) {
    var n = T.esc(T.t(K + 'lab.s' + star)), w = '<span class="sk-suf">' + T.esc(T.t(K + 'lab.shuku')) + '</span>';
    return sufFirst(T) ? w + n : n + w;
  }

  /* 宿の名札(名前+「宿」・読み・旧暦) */
  function plate(p, T, which) {
    var s = '<div class="sk-plate' + (which ? ' sk-plate-' + which : '') + '">';
    if (which) s += '<div class="sk-who">' + T.esc(T.t(K + 'lab.who_' + which)) + '</div>';
    s += '<div class="sk-name">' + nameHtml(p.star, T) + '</div>' +
      '<div class="sk-yomi">' + T.esc(T.t(K + 'lab.s' + p.star + '.yomi')) + '</div>';
    if (p.lunar) s += '<div class="sk-lunar">' + T.esc(T.t(K + (p.lunar.leap ? 'lab.bornLunarLeap' : 'lab.bornLunar'), { m: p.lunar.month, d: p.lunar.day })) + '</div>';
    return s + '</div>';
  }

  /* 二十七宿の輪(SVG)。a は本命宿の番号、b はお相手(あれば) */
  function ringSvg(d, T) {
    var pairMode = !!d.b, cx = 160, cy = 160, R1 = 138, R2 = 104, a = d.a.star, b = d.b ? d.b.star : -1, i;
    /* 関係の名前が1字でない言語(日本語と中国語のほか)は、横に並べると重なるので、輪の中心へ向けて放射状に置く */
    var word = !!sufSep(T);
    if (word) R2 = 118;
    var pos = function (r, k) { var th = -Math.PI / 2 + k * 2 * Math.PI / 27; return { x: cx + r * Math.cos(th), y: cy + r * Math.sin(th) }; };
    var s = '<svg class="sk-ring" viewBox="0 0 320 320" aria-hidden="true" focusable="false">' +
      '<circle class="sk-circ" cx="' + cx + '" cy="' + cy + '" r="122"/><circle class="sk-circ sk-circ-in" cx="' + cx + '" cy="' + cy + '" r="' + (word ? 54 : 86) + '"/>';
    if (b >= 0 && b !== a) {
      var pa = pos(R1, a), pb = pos(R1, b);
      s += '<line class="sk-chord" x1="' + f1(pa.x) + '" y1="' + f1(pa.y) + '" x2="' + f1(pb.x) + '" y2="' + f1(pb.y) + '"/>';
    }
    for (i = 0; i < 27; i++) {
      var o = pos(R1, i), n = pos(R2, i), rel = d.ring[i];
      var deg = -90 + i * 360 / 27, left = deg > 90;   // 左半分は読めるように半回転する
      if (i === a && i === b) s += '<circle class="sk-mark sk-mark-ab" cx="' + f1(o.x) + '" cy="' + f1(o.y) + '" r="14"/>';
      else if (i === a) s += '<circle class="sk-mark sk-mark-a" cx="' + f1(o.x) + '" cy="' + f1(o.y) + '" r="14"/>';
      else if (i === b) s += '<circle class="sk-mark sk-mark-b" cx="' + f1(o.x) + '" cy="' + f1(o.y) + '" r="14"/>';
      s += '<text class="sk-sn' + (i === a ? ' sk-sn-a' : i === b ? ' sk-sn-b' : '') + '" x="' + f1(o.x) + '" y="' + f1(o.y) + '" dy="0.35em" text-anchor="middle">' + T.esc(glyph(i, T)) + '</text>' +
        '<text class="sk-rn ' + (pairMode ? neutralCls(rel) : relCls(rel)) + '" x="' + f1(n.x) + '" y="' + f1(n.y) + '" dy="0.35em" text-anchor="' + (word ? (left ? 'start' : 'end') : 'middle') + '"' +
        (word ? ' transform="rotate(' + f1(left ? deg - 180 : deg) + ' ' + f1(n.x) + ' ' + f1(n.y) + ')"' : '') + '>' + T.esc(T.t(K + 'lab.rn_' + rel)) + '</text>';
    }
    s += '<text class="sk-center" x="' + cx + '" y="' + cy + '" dy="0.35em" text-anchor="middle">' + T.esc(glyph(a, T)) + '</text>';
    return s + '</svg>';
  }

  function ringHtml(d, T) {
    return '<div class="sk">' + plate(d.a, T, null) + ringSvg(d, T) + '<p class="sk-note">' + T.esc(T.t(K + 'lab.ringNote')) + '</p></div>';
  }
  function pairHtml(d, T) {
    var r = d.rel;
    var s = '<div class="sk"><div class="sk-two">' + plate(d.a, T, 'a') + plate(d.b, T, 'b') + '</div>' + ringSvg(d, T) +
      '<div class="sk-rel">' +
      '<p class="sk-view"><span>' + T.esc(T.t(K + 'lab.viewAB')) + '</span><b class="sk-badge ' + neutralCls(r.ab) + '">' + T.esc(T.t(K + 'lab.rn_' + r.ab)) + '</b></p>' +
      '<p class="sk-view"><span>' + T.esc(T.t(K + 'lab.viewBA')) + '</span><b class="sk-badge ' + neutralCls(r.ba) + '">' + T.esc(T.t(K + 'lab.rn_' + r.ba)) + '</b></p>' +
      '<p class="sk-group"><span class="sk-grp">' + T.esc(T.t(K + 'lab.grp_' + r.group)) + '</span>' +
      (r.group === 'mei' || r.group === 'gyotai' ? '' : '<span class="sk-dist">' + T.esc(T.t(K + 'lab.dist_' + r.dist)) + '</span>') + '</p>' +
      '</div><p class="sk-note">' + T.esc(T.t(K + 'lab.pairNote')) + '</p></div>';
    return s;
  }

  /* ── 日の宿 ── */
  function cards(days, T) {
    var s = '<div class="sk-cards">', i;
    for (i = 0; i < days.length; i++) {
      var d = days[i];
      s += '<div class="sk-card ' + relCls(d.rel) + '">' +
        '<div class="sk-card-date">' + T.esc(T.t(K + 'lab.dayFmt', { m: d.m, d: d.d })) + '<span class="sk-card-wd">' + T.esc(T.t(K + 'lab.wd_' + d.wd)) + '</span></div>' +
        '<div class="sk-card-star">' + nameHtml(d.star, T) + '</div>' +
        '<div class="sk-card-yomi">' + T.esc(T.t(K + 'lab.s' + d.star + '.yomi')) + '</div>' +
        '<div class="sk-card-rel"><b class="sk-badge ' + relCls(d.rel) + '">' + T.esc(T.t(K + 'lab.rn_' + d.rel)) + '</b></div>' +
        '<div class="sk-card-lunar">' + T.esc(T.t(K + (d.leap ? 'lab.lunarLeap' : 'lab.lunar'), { m: d.lm, d: d.ld })) + '</div>' +
        '</div>';
    }
    return s + '</div>';
  }
  /* 月ごとに分ける */
  function byMonth(days) {
    var out = [], i;
    for (i = 0; i < days.length; i++) {
      var d = days[i], last = out.length ? out[out.length - 1] : null;
      if (!last || last.y !== d.y || last.m !== d.m) { last = { y: d.y, m: d.m, days: [] }; out.push(last); }
      last.days.push(d);
    }
    return out;
  }
  function monthHead(mo, T) { return '<div class="sk-month-h">' + T.esc(T.t(K + 'lab.monthFmt', { y: mo.y, m: mo.m })) + '</div>'; }
  function tiles(days, T) {
    var months = byMonth(days), s = '', i, j, k;
    for (i = 0; i < months.length; i++) {
      var mo = months[i];
      s += '<div class="sk-month">' + monthHead(mo, T) + '<div class="sk-cal">';
      for (k = 0; k < 7; k++) s += '<div class="sk-wd">' + T.esc(T.t(K + 'lab.wd_' + k)) + '</div>';
      for (j = 0; j < mo.days[0].wd; j++) s += '<div class="sk-cell sk-blank"></div>';
      for (j = 0; j < mo.days.length; j++) {
        var d = mo.days[j];
        s += '<div class="sk-cell ' + relCls(d.rel) + '"><span class="sk-d">' + T.esc(d.d) + '</span><span class="sk-s">' + T.esc(glyph(d.star, T)) + '</span><span class="sk-n">' + T.esc(T.t(K + 'lab.rn_' + d.rel)) + '</span></div>';
      }
      s += '</div></div>';
    }
    return s;
  }
  function lists(days, T) {
    var months = byMonth(days), s = '', i, j, r;
    for (i = 0; i < months.length; i++) {
      var mo = months[i];
      s += '<div class="sk-month">' + monthHead(mo, T) + '<ul class="sk-list">';
      for (r = 0; r < ROW_ORDER.length; r++) {
        var rel = ROW_ORDER[r], ds = [];
        for (j = 0; j < mo.days.length; j++) if (mo.days[j].rel === rel) ds.push(mo.days[j].d);
        s += '<li class="sk-row ' + relCls(rel) + '"><span class="sk-row-name">' + T.esc(T.t(K + 'lab.rn_' + rel)) + '</span><span class="sk-row-days">';
        if (ds.length) for (j = 0; j < ds.length; j++) s += '<span class="sk-dn">' + T.esc(ds[j]) + '</span>';
        else s += '<span class="sk-none">' + T.esc(T.t(K + 'lab.none')) + '</span>';
        s += '</span><span class="sk-row-n">' + T.esc(T.t(K + 'lab.countN', { n: ds.length })) + '</span></li>';
      }
      s += '</ul></div>';
    }
    return s;
  }

  function html(vis, result, ctx) {
    ctx = ctx || {};
    var T = { t: ctx.t || function (k) { return k; }, esc: ctx.esc || plainEsc, I: ctx.I || null };
    var d = result && result.data ? result.data : null;
    if (vis === 'unused') return '<p class="sk-note">' + T.esc(T.t(K + 'lab.unused')) + '</p>';
    if (!d) return '';
    if (vis === 'ring') return d.a && d.ring ? ringHtml(d, T) : '';
    if (vis === 'pair') return d.a && d.b && d.rel && d.ring ? pairHtml(d, T) : '';
    if (vis === 'calendar') {
      if (d.unused || !d.days || !d.days.length || !d.a) return '';
      var mine = '<div class="sk-mine"><span>' + T.esc(T.t(K + 'lab.mine')) + '</span><b class="sk-mine-n">' + T.esc(T.t(K + 'lab.s' + d.a.star)) + (sufFirst(T) ? '' : sufSep(T) + T.esc(T.t(K + 'lab.shuku'))) + '</b></div>';
      var body = d.layout === 'cards' ? cards(d.days, T) : d.layout === 'tiles' ? tiles(d.days, T) : lists(d.days, T);
      return '<div class="sk">' + mine + body + '<p class="sk-note">' + T.esc(T.t(K + 'lab.calNote')) + '</p></div>';
    }
    return '';
  }

  return { html: html };
});
