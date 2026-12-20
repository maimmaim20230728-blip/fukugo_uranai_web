/* そよぎ式・複合占い タロットの絵(FukugoDraw.tarot)
   ・vis 'spread': 引いたカードを展開の形のとおりに並べる(1枚・3枚は横一列、そよぎ式5枚引きは上に今の3枚・下にアドバイスとボトムカード、選ぶ道は上に1枚と、道ごとの列(2つは名前つき・3つと4つは番号と下の一覧)、
     ケルト十字は十字と右の柱(2枚目は横向き)、ホロスコープ展開は12のハウスの輪と中央の鍵)。
     逆位置は絵を180度回す。カードの下か、図の下の一覧に、位置の名前とカードの名前と向きを出す。
   ・vis 'card:<i>': 位置ごとのまとまりの中の小さな1枚(じっくり読むときだけ。要点のときは図に全部あるので出さない)。
   ・問いを書いて占う(spread 'ask'。0.4.0 から): 枚数が問いで変わるので、格子に並べる。位置の名前は qtarot.lab.p_<役> の短い名前と、
     月・季節・曜日・道の番号(問いの中の呼び名があればそれ)を並べる。vis 'help:mamoru' と 'help:dv' は公的な窓口へのリンク(押したときだけネットにつながる)。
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

  /* 問いを書いて占うの位置の短い名前(名前は文でなく、ここに出す) */
  function askPos(c, T) {
    var base = askParts(c, T).join(' ');
    return c.q ? T.t('qtarot.lab.q_no', { n: c.q }) + ' ' + base : base;   // 問いが2つ以上のときは、どの問いの札か
  }
  /* 図の下に出す形: 「問い2」は小さく別の行に、残りは言葉のまとまりごとに折り返す(言葉の途中で折れないように) */
  function askPosHtml(c, T) {
    var parts = askParts(c, T), s = c.q ? '<span class="tr-qno">' + T.esc(T.t('qtarot.lab.q_no', { n: c.q })) + '</span>' : '';
    for (var i = 0; i < parts.length; i++) s += (i ? ' ' : '') + '<span class="tr-ph">' + T.esc(parts[i]) + '</span>';
    return s;
  }
  function askParts(c, T) {
    var P = 'qtarot.lab.', role = c.role || 'air', a = [];
    if (role === 'month') {
      if (c.season) return [T.t(P + 'season_' + c.season)];
      if (c.wd != null) return [T.t(P + 'h_wd_' + c.wd)];
      return [T.t(P + 'h_month', { y: c.y, m: c.m })];
    }
    if (role === 'air' && c.ctx === 'thread') return [T.t(P + 'p_thread')];
    if ((role === 'near' || role === 'far') && c.ctx === 'when') return [T.t(P + 'p_when_' + role)];
    if (c.ctx === 'path') a.push(c.name ? c.name : T.t(P + 'path_no', { n: (c.path || 0) + 1 }));
    else if (c.ctx === 'do' || c.ctx === 'not') a.push(T.t(P + 'p_' + c.ctx));
    else if (c.ctx === 'cond' && role !== 'advice') a.push(T.t(P + 'p_cond'));
    a.push(T.t(P + 'p_' + role));
    return a;
  }
  /* 括弧の前で折り返す(「5. 深層心理(ボトムカード)」が言葉の途中で折れないように。そよぎ式5枚引き) */
  function parenHtml(s, T) {
    var k = s.indexOf('(');
    return k > 0 ? '<span class="tr-ph">' + T.esc(s.slice(0, k)) + '</span><span class="tr-ph">' + T.esc(s.slice(k)) + '</span>' : T.esc(s);
  }
  function names(c, d, T) {
    return {
      pos: d.spread === 'ask' ? askPos(c, T) : T.t('tarot.lab.pos.' + (d.spread === 'choice' && d.ways > 2 ? 'choice' + d.ways : d.spread) + '.' + c.pos),
      posHtml: d.spread === 'ask' ? askPosHtml(c, T) : (d.spread === 'soyogi5' ? parenHtml(T.t('tarot.lab.pos.soyogi5.' + c.pos), T) : null),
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
      '<div class="tr-cap"><span class="tr-cap-pos">' + (n.posHtml || T.esc(n.pos)) + '</span>' +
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
    if (d.spread === 'ask') {
      /* 1枚は大きく、2枚から下は格子(10枚より多いときは小さめ) */
      if (cs.length === 1) return '<div class="tr-row tr-row-one">' + slot(cs[0], d, T, '') + '</div>';
      s = '<div class="tr-row tr-many' + (cs.length > 9 ? ' tr-many-s' : '') + '">';
      for (i = 0; i < cs.length; i++) s += slot(cs[i], d, T, '');
      return s + '</div>';
    }
    if (d.spread === 'soyogi5') {
      /* そよぎ式5枚引き: 上の列に今の3枚、下の列にアドバイスとボトムカード(深層心理) */
      s = '<div class="tr-row tr-row-three">';
      for (i = 0; i < 3 && i < cs.length; i++) s += slot(cs[i], d, T, '');
      s += '</div><div class="tr-row tr-row-s5">';
      for (i = 3; i < cs.length; i++) s += slot(cs[i], d, T, i === 4 ? 'tr-bottom' : '');
      return s + '</div>';
    }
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
    if (d.spread === 'ask' && c.name) n.name = c.name + '  ' + n.name;   // 道の呼び名(問いの中の言葉)を札の名前の前に
    return '<div class="tr-minirow"><span class="tr-thumb' + (c.rev ? ' rev' : '') + '"><img src="' + T.esc(img(c.id)) + '" alt=""></span>' +
      '<span class="tr-onecap"><span class="tr-cap-name">' + T.esc(n.name) + '</span>' + (n.dir ? ' <span class="tr-cap-dir">' + T.esc(n.dir) + '</span>' : '') + '</span></div>';
  }

  /* 要点の位置のまとまりの中: 絵を省いて、札の名前と向きだけ(12/21 ヒロさん: 要点でも何が出たかを) */
  function nameOnly(c, d, T) {
    var n = names(c, d, T);
    if (d.spread === 'ask' && c.name) n.name = c.name + '  ' + n.name;
    return '<p class="tr-onecap tr-nameonly"><span class="tr-cap-name">' + T.esc(n.name) + '</span>' + (n.dir ? ' <span class="tr-cap-dir">' + T.esc(n.dir) + '</span>' : '') + '</p>';
  }
  /* 引いた札の一覧(絵なし)。組み合わせ占いの要点で、タロットの読みの上に出す。1枚なら見出しは付けない(位置の名前が「引いた1枚」なので) */
  function drawn(d, T) {
    return '<div class="tr-drawn">' + (d.cards.length > 1 ? '<p class="tr-drawn-h">' + T.esc(T.t('tarot.lab.blockSpread')) + '</p>' : '') + legend(d, T) + '</div>';
  }

  function html(vis, result, ctx) {
    ctx = ctx || {};
    var T = { t: ctx.t || function (k) { return k; }, esc: ctx.esc || plainEsc };
    var d = result && result.data;
    if (!d || !d.cards || !d.cards.length) return '';
    if (vis === 'spread') return spread(d, result, T);
    if (vis === 'drawn') return drawn(d, T);
    /* 公的な窓口へのリンクは、アドレスを1か所(ui/ask.js)にまとめてあるので、そこで作る。絵の部品は外のアドレスを持たない */
    var hm = /^help:(mamoru|dv)$/.exec(String(vis));
    if (hm) return ctx.A && ctx.A.askHelpLink ? ctx.A.askHelpLink(hm[1]) : '';
    var m = /^card:(\d+)$/.exec(String(vis));
    if (m) {
      var c = d.cards[+m[1]];
      if (!c) return '';
      if (ctx.settings && ctx.settings.length === 'points') return nameOnly(c, d, T);   // 要点のときは、絵は図にあるので、名前だけ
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
  /* 札から読みへ移ったら、その読みの見出しの下に「札の図へもどる」を出す(0.5.6)。押すと札の図へ戻り、ボタンは消える。別の札から移ったら、前のボタンは消す */
  function removeBacks(panel) {
    var old = panel.querySelectorAll('.tr-backfig'), k;
    for (k = 0; k < old.length; k++) if (old[k].parentNode) old[k].parentNode.removeChild(old[k]);
  }
  function addBack(panel, target, fig, ctx) {
    removeBacks(panel);
    if (!target.insertBefore || !target.ownerDocument || !target.ownerDocument.createElement) return;
    var wrap = target.ownerDocument.createElement('p'), b = target.ownerDocument.createElement('button'), h = target.querySelector('h3');
    wrap.className = 'tr-backfig';
    b.type = 'button'; b.className = 'btn sub tr-backfig-btn';
    b.textContent = ctx && ctx.t ? ctx.t('ui.tarotBackFig') : 'ui.tarotBackFig';
    b.addEventListener('click', function () {
      removeBacks(panel);
      try { fig.scrollIntoView(reduced() ? true : { behavior: 'smooth', block: 'start' }); } catch (e) { fig.scrollIntoView(true); }
    });
    wrap.appendChild(b);
    if (h && h.nextSibling) target.insertBefore(wrap, h.nextSibling); else if (h) target.appendChild(wrap); else target.insertBefore(wrap, target.firstChild);
  }
  function jump(el, result, i, ctx) {
    var idx = blockIndex(result, i), p = el, list;
    while (p && !(p.classList && p.classList.contains('panel'))) p = p.parentNode;
    if (!p || idx < 0) return;
    list = p.querySelectorAll('.r-block');
    if (list.length !== result.blocks.length) return;          // じっくり読むとき(全部のまとまりが並ぶとき)だけ
    var target = list[idx];
    if (!target || !target.scrollIntoView) return;
    addBack(p, target, el, ctx);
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
          if (jump(el, result, +c.getAttribute('data-i'), ctx)) snd('page');
        });
      })(cards[i]);
    }
    var key = String(result && result.at);
    var fresh = result && result.at && (Date.now() - result.at) < FRESH_MS;
    if (!fresh || reduced() || seen[key]) return;
    seen[key] = true;
    for (i = 0; i < cards.length; i++) cards[i].className = cards[i].className.replace(/(^|\s)open(?=\s|$)/g, '');
    /* 札が多いとき(問いを書いて占うの12か月など)は、めくる間を詰めて、全部で2.5秒ほどに収める */
    var step = cards.length > 8 ? Math.max(110, Math.round(2400 / cards.length)) : FLIP_STEP;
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
          }, FLIP_FIRST + n * step);
        })(cards[k], k);
      }
    }, SHUFFLE_MS);
    return true;
  }

  return { html: html, mount: mount };
});
