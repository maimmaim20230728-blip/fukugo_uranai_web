/* そよぎ式・複合占い 履歴の部品(FukugoHistory)
   ・占った結果を端末の中(localStorage)だけに残す。外には送らない(このアプリは通信しない)。
   ・引いたカードや立てた卦は「結果」ごと残すので、開き直しても結果は変わらない(設計書 3章)。
   ・総合点数は、期間ごとに最初の引きを残して使う(引き直しで点を上げられないように。設計書 5-7)→ firstDraw / setFirstDraw。
   ・引き直しで結果を選べないように、最初に引いた札(易は卦)を鍵ごとに残す(0.5.0。鍵の決め方は core/keep.js)→ fixedDraw / setFixedDraw。
   ・ひとことメモ(memo。200字まで)と振り返り(rv。当たった・半分・外れた・まだわからない+ひとこと)も履歴の1件の中に残す(0.5.8)。履歴を消せばいっしょに消える。
   ・名前や生年月日が入るので、設定から全部消せるようにする(clear)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoHistory = factory();
})(this, function () {
  'use strict';
  var KEY = 'fukugo.history.v1';
  var FIRST = 'fukugo.firstDraw.v1';
  var KEEP = 'fukugo.keep.v1';
  var KEEP_MAX = 300;
  var MAX = 500;
  var store = null;   // localStorage と同じ形(getItem / setItem / removeItem)
  var notifyFn = null;

  /* 知らせの出し口(画面が決める。0.5.7)。kind: 'max'(上限で古いものから消えた)・'quota'(端末の空きが少なく、古いものを減らして保存した)・'fail'(保存できなかった)。
     何度も出すかどうかは画面の側で決める(ここは起きるたびに呼ぶ) */
  function setNotify(fn) { notifyFn = typeof fn === 'function' ? fn : null; }
  function notice(kind, info) { if (notifyFn) { try { notifyFn(kind, info || null); } catch (e) { /* 知らせの失敗で保存の流れを止めない */ } } }

  function setStore(s) { store = s; }
  function st() { if (!store) store = (typeof localStorage !== 'undefined') ? localStorage : null; return store; }
  function readJson(key, empty) {
    try { var s = st().getItem(key); return s ? JSON.parse(s) : empty; } catch (e) { return empty; }
  }
  function writeJson(key, v) { st().setItem(key, JSON.stringify(v)); }
  /* 履歴を書く。端末の保存の上限を超えたら、古いものから減らして入るまでくり返す */
  function writeList(all) {
    var trimmed = false;
    for (;;) {
      try { writeJson(KEY, all); if (trimmed) notice('quota'); return all; } catch (e) {
        if (all.length <= 1) { notice('fail'); throw e; }
        all = all.slice(0, Math.max(1, Math.floor(all.length * 0.8)));
        trimmed = true;
      }
    }
  }

  function newId(now) { return now.toString(36) + '-' + Math.floor(now % 997).toString(36) + '-' + (list().length).toString(36); }

  /* 1件足す。entry = { kind: 'tarot' など, input: {...}, result: {...} }。新しい順に先頭へ。多すぎたら古いものから消す */
  function add(entry, now) {
    now = now || Date.now();
    var all = list();
    var item = { id: newId(now), at: now, kind: entry.kind, input: entry.input || null, result: entry.result || null };
    all.unshift(item);
    var over = all.length > MAX;
    if (over) all.length = MAX;
    writeList(all);
    if (over) notice('max', { max: MAX });
    return item;
  }
  function list() { return readJson(KEY, []); }
  function get(id) { var all = list(); for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
  function remove(id) { writeJson(KEY, list().filter(function (x) { return x.id !== id; })); }
  /* 1件を書き換える(読む長さを変えたときなど。結果そのもの=引いたカードは変えない) */
  function update(id, patch) {
    var all = list();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) {
      for (var k in patch) { if (patch[k] === undefined) delete all[i][k]; else all[i][k] = patch[k]; }
      writeList(all); return all[i];
    }
    return null;
  }
  /* 履歴を丸ごと入れかえる(ファイルから戻すとき。新しい順にそろえ、MAX 件まで) */
  function replaceAll(items) {
    var all = items.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    if (all.length > MAX) all.length = MAX;
    return writeList(all).length;
  }

  /* ── ひとことメモと振り返り ── */
  var MEMO_MAX = 200, NOTE_MAX = 100;
  var REVIEWS = ['hit', 'half', 'miss', 'unknown'];
  function cleanText(s, max) {
    s = s == null ? '' : String(s);
    s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
    if (s.length > max) { s = s.slice(0, max); var c = s.charCodeAt(s.length - 1); if (c >= 0xd800 && c <= 0xdbff) s = s.slice(0, -1); }
    return s;
  }
  function memoOf(item) { return item && typeof item.memo === 'string' ? item.memo : ''; }
  /* 空にすると消える。書けなかったときは例外(画面が受ける) */
  function setMemo(id, text) {
    var m = cleanText(text, MEMO_MAX);
    return update(id, { memo: m ? m : undefined });
  }
  function reviewOf(item) { return item && item.rv && REVIEWS.indexOf(item.rv.v) >= 0 ? item.rv : null; }
  function setReview(id, v, note, now) {
    if (REVIEWS.indexOf(v) < 0) return null;
    return update(id, { rv: { v: v, note: cleanText(note, NOTE_MAX), at: now || Date.now() } });
  }
  /* 期間の付いた結果で、期間が過ぎているか(振り返れるか) */
  function reviewDue(item, now) {
    var p = item && item.result && item.result.period;
    return !!(p && typeof p.end === 'number' && p.end <= (now || Date.now()));
  }

  /* ── 問いの比べ(タロット・易)。前後の空白を除き、全角と半角をそろえて同じと見る ── */
  function normQuestion(s) {
    s = s == null ? '' : String(s);
    if (s.normalize) { try { s = s.normalize('NFKC'); } catch (e) { /* 古い端末はそのまま */ } }
    return s.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
  }
  /* 画面に出す問い(書いたとおり。前後の空白だけ除く)。タロットと易の結果だけ */
  function questionText(item) {
    if (!item || (item.kind !== 'tarot' && item.kind !== 'iching')) return '';
    var r = item.result, q = r && r.input && r.input.question;
    return typeof q === 'string' ? q.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '') : '';
  }
  /* 比べるための問い(全角と半角をそろえたもの) */
  function questionOf(item) { return normQuestion(questionText(item)); }
  /* この結果より前に、同じ問いで占った結果(新しい順) */
  function earlierSame(item, all) {
    var q = questionOf(item), out = [];
    if (!q) return out;
    for (var i = 0; i < all.length; i++) {
      var x = all[i];
      if (x.id !== item.id && (x.at || 0) < (item.at || 0) && questionOf(x) === q) out.push(x);
    }
    out.sort(function (a, b) { return b.at - a.at; });
    return out;
  }

  /* ── 月ごとのふりかえり。[start, end) の間の結果を数える。点が1つに決まる結果(長い期間や日ごとの流れだけの結果は除く)だけ点の流れに入れる ── */
  function scoreOf(item) {
    var r = item && item.result, sc = r && r.score, p = r && r.period;
    if (!sc || typeof sc.total !== 'number' || sc.flowOnly) return null;
    if (p && (p.scale === 'decade' || p.scale === 'life')) return null;
    return sc.total;
  }
  function summarize(all, start, end) {
    var out = { count: 0, byKind: {}, kinds: [], top: [], scores: [], avg: null, trend: null, rv: { hit: 0, half: 0, miss: 0, unknown: 0 }, rvCount: 0 }, i, x, k;
    var inMonth = all.filter(function (y) { return y.at >= start && y.at < end; }).sort(function (a, b) { return a.at - b.at; });
    for (i = 0; i < inMonth.length; i++) {
      x = inMonth[i]; out.count++;
      out.byKind[x.kind] = (out.byKind[x.kind] || 0) + 1;
      var sc = scoreOf(x);
      if (sc != null) out.scores.push({ at: x.at, total: sc, kind: x.kind });
      var rv = reviewOf(x);
      if (rv) { out.rv[rv.v]++; out.rvCount++; }
    }
    for (k in out.byKind) if (Object.prototype.hasOwnProperty.call(out.byKind, k)) out.kinds.push({ kind: k, n: out.byKind[k] });
    out.kinds.sort(function (a, b) { return b.n - a.n || (a.kind < b.kind ? -1 : 1); });
    if (out.kinds.length) for (i = 0; i < out.kinds.length && out.kinds[i].n === out.kinds[0].n; i++) out.top.push(out.kinds[i].kind);
    var n = out.scores.length;
    if (n) {
      var sum = 0; for (i = 0; i < n; i++) sum += out.scores[i].total;
      out.avg = Math.round(sum / n);
    }
    if (n >= 4) {
      var h = Math.floor(n / 2), a = 0, b = 0;
      for (i = 0; i < h; i++) a += out.scores[i].total;
      for (i = n - h; i < n; i++) b += out.scores[i].total;
      a /= h; b /= h;
      out.trend = b - a >= 5 ? 'up' : a - b >= 5 ? 'down' : 'flat';
    }
    return out;
  }
  function clear() { st().removeItem(KEY); st().removeItem(FIRST); st().removeItem(KEEP); }

  /* 期間ごとの最初の引き。key は「誰の・どの期間の・どの占いか」を表す文字(例 'self|2026-12-10|day|tarot1') */
  function firstDraw(key) { var m = readJson(FIRST, {}); return m[key] || null; }
  function setFirstDraw(key, draw) {
    var m = readJson(FIRST, {});
    if (m[key]) return m[key];          // すでにあれば変えない
    m[key] = draw;
    writeJson(FIRST, m);
    return draw;
  }

  /* 最初に引いた札・卦。{ at: 引いた時刻, d: { draw } か { lines, cast } }。多すぎたら古いものから消す */
  function fixedDraw(key) { var m = readJson(KEEP, {}); return m[key] || null; }
  function setFixedDraw(key, v) {
    var m = readJson(KEEP, {});
    if (m[key]) return m[key];          // すでにあれば変えない
    m[key] = v;
    var ks = Object.keys(m);
    if (ks.length > KEEP_MAX) {
      ks.sort(function (a, b) { return (m[a].at || 0) - (m[b].at || 0); });
      for (var i = 0; i < ks.length - KEEP_MAX; i++) delete m[ks[i]];
    }
    try { writeJson(KEEP, m); } catch (e) { notice('fail'); /* 保存の上限: 残せなくても占いは続ける */ }
    return v;
  }

  return { add: add, list: list, get: get, remove: remove, update: update, replaceAll: replaceAll, clear: clear,
    setMemo: setMemo, memoOf: memoOf, setReview: setReview, reviewOf: reviewOf, reviewDue: reviewDue, REVIEWS: REVIEWS, MEMO_MAX: MEMO_MAX, NOTE_MAX: NOTE_MAX, cleanText: cleanText,
    normQuestion: normQuestion, questionOf: questionOf, questionText: questionText, earlierSame: earlierSame, scoreOf: scoreOf, summarize: summarize, firstDraw: firstDraw, setFirstDraw: setFirstDraw,
    fixedDraw: fixedDraw, setFixedDraw: setFixedDraw, setStore: setStore, setNotify: setNotify, MAX: MAX, KEEP_MAX: KEEP_MAX };
});
