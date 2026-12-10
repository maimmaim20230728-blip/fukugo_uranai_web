/* そよぎ式・複合占い 言葉の部品(FukugoI18n)
   ・文は言語ごと・部分ごとの JSON(i18n/<言語>/<部分>.json)。選んだ言語のファイルだけを読む(設計書 6-3)。
   ・文の中の言葉を入れ替えて文を作ることはしない(12言語で文法が違っても崩れないように)。
     差し込みは数と日付だけ({n} の形)。
   ・数と日付の書き方は端末の Intl に任せる(タイ語は仏暦になる)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./files.js'));
  else root.FukugoI18n = factory(root.FukugoFiles);
})(this, function (Files) {
  'use strict';
  /* 12言語(設計書 1章・6-4)。name はその言語での名前 */
  var LANGS = [
    { code: 'ja', name: '日本語' },
    { code: 'en', name: 'English' },
    { code: 'zh', name: '中文' },
    { code: 'hi', name: 'हिन्दी' },
    { code: 'ru', name: 'Русский' },
    { code: 'bn', name: 'বাংলা' },
    { code: 'es', name: 'Español' },
    { code: 'mr', name: 'मराठी' },
    { code: 'ta', name: 'தமிழ்' },
    { code: 'fr', name: 'Français' },
    { code: 'pt', name: 'Português' },
    { code: 'th', name: 'ไทย' }
  ];
  var CODES = LANGS.map(function (l) { return l.code; });
  var INTL_LOCALE = { ja: 'ja-JP', en: 'en', zh: 'zh-CN', hi: 'hi-IN', ru: 'ru-RU', bn: 'bn-IN', es: 'es', mr: 'mr-IN', ta: 'ta-IN', fr: 'fr', pt: 'pt', th: 'th-TH' };

  var lang = 'ja';
  var dict = {};          // 読み込んだ文(部分ごと)
  var loader = null;      // (lang, part) → Promise<object>。ブラウザでは fetch、試験では fs

  /* 端末の言語から、12言語のどれかを選ぶ。なければ英語 */
  function detect(list) {
    var prefs = list || [];
    for (var i = 0; i < prefs.length; i++) {
      var c = String(prefs[i] || '').toLowerCase().split('-')[0];
      if (CODES.indexOf(c) >= 0) return c;
    }
    return 'en';
  }

  function setLoader(fn) { loader = fn; }
  function defaultLoader(code, part) {
    return Files.json('i18n/' + code + '/' + part + '.json');
  }

  /* 言語を決めて、要る部分(例 ['ui'])を読む */
  function use(code, parts) {
    if (CODES.indexOf(code) < 0) code = 'en';
    var load = loader || defaultLoader;
    return Promise.all(parts.map(function (p) { return load(code, p).then(function (d) { return [p, d]; }); })).then(function (list) {
      lang = code;
      dict = {};
      list.forEach(function (x) { dict[x[0]] = x[1]; });
      return code;
    });
  }

  /* 今の言語に、まだ読んでいない部分を足して読む(占いの文は、その占いを開いたときに読む) */
  function need(parts) {
    var load = loader || defaultLoader;
    var code = lang;
    var miss = parts.filter(function (p) { return !dict[p]; });
    return Promise.all(miss.map(function (p) { return load(code, p).then(function (d) { if (code === lang) dict[p] = d; }); })).then(function () { return code; });
  }
  function has(part) { return !!dict[part]; }
  function part(name) { return dict[name] || null; }
  /* その言語の文のファイルがあるか(試験と言語の選び方に使う) */
  function exists(key) {
    var dot = key.indexOf('.'), p = dict[key.slice(0, dot)];
    return !!(p && p[key.slice(dot + 1)] != null);
  }

  /* 文を引く。key は「部分.名前」(例 'ui.title')。vars は数や日付の差し込み */
  function t(key, vars) {
    var dot = key.indexOf('.');
    var part = dict[key.slice(0, dot)];
    var s = part ? part[key.slice(dot + 1)] : null;
    if (s == null) return '[' + key + ']';
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? m : String(vars[k]); });
    return s;
  }

  function locale() { return INTL_LOCALE[lang] || lang; }
  function formatNumber(n, opt) { return new Intl.NumberFormat(locale(), opt).format(n); }
  function formatDate(ms, opt, timeZone) {
    var o = {};
    for (var k in (opt || {})) o[k] = opt[k];
    if (timeZone) o.timeZone = timeZone;
    return new Intl.DateTimeFormat(locale(), o).format(new Date(ms));
  }

  return { LANGS: LANGS, CODES: CODES, detect: detect, setLoader: setLoader, use: use, need: need, has: has, part: part, exists: exists, t: t,
    lang: function () { return lang; }, locale: locale, formatNumber: formatNumber, formatDate: formatDate };
});
