/* そよぎ式・複合占い 結果の画面(#/r/<履歴の id>)
   ・読む長さを3つから選ぶ(ひとこと・要点・じっくり。設計書 5-6)。最後に選んだ長さを覚える。
   ・総合点数は時の運だけ(設計書 5-7)。10年と一生涯は一つの点にせず、年ごとの点の流れで見せる。
   ・低い点の帯にも、過ごし方の一文を必ず添える。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, Store = window.FukugoStore, H = window.FukugoHistory;
  var Reading = window.FukugoReading, O = window.FukugoOrnaments, Sky = window.FukugoSky, Snd = window.FukugoSound;
  var revealed = {};   // 結果の音は、1つの結果につき1回だけ(いま占ったばかりのときだけ)
  var t = I.t, esc = A.esc, $ = A.$, on = A.on, panel = A.panel;

  /* 期間の単位の呼び名(帯の名前「追い風の日」などに使う) */
  function unitOf(p) {
    if (!p) return 'period';
    if (p.scale === 'halfday') return 'half';
    if (p.scale === 'day') return 'day';
    if (p.kind === 'week') return 'week';
    if (p.kind === 'month') return 'month';
    if (p.kind === 'thisyear' || p.kind === 'nextyear') return 'year';
    return 'period';
  }
  /* こま1つの呼び名 */
  function sliceLabel(sl, p, short) {
    var tz = p.tz;
    if (p.unit === '2h') return I.formatDate(sl.start, { hour: 'numeric', minute: '2-digit' }, tz);
    if (p.unit === 'day') return I.formatDate(sl.start, short ? { day: 'numeric' } : { month: 'long', day: 'numeric', weekday: 'short' }, tz);
    if (p.unit === 'week') return I.formatDate(sl.start, { month: 'numeric', day: 'numeric' }, tz);
    if (p.unit === 'month') return I.formatDate(sl.start, short ? { month: 'numeric' } : { year: 'numeric', month: 'long' }, tz);
    return I.formatDate(sl.start, { year: 'numeric' }, tz);
  }

  function txt(k, v) { return esc(t(k, v || undefined)); }

  /* 見出しと段落の頭の印(0.5.3)。まとまりの始まりが目で追えるように。
     絵文字は、古い Android(7 ごろ)でも色つきで出る、2010年(Unicode 6.0)からあるものだけを使う。見出しの文のキーで選び、合うものがなければ占いごとの印 */
  var TH_MK = { general: '🌈', love: '💗', work: '💼', money: '💰', health: '🌿', people: '👥' };
  var M_MK = { astrology: '🌟', blood: '💧', combo: '🔮', dream: '🌙', iching: '🎋', qtarot: '🃏', tarot: '🃏', rokuyo: '📅', seimei: '📜', shichu: '🏮', sukuyo: '🌌' };
  var H_MK = [
    [/\.(blockNote|blockNotes|blockNotice|blockAbout|blockMethod|blockNotFound)$/, '📝'],
    [/\.blockTheme[DM]?_([a-z]+)$/, 'th'],
    [/\.pos\.soyogi5\.4$/, '💡'],                                  // そよぎ式5枚引きのアドバイス
    [/\.pos\.soyogi5\.5$/, '🌊'],                                  // そよぎ式5枚引きのボトムカード(深層心理)
    [/\.(blockAnswer|blockAnswerQ|h_advice|h_cond_advice|blockFocus)$/, '💡'],
    [/\.(blockSum|blockEnd|blockCore|blockAgree)$/, '✨'],
    [/\.blockSplit$/, '🔀'],
    [/\.(blockWheel|blockSynWheel)$/, '🔭'],
    [/\.(blockCalendar|blockCalendarMonths|blockMany_[a-z0-9]+|blockDates)$/, '📅'],
    [/\.(blockSpread|blockSig|blockTiming|blockPairs|blockRec)$/, '🃏'],
    [/\.blockChart$/, '📋'],
    [/\.blockFigure$/, '🎋'],
    [/\.h_ani_[a-z]+$/, '🐾'],
    [/\.(blockPair|blockEach|blockSynElem|blockSynAspects|blockRel|blockSideA|blockSideB|blockMine|blockOther)$/, '💞'],
    [/\.(blockMoon|blockLunation)$/, '🌙'],
    [/\.(blockTransit_[a-z]+|blockRetro)$/, '🌠'],
    [/\.(blockFlow[A-Za-z]*|blockDaiun[A-Za-z]*|blockSaiun|blockTimeline|blockMilestones|blockToward|blockDayPillar|blockMonthPillar|h_[a-z_]*near|h_[a-z_]*far|h_month|h_season_[a-z]+|h_wd_[0-9])$/, '⏳'],
    [/\.blockNow$/, '📍'],
    [/\.blockWord[0-9]$/, '💭'],
    [/\.blockImpress$/, '💫'],
    [/^dream\.lab\.blockCombo$/, '🔗'],
    [/\.(blockGogyo|blockElements|blockGyo|blockBalance|blockSansai|blockNamae)$/, '🍃'],
    [/\.hKaku_[a-z]+$/, '🔢'],
    [/\.blockMembers$/, '🔮'],
    [/\.blockPerson$/, '👤']
  ];
  function mkSpan(e) { return e ? '<span class="r-mk" aria-hidden="true">' + e + '</span>' : ''; }
  function hMark(k) {
    k = String(k || '');
    for (var i = 0; i < H_MK.length; i++) {
      var m = H_MK[i][0].exec(k);
      if (m) return mkSpan(H_MK[i][1] === 'th' ? TH_MK[m[1]] : H_MK[i][1]);
    }
    return mkSpan(M_MK[k.split('.')[0]] || '');
  }
  function thMark(th) { return mkSpan(TH_MK[th] || ''); }
  /* 段落の頭: 星の段落はその天体の記号、テーマの段落(恋愛・仕事…)はテーマの印、ほかは小さなひし形 */
  function pMark(k) {
    k = String(k || '');
    var m = /^astrology\.(planet|house|aspect)\.([a-z]+)\./.exec(k), D = window.FukugoDraw && window.FukugoDraw.astrology;
    if (m && D && D.glyph) { var g = D.glyph(m[2]); if (g) return '<span class="p-mk p-gl" aria-hidden="true">' + g + '</span>'; }
    m = /\.(love|work|money|health|people)(\.s)?$/.exec(k);
    if (m) return '<span class="p-mk p-em" aria-hidden="true">' + TH_MK[m[1]] + '</span>';
    return '<span class="p-mk p-dot" aria-hidden="true"></span>';
  }
  /* 見出しの前の印(問いが2つ以上のときの「問い2」)。b.hq = { k, v } */
  function hq(b) { return (b.hq && b.hq.k ? '<span class="r-hq">' + txt(b.hq.k, b.hq.v) + '</span> ' : '') + (b.hn ? '<span class="r-hn">' + esc(b.hn) + '</span>: ' : ''); }
  /* 原典の訳の段落(<占い>.pkt.…)には、アプリの読みと分けるための小さな印を付ける(印の文は <占い>.lab.pktLabel) */
  function srcMark(k) {
    var m = /^([a-z]+)\.pkt\./.exec(k || '');
    return m && I.exists(m[1] + '.lab.pktLabel') ? '<span class="r-srck">' + esc(t(m[1] + '.lab.pktLabel')) + '</span>' : '';
  }
  /* 段落に添える小さな札(v.chips。問いを書いて占うの「向きやすい時期」など)。{ k, v } は文のキー、{ s } は問いの中の言葉そのまま(名前は文に入れず、ここに出す) */
  function chipsHtml(v) {
    if (!v || !v.chips || !v.chips.length) return '';
    return '<span class="r-chips">' + v.chips.map(function (c) {
      var s = c && c.s != null ? String(c.s) : (c && c.k && I.exists(c.k) ? t(c.k, c.v || undefined) : '');
      return s ? '<span class="r-chip">' + esc(s) + '</span>' : '';
    }).join('') + '</span>';
  }
  function line(l, pre) { return '<p class="r-line' + (l.tone > 0 ? ' up' : l.tone < 0 ? ' care' : '') + '">' + (pre || '') + txt(l.k, l.v) + chipsHtml(l.v) + '</p>'; }
  /* ひとことと要点の行に添える、どの時の話かの印(四柱推命の運)。段落に at と when('day' か 'month')があれば日付から作り、
     wk(印の文のキー。歳運の「2026年」、大運の「30歳からの大運」など)があればその文。じっくりは見出しに時があるので付けない */
  function whenMark(l, tz) {
    var v = l.v;
    if (v && typeof v.wk === 'string' && I.exists(v.wk)) return '<span class="r-when">' + esc(t(v.wk, v)) + '</span>';
    if (!v || typeof v.at !== 'number' || (v.when !== 'day' && v.when !== 'month')) return '';
    var d = I.formatDate(v.at, v.when === 'day' ? { month: 'long', day: 'numeric', weekday: 'short' } : { month: 'long', day: 'numeric' }, tz);
    return '<span class="r-when">' + esc(t(v.when === 'day' ? 'ui.whenDay' : 'ui.whenMonth', { d: d })) + '</span>';
  }
  /* once: 同じまとまり(要点のテーマの行)の中で、前の行と同じ日付の印は省く */
  function lineWhen(tz, once) {
    var last = '';
    return function (l) { var m = whenMark(l, tz), pre = once && m === last ? '' : m; last = m; return line(l, pre); };
  }

  /* 点数の大きな数字と帯 */
  function scoreCard(sc, p, length, fromFirst) {
    var u = unitOf(p);
    var s = '<div class="score"><div class="score-num"><span class="n">' + esc(I.formatNumber(sc.total)) + '</span><span class="of">' + esc(t('ui.scoreOf')) + '</span></div>' +
      '<div class="score-band b' + sc.band + '">' + esc(t('ui.band' + sc.band + '_' + u)) + '</div>' +
      '<p class="score-way">' + esc(t('ui.bandWay' + sc.band)) + '</p>';
    if (length !== 'brief') s += bars(sc.themes);
    if (fromFirst) s += '<p class="note center">' + esc(t('ui.scoreFirst')) + '</p>';
    return s + '</div>';
  }
  /* テーマごとの棒(SVG) */
  function bars(th) {
    var rows = Reading.BAR_THEMES.filter(function (k) { return typeof th[k] === 'number'; }), h = 26, w = 300;
    if (!rows.length) return '';
    var s ='<svg class="bars" viewBox="0 0 ' + w + ' ' + (rows.length * h) + '" role="img" aria-label="' + esc(t('ui.barsLabel')) + '">';
    rows.forEach(function (k, i) {
      var v = th[k], y = i * h, bw = Math.max(2, Math.round((w - 120) * v / 100));
      s += '<text x="0" y="' + (y + 17) + '" class="bar-k">' + esc(t('ui.th_' + k)) + '</text>' +
        '<rect x="84" y="' + (y + 7) + '" width="' + (w - 120) + '" height="12" rx="6" class="bar-bg"/>' +
        '<rect x="84" y="' + (y + 7) + '" width="' + bw + '" height="12" rx="6" class="bar-fg"/>' +
        '<text x="' + (w - 2) + '" y="' + (y + 17) + '" text-anchor="end" class="bar-v">' + esc(I.formatNumber(v)) + '</text>';
    });
    return s + '</svg>';
  }
  /* 点の流れ(こまごとの棒) */
  function series(sc, p) {
    var list = sc.series, n = list.length;
    if (!n) return '';
    var W = 320, Hh = 120, pad = 18, bw = (W - 2) / n;
    var every = n <= 12 ? 1 : n <= 31 ? (p.unit === 'day' ? 5 : 3) : n <= 60 ? 6 : 10;
    var s = '<svg class="series" viewBox="0 0 ' + W + ' ' + (Hh + pad) + '" role="img" aria-label="' + esc(t('ui.seriesLabel')) + '">' +
      '<line x1="0" x2="' + W + '" y1="' + (Hh - 50 * Hh / 100) + '" y2="' + (Hh - 50 * Hh / 100) + '" class="mid"/>';
    var best = 0, low = list[0].total, i;
    for (i = 1; i < n; i++) { if (list[i].total > list[best].total) best = i; if (list[i].total < low) low = list[i].total; }
    if (list[best].total === low) best = -1;   // 平らな流れは、どの棒も強調しない
    for (i = 0; i < n; i++) {
      var v = list[i].total, bh = Math.max(2, v * (Hh - 4) / 100), x = 1 + i * bw;
      s += '<rect x="' + (x + bw * 0.15).toFixed(1) + '" y="' + (Hh - bh).toFixed(1) + '" width="' + Math.max(1, bw * 0.7).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="1.5" class="sb' + (i === best ? ' best' : '') + '"/>';
      if (i % every === 0) s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (Hh + 13) + '" text-anchor="middle" class="sl">' + esc(sliceLabel(list[i], p, true)) + '</text>';
    }
    return s + '</svg>';
  }

  /* mute: 組み合わせ占いの中の絵には音を渡さない(混ぜる・めくる音が重ならないように。結果の音は組み合わせで1回だけ) */
  function drawCtx(result, mute) { return { t: t, esc: esc, I: I, settings: Store.settings(), Sky: Sky, O: O, A: A, S: mute ? null : Snd, result: result }; }
  function visHtml(method, vis, result, mute) {
    var D = window.FukugoDraw && window.FukugoDraw[method];
    if (!D || !D.html) return '';
    try {
      var h = D.html(vis, result, drawCtx(result, mute));
      if (!h) return '';   // 絵の部品が何も返さないとき(要点で小さな絵を省くときなど)は、空の箱を出さない
      return '<div class="vis vis-' + esc(vis) + '" data-vis="' + esc(vis) + '">' + h + '</div>';
    }
    catch (e) { if (window.console) console.error(e); return ''; }
  }

  /* ── 結果の下の「ふりかえり」と「ひとことメモ」(0.5.8)。組み合わせ占いの結果にも、同じ形で足す ── */
  var obs = null, memoFlush = null;
  function stopObs() { if (obs) { obs.disconnect(); obs = null; } }
  var RV_KEYS = { hit: 'ui.rvHit', half: 'ui.rvHalf', miss: 'ui.rvMiss', unknown: 'ui.rvUnknown' };
  function reviewPanel(cur) {
    if (!H.reviewDue(cur)) return '';
    var rv = H.reviewOf(cur), chips = '';
    H.REVIEWS.forEach(function (v) {
      var on = !!(rv && rv.v === v);
      chips += '<button type="button" class="chip' + (on ? ' on' : '') + '" data-v="' + v + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(t(RV_KEYS[v])) + '</button>';
    });
    return panel('rvBox', t('ui.rvHeading'), '<p>' + esc(t('ui.rvLead')) + '</p><div class="chips" id="rvChips" role="group" aria-label="' + esc(t('ui.rvHeading')) + '">' + chips + '</div>' +
      '<div class="field"><label for="rvNote">' + esc(t('ui.rvNote')) + '</label><input class="in" id="rvNote" type="text" maxlength="' + H.NOTE_MAX + '" value="' + esc(rv ? rv.note : '') + '" autocomplete="off"></div>' +
      '<button class="btn" id="rvSave" type="button">' + esc(t('ui.rvSave')) + '</button><p class="note center" id="rvState" role="status"></p>');
  }
  function memoPanel(cur) {
    return panel('memoBox', t('ui.memoHeading'), '<p class="note">' + esc(t('ui.memoLead')) + '</p>' +
      '<textarea class="in memo-in" id="memoIn" rows="4" maxlength="' + H.MEMO_MAX + '" aria-label="' + esc(t('ui.memoHeading')) + '">' + esc(H.memoOf(cur)) + '</textarea>' +
      '<p class="memo-count" id="memoCount">' + esc(t('ui.memoCount', { n: H.memoOf(cur).length, max: H.MEMO_MAX })) + '</p>' +
      '<button class="btn sub" id="memoSave" type="button">' + esc(t('ui.memoSave')) + '</button>');
  }
  function mountExtras(main, item) {
    if ($('rvExtras')) return;
    if (item.temp) return;   // 保存しない結果には、メモ・振り返りの欄を出さない
    var cur = H.get(item.id);
    if (!cur) return;
    var box = document.createElement('div');
    box.id = 'rvExtras';
    box.innerHTML = reviewPanel(cur) + memoPanel(cur);
    var anchor = main.querySelector('.r-actions') || main.querySelector('.r-back');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor); else main.appendChild(box);
    A.frameAll(box);
    function saveFail() { A.toast(t('ui.noticeSaveFail')); }
    var memo = $('memoIn');
    var dirty = false;   // 書きかけ(まだ残していない入力)があるか
    function saveMemo(quiet) {
      try { H.setMemo(item.id, memo.value); } catch (e) { saveFail(); return; }
      dirty = false;
      if (!quiet) A.toast(t('ui.saved'));
    }
    /* 長さを切り替えて描きなおす前と、ほかの画面へ切り替える前(ui/app.js の route の頭)に、書きかけを残す */
    memoFlush = function () { if (dirty && $('memoIn') === memo) saveMemo(true); };
    on(memo, 'input', function () { dirty = true; $('memoCount').textContent = t('ui.memoCount', { n: memo.value.length, max: H.MEMO_MAX }); });
    on(memo, 'change', function () { saveMemo(true); });
    on($('memoSave'), 'click', function () { saveMemo(false); });
    var chips = $('rvChips');
    if (chips) {
      on(chips, 'click', function (e) {
        var c = e.target; if (!c || !c.classList || !c.classList.contains('chip')) return;
        A.all(chips, '.chip').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
        c.classList.add('on'); c.setAttribute('aria-pressed', 'true');
      });
      on($('rvSave'), 'click', function () {
        var c = chips.querySelector('.chip.on');
        if (!c) { $('rvState').textContent = t('ui.rvPick'); return; }
        try { H.setReview(item.id, c.getAttribute('data-v'), $('rvNote').value); } catch (e) { saveFail(); return; }
        $('rvState').textContent = t('ui.rvSaved');
        A.toast(t('ui.saved'));
      });
    }
  }
  function watchCombo(main, item) {
    stopObs();
    if (!window.MutationObserver) return;
    obs = new MutationObserver(function () {
      var h = location.hash || '';
      if (h.indexOf('#/r/' + item.id) !== 0) { stopObs(); return; }
      if (!$('rvExtras') && (main.querySelector('.r-actions') || main.querySelector('.r-back'))) mountExtras(main, item);
    });
    obs.observe(main, { childList: true });
  }
  /* 「振り返る」の印から開いたとき(#/r/<id>/rv)は、ふりかえりの欄まで下げる。描きおわって先頭に戻されたあとに動かす */
  function scrollToReview(args, alive) {
    if (args[1] !== 'rv') return;
    setTimeout(function () { var el = $('rvBox'); if (el && alive() && el.scrollIntoView) el.scrollIntoView(); }, 80);
  }

  /* ── 前に同じ問いをした日(タロット・易。0.5.8) ── */
  function hexName(n) { return typeof n === 'number' && I.exists('iching.lab.h' + n) ? t('iching.lab.h' + n) : ''; }
  function drawNames(x) {
    var d = (x.result && x.result.data) || {}, out = [], i;
    if (x.kind === 'iching') {
      var a = hexName(d.ben), b = hexName(d.zhi);
      if (a && b && d.zhi !== d.ben) return t('ui.sqChange', { a: a, b: b });
      return a;
    }
    var cs = d.cards || [];
    for (i = 0; i < cs.length && i < 6; i++) {
      var k = 'tarot.lab.' + cs[i].id;
      if (I.exists(k)) out.push(t(k) + (cs[i].rev ? '(' + t('ui.reversed') + ')' : ''));
    }
    return out.join(I.listSep()) + (cs.length > 6 ? '…' : '');
  }
  function sameParts(list) {
    var out = [];
    list.slice(0, 5).forEach(function (x) { if (out.indexOf(x.kind) < 0) out.push(x.kind); });
    return out;
  }
  function sameBox(list, tz) {
    if (!list.length) return '';
    var li = '';
    list.slice(0, 5).forEach(function (x) {
      li += '<li><a href="#/r/' + esc(x.id) + '"><span class="sq-date">' + esc(A.fmtDate(x.at, tz)) + '</span><span class="sq-what">' + esc(drawNames(x)) + '</span></a></li>';
    });
    return panel('sameQ', t('ui.sameQHeading'), '<p class="note">' + esc(t('ui.sameQLead')) + '</p><ul class="sq-list">' + li + '</ul>' +
      (list.length > 5 ? '<p class="note">' + esc(t('ui.sameQMore', { n: list.length - 5 })) + '</p>' : ''));
  }

  A.flushMemo = function () { if (memoFlush) memoFlush(); };

  /* 「いまの時間帯」(六曜のまとまり 'hour')は、占った時刻の now で決まる。あとで開くと事実とずれるので、占った時刻から2時間を過ぎたら出さない。
     出さないときは、そのまとまりを除いた写しを返す(保存してある結果は変えない) */
  var HOUR_KEEP = 2 * 3600000;
  function withoutOldHour(res) {
    if (!res || res.method !== 'rokuyo' || !res.blocks || typeof res.at !== 'number' || Date.now() - res.at <= HOUR_KEEP) return res;
    var keep = res.blocks.filter(function (b) { return !(b && b.id === 'hour'); });
    if (keep.length === res.blocks.length) return res;
    var o = {}, k;
    for (k in res) if (Object.prototype.hasOwnProperty.call(res, k)) o[k] = res[k];
    o.blocks = keep;
    return o;
  }

  /* 前に同じ問いをした日に出さないもの: 今の結果と同じ期間(期間の鍵が同じ)・同じ占い方、または同じ最初の引き(keptAt)の結果。最初の引きを使い回すので、今と同じ札になる */
  function periodKeyOf(x) {
    var r = x.result || {};
    try {
      if (r.period) return window.FukugoPeriod.keyOf(r.period);
      var P = window.FukugoPeriod;
      return P.keyOf(P.resolve('today', { now: typeof r.at === 'number' ? r.at : x.at, tz: P.defaultTz() }));
    } catch (e) { return null; }
  }
  function sameDraw(x, item) {
    var a = x.result || {}, b = item.result || {};
    if (x.kind !== item.kind) return false;   // 占いがちがえば引く札もちがう
    function who(r) { return r.input && r.input.profile && r.input.profile.id ? r.input.profile.id : '-'; }
    if (who(a) !== who(b)) return false;
    if (typeof b.keptAt === 'number' && (a.keptAt === b.keptAt || a.at === b.keptAt)) return true;
    if ((a.mode || null) !== (b.mode || null)) return false;
    var ka = periodKeyOf(x), kb = periodKeyOf(item);
    return !!(ka && kb && ka === kb);
  }

  /* いまの言語で読める結果か(その占い・組み合わせ・占い方の文があるか)。無ければ、結果の代わりに一言を出す */
  function resultReady(item) {
    var r = item.result || {}, mm = (r.data && r.data.members) || [], ms = [], i;
    if (item.kind !== 'combo') return A.modeReady(item.kind, r.mode);
    for (i = 0; i < mm.length; i++) ms.push({ id: mm[i].id, mode: mm[i].mode });
    return A.comboReady(r.mode, ms);
  }

  A.views.r = function (main, args, alive) {
    stopObs(); memoFlush = null;
    var item = A.getItem(args[0]);
    if (!item) { main.innerHTML = panel('', t('ui.notFoundHeading'), '<p>' + esc(t('ui.notFoundBody')) + '</p>'); return; }
    if (!resultReady(item)) { A.langOnlyView(main); return; }
    if (item.kind === 'combo' && A.comboResult) {
      watchCombo(main, item);
      return Promise.resolve(A.comboResult(main, item, alive)).then(function () {
        if (!alive()) return;
        mountExtras(main, item);
        scrollToReview(args, alive);
      });
    }
    var id = item.kind, res = item.result, eng = A.engine(id);
    var fresh = !!(res && res.at && (Date.now() - res.at) < 8000 && !revealed[item.id]);
    revealed[item.id] = true;
    var parts = eng && eng.partsFor ? eng.partsFor(res && res.mode) : [id];
    var same = item.temp ? [] : H.earlierSame(item, H.list()).filter(function (x) { return !sameDraw(x, item); });   // 保存しない結果には「前に同じ問いをした日」を出さない。同じ期間の結果は同じ札なので出さない
    sameParts(same).forEach(function (k) { if (parts.indexOf(k) < 0) parts = parts.concat([k]); });
    return I.need(parts).then(function () {
      if (!alive()) return;
      function render() {
        if (memoFlush) memoFlush();
        var length = Store.settings().length;
        if (Reading.LENGTHS.indexOf(length) < 0) length = 'brief';
        var view = Reading.compose(withoutOldHour(res), length);
        var p = res.period, inp = res.input || {};
        var who = [];
        if (inp.profile) who.push(inp.profile.label || '');
        if (inp.profile2) who.push(inp.profile2.label || '');
        var head = '<div class="m-head">' + O.emblem(id) + '<div><h1 class="m-title">' + esc(A.methodName(id)) + '</h1>' +
          '<p class="m-about">' + esc(I.exists(id + '.lab.mode_' + res.mode) ? t(id + '.lab.mode_' + res.mode) : '') + (who.length ? '  ' + esc(who.join(t('ui.and'))) : '') + '</p>' +
          (p ? '<p class="m-period">' + esc(A.periodLabel(p)) + '</p>' : '') + '</div></div>';
        var lens = '<div class="lens" role="tablist">';
        Reading.LENGTHS.forEach(function (L) { lens += '<button type="button" role="tab" class="len' + (L === length ? ' on' : '') + '" data-len="' + L + '"' + (L === length ? ' aria-selected="true"' : '') + '>' + esc(t('ui.len_' + L)) + '</button>'; });
        lens += '</div>';
        var sc = view.score, scoreHtml = '';
        if (sc) {
          var longP = p && (p.scale === 'decade' || p.scale === 'life');
          if (longP) scoreHtml = '<div class="score"><p class="score-h">' + esc(t('ui.seriesHeading')) + '</p>' + series(sc, p) + '<p class="note center">' + esc(t('ui.seriesNote')) + '</p></div>';
          else if (sc.flowOnly) {
            /* 日ごとに巡る暦(六曜・宿曜の日の宿)の長い期間: ならすとだれでも同じ点になるので、一つの点にせず流れで見せる */
            var fu = p && (p.unit === 'day' || p.unit === 'week' || p.unit === 'month') ? p.unit : 'day';
            if (sc.series) scoreHtml = '<div class="score"><p class="score-h">' + esc(t('ui.seriesHeading_' + fu)) + '</p>' + series(sc, p) + '<p class="note center">' + esc(t(sc.flowNote || 'ui.seriesNoteCycle')) + '</p></div>';
            else scoreHtml = '<p class="note center">' + esc(t('ui.seriesNoteList')) + '</p>';   // 3か月以上の期間は、日の一覧で見せる
          }
          else {
            scoreHtml = scoreCard(sc, p, length, res.scoreFromFirst);
            if (sc.series && sc.series.length > 1 && length !== 'brief') scoreHtml += '<div class="score">' + series(sc, p) + '</div>';
          }
          if (view.best && p && length !== 'full') scoreHtml += '<p class="best">' + O.headStar() + esc(t('ui.best', { d: sliceLabel(view.best, p, false) })) + '</p>';
        }
        var body = '';
        if (length === 'brief') {
          /* 絵は最初の1つ。ただし公的な窓口へのリンク(help:)は、絵とは別にいつも出す(引いた札の絵が隠れないように) */
          var figShown = false;
          for (var i = 0; i < res.blocks.length; i++) {
            var bv = res.blocks[i].vis;
            if (!bv) continue;
            if (/^help:/.test(bv)) body += visHtml(id, bv, res);
            else if (!figShown) { body += visHtml(id, bv, res); figShown = true; }
          }
          body += '<div class="r-brief">' + view.lines.map(lineWhen(p && p.tz)).join('') + '</div>';
        } else if (length === 'points') {
          /* 札の位置の小さな絵(card:)は、上にまとめず、その位置のまとまりの中に名前だけで出す */
          view.blocks.forEach(function (b) { if (b.vis && !/^card:/.test(b.vis)) body += visHtml(id, b.vis, res); });
          if (view.themes.length) {
            body += '<div class="r-themes">';
            view.themes.forEach(function (g) { body += '<div class="r-th">' + thMark(g.th) + '<span class="th-name">' + esc(t('ui.th_' + g.th)) + '</span>' + g.lines.map(lineWhen(p && p.tz, true)).join('') + '</div>'; });
            body += '</div>';
          }
          view.blocks.forEach(function (b) {
            if (!b.lines.length) return;
            body += '<div class="r-block">' + (b.h ? '<h3>' + hMark(b.h) + hq(b) + txt(b.h, b.hv) + '</h3>' : '') + (b.vis && /^card:/.test(b.vis) ? visHtml(id, b.vis, res) : '') +
              b.lines.map(function (l) { return line(l, pMark(l.k)); }).join('') + '</div>';
          });
        } else {
          view.blocks.forEach(function (b) {
            body += '<div class="r-block">' + (b.h ? '<h3>' + hMark(b.h) + hq(b) + txt(b.h, b.hv) + '</h3>' : '') + (b.vis ? visHtml(id, b.vis, res) : '') +
              b.p.map(function (x) { var sm = srcMark(x.k); return '<p class="r-para' + (sm ? ' r-src' : '') + (x.tone > 0 ? ' up' : x.tone < 0 ? ' care' : '') + '">' + (sm || pMark(x.k)) + txt(x.k, x.v) + chipsHtml(x.v) + '</p>'; }).join('') + '</div>';
          });
        }
        var again = '<div class="r-actions"><a class="btn sub" href="#/m/' + esc(id) + '/' + esc(res.mode) + '">' + esc(t(eng && eng.draws ? 'ui.drawAgain' : 'ui.runAgain')) + '</a>' +
          '<a class="link-btn" href="#/history">' + esc(t('ui.toHistory')) + '</a></div>';
        if (eng && eng.draws) again += againNote(id, res);
        main.innerHTML = head + lens + (item.temp ? '<p class="note center temp-note">' + esc(t('ui.tempNote')) + '</p>' : '') + sameBox(same, p ? p.tz : undefined) + panel('result', '', keptNote(id, res) + scoreHtml + body) + again + A.backBottom();
        A.frameAll(main);
        mountExtras(main, item);
        mountNav(main, length);
        A.all(main, '.len').forEach(function (b) {
          on(b, 'click', function () { Store.setSetting('length', b.getAttribute('data-len')); render(); });
        });
        var D = window.FukugoDraw && window.FukugoDraw[id], own = false;
        if (D && D.mount) A.all(main, '.vis').forEach(function (el) { try { if (D.mount(el, el.getAttribute('data-vis'), res, drawCtx(res)) === true) own = true; } catch (e) { if (window.console) console.error(e); } });
        /* いま占ったばかりの結果には、結果の音(混ぜる・めくる・線の音を自分で鳴らす絵の部品のときは、その部品が最後に鳴らす) */
        if (fresh && Snd && !own) Snd.play('reveal', 0.2);
        fresh = false;
      }
      render();
      scrollToReview(args, alive);
    });
  };

  /* 最初の引きをそのまま読んでいるときの一言(core/keep.js が keptAt を付ける) */
  function keptNote(method, res) {
    if (!res || !res.keptAt) return '';
    var k = method === 'iching' ? 'ui.keptIching' : (res.period ? 'ui.keptTarot' : 'ui.keptTarotDay');
    return '<p class="note center kept">' + esc(t(k, { d: A.fmtDateTime(res.keptAt, (res.period && res.period.tz) || undefined) })) + '</p>';
  }
  /* 「もう一度引く」の下の一言(タロットと易) */
  function againNote(method, res) {
    if (method === 'iching') return '<p class="note center">' + esc(t('ui.againIching')) + '</p>';
    if (method === 'tarot') return '<p class="note center">' + esc(t(res && res.period ? 'ui.againTarot' : 'ui.againTarotDay')) + '</p>';
    return '';
  }
  /* ── 長く読むとき(じっくり)の道しるべ(案4・0.5.6) ──
     ・結果の先頭に、まとまりの見出しの一覧を折りたたんで置く。押すとそのまとまりへ移る。
     ・下へ読み進んだら、画面の隅に小さな「上へ」を出す(固定・押す所は44px以上)。
     単体の占いと組み合わせ占い(ui/combo.js)の両方が、描いたあとに A.R.mountNav(main, length) を呼ぶ。 */
  var UP_AT = 400, upWatching = false;
  function scrollToEl(el) {
    try { el.scrollIntoView(A.reduced() ? true : { behavior: 'smooth', block: 'start' }); } catch (e) { el.scrollIntoView(true); }
  }
  function scrollToTop() {
    try { if (A.reduced()) window.scrollTo(0, 0); else window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }
  function headingText(h) {
    var c = h.cloneNode(true), junk = c.querySelectorAll('.r-mk, svg, small, .c-mh-v'), i;
    for (i = 0; i < junk.length; i++) if (junk[i].parentNode) junk[i].parentNode.removeChild(junk[i]);
    return String(c.textContent || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  /* 一覧に入れる見出し: 結果の枠の中の h3。組み合わせ占いの「占いごとの読み」の中のまとまり(.c-member の中)は、占いの見出し(.c-mh)だけ入れる */
  function navHeadings(box) {
    var hs = box.querySelectorAll('h3'), out = [], i, p, inner;
    for (i = 0; i < hs.length; i++) {
      inner = false;
      for (p = hs[i].parentNode; p && p !== box; p = p.parentNode) if (p.className && / c-member /.test(' ' + p.className + ' ')) inner = true;
      if (inner && !/(^|\s)c-mh(\s|$)/.test(hs[i].className || '')) continue;
      if (headingText(hs[i])) out.push(hs[i]);
    }
    return out;
  }
  function upWatch() {
    if (upWatching) return;
    upWatching = true;
    function sync() {
      var b = $('rUp');
      if (!b) return;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      b.className = 'r-up' + (y > UP_AT ? ' show' : '');
    }
    window.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
  }
  function mountNav(main, length) {
    var old = $('rUp');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (length !== 'full' || !main) return;
    /* 上へ */
    var up = document.createElement('button');
    up.type = 'button'; up.id = 'rUp'; up.className = 'r-up';
    up.setAttribute('aria-label', t('ui.toUpLabel'));
    up.textContent = t('ui.toUp');
    on(up, 'click', function () { scrollToTop(); });
    main.appendChild(up);
    upWatch();
    /* 見出しの一覧 */
    var box = $('result');
    if (!box) return;
    var hs = navHeadings(box), i, list = '';
    if (hs.length < 3) return;
    for (i = 0; i < hs.length; i++) list += '<li><button type="button" class="r-toc-btn" data-i="' + i + '">' + esc(headingText(hs[i])) + '</button></li>';
    var d = document.createElement('details');
    d.className = 'r-toc';
    d.innerHTML = '<summary>' + esc(t('ui.tocHeading')) + '</summary><ol class="r-toc-list" aria-label="' + esc(t('ui.tocLabel')) + '">' + list + '</ol>';
    box.insertBefore(d, box.firstChild);
    on(d, 'click', function (e) {
      var b = e.target;
      if (!b || !b.className || !/(^|\s)r-toc-btn(\s|$)/.test(b.className)) return;
      var h = hs[+b.getAttribute('data-i')];
      if (!h) return;
      d.removeAttribute('open');   // 閉じてから移る(閉じると上の高さが変わるので、移る先の位置もそのあとに決まる)
      scrollToEl(h);
      h.setAttribute('tabindex', '-1');
      setTimeout(function () { try { h.focus(); } catch (x) { /* なし */ } }, A.reduced() ? 0 : 450);
    });
  }

  A.R = { withoutOldHour: withoutOldHour, mountNav: mountNav, hMark: hMark, thMark: thMark, pMark: pMark, keptNote: keptNote, againNote: againNote, chipsHtml: chipsHtml, unitOf: unitOf, sliceLabel: sliceLabel, txt: txt, srcMark: srcMark, line: line, lineWhen: lineWhen, scoreCard: scoreCard, bars: bars, series: series, drawCtx: drawCtx, visHtml: visHtml };
})();
