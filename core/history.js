/* そよぎ式・複合占い 履歴の部品(FukugoHistory)
   ・占った結果を端末の中(localStorage)だけに残す。外には送らない(このアプリは通信しない)。
   ・引いたカードや立てた卦は「結果」ごと残すので、開き直しても結果は変わらない(設計書 3章)。
   ・総合点数は、期間ごとに最初の引きを残して使う(引き直しで点を上げられないように。設計書 5-7)→ firstDraw / setFirstDraw。
   ・引き直しで結果を選べないように、最初に引いた札(易は卦)を鍵ごとに残す(0.5.0。鍵の決め方は core/keep.js)→ fixedDraw / setFixedDraw。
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

  function setStore(s) { store = s; }
  function st() { if (!store) store = (typeof localStorage !== 'undefined') ? localStorage : null; return store; }
  function readJson(key, empty) {
    try { var s = st().getItem(key); return s ? JSON.parse(s) : empty; } catch (e) { return empty; }
  }
  function writeJson(key, v) { st().setItem(key, JSON.stringify(v)); }
  /* 履歴を書く。端末の保存の上限を超えたら、古いものから減らして入るまでくり返す */
  function writeList(all) {
    for (;;) {
      try { writeJson(KEY, all); return all; } catch (e) {
        if (all.length <= 1) throw e;
        all = all.slice(0, Math.max(1, Math.floor(all.length * 0.8)));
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
    if (all.length > MAX) all.length = MAX;
    writeList(all);
    return item;
  }
  function list() { return readJson(KEY, []); }
  function get(id) { var all = list(); for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
  function remove(id) { writeJson(KEY, list().filter(function (x) { return x.id !== id; })); }
  /* 1件を書き換える(読む長さを変えたときなど。結果そのもの=引いたカードは変えない) */
  function update(id, patch) {
    var all = list();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) { for (var k in patch) all[i][k] = patch[k]; writeList(all); return all[i]; }
    return null;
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
    try { writeJson(KEEP, m); } catch (e) { /* 保存の上限: 残せなくても占いは続ける */ }
    return v;
  }

  return { add: add, list: list, get: get, remove: remove, update: update, clear: clear, firstDraw: firstDraw, setFirstDraw: setFirstDraw,
    fixedDraw: fixedDraw, setFixedDraw: setFixedDraw, setStore: setStore, MAX: MAX, KEEP_MAX: KEEP_MAX };
});
