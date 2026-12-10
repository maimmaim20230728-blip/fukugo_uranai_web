/* そよぎ式・複合占い 記録のバックアップの部品(FukugoBackup)
   ・生まれの情報(プロフィール)・履歴(メモと振り返りをふくむ)・設定を、1つの JSON にまとめる(案12)。
   ・作るのも読むのも端末の中だけ。通信しない。ファイルに入るのは、この端末の中にある記録だけ。
   ・戻すときは中身を確かめる。使える分だけ取り入れ、使えないものは数えて知らせる。
     - 足す(merge): いまの記録は残し、ファイルにあって、まだ無いものを足す。設定はいまのまま。
     - 置き換える(replace): いまのプロフィール・履歴・設定を、ファイルの中身にする。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./store.js'), require('./history.js'), require('./profile.js'));
  else root.FukugoBackup = factory(root.FukugoStore, root.FukugoHistory, root.FukugoProfile);
})(this, function (Store, H, Prof) {
  'use strict';
  var APP = 'fukugo_uranai';
  var FORMAT = 1;
  var MAX_BYTES = 12 * 1024 * 1024;     // これより大きなファイルは読まない
  var MAX_PROFILES = 100;
  var KINDS = ['dream', 'tarot', 'astrology', 'seimei', 'shichu', 'rokuyo', 'sukuyo', 'blood', 'iching', 'combo'];   // 履歴の kind に入れてよいもの(占いの id と組み合わせ)
  var MAX_AT = 8.64e15;                  // Date で表せる日時の上限
  var ENUMS = {
    length: ['brief', 'points', 'full'], houses: ['placidus', 'whole'], zodiac: ['tropical', 'sidereal'],
    ziMode: ['switch23', 'midnight'], textSize: ['normal', 'large', 'xlarge']
  };

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function goodId(s) { return typeof s === 'string' && /^[A-Za-z0-9_\-]{1,48}$/.test(s); }
  function two(n) { return (n < 10 ? '0' : '') + n; }

  /* いまの記録をまとめる。now はファイルに書く日時(ミリ秒) */
  function make(now) {
    return {
      app: APP, format: FORMAT, savedAt: now || Date.now(),
      profiles: clone(Prof.list()), history: clone(H.list()), settings: clone(Store.settings())
    };
  }
  function fileName(now) {
    var d = new Date(now || Date.now());
    return 'fukugo-kiroku-' + d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '.json';
  }

  function cleanSettings(s) {
    var out = {}, k, D = Store.DEFAULTS;
    if (!isObj(s)) return out;
    for (k in D) {
      if (!has(D, k) || !has(s, k)) continue;
      var v = s[k], d = D[k];
      if (k === 'lang') { if (v === null || typeof v === 'string' && /^[a-z]{2,3}$/.test(v)) out[k] = v; }
      else if (ENUMS[k]) { if (ENUMS[k].indexOf(v) >= 0) out[k] = v; }
      else if (typeof d === 'boolean') { if (typeof v === 'boolean') out[k] = v; }
      else if (typeof d === 'number') { if (typeof v === 'number' && v >= 0 && v <= 100 && isFinite(v)) out[k] = v; }
    }
    return out;
  }
  function cleanHistoryItem(x) {
    if (!isObj(x) || !goodId(x.id) || typeof x.at !== 'number' || !isFinite(x.at) || x.at <= 0 || x.at > MAX_AT) return null;
    if (typeof x.kind !== 'string' || KINDS.indexOf(x.kind) < 0) return null;
    if (x.result !== null && x.result !== undefined && !isObj(x.result)) return null;
    var o = { id: x.id, at: x.at, kind: x.kind, input: isObj(x.input) ? x.input : null, result: x.result || null };
    var memo = H.cleanText(x.memo, H.MEMO_MAX);
    if (memo) o.memo = memo;
    if (isObj(x.rv) && H.REVIEWS.indexOf(x.rv.v) >= 0) o.rv = { v: x.rv.v, note: H.cleanText(x.rv.note, H.NOTE_MAX), at: typeof x.rv.at === 'number' ? x.rv.at : x.at };
    return o;
  }
  function cleanProfile(p) {
    if (!isObj(p) || !goodId(p.id) || !isObj(p.birth)) return null;
    var q = clone(p);
    if (typeof q.label !== 'string') q.label = '';
    q.label = q.label.slice(0, 20);
    if (!isObj(q.name)) q.name = { sei: '', mei: '' };
    q.name.sei = typeof q.name.sei === 'string' ? q.name.sei : '';
    q.name.mei = typeof q.name.mei === 'string' ? q.name.mei : '';
    /* 時間帯の名前は、この端末が知っているものだけ(知らない名前だと、あとで日付の計算が止まる) */
    if (typeof q.birth.tz !== 'string') return null;
    try { new Intl.DateTimeFormat('en-US', { timeZone: q.birth.tz }); } catch (e) { return null; }
    if (Prof.check(q).length) return null;
    return q;
  }

  /* ファイルの文字(JSON)を確かめる。
     返す: { ok: true, data: { profiles, history, settings }, counts: { profiles, history, memos, reviews, settings }, skipped }
        か { ok: false, reason: 'size'|'json'|'app'|'newer'|'empty' } */
  function check(text) {
    if (typeof text !== 'string' || !text.length) return { ok: false, reason: 'json' };
    if (text.length > MAX_BYTES) return { ok: false, reason: 'size' };
    var o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, reason: 'json' }; }
    if (!isObj(o) || o.app !== APP) return { ok: false, reason: 'app' };
    if (typeof o.format !== 'number' || o.format > FORMAT) return { ok: false, reason: 'newer' };
    var skipped = 0, i, c;
    var profiles = [], history = [], seen = {};
    var ps = Array.isArray(o.profiles) ? o.profiles : [];
    for (i = 0; i < ps.length && profiles.length < MAX_PROFILES; i++) { c = cleanProfile(ps[i]); if (c && !seen['p' + c.id]) { seen['p' + c.id] = true; profiles.push(c); } else skipped++; }
    var hs = Array.isArray(o.history) ? o.history : [];
    for (i = 0; i < hs.length; i++) { c = cleanHistoryItem(hs[i]); if (c && !seen['h' + c.id]) { seen['h' + c.id] = true; history.push(c); } else skipped++; }
    var settings = cleanSettings(o.settings);
    var memos = 0, reviews = 0;
    for (i = 0; i < history.length; i++) { if (history[i].memo) memos++; if (history[i].rv) reviews++; }
    var nset = Object.keys(settings).length;
    if (!profiles.length && !history.length && !nset) return { ok: false, reason: 'empty' };
    return { ok: true, data: { profiles: profiles, history: history, settings: settings },
      counts: { profiles: profiles.length, history: history.length, memos: memos, reviews: reviews, settings: nset }, skipped: skipped };
  }

  function sameProfile(a, b) {
    function strip(p) { var q = clone(p); delete q.id; return JSON.stringify(q); }
    return strip(a) === strip(b);
  }
  function freshProfileId(used) {
    var n = used.length, id;
    do { id = 'p' + (n++).toString(36); } while (used.indexOf(id) >= 0);
    return id;
  }

  /* 取り入れる。mode: 'merge'(足す)か 'replace'(置き換える)。checked は check() の結果。
     返す: { profiles: 足した/入れた人数, history: 足した/入れた件数, settings: 設定を入れたか } 。保存できなかったら例外を投げる(その前の記録は、できるかぎり残す) */
  function apply(checked, mode) {
    if (!checked || !checked.ok) throw new Error('FukugoBackup: 確かめていないファイル');
    var d = checked.data, i, out = { profiles: 0, history: 0, settings: false, notAdded: 0 };
    if (mode === 'replace') {
      var before = { p: Prof.list(), h: H.list(), s: Store.get('settings.v1', {}) };
      try {
        if (!Store.set('profiles.v1', d.profiles)) throw new Error('save');
        H.replaceAll(d.history);
        var ns = {}, k;
        for (k in d.settings) if (has(d.settings, k)) ns[k] = d.settings[k];
        if (!Store.set('settings.v1', ns)) throw new Error('save');
      } catch (e) {
        /* 途中で書けなかったら、前の記録に戻してから知らせる */
        try { Store.set('profiles.v1', before.p); H.replaceAll(before.h); Store.set('settings.v1', before.s); } catch (e2) { /* 戻せなくても、これ以上はできない */ }
        throw e;
      }
      out.profiles = d.profiles.length; out.history = d.history.length; out.settings = true;
      return out;
    }
    /* 足す */
    var cur = Prof.list(), ids = cur.map(function (p) { return p.id; }), merged = cur.slice();
    for (i = 0; i < d.profiles.length; i++) {
      var p = d.profiles[i], same = false, j;
      for (j = 0; j < cur.length; j++) if (sameProfile(cur[j], p)) { same = true; break; }
      if (same) continue;
      if (ids.indexOf(p.id) >= 0) p.id = freshProfileId(ids);
      ids.push(p.id); merged.push(p); out.profiles++;
    }
    var hist = H.list(), hid = {};
    for (i = 0; i < hist.length; i++) hid['h' + hist[i].id] = true;   // 接頭辞を付ける(id が constructor などでも「既にある」と見なさない)
    var added = [];
    for (i = 0; i < d.history.length; i++) if (!hid['h' + d.history[i].id]) added.push(d.history[i]);
    /* 履歴は H.MAX 件まで。いまの記録は消さず、足せる数(MAX − いまの件数)までを新しい順に足す。入らなかった数は notAdded で知らせる */
    var room = Math.max(0, H.MAX - hist.length);
    if (added.length > room) {
      added.sort(function (a, b) { return b.at - a.at; });
      out.notAdded = added.length - room;
      added.length = room;
    }
    out.history = added.length;
    if (out.profiles && !Store.set('profiles.v1', merged)) throw new Error('save');
    if (added.length) {
      var all = hist.concat(added);
      H.replaceAll(all);
      var keep = {}, kept = H.list();
      for (i = 0; i < kept.length; i++) keep[kept[i].id] = true;
      var lost = 0;
      for (i = 0; i < added.length; i++) if (!keep[added[i].id]) lost++;
      out.history -= lost;
      out.notAdded += lost;
    }
    return out;
  }

  return { APP: APP, FORMAT: FORMAT, MAX_BYTES: MAX_BYTES, make: make, fileName: fileName, check: check, apply: apply };
});
