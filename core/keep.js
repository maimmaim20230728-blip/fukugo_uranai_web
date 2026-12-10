/* そよぎ式・複合占い 最初の引きを残す部品(FukugoKeep)
   ・引き直しで気に入る結果を探せないように、同じ人・同じ期間・同じ占い方・同じ問いなら、最初に引いた札(易は卦)をそのまま読む(0.5.0。ヒロさん)。
     - 期間を選ぶ占い(タロットの1枚・3枚・ケルト十字・ホロスコープ、易): 人|期間|占い|占い方|問い。期間が変われば新しく引ける。
     - 期間の無い占い(タロットの選ぶ道・問いを書いて占う): 今日|占い|占い方|問い(と選ぶ道の名前)。日が変われば新しく引ける。
     - テーマと易の立て方(筮竹・硬貨)は鍵に入れない(テーマや立て方を変えるだけで引き直せないように。読む文はテーマに合わせて変わる)。
     - 問いは表記をそろえて比べる(全角半角・大文字小文字・空白・句読点・記号の違いでは別の問いにならない)。
     - 問いを書いて占うは、並べ方(読み取りを確かめのカードで直したあとの形)も鍵に入れる。読み取りを直すのは引き直しではないので。
   ・残すのは端末の中だけ(localStorage。FukugoHistory)。どこにも送らない。古いものから消す(MAX 件まで)。
   ・総合点数の「最初の引き」(FukugoHistory.firstDraw)は今までどおり別に残す(期間ごと。問いは入れない)。
   ・画面に触らない。Node の試験で動く。古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./period.js'));
  else root.FukugoKeep = factory(root.FukugoPeriod);
})(this, function (Period) {
  'use strict';
  /* 問いの表記をそろえる(比べるためだけ。画面には出さない) */
  function normQ(s) {
    s = s == null ? '' : String(s);
    if (s.normalize) { try { s = s.normalize('NFKC'); } catch (e) { /* 古い端末はそのまま */ } }
    s = s.toLowerCase();
    return s.replace(/[\s　、。，．,.!?！？「」『』（）()［］\[\]【】・…‥〜~ー－\-ｰ'"\x60]+/g, '');
  }
  function dayKey(now, tz) {
    return Period.keyOf(Period.resolve('today', { now: now, tz: tz || Period.defaultTz() }));
  }
  /* 鍵の前半(結果を見る前に決まる部分) */
  function baseKey(method, mode, input, period, now, tz) {
    input = input || {};
    var who = input.profile && input.profile.id ? input.profile.id : '-';
    var when = period ? Period.keyOf(period) : dayKey(now, tz);
    var q = normQ(input.question);
    var k = 'k2|' + who + '|' + when + '|' + method + '|' + mode + '|' + q;
    if (mode === 'choice') {
      var o = [];
      ['optA', 'optB', 'optC', 'optD'].forEach(function (x) { if (input[x] != null && input[x] !== '') o.push(normQ(input[x])); });
      k += '|' + o.join('/');
    }
    return k;
  }
  /* 鍵の後半(並べ方の形)。札の数と、問いを書いて占うの位置の役 */
  function shapeOf(result) {
    var d = result && result.data;
    if (!d) return '';
    if (result.method === 'iching') return '';
    var s = String(d.n || (d.cards ? d.cards.length : 0));
    if ((result.mode === 'ask' || result.mode === 'animal') && d.cards) {
      s += ':' + d.cards.map(function (c) {
        return [c.role || '', c.it == null ? '' : c.it, c.q || '', c.ctx || '', c.path == null ? '' : c.path, c.y || '', c.m || '', c.season || '', c.wd == null ? '' : c.wd].join('.');
      }).join(',');
    }
    return s;
  }
  /* 結果から、もう一度同じに読むための引きを取り出す / 入力に戻す */
  function drawOf(result) {
    if (result.method === 'iching') return { lines: result.input.lines.slice(), cast: result.input.cast ? JSON.parse(JSON.stringify(result.input.cast)) : null };
    return { draw: result.input.draw.map(function (c) { return { id: c.id, rev: !!c.rev }; }) };
  }
  function applyDraw(input, kept) {
    var o = {};
    for (var k in input) if (Object.prototype.hasOwnProperty.call(input, k)) o[k] = input[k];
    if (kept.lines) { o.lines = kept.lines.slice(); o.cast = kept.cast ? JSON.parse(JSON.stringify(kept.cast)) : null; }
    else o.draw = kept.draw.map(function (c) { return { id: c.id, rev: c.rev }; });
    return o;
  }
  /* 占う。runFn(input) は占いの run。H は FukugoHistory(fixedDraw / setFixedDraw を持つ)。
     o = { method, mode, input, period(無ければ null), now, tz }。
     返す結果に、最初の引きを使ったときは keptAt(最初に引いた時刻)を付ける */
  function run(H, o, runFn) {
    var fresh = runFn(o.input);
    if (!H || !H.fixedDraw || !H.setFixedDraw || !fresh || !fresh.input) return fresh;
    var key = baseKey(o.method, o.mode, o.input, o.period || null, o.now, o.tz) + '|' + shapeOf(fresh);
    var kept = H.fixedDraw(key);
    if (kept && kept.d) {
      var again = null;
      try { again = runFn(applyDraw(o.input, kept.d)); } catch (e) { again = null; }
      if (again) { again.keptAt = kept.at; return again; }
    }
    H.setFixedDraw(key, { at: fresh.at || o.now, d: drawOf(fresh) });
    return fresh;
  }
  return { normQ: normQ, baseKey: baseKey, shapeOf: shapeOf, drawOf: drawOf, applyDraw: applyDraw, run: run };
});
