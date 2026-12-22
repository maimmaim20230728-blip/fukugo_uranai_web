/* そよぎ式・複合占い 画面(はじめ・プロフィール・履歴・設定・このアプリについて)
   ・入力したものは端末の中(FukugoStore・FukugoProfile・FukugoHistory)だけに置く(設計書 3-2)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, Store = window.FukugoStore, H = window.FukugoHistory, Prof = window.FukugoProfile;
  var Period = window.FukugoPeriod, Files = window.FukugoFiles, Place = window.FukugoPlace, Astro = window.FukugoAstro, K = window.FukugoKoyomi;
  var Sky = window.FukugoSky, O = window.FukugoOrnaments, Snd = window.FukugoSound;
  var t = I.t, esc = A.esc, $ = A.$, on = A.on, panel = A.panel;
  var DAY = 86400000;

  /* ── はじめの画面 ── */
  A.views.home = function (main) {
    var now = Date.now();
    var ph = Astro.moonPhase(now);
    var tz = Period.defaultTz();
    var p = Period.parts(now, tz);
    var lunar = K.toLunar(p.y, p.m, p.d, 540), ry = K.rokuyo(p.y, p.m, p.d, 540);
    var nm = Astro.newMoons(now - 31 * DAY, now);
    var age = nm.length ? (now - nm[nm.length - 1]) / DAY : 0;
    var today = '<div class="today">' +
      '<span>' + esc(A.fmtDate(now, tz, { month: 'long', day: 'numeric', weekday: 'short' })) + '</span>' +
      '<span>' + esc(t(lunar.leap ? 'ui.lunarDateLeap' : 'ui.lunarDate', { m: lunar.month, d: lunar.day })) + '</span>' +
      '<span>' + esc(t('koyomi.rokuyo' + ry.index)) + '</span>' +
      '<span>' + esc(t('ui.moonAgeDays', { n: I.formatNumber(age, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) })) + '</span></div>';
    var grid = '<div class="emblems">';
    A.methods().forEach(function (id) {
      /* いまの言語に文が無い占いは、押せない札(リンクにしない)。名前のあとに「準備中」を添える */
      if (!A.methodReady(id)) {
        grid += '<span class="emblem emblem-off" role="link" aria-disabled="true"><span class="emblem-in">' + O.emblem(id) + '<span class="em-name">' + esc(A.methodName(id)) + ' ' + esc(t('ui.notReady')) + '</span>' +
          '<span class="em-about">' + esc(t('ui.mAbout_' + id)) + '</span></span></span>';
        return;
      }
      grid += '<a class="emblem" href="#/m/' + id + '"><span class="emblem-in">' + O.emblem(id) + '<span class="em-name">' + esc(A.methodName(id)) + '</span>' +
        '<span class="em-about">' + esc(t('ui.mAbout_' + id)) + '</span></span></a>';
    });
    grid += '</div>';
    if (!A.methods().length) grid = '<p class="note center">' + esc(t('ui.noMethods')) + '</p>';
    /* 組み合わせて占う(第2段)。「自分で選ぶ」を先頭に、用意した組み合わせを並べる */
    var combos = '';
    if (window.FukugoCombo && A.methods().length) {
      combos = '<p class="note center">' + esc(t('ui.comboLead')) + '</p><div class="combos">';
      window.FukugoCombo.ORDER.forEach(function (c) {
        if (!A.comboReady(c, [])) return;   // いまの言語に無い占いを含む組み合わせは出さない
        combos += '<a class="combo-link' + (c === 'custom' ? ' combo-main' : '') + '" href="#/c/' + c + '">' + (c === 'custom' ? O.emblem('combo') : '') +
          '<span class="cl-name">' + esc(t('ui.c_' + c)) + '</span><span class="cl-about">' + esc(t('ui.cAbout_' + c)) + '</span></a>';
      });
      combos += '</div>';
    }
    var profs = Prof.list();
    var pbody;
    if (!profs.length) {
      pbody = '<p>' + esc(t('ui.profileEmpty')) + '</p><a class="btn" href="#/profile/new">' + esc(t('ui.profileAddFirst')) + '</a>';
    } else {
      /* 生まれの情報は、ぱっと見では見えないようにする。名前ごと全部を1つの箱に入れて隠し、「生まれの情報を見る」1つで全員ぶんをいっぺんに開け閉めする(0.5.6・ヒロさん「名前ごと隠す」)。開き直すとまた隠れる */
      pbody = '<p class="pl-peek-row"><button type="button" class="btn sub pl-peek" id="plPeek" aria-expanded="false" aria-controls="plBox">' + esc(t('ui.birthShow')) + '</button></p>' +
        '<div id="plBox" class="hidden"><ul class="plist">';
      profs.forEach(function (x) {
        pbody += '<li><a href="#/profile/' + esc(x.id) + '"><span class="pl-name">' + esc(x.label || t('ui.profileNoName')) + '</span>' +
          '<span class="pl-sub">' + esc(birthLine(x)) + '</span></a></li>';
      });
      pbody += '</ul></div><a class="btn sub" href="#/profile/new">' + esc(t('ui.profileAdd')) + '</a>';
    }
    main.innerHTML =
      '<header class="hero">' + Sky.moonSvg(ph.angle, 120, 'hm') +
      '<h1 class="app-name">' + esc(t('ui.appName')) + '</h1>' +
      '<p class="app-sub">' + esc(t('ui.appTagline')) + '</p>' + today + '</header>' +
      O.divider('d1') +
      (combos ? panel('combos', t('ui.comboHeading'), combos) : '') +
      panel('methods', t('ui.methodsHeading'), grid) +
      panel('profiles', t('ui.profilesHeading'), pbody + A.privacyNote()) +
      '<p class="center"><button class="link-btn" id="guideBtn" type="button">' + esc(t('ui.guideAgain')) + '</button></p>';
    on($('guideBtn'), 'click', function () { A.guide(true); });
    if ($('plPeek')) on($('plPeek'), 'click', function () { peek($('plPeek'), $('plBox')); });
  };

  /* 押すと見える・もう一度押すと隠れる(生まれの情報) */
  function peek(btn, box) {
    var show = box.classList.contains('hidden');
    box.classList.toggle('hidden', !show);
    btn.setAttribute('aria-expanded', show ? 'true' : 'false');
    btn.textContent = t(show ? 'ui.birthHide' : 'ui.birthShow');
  }

  function birthLine(x) {
    var b = x.birth;
    var s = t('ui.ymd', { y: b.y, m: b.m, d: b.d });
    if (b.timeKnown) s += ' ' + A.pad2(b.h) + ':' + A.pad2(b.mi);
    if (b.placeLabel) s += '  ' + b.placeLabel;
    return s;
  }
  A.birthLine = birthLine;

  /* ── プロフィールを入れる画面 ── */
  var citiesReady = null;
  function loadCities() {
    if (!citiesReady) citiesReady = Files.json('data/cities.json').then(function (d) { Place.loadPlaces(d); return true; });
    return citiesReady;
  }
  A.views.profile = function (main, args) {
    var id = args[0];
    /* 占いの入力の画面から来たときは、保存したあとそこへ戻す(案1)。戻り先は #/m/ か #/c/ で始まる道だけ */
    var back = A.safeBack(args[1]);
    var p = id && id !== 'new' ? Prof.get(id) : null;
    var isNew = !p;
    if (!p) p = { label: Prof.list().length ? '' : t('ui.profileSelfDefault'), birth: { y: '', m: '', d: '', h: '', mi: '', timeKnown: true, tz: Period.defaultTz() }, name: { sei: '', mei: '' }, blood: null, bloodGeno: null, daiunDir: null };
    var b = p.birth, n = p.name || {};
    function num(idf, v, ph, max, cls) { return '<input class="in num' + (cls ? ' ' + cls : '') + '" id="' + idf + '" type="number" inputmode="numeric" min="0" max="' + max + '" placeholder="' + esc(ph) + '" value="' + esc(v === null || v === undefined ? '' : v) + '">'; }
    function txt(idf, v, ph, max) { return '<input class="in" id="' + idf + '" type="text" maxlength="' + max + '" placeholder="' + esc(ph) + '" value="' + esc(v || '') + '" autocomplete="off">'; }
    function chips(name, opts, cur) {
      var s = '<div class="chips" id="' + name + '">';
      opts.forEach(function (o) { s += '<button type="button" class="chip' + (o.v === cur ? ' on' : '') + '" data-v="' + esc(o.v === null ? '' : o.v) + '">' + esc(o.label) + '</button>'; });
      return s + '</div>';
    }
    var body =
      '<div class="field"><label for="fLabel">' + esc(t('ui.fLabel')) + '</label>' + txt('fLabel', p.label, t('ui.fLabelPh'), 20) + '</div>' +
      /* 保存した人の生まれの情報(生年月日・時刻・場所)は、最初は隠す(0.5.0)。新しく入れるときは、はじめから出す */
      (isNew ? '' : '<p class="birth-peek"><button type="button" class="btn sub" id="birthPeek" aria-expanded="false" aria-controls="birthBox">' + esc(t('ui.birthShow')) + '</button></p>') +
      '<div id="birthBox"' + (isNew ? '' : ' class="hidden"') + '>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.fBirth')) + '</span><div class="inline">' +
        num('fY', b.y === '' || b.y == null ? '' : I.yearOut(b.y), t('ui.phYear'), I.yearOut(2100), 'w-y') + '<span class="unit">' + esc(t('ui.unitY')) + '</span>' +
        num('fM', b.m, t('ui.phMonth'), 12, 'w-2') + '<span class="unit">' + esc(t('ui.unitM')) + '</span>' +
        num('fD', b.d, t('ui.phDay'), 31, 'w-2') + '<span class="unit">' + esc(t('ui.unitD')) + '</span></div></div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.fTime')) + '</span><div class="inline" id="timeRow">' +
        num('fH', b.timeKnown ? b.h : '', t('ui.phHour'), 23, 'w-2') + '<span class="unit">' + esc(t('ui.unitH')) + '</span>' +
        num('fMi', b.timeKnown ? b.mi : '', t('ui.phMin'), 59, 'w-2') + '<span class="unit">' + esc(t('ui.unitMi')) + '</span></div>' +
        '<label class="check"><input type="checkbox" id="fNoTime"' + (b.timeKnown ? '' : ' checked') + '> ' + esc(t('ui.fNoTime')) + '</label>' +
        '<p class="note">' + esc(t('ui.fTimeNote')) + '</p></div>' +
      '<div class="field"><label for="fPlace">' + esc(t('ui.fPlace')) + '</label>' + txt('fPlace', '', t('ui.fPlacePh'), 40) +
        '<div class="place-now" id="placeNow">' + esc(b.placeLabel ? b.placeLabel : t('ui.placeNone')) + '</div>' +
        '<ul class="place-list" id="placeList"></ul>' +
        '<details class="manual"><summary>' + esc(t('ui.fManual')) + '</summary><div class="inline">' +
          '<input class="in num w-ll" id="fLat" type="number" step="0.0001" min="-90" max="90" placeholder="' + esc(t('ui.phLat')) + '" value="' + esc(b.lat == null ? '' : b.lat) + '">' +
          '<input class="in num w-ll" id="fLon" type="number" step="0.0001" min="-180" max="180" placeholder="' + esc(t('ui.phLon')) + '" value="' + esc(b.lon == null ? '' : b.lon) + '"></div>' +
          '<label for="fTz">' + esc(t('ui.fTz')) + '</label><input class="in" id="fTz" type="text" maxlength="40" value="' + esc(b.tz || '') + '" autocomplete="off" spellcheck="false">' +
          '<p class="note">' + esc(t('ui.fManualNote')) + '</p></details></div>' +
      '</div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.fName')) + '</span><div class="inline">' +
        txt('fSei', n.sei, t('ui.phSei'), 10) + txt('fMei', n.mei, t('ui.phMei'), 10) + '</div>' +
        '<p class="note">' + esc(t('ui.fNameNote')) + '</p></div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.fBlood')) + '</span>' +
        chips('fBlood', [{ v: 'A', label: 'A' }, { v: 'B', label: 'B' }, { v: 'O', label: 'O' }, { v: 'AB', label: 'AB' }, { v: null, label: t('ui.unknown') }], p.blood) + '</div>' +
      /* 血液型の遺伝子型と大運の向きは、はじめは折りたたむ(案5)。すでに入っている人は開いた状態 */
      '<details class="manual more-opt" id="moreBox"' + (p.bloodGeno || p.daiunDir ? ' open' : '') + '><summary>' + esc(t('ui.fMore')) + '</summary>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.fBloodGeno')) + '</span>' +
        chips('fGeno', [{ v: 'AA', label: 'AA' }, { v: 'AO', label: 'AO' }, { v: 'BB', label: 'BB' }, { v: 'BO', label: 'BO' }, { v: null, label: t('ui.unknown') }], p.bloodGeno || null) +
        '<p class="note">' + esc(t('ui.fBloodGenoNote')) + '</p></div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.fDaiun')) + '</span>' +
        chips('fDaiun', [{ v: 'm', label: t('ui.daiunM') }, { v: 'f', label: t('ui.daiunF') }, { v: null, label: t('ui.daiunNone') }], p.daiunDir) +
        '<p class="note">' + esc(t('ui.fDaiunNote')) + '</p></div></details>' +
      A.privacyNote() +
      '<p class="form-err" id="fErr" role="alert"></p>' +
      '<button class="btn" id="saveBtn" type="button">' + esc(t('ui.save')) + '</button>' +
      (isNew ? '' : '<button class="link-btn danger" id="delBtn" type="button">' + esc(t('ui.profileDelete')) + '</button>');
    main.innerHTML = panel('profileForm', t(isNew ? 'ui.profileNewHeading' : 'ui.profileEditHeading'), body);

    if (!isNew) on($('birthPeek'), 'click', function () { peek($('birthPeek'), $('birthBox')); });
    var place = { placeId: b.placeId || null, placeLabel: b.placeLabel || '', lat: b.lat == null ? null : b.lat, lon: b.lon == null ? null : b.lon, tz: b.tz };
    function chipVal(idf) { var c = $(idf).querySelector('.chip.on'); if (!c) return null; var v = c.getAttribute('data-v'); return v === '' ? null : v; }
    A.all(main, '.chips').forEach(function (box) {
      on(box, 'click', function (e) {
        var c = e.target; if (!c || !c.classList || !c.classList.contains('chip')) return;
        A.all(box, '.chip').forEach(function (x) { x.classList.remove('on'); });
        c.classList.add('on');
      });
    });
    function syncTime() { var off = $('fNoTime').checked; $('timeRow').className = 'inline' + (off ? ' off' : ''); $('fH').disabled = off; $('fMi').disabled = off; }
    on($('fNoTime'), 'change', syncTime); syncTime();
    var timer = null;
    on($('fPlace'), 'input', function () {
      clearTimeout(timer);
      var q = $('fPlace').value;
      timer = setTimeout(function () {
        if (!q.trim()) { $('placeList').innerHTML = ''; return; }
        $('placeList').innerHTML = '<li class="note">' + esc(t('ui.loading')) + '</li>';
        loadCities().then(function () {
          var rs = Place.searchPlaces(q, I.lang(), 8);
          if (!rs.length) { $('placeList').innerHTML = '<li class="note">' + esc(t('ui.placeNotFound')) + '</li>'; return; }
          $('placeList').innerHTML = rs.map(function (r, i) {
            return '<li><button type="button" class="place-pick" data-i="' + i + '">' + esc(r.label) + '<small>' + esc([r.region, r.country].filter(function (x) { return x; }).join(', ')) + '</small></button></li>';
          }).join('');
          A.all($('placeList'), '.place-pick').forEach(function (btn) {
            on(btn, 'click', function () {
              var r = rs[+btn.getAttribute('data-i')];
              place = { placeId: r.id, placeLabel: r.label, lat: r.lat, lon: r.lon, tz: r.tz };
              $('placeNow').textContent = r.label;
              $('fLat').value = r.lat; $('fLon').value = r.lon; $('fTz').value = r.tz;
              $('placeList').innerHTML = ''; $('fPlace').value = '';
            });
          });
        }, function () { $('placeList').innerHTML = '<li class="note">' + esc(t('ui.placeLoadError')) + '</li>'; });
      }, 220);
    });
    /* 入れ間違いの欄を赤い枠で示して、その欄まで画面を動かす(案5) */
    var BAD_IDS = ['fY', 'fM', 'fD', 'fH', 'fMi', 'fGeno', 'fLat', 'fLon', 'fTz'];
    function clearBad() {
      BAD_IDS.forEach(function (i) { var e = $(i); if (e) { e.classList.remove('bad'); e.removeAttribute('aria-invalid'); } });
      $('fErr').textContent = '';
    }
    function openManual() { var d = main.querySelector('.manual:not(.more-opt)'); if (d) d.setAttribute('open', ''); }
    /* 保存済みの人の「生まれの情報」の箱が閉じているときは開く(隠すボタンの表示もそろえる) */
    function openBirth() { if (!isNew && $('birthBox') && $('birthBox').classList.contains('hidden')) peek($('birthPeek'), $('birthBox')); }
    function toField(el) {
      if (!el) return;
      if (el.tagName === 'INPUT' && el.focus) { try { el.focus(); } catch (e) { /* なし */ } }
      if (el.scrollIntoView) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { el.scrollIntoView(); } }
    }
    function showBad(ids, msg) {
      $('fErr').textContent = msg;
      var first = null;
      if (ids.some(function (i) { return i && /^f(Y|M|D|H|Mi|Lat|Lon|Tz)$/.test(i); })) openBirth();   // 隠れていた生まれの情報を開く(場所・時間帯の欄も外側の箱の中)
      if (ids.some(function (i) { return i && /^f(Lat|Lon|Tz)$/.test(i); })) openManual();   // 折りたたんだ「緯度・経度・時間帯」も開く
      ids.forEach(function (i) {
        var e = i ? $(i) : null;
        if (!e) return;
        e.classList.add('bad');
        if (e.tagName === 'INPUT') e.setAttribute('aria-invalid', 'true');
        if (!first) first = e;
      });
      if (first && first.id === 'fGeno') $('moreBox').setAttribute('open', '');   // 折りたたんだ中の欄は開く
      toField(first);
    }
    ['fY', 'fM', 'fD', 'fH', 'fMi', 'fLat', 'fLon', 'fTz'].forEach(function (i) { on($(i), 'input', function () { $(i).classList.remove('bad'); $(i).removeAttribute('aria-invalid'); }); });
    A.all($('fGeno'), '.chip').forEach(function (c) { on(c, 'click', function () { $('fGeno').classList.remove('bad'); }); });
    on($('saveBtn'), 'click', function () {
      var noTime = $('fNoTime').checked;
      var lat = $('fLat').value === '' ? null : +$('fLat').value, lon = $('fLon').value === '' ? null : +$('fLon').value;
      var tz = ($('fTz').value || '').trim() || place.tz || Period.defaultTz();
      var manualChanged = lat !== place.lat || lon !== place.lon || tz !== place.tz;
      var np = {
        id: p.id, label: ($('fLabel').value || '').trim(),
        birth: { y: +I.yearIn($('fY').value), m: +$('fM').value, d: +$('fD').value, timeKnown: !noTime, h: noTime ? null : +$('fH').value, mi: noTime ? null : +$('fMi').value,
          placeId: manualChanged ? null : place.placeId, placeLabel: manualChanged ? (lat != null && lon != null ? t('ui.placeManual', { a: lat, b: lon }) : '') : place.placeLabel,
          lat: lat, lon: lon, tz: tz },
        name: { sei: $('fSei').value.trim(), mei: $('fMei').value.trim() },
        blood: chipVal('fBlood'), bloodGeno: chipVal('fGeno'), daiunDir: chipVal('fDaiun')
      };
      // 遺伝子型だけ選んだときは、その表に出る型にする。型と合わないときは止める
      if (np.bloodGeno && !np.blood) np.blood = np.bloodGeno.charAt(0);
      clearBad();
      if (np.bloodGeno && np.bloodGeno.charAt(0) !== np.blood) { showBad(['fGeno'], t('ui.errGeno')); return; }
      if (!noTime && ($('fH').value === '' || $('fMi').value === '')) { showBad([$('fH').value === '' ? 'fH' : null, $('fMi').value === '' ? 'fMi' : null], t('ui.errTime')); return; }
      try { Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch (e) { showBad(['fTz'], t('ui.errTz')); return; }
      var bad = Prof.check(np);
      if (bad.length) {
        var ymd = bad.filter(function (x) { return x === 'y' || x === 'm' || x === 'd'; }), hm = bad.filter(function (x) { return x === 'h' || x === 'mi'; });
        var ids = ymd.concat(hm).map(function (x) { return { y: 'fY', m: 'fM', d: 'fD', h: 'fH', mi: 'fMi' }[x]; });
        if (ids.length) {
          var msg = ymd.length === 1 ? t({ y: 'ui.errBirthY', m: 'ui.errBirthM', d: 'ui.errBirthD' }[ymd[0]]) : (ymd.length ? t('ui.errBirth') : t('ui.errTime'));
          showBad(ids, msg);
          return;
        }
        var geo = [];
        if (bad.indexOf('lat') >= 0) geo.push('fLat');
        if (bad.indexOf('lon') >= 0) geo.push('fLon');
        if (bad.indexOf('tz') >= 0) geo.push('fTz');
        if (geo.length) showBad(geo, t('ui.errBirth')); else $('fErr').textContent = t('ui.errBirth');
        return;
      }
      Prof.save(np);
      A.toast(t('ui.saved'));
      A.go(back || '#/');
    });
    on($('delBtn'), 'click', function () {
      var btn = $('delBtn');
      if (!btn.getAttribute('data-sure')) { btn.setAttribute('data-sure', '1'); btn.textContent = t('ui.profileDeleteSure'); return; }
      Prof.remove(p.id);
      A.toast(t('ui.deleted'));
      A.go('#/');
    });
  };

  /* ── 履歴 ──
     ・上に「すべて」と、履歴にある占いごとの切り替え(0.5.8)。
     ・各行に、問い(はじめの20字ほど)か総合点、ひとことメモの頭、期間が過ぎたものには「振り返る」の印を小さく添える。 */
  var histFilter = 'all';
  function clip(s, n) {
    var a = Array.from ? Array.from(String(s)) : String(s).split('');
    return a.length > n ? a.slice(0, n).join('') + '…' : a.join('');
  }
  function kindName(kind) { return kind === 'combo' ? t('ui.m_combo') : A.methodName(kind); }
  A.views.history = function (main) {
    histFilter = 'all';   // 開き直したときは、いつも「すべて」から
    function draw() {
      var all = H.list(), now = Date.now(), tz = Period.defaultTz();
      var kinds = [], seen = {};
      all.forEach(function (x) { if (!seen[x.kind]) { seen[x.kind] = true; kinds.push(x.kind); } });
      if (histFilter !== 'all' && !seen[histFilter]) histFilter = 'all';
      var list = histFilter === 'all' ? all : all.filter(function (x) { return x.kind === histFilter; });
      var body = A.privacyNote('top');
      if (!all.length) body += '<p class="center note">' + esc(t('ui.historyEmpty')) + '</p>';
      else {
        body += '<p class="center"><a class="btn sub" href="#/review">' + esc(t('ui.reviewOpen')) + '</a></p>';
        if (kinds.length > 1) {
          body += '<div class="chips h-filter" role="group" aria-label="' + esc(t('ui.filterLabel')) + '">' +
            '<button type="button" class="chip' + (histFilter === 'all' ? ' on' : '') + '" data-k="all" aria-pressed="' + (histFilter === 'all' ? 'true' : 'false') + '">' + esc(t('ui.filterAll')) + '</button>';
          kinds.forEach(function (k) {
            body += '<button type="button" class="chip' + (histFilter === k ? ' on' : '') + '" data-k="' + esc(k) + '" aria-pressed="' + (histFilter === k ? 'true' : 'false') + '">' + esc(kindName(k)) + '</button>';
          });
          body += '</div>';
        }
        body += '<ul class="hlist">';
        list.forEach(function (x) {
          var r = x.result || {};
          var who = r.input && r.input.profile ? (r.input.profile.label || '') : '';
          var hname = x.kind === 'combo' ? t('ui.m_combo') + '  ' + t('ui.c_' + (r.mode || 'custom')) : A.methodName(x.kind);
          var q = H.questionText(x), sc = H.scoreOf(x), memo = H.memoOf(x), rv = H.reviewOf(x);
          var due = H.reviewDue(x, now);
          var small = q ? '<span class="h-small h-q">' + esc(t('ui.hQuestion', { q: clip(q, 20) })) + '</span>' : (sc != null ? '<span class="h-small h-sc">' + esc(t('ui.hScore', { n: I.formatNumber(sc) })) + '</span>' : '');
          var mark = '';
          if (rv && rv.v !== 'unknown') mark = '<span class="h-rv done">' + esc(t('ui.rvDone', { v: t('ui.rv' + rv.v.charAt(0).toUpperCase() + rv.v.slice(1)) })) + '</span>';
          else if (due) mark = '<span class="h-rv due">' + esc(t(rv ? 'ui.rvAgain' : 'ui.rvMark')) + '</span>';
          body += '<li><a href="#/r/' + esc(x.id) + (due ? '/rv' : '') + '"><span class="h-emb">' + O.emblem(x.kind) + '</span><span class="h-txt"><span class="h-name">' + esc(hname) + (who ? '  ' + esc(who) : '') + '</span>' +
            '<span class="h-sub">' + esc(A.fmtDateTime(x.at, tz)) + (r.period ? '  ' + esc(t('ui.period_' + r.period.kind)) : '') + '</span>' + small +
            (memo ? '<span class="h-small h-memo">' + esc(t('ui.hMemo', { m: clip(memo.replace(/\s+/g, ' '), 20) })) + '</span>' : '') + mark + '</span></a>' +
            '<button type="button" class="h-del" data-id="' + esc(x.id) + '" aria-label="' + esc(t('ui.deleteOne')) + '">×</button></li>';
        });
        body += '</ul>';
      }
      main.innerHTML = panel('history', t('ui.historyHeading'), body);
      A.frameAll(main);
      A.all(main, '.h-filter .chip').forEach(function (b) {
        on(b, 'click', function () { histFilter = b.getAttribute('data-k'); draw(); });
      });
      A.all(main, '.h-del').forEach(function (b) {
        on(b, 'click', function () {
          if (!b.getAttribute('data-sure')) { b.setAttribute('data-sure', '1'); b.textContent = t('ui.deleteOneSure'); b.className = 'h-del sure'; return; }
          H.remove(b.getAttribute('data-id'));
          draw();
        });
      });
    }
    draw();
  };

  /* ── 設定 ── */
  A.views.settings = function (main) {
    var s = Store.settings();
    function opts(key, list) {
      var h = '<div class="chips" data-key="' + key + '">';
      list.forEach(function (o) { h += '<button type="button" class="chip' + (s[key] === o.v ? ' on' : '') + '" data-v="' + esc(JSON.stringify(o.v)) + '"' + (o.off ? ' disabled' : '') + '>' + esc(o.label) + '</button>'; });
      return h + '</div>';
    }
    /* 音量のつまみ(0〜100・5ずつ) */
    function vol(key, idf, label) {
      var v = s[key], pct = t('ui.volPct', { n: v });
      return '<div class="field vol"><label for="' + idf + '">' + esc(label) + '</label><div class="vol-row">' +
        '<input class="vol-in" id="' + idf + '" type="range" min="0" max="100" step="5" value="' + esc(v) + '" data-key="' + key + '" aria-valuetext="' + esc(pct) + '">' +
        '<output class="vol-v" id="' + idf + 'V" for="' + idf + '">' + esc(pct) + '</output></div></div>';
    }
    var langs = I.LANGS.map(function (l) { var ready = A.READY.indexOf(l.code) >= 0; return { v: l.code, label: l.name + (ready ? '' : ' ' + t('ui.notReady')), off: !ready }; });
    var curLang = s.lang || I.lang();
    s.lang = curLang;
    var body =
      '<div class="field"><span class="flabel">' + esc(t('ui.sLang')) + '</span>' + opts('lang', langs) + '<p class="note">' + esc(t('ui.sLangNote')) + '</p></div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sLength')) + '</span>' + opts('length', [{ v: 'brief', label: t('ui.lenBrief') }, { v: 'points', label: t('ui.lenPoints') }, { v: 'full', label: t('ui.lenFull') }]) + '</div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sTextSize')) + '</span>' + opts('textSize', [{ v: 'normal', label: t('ui.textNormal') }, { v: 'large', label: t('ui.textLarge') }, { v: 'xlarge', label: t('ui.textXLarge') }]) + '</div>' +
      '<h3 class="sub-h">' + esc(t('ui.sSound')) + '</h3>' +
      vol('musicVol', 'sMusicVol', t('ui.sMusic')) + vol('sfxVol', 'sSfxVol', t('ui.sSfx')) + '<p class="note">' + esc(t('ui.sSoundNote')) + '</p>' +
      '<h3 class="sub-h">' + esc(t('ui.m_tarot')) + '</h3>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sReversed')) + '</span>' + opts('tarotReversed', [{ v: true, label: t('ui.use') }, { v: false, label: t('ui.notUse') }]) + '</div>' +
      '<h3 class="sub-h">' + esc(t('ui.m_astrology')) + '</h3>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sHouses')) + '</span>' + opts('houses', [{ v: 'placidus', label: t('ui.housesPlacidus') }, { v: 'whole', label: t('ui.housesWhole') }]) + '</div>' +
      '<h3 class="sub-h">' + esc(t('ui.m_shichu')) + '</h3>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sZi')) + '</span>' + opts('ziMode', [{ v: 'switch23', label: t('ui.zi23') }, { v: 'midnight', label: t('ui.zi0') }]) + '<p class="note">' + esc(t('ui.sZiNote')) + '</p></div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sSolar')) + '</span>' + opts('solarTime', [{ v: false, label: t('ui.notUse') }, { v: true, label: t('ui.use') }]) + '<p class="note">' + esc(t('ui.sSolarNote')) + '</p></div>' +
      '<h3 class="sub-h">' + esc(t('ui.m_seimei')) + '</h3>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sKyuji')) + '</span>' + opts('kyuji', [{ v: false, label: t('ui.kyujiNew') }, { v: true, label: t('ui.kyujiOld') }]) + '</div>';
    var data = '<div class="privacy">' + O.lock() + '<p class="lead">' + esc(t('ui.privacyShort')) + '</p><p>' + esc(t(A.privacyKey())) + '</p></div>' +
      '<div class="field"><span class="flabel">' + esc(t('ui.sOffline')) + '</span><p class="offline-state' + (A.offlineState() === 'ready' ? ' ready' : '') + '" id="offlineState" role="status">' + esc(A.offlineText()) + '</p></div>' +
      (A.backupHtml ? A.backupHtml() : '') +
      '<button class="btn danger" id="clearBtn" type="button">' + esc(t('ui.clearAll')) + '</button><p class="note center" id="clearNote">' + esc(t('ui.clearAllNote')) + '</p>';
    main.innerHTML = panel('settings', t('ui.settingsHeading'), body) +
      panel('data', t('ui.dataHeading'), data) +
      '<p class="center"><button class="link-btn" id="guideBtn" type="button">' + esc(t('ui.guideAgain')) + '</button></p>';
    if (A.backupMount) A.backupMount(main);
    A.all(main, '.chips[data-key]').forEach(function (box) {
      on(box, 'click', function (e) {
        var c = e.target; if (!c || !c.classList || !c.classList.contains('chip') || c.disabled) return;
        var key = box.getAttribute('data-key'), v = JSON.parse(c.getAttribute('data-v'));
        Store.setSetting(key, v);
        A.all(box, '.chip').forEach(function (x) { x.classList.remove('on'); });
        c.classList.add('on');
        if (key === 'textSize') A.applyTextSize(v);
        if (key === 'lang' && v !== I.lang()) A.start();
        else A.toast(t('ui.saved'));
      });
    });
    /* 動かしている間は音だけ変え、指を離したら保存する。効果音は新しい大きさで一つ鳴らす */
    A.all(main, '.vol-in').forEach(function (el) {
      var key = el.getAttribute('data-key'), kind = key === 'musicVol' ? 'music' : 'sfx';
      function show() { var pct = t('ui.volPct', { n: el.value }); $(el.id + 'V').textContent = pct; el.setAttribute('aria-valuetext', pct); }
      on(el, 'input', function () { show(); if (Snd) Snd.setVolume(kind, +el.value, false); });   // 動かしている途中は大きさだけ(音楽を鳴らし始めるのは指を離したとき)
      on(el, 'change', function () {
        show();
        Store.setSetting(key, +el.value);
        if (Snd) { Snd.setVolume(kind, +el.value); if (kind === 'sfx') Snd.play('select'); }
      });
    });
    on($('guideBtn'), 'click', function () { A.guide(true); });
    on($('clearBtn'), 'click', function () {
      var btn = $('clearBtn');
      if (!btn.getAttribute('data-sure')) { btn.setAttribute('data-sure', '1'); btn.textContent = t('ui.clearAllSure'); $('clearNote').textContent = t('ui.clearAllSureNote'); return; }
      Store.clearAll();
      H.clear();
      A.toast(t('ui.cleared'));
      A.start();
      A.go('#/');
    });
  };

  /* ── このアプリについて(データのこと・使っているもの) ── */
  A.views.about = function (main) {
    var c = '';
    for (var i = 1; i <= 20; i++) if (I.exists('ui.credit' + i)) c += '<li>' + esc(t('ui.credit' + i)) + '</li>';
    /* 許諾の全文(英語の原文のまま。開いたときだけ読む) */
    var L = window.FukugoLicenses || [], lic = '';
    for (var j = 0; j < L.length; j++) lic += '<h3 class="lic-name">' + esc(L[j].name) + '</h3><pre class="lic-text" lang="en">' + esc(L[j].text) + '</pre>';
    if (lic) lic = '<details class="licenses"><summary>' + esc(t('ui.licensesSummary')) + '</summary>' + lic + '</details>';
    main.innerHTML =
      panel('privacy', t('ui.privacyHeading'), '<div class="privacy">' + O.lock() + '<p class="lead">' + esc(t('ui.privacyShort')) + '</p><p>' + esc(t(A.privacyKey())) + '</p></div>') +
      panel('credits', t('ui.creditsHeading'), '<ul class="credits">' + c + '</ul>' + lic) +
      panel('enjoy', t('ui.enjoyHeading'), '<p>' + esc(t('ui.enjoyBody')) + '</p>');
  };
})();
