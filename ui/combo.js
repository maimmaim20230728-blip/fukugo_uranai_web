/* そよぎ式・複合占い 組み合わせ占いの画面(#/c/<組み合わせ>)と、その結果(#/r/<履歴の id> で種類が combo のもの)
   ・計算は core/combo.js(FukugoCombo)。ここは欄を並べ、占って履歴に残し、結果を3つの長さで描くだけ(docs/stage2_spec.md 6章・7章)。
   ・欄の部品は ui/form.js の A.F(fieldHtml・readField・bindFields・periodOf・ctxOf)、結果の部品は ui/result.js の A.R を使う。
   ・文は書いておいた文を並べるだけ。どの占いが重なったかは、文の外に占いの名前のラベルで添える。差しこむのは日付だけ({d})。
   ・入力したものは端末の中(FukugoStore・FukugoHistory)だけに置く(設計書 3-2)。
   ・音: 占いごとの絵の部品には音を渡さない(混ぜる・めくる音が重ならないように)。結果の音は組み合わせで1回だけ。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, Store = window.FukugoStore, H = window.FukugoHistory, Prof = window.FukugoProfile;
  var Period = window.FukugoPeriod, Reading = window.FukugoReading, O = window.FukugoOrnaments, Snd = window.FukugoSound, C = window.FukugoCombo;
  var t = I.t, esc = A.esc, $ = A.$, on = A.on, panel = A.panel;
  var LAST = 'lastInput.v1';
  var revealed = {};
  var DRAWS = ['tarot', 'iching'];

  function tt(key, alt) { return I.exists(key) ? t(key) : (alt === undefined ? t(key) : alt); }
  var NO_KEEP = ['blood', 'blood2', 'name', 'date'];
  function lastOf(preset) {
    var all = Store.get(LAST, {}), o = all['combo|' + preset] || {}, r = {}, k;
    for (k in o) if (o.hasOwnProperty(k) && NO_KEEP.indexOf(k) < 0) r[k] = o[k];
    return r;
  }
  function saveLast(preset, vals) { var all = Store.get(LAST, {}); all['combo|' + preset] = vals; Store.set(LAST, all); }
  /* いまの言語で文がそろっている占いだけ(英語は夢占いと姓名判断が無い) */
  function readyMethods() { return C.METHODS.filter(function (id) { return A.methodReady(id); }); }
  function uniq(list) { var o = [], i; for (i = 0; i < list.length; i++) if (o.indexOf(list[i]) < 0) o.push(list[i]); return o; }
  function presetName(p) { return t('ui.c_' + p); }
  function memberIds(preset, picks, spread) { return uniq(C.membersOf(preset, picks || [], spread).map(function (m) { return m.id; })); }
  /* 組み合わせに使う文の部分(組み合わせの文と、占いの文。夢の読み解きは西洋占星術の月の星座の文を借りる) */
  function partsOf(preset, ids) { return uniq(['combo'].concat(ids).concat(preset === 'yume' ? ['astrology'] : [])); }

  /* 使う占いの小さな印の並び(用意した組み合わせの説明に添える) */
  function membersRow(preset) {
    var s = '<span class="c-members" aria-hidden="true">';
    memberIds(preset, [], null).forEach(function (id) { s += '<span class="c-mem">' + O.emblem(id) + '</span>'; });
    return s + '</span>';
  }

  /* ── 「自分で選ぶ」の、占いを選ぶ欄(いくつでも) ── */
  function picksHtml(sel) {
    var s = '<div class="field" data-f="picks" data-type="picks"><span class="flabel">' + esc(t('combo.lab.f_picks')) + '</span><div class="picks" role="group">';
    readyMethods().forEach(function (id) {
      var onp = sel.indexOf(id) >= 0;
      s += '<button type="button" class="chip pick' + (onp ? ' on' : '') + '" data-v="' + id + '" aria-pressed="' + (onp ? 'true' : 'false') + '">' + O.emblem(id) + '<span class="pick-name">' + esc(A.methodName(id)) + '</span></button>';
    });
    s += '</div><div class="pick-row"><button type="button" class="link-btn" id="pickAll">' + esc(t('combo.lab.pickAll')) + '</button>' +
      '<button type="button" class="link-btn" id="pickNone">' + esc(t('combo.lab.pickNone')) + '</button>' +
      '<span class="pick-count" id="pickCount" aria-live="polite"></span></div></div>';
    return s;
  }

  /* ── 組み合わせの入力の画面 ── */
  A.views.c = function (main, args, alive) {
    var preset = C.PRESETS[args[0]] ? args[0] : 'custom';
    if (!A.comboReady(preset, [])) { A.langOnlyView(main); return; }   // いまの言語に無い占いを含む組み合わせを直接開いたときは、入力の代わりに一言
    return I.need(['combo']).then(function () {
      if (!alive()) return;
      var last = lastOf(preset), cur = {}, k;
      for (k in last) if (last.hasOwnProperty(k)) cur[k] = last[k];
      var picks = preset === 'custom' ? (last.picks || []).filter(function (x) { return readyMethods().indexOf(x) >= 0; }) : [];
      var head = '<div class="m-head">' + O.emblem('combo') + '<div><h1 class="m-title">' + esc(presetName(preset)) + '</h1><p class="m-about">' + esc(t('ui.cAbout_' + preset)) + '</p></div></div>';
      main.innerHTML = head + panel('form', t('combo.lab.title'), (preset === 'custom' ? picksHtml(picks) : '<p class="note">' + esc(t('combo.lab.presetAbout_' + preset)) + '</p>' + membersRow(preset)) +
        '<div id="cFields"></div>' + A.noSaveHtml() + '<div id="strongSlot"></div><p class="form-err" id="fErr" role="alert"></p><button class="btn" id="runBtn" type="button">' + esc(t('ui.run')) + '</button>');
      function fieldsNow() { return C.form(preset, picks).filter(function (f) { return f.type !== 'picks'; }); }
      function readAll() {
        var vals = {};
        fieldsNow().forEach(function (f) { var el = $('cFields').querySelector('.field[data-f="' + f.id + '"]'); if (el) vals[f.id] = A.F.readField(el, f); });
        return vals;
      }
      function keep() { var v = readAll(); for (var x in v) if (v.hasOwnProperty(x)) cur[x] = v[x]; }
      function drawFields() {
        var body = '', needsInput = false, profs = Prof.list();
        if (preset === 'custom' && !picks.length) body = '<p class="note center">' + esc(t('ui.comboPickFirst')) + '</p>';
        else fieldsNow().forEach(function (f) {
          var v = cur[f.id];
          if (v === undefined || v === null) v = f.def;
          /* 前回のプロフィールが消されていたら、残っている最初の人を選ぶ */
          if (f.type === 'profile' && (!v || !Prof.get(v)) && profs.length) v = profs[0].id;
          if (f.type === 'profile2' && (!v || !Prof.get(v)) && profs.length > 1) v = profs[1].id;
          if (f.type === 'period' && (!v || !v.kind)) v = { kind: f.def || 'week' };
          body += A.F.fieldHtml(f, v);
          if (f.type !== 'period' && f.type !== 'choice' && f.type !== 'toggle') needsInput = true;
        });
        $('cFields').innerHTML = body + (needsInput ? A.privacyNote() : '');
        A.F.bindFields($('cFields'));
        A.frameAll(main);
        if ($('pickCount')) $('pickCount').textContent = t('combo.lab.pickCount', { n: picks.length });
      }
      function setPicks(list) {
        keep();
        $('fErr').textContent = '';   // 前に出た「選んでください」などを消す
        picks = readyMethods().filter(function (id) { return list.indexOf(id) >= 0; });
        A.all(main, '.pick').forEach(function (b) { var v = b.getAttribute('data-v'), onp = picks.indexOf(v) >= 0; b.className = 'chip pick' + (onp ? ' on' : ''); b.setAttribute('aria-pressed', onp ? 'true' : 'false'); });
        drawFields();
      }
      A.all(main, '.pick').forEach(function (b) {
        on(b, 'click', function () {
          var v = b.getAttribute('data-v'), next = picks.slice(), i = next.indexOf(v);
          if (i >= 0) next.splice(i, 1); else next.push(v);
          setPicks(next);
        });
      });
      on($('pickAll'), 'click', function () { setPicks(readyMethods()); });
      on($('pickNone'), 'click', function () { setPicks([]); });
      drawFields();
      on($('runBtn'), 'click', function () { run(preset, picks, readAll(), main); });
    });
  };

  function run(preset, picks, vals, main) {
    var ci = {
      picks: picks.slice(),
      profile: vals.profile ? Prof.get(vals.profile) : null, profile2: vals.profile2 ? Prof.get(vals.profile2) : null,
      spread: vals.spread || null, question: vals.question || '', how: vals.how || 'yarrow',
      name: vals.name && (vals.name.sei || vals.name.mei) ? vals.name : null, blood: vals.blood || null, blood2: vals.blood2 || null,
      words: vals.words || [], date: vals.date || '', optA: vals.optA || '', optB: vals.optB || '',
      ways: vals.ways || '2', optC: vals.optC || '', optD: vals.optD || ''
    };
    var noSave = A.noSaveOn();   // 今回は保存しない(案13)
    var ek = C.check(preset, ci);
    if (ek) { $('fErr').textContent = t(ek); if (Snd) Snd.play('nope'); return; }
    var period = null;
    if (C.usesPeriod(preset, picks)) {
      var P = C.PRESETS[preset];
      var pv = P.period ? { kind: P.period } : (vals.period || { kind: P.def || 'week' });
      try { period = A.F.periodOf(pv, ci.profile); } catch (e) { $('fErr').textContent = t('ui.errRange'); if (Snd) Snd.play('nope'); return; }
    }
    /* 夢の言葉と問いに強いつらさの言葉があれば、占う前に受け止める(案17・一つずつの占いと同じ) */
    var texts = [];
    if (ci.words && ci.words.length) texts.push(ci.words.join(' '));
    if (ci.question && String(ci.question).replace(/\s/g, '')) texts.push(String(ci.question));
    if (!texts.length || !A.strongCheck || !A.F.showStrong) { go(); return; }
    $('runBtn').disabled = true;
    A.strongCheck(texts).then(function (hit) {
      $('runBtn').disabled = false;
      if (hit) A.F.showStrong(go); else go();
    });
    function go() {
    var keepVals = {}, k;
    /* 空ならプロフィールや今日を使う欄(血液型・名前・夢を見た日)は、次に開いたときへ持ち越さない */
    for (k in vals) if (vals.hasOwnProperty(k) && NO_KEEP.indexOf(k) < 0) keepVals[k] = vals[k];
    keepVals.picks = picks.slice();
    if (!noSave) saveLast(preset, keepVals);
    var ids = memberIds(preset, picks, ci.spread);
    var draws = ids.some(function (id) { return DRAWS.indexOf(id) >= 0; });
    if (Snd) Snd.play(draws ? 'tap' : 'run');
    $('runBtn').disabled = true;
    $('fErr').textContent = '';
    var ctx0 = A.F.ctxOf(null, noSave);
    I.need(partsOf(preset, ids)).then(function () {
      return Promise.all(ids.map(function (id) { var e = A.engine(id); return e && e.load ? e.load(ctx0) : null; }));
    }).then(function () {
      var ctx = A.F.ctxOf(period, noSave);
      ctx.tz = period ? period.tz : Period.defaultTz();
      var res = C.run(preset, ci, ctx);
      res.data.members.forEach(function (m) { if (m.bug && window.console) console.error('組み合わせの中の占いが止まった', m.id, m.mode, m.err || ''); });
      var item = A.addResult({ kind: 'combo', input: { mode: preset }, result: res }, noSave);
      A.go('#/r/' + item.id);
    }).then(null, function (e) {
      $('runBtn').disabled = false;
      $('fErr').textContent = t('ui.errRun') + ' ' + (e && e.message ? e.message : '');
      if (window.console && !(e && e.user)) console.error(e);
    });
    }
  }

  /* ── 結果 ── */
  /* タイ語の文は「ช่วง{d}」で書いてある(docs/translate_th.md 7章)。วันที่・เดือน・ปี・เวลา を添えて、どの単位でも文になるようにする */
  function fmtAtTh(at, unit, tz) {
    if (unit === '2h') return 'เวลา ' + I.formatDate(at, { hour: 'numeric', minute: '2-digit' }, tz) + ' น.';
    if (unit === 'day') { var w = I.formatDate(at, { month: 'long', day: 'numeric', weekday: 'long' }, tz); return /^วัน/.test(w) ? w : 'วัน' + w; }
    if (unit === 'week') return 'วันที่ ' + I.formatDate(at, { month: 'long', day: 'numeric' }, tz);
    if (unit === 'month') return 'เดือน' + I.formatDate(at, { year: 'numeric', month: 'long' }, tz);
    return 'ปี ' + I.formatDate(at, { year: 'numeric' }, tz).replace(/^พ\.ศ\.\s*/, '');
  }
  /* 段落の差しこみ: 日付だけ(v.at を、こまの単位に合わせた形にして {d} へ) */
  function fmtAt(at, unit, tz) {
    if (I.lang() === 'th') return fmtAtTh(at, unit, tz);
    if (unit === '2h') return I.formatDate(at, { hour: 'numeric', minute: '2-digit' }, tz);
    var fr = I.lang() === 'fr', le = fr ? 'le ' : '';   // フランス語の日付は冠詞が要る(vers le 4 janvier)。月・年・時刻には付かない(vers janvier 2027)
    if (unit === 'day') return le + I.formatDate(at, { month: 'long', day: 'numeric', weekday: fr || I.lang() === 'pt' ? 'long' : 'short' }, tz);   // ポルトガル語も、文の中に「seg.,」の点が入らないように長い曜日
    if (unit === 'week') return le + I.formatDate(at, { month: 'long', day: 'numeric' }, tz);
    if (unit === 'month') return I.formatDate(at, { year: 'numeric', month: 'long' }, tz);
    return I.formatDate(at, { year: 'numeric' }, tz);
  }
  function varsOf(l, tz) {
    var v = l.v;
    if (!v || typeof v.at !== 'number') return null;
    return { d: fmtAt(v.at, v.unit, tz) };
  }
  /* 総合の運勢(0.5.0): 前もって書いた文をつないだ1段落。重ねた占いの名前は文の外に添える */
  function sumHtml(res, okm, tz) {
    var sm = res.summary;
    if (!sm || !sm.length) return '';
    var txt = sm.map(function (x) { return t(x.k, varsOf(x, tz) || undefined); }).join(I.sentSep());
    return '<div class="r-block c-sum"><h3>' + A.R.hMark('combo.lab.blockSum') + esc(t('combo.lab.blockSum')) + '</h3><p class="r-para c-sum-p">' + esc(txt) + '</p>' +
      '<p class="c-by"><span class="c-by-k">' + esc(t('combo.lab.sumBy')) + '</span>' + esc(names(uniq(okm.map(function (m) { return m.id; })))) + '</p></div>';
  }
  /* 占いの名前をつなぐ。日本語と中国語は今までどおり。ほかの言語で3つ以上のときは、「A, B, C et D」のように最後だけ「と」でつなぐ */
  function names(ids) {
    var a = (ids || []).map(function (id) { return A.methodName(id); });
    if (a.length < 3 || !I.sentSep()) return a.join(t('ui.and'));
    return a.slice(0, -1).join(I.listSep()) + t('ui.and') + a[a.length - 1];
  }
  /* 文の外に添える、重なった占いのラベル */
  function byTag(l) {
    var v = l.v;
    if (!v) return '';
    if (v.by && v.by.length) return '<span class="c-by"><span class="c-by-k">' + esc(t('combo.lab.by')) + '</span>' + esc(names(v.by)) + '</span>';
    if (v.up || v.care) return '<span class="c-by"><span class="c-by-k">' + esc(t('combo.lab.byUp')) + '</span>' + esc(names(v.up)) + '<span class="c-by-k c-by-care">' + esc(t('combo.lab.byCare')) + '</span>' + esc(names(v.care)) + '</span>';
    return '';
  }
  /* 0.5.6 より前に残した結果の、重なり・ずれの古い文のキーを、いまのキーに読み替える(開き直しても読めるように) */
  function keyOf(k, v) {
    if (I.exists(k)) return k;
    var m = /^(combo\.agree\.[a-z]+\.(?:up|care))(\.s)?$/.exec(k);
    if (m) return m[1] + (v && v.by && v.by.length >= 3 ? '.many' : '.two') + '.0' + (m[2] || '');
    m = /^(combo\.split\.[a-z]+)(\.s)?$/.exec(k);
    if (m) {
      var nu = v && v.up ? v.up.length : 0, nc = v && v.care ? v.care.length : 0;
      return m[1] + (nu > nc ? '.up' : nc > nu ? '.care' : '.even') + '.0' + (m[2] || '');
    }
    return k;
  }
  A.comboKeyOf = keyOf;
  /* 重なった(分かれた)占いごとの「ひとこと」。占いの名前の印の横に1行ずつ添える(文には名前を差しこまない)。日付が入るひとことは、日付も添える */
  function saysHtml(l, tz) {
    var v = l.v, s = '';
    if (!v || !v.says || !v.says.length) return '';
    v.says.forEach(function (x) {
      if (!x || !x.k || !I.exists(x.k)) return;
      var txt = t(x.k, varsOf({ v: x.v }, tz) || undefined);
      if (/\{[^}]*\}/.test(txt)) return;
      s += '<span class="c-say"><span class="c-say-n">' + esc(A.methodName(x.id)) + '</span>' + esc(txt) + '</span>';
    });
    return s ? '<span class="c-says">' + s + '</span>' : '';
  }
  /* mk: 段落の印を付ける(要点とくわしく)。says: 占いごとのひとことも添える(要点とくわしく。ひとこと(brief)は短く保つため付けない) */
  function cline(l, tz, full, mk, says) {
    var cls = full ? 'r-para' : 'r-line';
    return '<p class="' + cls + (l.tone > 0 ? ' up' : l.tone < 0 ? ' care' : '') + '">' + (mk ? A.R.pMark(l.k) : '') + esc(t(keyOf(l.k, l.v), varsOf(l, tz) || undefined)) + byTag(l) + (says ? saysHtml(l, tz) : '') + '</p>';
  }
  /* まとまりの見出しの下に添えるもの(夢の月の星座・二人の日干) */
  var STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  /* 日干の見せ方(日本語は 甲(木)・英語は Yang Wood (甲)。並びは文の側で決める) */
  function stemShow(i) { return esc(I.exists('shichu.lab.stemShow') ? t('shichu.lab.stemShow', { a: STEMS[i], b: tt('shichu.lab.stSub_' + i, '') }) : STEMS[i]); }
  function blockExtra(id, res) {
    var ex = res.data && res.data.extra;
    if (id === 'moon' && ex && ex.moon) return '<p class="c-tag">' + esc(t('combo.lab.moonSign')) + '  ' + esc(tt('astrology.lab.sign_' + C.SIGNS[ex.moon.sign], C.SIGNS[ex.moon.sign])) + '</p>';
    if (id === 'pair' && ex && ex.pair) {
      var p = ex.pair;
      return '<p class="c-tag">' + esc(t('combo.lab.dm1')) + '  ' + stemShow(p.a) +
        '  ' + esc(t('combo.lab.dm2')) + '  ' + stemShow(p.b) + '</p>';
    }
    return '';
  }

  /* 占いごとの小さな点の一覧(ひとことと要点) */
  function memberScores(res) {
    var sc = res.score;
    if (!sc || !sc.members) return '';
    var ids = Object.keys(sc.members);
    if (ids.length < 2) return '';
    var s = '<div class="c-scores"><span class="c-scores-h">' + esc(t('combo.lab.scoreMembers')) + '</span>';
    ids.forEach(function (id) { s += '<span class="c-sc">' + O.emblem(id) + '<span class="c-sc-n">' + esc(A.methodName(id)) + '</span><span class="c-sc-v">' + esc(I.formatNumber(sc.members[id])) + '</span></span>'; });
    return s + '</div>';
  }

  /* 外した占い・止まった占いの短い注 */
  function memberNote(m) {
    if (m.state === 'off') return '<p class="note c-off">' + esc(A.methodName(m.id)) + '  ' + esc(tt(m.why, '')) + '</p>';
    if (m.state === 'stop') return '<p class="note c-off">' + esc(A.methodName(m.id)) + '  ' + esc(m.msg || t('combo.lab.stopped')) + '</p>';
    return '';
  }
  function memberHead(m) {
    var mres = m.result, modeK = m.id + '.lab.mode_' + m.mode;
    return '<h3 class="c-mh">' + O.emblem(m.id) + '<span>' + esc(A.methodName(m.id)) + (I.exists(modeK) ? '<small>' + esc(t(modeK)) + '</small>' : '') + '</span>' +
      (mres && mres.score && !mres.score.flowOnly && !(mres.period && (mres.period.scale === 'decade' || mres.period.scale === 'life')) ? '<span class="c-mh-v">' + esc(I.formatNumber(mres.score.total)) + '</span>' : '') + '</h3>';
  }

  /* 要点: 占いごとのひとことの並び。タロットは、引いた札の一覧(絵なし)を読みの上に出す(12/21 ヒロさん: 要点でも何が出たかを) */
  function pts(list) {
    var s = '';
    list.forEach(function (m) {
      var mv = Reading.compose(A.R.withoutOldHour(m.result), 'brief');
      var drawn = m.id === 'tarot' && m.result && m.result.data && m.result.data.cards ? A.R.visHtml('tarot', 'drawn', m.result, true) : '';
      s += '<div class="c-member">' + memberHead(m) + A.R.keptNote(m.id, m.result) + drawn + '<div class="r-brief">' + mv.lines.map(A.R.lineWhen(m.result.period && m.result.period.tz)).join('') + '</div></div>';
    });
    return s;
  }
  /* くわしく: 占いごとの読み(絵も。音は渡さない) */
  function fulls(list) {
    var s = '';
    list.forEach(function (m) {
      var mr = A.R.withoutOldHour(m.result), msc = mr.score;
      s += '<div class="c-member" data-m="' + esc(m.id) + '">' + memberHead(m) + A.R.keptNote(m.id, mr);
      if (msc && !msc.flowOnly && !(mr.period && (mr.period.scale === 'decade' || mr.period.scale === 'life'))) s += A.R.scoreCard(msc, mr.period, 'points', mr.scoreFromFirst);
      mr.blocks.forEach(function (b) {
        s += '<div class="r-block">' + (b.h ? '<h3>' + A.R.hMark(b.h) + A.R.txt(b.h, b.hv) + '</h3>' : '') + (b.vis ? A.R.visHtml(m.id, b.vis, mr, true) : '') +
          b.p.map(function (x) { var sm = A.R.srcMark(x.k); return '<p class="r-para' + (sm ? ' r-src' : '') + (x.tone > 0 ? ' up' : x.tone < 0 ? ' care' : '') + '">' + (sm || A.R.pMark(x.k)) + A.R.txt(x.k, x.v) + '</p>'; }).join('') + '</div>';
      });
      s += '</div>';
    });
    return s;
  }

  A.comboResult = function (main, item, alive) {
    var res = item.result, preset = res.mode, members = (res.data && res.data.members) || [];
    var fresh = !!(res.at && (Date.now() - res.at) < 8000 && !revealed[item.id]);
    revealed[item.id] = true;
    var ids = uniq(members.filter(function (m) { return m.state === 'ok'; }).map(function (m) { return m.id; }));
    var parts = partsOf(preset, ids);
    if (res.data && res.data.extra && res.data.extra.pair) parts.push('shichu');
    return I.need(uniq(parts)).then(function () {
      if (!alive()) return;
      function render() {
        var length = Store.settings().length;
        if (Reading.LENGTHS.indexOf(length) < 0) length = 'brief';
        var p = res.period, tz = p ? p.tz : Period.defaultTz(), inp = res.input || {};
        var who = [];
        if (inp.profile) who.push(inp.profile.label || '');
        if (inp.profile2) who.push(inp.profile2.label || '');
        var head = '<div class="m-head">' + O.emblem('combo') + '<div><h1 class="m-title">' + esc(presetName(preset)) + '</h1>' +
          '<p class="m-about">' + esc(names(uniq(members.map(function (m) { return m.id; })))) + (who.length ? '  ' + esc(who.join(t('ui.and'))) : '') + '</p>' +
          (p ? '<p class="m-period">' + esc(A.periodLabel(p)) + '</p>' : '') + '</div></div>';
        var lens = '<div class="lens" role="tablist">';
        Reading.LENGTHS.forEach(function (L) { lens += '<button type="button" role="tab" class="len' + (L === length ? ' on' : '') + '" data-len="' + L + '"' + (L === length ? ' aria-selected="true"' : '') + '>' + esc(t('ui.len_' + L)) + '</button>'; });
        lens += '</div>';
        /* 点 */
        var sc = res.score, scoreHtml = '', best = null;
        if (sc) {
          var longP = p && (p.scale === 'decade' || p.scale === 'life');
          if (sc.series && sc.series.length > 1) {
            var low = null;
            sc.series.forEach(function (x) { if (!best || x.total > best.total) best = x; if (low === null || x.total < low) low = x.total; });
            if (best && best.total === low) best = null;
          }
          if (longP) scoreHtml = '<div class="score"><p class="score-h">' + esc(t('ui.seriesHeading')) + '</p>' + A.R.series(sc, p) + '<p class="note center">' + esc(t('ui.seriesNote')) + '</p></div>';
          else {
            scoreHtml = A.R.scoreCard(sc, p, length, sc.fromFirst);
            if (sc.series && sc.series.length > 1 && length !== 'brief') scoreHtml += '<div class="score">' + A.R.series(sc, p) + '</div>';
          }
          if (best && p && length !== 'full') scoreHtml += '<p class="best">' + O.headStar() + esc(t('ui.best', { d: A.R.sliceLabel(best, p, false) })) + '</p>';
          if (length !== 'full') scoreHtml += memberScores(res);
        }
        var body = '', okm = members.filter(function (m) { return m.state === 'ok' && m.result; });
        var notes = members.map(memberNote).join('');
        var timeM = okm.filter(function (m) { return m.role !== 'person'; }), personM = okm.filter(function (m) { return m.role === 'person'; });
        if (preset === 'aisho' || preset === 'namae') { timeM = okm; personM = []; }
        if (length === 'brief') {
          var view = Reading.compose(res, 'brief'), lines = view.lines.filter(function (l) { return !/\.(intro|note)\./.test(l.k) || view.lines.length <= 1; });
          var bl = lines.map(function (l) { return cline(l, tz, false); });
          /* 足りなければ、占いごとのひとことで埋める(どの占いかの印を添える) */
          for (var i = 0; i < okm.length && bl.length < 3; i++) {
            var mv = Reading.compose(A.R.withoutOldHour(okm[i].result), 'brief');
            if (mv.lines[0]) bl.push('<p class="r-line' + (mv.lines[0].tone > 0 ? ' up' : mv.lines[0].tone < 0 ? ' care' : '') + '"><span class="r-when">' + esc(A.methodName(okm[i].id)) + '</span>' + esc(t(mv.lines[0].k, mv.lines[0].v || undefined)) + '</p>');
          }
          body += '<div class="r-brief">' + bl.join('') + '</div>' + notes;
        } else if (length === 'points') {
          res.blocks.forEach(function (b) {
            /* 前書きと注(「今回は、重なりも分かれもありません」など)は要点に出さない。何も残らないまとまりは見出しごと出さない */
            var ls = b.p.filter(function (x) { return !Reading.isExplain(x.k); }).map(function (x) { return { k: x.k + '.s', v: x.v, tone: x.tone }; });
            if (b.id === 'intro') return;
            var ex = blockExtra(b.id, res);
            if (!ls.length && !ex) return;
            body += '<div class="r-block">' + (b.h ? '<h3>' + A.R.hMark(b.h) + esc(t(b.h)) + '</h3>' : '') + ex + ls.map(function (l) { return cline(l, tz, false, true, true); }).join('') + '</div>';
          });
          body += notes;
          if (timeM.length) body += '<h3 class="c-sec">' + A.R.hMark('combo.lab.blockMembers') + esc(t('combo.lab.blockMembers')) + '</h3>' + pts(timeM);
          if (personM.length) body += '<h3 class="c-sec">' + A.R.hMark('combo.lab.blockPerson') + esc(t('combo.lab.blockPerson')) + '</h3>' + pts(personM);
        } else {
          res.blocks.forEach(function (b) {
            body += '<div class="r-block">' + (b.h ? '<h3>' + A.R.hMark(b.h) + esc(t(b.h)) + '</h3>' : '') + blockExtra(b.id, res) + b.p.map(function (x) { return cline(x, tz, true, true, true); }).join('') + '</div>';
          });
          body += notes;
          if (timeM.length) body += '<h3 class="c-sec">' + A.R.hMark('combo.lab.blockMembers') + esc(t('combo.lab.blockMembers')) + '</h3>' + fulls(timeM);
          if (personM.length) body += '<h3 class="c-sec">' + A.R.hMark('combo.lab.blockPerson') + esc(t('combo.lab.blockPerson')) + '</h3>' + fulls(personM);
        }
        var draws = members.some(function (m) { return DRAWS.indexOf(m.id) >= 0 && m.state === 'ok'; });
        var again = '<div class="r-actions"><a class="btn sub" href="#/c/' + esc(preset) + '">' + esc(t(draws ? 'ui.drawAgain' : 'ui.runAgain')) + '</a>' +
          '<a class="link-btn" href="#/history">' + esc(t('ui.toHistory')) + '</a></div>';
        ['tarot', 'iching'].forEach(function (mid) { var mm = members.filter(function (m) { return m.id === mid && m.state === 'ok' && m.result; })[0]; if (mm) again += A.R.againNote(mid, mm.result); });
        main.innerHTML = head + lens + (item.temp ? '<p class="note center temp-note">' + esc(t('ui.tempNote')) + '</p>' : '') + panel('result', '', scoreHtml + sumHtml(res, okm, tz) + body) + again + A.backBottom();
        A.frameAll(main);
        if (A.R && A.R.mountNav) A.R.mountNav(main, length);   // じっくり: 見出しの一覧と「上へ」(result.js)
        A.all(main, '.len').forEach(function (b) { on(b, 'click', function () { Store.setSetting('length', b.getAttribute('data-len')); render(); }); });
        /* 占いごとの絵の動き(音は渡さない) */
        A.all(main, '.c-member').forEach(function (box) {
          var mid = box.getAttribute('data-m'), D = mid && window.FukugoDraw && window.FukugoDraw[mid];
          var m = members.filter(function (x) { return x.id === mid && x.result; })[0];
          if (!D || !D.mount || !m) return;
          A.all(box, '.vis').forEach(function (el) { try { D.mount(el, el.getAttribute('data-vis'), m.result, A.R.drawCtx(m.result, true)); } catch (e) { if (window.console) console.error(e); } });
        });
        if (fresh && Snd) Snd.play('reveal', 0.3);
        fresh = false;
      }
      render();
    });
  };
})();
