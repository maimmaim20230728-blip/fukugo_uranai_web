/* そよぎ式・複合占い 夢占いの絵(FukugoDraw.dream)
   ・結果(core/m_dream.js)の data から、言葉の札(月の紋・見出し・分類とテーマ・入れた言葉・ほかの候補)、見つからなかった言葉、注意書きを HTML の文字で返す。
   ・vis の名前: 'word:0'〜'word:6'(入れた順の番号)・'notfound'・'note'。
   ・同じ言葉を2回入れた結果(data.words に dup)の 'note' には、先に「同じ言葉は1つにまとめました」の一行を出す。
   ・インラインの style 属性は使わない(Content-Security-Policy のため)。クラスは css/m_dream.css。
   ・文は ctx.t で引く。人が入れた言葉と辞書の見出しは、必ず ctx.esc で包む。
   ・古い WebView(Chrome 51 程度)でも動くように、新しい書き方は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.FukugoDraw = root.FukugoDraw || {};
    root.FukugoDraw.dream = factory();
  }
})(this, function () {
  'use strict';
  /* 夢占いの紋: 三日月と小さな星(線は currentColor = 金) */
  function moon() {
    return '<svg class="dr-moon" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M38 9 A24 24 0 1 0 38 55 A19 19 0 1 1 38 9 Z" fill="currentColor" fill-opacity="0.28" stroke-width="1.6"/>' +
      '<path d="M48 17 L49.4 21.6 L54 23 L49.4 24.4 L48 29 L46.6 24.4 L42 23 L46.6 21.6 Z" fill="currentColor" stroke="none"/>' +
      '<circle cx="52" cy="40" r="1.4" fill="currentColor" stroke="none"/>' +
      '<circle cx="44" cy="50" r="1" fill="currentColor" stroke="none"/>' +
      '</svg>';
  }

  function chips(list, esc) {
    var out = '';
    for (var i = 0; i < list.length; i++) out += '<span class="dr-chip">' + esc(list[i].head) + '</span>';
    return out;
  }

  function wordCard(w, ctx) {
    var t = ctx.t, esc = ctx.esc;
    var out = '<div class="dr-card dr-cat-' + esc(w.cat) + '">' + moon() +
      '<div class="dr-head">' + esc(w.head) + '</div>' +
      '<div class="dr-tags"><span class="dr-tag">' + esc(t('dream.lab.cat_' + w.cat)) + '</span>' +
      '<span class="dr-tag">' + esc(t('dream.lab.th_' + w.th)) + '</span></div>';
    if (w.q !== w.head) {
      out += '<p class="dr-from"><span class="dr-k">' + esc(t('dream.lab.fromWord')) + '</span>' +
        '<span class="dr-q">' + esc(w.q) + '</span>' +
        '<span class="dr-how">' + esc(t('dream.lab.match_' + w.level)) + '</span></p>';
    }
    if (w.alts && w.alts.length) {
      out += '<p class="dr-alts"><span class="dr-k">' + esc(t('dream.lab.alts')) + '</span>' + chips(w.alts, esc) + '</p>';
    }
    return out + '</div>';
  }

  function notFound(result, ctx) {
    var t = ctx.t, esc = ctx.esc, out = '<div class="dr-nf"><p class="dr-lead">' + esc(t('dream.lab.notFoundLead')) + '</p>';
    var list = result.data.words;
    for (var i = 0; i < list.length; i++) {
      var w = list[i];
      if (w.id || w.feel) continue;   // 夢の印象として読んだ言葉は「見つからなかった」に入れない(0.5.0)
      out += '<div class="dr-nf-item"><span class="dr-q">' + esc(w.q) + '</span>';
      if (w.cands && w.cands.length) out += '<p class="dr-alts"><span class="dr-k">' + esc(t('dream.lab.cands')) + '</span>' + chips(w.cands, esc) + '</p>';
      else out += '<p class="dr-none">' + esc(t('dream.lab.noCands')) + '</p>';
      out += '</div>';
    }
    return out + '</div>';
  }

  /* vis と結果から、そのまとまりの上に置く絵を返す。知らない vis は空 */
  function html(vis, result, ctx) {
    var m = /^word:(\d+)$/.exec(String(vis || ''));
    if (m) {
      var w = result && result.data && result.data.words ? result.data.words[Number(m[1])] : null;
      return w && w.id ? wordCard(w, ctx) : '';
    }
    if (vis === 'notfound') return notFound(result, ctx);
    if (vis === 'note') {
      var words = result && result.data && result.data.words ? result.data.words : [], dup = false;
      for (var i = 0; i < words.length; i++) if (words[i].dup) dup = true;
      return (dup ? '<p class="dr-dup">' + ctx.esc(ctx.t('dream.lab.dupNote')) + '</p>' : '') +
        '<p class="dr-note">' + ctx.esc(ctx.t('dream.lab.note')) + '</p>';
    }
    return '';
  }

  return { html: html };
});
