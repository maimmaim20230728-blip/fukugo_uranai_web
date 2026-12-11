/* そよぎ式・複合占い 易の絵(FukugoDraw.iching)
   ・vis 'hexagram': 立てた卦の6本の線(本卦と、変わる爻があれば之卦)。変わる爻に印(老陽は丸・老陰はバツ)。立て方の記録も添える。
   ・vis 'origin': 読む経文の原文(卦辞・爻辞・用九・用六)。主に読む文には印を付ける。
   ・文は ctx.t で引いたものを ctx.esc で包む。style 属性は使わない(CSP)。色と大きさは css/m_iching.css。
   ・線は下の爻から順に現れる(CSS の opacity だけ。動きを減らす設定の端末では動かさない)。
   ・音(mount・ctx.S): いま立てたばかりの卦のときだけ、線が現れるのに合わせて筮竹(または硬貨)の音を6つ、最後に結果の音。
     そのときは true を返す(結果の画面は二重に鳴らさない)。動きを減らす設定のときは線の音を鳴らさない(結果の画面が結果の音を鳴らす)。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.iching = m; }
})(this, function () {
  'use strict';
  var P = 'iching.lab.';

  function plainEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* 卦の6本の線。lines は下から上(1=陽・0=陰)、old は変わる爻の値(9 老陽・6 老陰・0 ふつう) */
  function hexSvg(lines, old) {
    var s = '<svg class="ic-svg" viewBox="0 0 140 118" aria-hidden="true">', p;
    for (p = 6; p >= 1; p--) {
      var y = (6 - p) * 19 + 4, o = old ? old[p - 1] : 0;
      s += '<g class="ic-l ic-d' + p + (o ? ' ic-old' : '') + '">';
      if (lines[p - 1] === 1) s += '<rect class="ic-bar" x="26" y="' + y + '" width="100" height="11" rx="2" fill="currentColor"/>';
      else s += '<rect class="ic-bar" x="26" y="' + y + '" width="44" height="11" rx="2" fill="currentColor"/><rect class="ic-bar" x="82" y="' + y + '" width="44" height="11" rx="2" fill="currentColor"/>';
      if (o === 9) s += '<circle class="ic-mk" cx="12" cy="' + (y + 5.5) + '" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/>';
      if (o === 6) s += '<path class="ic-mk" d="M7.5 ' + (y + 1) + ' L16.5 ' + (y + 10) + ' M16.5 ' + (y + 1) + ' L7.5 ' + (y + 10) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
      s += '</g>';
    }
    return s + '</svg>';
  }

  function arrow() {
    return '<svg class="ic-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12 H19 M13.5 6.5 L19 12 L13.5 17.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* 卦1つ(線の絵と、名前・番号・上下の八卦) */
  function hexFig(role, n, lines, old, tri, T) {
    var triHtml = '<span class="ic-tr"><span class="ic-trk">' + T.esc(T.t(P + 'upper')) + '</span>' + T.esc(T.t(P + 'tri_' + tri[1])) + '</span>' +
      '<span class="ic-tr"><span class="ic-trk">' + T.esc(T.t(P + 'lower')) + '</span>' + T.esc(T.t(P + 'tri_' + tri[0])) + '</span>';
    return '<figure class="ic-hex ic-' + role + '">' + hexSvg(lines, old) + '<figcaption>' +
      '<span class="ic-role">' + T.esc(T.t(P + (role === 'ben' ? 'ben' : 'zhi'))) + '</span>' +
      '<span class="ic-name">' + T.esc(T.t(P + 'h' + n)) + '</span>' +
      '<span class="ic-num">' + T.esc(T.t(P + 'nth', { n: n })) + '</span>' +
      '<span class="ic-tris">' + triHtml + '</span></figcaption></figure>';
  }

  /* 立て方の記録(初爻から上爻へ) */
  function castLog(d, T) {
    var c = d.cast;
    if (!c || !c.lines || c.lines.length !== 6) return '';
    var s = '<details class="ic-log"><summary>' + T.esc(T.t(P + 'logTitle')) + '</summary><ol class="ic-lg">', i;
    for (i = 0; i < 6; i++) {
      var r = c.lines[i], nums = r.hang || r.coins;
      if (!nums || nums.length !== 3) continue;
      s += '<li><span class="ic-lp">' + T.esc(T.t(P + 'pos_' + (i + 1))) + '</span>' +
        '<span class="ic-lc">' + T.esc(T.t(P + (r.hang ? 'logYarrow' : 'logCoins'), { a: nums[0], b: nums[1], c: nums[2] })) + '</span>' +
        '<span class="ic-lv">' + T.esc(T.t(P + 'lt_' + r.value)) + '</span></li>';
    }
    return s + '</ol></details>';
  }

  function figure(result, T) {
    var d = result.data, inp = result.input || {};
    if (!d || !d.benLines || !d.zhiLines || !d.tri) return '';
    var old = [], i;
    for (i = 0; i < 6; i++) old.push(d.lines[i] === 9 ? 9 : (d.lines[i] === 6 ? 6 : 0));
    var s = '<div class="ic-fig">';
    if (inp.question) s += '<p class="ic-q">' + T.esc(inp.question) + '</p>';
    s += '<div class="ic-pair">' + hexFig('ben', d.ben, d.benLines, old, d.tri.ben, T);
    if (d.n > 0) s += arrow() + hexFig('zhi', d.zhi, d.zhiLines, null, d.tri.zhi, T);
    s += '</div>';
    if (d.n > 0) {
      var names = [];
      for (i = 0; i < d.changed.length; i++) names.push(T.t(P + 'yn_' + d.changed[i] + '_' + (d.benLines[d.changed[i] - 1] === 1 ? 9 : 6)));
      s += '<p class="ic-chg"><span class="ic-chk">' + T.esc(T.t(P + 'changing')) + '</span>' + T.esc(names.join(T.I && T.I.listSep ? T.I.listSep() : '・')) + '</p>';
      s += '<p class="ic-note">' + T.esc(T.t(P + 'noteOld')) + '</p>';
    } else {
      s += '<p class="ic-chg">' + T.esc(T.t(P + 'nochange')) + '</p>';
    }
    s += '<p class="ic-how">' + T.esc(T.t(P + 'howUsed_' + (d.how === 'coins' ? 'coins' : 'yarrow'))) + '</p>';
    return s + castLog(d, T) + '</div>';
  }

  function posName(it, T) {
    if (it.kind === 'gua') return T.t(P + 'gua');
    if (it.kind === 'yong') return T.t(P + 'yn_yong_' + (it.hex === 1 ? 9 : 6));
    return T.t(P + 'yn_' + it.pos + '_' + (it.yang === 1 ? 9 : 6));
  }

  function origin(result, T) {
    var d = result.data;
    if (!d || !d.reading || !d.reading.items || !d.reading.items.length) return '';
    var items = d.reading.items, many = items.length > 1, s = '<div class="ic-origin">', i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      s += '<div class="ic-ot ' + (it.main ? 'ic-main' : 'ic-sub') + '"><p class="ic-oh">' +
        '<span class="ic-side">' + T.esc(T.t(P + (it.side === 'ben' ? 'ben' : 'zhi'))) + '</span>' +
        '<span class="ic-oname">' + T.esc(T.t(P + 'h' + it.hex)) + '</span>' +
        '<span class="ic-opos">' + T.esc(posName(it, T)) + '</span>' +
        (many ? '<span class="ic-tag">' + T.esc(T.t(P + (it.main ? 'main' : 'sub'))) + '</span>' : '') +
        '</p><p class="ic-otext" lang="zh-Hant">' + T.esc(it.text) + '</p></div>';
    }
    return s + '<p class="ic-note">' + T.esc(T.t(P + 'noteSource')) + '</p></div>';
  }

  function html(vis, result, ctx) {
    ctx = ctx || {};
    var T = { t: ctx.t || function (k) { return k; }, esc: ctx.esc || plainEsc, I: ctx.I || null };
    if (!result || !result.data) return '';
    if (vis === 'hexagram') return figure(result, T);
    if (vis === 'origin') return origin(result, T);
    return '';
  }

  /* 線が現れる時(css/m_iching.css の ic-d1〜ic-d6 と同じ。秒) */
  var LINE_AT = [0.05, 0.17, 0.29, 0.41, 0.53, 0.65];
  var seen = {};
  function mount(el, vis, result, ctx) {
    var S = ctx && ctx.S, d = result && result.data;
    if (vis !== 'hexagram' || !S || !S.play || !d || !d.benLines) return false;
    var key = String(result.at);
    var fresh = result.at && (Date.now() - result.at) < 8000;
    var reduced = false;
    try { reduced = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { reduced = false; }
    if (!fresh || reduced || seen[key]) return false;
    seen[key] = true;
    for (var i = 0; i < LINE_AT.length; i++) S.play(d.how === 'coins' ? 'coin' : 'yarrow', LINE_AT[i]);
    S.play('reveal', 1.25);
    return true;
  }

  return { html: html, mount: mount };
});
