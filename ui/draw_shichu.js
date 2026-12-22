/* そよぎ式・複合占い 四柱推命の絵(FukugoDraw.shichu)
   ・vis 'chart'(命式の表)・'gogyo'(五行の数の棒)・'daiun'(大運の並び)・'unflow'(運のこまごとの干支の並び)を HTML の文字で返す。
   ・干支の字は言語によらない。名前と見出しは ctx.t で引いて ctx.esc で包む。インラインの style 属性は使わない。色と大きさは css/m_shichu.css。
   ・日本語以外では、天干の升の下に陰陽つきの五行(stSub_)、地支の升の下と干支のあとに動物の名前(brName_)を小さく添える。日本語は字と同じなので何も足さない。
   ・動きはない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var d = factory();
  if (typeof module === 'object' && module.exports) module.exports = d;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.shichu = d; }
})(this, function () {
  'use strict';
  var STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var TS = ['hiken', 'gouzai', 'shokujin', 'shoukan', 'henzai', 'seizai', 'henkan', 'seikan', 'henin', 'inju'];
  var JN = ['chousei', 'mokuyoku', 'kantai', 'kenroku', 'teiou', 'sui', 'byou', 'shi', 'bo', 'zetsu', 'tai', 'you'];
  var EL = ['wood', 'fire', 'earth', 'metal', 'water'];
  var STEM_EL = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  var SHOW_ORDER = ['hour', 'day', 'month', 'year'];   // 命式は右から 年・月・日・時 と並べる習わし。表は左から 時・日・月・年
  var MAX_CELLS = 62;

  function plainEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function gz(idx) { idx = ((idx % 60) + 60) % 60; return STEMS[idx % 10] + BRANCHES[idx % 12]; }

  function setup(ctx) {
    ctx = ctx || {};
    var t = ctx.t || function (k) { return k; };
    var esc = ctx.esc || plainEsc;
    return { t: t, esc: esc, I: ctx.I || null };
  }
  function L(c, name, v) { return c.esc(c.t('shichu.lab.' + name, v || undefined)); }
  /* 表の升に入れる言葉。タイ語は語の間に空白が無く「(ก้าน/ฟ้า)」のように途中で折れるので、短い語はひとまとまりで置く(0.17.0)。長い語とほかの言語は今までどおり */
  function W(c, name) {
    if (!c.I || !c.I.lang || c.I.lang() !== 'th') return L(c, name);
    return String(c.t('shichu.lab.' + name)).split(' ').map(function (w) {
      return w.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').length <= 10 ? '<span class="sc-nb">' + c.esc(w) + '</span>' : c.esc(w);
    }).join(' ');
  }
  /* 地支の名前(日本語は字そのもの。英語などは動物の名前)。字と違うときだけ、升や干支のそばに小さく添える */
  function brName(c, b) { return String(c.t('shichu.lab.brName_' + b)); }
  function brShown(c, b) { var n = brName(c, b); return n !== BRANCHES[b] ? n : ''; }
  /* 空亡の2つの支 */
  function brPairHtml(c, pair) { return L(c, 'brPair', { a: brName(c, pair[0]), b: brName(c, pair[1]) }); }
  /* 干支の2字のあとに添える名前(例 Yang Wood Rat)。日本語は字と同じなので何も出さない */
  function gzNote(c, idx) {
    idx = ((idx % 60) + 60) % 60;
    var n = brShown(c, idx % 12);
    return n ? ' <span class="sc-gzn">' + c.esc(String(c.t('shichu.lab.stSub_' + (idx % 10))) + ' ' + n) + '</span>' : '';
  }

  /* ---- 命式の表 ---- */
  function chartHtml(res, c) {
    var ch = res.data.chart, p = ch.pillars, i, row;
    var s = '<div class="sc-chart"><table class="sc-tbl"><caption class="sc-cap">' + L(c, 'blockChart') + '</caption><thead><tr><td class="sc-corner"></td>';
    for (i = 0; i < SHOW_ORDER.length; i++) s += '<th scope="col" class="sc-col' + (SHOW_ORDER[i] === 'day' ? ' sc-dm' : '') + '">' + W(c, 'pos_' + SHOW_ORDER[i]) + '</th>';
    s += '</tr></thead><tbody>';
    // 通変星(天干)
    row = '<tr><th scope="row" class="sc-row">' + W(c, 'rowTsStem') + '</th>';
    for (i = 0; i < SHOW_ORDER.length; i++) {
      var pos = SHOW_ORDER[i], q = p[pos];
      if (!q) row += '<td class="sc-cell sc-none">' + L(c, 'hourUnknown') + '</td>';
      else if (pos === 'day') row += '<td class="sc-cell sc-dm">' + W(c, 'dayMaster') + '</td>';
      else row += '<td class="sc-cell">' + W(c, 'ts_' + TS[ch.ts[pos].stem]) + '</td>';
    }
    s += row + '</tr>';
    // 天干
    row = '<tr><th scope="row" class="sc-row">' + W(c, 'rowStem') + '</th>';
    for (i = 0; i < SHOW_ORDER.length; i++) {
      var q2 = p[SHOW_ORDER[i]];
      if (!q2) row += '<td class="sc-cell sc-none">&nbsp;</td>';
      else row += '<td class="sc-cell' + (SHOW_ORDER[i] === 'day' ? ' sc-dm' : '') + '"><span class="sc-big">' + c.esc(STEMS[q2.stem]) + '</span><span class="sc-el">' + L(c, 'stSub_' + q2.stem) + '</span></td>';
    }
    s += row + '</tr>';
    // 地支
    row = '<tr><th scope="row" class="sc-row">' + W(c, 'rowBranch') + '</th>';
    for (i = 0; i < SHOW_ORDER.length; i++) {
      var pos3 = SHOW_ORDER[i], q3 = p[pos3];
      if (!q3) row += '<td class="sc-cell sc-none">&nbsp;</td>';
      else {
        var kb = ch.kubou.hits.indexOf(pos3) >= 0, bn = brShown(c, q3.branch);
        row += '<td class="sc-cell' + (pos3 === 'day' ? ' sc-dm' : '') + (kb ? ' sc-kb' : '') + '"><span class="sc-big">' + c.esc(BRANCHES[q3.branch]) + '</span>' + (bn ? '<span class="sc-el">' + c.esc(bn) + '</span>' : '') + (kb ? '<span class="sc-el">' + L(c, 'kubouMark') + '</span>' : '') + '</td>';
      }
    }
    s += row + '</tr>';
    // 蔵干
    row = '<tr><th scope="row" class="sc-row">' + W(c, 'rowHidden') + '</th>';
    for (i = 0; i < SHOW_ORDER.length; i++) {
      var hs = ch.hidden[SHOW_ORDER[i]];
      if (!hs) { row += '<td class="sc-cell sc-none">&nbsp;</td>'; continue; }
      row += '<td class="sc-cell">';
      for (var j = 0; j < hs.length; j++) row += '<span class="sc-hid' + (hs[j].main ? ' sc-main' : '') + (hs[j].stem === ch.shirei && SHOW_ORDER[i] === 'month' ? ' sc-shirei' : '') + '">' + c.esc(STEMS[hs[j].stem]) + '<span class="sc-role">' + L(c, 'role_' + hs[j].role) + '</span></span>';
      row += '</td>';
    }
    s += row + '</tr>';
    // 通変星(蔵干の本気)
    row = '<tr><th scope="row" class="sc-row">' + W(c, 'rowTsHidden') + '</th>';
    for (i = 0; i < SHOW_ORDER.length; i++) {
      var t2 = ch.ts[SHOW_ORDER[i]];
      row += t2 ? '<td class="sc-cell">' + W(c, 'ts_' + TS[t2.main]) + '</td>' : '<td class="sc-cell sc-none">&nbsp;</td>';
    }
    s += row + '</tr>';
    // 十二運
    row = '<tr><th scope="row" class="sc-row">' + W(c, 'rowJn') + '</th>';
    for (i = 0; i < SHOW_ORDER.length; i++) {
      var jv = ch.jn[SHOW_ORDER[i]];
      row += jv != null ? '<td class="sc-cell">' + W(c, 'jn_' + JN[jv]) + '</td>' : '<td class="sc-cell sc-none">&nbsp;</td>';
    }
    s += row + '</tr></tbody></table>';
    // まとめの行
    s += '<ul class="sc-sum"><li><span class="sc-sumk">' + L(c, 'sumStrength') + '</span> ' + L(c, 'strength_' + ch.strength.level) + '</li>';
    s += '<li><span class="sc-sumk">' + L(c, 'sumCounts') + '</span> ';
    for (i = 0; i < EL.length; i++) s += '<span class="sc-cnt">' + L(c, 'el_' + EL[i]) + (c.I && c.I.sentSep ? c.I.sentSep() : '') + c.esc(String(ch.counts[EL[i]])) + '</span>';
    s += '</li><li><span class="sc-sumk">' + L(c, 'sumKubou') + '</span> ' + brPairHtml(c, ch.kubou.branches) + '</li>';
    // 年柱の旬の空亡と、年と日の互換空亡(古典に根拠のあるもう一つの見方)
    var yk = ch.kubou, yn = [];
    for (i = 0; i < (yk.yearHits || []).length; i++) yn.push(W(c, 'pos_' + yk.yearHits[i]));
    s += '<li><span class="sc-sumk">' + L(c, 'sumKubouYear') + '</span> ' + brPairHtml(c, yk.yearBranches) + (yn.length ? ' <span class="sc-ykb">' + L(c, 'kubouYearHit') + ' ' + yn.join(c.esc(c.I && c.I.listSep ? c.I.listSep() : '・')) + '</span>' : '') + '</li>';
    if (yk.mutual) s += '<li class="sc-mutual"><span class="sc-sumk">' + L(c, 'kubouMutualMark') + '</span></li>';
    s += '</ul>';
    // もう一つの決め方
    if (ch.alt && ch.alt.zi) s += '<p class="sc-alt">' + L(c, 'altZi') + ' ' + L(c, 'altDay') + ' <span class="sc-k">' + c.esc(gz(ch.alt.zi.day)) + '</span>' + gzNote(c, ch.alt.zi.day) + '</p>';
    if (ch.alt && ch.alt.solar) s += '<p class="sc-alt">' + L(c, ch.alt.solar.on ? 'altSolarOn' : 'altSolarOff') + ' ' + L(c, 'altDay') + ' <span class="sc-k">' + c.esc(gz(ch.alt.solar.day)) + '</span>' + gzNote(c, ch.alt.solar.day) + ' ' + L(c, 'altHour') + ' <span class="sc-k">' + c.esc(gz(ch.alt.solar.hour)) + '</span>' + gzNote(c, ch.alt.solar.hour) + '</p>';
    return s + '</div>';
  }

  /* ---- 五行の数の棒 ---- */
  function gogyoHtml(res, c) {
    var ch = res.data.chart, i, w = 18, s = '<div class="sc-gogyo"><svg class="sc-bars" viewBox="0 0 300 130" aria-hidden="true">';
    for (i = 0; i < EL.length; i++) {
      var n = ch.counts[EL[i]], x = 12 + i * 58, h = n * 10;
      s += '<rect class="sc-bar sc-bar' + i + '" x="' + x + '" y="' + (100 - h) + '" width="' + (w + 14) + '" height="' + h + '" rx="3"/>' +
        '<text class="sc-bn" x="' + (x + 16) + '" y="' + (94 - h) + '" text-anchor="middle">' + c.esc(String(n)) + '</text>' +
        '<text class="sc-bl" x="' + (x + 16) + '" y="120" text-anchor="middle">' + L(c, 'el_' + EL[i]) + '</text>';
    }
    return s + '</svg></div>';
  }

  /* ---- 大運の並び ---- */
  function daiunHtml(res, c) {
    var ch = res.data.chart, tr = ch.daiun.tracks, now = res.data.now, s = '<div class="sc-daiun">', i, j;
    for (i = 0; i < tr.length; i++) {
      var tk = tr[i];
      s += '<div class="sc-track">';
      if (tr.length > 1) s += '<p class="sc-dir">' + L(c, tk.dir === 'fwd' ? 'daiunFwd' : 'daiunRev') + '</p>';
      s += '<p class="sc-start">' + L(c, 'daiunStart', { y: tk.y, m: tk.m }) + '</p><ol class="sc-steps">';
      for (j = 0; j < tk.steps.length; j++) {
        var st = tk.steps[j], cur = now != null && now >= st.startMs && now < st.endMs;
        s += '<li class="sc-step' + (cur ? ' sc-now' : '') + '"><span class="sc-age">' + L(c, 'daiunAge', { n: Math.floor(st.startAge) }) + '</span>' +
          '<span class="sc-k">' + c.esc(gz(st.idx)) + '</span>' + gzNote(c, st.idx) +
          '<span class="sc-nm">' + L(c, 'ts_' + TS[st.ts]) + '</span>' +
          '<span class="sc-nm">' + L(c, 'jn_' + JN[st.jn]) + '</span>' +
          (cur ? '<span class="sc-nowmark">' + L(c, 'daiunNow') + '</span>' : '') + '</li>';
      }
      s += '</ol></div>';
    }
    return s + '</div>';
  }

  /* ---- 運のこまの並び ---- */
  function dateLabel(c, ms, kind, unit, tz) {
    if (c.I && c.I.formatDate) {
      var o = kind === 'hour' ? { hour: 'numeric', minute: '2-digit' } : kind === 'day' ? { month: 'numeric', day: 'numeric' } :
        kind === 'month' ? (unit === 'week' ? { month: 'numeric', day: 'numeric' } : { month: 'numeric' }) : { year: 'numeric' };
      try { return c.I.formatDate(ms, o, tz); } catch (e) { /* 下へ */ }
    }
    return new Date(ms).toISOString().slice(0, kind === 'hour' ? 16 : 10);
  }
  function unflowHtml(res, c) {
    var d = res.data, sl = d.slices, tz = res.period ? res.period.tz : 'UTC', s = '<ol class="sc-flow">', i, n = Math.min(sl.length, MAX_CELLS);
    for (i = 0; i < n; i++) {
      var tone = sl[i].g > 0.2 ? ' sc-up' : (sl[i].g < -0.2 ? ' sc-care' : '');
      s += '<li class="sc-fcell' + tone + '"><span class="sc-fdate">' + c.esc(dateLabel(c, sl[i].start, d.kind, d.unit, tz)) + '</span><span class="sc-k">' + c.esc(gz(sl[i].idx)) + '</span>' + gzNote(c, sl[i].idx) + '</li>';
    }
    return s + '</ol>';
  }

  function html(vis, result, ctx) {
    var c = setup(ctx);
    if (!result || !result.data || !result.data.chart) return '';
    if (vis === 'chart') return chartHtml(result, c);
    if (vis === 'gogyo') return gogyoHtml(result, c);
    if (vis === 'daiun') return daiunHtml(result, c);
    if (vis === 'unflow' && result.data.slices) return unflowHtml(result, c);
    return '';
  }

  return { html: html };
});
