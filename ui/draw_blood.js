/* そよぎ式・複合占い 血液型占いの絵(FukugoDraw.blood)
   ・vis 'drop'(一人の型のしずく)と vis 'pair'(二人のしずくを星で結ぶ)を、SVG の文字で返す。
     遺伝子型が分かっているときは、型の名前の下に小さく添える(AO など)。
   ・文字は ctx.t で引いたものを ctx.esc で包む。インラインの style 属性は使わない。色と大きさは css/m_blood.css。
   ・動きはない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var d = factory();
  if (typeof module === 'object' && module.exports) module.exports = d;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.blood = d; }
})(this, function () {
  'use strict';
  var TYPES = ['A', 'B', 'O', 'AB'];

  function plainEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* しずく1つ。中に型の文字。svg は読み上げず、下のキャプション(「A型」など)だけを読ませる */
  function drop(type, t, esc, geno) {
    var label = esc(t('blood.lab.type_' + type));
    var small = type.length > 1 ? ' bl-letter-sm' : '';
    return '<span class="bl-item">' +
      '<svg class="bl-drop" viewBox="0 0 80 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
      '<path class="bl-drop-body" d="M40 6 C40 6 14 38 14 62 A26 26 0 0 0 66 62 C66 38 40 6 40 6 Z" fill="currentColor" fill-opacity="0.18" stroke-width="1.5"/>' +
      '<path d="M22 62 A18 18 0 0 0 33 79" stroke-width="1.3" opacity="0.7"/>' +
      '<text class="bl-letter' + small + '" x="40" y="70" text-anchor="middle" fill="currentColor" stroke="none">' + esc(type) + '</text>' +
      '</svg>' +
      '<span class="bl-cap">' + label + (geno ? '<span class="bl-geno">' + esc(geno) + '</span>' : '') + '</span></span>';
  }

  /* 二つのしずくの間の小さな星 */
  function star() {
    return '<svg class="bl-star" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 1 L14.4 9.6 L23 12 L14.4 14.4 L12 23 L9.6 14.4 L1 12 L9.6 9.6 Z" fill="currentColor"/></svg>';
  }

  function html(vis, result, ctx) {
    ctx = ctx || {};
    var t = ctx.t || function (k) { return k; };
    var esc = ctx.esc || plainEsc;
    var d = (result && result.data) || {};
    if (vis === 'drop' && TYPES.indexOf(d.type) >= 0) {
      return '<div class="bl-fig">' + drop(d.type, t, esc, d.geno) + '</div>';
    }
    if (vis === 'pair' && TYPES.indexOf(d.a) >= 0 && TYPES.indexOf(d.b) >= 0) {
      return '<div class="bl-fig">' + drop(d.a, t, esc, d.genoA) + star() + drop(d.b, t, esc, d.genoB) + '</div>';
    }
    return '';
  }

  return { html: html };
});
