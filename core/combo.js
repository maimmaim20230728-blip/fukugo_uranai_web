/* そよぎ式・複合占い 組み合わせ占いの部品(FukugoCombo)
   ・設計書 5章と docs/stage2_spec.md。いくつかの占いを同じ入力と期間で占い、しるしを重ねて読む。
   ・重ね方: 一致(同じテーマで同じ向きが2つ以上)・ずれ(向きが逆。どちらも消さない)・日付(天体と暦の日に、ほかの占いの向きを重ねる)・
     元素(西洋の4元素と東洋の五行は混ぜない。同じ側どうしだけ)。
   ・重なりの段落は、重なった数(2つ・3つ以上)とテーマと向きで、ずれの段落は、多数側とテーマで文を分け、言い回しを種つきで選ぶ(0.5.6)。
  ・文は書いておいた文を並べるだけ。テーマ・占い・星座の名前を文に差しこまない(テーマごと・向きごと・元素ごとに文を書く)。
     どの占いが重なったかは、段落の v.by(占いの id の並び)に入れ、画面が文の外にラベルで添える。差しこむのは日付だけ({d})。
   ・人そのもの(姓名判断・血液型・生まれの図・命式・本命宿・二人の相性)には点も向きも付けない(設計書 5-7)。
   ・総合点数は時の運だけ。2つ以上の占いが同じ向きなら少し強める(設計書 5-7 の3)。タロットと易は期間ごとの最初の引きのしるしで点を出す。
   ・画面に触らない。Node の試験で動く。古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./reading.js'), require('./period.js'), require('./astro.js'), function (id) { return require('./m_' + id + '.js'); }, require('./keep.js'));
  } else {
    root.FukugoCombo = factory(root.FukugoReading, root.FukugoPeriod, root.FukugoAstro, function (id) { return root.FukugoM && root.FukugoM[id] ? root.FukugoM[id] : null; }, root.FukugoKeep);
  }
})(this, function (Reading, Period, Astro, loadEngine, Keep) {
  'use strict';
  var K = 'combo.';
  var THEMES = Reading.THEMES;
  /* 9つの占い(はじめの画面と同じ、人気の順) */
  var METHODS = ['dream', 'tarot', 'astrology', 'seimei', 'shichu', 'rokuyo', 'sukuyo', 'blood', 'iching'];
  /* 用意した組み合わせ(画面の並び)。scored: 総合点数を出すか。period: 決まった期間(null は選ぶ・false は使わない) */
  var PRESETS = {
    custom: { scored: true, period: null },
    week: { scored: true, period: 'week', members: [['astrology', 'transit'], ['tarot', 'celtic']] },
    today: { scored: true, period: 'today', members: [['rokuyo', 'days'], ['sukuyo', 'days'], ['shichu', 'un'], ['tarot', 'one']] },
    aisho: { scored: false, period: false, members: [['astrology', 'synastry'], ['sukuyo', 'aisho'], ['shichu', 'pair'], ['blood', 'aisho']] },
    mayoi: { scored: false, period: null, def: 'month', members: [['iching', 'ask'], ['tarot', 'choice']] },
    namae: { scored: false, period: false, members: [['seimei', 'name'], ['shichu', 'meishiki']] },
    yume: { scored: false, period: false, members: [['dream', 'words'], ['astrology', 'moon'], ['tarot', 'one']] }
  };
  var ORDER = ['custom', 'week', 'today', 'aisho', 'mayoi', 'namae', 'yume'];
  /* 「自分で選ぶ」の占い方(時の運を読める占い方)。タロットは並べ方を選ぶ */
  var CUSTOM_MODE = { astrology: 'transit', shichu: 'un', sukuyo: 'days', rokuyo: 'days', tarot: 'three', iching: 'ask', seimei: 'name', blood: 'type', dream: 'words' };
  var SPREADS = ['one', 'three', 'soyogi5', 'celtic', 'horoscope'];   // 「自分で選ぶ」のタロットの並べ方(そよぎ式5枚引きは 0.5.5 から)
  /* 占いの役(docs/stage2_spec.md 2章) */
  function roleOf(id, mode) {
    if (id === 'dream' || (id === 'tarot' && mode === 'choice')) return 'answer';
    if (mode === 'moon') return 'moon';
    if ((id === 'astrology' && mode === 'transit') || (id === 'shichu' && mode === 'un') || (id === 'sukuyo' && mode === 'days') ||
      id === 'rokuyo' || id === 'iching' || id === 'tarot') return 'time';
    return 'person';
  }
  /* 期間の重み(設計書 5-5 を数にしたもの。0 は点に入れない)。scale ごと */
  var WEIGHTS = {
    astrology: { halfday: 1, day: 1, days: 1, months: 1, decade: 1, life: 1 },
    shichu: { halfday: 1, day: 1, days: 1, months: 1, decade: 1, life: 1 },
    sukuyo: { halfday: 0.8, day: 0.8, days: 0.8, months: 0.8, decade: 0, life: 0 },
    rokuyo: { halfday: 0.6, day: 0.6, days: 0.6, months: 0.6, decade: 0, life: 0 },
    tarot: { halfday: 1, day: 1, days: 1, months: 1, decade: 1, life: 0 },
    iching: { halfday: 1, day: 1, days: 1, months: 1, decade: 1, life: 1 }
  };
  var DIR_MIN = 0.35;      // 向きがあると見る強さ(gain を掛けたあと)
  var BOOST_MIN = 0.25;    // 少し強めるときに数える強さ
  var BOOST_STEP = 0.15, BOOST_MAX = 1.45;
  var DATES_MAX = 3;
  var EL_WEST = ['fire', 'earth', 'air', 'water'];
  var EL_EAST = ['wood', 'fire', 'earth', 'metal', 'water'];
  var SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
  var STEM_EL = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];

  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }
  function sign(x) { return x > 0 ? 1 : x < 0 ? -1 : 0; }
  function has(list, x) { return !!list && list.indexOf(x) >= 0; }
  function engineOf(id, ctx) { return (ctx && ctx.engines && ctx.engines[id]) || loadEngine(id); }
  function fieldOf(fields, type) { for (var i = 0; i < fields.length; i++) if (fields[i].type === type) return fields[i]; return null; }

  /* ── どの占いを、どの占い方で使うか ── */
  function membersOf(preset, picks, spread) {
    var P = PRESETS[preset];
    if (!P) throw new Error('FukugoCombo: 知らない組み合わせ ' + preset);
    var list = [];
    if (preset === 'custom') {
      var sp = has(SPREADS, spread) ? spread : CUSTOM_MODE.tarot;
      for (var i = 0; i < METHODS.length; i++) if (has(picks, METHODS[i])) list.push([METHODS[i], METHODS[i] === 'tarot' ? sp : CUSTOM_MODE[METHODS[i]]]);
    } else list = P.members.slice();
    return list.map(function (x) { return { id: x[0], mode: x[1], role: roleOf(x[0], x[1]) }; });
  }
  function usesPeriod(preset, picks) {
    var P = PRESETS[preset];
    if (P.period === false) return false;
    if (preset !== 'custom') return true;
    return membersOf(preset, picks).some(function (m) { return m.role === 'time'; });
  }
  function needsProfile(preset, picks) {
    if (preset === 'mayoi' || preset === 'yume') return false;
    if (preset !== 'custom') return true;
    return has(picks, 'astrology') || has(picks, 'shichu') || has(picks, 'sukuyo');
  }

  /* ── 入力の欄(docs/stage1_spec.md 10章の形。picks は組み合わせだけの欄) ── */
  function form(preset, picks, ctx) {
    picks = picks || [];
    var f = [], P = PRESETS[preset];
    function eng(id) { return engineOf(id, ctx); }
    function engField(id, mode, fid) { var e = eng(id); if (!e) return null; var x = e.form(mode).filter(function (y) { return y.id === fid; })[0]; return x ? clone(x) : null; }
    if (preset === 'custom') f.push({ id: 'picks', type: 'picks', label: K + 'lab.f_picks', options: METHODS.slice(), def: [] });
    var custom = preset === 'custom';
    if (preset === 'aisho') {
      f.push({ id: 'profile', type: 'profile', label: K + 'lab.f_profile1' });
      f.push({ id: 'profile2', type: 'profile2', label: K + 'lab.f_profile2' });
      f.push({ id: 'blood', type: 'blood', label: K + 'lab.f_blood1', optional: true, note: K + 'lab.noteBloodFromProfile' });
      f.push({ id: 'blood2', type: 'blood2', label: K + 'lab.f_blood2', optional: true });
      return f;
    }
    if (preset === 'namae') {
      f.push({ id: 'name', type: 'name', label: K + 'lab.f_name', optional: true, note: K + 'lab.noteNameFromProfile' });
      f.push({ id: 'profile', type: 'profile', label: K + 'lab.f_profile' });
      return f;
    }
    if (preset === 'yume') {
      var w = engField('dream', 'words', 'words') || { id: 'words', type: 'words', max: 7 };
      w.label = K + 'lab.f_words';
      f.push(w);
      f.push({ id: 'date', type: 'date', label: K + 'lab.f_dreamDate', optional: true, note: K + 'lab.noteDreamDate' });
      return f;
    }
    if (preset === 'mayoi') {
      f.push({ id: 'question', type: 'text', label: K + 'lab.f_question', max: 80, optional: true, ph: K + 'lab.ph_questionMayoi' });
      f.push({ id: 'ways', type: 'choice', label: K + 'lab.f_ways', options: [2, 3, 4].map(function (w) { return { v: String(w), label: K + 'lab.ways_' + w }; }), def: '2' });
      f.push({ id: 'optA', type: 'text', label: K + 'lab.f_optA', max: 20, optional: true });
      f.push({ id: 'optB', type: 'text', label: K + 'lab.f_optB', max: 20, optional: true, note: K + 'lab.noteOpts' });
      f.push({ id: 'optC', type: 'text', label: K + 'lab.f_optC', max: 20, optional: true, when: { f: 'ways', 'in': ['3', '4'] } });
      f.push({ id: 'optD', type: 'text', label: K + 'lab.f_optD', max: 20, optional: true, when: { f: 'ways', 'in': ['4'] } });
      f.push({ id: 'period', type: 'period', label: K + 'lab.f_period', def: P.def || 'month' });
      f.push({ id: 'how', type: 'choice', label: K + 'lab.f_how', options: [{ v: 'yarrow', label: K + 'lab.how_yarrow' }, { v: 'coins', label: K + 'lab.how_coins' }], def: 'yarrow' });
      return f;
    }
    // custom・week・today
    var any = custom ? picks.length > 0 : true;
    if (!any) return f;
    if (needsProfile(preset, picks) || (custom && (has(picks, 'seimei') || has(picks, 'blood') || has(picks, 'iching')))) {
      f.push({ id: 'profile', type: 'profile', label: K + 'lab.f_profile', optional: !needsProfile(preset, picks) });
    }
    if (custom && usesPeriod(preset, picks)) f.push({ id: 'period', type: 'period', label: K + 'lab.f_period', def: 'week', note: K + 'lab.notePeriod' });
    if (custom && has(picks, 'tarot')) f.push({ id: 'spread', type: 'choice', label: K + 'lab.f_spread', options: SPREADS.map(function (s) { return { v: s, label: K + 'lab.spread_' + s }; }), def: CUSTOM_MODE.tarot });
    if ((custom && (has(picks, 'tarot') || has(picks, 'iching'))) || preset === 'today' || preset === 'week') f.push({ id: 'question', type: 'text', label: K + 'lab.f_question', max: 80, optional: true, ph: K + 'lab.ph_question' });
    if (custom && has(picks, 'iching')) f.push({ id: 'how', type: 'choice', label: K + 'lab.f_how', options: [{ v: 'yarrow', label: K + 'lab.how_yarrow' }, { v: 'coins', label: K + 'lab.how_coins' }], def: 'yarrow' });
    if (custom && has(picks, 'seimei')) f.push({ id: 'name', type: 'name', label: K + 'lab.f_name', optional: true, note: K + 'lab.noteNameFromProfile' });
    if (custom && has(picks, 'blood')) f.push({ id: 'blood', type: 'blood', label: K + 'lab.f_blood', optional: true, note: K + 'lab.noteBloodFromProfile' });
    if (custom && has(picks, 'dream')) { var w2 = engField('dream', 'words', 'words') || { id: 'words', type: 'words', max: 7 }; w2.label = K + 'lab.f_words'; f.push(w2); }
    return f;
  }

  function nameOf(ci) {
    var n = ci.name;
    if (n && (n.sei || n.mei)) return n;
    var p = ci.profile;
    return p && p.name && (p.name.sei || p.name.mei) ? { sei: p.name.sei || '', mei: p.name.mei || '' } : null;
  }
  function bloodOf(b, prof) { return b || (prof && prof.blood) || null; }

  /* 入力の不足(画面が出す文のキー。足りていれば null) */
  function check(preset, ci) {
    ci = ci || {};
    var picks = ci.picks || [];
    if (preset === 'custom' && !picks.length) return 'ui.errNeedPick';
    if (needsProfile(preset, picks) && !ci.profile) return 'ui.errNeedProfile';
    if (preset === 'aisho' && !ci.profile2) return 'ui.errNeedProfile';
    if ((preset === 'yume' || (preset === 'custom' && has(picks, 'dream'))) && !(ci.words && ci.words.length)) return 'ui.errNeedWords';
    if ((preset === 'namae' || (preset === 'custom' && has(picks, 'seimei'))) && !nameOf(ci)) return 'ui.errNeedName';
    if (preset === 'custom' && has(picks, 'blood') && !bloodOf(ci.blood, ci.profile)) return 'ui.errNeedBlood';
    return null;
  }

  /* 占いごとの入力(組み合わせの入力から作る) */
  function memberInput(m, ci) {
    var mi = { mode: m.mode };
    var id = m.id;
    if (id === 'astrology' || id === 'shichu' || id === 'sukuyo') { mi.profile = ci.profile || null; if (m.mode === 'synastry' || m.mode === 'aisho') mi.profile2 = ci.profile2 || null; }
    else if (id === 'tarot') {
      mi.theme = 'general';
      mi.question = ci.question || '';   // 問いはタロットのどの占い方にもある(0.3.0 から)
      if (m.mode === 'celtic') mi.significator = 'none';
      if (m.mode === 'choice') {
        var wy = +ci.ways === 3 || +ci.ways === 4 ? +ci.ways : 2;
        mi.ways = wy; mi.optA = ci.optA || ''; mi.optB = ci.optB || '';
        if (wy >= 3) mi.optC = ci.optC || '';
        if (wy >= 4) mi.optD = ci.optD || '';
      }
    } else if (id === 'iching') { mi.question = ci.question || ''; mi.theme = 'general'; mi.how = ci.how === 'coins' ? 'coins' : 'yarrow'; mi.profile = ci.profile || null; }
    else if (id === 'seimei') mi.name = nameOf(ci);
    else if (id === 'blood') {
      mi.profile = ci.profile || null; mi.blood = ci.blood || null; mi.geno = 'none';
      if (m.mode === 'aisho') { mi.profile2 = ci.profile2 || null; mi.blood2 = ci.blood2 || null; mi.geno2 = 'none'; }
    } else if (id === 'dream') mi.words = (ci.words || []).slice(0, 7);
    return mi;
  }
  /* その期間で使えない理由(使えるなら null) */
  function offReason(m, eng, period) {
    if (m.role !== 'time' && !(m.id === 'iching') && !(m.id === 'tarot' && m.mode !== 'choice')) return null;
    if (!period) return null;
    var pf = fieldOf(eng.form(m.mode), 'period');
    if (!pf) return null;
    if (period.kind === 'custom') {
      if (pf.noCustom) return K + 'lab.off_' + m.id;
      /* 自分で決めた期間は、長さの目盛りがボタンの10年・一生涯にあたるとき、そのボタンと同じに外す */
      var eq = period.scale === 'decade' ? 'decade' : period.scale === 'life' ? 'lifetime' : null;
      return eq && pf.periods && pf.periods.indexOf(eq) < 0 ? K + 'lab.off_' + m.id : null;
    }
    if (pf.periods && pf.periods.indexOf(period.kind) < 0) return K + 'lab.off_' + m.id;
    return null;
  }

  /* 最初の引きの鍵(第1段の ui/form.js と同じ形: 人・期間・占い・占い方。その占いの欄にプロフィールが無ければ '-') */
  function firstKey(eng, m, mi, period) {
    var pf = fieldOf(eng.form(m.mode), 'profile');
    var prof = pf ? mi.profile : null;
    return (prof ? prof.id : '-') + '|' + Period.keyOf(period) + '|' + m.id + '|' + m.mode;
  }

  /* ── 点の値の逆(古い最初の引きの記録に、しるしが無いとき) ── */
  function fromScore(s) {
    var k = Reading.CURVE.k, x = (s - 50) / 50 * Math.tanh(k);
    x = x > 0.999 ? 0.999 : x < -0.999 ? -0.999 : x;
    return (2 / k) * 0.5 * Math.log((1 + x) / (1 - x));
  }

  /* 点に使う値(gain を掛けたあと)。signs から、または古い記録の点から */
  function scoreView(m, signs, oldScore, w) {
    if (signs) {
      var g = typeof signs.gain === 'number' ? signs.gain : 1;
      var rated = signs.rated && signs.rated.length ? signs.rated : null;
      var th = {}, i;
      for (i = 0; i < THEMES.length; i++) if (!rated || has(rated, THEMES[i])) th[THEMES[i]] = g * (signs.themes ? signs.themes[THEMES[i]] || 0 : 0);
      var sl = null;
      if (signs.slices && signs.slices.length) sl = signs.slices.map(function (x) { return { start: x.start, end: x.end, V: g * Reading.meanThemes(x.themes, rated) }; });
      return { id: m.id, w: w, V: g * Reading.meanThemes(signs.themes, rated), th: th, slices: sl };
    }
    var th2 = {};
    for (var b in oldScore.themes) if (oldScore.themes.hasOwnProperty(b)) th2[b] = fromScore(oldScore.themes[b]);
    var sl2 = oldScore.series ? oldScore.series.map(function (x) { return { start: x.start, end: x.end, V: fromScore(x.total) }; }) : null;
    return { id: m.id, w: w, V: fromScore(oldScore.total), th: th2, slices: sl2 };
  }

  /* いくつかの占いの値を重ねる: 重みの平均。同じ向きで BOOST_MIN 以上の占いが2つ以上なら少し強める */
  function combineVals(list) {
    var s = 0, w = 0, i;
    for (i = 0; i < list.length; i++) if (typeof list[i].x === 'number' && list[i].w > 0) { s += list[i].x * list[i].w; w += list[i].w; }
    if (!w) return null;
    var mean = s / w, k = 0;
    for (i = 0; i < list.length; i++) if (typeof list[i].x === 'number' && list[i].w > 0 && sign(list[i].x) === sign(mean) && Math.abs(list[i].x) >= BOOST_MIN) k++;
    if (k >= 2 && mean !== 0) mean *= Math.min(BOOST_MAX, 1 + BOOST_STEP * (k - 1));
    return mean > 2 ? 2 : mean < -2 ? -2 : mean;
  }
  function sliceAt(slices, t) {
    for (var i = 0; i < slices.length; i++) if (slices[i].start <= t && t < slices[i].end) return slices[i];
    return null;
  }

  function scoreOfViews(views, period, members) {
    if (!views.length) return null;
    var total = combineVals(views.map(function (v) { return { x: v.V, w: v.w }; }));
    if (total === null) return null;
    var bars = {}, i;
    for (i = 0; i < Reading.BAR_THEMES.length; i++) {
      var th = Reading.BAR_THEMES[i];
      var c = combineVals(views.map(function (v) { return { x: v.th[th], w: v.w }; }));
      if (c !== null && views.some(function (v) { return typeof v.th[th] === 'number'; })) bars[th] = Reading.toScore(c);
    }
    var series = null;
    if (period && period.slices && period.slices.length > 1) {
      series = period.slices.map(function (ps) {
        var mid = ps.start + (ps.end - ps.start) / 2;
        var c2 = combineVals(views.map(function (v) {
          var s2 = v.slices ? sliceAt(v.slices, mid) : null;
          return { x: s2 ? s2.V : (v.slices ? undefined : v.V), w: v.w };
        }));
        return { start: ps.start, end: ps.end, total: Reading.toScore(c2 === null ? 0 : c2) };
      });
    }
    var tt = Reading.toScore(total);
    return { total: tt, band: Reading.bandOf(tt), themes: bars, series: series, flowOnly: false, members: members };
  }

  /* ── 向き・一致・ずれ ── */
  function dirsOf(member) {
    /* 選ぶ道のタロットは、道ごとに別の読み。全部の札をまぜた向きは、どの道の向きでもないので重ねない(道どうしにも順位を付けない) */
    if (member.id === 'tarot' && member.mode === 'choice') return null;
    var s = member.result && member.result.signs;
    if (!s || !s.themes) return null;
    var g = typeof s.gain === 'number' ? s.gain : 1;
    var rated = s.rated && s.rated.length ? s.rated : null;
    var out = {};
    for (var i = 0; i < THEMES.length; i++) {
      var th = THEMES[i];
      if (rated && !has(rated, th)) continue;
      var x = g * (s.themes[th] || 0);
      out[th] = { d: x >= DIR_MIN ? 1 : x <= -DIR_MIN ? -1 : 0, x: x };
    }
    return out;
  }
  function overlayDirs(members) {
    var agree = [], split = [];
    var ds = members.map(function (m) { return { id: m.id, d: dirsOf(m) }; }).filter(function (x) { return x.d; });
    for (var t = 0; t < THEMES.length; t++) {
      var th = THEMES[t], up = [], care = [], sx = 0;
      for (var i = 0; i < ds.length; i++) {
        var v = ds[i].d[th];
        if (!v || !v.d) continue;
        if (v.d > 0) up.push(ds[i].id); else care.push(ds[i].id);
        sx += Math.abs(v.x);
      }
      if (up.length >= 2 && !care.length) agree.push({ th: th, d: 1, by: up, n: up.length, mag: sx / up.length, o: t });
      else if (care.length >= 2 && !up.length) agree.push({ th: th, d: -1, by: care, n: care.length, mag: sx / care.length, o: t });
      else if (up.length && care.length) split.push({ th: th, up: up, care: care, major: up.length > care.length ? 'up' : care.length > up.length ? 'care' : 'even', o: t });
    }
    agree.sort(function (a, b) { return (b.n - a.n) || (b.mag - a.mag) || (a.o - b.o); });
    return { agree: agree, split: split, ds: ds };
  }

  /* ── 重なりとずれの文(0.5.6) ──
     重なりは、重なった数(2つ・3つ以上)で、ずれは多数側(よい向きが多い・整える向きが多い・同じ数)で文を分け、それぞれ言い回しを AGREE_N・SPLIT_N 通り書いた。
     どれを出すかは占った時刻から決める(総合の運勢と同じ種つきの選び方。同じ入力なら同じ文)。隣り合う段落は言い回しが重ならないよう、段落ごとに1つずつずらす。
     v.says には、重なった(分かれた)占いが、そのテーマについて言っている「ひとこと」(その占いの段落の .s)のキーを入れる。画面が占いの名前の印の横に1行ずつ添える(文には名前を差しこまない)。 */
  var AGREE_N = 2, SPLIT_N = 2;
  var NO_SAY = /^[a-z]+\.(lab|src|idx|yaku|pkt)\./;
  function seedOf(at) { return Math.floor((at || 0) / 1000) % 2147483647 || 1; }
  function variantOf(seed, slot, i, n) { return (pickN(seed, slot, n) + i) % n; }
  function saysOf(members, ids, th, d) {
    var out = [], i, j;
    function better(p, best) { return !best || Math.abs(p.tone) > Math.abs(best.tone) || (Math.abs(p.tone) === Math.abs(best.tone) && (p.w || 0) > (best.w || 0)); }
    for (i = 0; i < ids.length; i++) {
      var m = null, best = null, bl, pj;
      for (j = 0; j < members.length; j++) if (members[j].id === ids[i] && members[j].state === 'ok' && members[j].result) { m = members[j]; break; }
      if (!m) continue;
      for (bl = 0; bl < (m.result.blocks || []).length; bl++) {
        var ps = m.result.blocks[bl].p || [];
        for (pj = 0; pj < ps.length; pj++) {
          var p = ps[pj];
          if (p.th !== th || typeof p.tone !== 'number' || sign(p.tone) !== d || NO_SAY.test(p.k)) continue;
          if (better(p, best)) best = p;
        }
      }
      if (best) out.push({ id: ids[i], d: d, k: best.k + '.s', v: best.v ? clone(best.v) : null });
    }
    return out;
  }

  /* ── 日付の重なり ── */
  var DATED = ['astrology', 'shichu', 'sukuyo', 'rokuyo'];
  var TIMED = ['astrology', 'shichu'];   // 1日と半日の期間で使う(時刻のある日付)
  function overlayDates(members, ov, period) {
    if (!period) return [];
    var short = period.scale === 'day' || period.scale === 'halfday';
    var dated = members.filter(function (m) { return m.state === 'ok' && has(DATED, m.id) && m.result && m.result.signs && m.result.signs.dates && (!short || has(TIMED, m.id)); });
    if (!dated.length) return [];
    var targets = [], seen = {};
    ov.agree.forEach(function (a) { var key = a.th + a.d; if (!seen[key]) { seen[key] = 1; targets.push({ th: a.th, d: a.d, by: a.by.slice(), mag: 9 + a.mag }); } });
    // タロットと易(日付を持たない時の運)と、問い・夢への答えの向き
    ov.ds.forEach(function (x) {
      if (has(DATED, x.id)) return;
      for (var th in x.d) if (x.d.hasOwnProperty(th) && x.d[th].d) {
        var key = th + x.d[th].d;
        if (!seen[key]) { seen[key] = 1; targets.push({ th: th, d: x.d[th].d, by: [x.id], mag: Math.abs(x.d[th].x) }); }
      }
    });
    targets.sort(function (a, b) { return (b.mag - a.mag) || (THEMES.indexOf(a.th) - THEMES.indexOf(b.th)); });
    var out = [], used = {};
    for (var i = 0; i < targets.length && out.length < DATES_MAX; i++) {
      var tg = targets[i], best = null, from = null;
      for (var j = 0; j < dated.length; j++) {
        var ds = dated[j].result.signs.dates;
        for (var k = 0; k < ds.length; k++) {
          var dt = ds[k];
          if (dt.th !== tg.th || sign(dt.tone) !== tg.d || !(dt.ms >= period.start && dt.ms < period.end)) continue;
          if (!best || Math.abs(dt.tone) > Math.abs(best.tone) || (Math.abs(dt.tone) === Math.abs(best.tone) && dt.ms < best.ms)) { best = dt; from = dated[j].id; }
        }
      }
      if (!best) continue;
      var uk = tg.th + '|' + best.ms;
      if (used[uk]) continue;
      used[uk] = 1;
      var by = tg.by.slice(); if (!has(by, from)) by.push(from);
      out.push({ th: tg.th, d: tg.d, at: best.ms, by: by });
    }
    return out;
  }

  /* ── 元素(同じ側どうしだけ) ── */
  function dominant(el, names) {
    if (!el) return null;
    var tot = 0, best = null, second = -1, i;
    for (i = 0; i < names.length; i++) tot += el[names[i]] || 0;
    if (!tot) return null;
    for (i = 0; i < names.length; i++) {
      var v = el[names[i]] || 0;
      if (best === null || v > el[best]) { second = best === null ? -1 : el[best]; best = names[i]; }
      else if (v > second) second = v;
    }
    var top = el[best] || 0;
    return top / tot >= 0.4 && top > second ? best : null;
  }
  function overlayElements(members, extra) {
    var west = [], east = [], out = [];
    members.forEach(function (m) {
      var s = m.state === 'ok' && m.result && m.result.signs;
      if (!s || !s.element) return;
      if (s.element.system === 'west') { var dw = dominant(s.element, EL_WEST); if (dw) west.push({ id: m.id, e: dw }); }
      else if (s.element.system === 'east') { var de = dominant(s.element, EL_EAST); if (de) east.push({ id: m.id, e: de }); }
    });
    if (extra && extra.moon) west.push({ id: 'astrology', e: EL_WEST[extra.moon.sign % 4] });
    function pick(list, side, names) {
      for (var i = 0; i < names.length; i++) {
        var by = list.filter(function (x) { return x.e === names[i]; }).map(function (x) { return x.id; });
        if (by.length >= 2) { out.push({ side: side, e: names[i], by: by }); return; }
      }
    }
    pick(west, 'west', EL_WEST);
    pick(east, 'east', EL_EAST);
    return out;
  }
  /* 名前と生まれ: 命式で一番少ない五行が名前にあるか・一番多い五行が同じか */
  function overlayNamae(members) {
    var sm = members.filter(function (m) { return m.id === 'seimei' && m.state === 'ok'; })[0];
    var cm = members.filter(function (m) { return m.id === 'shichu' && m.state === 'ok'; })[0];
    if (!sm || !cm) return null;
    var ne = sm.result.signs && sm.result.signs.element, ce = cm.result.signs && cm.result.signs.element;
    if (!ne || !ce) return null;
    var min = null, i, out = [];
    for (i = 0; i < EL_EAST.length; i++) { var c = ce[EL_EAST[i]] || 0; if (min === null || c < min) min = c; }
    for (i = 0; i < EL_EAST.length; i++) if ((ce[EL_EAST[i]] || 0) === min && (ne[EL_EAST[i]] || 0) > 0) { out.push({ k: 'namae.fill.' + EL_EAST[i], e: EL_EAST[i] }); break; }
    var dn = dominant(ne, EL_EAST), dc = dominant(ce, EL_EAST);
    if (dn && dn === dc) out.push({ k: 'namae.same.' + dn, e: dn });
    if (!out.length) out.push({ k: 'namae.none', e: null });
    return out;
  }

  /* ── 組み合わせだけが計算するもの ── */
  /* 二人の日干(干合 → 比和 → 相生 → 相剋) */
  function pairRel(a, b) {
    if (Math.abs(a - b) === 5) return 'kango';
    var ea = STEM_EL[a], eb = STEM_EL[b], d = ((eb - ea) % 5 + 5) % 5;
    if (d === 0) return 'hiwa';
    if (d === 1) return 'sei12';
    if (d === 4) return 'sei21';
    if (d === 2) return 'koku12';
    return 'koku21';
  }
  function runPair(ci, ctx) {
    var S = engineOf('shichu', ctx);
    if (!ci.profile || !ci.profile2) throw new Error('FukugoCombo: 二人のプロフィールが要る');
    var a = S.chartOf(ci.profile, ctx).pillars.day.stem, b = S.chartOf(ci.profile2, ctx).pillars.day.stem;
    return { a: a, b: b, rel: pairRel(a, b), elA: STEM_EL[a], elB: STEM_EL[b] };
  }
  /* 夢を見た日の明け方(3時)の月の星座 */
  function runMoon(ci, ctx) {
    var tz = (ctx && ctx.tz) || (ctx && ctx.period && ctx.period.tz) || 'Asia/Tokyo';
    var y, m, d;
    var s = typeof ci.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ci.date) ? ci.date : null;
    if (s) { y = +s.slice(0, 4); m = +s.slice(5, 7); d = +s.slice(8, 10); }
    else { var p = Period.parts(ctx.now, tz); y = p.y; m = p.m; d = p.d; }
    var at = Period.at(y, m, d, 3, 0, tz);
    var lon = Astro.bodyEcliptic('Moon', at).lon;
    return { sign: Math.floor(lon / 30) % 12, at: at, lon: lon };
  }

  /* ── 占う ── */
  /* ── 総合の運勢(0.5.0。ヒロさん「複数の結果からひとつの文章で運勢を表現」) ──
     重ねた結果から、前もって書いた文をつないで1段落にする(AI は使わない。差しこむのは日付の {d} だけ)。
       書き出し sum.open.<帯0〜4>.<day・week・month・long>(点数が無いときは sum.open.none)
       → いちばん強く重なったテーマ sum.lead.<テーマ>.<up|care>(重なりが無ければ、点数のテーマの棒でいちばん離れたもの。それも無ければ sum.even)
       → 2番目に重なったテーマ sum.also.<テーマ>.<up|care>(あれば)
       → 分かれたテーマ sum.split.<テーマ>(あれば。上と同じテーマは除く)
       → 重なった日 sum.date.<up|care>(あれば)
       → 結び sum.close.<帯>(点数が無いときは sum.close.none)
     言い回しは型ごとに SUM_N 通り。どれを使うかは占った時刻から決める(開き直しても同じ文。乱数は使わない)。
     相性・名前の組み合わせ(人そのもの)には出さない。 */
  var SUM_N = { open: 4, lead: 4, also: 3, split: 3, date: 3, even: 3, close: 4 };
  var CLOSE_N_DIR = 2;   // 結びは、いちばん強いテーマの向き(よい・整える)ごとにも書き分ける(0.5.6)。向きが無いときは SUM_N.close 通り
  var SPAN_OF = { day: 'day', week: 'week', month: 'month', long: 'long' };
  var LEAD_MIN = 8;   // 重なりが無いとき、テーマの点が 50 から8点以上離れていれば、そのテーマを先に書く
  /* 期間の長さの4つの分け方(書き出しの文の言い回しに使う): 1日・1週ほど・1か月ほど・それより長い */
  function spanOf(period) {
    if (!period) return 'day';
    var k = period.kind, len = period.end - period.start;
    if (k === 'halfday' || k === 'today' || k === 'tomorrow') return 'day';
    if (k === 'week') return 'week';
    if (k === 'month') return 'month';
    if (k !== 'custom') return 'long';
    return len <= 1.5 * Period.DAY ? 'day' : len <= 10 * Period.DAY ? 'week' : len <= 62 * Period.DAY ? 'month' : 'long';
  }
  function pickN(seed, slot, n) { var x = (seed + slot * 7919) % 2147483647; x = (x * 48271) % 2147483647; return x % n; }
  function summaryOf(preset, ov, dates, score, period, at) {
    if (preset === 'aisho' || preset === 'namae') return null;
    var seed = Math.floor((at || 0) / 1000) % 2147483647 || 1, out = [], slot = 0;
    function put(base, type, v, cnt) { out.push({ k: K + 'sum.' + base + '.' + pickN(seed, slot++, cnt || SUM_N[type]), v: v || null, type: type }); }
    var band = score && typeof score.band === 'number' ? score.band : null;
    if (band === null) put('open.none', 'open'); else put('open.' + band + '.' + spanOf(period), 'open');
    var lead = ov.agree[0] || null, used = {};
    if (!lead && score && score.themes) {
      var best = null;
      THEMES.forEach(function (th) {
        var v = score.themes[th];
        if (typeof v !== 'number') return;
        var d = Math.abs(v - 50);
        if (d >= LEAD_MIN && (!best || d > best.dd)) best = { th: th, d: v > 50 ? 1 : -1, dd: d };
      });
      lead = best;
    }
    if (lead) { put('lead.' + lead.th + '.' + (lead.d > 0 ? 'up' : 'care'), 'lead'); used[lead.th] = true; }
    else if (!ov.split.length) put('even', 'even');
    var also = null;
    for (var i = 1; i < ov.agree.length && !also; i++) if (!used[ov.agree[i].th]) also = ov.agree[i];
    if (also) { put('also.' + also.th + '.' + (also.d > 0 ? 'up' : 'care'), 'also'); used[also.th] = true; }
    var sp = null;
    for (var j = 0; j < ov.split.length && !sp; j++) if (!used[ov.split[j].th]) sp = ov.split[j];
    if (sp) put('split.' + sp.th, 'split');
    if (dates.length && period) put('date.' + (dates[0].d > 0 ? 'up' : 'care'), 'date', { at: dates[0].at, unit: period.unit });
    /* 結び: 帯に合わせ、いちばん強いテーマの向きにも合わせる(帯と向きが食い違う結びを出さない) */
    var bk = band === null ? 'none' : String(band);
    if (lead) put('close.' + bk + '.' + (lead.d > 0 ? 'up' : 'care'), 'close', null, CLOSE_N_DIR); else put('close.' + bk, 'close');
    return out;
  }

  function run(preset, ci, ctx) {
    ci = ci || {};
    ctx = ctx || {};
    var P = PRESETS[preset];
    if (!P) throw new Error('FukugoCombo: 知らない組み合わせ ' + preset);
    var now = ctx.now != null ? ctx.now : Date.now();
    var period = P.period === false ? null : (ctx.period || null);
    var list = membersOf(preset, ci.picks || [], ci.spread);
    var H = ctx.history || null;
    var members = [], extra = { moon: null, pair: null };
    var mctx = {};
    for (var key in ctx) if (ctx.hasOwnProperty(key)) mctx[key] = ctx[key];
    mctx.now = now; mctx.period = period;
    list.forEach(function (m) {
      var out = { id: m.id, mode: m.mode, role: m.role, state: 'ok', why: null, msg: null, result: null, fromFirst: null };
      members.push(out);
      if (m.mode === 'pair') { try { extra.pair = runPair(ci, mctx); } catch (e) { out.state = 'stop'; out.msg = e.user ? e.message : null; out.bug = !e.user; } return; }
      if (m.mode === 'moon') { extra.moon = runMoon(ci, mctx); return; }
      var eng = engineOf(m.id, ctx);
      if (!eng) { out.state = 'off'; out.why = K + 'lab.off_missing'; return; }
      var needP = !!fieldOf(eng.form(m.mode), 'period');
      var mPeriod = period;
      if (needP && !period) {
        // 期間を使わない組み合わせの中のタロット1枚(夢の読み解き)は、今日の期間で引く
        mPeriod = Period.resolve('today', { now: now, tz: (ctx.tz || 'Asia/Tokyo') });
      }
      if (needP) { var why = offReason(m, eng, mPeriod); if (why) { out.state = 'off'; out.why = why; return; } }
      var mi = memberInput(m, ci);
      if (m.id === 'seimei' && !mi.name) { out.state = 'off'; out.why = K + 'lab.off_nameNone'; return; }
      if (m.id === 'blood') {
        var b1 = bloodOf(ci.blood, ci.profile), b2 = m.mode === 'aisho' ? bloodOf(ci.blood2, ci.profile2) : 'x';
        if (!b1 || !b2) { out.state = 'off'; out.why = K + 'lab.off_bloodNone'; return; }
      }
      var c2 = {};
      for (var k2 in mctx) if (mctx.hasOwnProperty(k2)) c2[k2] = mctx[k2];
      c2.period = needP ? mPeriod : null;
      try {
        /* 引く占い(タロット・易)は、ひとつずつ占ったときと同じ鍵で、最初の引きをそのまま読む(core/keep.js) */
        if (eng.draws && Keep && H && H.fixedDraw) out.result = Keep.run(H, { method: m.id, mode: m.mode, input: mi, period: c2.period || null, now: now, tz: ctx.tz || Period.defaultTz() }, function (inp) { return eng.run(m.mode, inp, c2); });
        else out.result = eng.run(m.mode, mi, c2);
        if (out.result && out.result.keptAt) out.keptAt = out.result.keptAt;
      }
      catch (e) { out.state = 'stop'; out.msg = e && e.user ? e.message : null; out.bug = !(e && e.user); if (!e || !e.user) out.err = String(e && e.message || e); return; }
      out.result.input = out.result.input || mi;
      // タロットと易: 同じ人・同じ期間・同じ占い方の最初の引き(第1段と同じ鍵)
      if (eng.draws && out.result.score && c2.period && H && H.firstDraw) {
        var fk = firstKey(eng, m, mi, c2.period);
        var first = H.firstDraw(fk);
        if (first) { out.result.score = first.score; out.result.scoreFromFirst = first.at; out.fromFirst = first.at; out.firstSigns = first.signs || null; out.firstOld = first.signs ? null : first.score; }
        else if (H.setFirstDraw) H.setFirstDraw(fk, { score: out.result.score, at: out.result.at || now, signs: out.result.signs });
      }
    });

    // 重ねる(時の運と答えの占いだけ。人そのものは重ねない)
    var lens = members.filter(function (m) { return m.state === 'ok' && m.result && (m.role === 'time' || m.role === 'answer'); });
    var ov = overlayDirs(lens);
    var dates = overlayDates(members, ov, period);
    var els = overlayElements(members, extra);
    var namae = preset === 'namae' ? overlayNamae(members) : null;

    // 総合点数
    var score = null;
    if (P.scored && period) {
      var views = [], mine = {};
      members.forEach(function (m) {
        if (m.state !== 'ok' || m.role !== 'time' || !m.result) return;
        var w = (WEIGHTS[m.id] || {})[period.scale];
        if (!w) return;
        var sc = Reading.scoreOf(m.result.signs);
        if (!sc || sc.flowOnly) return;
        var sv = m.firstSigns ? scoreView(m, m.firstSigns, null, w) : m.firstOld ? scoreView(m, null, m.firstOld, w) : scoreView(m, m.result.signs, null, w);
        views.push(sv);
        mine[m.id] = (m.result.score || sc).total;
      });
      score = scoreOfViews(views, period, mine);
      if (score && members.some(function (m) { return m.fromFirst; })) score.fromFirst = true;
    }

    // 読み(組み合わせの段落)
    var blocks = [], para = Reading.para, block = Reading.block;
    var intro = [];
    if (preset === 'custom' || preset === 'week' || preset === 'today') intro.push(period ? para(K + 'intro.p_' + period.kind, 0.35, null, null) : para(K + 'intro.nontime', 0.35, null, null));
    else intro.push(para(K + 'intro.' + preset, 0.35, null, null));
    /* 重ねられるのは、向きを持つ占い(選ぶ道のタロットは持たない)が2つ以上のときだけ */
    var nLens = ov.ds.length;
    if (preset !== 'aisho' && preset !== 'namae' && preset !== 'mayoi') {
      if (lens.length === 1) intro.push(para(K + 'note.single', 0.2, null, null));
      else if (lens.length >= 2 && nLens < 2) intro.push(para(K + 'note.apart', 0.2, null, null));
    }
    if (members.some(function (m) { return m.role === 'person'; }) && (preset === 'custom')) intro.push(para(K + 'note.person', 0.2, null, null));
    blocks.push(block('intro', null, intro));
    if (nLens >= 2) {
      var pseed = seedOf(now);
      var ap = ov.agree.map(function (a, i) {
        return para(K + 'agree.' + a.th + '.' + (a.d > 0 ? 'up' : 'care') + '.' + (a.n >= 3 ? 'many' : 'two') + '.' + variantOf(pseed, 31, i, AGREE_N), 0.9 + 0.02 * Math.min(a.n, 5), a.th, a.d, { by: a.by, says: saysOf(lens, a.by, a.th, a.d) });
      });
      if (!ap.length && !ov.split.length) ap.push(para(K + 'note.none', 0.3, null, null));
      /* 重なりが無く分かれだけのときは、見出しだけのまとまりを出さない */
      if (ap.length) blocks.push(block('agree', K + 'lab.blockAgree', ap));
      if (ov.split.length) blocks.push(block('split', K + 'lab.blockSplit', ov.split.map(function (s, i) { return para(K + 'split.' + s.th + '.' + s.major + '.' + variantOf(pseed, 32, i, SPLIT_N), 0.72, s.th, null, { up: s.up, care: s.care, says: saysOf(lens, s.up, s.th, 1).concat(saysOf(lens, s.care, s.th, -1)) }); })));
    }
    if (dates.length) blocks.push(block('dates', K + 'lab.blockDates', dates.map(function (d) { return para(K + 'date.' + d.th + '.' + (d.d > 0 ? 'up' : 'care'), 0.8, d.th, d.d, { at: d.at, unit: period.unit, by: d.by }); })));
    if (els.length) blocks.push(block('elements', K + 'lab.blockElements', els.map(function (e) { return para(K + 'el.' + e.side + '.' + e.e, 0.5, null, null, { by: e.by }); })));
    if (namae) blocks.push(block('namae', K + 'lab.blockNamae', namae.map(function (x) { return para(K + x.k, 0.8, null, null, { by: ['seimei', 'shichu'] }); })));
    if (extra.pair) blocks.push(block('pair', K + 'lab.blockPair', [para(K + 'pair.' + extra.pair.rel, 0.85, 'people', null)], 'pair'));
    if (extra.moon) blocks.push(block('moon', K + 'lab.blockMoon', [para('astrology.moonsign.' + SIGNS[extra.moon.sign], 0.7, null, null)], 'moon'));

    var inp = clone(ci);
    if (inp) { delete inp.engines; }
    var summary = (lens.length >= 2 || (score && lens.length >= 1)) ? summaryOf(preset, ov, dates, score, period, now) : null;
    return {
      v: 1, method: 'combo', mode: preset, at: now, period: period, input: inp, summary: summary,
      data: { members: members.map(function (m) { var o = {}; for (var x in m) if (m.hasOwnProperty(x) && x !== 'firstSigns' && x !== 'firstOld') o[x] = m[x]; return o; }), extra: extra },
      blocks: blocks, signs: null, score: score
    };
  }

  /* 組み合わせが出しうる文のキー(試験と文の一覧を作る道具のため) */
  function allKeys() {
    var out = [], i;
    var kinds = Period.KINDS.concat(['custom']);
    for (i = 0; i < kinds.length; i++) out.push(K + 'intro.p_' + kinds[i]);
    ['nontime', 'aisho', 'mayoi', 'namae', 'yume'].forEach(function (x) { out.push(K + 'intro.' + x); });
    ['single', 'apart', 'person', 'none'].forEach(function (x) { out.push(K + 'note.' + x); });
    for (i = 0; i < THEMES.length; i++) {
      var dd, sp, mj, vv, DIRS = ['up', 'care'], SPANS = ['two', 'many'], MAJORS = ['up', 'care', 'even'];
      for (dd = 0; dd < DIRS.length; dd++) for (sp = 0; sp < SPANS.length; sp++) for (vv = 0; vv < AGREE_N; vv++) out.push(K + 'agree.' + THEMES[i] + '.' + DIRS[dd] + '.' + SPANS[sp] + '.' + vv);
      for (mj = 0; mj < MAJORS.length; mj++) for (vv = 0; vv < SPLIT_N; vv++) out.push(K + 'split.' + THEMES[i] + '.' + MAJORS[mj] + '.' + vv);
      out.push(K + 'date.' + THEMES[i] + '.up', K + 'date.' + THEMES[i] + '.care');
    }
    for (i = 0; i < EL_WEST.length; i++) out.push(K + 'el.west.' + EL_WEST[i]);
    for (i = 0; i < EL_EAST.length; i++) out.push(K + 'el.east.' + EL_EAST[i], K + 'namae.fill.' + EL_EAST[i], K + 'namae.same.' + EL_EAST[i]);
    out.push(K + 'namae.none');
    ['kango', 'hiwa', 'sei12', 'sei21', 'koku12', 'koku21'].forEach(function (x) { out.push(K + 'pair.' + x); });
    return out.concat(sumKeys());
  }
  /* 総合の運勢の文のキー(ひとことは無い。1文ずつ) */
  function sumKeys() {
    var out = [], v, b, i;
    function n(base, type, cnt) { for (v = 0; v < (cnt || SUM_N[type]); v++) out.push(K + 'sum.' + base + '.' + v); }
    for (b = 0; b < 5; b++) for (var sp in SPAN_OF) n('open.' + b + '.' + sp, 'open');
    n('open.none', 'open');
    for (i = 0; i < THEMES.length; i++) {
      n('lead.' + THEMES[i] + '.up', 'lead'); n('lead.' + THEMES[i] + '.care', 'lead');
      n('also.' + THEMES[i] + '.up', 'also'); n('also.' + THEMES[i] + '.care', 'also');
      n('split.' + THEMES[i], 'split');
    }
    n('date.up', 'date'); n('date.care', 'date'); n('even', 'even');
    for (b = 0; b < 5; b++) { n('close.' + b, 'close'); n('close.' + b + '.up', 'close', CLOSE_N_DIR); n('close.' + b + '.care', 'close', CLOSE_N_DIR); }
    n('close.none', 'close'); n('close.none.up', 'close', CLOSE_N_DIR); n('close.none.care', 'close', CLOSE_N_DIR);
    return out;
  }

  return {
    id: 'combo', METHODS: METHODS, PRESETS: PRESETS, ORDER: ORDER, CUSTOM_MODE: CUSTOM_MODE, SPREADS: SPREADS, WEIGHTS: WEIGHTS, SIGNS: SIGNS,
    DIR_MIN: DIR_MIN, BOOST_MIN: BOOST_MIN,
    roleOf: roleOf, membersOf: membersOf, usesPeriod: usesPeriod, needsProfile: needsProfile, form: form, check: check, run: run,
    memberInput: memberInput, firstKey: firstKey, fromScore: fromScore, combineVals: combineVals, dominant: dominant, pairRel: pairRel,
    overlayDirs: overlayDirs, overlayDates: overlayDates, overlayElements: overlayElements, allKeys: allKeys, sumKeys: sumKeys, summaryOf: summaryOf, spanOf: spanOf, SUM_N: SUM_N, CLOSE_N_DIR: CLOSE_N_DIR, AGREE_N: AGREE_N, SPLIT_N: SPLIT_N, saysOf: saysOf
  };
});
