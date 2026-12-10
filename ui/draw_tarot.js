/* そよぎ式・複合占い タロットの絵(FukugoDraw.tarot)
   ・vis 'spread': 引いたカードを展開の形のとおりに並べる(1枚・3枚は横一列、選ぶ道は上に1枚と、道ごとの列(2つは名前つき・3つと4つは番号と下の一覧)、
     ケルト十字は十字と右の柱(2枚目は横向き)、ホロスコープ展開は12のハウスの輪と中央の鍵)。
     逆位置は絵を180度回す。カードの下か、図の下の一覧に、位置の名前とカードの名前と向きを出す。
   ・vis 'card:<i>': 位置ごとのまとまりの中の小さな1枚(じっくり読むときだけ。要点のときは図に全部あるので出さない)。
   ・設定で逆位置を使わないとき(data.reversedOn が false)は、向きの言葉(正位置)を出さない(名前・一覧・読み上げの名前のどれにも)。逆位置の札が1枚でもあるときは、全部の札に向きを出す。
   ・音(ctx.S): 混ぜる音、1枚ごとのめくる音、最後に結果の音。めくる動きをしたときだけ mount が true を返す(結果の画面は二重に鳴らさない)。
   ・動き(mount): いま引いたばかりのときだけ、伏せたカードを順にめくる。履歴から開き直したときと、
     端末の「動きを減らす」設定のときは、めくらない(最初から表)。めくったカードを押すと、そのカードの読みへ移る(じっくり読むとき)。
   ・ケルト十字の並べ方は Waite の図に合わせる。図では「自分を表すカード」が左を向くので、6(これの前)は左、5(これの後ろ)は右。
   ・文は ctx.t で引くだけ。HTML に入れる文字は ctx.esc を通す。style 属性は使わない(CSP)。クラスは css/m_tarot.css。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var d = factory();
  if (typeof module === 'object' && module.exports) module.exports = d;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.tarot = d; }
})(this, function () {
  'use strict';
  var BACK = 'assets/ui/card_back.svg';
  var FRESH_MS = 8000;      // 引いてからこの間だけ「いま引いた」とみなす
  var FLIP_FIRST = 350, FLIP_STEP = 260, SHUFFLE_MS = 1100;
  var seen = {};            // めくる動きは、1つの結果につき1回だけ

  function plainEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /* カードの絵のアドレス。id は部品が決めた78種(maj00 や wands13 の形)だけ通す。履歴から開くときは部品の検証を通らないので、形に合わなければ裏面の絵にする */
  function img(id) { return /^[a-z]+\d\d$/.test(String(id)) ? 'assets/tarot/' + id + '.webp' : BACK; }
  function reduced() {
    try { return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  function names(c, d, T) {
    return {
      pos: T.t('tarot.lab.pos.' + (d.spread === 'choice' && d.ways > 2 ? 'choice' + d.ways : d.spread) + '.' + c.pos),
      name: T.t('tarot.lab.' + c.id),
      dir: d.reversedOn === false ? '' : T.t('tarot.lab.' + (c.rev ? 'rev' : 'up'))
    };
  }

  /* めくれるカード1枚。数字の札(no)は、輪や十字のように位置の名前を下に書けない並びのときだけ付ける */
  function card(c, d, T, withNo) {
    var n = names(c, d, T);
    return '<div class="tr-card open' + (c.rev ? ' rev' : '') + '" data-i="' + (c.pos - 1) + '">' +
      '<button type="button" class="tr-btn" aria-label="' + T.esc(n.pos + ': ' + n.name + (n.dir ? ' ' + n.dir : '')) + '">' +
      '<span class="tr-in">' +
      '<span class="tr-face tr-back"><img src="' + BACK + '" alt=""></span>' +
      '<span class="tr-face tr-front"><img src="' + T.esc(img(c.id)) + '" alt=""></span>' +
      '</span>' +
      (withNo ? '<span class="tr-no" aria-hidden="true">' + c.pos + '</span>' : '') +
      '</button></div>';
  }

  /* 横並びの並びの1つ(カードと、その下の名前) */
  function slot(c, d, T, cls) {
    var n = names(c, d, T);
    return '<div class="tr-slot' + (cls ? ' ' + cls : '') + '">' + card(c, d, T, false) +
      '<div class="tr-cap"><span class="tr-cap-pos">' + T.esc(n.pos) + '</span>' +
      '<span class="tr-cap-name">' + T.esc(n.name) + '</span>' +
      (n.dir ? '<span class="tr-cap-dir">' + T.esc(n.dir) + '</span>' : '') + '</div></div>';
  }
  /* 位置の決まった並び(ケルト十字・ホロスコープ展開)の1つ。クラス tr-p<位置> で場所が決まる */
  function placed(c, d, T) {
    return '<div class="tr-slot tr-p' + c.pos + (d.spread === 'celtic' && c.pos === 2 ? ' tr-cross' : '') + '">' + card(c, d, T, true) + '</div>';
  }

  function legend(d, T) {
    var s = '<ul class="tr-legend">', i;
    for (i = 0; i < d.cards.length; i++) {
      var n = names(d.cards[i], d, T);
      s += '<li class="tr-li"><span class="tr-lpos">' + T.esc(n.pos) + '</span> <span class="tr-lcard">' + T.esc(n.name) + (n.dir ? ' (' + T.esc(n.dir) + ')' : '') + '</span></li>';
    }
    return s + '</ul>';
  }

  function board(d, result, T) {
    var cs = d.cards, i, s = '';
    if (d.spread === 'one' || d.spread === 'three') {
      s = '<div class="tr-row tr-row-' + d.spread + '">';
      for (i = 0; i < cs.length; i++) s += slot(cs[i], d, T, '');
      return s + '</div>';
    }
    if (d.spread === 'choice' && d.ways > 2) {
      /* 3つと4つの道: 上に今の自分、その下に道の名前と、道ごとの近い流れの列・その先の列(番号つき)。位置の名前は図の下の一覧に */
      var inq = (result && result.input) || {}, k = d.ways, L = ['A', 'B', 'C', 'D'], heads = '', near = '', far = '';
      for (i = 0; i < k; i++) {
        var nm = inq['opt' + L[i]];
        heads += '<span class="tr-head">' + T.esc(T.t('tarot.lab.opt' + L[i]) + (nm ? ': ' + nm : '')) + '</span>';
        near += '<div class="tr-slot">' + card(cs[1 + i], d, T, true) + '</div>';
        far += '<div class="tr-slot">' + card(cs[1 + k + i], d, T, true) + '</div>';
      }
      return '<div class="tr-row tr-row-one">' + slot(cs[0], d, T, '') + '</div>' +
        '<div class="tr-heads tr-heads-k' + k + '">' + heads + '</div>' +
        '<div class="tr-row tr-row-k' + k + '">' + near + '</div>' +
        '<div class="tr-row tr-row-k' + k + '">' + far + '</div>' + legend(d, T);
    }
    if (d.spread === 'choice') {
      var inp = (result && result.input) || {};
      var a = inp.optA ? ': ' + inp.optA : '', b = inp.optB ? ': ' + inp.optB : '';
      return '<div class="tr-row tr-row-one">' + slot(cs[0], d, T, '') + '</div>' +
        '<div class="tr-heads"><span class="tr-head">' + T.esc(T.t('tarot.lab.optA') + a) + '</span><span class="tr-head">' + T.esc(T.t('tarot.lab.optB') + b) + '</span></div>' +
        '<div class="tr-row tr-row-two">' + slot(cs[1], d, T, '') + slot(cs[2], d, T, '') + '</div>' +
        '<div class="tr-row tr-row-two">' + slot(cs[3], d, T, '') + slot(cs[4], d, T, '') + '</div>';
    }
    s = '<div class="tr-board ' + (d.spread === 'celtic' ? 'tr-bc' : 'tr-bh') + '">';
    for (i = 0; i < cs.length; i++) s += placed(cs[i], d, T);
    return s + '</div>' + legend(d, T);
  }

  function sigHtml(d, T) {
    if (!d.significator) return '';
    return '<div class="tr-sig"><span class="tr-mini"><img src="' + T.esc(img(d.significator)) + '" alt=""></span>' +
      '<span class="tr-sigtext"><span class="tr-sigk">' + T.esc(T.t('tarot.lab.sigLabel')) + '</span>' +
      '<span class="tr-sign">' + T.esc(T.t('tarot.lab.' + d.significator)) + '</span></span></div>';
  }

  function spread(d, result, T) {
    var inp = (result && result.input) || {};
    var s = '<div class="tr-fig tr-' + T.esc(d.spread) + '" data-spread="' + T.esc(d.spread) + '">';
    if (inp.question) s += '<p class="tr-q"><span class="tr-qk">' + T.esc(T.t('tarot.lab.questionLabel')) + '</span> ' + T.esc(inp.question) + '</p>';
    s += sigHtml(d, T) + board(d, result, T);
    s += '<p class="tr-hint">' + T.esc(T.t('tarot.lab.hintFlip')) + ' ' + T.esc(T.t('tarot.lab.hintJump')) + '</p></div>';
    return s;
  }

  /* 位置ごとのまとまりの中の小さな1枚 */
  function mini(c, d, T) {
    var n = names(c, d, T);
    return '<div class="tr-minirow"><span class="tr-thumb' + (c.rev ? ' rev' : '') + '"><img src="' + T.esc(img(c.id)) + '" alt=""></span>' +
      '<span class="tr-onecap"><span class="tr-cap-name">' + T.esc(n.name) + '</span>' + (n.dir ? ' <span class="tr-cap-dir">' + T.esc(n.dir) + '</span>' : '') + '</span></div>';
  }

  function html(vis, result, ctx) {
    ctx = ctx || {};
    var T = { t: ctx.t || function (k) { return k; }, esc: ctx.esc || plainEsc };
    var d = result && result.data;
    if (!d || !d.cards || !d.cards.length) return '';
    if (vis === 'spread') return spread(d, result, T);
    var m = /^card:(\d+)$/.exec(String(vis));
    if (m) {
      var c = d.cards[+m[1]];
      if (!c) return '';
      if (ctx.settings && ctx.settings.length === 'points') return '';   // 要点のときは、図に全部ある
      return mini(c, d, T);
    }
    return '';
  }

  /* ── 動き(めくる・押すと読みへ移る) ── */
  function blockIndex(result, i) {
    var id = 'pos' + (i + 1), k;
    for (k = 0; k < result.blocks.length; k++) if (result.blocks[k].id === id) return k;
    return -1;
  }
  function jump(el, result, i) {
    var idx = blockIndex(result, i), p = el, list;
    while (p && !(p.classList && p.classList.contains('panel'))) p = p.parentNode;
    if (!p || idx < 0) return;
    list = p.querySelectorAll('.r-block');
    if (list.length !== result.blocks.length) return;          // じっくり読むとき(全部のまとまりが並ぶとき)だけ
    var target = list[idx];
    if (!target || !target.scrollIntoView) return;
    try { target.scrollIntoView(reduced() ? true : { behavior: 'smooth', block: 'start' }); } catch (e) { target.scrollIntoView(true); }
    return true;
  }

  function mount(el, vis, result, ctx) {
    if (vis !== 'spread' || !el || !el.querySelectorAll) return;
    var fig = el.querySelector('.tr-fig'), cards = el.querySelectorAll('.tr-card'), i;
    if (!fig || !cards.length) return;
    var S = ctx && ctx.S;
    function snd(name, delay) { if (S && S.play) S.play(name, delay); }
    for (i = 0; i < cards.length; i++) {
      (function (c) {
        var b = c.querySelector('.tr-btn');
        if (!b) return;
        b.addEventListener('click', function () {
          if (!/(^|\s)open(\s|$)/.test(c.className)) { c.className += ' open'; snd('flip'); return; }
          if (jump(el, result, +c.getAttribute('data-i'))) snd('page');
        });
      })(cards[i]);
    }
    var key = String(result && result.at);
    var fresh = result && result.at && (Date.now() - result.at) < FRESH_MS;
    if (!fresh || reduced() || seen[key]) return;
    seen[key] = true;
    for (i = 0; i < cards.length; i++) cards[i].className = cards[i].className.replace(/(^|\s)open(?=\s|$)/g, '');
    fig.className += ' tr-shuffle';
    snd('shuffle');
    /* 画面を移ったり読む長さを変えたりして、この絵が画面から外れたら、残りのめくる音と結果の音は鳴らさない */
    function shown() { var d = fig.ownerDocument; return !(d && d.body && d.body.contains) || d.body.contains(fig); }   // 調べられないところ(試験の疑似の画面)では、あるとみなす
    setTimeout(function () {
      if (!shown()) return;
      fig.className = fig.className.replace(' tr-shuffle', '');
      for (var k = 0; k < cards.length; k++) {
        (function (c, n) {
          setTimeout(function () {
            if (!shown()) return;
            if (!/(^|\s)open(\s|$)/.test(c.className)) { c.className += ' open'; snd('flip'); }
            if (n === cards.length - 1) snd('reveal', 0.5);
          }, FLIP_FIRST + n * FLIP_STEP);
        })(cards[k], k);
      }
    }, SHUFFLE_MS);
    return true;
  }

  return { html: html, mount: mount };
});
