/* そよぎ式・複合占い 画面の土台(FukugoApp)
   ・画面の行き来(#/ の後ろで決める)、上の帯といちばん下、初めて開いたときの使い方、共通の小さな部品。
   ・それぞれの画面は ui/views.js(一覧・プロフィール・履歴・設定)・ui/form.js(占いの入力)・ui/result.js(結果)。
   ・入力したものは端末の中(FukugoStore・FukugoHistory)だけに置く。外へ送る処理は無い(設計書 3-2)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var I = window.FukugoI18n, Store = window.FukugoStore, Sky = window.FukugoSky, O = window.FukugoOrnaments, Snd = window.FukugoSound;
  var VERSION = '0.6.0';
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
  /* 保存できなかったなどの知らせを出している間(と、失敗した直後)は、ふつうの toast で上書きしない(「保存しました」だけが見えるのを防ぐ)。force は知らせ自身だけが使う */
  var holdUntil = 0;
  var HOLD_MS = 6500;
  function toast(msg, ms, force) {
    var el = $('toast');
    if (!el) return false;
    if (!force && Date.now() < holdUntil) return false;
    el.textContent = msg;
    el.className = 'toast show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, ms || 2600);
    return true;
  }

  /* 画面の文がそろってから出す(言葉を読み込む前に起きたことは、そろうまで待たせる) */
  var uiReady = false, waitingUi = [];
  function afterUi(fn) { if (uiReady) fn(); else waitingUi.push(fn); }
  function flushUi() { uiReady = true; var q = waitingUi; waitingUi = []; for (var i = 0; i < q.length; i++) q[i](); }

  /* ── 保存できなかったときなどの短い知らせ(案14)。同じ種類は開いている間に1度だけ。
     履歴が上限で古いものから消えたときは、端末の中に出した日を覚えて、7日以内には出さない ── */
  var noticeDone = {};
  var DAY = 86400000;
  function notice(kind, info) {
    var key = kind === 'fail' ? 'saveFail' : kind;
    if (key === 'saveFail') holdUntil = Math.max(holdUntil, Date.now() + 1500);   // 2度目以降の失敗は知らせを重ねないが、直後の「保存しました」は出さない
    if (noticeDone[key]) return;
    var msg;
    if (key === 'saveFail') msg = 'ui.noticeSaveFail';
    else if (key === 'private') msg = 'ui.noticePrivate';
    else if (key === 'quota') msg = 'ui.noticeHistoryQuota';
    else if (key === 'max') {
      msg = 'ui.noticeHistoryMax';
      var last = Store.get('notice.max.v1', 0), now = Date.now();
      if (typeof last === 'number' && last > 0 && now - last >= 0 && now - last < 7 * DAY) return;
      Store.set('notice.max.v1', now);
    } else return;
    noticeDone[key] = true;
    holdUntil = Math.max(holdUntil, Date.now() + HOLD_MS);
    afterUi(function () {
      holdUntil = Math.max(holdUntil, Date.now() + HOLD_MS);
      toast(t(msg, { n: (info && info.max) || (window.FukugoHistory && window.FukugoHistory.MAX) || 500 }), HOLD_MS, true);
    });
  }
  if (Store && Store.onNotice) Store.onNotice(notice);
  if (window.FukugoHistory && window.FukugoHistory.setNotify) window.FukugoHistory.setNotify(notice);

  /* 文字の大きさ(案6)。html の data-ts を変えると、rem で決めた文字がいっせいに変わる */
  function applyTextSize(v) {
    var d = document.documentElement;
    if (v === 'large' || v === 'xlarge') d.setAttribute('data-ts', v); else d.removeAttribute('data-ts');
  }

  /* ── ネットなしで使う準備と、アプリの更新(案15・案16) ──
     state: working(準備中)・ready(できた)・failed(できなかった)・unsupported(この開き方ではできない) */
  var offline = { state: 'unsupported' }, swapAsked = false, touched = false, swReg = null;
  function offlineText() { return t({ ready: 'ui.offlineReady', working: 'ui.offlineWorking', failed: 'ui.offlineFailed' }[offline.state] || 'ui.offlineNone'); }
  function setOffline(state) {
    offline.state = state;
    var el = $('offlineState');
    if (el) { el.textContent = offlineText(); el.className = 'offline-state' + (state === 'ready' ? ' ready' : ''); }
  }
  function offerUpdate(w) {
    afterUi(function () {
      if ($('updateNote')) return;
      var box = document.createElement('div');
      box.className = 'update-note'; box.id = 'updateNote'; box.setAttribute('role', 'status');
      box.innerHTML = '<span>' + esc(t('ui.updateReady')) + '</span><button type="button" class="update-btn" id="updateBtn">' + esc(t('ui.updateNow')) + '</button>';
      document.body.appendChild(box);
      /* 押した時点の待っている worker を引き直す(知らせを出したあとに、さらに新しい版が待っていることがある。無ければ何もしない) */
      on($('updateBtn'), 'click', function () {
        var cur = swReg && swReg.waiting ? swReg.waiting : null;
        if (cur) swapNow(cur);
      });
    });
  }
  /* 新しい版に入れかえる(開き直したとき・知らせのボタンを押したときだけ)。入れかわったら画面を読み直す */
  function swapNow(w) { swapAsked = true; try { w.postMessage({ type: 'skipWaiting' }); } catch (e) { swapAsked = false; } }
  function checkCache() {
    if (!window.caches || !caches.keys) { setOffline('ready'); return; }
    caches.keys().then(function (keys) {
      var has = false;
      for (var i = 0; i < keys.length; i++) if (keys[i].indexOf('fukugo-') === 0) has = true;
      setOffline(has ? 'ready' : 'failed');
    }, function () { setOffline('failed'); });
  }
  function watchInstall(reg) {
    if (reg.active && reg.active.state === 'activated') { checkCache(); return; }
    var w = reg.installing || reg.waiting || reg.active;
    if (!w) return;
    w.addEventListener('statechange', function () {
      if (w.state === 'activated') checkCache();
      else if (w.state === 'redundant') setOffline('failed');
    });
  }
  function registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) { setOffline('unsupported'); return; }
    setOffline('working');
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (swapAsked) location.reload(); });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      swReg = reg;
      watchInstall(reg);
      /* 前に準備ができていた新しい版が待っているとき。まだ何も触っていなければ、開いた直後なのでここで入れかえる。触っていたら知らせる */
      if (reg.waiting && hadController) { if (!touched) swapNow(reg.waiting); else offerUpdate(reg.waiting); }
      reg.addEventListener('updatefound', function () {
        var w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w); });
      });
    }, function () { setOffline('failed'); });
  }
  /* 端末の保存を消されにくくする(対応するブラウザだけ。最初に画面に触れたときに1度だけ) */
  function tryPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) { var p = navigator.storage.persist(); if (p && p.catch) p.catch(function () { /* 断られてもそのまま */ }); }
    } catch (e) { /* なし */ }
  }

  /* ── 画面の行き来 ── */
  var views = {};
  function parse() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h ? h.split('/') : [];
    return { name: parts[0] || 'home', args: parts.slice(1).map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } }) };
  }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  /* ── 生まれの情報を入れに行って、保存したら元の占いの入力の画面へ戻す(案1)。戻り先は #/m/ か #/c/ で始まる道だけ ── */
  function safeBack(h) { return typeof h === 'string' && /^#\/(m|c)\/[A-Za-z0-9_\/-]*$/.test(h) && h.indexOf('//') < 0 ? h : null; }
  /* いま開いている入力の画面を、「生年月日を入れる」のリンクの末尾に付ける形にする(戻り先が無い画面では空) */
  function backArg() { var b = safeBack(location.hash || ''); return b ? '/' + encodeURIComponent(b) : ''; }

  /* ── 「今回は保存しない」(案13)。保存しない結果は、端末の中の一時の場所(この画面のメモリ)にだけ置く。履歴にも残さない。結果の画面を離れると消える ── */
  var tempItems = {}, tempSeq = 0;
  function hasTemp(id) { return Object.prototype.hasOwnProperty.call(tempItems, id); }
  function addResult(entry, noSave) {
    if (!noSave) {
      try { return window.FukugoHistory.add(entry); }
      catch (e) {
        /* 空き不足などで保存できなかった: 結果は見せる(保存しない結果と同じ一時の置き場に)。保存できなかったことを知らせる */
        notice('saveFail');
        afterUi(function () { toast(t('ui.noticeSaveFail'), HOLD_MS, true); });
      }
    }
    var now = Date.now();
    tempSeq++;
    var item = { id: 'tmp-' + now.toString(36) + '-' + tempSeq, at: now, kind: entry.kind, input: entry.input || null, result: entry.result || null, temp: true };
    tempItems = {};
    tempItems[item.id] = item;
    return item;
  }
  function getItem(id) { return hasTemp(id) ? tempItems[id] : window.FukugoHistory.get(id); }
  /* 保存しないときに占いの部品へ渡す履歴: 読むだけ(最初の引きは今までどおり読むが、新しく書き残さない) */
  function readOnlyHistory() {
    var H = window.FukugoHistory;
    return { fixedDraw: H.fixedDraw, setFixedDraw: function (k, v) { return v; }, firstDraw: H.firstDraw, setFirstDraw: function (k, d) { return d; }, list: H.list, get: H.get };
  }
  var routeSeq = 0;
  var homeY = 0, wasHome = false;   // はじめの画面を離れる前の縦の位置(案3)
  function route() {
    var FA = window.FukugoApp;
    if (FA && FA.flushMemo) { try { FA.flushMemo(); } catch (e) { /* 書きかけの保存の失敗で画面の切り替えを止めない */ } }   // 書きかけのメモは、画面を切り替える前に残す(戻る操作で離れても消えない)
    var r = parse();
    var v = views[r.name] || views.home;
    if (!(r.name === 'r' && hasTemp(r.args[0]))) tempItems = {};   // 保存しない結果は、その画面を離れたら消す
    var seq = ++routeSeq;
    var main = $('main');
    var isHome = !views[r.name] || r.name === 'home';
    if (wasHome) homeY = window.pageYOffset || document.documentElement.scrollTop || 0;   // 描きかえる前に覚える(描きかえると位置が先頭に戻る)
    wasHome = isHome;
    $('backBtn').className = 'nav-btn back' + (isHome ? ' hidden' : '');
    /* 音楽の雰囲気(占いの画面と、その結果の画面は、その占いの雰囲気) */
    if (Snd) {
      if (Snd.hush) Snd.hush();   // 前の画面で遅らせて鳴らす予定だった効果音を止める
      var sid = null;
      if (r.name === 'm') sid = r.args[0];
      else if (r.name === 'r') { var it = window.FukugoHistory ? getItem(r.args[0]) : null; sid = it ? it.kind : null; }
      Snd.scene(sid);
    }
    main.innerHTML = '<p class="loading">' + esc(t('ui.loading')) + '</p>';
    Promise.resolve().then(function () { return v(main, r.args, function () { return seq === routeSeq; }); }).then(function () {
      if (seq !== routeSeq) return;
      if (isHome) langNote(main);
      frameAll(main);
      window.scrollTo(0, isHome ? homeY : 0);   // はじめの画面は、さっき見ていた位置に戻す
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
  /* ── 日本語以外の端末(案18)。画面と占いの文は日本語だけなので、使い方・プライバシーの一言・「日本語だけです」の一言を、その人の言語で出す。
     言語の文と相談先の表は core/i18n.js(I.intro・I.helpUrl)。表にない言語は英語に落ちる ── */
  function foreignLang() {
    var s = Store.settings().lang;
    if (s === 'ja') return null;   // 設定で日本語を選んだ人には出さない
    var code = s || I.detect(navigator.languages || [navigator.language]);
    return code === 'ja' ? null : code;
  }
  function introDialog(code) {
    var X = I.intro(code), shown = I.hasIntro(code) ? code : 'en';
    var ov = document.createElement('div');
    ov.className = 'guide intro';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    document.body.appendChild(ov);
    ov.innerHTML = '<div class="guide-card panel" lang="' + esc(shown) + '"><h2>' + O.headStar() + esc(X.title) + O.headStar() + '</h2>' +
      '<div class="privacy">' + O.lock() + '<p class="lead">' + esc(X.privacy) + '</p></div>' +
      '<p>' + esc(X.usage) + '</p><p class="intro-ja">' + esc(X.jaOnly) + '</p>' + introHelp(code, X) +
      '<div class="guide-btns"><button class="btn" id="gNext" type="button">' + esc(X.ok) + '</button></div></div>';
    frameAll(ov);
    on($('gNext'), 'click', function () {
      Store.setSetting('guideSeen', true);
      document.body.removeChild(ov);
    });
    var nb = $('gNext'); if (nb && nb.focus) nb.focus();
  }
  function introHelp(code, X) {
    return '<p class="intro-help">' + esc(X.help) + '</p><p class="intro-link"><a class="btn sub" href="' + esc(I.helpUrl(code, 'list')) + '" target="_blank" rel="noopener noreferrer">' + esc(X.helpLabel) + '</a></p>';
  }
  /* はじめの画面の上に、日本語だけだという一言と、相談先へのリンクを小さく置く(日本語以外の端末だけ) */
  function langNote(main) {
    var code = foreignLang();
    if (!code || !main || main.querySelector('.lang-note')) return;
    var X = I.intro(code), shown = I.hasIntro(code) ? code : 'en';
    var box = document.createElement('section');
    box.className = 'panel lang-note';
    box.setAttribute('lang', shown);
    box.innerHTML = '<p class="intro-ja">' + esc(X.jaOnly) + '</p>' + introHelp(code, X) +
      '<p class="intro-again"><button type="button" class="link-btn" id="introAgain">' + esc(X.again) + '</button></p>';
    main.insertBefore(box, main.firstChild);
    frameAll(box);
    on($('introAgain'), 'click', function () { guide(true); });
  }

  function guide(force) {
    if (!force && Store.settings().guideSeen) return;
    var fl = foreignLang();
    if (fl) { if (!document.querySelector('.guide')) introDialog(fl); return; }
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
    applyTextSize(Store.settings().textSize);
    var code = pickLang();
    return I.use(code, ['ui', 'koyomi']).then(function () {
      document.documentElement.lang = I.lang();
      document.title = t('ui.appName');
      shell();
      route();
      guide(false);
      flushUi();
    });
  }

  window.FukugoApp = {
    VERSION: VERSION, ORDER: ORDER, READY: READY, views: views,
    esc: esc, pad2: pad2, reduced: reduced, $: $, on: on, all: all, panel: panel, frameAll: frameAll, privacyNote: privacyNote, backBottom: backBottom,
    methodName: methodName, engine: engine, methods: methods, fmtDate: fmtDate, fmtDateTime: fmtDateTime, periodLabel: periodLabel,
    safeBack: safeBack, backArg: backArg, addResult: addResult, getItem: getItem, readOnlyHistory: readOnlyHistory,
    toast: toast, go: go, route: route, guide: guide, foreignLang: foreignLang, start: start,
    applyTextSize: applyTextSize, offlineText: offlineText, offlineState: function () { return offline.state; }, setOffline: setOffline
  };

  document.addEventListener('DOMContentLoaded', function () {
    Sky.mountSky($('sky'));
    window.addEventListener('hashchange', route);
    if ('scrollRestoration' in history) { try { history.scrollRestoration = 'manual'; } catch (e) { /* なし */ } }   // 戻ったときの位置は route() で決める
    var persisted = false;
    function firstTouch() {
      touched = true;
      if (!persisted) { persisted = true; tryPersist(); }
    }
    ['click', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, firstTouch, true); });
    start();
    /* オフラインで使えるように(http と https のときだけ)。更新は使っている途中では入れかえない */
    registerSW();
  });
})();
