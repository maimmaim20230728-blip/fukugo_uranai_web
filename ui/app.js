/* そよぎ式・複合占い 画面の土台(FukugoApp)
   ・画面の行き来(#/ の後ろで決める)、上の帯といちばん下、初めて開いたときの使い方、共通の小さな部品。
   ・それぞれの画面は ui/views.js(一覧・プロフィール・履歴・設定)・ui/form.js(占いの入力)・ui/result.js(結果)。
   ・入力したものは端末の中(FukugoStore・FukugoHistory)だけに置く。外へ送る処理は無い(設計書 3-2)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var I = window.FukugoI18n, Store = window.FukugoStore, Sky = window.FukugoSky, O = window.FukugoOrnaments, Snd = window.FukugoSound;
  var VERSION = '0.17.0';
  /* 一覧の順は人気の順(2026年12月 Google トレンドの日本の検索。夢占い168・タロット約150・西洋占星術約140・姓名判断71・四柱推命62・六曜37・宿曜13・血液型約11・易3) */
  var ORDER = ['dream', 'tarot', 'astrology', 'seimei', 'shichu', 'rokuyo', 'sukuyo', 'blood', 'iching'];
  /* 文がそろっている言語(日本語・英語・中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語・ポルトガル語・タイ語。0.17.0 で、決めた12言語がそろった) */
  var READY = ['ja', 'en', 'zh', 'hi', 'ru', 'bn', 'es', 'mr', 'ta', 'fr', 'pt', 'th'];
  /* 言語ごとの、占いのそろい具合。
     NO_METHOD: その言語では文が無い占い(英語・中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語は夢占いと姓名判断)。はじめの画面では押せない札にして「準備中」を添え、
       その占いを含む組み合わせは出さず、直接開いたときや履歴から開いたときは「いまは日本語だけ」の一言を出す。
     NO_QTAROT: タロットの「問いを書く」(ask)と「動物の気持ち」(animal)が使う qtarot の文が無い言語。この2つの占い方は、その言語では出さない。 */
  var NO_METHOD = { en: ['dream', 'seimei'], zh: ['dream', 'seimei'], hi: ['dream', 'seimei'], ru: ['dream', 'seimei'], bn: ['dream', 'seimei'], es: ['dream', 'seimei'], mr: ['dream', 'seimei'], ta: ['dream', 'seimei'], fr: ['dream', 'seimei'], pt: ['dream', 'seimei'], th: ['dream', 'seimei'] };
  var NO_QTAROT = { en: true, zh: true, hi: true, ru: true, bn: true, es: true, mr: true, ta: true, fr: true, pt: true, th: true };
  var QTAROT_MODES = ['ask', 'animal'];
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
  /* 詳しい文のキー: Play 版(Android アプリ。android_src/native.js が FukugoNative を置く)は「ブラウザの中」「ページを開くとき」と書かない文(privacyApp)にする */
  function privacyKey() { return window.FukugoNative && window.FukugoNative.isNative ? 'ui.privacyApp' : 'ui.privacyWeb'; }
  function privacyNote(cls) {
    return '<p class="privacy-note' + (cls ? ' ' + cls : '') + '">' + O.lock('') + '<span>' + esc(t('ui.privacyShort')) + '</span></p>';
  }

  /* 占いの名前(占いの文をまだ読んでいなくても出せるように ui の名前を使う) */
  function methodName(id) { return t('ui.m_' + id); }
  function engine(id) { return window.FukugoM && window.FukugoM[id] ? window.FukugoM[id] : null; }
  function methods() { return ORDER.filter(function (id) { return !!engine(id); }); }
  /* いまの言語で、その占い(と占い方)の文がそろっているか */
  function methodReady(id) { var l = NO_METHOD[I.lang()]; return !(l && l.indexOf(id) >= 0); }
  function modeReady(id, mode) {
    if (!methodReady(id)) return false;
    return !(id === 'tarot' && NO_QTAROT[I.lang()] && QTAROT_MODES.indexOf(mode) >= 0);
  }
  function qtarotReady() { return !NO_QTAROT[I.lang()]; }
  /* 組み合わせ: 用意した組み合わせが使う占い(と占い方)・ids(結果に残っている占いの並び)のどれかが、いまの言語に無ければ false */
  function comboReady(preset, members) {
    var C = window.FukugoCombo, P = C && C.PRESETS ? C.PRESETS[preset] : null, i, list = [];
    if (P && P.members) for (i = 0; i < P.members.length; i++) list.push({ id: P.members[i][0], mode: P.members[i][1] });
    list = list.concat(members || []);
    for (i = 0; i < list.length; i++) if (!modeReady(list[i].id, list[i].mode)) return false;
    return true;
  }
  /* 文が無い占いを直接開いたとき・履歴から開いたときの画面(結果や入力の代わりに、一言と戻る道だけ) */
  function langOnlyView(main) {
    main.innerHTML = panel('', '', '<p>' + esc(t('ui.langOnlyJa')) + '</p><p class="center"><a class="btn" href="#/">' + esc(t('ui.toHome')) + '</a> <a class="btn sub" href="#/settings">' + esc(t('ui.navSettings')) + '</a></p>');
  }

  function fmtDate(ms, tz, opt) { return I.formatDate(ms, opt || { year: 'numeric', month: 'long', day: 'numeric' }, tz); }
  function fmtDateTime(ms, tz) { return I.formatDate(ms, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }, tz); }

  /* 期間の見出し(例「2026年12月10日〜12月16日」) */
  function periodLabel(p) {
    if (!p) return '';
    var name = t('ui.period_' + p.kind);
    var a, b;
    if (p.scale === 'halfday') { a = fmtDateTime(p.start, p.tz); b = I.formatDate(p.end, { hour: 'numeric', minute: '2-digit' }, p.tz);
      /* スペイン語・ポルトガル語は「… a las 3:38 a 15:38」と重ならないように「…, de 3:38 a 15:38」と書く(0.16.0) */
      if (/^(es|pt)$/.test(I.lang())) a = a.replace(/,? (a las?|às) (?=\d)/, ', de '); }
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
  var offline = { state: 'unsupported' }, swapAsked = false, touched = false, swReg = null, started = false;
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
  /* 使っている言語の文を端末に置いてもらう(service worker に {type:'lang', code} を送る)。返事は navigator.serviceWorker の 'message' で受ける。
     言語を変えたとき(start() がもう一度呼ばれる)も、新しい言語で送り直す。画面の言語が決まる前(started まえ)と、worker がまだ動いていないときは送らない */
  function sendLang() {
    if (!started || !swReg || !swReg.active || swReg.active.state !== 'activated') return;
    var msg = { type: 'lang', code: I.lang() };
    setOffline('working');
    try { swReg.active.postMessage(msg); } catch (e) { setOffline('failed'); return; }
    if (swReg.waiting) { try { swReg.waiting.postMessage(msg); } catch (e) { /* 待っている版には届かなくてもよい */ } }
  }
  function onSwMessage(e) {
    var d = e && e.data;
    if (!d || d.type !== 'lang' || d.code !== I.lang()) return;   // 今の言語の返事だけ見る
    setOffline(d.ok ? 'ready' : 'failed');
  }
  function watchInstall(reg) {
    if (reg.active && reg.active.state === 'activated') { sendLang(); return; }
    var w = reg.installing || reg.waiting || reg.active;
    if (!w) return;
    w.addEventListener('statechange', function () {
      if (w.state === 'activated') sendLang();
      else if (w.state === 'redundant') setOffline('failed');
    });
  }
  function registerSW() {
    /* Play 版(Android アプリ。android_src/native.js が FukugoNative を置く)は全部の文を最初から端末に入れてあるので、service worker は使わない(同じものを二重に置かない) */
    if (window.FukugoNative && window.FukugoNative.isNative) { setOffline('ready'); return; }
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) { setOffline('unsupported'); return; }
    setOffline('working');
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (swapAsked) location.reload(); });
    navigator.serviceWorker.addEventListener('message', onSwMessage);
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
      if (isHome) { langNote(main); langBar(main); }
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
  /* ── 日本語・英語・中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語(READY)以外の端末(案18)。画面と占いの文は READY の言語だけなので、そのほかの言語の端末には、画面は英語で出し、
     使い方・プライバシーの一言・「いまは日本語と英語だけ」の一言を、その人の言語で出す(案内 introDialog と、はじめの画面の上の小さな箱 langNote)。
     言語の文と相談先の表は core/i18n.js(I.intro・I.helpUrl)。表にない言語は英語に落ちる。
     ・日本語(設定で選んだ人も、日本語の端末も): 何も出さない。
     ・英語(設定で選んだ人も、英語の端末も): 案内はふつうの使い方(guide)を英語で出す。小さな箱は、相談先のリンクと「案内をもう一度」だけ(langNow の一言は出さない)。
     ・READY に無い言語(ロシア語など。設定では選べないので、端末の言語のとき): 上の案内と箱を、その人の言語で。 ── */
  function foreignLang() {
    var s = Store.settings().lang;
    if (s && READY.indexOf(s) >= 0) return null;   // 設定で READY の言語を選んだ人には出さない
    var list = navigator.languages || [navigator.language], dev = null, i, c;
    for (i = 0; i < list.length && !dev; i++) {
      c = String(list[i] || '').toLowerCase().split('-')[0];
      if (I.CODES.indexOf(c) >= 0) dev = c;
    }
    if (dev && READY.indexOf(dev) >= 0) return null;   // 端末の言語が READY の言語
    return dev || 'en';   // 12言語に無い言語(表の無い言語)は、英語の案内に落ちる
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
      '<p>' + esc(X.usage) + '</p><p class="intro-ja">' + esc(X.langNow) + '</p>' + introHelp(code, X) +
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
  /* はじめの画面の上に、相談先へのリンクと「案内をもう一度」を小さく置く(日本語以外のときだけ)。
     READY に無い言語の端末(画面は英語)には、「いまは日本語・英語・中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語だけ」の一言(langNow)も、その人の言語で添える。READY の言語のときは一言を出さない */
  function langNote(main) {
    var code = foreignLang(), cur = I.lang();
    if (!code && cur === 'ja') return;
    if (!main || main.querySelector('.lang-note')) return;
    if (!code) code = cur;   // 画面の言語が READY の日本語以外(英語): 一言なし
    var X = I.intro(code), shown = I.hasIntro(code) ? code : 'en';
    var box = document.createElement('section');
    box.className = 'panel lang-note';
    box.setAttribute('lang', shown);
    box.innerHTML = (foreignLang() ? '<p class="intro-ja">' + esc(X.langNow) + '</p>' : '') + introHelp(code, X) +
      '<p class="intro-again"><button type="button" class="link-btn" id="introAgain">' + esc(X.again) + '</button></p>';
    main.insertBefore(box, main.firstChild);
    frameAll(box);
    on($('introAgain'), 'click', function () { guide(true); });
  }

  /* はじめの画面のいちばん上に、読める言語を並べる(0.10.1。ヒロさん「言語切り替えは設定の中だと日本人しかわからないので、TOPページに直接切り替えボタン置いて」)。
     設定と同じチップで、名前はそれぞれの言語で書く(どの言語の人にも自分の言葉が見つかるように)。押したら設定と同じく保存して作り直す。準備中の言語は設定のほうだけに出す */
  function langBar(main) {
    if (!main || main.querySelector('.lang-bar')) return;
    var cur = I.lang(), h = '';
    I.LANGS.forEach(function (l) {
      if (READY.indexOf(l.code) < 0) return;
      h += '<button type="button" class="chip' + (l.code === cur ? ' on' : '') + '" data-v="' + esc(l.code) + '" lang="' + esc(l.code === 'zh' ? 'zh-CN' : l.code) + '"' +
        (l.code === cur ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + esc(l.name) + '</button>';
    });
    var bar = document.createElement('nav');
    bar.className = 'lang-bar';
    bar.setAttribute('aria-label', t('ui.sLang') + (cur === 'en' ? '' : ' / Language'));
    bar.innerHTML = '<div class="chips lang-chips">' + O.globe('lang-globe') + h + '</div>';
    main.insertBefore(bar, main.firstChild);
    on(bar, 'click', function (e) {
      var c = e.target; while (c && c !== bar && !(c.classList && c.classList.contains('chip'))) c = c.parentNode;
      if (!c || c === bar) return;
      var v = c.getAttribute('data-v');
      if (v === I.lang()) return;
      Store.setSetting('lang', v);
      homeY = 0;
      start();
    });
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
      if (n === 2) body = '<div class="privacy">' + O.lock() + '<p class="lead">' + esc(t('ui.privacyShort')) + '</p><p>' + esc(t(privacyKey())) + '</p></div>';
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
  /* 設定で選んだ言語が READY ならそれ。設定が無ければ、端末の言語が日本語なら日本語・READY にあればその言語・どちらでもなければ英語(日本語ではなく英語に落とす) */
  function pickLang() {
    var s = Store.settings().lang;
    if (s && READY.indexOf(s) >= 0) return s;
    var code = I.detect(navigator.languages || [navigator.language]);
    return READY.indexOf(code) >= 0 ? code : 'en';
  }
  function start() {
    if (Snd) Snd.configure(Store.settings());
    applyTextSize(Store.settings().textSize);
    var code = pickLang();
    return I.use(code, ['ui', 'koyomi']).then(function () {
      /* 中国語は zh-CN と書く(端末がこの印で簡体字の字形のフォントを選ぶ。CSS は :lang(zh) で当てる) */
      document.documentElement.lang = I.lang() === 'zh' ? 'zh-CN' : I.lang() === 'pt' ? 'pt-BR' : I.lang();
      document.title = t('ui.appName');
      shell();
      route();
      guide(false);
      flushUi();
      started = true;
      sendLang();   // 言語を変えたときも、新しい言語の文を端末に置いてもらう
    });
  }

  window.FukugoApp = {
    VERSION: VERSION, ORDER: ORDER, READY: READY, views: views,
    esc: esc, pad2: pad2, reduced: reduced, $: $, on: on, all: all, panel: panel, frameAll: frameAll, privacyNote: privacyNote, privacyKey: privacyKey, backBottom: backBottom,
    methodName: methodName, engine: engine, methods: methods, methodReady: methodReady, modeReady: modeReady, qtarotReady: qtarotReady, comboReady: comboReady, langOnlyView: langOnlyView, fmtDate: fmtDate, fmtDateTime: fmtDateTime, periodLabel: periodLabel,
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
