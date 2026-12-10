/* 場所の部品: 生まれた場所の都市データの検索と、時間帯(時差)の計算。
 * ブラウザでは window.FukugoPlace、Node では require で使える。
 * 完全オフライン。データは data/cities.json(GeoNames, CC BY 4.0)を loadPlaces に渡す。
 * 古い Android の WebView(Chrome 51 程度)でも動くよう、?. ?? flat 後読み正規表現は使わない。
 */
(function (root, f) {
  if (typeof module === 'object' && module.exports) module.exports = f();
  else root.FukugoPlace = f();
})(this, function () {
  'use strict';

  var LANGS = [];          // データに入っている言語(ja, zh, ...)。データの langs から読む
  var KANA_SLOT = 11;      // 名前の列: 0〜10=各言語, 11=日本のひらがな, 12=ASCII の別綴り
  var ASCII_SLOT = 12;
  var ALIAS_SLOT = 13;     // 13=検索だけに使う別の綴り(';' 区切り)
  var places = [];         // 内部の都市の配列
  var byId = {};
  var countries = [];      // [{cc, names[]}]
  var regions = [];        // [{ci, names[]}]
  var tzNames = [];
  var keys = [];           // 検索用: 正規化した名前(昇順)
  var keyPlace = [];       // keys と同じ順の都市の添字

  // ---- 文字の正規化 ----
  // 大文字小文字・アクセント記号・全角半角・ひらがな/カタカナの違いをならす
  var SPECIAL = { 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ð': 'd', 'ı': 'i', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'þ': 'th', 'ħ': 'h' };
  function normalize(s) {
    if (s === null || s === undefined) return '';
    s = String(s);
    if (s.normalize) s = s.normalize('NFKC');       // 全角英数・半角カナ→標準の形
    s = s.toLowerCase();
    if (s.normalize) s = s.normalize('NFD');        // アクセント記号を分けて外す
    s = s.replace(/[̀-ͯ]/g, '');
    s = s.replace(/[øłđðıæœßþħ]/g, function (c) { return SPECIAL[c]; });
    // カタカナ→ひらがな(ゔ・ヷ等は対象外でよい)
    s = s.replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    // 区切りの記号は空白にそろえ、空白は詰める。長音符「ー」はそのまま残す
    s = s.replace(/[\-_'’`.,()\/・･]+/g, ' ');
    s = s.replace(/\s+/g, ' ').replace(/^ | $/g, '');
    return s;
  }

  // ---- データの読み込み ----
  function splitNames(str) { return str ? String(str).split('|') : []; }

  function loadPlaces(data) {
    if (!data || !data.c) throw new Error('place data is invalid');
    LANGS = data.langs.slice();
    KANA_SLOT = LANGS.length;
    ASCII_SLOT = LANGS.length + 1;
    ALIAS_SLOT = LANGS.length + 2;
    tzNames = data.tz.slice();
    countries = data.cc.map(function (r) { return { cc: r[0], names: splitNames(r[1]) }; });
    regions = data.rg.map(function (r) { return { ci: r[0], names: splitNames(r[1]) }; });
    places = new Array(data.c.length);
    byId = {};
    var i, r, p;
    for (i = 0; i < data.c.length; i++) {
      r = data.c[i];
      p = {
        id: r[0], en: r[1], lat: r[2], lon: r[3], ci: r[4], ti: r[5],
        pop: r[6] * 100, ri: r[7], nm: splitNames(r[8])
      };
      places[i] = p;
      byId[p.id] = p;
    }
    buildIndex();
    return places.length;
  }

  function buildIndex() {
    var pairs = [];
    var i, j, p, k, seen;
    for (i = 0; i < places.length; i++) {
      p = places[i];
      seen = {};
      k = normalize(p.en);
      if (k) { seen[k] = true; pairs.push([k, i]); }
      for (j = 0; j < p.nm.length; j++) {
        if (!p.nm[j]) continue;
        var list = (j === ALIAS_SLOT) ? p.nm[j].split(';') : [p.nm[j]];
        for (var m = 0; m < list.length; m++) {
          k = normalize(list[m]);
          if (k && !seen[k]) { seen[k] = true; pairs.push([k, i]); }
        }
      }
    }
    pairs.sort(function (a, b) { return a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : a[1] - b[1]); });
    keys = new Array(pairs.length);
    keyPlace = new Array(pairs.length);
    for (i = 0; i < pairs.length; i++) { keys[i] = pairs[i][0]; keyPlace[i] = pairs[i][1]; }
  }

  // ---- 表示用の名前 ----
  function langIndex(lang) {
    var i;
    if (lang === 'zh' || (lang && lang.indexOf('zh') === 0)) lang = 'zh';
    for (i = 0; i < LANGS.length; i++) if (LANGS[i] === lang) return i;
    return -1;
  }
  function placeName(p, lang) {
    var li = langIndex(lang);
    return (li >= 0 && p.nm[li]) ? p.nm[li] : p.en;
  }
  // 国・地方の名前の表は [英語, ja, zh, ...] の順(地方は ja, zh まで)
  function tableName(names, lang) {
    var li = langIndex(lang);
    return (li >= 0 && names[li + 1]) ? names[li + 1] : (names[0] || '');
  }
  function countryOf(p) { return countries[p.ci]; }
  function regionOf(p) { return p.ri >= 0 ? regions[p.ri] : null; }

  function toResult(p, lang) {
    var c = countryOf(p), rg = regionOf(p);
    return {
      id: p.id,
      name: placeName(p, lang),
      label: placeName(p, lang),
      nameEn: p.en,
      region: rg ? tableName(rg.names, lang) : '',
      country: c ? tableName(c.names, lang) : '',
      cc: c ? c.cc : '',
      lat: p.lat,
      lon: p.lon,
      tz: tzNames[p.ti],
      pop: p.pop
    };
  }

  function getPlace(id) {
    var p = byId[id];
    if (!p) return null;
    var res = toResult(p, 'en');
    var names = { en: p.en };
    var i;
    for (i = 0; i < LANGS.length; i++) if (p.nm[i]) names[LANGS[i]] = p.nm[i];
    res.names = names;
    return res;
  }

  // ---- 検索(前方一致・人口の多い順) ----
  function lowerBound(q) {
    var lo = 0, hi = keys.length, mid;
    while (lo < hi) {
      mid = (lo + hi) >> 1;
      if (keys[mid] < q) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  function searchPlaces(query, lang, limit) {
    var q = normalize(query);
    if (!q || !keys.length) return [];
    limit = limit > 0 ? limit : 10;
    var i = lowerBound(q);
    var got = {}, list = [], pi;
    for (; i < keys.length && keys[i].indexOf(q) === 0; i++) {
      pi = keyPlace[i];
      if (got[pi]) continue;
      got[pi] = true;
      list.push(pi);
    }
    list.sort(function (a, b) { return (places[b].pop - places[a].pop) || (places[a].id - places[b].id); });
    list = list.slice(0, limit);
    var results = list.map(function (idx) { return toResult(places[idx], lang); });
    // 同じ名前が並んだら「地方・国」を添えて見分けられるようにする
    var groups = {}, n;
    results.forEach(function (r) { (groups[r.name] || (groups[r.name] = [])).push(r); });
    for (n in groups) {
      if (groups[n].length < 2) continue;
      var g = groups[n], sameCountry = true, j;
      for (j = 1; j < g.length; j++) if (g[j].cc !== g[0].cc) sameCountry = false;
      for (j = 0; j < g.length; j++) {
        var parts = [];
        if (g[j].region) parts.push(g[j].region);
        if (!sameCountry || !g[j].region) { if (g[j].country) parts.push(g[j].country); }
        if (parts.length) g[j].label = g[j].name + ' (' + parts.join(', ') + ')';
      }
    }
    return results;
  }

  // ---- 時間帯のずれ ----
  var dtfCache = {};
  function getDtf(tz) {
    if (!dtfCache[tz]) {
      dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hour12: false,
        year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
      });
    }
    return dtfCache[tz];
  }

  // その時刻の現地の日時(年月日時分秒)を求める
  function localParts(tz, utcMillis) {
    var dtf = getDtf(tz);
    var d = new Date(utcMillis);
    var o = {}, i, parts;
    if (typeof dtf.formatToParts === 'function') {
      parts = dtf.formatToParts(d);
      for (i = 0; i < parts.length; i++) if (parts[i].type !== 'literal') o[parts[i].type] = parseInt(parts[i].value, 10);
      return { y: o.year, mo: o.month, d: o.day, h: o.hour % 24, mi: o.minute, s: o.second };
    }
    // formatToParts が無い古い端末: en-US の "M/D/YYYY, HH:MM:SS" の数字を順に読む
    var nums = dtf.format(d).match(/\d+/g);
    return { y: +nums[2], mo: +nums[0], d: +nums[1], h: (+nums[3]) % 24, mi: +nums[4], s: +nums[5] };
  }

  // tz のその時刻でのずれ(分)。東がプラス(日本=+540)
  function tzOffsetMinutes(tz, utcMillis) {
    var sec = Math.floor(utcMillis / 1000) * 1000;
    var l = localParts(tz, sec);
    var asUtc = Date.UTC(l.y, l.mo - 1, l.d, l.h, l.mi, l.s);
    // 0〜99 年は Date.UTC が 1900 年代として扱うため補正
    if (l.y >= 0 && l.y < 100) { var dt = new Date(0); dt.setUTCFullYear(l.y, l.mo - 1, l.d); dt.setUTCHours(l.h, l.mi, l.s, 0); asUtc = dt.getTime(); }
    return Math.round((asUtc - sec) / 60000);
  }

  // 現地の日時 → UTC のミリ秒。
  // 夏時間の切り替えで「ない時刻」なら gap:true(切り替え前のずれで計算)、
  // 「2回ある時刻」なら overlap:true(早い方=切り替え前を返す)。
  function localToUtc(y, mo, d, h, mi, tz) {
    var dt = new Date(0);
    dt.setUTCFullYear(y, mo - 1, d);
    dt.setUTCHours(h, mi, 0, 0);
    var guess = dt.getTime();                    // 現地の日時をそのまま UTC とみなした値
    var DAY = 24 * 3600 * 1000;
    var offs = [], seen = {}, k, o;
    var probes = [guess - 1.5 * DAY, guess, guess + 1.5 * DAY];
    for (k = 0; k < probes.length; k++) {
      o = tzOffsetMinutes(tz, probes[k]);
      if (!seen[o]) { seen[o] = true; offs.push(o); }
    }
    var valid = [], i, t;
    for (i = 0; i < offs.length; i++) {
      t = guess - offs[i] * 60000;
      if (tzOffsetMinutes(tz, t) === offs[i]) {
        var dup = false, j;
        for (j = 0; j < valid.length; j++) if (valid[j].utcMillis === t) dup = true;
        if (!dup) valid.push({ utcMillis: t, offsetMinutes: offs[i] });
      }
    }
    if (valid.length === 0) {
      // 「ない時刻」: 切り替え前のずれ(いちばん前の探索点)で計算する
      var before = tzOffsetMinutes(tz, probes[0]);
      return { utcMillis: guess - before * 60000, offsetMinutes: before, gap: true, overlap: false };
    }
    valid.sort(function (a, b) { return a.utcMillis - b.utcMillis; });
    return { utcMillis: valid[0].utcMillis, offsetMinutes: valid[0].offsetMinutes, gap: false, overlap: valid.length > 1 };
  }

  return {
    loadPlaces: loadPlaces,
    searchPlaces: searchPlaces,
    getPlace: getPlace,
    tzOffsetMinutes: tzOffsetMinutes,
    localToUtc: localToUtc,
    normalize: normalize
  };
});
