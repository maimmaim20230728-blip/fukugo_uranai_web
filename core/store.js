/* そよぎ式・複合占い 端末の中の保存の部品(FukugoStore)
   ・保存先は端末のブラウザの中(localStorage)だけ。キーは全部「fukugo.」で始める。外には送らない(設計書 3-2)。
   ・プロフィール(生年月日・時刻・場所・名前・血液型)、設定、言語、履歴、最初の引きを置く。
   ・clearAll は「fukugo.」で始まるものを全部消す(設定の「全部消す」)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoStore = factory();
})(this, function () {
  'use strict';
  var PREFIX = 'fukugo.';
  var store = null;
  var mem = {};   // 保存できない端末(プライベートモードなど)では、開いている間だけ覚える
  var listeners = [];

  /* 保存できなかったときの知らせ(画面が短い文を出す。0.5.7)。kind は 'saveFail'(書き込めなかった)か 'private'(この端末では保存できず、開いている間だけ覚える) */
  function onNotice(fn) { if (typeof fn === 'function') listeners.push(fn); }
  function notify(kind) {
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](kind); } catch (e) { /* 知らせの失敗で保存の流れを止めない */ } }
  }

  function setStore(s) { store = s; }
  function st() {
    if (store) return store;
    try { if (typeof localStorage !== 'undefined') { localStorage.getItem('fukugo.x'); store = localStorage; return store; } } catch (e) { /* 使えない */ }
    notify('private');
    store = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; },
      key: function (i) { return Object.keys(mem)[i]; },
      get length() { return Object.keys(mem).length; }
    };
    return store;
  }
  function get(key, empty) {
    try { var s = st().getItem(PREFIX + key); return s ? JSON.parse(s) : empty; } catch (e) { return empty; }
  }
  function set(key, v) {
    try { st().setItem(PREFIX + key, JSON.stringify(v)); return true; } catch (e) { notify('saveFail'); return false; }
  }
  function remove(key) { try { st().removeItem(PREFIX + key); } catch (e) { /* なし */ } }

  /* 「fukugo.」で始まるものを全部消す。消した数を返す */
  function clearAll() {
    var s = st(), keys = [], i, k;
    try {
      for (i = 0; i < s.length; i++) { k = s.key(i); if (k && k.indexOf(PREFIX) === 0) keys.push(k); }
      for (i = 0; i < keys.length; i++) s.removeItem(keys[i]);
    } catch (e) { /* なし */ }
    return keys.length;
  }

  /* 設定(初期の値つき) */
  var DEFAULTS = {
    lang: null,                 // null = 端末の言語から選ぶ
    length: 'brief',            // 読む長さ: brief(ひとこと)/ points(要点)/ full(じっくり)
    tarotReversed: true,        // 逆位置を使う
    houses: 'placidus',         // placidus / whole
    zodiac: 'tropical',         // tropical / sidereal(ラヒリ)
    ziMode: 'switch23',         // 子の刻: switch23(23時で日を替える)/ midnight(0時で替える)
    solarTime: false,           // 真太陽時で四柱を出す
    kyuji: false,               // 姓名判断を旧字体で数える
    musicVol: 30,               // 音楽の音量(0〜100。0 は鳴らさない)
    sfxVol: 30,                 // 効果音の音量(0〜100。0 は鳴らさない)
    textSize: 'normal',         // 文字の大きさ: normal(ふつう)/ large(大きい)/ xlarge(とても大きい)
    guideSeen: false
  };
  function settings() {
    var s = get('settings.v1', {}), out = {}, k;
    for (k in DEFAULTS) out[k] = Object.prototype.hasOwnProperty.call(s, k) ? s[k] : DEFAULTS[k];
    return out;
  }
  function setSetting(k, v) { var s = get('settings.v1', {}); s[k] = v; set('settings.v1', s); return settings(); }

  return { get: get, set: set, remove: remove, clearAll: clearAll, setStore: setStore, onNotice: onNotice, settings: settings, setSetting: setSetting, DEFAULTS: DEFAULTS, PREFIX: PREFIX };
});
