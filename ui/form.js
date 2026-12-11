/* そよぎ式・複合占い 占いの入力の画面(#/m/<占い>/<占い方>)
   ・欄は占いの部品の form(mode) が返す形で並べる(docs/stage1_spec.md 10章)。
   ・占った結果は履歴(端末の中だけ)に残して、結果の画面へ移る。
   ・タロットと易は、同じ人・同じ期間・同じ占い方の「最初の引き」を点数に使う(設計書 5-7)。引き直しは別の読みとして残す。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, Store = window.FukugoStore, H = window.FukugoHistory, Prof = window.FukugoProfile;
  var Period = window.FukugoPeriod, Keep = window.FukugoKeep, Reading = window.FukugoReading, R = window.FukugoRandom, O = window.FukugoOrnaments, Snd = window.FukugoSound;
  var t = I.t, esc = A.esc, $ = A.$, on = A.on, panel = A.panel;
  var LAST = 'lastInput.v1';

  function lastInputs() { return Store.get(LAST, {}); }
  function saveLast(id, mode, vals) {
    var all = lastInputs();
    all[id + '|' + mode] = vals;
    Store.set(LAST, all);
  }

  /* 文が無いときは、代わりの文を出す(部品の文がまだ無い占いでも画面が壊れないように) */
  function tt(key, alt) { return I.exists(key) ? t(key) : (alt === undefined ? t(key) : alt); }

  function fieldHtml(f, val, ctx) {
    var label = '<span class="flabel">' + esc(tt(f.label, '')) + '</span>';
    /* when: ほかの欄(選ぶ欄)の値によって見せる欄(例: 道の数が3つ以上のときだけ C の呼び名)。見せるかどうかは refreshWhen が決める */
    var wh = f.when && f.when.f ? ' data-when="' + esc(f.when.f) + '" data-when-in="' + esc((f.when['in'] || []).join(',')) + '"' : '';
    var s = '<div class="field" data-f="' + esc(f.id) + '" data-type="' + esc(f.type) + '"' + wh + '>';
    var i;
    if (f.type === 'profile' || f.type === 'profile2') {
      var profs = Prof.list();
      if (!profs.length) return s + label + '<p class="note">' + esc(t('ui.needProfile')) + '</p><a class="btn sub" href="#/profile/new' + esc(A.backArg()) + '">' + esc(t('ui.profileAddFirst')) + '</a></div>';
      s += label + '<div class="chips">';
      profs.forEach(function (p) { s += '<button type="button" class="chip' + (val === p.id ? ' on' : '') + '" data-v="' + esc(p.id) + '">' + esc(p.label || t('ui.profileNoName')) + '</button>'; });
      s += '</div><a class="mini-link" href="#/profile/new' + esc(A.backArg()) + '">' + esc(t('ui.profileAdd')) + '</a>';
    } else if (f.type === 'period') {
      var kinds = f.periods || Period.KINDS;
      s += label + '<div class="chips">';
      kinds.forEach(function (k) { s += '<button type="button" class="chip' + (val && val.kind === k ? ' on' : '') + '" data-v="' + esc(k) + '">' + esc(t('ui.period_' + k)) + '</button>'; });
      if (!f.noCustom) s += '<button type="button" class="chip' + (val && val.kind === 'custom' ? ' on' : '') + '" data-v="custom">' + esc(t('ui.period_custom')) + '</button>';
      s += '</div><div class="custom-range' + (val && val.kind === 'custom' ? '' : ' hidden') + '">' +
        '<label>' + esc(t('ui.rangeStart')) + '<input class="in" type="date" data-r="start" value="' + esc(val && val.s || '') + '"></label>' +
        '<label>' + esc(t('ui.rangeEnd')) + '<input class="in" type="date" data-r="end" value="' + esc(val && val.e || '') + '"></label></div>';
    } else if (f.type === 'choice') {
      s += label + '<div class="chips">';
      f.options.forEach(function (o) { s += '<button type="button" class="chip' + (val === o.v ? ' on' : '') + '" data-v="' + esc(o.v) + '">' + esc(tt(o.label, o.v)) + '</button>'; });
      s += '</div>';
    } else if (f.type === 'toggle') {
      s += '<label class="check"><input type="checkbox" data-in="1"' + (val ? ' checked' : '') + '> ' + esc(tt(f.label, '')) + '</label>';
    } else if (f.type === 'text') {
      s += '<label>' + esc(tt(f.label, '')) + '<input class="in" type="text" data-in="1" maxlength="' + (f.max || 100) + '" value="' + esc(val || '') + '" placeholder="' + esc(f.ph ? tt(f.ph, '') : '') + '" autocomplete="off"></label>';
    } else if (f.type === 'words') {
      s += label;
      for (i = 0; i < (f.max || 3); i++) s += '<input class="in word" type="text" data-w="' + i + '" maxlength="30" value="' + esc(val && val[i] || '') + '" placeholder="' + esc(t('ui.wordPh', { n: i + 1 })) + '" autocomplete="off">';
    } else if (f.type === 'name') {
      var nv = val || {};
      s += label + '<div class="inline"><input class="in" type="text" data-n="sei" maxlength="10" value="' + esc(nv.sei || '') + '" placeholder="' + esc(t('ui.phSei')) + '" autocomplete="off">' +
        '<input class="in" type="text" data-n="mei" maxlength="10" value="' + esc(nv.mei || '') + '" placeholder="' + esc(t('ui.phMei')) + '" autocomplete="off"></div>';
      var profsN = Prof.list().filter(function (p) { return p.name && (p.name.sei || p.name.mei); });
      if (profsN.length) {
        s += '<div class="chips from-prof">';
        profsN.forEach(function (p) { s += '<button type="button" class="chip" data-sei="' + esc(p.name.sei || '') + '" data-mei="' + esc(p.name.mei || '') + '">' + esc(t('ui.nameFrom', { n: p.label || '' })) + '</button>'; });
        s += '</div>';
      }
    } else if (f.type === 'names') {
      var nl = val || {};
      s += label + '<input class="in" type="text" data-n="sei" maxlength="10" value="' + esc(nl.sei || '') + '" placeholder="' + esc(t('ui.phSei')) + '" autocomplete="off">';
      for (i = 0; i < (f.max || 5); i++) s += '<input class="in" type="text" data-m="' + i + '" maxlength="10" value="' + esc(nl.mei && nl.mei[i] || '') + '" placeholder="' + esc(t('ui.candPh', { n: i + 1 })) + '" autocomplete="off">';
    } else if (f.type === 'blood' || f.type === 'blood2') {
      s += label + '<div class="chips">';
      ['A', 'B', 'O', 'AB'].forEach(function (b) { s += '<button type="button" class="chip' + (val === b ? ' on' : '') + '" data-v="' + b + '">' + b + '</button>'; });
      s += '</div>';
    } else if (f.type === 'date') {
      s += '<label>' + esc(tt(f.label, '')) + '<input class="in" type="date" data-in="1" value="' + esc(val || '') + '"></label>';
    } else if (f.type === 'card') {
      /* タロットの絵の小さな一覧から1枚選ぶ(options はカードの id の配列・値は id か none。見た目は css/m_tarot.css) */
      s += label + '<div class="chips cardpick"><button type="button" class="chip cpick cpick-none' + (!val || val === 'none' ? ' on' : '') + '" data-v="none">' + esc(tt(f.none, '-')) + '</button>';
      (f.options || []).forEach(function (cid) {
        s += '<button type="button" class="chip cpick' + (val === cid ? ' on' : '') + '" data-v="' + esc(cid) + '"><img src="assets/tarot/' + esc(cid) + '.webp" alt=""><span class="cpick-name">' + esc(tt('tarot.lab.' + cid, cid)) + '</span></button>';
      });
      s += '</div>';
    }
    if (f.note) s += '<p class="note">' + esc(tt(f.note, '')) + '</p>';
    return s + '</div>';
  }

  /* 欄の今の値を読む */
  function readField(el, f) {
    var on1 = el.querySelector('.chips:not(.from-prof) .chip.on');
    if (f.type === 'profile' || f.type === 'profile2' || f.type === 'choice' || f.type === 'blood' || f.type === 'blood2' || f.type === 'card') return on1 ? on1.getAttribute('data-v') : null;
    if (f.type === 'period') {
      var k = on1 ? on1.getAttribute('data-v') : null;
      if (!k) return null;
      var v = { kind: k };
      if (k === 'custom') { v.s = el.querySelector('[data-r=start]').value; v.e = el.querySelector('[data-r=end]').value; }
      return v;
    }
    if (f.type === 'toggle') return el.querySelector('[data-in]').checked;
    if (f.type === 'text' || f.type === 'date') return el.querySelector('[data-in]').value.trim();
    if (f.type === 'words') return A.all(el, '.word').map(function (x) { return x.value.trim(); }).filter(function (x) { return x; });
    if (f.type === 'name') return { sei: el.querySelector('[data-n=sei]').value.trim(), mei: el.querySelector('[data-n=mei]').value.trim() };
    if (f.type === 'names') return { sei: el.querySelector('[data-n=sei]').value.trim(), mei: A.all(el, '[data-m]').map(function (x) { return x.value.trim(); }).filter(function (x) { return x; }) };
    return null;
  }

  /* 期間を決める(custom は日付の欄から) */
  function periodOf(v, profile) {
    var tz = Period.defaultTz();
    if (v.kind === 'custom') {
      if (!v.s || !v.e) throw new Error('range');
      var a = v.s.split('-'), b = v.e.split('-');
      var s = Period.at(+a[0], +a[1], +a[2], 0, 0, tz), e = Period.at(+b[0], +b[1], +b[2] + 1, 0, 0, tz);
      if (!(s < e)) throw new Error('range');
      return Period.resolve('custom', { tz: tz, start: s, end: e });
    }
    return Period.resolve(v.kind, { tz: tz, birthMs: profile ? Prof.birthMs(profile) : null });
  }

  /* when の欄を、もとの欄の今の値に合わせて見せたり隠したりする */
  function refreshWhen(root) {
    A.all(root, '.field[data-when]').forEach(function (el) {
      var src = root.querySelector('.field[data-f="' + el.getAttribute('data-when') + '"] .chips .chip.on');
      var v = src ? src.getAttribute('data-v') : null;
      var show = (el.getAttribute('data-when-in') || '').split(',').indexOf(v) >= 0;
      if (show) el.classList.remove('hidden'); else el.classList.add('hidden');
    });
  }
  /* 選ぶ欄(chips)・名前の「プロフィールから」・期間の自分で決める欄・when を動かす */
  function bindFields(root) {
    A.all(root, '.field').forEach(function (el) {
      A.all(el, '.chips:not(.from-prof)').forEach(function (box) {
        on(box, 'click', function (e) {
          var c = e.target;
          while (c && c !== box && !(c.classList && c.classList.contains('chip'))) c = c.parentNode;
          if (!c || c === box) return;
          /* 血液型は書かなくてもよい欄(空ならプロフィールの血液型)。選んだものをもう一度押すと外れる */
          var ty = el.getAttribute('data-type');
          if ((ty === 'blood' || ty === 'blood2') && c.classList.contains('on')) { c.classList.remove('on'); refreshWhen(root); return; }
          A.all(box, '.chip').forEach(function (x) { x.classList.remove('on'); });
          c.classList.add('on');
          var cr = el.querySelector('.custom-range');
          if (cr) cr.className = 'custom-range' + (c.getAttribute('data-v') === 'custom' ? '' : ' hidden');
          refreshWhen(root);
        });
      });
      A.all(el, '.from-prof .chip').forEach(function (c) {
        on(c, 'click', function () { el.querySelector('[data-n=sei]').value = c.getAttribute('data-sei'); el.querySelector('[data-n=mei]').value = c.getAttribute('data-mei'); });
      });
    });
    refreshWhen(root);
  }

  /* noSave: 保存しないで占うとき。履歴は読むだけにする(最初の引きを新しく書き残さない) */
  function ctxOf(period, noSave) {
    return { now: Date.now(), period: period, settings: Store.settings(), rand: R, history: noSave ? A.readOnlyHistory() : H, part: I.part, t: I.t, lang: I.lang() };
  }

  /* ── 「今回は保存しないで占う」の切り替え(案13)。開くたびに切れた状態から。入れておくと、結果・問い・夢の言葉が履歴にも、最初の札を覚える仕組みにも、前回の入力にも残らない ── */
  function noSaveHtml() {
    return '<div class="field no-save"><label class="check"><input type="checkbox" id="noSave"> ' + esc(t('ui.noSave')) + '</label><p class="note">' + esc(t('ui.noSaveNote')) + '</p></div>';
  }
  function noSaveOn() { var el = $('noSave'); return !!(el && el.checked); }
  A.noSaveHtml = noSaveHtml; A.noSaveOn = noSaveOn;

  /* 強いつらさの言葉の見分けにかける文(案17)。夢占いの言葉と、タロットの問い(問いを書いて占うは ui/ask.js が、動物の気持ちは占いの部品が、それぞれ受け止める) */
  function strongTexts(id, mode, input) {
    if (id === 'dream' && input.words && input.words.length) return [input.words.join(' ')];
    if (id === 'tarot' && mode !== 'ask' && mode !== 'animal' && input.question) return [String(input.question)];
    return [];
  }
  /* 受け止めの一言と公的な相談窓口のリンク。「このまま占う」か「やめる」を選べる */
  function showStrong(proceed) {
    var slot = $('strongSlot');
    if (!slot) { proceed(); return; }
    /* 日本語は qtarot の一言と国の窓口。qtarot の文が無い言語(英語)は、画面の文(ui)の一言と、世界の窓口の一覧へのリンク */
    var jaMsg = A.qtarotReady ? A.qtarotReady() : true;
    var msg = jaMsg ? esc(t('qtarot.n.strong')) : esc(t('ui.strongMsg'));
    var link = jaMsg ? (A.askHelpLink ? A.askHelpLink('mamoru') : '') :
      '<p class="ask-help"><a class="btn sub" href="' + esc(I.helpUrl(I.lang(), 'list')) + '" target="_blank" rel="noopener noreferrer">' + esc(t('ui.strongLink')) + '</a></p><p class="note center">' + esc(t('ui.strongLinkNote')) + '</p>';
    slot.innerHTML = '<div class="strong-box" role="group"><p class="ask-msg">' + msg + '</p>' + link +
      '<p class="ask-msg">' + esc(t('ui.strongAfter')) + '</p>' +
      '<div class="ask-btns"><button type="button" class="btn" id="strongGo">' + esc(t('ui.strongGo')) + '</button><button type="button" class="btn sub" id="strongClose">' + esc(t('ui.strongClose')) + '</button></div></div>';
    on($('strongGo'), 'click', function () { slot.innerHTML = ''; proceed(); });
    on($('strongClose'), 'click', function () { slot.innerHTML = ''; });
    if (slot.scrollIntoView) { try { slot.scrollIntoView(false); } catch (e) { /* 古い端末 */ } }
  }

  /* ── 占いの入力の画面 ── */
  A.views.m = function (main, args, alive) {
    var id = args[0], eng = A.engine(id);
    if (!eng) { A.go('#/'); return; }
    var modes = eng.modes.filter(function (m) { return A.modeReady(id, m); });   // いまの言語で文がそろっている占い方だけ
    var mode = args[1] && eng.modes.indexOf(args[1]) >= 0 ? args[1] : eng.modes[0];
    if (!modes.length || !A.modeReady(id, mode)) { A.langOnlyView(main); return; }   // 文が無い占い・占い方を直接開いたときは、結果や入力の代わりに一言
    /* 占い方によっては、もう一つの文の部分も使う(タロットの「問いを書いて占う」は qtarot) */
    var parts = eng.partsFor ? eng.partsFor(mode) : [id];
    return I.need(parts).then(function () { return eng.load ? eng.load(ctxOf(null)) : null; }).then(function () {
      if (!alive()) return;
      var fields = eng.form(mode);
      var last = lastInputs()[id + '|' + mode] || {};
      var profs = Prof.list();
      var tabs = '';
      if (modes.length > 1) {
        tabs = '<div class="tabs" role="tablist">';
        modes.forEach(function (m) { tabs += '<a role="tab" class="tab' + (m === mode ? ' on' : '') + '" href="#/m/' + id + '/' + m + '"' + (m === mode ? ' aria-selected="true"' : '') + '>' + esc(tt(id + '.lab.mode_' + m, m)) + '</a>'; });
        tabs += '</div>';
      }
      var body = '';
      var needsInput = false;
      fields.forEach(function (f) {
        var v = last[f.id];
        if (v === undefined) v = f.def;
        /* 前回のプロフィールが消されていたら、残っている最初の人を選ぶ */
        if ((f.type === 'profile') && (!v || !Prof.get(v)) && profs.length) v = profs[0].id;
        if ((f.type === 'profile2') && (!v || !Prof.get(v)) && profs.length > 1) v = profs[1].id;
        if (f.type === 'period' && !v) v = { kind: f.def || (f.periods ? f.periods[0] : 'today') };
        body += fieldHtml(f, v);
        if (f.type !== 'period' && f.type !== 'choice' && f.type !== 'toggle') needsInput = true;
      });
      var head = '<div class="m-head">' + O.emblem(id) + '<div><h1 class="m-title">' + esc(A.methodName(id)) + '</h1><p class="m-about">' + esc(tt(id + '.lab.about', t('ui.mAbout_' + id))) + '</p></div></div>';
      var modeAbout = I.exists(id + '.lab.modeAbout_' + mode) ? '<p class="note">' + esc(t(id + '.lab.modeAbout_' + mode)) + '</p>' : '';
      /* 問いを書いて占う: 読む・確かめる・直すの画面は ui/ask.js */
      if (eng.custom && eng.custom[mode] && A.askView) { A.askView(main, { id: id, eng: eng, mode: mode, head: head, tabs: tabs, modeAbout: modeAbout }); return; }
      main.innerHTML = head + tabs + panel('form', tt(id + '.lab.mode_' + mode, A.methodName(id)), modeAbout + body + (needsInput ? A.privacyNote() : '') + noSaveHtml() +
        '<div id="strongSlot"></div><p class="form-err" id="fErr" role="alert"></p><button class="btn" id="runBtn" type="button">' + esc(t('ui.run')) + '</button>');
      // 選ぶ欄
      bindFields(main);
      on($('runBtn'), 'click', function () { run(id, eng, mode, fields, main); });
    });
  };

  function run(id, eng, mode, fields, main) {
    var vals = {}, input = { mode: mode }, period = null, err = null, profile = null, noSave = noSaveOn();
    fields.forEach(function (f) {
      var el = main.querySelector('.field[data-f="' + f.id + '"]');
      if (!el) return;
      var v = readField(el, f);
      vals[f.id] = v;
      if (f.type === 'profile' || f.type === 'profile2') {
        var p = v ? Prof.get(v) : null;
        if (!p && !f.optional) err = err || t('ui.errNeedProfile');
        input[f.type] = p;
        if (f.type === 'profile') profile = p;
      } else if (f.type === 'words') { if (!v.length && !f.optional) err = err || t('ui.errNeedWords'); input[f.id] = v; }
      else if (f.type === 'name') { if (!v.sei && !v.mei) err = err || t('ui.errNeedName'); input[f.id] = v; }
      else if (f.type === 'names') { if (!v.mei.length) err = err || t('ui.errNeedName'); input[f.id] = v; }
      else if ((f.type === 'blood' || f.type === 'blood2') && !v && !f.optional) { err = err || t('ui.errNeedBlood'); }
      else input[f.id] = v;
      if (f.type === 'blood' || f.type === 'blood2') input[f.id] = v;
    });
    if (err) { $('fErr').textContent = err; if (Snd) Snd.play('nope'); return; }
    var pf = null;
    fields.forEach(function (f) { if (f.type === 'period') pf = vals[f.id]; });
    try { if (pf) period = periodOf(pf, profile); } catch (e) { $('fErr').textContent = t('ui.errRange'); if (Snd) Snd.play('nope'); return; }
    var texts = strongTexts(id, mode, input);
    if (!texts.length || !A.strongCheck) { proceed(); return; }
    /* 強いつらさの言葉があれば、占う前に受け止める */
    $('runBtn').disabled = true;
    A.strongCheck(texts).then(function (hit) {
      $('runBtn').disabled = false;
      if (hit) showStrong(proceed); else proceed();
    });
    function proceed() {
    if (!noSave) saveLast(id, mode, vals);
    /* 占う音。カードや筮竹を使う占いは、結果の画面で混ぜる・めくる・線の音を鳴らすので、ここは軽く */
    if (Snd) Snd.play(eng.draws ? 'tap' : 'run');
    $('runBtn').disabled = true;
    var ctx = ctxOf(period, noSave), HH = noSave ? A.readOnlyHistory() : H;
    Promise.resolve().then(function () {
      /* 引く占い(タロット・易)は、同じ期間・同じ問いなら最初の引きをそのまま読む(core/keep.js)。保存しないときは、読むだけで書き残さない */
      if (eng.draws && Keep) return Keep.run(HH, { method: id, mode: mode, input: input, period: period, now: Date.now(), tz: ctx.tz || Period.defaultTz() }, function (inp) { return eng.run(mode, inp, ctx); });
      return eng.run(mode, input, ctx);
    }).then(function (result) {
      // 時の運に引く占い(タロット・易)は、同じ人・同じ期間・同じ占い方の最初の引きの点数を使う
      if (eng.draws && result.score && period) {
        // 鍵は「人・期間・占い・占い方」だけ。テーマを入れると、テーマを変えるだけで点を引き直せてしまう(点は6テーマ全部から出るので、テーマで変わらない)
        var key = (profile ? profile.id : '-') + '|' + Period.keyOf(period) + '|' + id + '|' + mode;
        var first = HH.firstDraw(key);
        if (first) { result.score = first.score; result.scoreFromFirst = first.at; }
        else { try { HH.setFirstDraw(key, { score: result.score, at: result.at || Date.now(), signs: result.signs || null }); } catch (e) { /* 空き不足で残せなくても占いは続ける */ } }   // signs は組み合わせ占いが重ねるときに使う
      }
      var item = A.addResult({ kind: id, input: { mode: mode }, result: result }, noSave);
      A.go('#/r/' + item.id);
    }, function (e) {
      $('runBtn').disabled = false;
      $('fErr').textContent = t('ui.errRun') + ' ' + (e && e.message ? e.message : '');
      // 入力の食い違い(部品が e.user = true を付けて止めたもの)はプログラムの誤りではないので、記録しない
      if (window.console && !(e && e.user)) console.error(e);
    });
    }
  }

  A.ctxOf = ctxOf;
  /* 組み合わせ占いの画面(ui/combo.js)が使う欄の部品 */
  A.F = { fieldHtml: fieldHtml, readField: readField, bindFields: bindFields, refreshWhen: refreshWhen, periodOf: periodOf, ctxOf: ctxOf, tt: tt, noSaveHtml: noSaveHtml, noSaveOn: noSaveOn, showStrong: showStrong };
})();
