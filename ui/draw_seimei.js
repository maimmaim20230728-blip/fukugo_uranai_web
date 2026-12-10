/* そよぎ式・複合占い 姓名判断の絵(FukugoDraw.seimei)
   ・vis 'kaku'(名前の字と画数・五格)・'sansai'(天・人・地の五行)・'compare'(候補の表。入れた順のまま)・'cand0'〜'cand4'(候補ごとの図)を、HTML の文字で返す。
   ・文字は ctx.t で引いたものと、入れられた名前の字を ctx.esc で包む。インラインの style 属性は使わない。色と大きさは css/m_seimei.css。
   ・よい悪いの言葉・順位・点は出さない。候補の表は並べるだけで、色や印で差を付けない。
   ・動きはない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var d = factory();
  if (typeof module === 'object' && module.exports) module.exports = d;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.seimei = d; }
})(this, function () {
  'use strict';
  var KAKU = ['ten', 'jin', 'chi', 'gai', 'so'];
  var SAN = ['ten', 'jin', 'chi'];
  var ELEMS = ['wood', 'fire', 'earth', 'metal', 'water'];
  var RELS = ['same', 'gen', 'genBy', 'ov', 'ovBy'];

  function plainEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function K(n) { return 'seimei.' + n; }

  /* 姓か名の字の並び。数えた画数を字の下に。旧字体に直したときは、直した字も添える */
  function part(label, items, reisu, t, esc) {
    var s = '<span class="sm-part"><span class="sm-plab">' + esc(label) + '</span><span class="sm-chars">', i, it;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      s += '<span class="sm-cell"><span class="sm-ch">' + esc(it.c) + '</span>' +
        (it.u !== it.c ? '<span class="sm-conv">' + esc('→' + it.u) + '</span>' : '') +
        (it.kind === 'skip' ? '<span class="sm-n sm-x">' + esc(t(K('lab.skip'))) + '</span></span>' :
        '<span class="sm-n">' + esc(String(it.n)) + '<span class="sm-u">' + esc(t(K('lab.strokeUnit'))) + '</span></span></span>');
    }
    if (reisu) s += '<span class="sm-cell sm-rei" aria-hidden="true"><span class="sm-ch">+</span><span class="sm-n">1</span></span>';
    return s + '</span></span>';
  }
  function nameRow(sei, mei, reisu, t, esc) {
    return '<div class="sm-name">' + part(t(K('lab.sei')), sei, reisu.sei, t, esc) + part(t(K('lab.mei')), mei, reisu.mei, t, esc) + '</div>';
  }

  /* 五格の5つの数。81をこえるときは、80を引いた数も添える */
  function kakuRow(st, t, esc) {
    var s = '<ul class="sm-kaku">', i, id;
    for (i = 0; i < KAKU.length; i++) {
      id = KAKU[i];
      s += '<li class="sm-k"><span class="sm-kn">' + esc(t(K('lab.kaku_' + id))) + '</span>' +
        '<span class="sm-kv">' + esc(String(st.raw[id])) + '<span class="sm-u">' + esc(t(K('lab.strokeUnit'))) + '</span></span>' +
        (st.num[id] !== st.raw[id] ? '<span class="sm-fold">' + esc('→' + String(st.num[id])) + '</span>' : '') + '</li>';
    }
    return s + '</ul>';
  }

  /* 天・人・地の五行(上から下へ)。間に二つの関係の名前 */
  function sansai(st, t, esc) {
    var s = '<div class="sm-san">', i, id;
    for (i = 0; i < SAN.length; i++) {
      id = SAN[i];
      s += '<div class="sm-node"><span class="sm-nl">' + esc(t(K('lab.san_' + id))) + '</span><span class="sm-ne">' + esc(t(K('lab.gogyo_' + st.sansai[id]))) + '</span></div>';
      if (i < 2) s += '<div class="sm-rel">' + esc(t(K('lab.rel_' + st.sansai.rel[i]))) + '</div>';
    }
    return s + '</div>';
  }

  function foot(d, t, esc) {
    return '<p class="sm-note">' + esc(t(K('lab.noteShort'))) + ' ' + esc(t(K(d.kyuji ? 'lab.kyujiOn' : 'lab.kyujiOff'))) + '</p>';
  }

  /* ハンドルネーム(0.5.0 から): 字の並びと、総格と、名前全体の五行。数えなかった記号は「数えない」と添える */
  function handle(d, t, esc) {
    var s = '<div class="sm-name">' + part(t(K('lab.handleName')), d.items, false, t, esc) + '</div><ul class="sm-kaku">';
    s += '<li class="sm-k"><span class="sm-kn">' + esc(t(K('lab.kaku_so'))) + '</span><span class="sm-kv">' + esc(String(d.raw.so)) + '<span class="sm-u">' + esc(t(K('lab.strokeUnit'))) + '</span></span>' +
      (d.num.so !== d.raw.so ? '<span class="sm-fold">' + esc('→' + String(d.num.so)) + '</span>' : '') + '</li>';
    s += '<li class="sm-k"><span class="sm-kn">' + esc(t(K('lab.gyoShort'))) + '</span><span class="sm-kv">' + esc(t(K('lab.gogyo_' + d.gyo))) + '</span></li>';
    return s + '</ul>';
  }

  function joined(items) { var s = '', i; for (i = 0; i < items.length; i++) s += items[i].c; return s; }

  /* 候補の表。入れた順のまま。色や印で差を付けない */
  function compare(d, t, esc) {
    var s = '<div class="sm-scroll"><table class="sm-table"><caption class="sm-cap">' + esc(t(K('lab.capCompare'))) + '</caption><thead><tr><th scope="col" class="sm-th-name">' + esc(t(K('lab.colName'))) + '</th>', i, j;
    for (i = 0; i < KAKU.length; i++) s += '<th scope="col">' + esc(t(K('lab.kaku_' + KAKU[i]))) + '</th>';
    s += '<th scope="col">' + esc(t(K('lab.colSansai'))) + '</th></tr></thead><tbody>';
    for (i = 0; i < d.cands.length; i++) {
      var c = d.cands[i];
      s += '<tr><th scope="row" class="sm-td-name">' + esc(joined(d.sei) + ' ' + joined(c.mei)) + '</th>';
      for (j = 0; j < KAKU.length; j++) s += '<td>' + esc(String(c.raw[KAKU[j]])) + '</td>';
      s += '<td class="sm-td-san">' + esc(t(K('lab.gogyo_' + c.sansai.ten)) + t(K('lab.gogyo_' + c.sansai.jin)) + t(K('lab.gogyo_' + c.sansai.chi))) + '</td></tr>';
    }
    return s + '</tbody></table></div>';
  }

  function html(vis, result, ctx) {
    ctx = ctx || {};
    var t = ctx.t || function (k) { return k; };
    var esc = ctx.esc || plainEsc;
    var d = (result && result.data) || {};
    if (vis === 'kaku' && d.raw && d.sei && d.mei) {
      return '<div class="sm-fig">' + nameRow(d.sei, d.mei, d.reisu, t, esc) + kakuRow(d, t, esc) + foot(d, t, esc) + '</div>';
    }
    if (vis === 'handle' && d.items && d.raw) {
      return '<div class="sm-fig">' + handle(d, t, esc) + foot(d, t, esc) + '</div>';
    }
    if (vis === 'sansai' && d.sansai) {
      return '<div class="sm-fig">' + sansai(d, t, esc) + '</div>';
    }
    if (vis === 'compare' && d.cands && d.cands.length) {
      return '<div class="sm-fig">' + compare(d, t, esc) + foot(d, t, esc) + '</div>';
    }
    var m = /^cand(\d)$/.exec(vis || '');
    if (m && d.cands && d.cands[+m[1]]) {
      var c = d.cands[+m[1]];
      return '<div class="sm-fig">' + nameRow(d.sei, c.mei, c.reisu, t, esc) + kakuRow(c, t, esc) + sansai(c, t, esc) + '</div>';
    }
    return '';
  }

  return { html: html, KAKU: KAKU.slice(), ELEMS: ELEMS.slice(), RELS: RELS.slice() };
});
