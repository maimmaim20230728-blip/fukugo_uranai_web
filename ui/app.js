/* そよぎ式・複合占い 画面の土台(FukugoApp)
   ・画面の行き来(#/ の後ろで決める)、上の帯といちばん下、初めて開いたときの使い方、共通の小さな部品。
   ・それぞれの画面は ui/views.js(一覧・プロフィール・履歴・設定)・ui/form.js(占いの入力)・ui/result.js(結果)。
   ・入力したものは端末の中(FukugoStore・FukugoHistory)だけに置く。外へ送る処理は無い(設計書 3-2)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var I = window.FukugoI18n, Store = window.FukugoStore, Sky = window.FukugoSky, O = window.FukugoOrnaments, Snd = window.FukugoSound;
  var VERSION = '0.5.3';
  /* 一覧の順は人気の順(2026年12月 Google トレンドの日本の検索。夢占い168・タロット約150・西洋占星術約140・姓名判断71・四柱推命62・六曜37・宿曜13・血液型約11・易3) */
  var ORDER = ['dream', 'tarot', 'astrology', 'seimei', 'shichu', 'rokuyo', 'sukuyo', 'blood', 'iching'];
  /* 文がそろっている言語(第1段は日本語だけ。第3段で英語、第4段で残りの10言語) */
  var READY = ['ja'];
  var t = I.t;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function $(id) { return document.getElementById(id); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function all(root, sel) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function panel(id, title, body, cls) {
    return '<section class="panel' + (cls ? ' ' + cls : '') + '"' + (id ? ' id="' + id + '"' : '') + '>' +
      (title ? '<h2>' + O.headStar() + esc(title) + O.headStar() + '</h2>' : '') + body + '</section>';
  }
  function frameAll(root) { all(root, '.panel').forEach(function (p) { if (!p.querySelector('.corner')) O.frame(p); }); }

  /* 「入れたものは端末の中だけ」の短い文(鍵のしるしつき)。入力の画面ごと・履歴の上・いちばん下に出す(設計書 3-2) */
  function privacyNote(cls) {
    return '<p class="privacy-note' + (cls ? ' ' + cls : '') + '">' + O.lock('') + '<span>' + esc(t('ui.privacyShort')) + '</span></p>';
  }

  /* 占いの名前(占いの文をまだ読んでいなくても出せるように ui の名前を使う) */
  function methodName(id) { return t('ui.m_' + id); }
  function engine(id) { return window.FukugoM && window.FukugoM[id] ? window.FukugoM[id] : null; }
  function methods() { return ORDER.filter(function (id) { return !!engine(id); }); }

  function fmtDate(ms, tz, opt) { return I.formatDate(ms, opt || { year: 'numeric', month: 'long', day: 'numeric' }, tz); }
  function fmtDateTime(ms, tz) { return I.formatDate(ms, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }, tz); }

  /* 期間の見出し(例「2026年12月10日〜12月16日」) */
  function periodLabel(p) {
    if (!p) return '';
    var name = t('ui.period_' + p.kind);
    var a, b;
    if (p.scale === 'halfday') { a = fmtDateTime(p.start, p.tz); b = I.formatDate(p.end, { hour: 'numeric', minute: '2-digit' }, p.tz); }
    else if (p.scale === 'day') { a = fmtDate(p.start, p.tz, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }); b = null; }
    else if (p.scale === 'decade' || p.scale === 'life') { a = I.formatDate(p.start, { year: 'numeric' }, p.tz); b = I.formatDate(p.end - 1, { year: 'numeric' }, p.tz); }
    else { a = fmtDate(p.start, p.tz); b = fmtDate(p.end - 1, p.tz); }
    return (p.kind === 'custom' ? '' : name + '  ') + (b ? t('ui.range', { a: a, b: b }) : a);
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  /* ── 画面の行き来 ── */
  var views = {};
  function parse() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h ? h.split('/') : [];
    return { name: parts[0] || 'home', args: parts.slice(1).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } }) };
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  var routeSeq = 0;
  function route() {
    var r = parse();
    var v = views[r.name] || views.home;
    var seq = ++routeSeq;
    var main = $('main');
    var isHome = !views[r.name] || r.name === 'home';
    $('backBtn').className = 'nav-btn back' + (isHome ? ' hidden' : '');
    /* 音楽の雰囲気(占いの画面と、その結果の画面は、その占いの雰囲気) */
    if (Snd) {
      if (Snd.hush) Snd.hush();   // 前の画面で遅らせて鳴らす予定だった効果音を止める
      var sid = null;
      if (r.name === 'm') sid = r.args[0];
      else if (r.name === 'r') { var it = window.FukugoHistory ? window.FukugoHistory.get(r.args[0]) : null; sid = it ? it.kind : null; }
      Snd.scene(sid);
    }
    main.innerHTML = '<p class="loading">' + esc(t('ui.loading')) + '</p>';
    Promise.resolve().then(function () { return v(main, r.args, function () { return seq === routeSeq; }); }).then(function () {
      if (seq !== routeSeq) return;
      frameAll(main);
      if (!isHome) window.scrollTo(0, 0);
    }, function (e) {
      if (seq !== routeSeq) return;
      main.innerHTML = panel('', t('ui.errorHeading'), '<p>' + esc(t('ui.errorBody')) + '</p><p class="note">' + esc(String(e && e.message || e)) + '</p>' +
        '<button class="btn" id="homeBtn" type="button">' + esc(t('ui.toHome')) + '</button>');
      on($('homeBtn'), 'click', function () { go('#/'); });
      frameAll(main);
      if (window.console) console.error(e);
    });
  }

  /* ── 上の帯といちばん下 ── */
  function goBack() { if (history.length > 1) history.back(); else go('#/'); }
  /* 結果のいちばん下に置く「トップにもどる」(0.5.3。上の帯の「もどる」は1つ前の画面へ、こちらははじめの画面へ) */
  function backBottom() { return '<div class="r-back"><button type="button" class="btn sub r-back-btn">' + esc(t('ui.toTop')) + '</button></div>'; }
  function shell() {
    var page = $('page');
    page.innerHTML =
      '<div class="topbar">' +
        '<button class="nav-btn back hidden" id="backBtn" type="button" aria-label="' + esc(t('ui.back')) + '">' + esc(t('ui.back')) + '</button>' +
        '<span class="topbar-sp"></span>' +
        '<button class="nav-btn" id="histBtn" type="button">' + esc(t('ui.navHistory')) + '</button>' +
        '<button class="nav-btn" id="setBtn" type="button">' + esc(t('ui.navSettings')) + '</button>' +
      '</div>' +
      '<div id="main"></div>' +
      O.divider('dfoot') +
      '<footer class="foot">' + privacyNote('privacy-line') +
        '<p><a href="#/about" class="foot-link">' + esc(t('ui.aboutLink')) + '</a></p>' +
        '<p>' + esc(t('ui.version', { n: VERSION })) + '</p></footer>' +
      '<div class="toast" id="toast" role="status" aria-live="polite"></div>';
    on($('backBtn'), 'click', goBack);
    /* 結果のいちばん下の「トップにもどる」(0.5.3。はじめの画面へ) */
    on($('main'), 'click', function (e) {
      for (var el = e.target; el && el !== this; el = el.parentNode) if (el.className && / r-back-btn /.test(' ' + el.className + ' ')) { go('#/'); return; }
    });
    on($('histBtn'), 'click', function () { go('#/history'); });
    on($('setBtn'), 'click', function () { go('#/settings'); });
  }

  /* ── 初めて開いたときの使い方(閉じるのは最後の「わかった」だけ。設計書 2章) ── */
  function guide(force) {
    if (!force && Store.settings().guideSeen) return;
    var steps = [1, 2, 3, 4];
    var i = 0;
    var ov = document.createElement('div');
    ov.className = 'guide';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    document.body.appendChild(ov);
    function show() {
      var n = steps[i], last = i === steps.length - 1;
      var body = '<p>' + esc(t('ui.guide' + n + 'Body')) + '</p>';
      if (n === 2) body = '<div class="privacy">' + O.lock() + '<p class="lead">' + esc(t('ui.privacyShort')) + '</p><p>' + esc(t('ui.privacyWeb')) + '</p></div>';
      var dots = '';
      for (var k = 0; k < steps.length; k++) dots += '<span class="dot' + (k === i ? ' on' : '') + '"></span>';
      ov.innerHTML = '<div class="guide-card panel"><h2>' + O.headStar() + esc(t('ui.guide' + n + 'Title')) + O.headStar() + '</h2>' + body +
        '<div class="dots">' + dots + '</div>' +
        '<div class="guide-btns">' + (i > 0 ? '<button class="btn sub" id="gPrev" type="button">' + esc(t('ui.prev')) + '</button>' : '') +
        '<button class="btn" id="gNext" type="button">' + esc(t(last ? 'ui.gotIt' : 'ui.next')) + '</button></div></div>';
      frameAll(ov);
      on($('gPrev'), 'click', function () { i--; show(); });
      on($('gNext'), 'click', function () {
        if (!last) { i++; show(); return; }
        Store.setSetting('guideSeen', true);
        document.body.removeChild(ov);
      });
      var nb = $('gNext'); if (nb && nb.focus) nb.focus();
    }
    show();
  }

  /* ── 言語 ── */
  function pickLang() {
    var s = Store.settings().lang;
    var code = s || I.detect(navigator.languages || [navigator.language]);
    if (READY.indexOf(code) < 0) code = READY[0];
    return code;
  }
  function start() {
    if (Snd) Snd.configure(Store.settings());
    var code = pickLang();
    return I.use(code, ['ui', 'koyomi']).then(function () {
      document.documentElement.lang = I.lang();
      document.title = t('ui.appName');
      shell();
      route();
      guide(false);
    });
  }

  window.FukugoApp = {
    VERSION: VERSION, ORDER: ORDER, READY: READY, views: views,
    esc: esc, pad2: pad2, reduced: reduced, $: $, on: on, all: all, panel: panel, frameAll: frameAll, privacyNote: privacyNote, backBottom: backBottom,
    methodName: methodName, engine: engine, methods: methods, fmtDate: fmtDate, fmtDateTime: fmtDateTime, periodLabel: periodLabel,
    toast: toast, go: go, route: route, guide: guide, start: start
  };

  document.addEventListener('DOMContentLoaded', function () {
    Sky.mountSky($('sky'));
    window.addEventListener('hashchange', route);
    start();
    /* オフラインで使えるように(http と https のときだけ) */
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 登録できなくても画面は動く */ });
    }
  });
})();
