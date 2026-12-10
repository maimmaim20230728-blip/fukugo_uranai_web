/* そよぎ式・複合占い 宿曜の部品(FukugoM.sukuyo)
   ・宿曜経(大正蔵 T21 no.1299)の二十七宿と三九の法に沿う。表は data/sukuyo.json(27宿の順・月ごとの朔日の宿・三九の関係)。
   ・本命宿: 生まれた日(その人の暦の日付)を、日本の旧暦(UTC+9、FukugoKoyomi.toLunar)に直し、
     月ごとの朔日の宿(日本で使う表: 正月=室 2月=奎 3月=胃 4月=畢 5月=參 6月=鬼 7月=張 8月=角 9月=氐 10月=心 11月=斗 12月=虛)から日数ぶん進める。
     27宿は牛宿を除く(角から軫の順、番号は 0 から 26)。閏月は同じ番号の月の表で数える(研究の案A。原典に書きは無く、現代の計算ツールの方式)。
     2033年8月25日〜2034年3月19日(日本の暦の日付)は、旧暦の月の名前が天保暦の規則だけでは一つに決まらない時期(いわゆる2033年問題。
     Wikipedia「旧暦2033年問題」で月名が決まらないとされる朔の月 B〜H の7か月)。ここでは冬至を含む月を11月とする決まり(koyomi.js)で出し、
     この期間の生まれ・日の宿には data.unc を立てて、文(note.y2033)で知らせる。月名が変わると宿もずれうるが、値は変えない。
     生まれの日付を旧暦に直すときは、日付の数字そのものを日本の暦に当てる(六曜の部品と同じ)。時刻や時間帯の差は使わない。
   ・関係(三九の法): Aから見たBの関係は、(Bの番号 引く Aの番号) を27で割った余りで、data の relation_by_offset_from_A。
     命・業胎・栄親・友衰・安壊・危成の6つの組と、近・中・遠は、経には無い現代の分け方(文で「今の読み方では」と添える)。
   ・日の宿: その日の旧暦の月日から同じ表で出し、自分の本命宿から見た関係(命・業・胎・栄・衰・安・危・成・壊・友・親)で過ごし方を読む。
     向きは 栄・親 +1、安・成・友 +0.6、危 0、衰 -0.4、壊 -0.6、命・業・胎 -0.3。点数は日の宿(days)だけ。
   ・期間は日の宿(days)だけが使う。半日〜1年ちょっと(scale が halfday・day・days・months)は日ごとに出す。
     10年(decade)は使わない。一生涯(life)は本命宿の読みだけを出す。どちらも点数は付けない。
   ・文は書いておいた文を並べるだけ。同じ入力なら、いつも同じ結果。乱数は使わない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./koyomi.js'), require('./period.js'), require('./reading.js'), require('./files.js'), require('../data/sukuyo.json'));
  } else {
    root.FukugoM = root.FukugoM || {};
    root.FukugoM.sukuyo = factory(root.FukugoKoyomi, root.FukugoPeriod, root.FukugoReading, root.FukugoFiles, null);
  }
})(this, function (Koyomi, Period, Reading, Files, dataInit) {
  'use strict';
  var ID = 'sukuyo';
  var MODES = ['honmei', 'aisho', 'days'];
  var TABLE_PATH = 'data/sukuyo.json';
  var K = ID + '.';
  var MAX_DAYS = 800;
  /* 関係の名前(id)。経の字体(榮・壞)は data にあり、ここでは id に直す */
  var REL_IDS = ['mei', 'gyo', 'tai', 'ei', 'sui', 'an', 'ki', 'sei', 'kai', 'yu', 'shin'];
  var NAME_TO_ID = { '命': 'mei', '業': 'gyo', '胎': 'tai', '榮': 'ei', '衰': 'sui', '安': 'an', '危': 'ki', '成': 'sei', '壞': 'kai', '友': 'yu', '親': 'shin' };
  /* 6つの組 */
  var GROUPS = ['mei', 'gyotai', 'eishin', 'yusui', 'ankai', 'kisei'];
  var GROUP_OF = { mei: 'mei', gyo: 'gyotai', tai: 'gyotai', ei: 'eishin', shin: 'eishin', sui: 'yusui', yu: 'yusui', an: 'ankai', kai: 'ankai', ki: 'kisei', sei: 'kisei' };
  /* 組の中で、番号の小さい方の名前(栄・衰・安・危・業)は 'from'、大きい方(親・友・壊・成・胎)は 'to' の側 */
  var FIRST_ROLE = { gyo: true, ei: true, sui: true, an: true, ki: true };
  var DIRECTED = ['gyotai', 'eishin', 'yusui', 'ankai', 'kisei'];
  /* 日の宿の向き(日の宿の関係ごと) */
  var VAL = { ei: 1, shin: 1, an: 0.6, sei: 0.6, yu: 0.6, ki: 0, sui: -0.4, kai: -0.6, mei: -0.3, gyo: -0.3, tai: -0.3 };
  var FLOW = { mei: 'settle', gyo: 'settle', tai: 'pause', ei: 'expand', sui: 'pause', an: 'settle', ki: 'change', sei: 'advance', kai: 'change', yu: 'connect', shin: 'connect' };
  /* 期間の scale → 見せ方。ここに無い scale(decade・life)は日の宿を使わない */
  var LAYOUT_OF = { halfday: 'cards', day: 'cards', days: 'tiles', months: 'months' };
  var PERIODS = ['halfday', 'today', 'tomorrow', 'week', 'month', '3months', 'halfyear', 'thisyear', 'nextyear', 'lifetime'];
  /* 旧暦の月名が決まらない期間(日本の暦の日付)。2033-08-25(B月の朔)〜2034-03-19(H月の終わり。I月は 2034-03-20 から) */
  var UNC_FROM = [2033, 8, 25], UNC_TO = [2034, 3, 19];
  var T = dataInit;
  var TAB = null;

  function mod27(n) { return ((n % 27) + 27) % 27; }
  function ymdKey(y, m, d) { return y * 10000 + m * 100 + d; }
  /* 旧暦の月名が一つに決まらない期間(2033年問題)の日付か */
  function isUncertain(y, m, d) {
    var k = ymdKey(y, m, d);
    return k >= ymdKey(UNC_FROM[0], UNC_FROM[1], UNC_FROM[2]) && k <= ymdKey(UNC_TO[0], UNC_TO[1], UNC_TO[2]);
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }

  /* ── 表 ── */
  function tab() {
    if (TAB) return TAB;
    if (!T) throw new Error('FukugoM.sukuyo: 表が読まれていない(先に load() を呼ぶ)');
    var first = [null], rel = [], i;
    for (i = 0; i < 12; i++) first.push(T.stars.indexOf(T.first[i]));
    for (i = 0; i < 27; i++) rel.push(NAME_TO_ID[T.relation_by_offset_from_A[i]]);
    TAB = { first: first, rel: rel, dist: T.distance_by_offset.slice() };
    return TAB;
  }

  /* 旧暦の月(1〜12)と日(1〜30)から宿の番号 */
  function starAt(month, day) { return mod27(tab().first[month] + day - 1); }

  function lunarOf(y, m, d) {
    var l = Koyomi.toLunar(y, m, d, 540);
    if (!l) throw new Error('FukugoM.sukuyo: 旧暦に直せない日付 ' + y + '-' + m + '-' + d);
    return { year: l.year, month: l.month, day: l.day, leap: !!l.leap };
  }
  /* 公暦の日付 → { star, lunar } */
  function honmeiOf(y, m, d) {
    var l = lunarOf(y, m, d);
    return { star: starAt(l.month, l.day), lunar: l };
  }

  /* Aの宿(番号)から見たBの宿の関係 */
  function relOf(a, b) {
    var t = tab(), d = mod27(b - a), ab = t.rel[d], ba = t.rel[mod27(a - b)], g = GROUP_OF[ab];
    return {
      offset: d, ab: ab, ba: ba, group: g, dist: t.dist[d],
      roleA: g === 'mei' ? null : (FIRST_ROLE[ab] ? 'from' : 'to'),
      roleB: g === 'mei' ? null : (FIRST_ROLE[ba] ? 'from' : 'to')
    };
  }
  /* Aの宿から見た、27の宿それぞれの関係(宿の番号の順) */
  function ringOf(a) {
    var t = tab(), out = [], i;
    for (i = 0; i < 27; i++) out.push(t.rel[mod27(i - a)]);
    return out;
  }

  /* プロフィール → { star, lunar, y, m, d } */
  function personOf(prof, label) {
    var b = prof && prof.birth;
    if (!b) throw new Error('FukugoM.sukuyo: 生年月日が無い(' + label + ')');
    var y = +b.y, m = +b.m, d = +b.d;
    if (!(y >= 1 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) throw new Error('FukugoM.sukuyo: 生年月日がおかしい(' + label + ')');
    var h = honmeiOf(y, m, d);
    return { star: h.star, lunar: h.lunar, y: y, m: m, d: d, unc: isUncertain(y, m, d) };
  }

  function para(k, w, th, tone) { return Reading.para(K + k, w, th, tone); }

  /* ── 本命宿と二人の相性の読み ── */
  function aboutBlock(extra, leap, unc) {
    var p = [para('about', 0.3, 'general', null)];
    if (extra) p.push(para('note.modern', 0.25, 'general', null));
    p.push(para('note.lunar', 0.2, 'general', null));
    if (leap) p.push(para('note.leap', 0.25, 'general', null));
    if (unc) p.push(para('note.y2033', 0.25, 'general', null));
    return Reading.block('about', K + 'lab.blockAbout', p, null);
  }
  function honmeiBlock(star) {
    var k = 'shuku.' + star;
    return Reading.block('honmei', K + 'lab.blockHonmei', [
      para(k, 1, 'general', null),
      para(k + '.love', 0.8, 'love', null),
      para(k + '.work', 0.8, 'work', null),
      para(k + '.people', 0.8, 'people', null)
    ], 'ring');
  }
  function relKey(r) {
    if (r.group === 'mei' || r.group === 'gyotai') return 'rel.' + r.group;
    return 'rel.' + r.group + '.' + r.dist;
  }

  function runHonmei(input) {
    var me = personOf(input.profile, 'profile');
    var leap = me.lunar.leap, unc = me.unc;
    var sg = { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false };
    return {
      period: null,
      input: { profile: clone(input.profile) },
      data: { a: me, b: null, ring: ringOf(me.star), leap: leap, unc: unc, lifetime: false },
      blocks: [honmeiBlock(me.star), aboutBlock(false, leap, unc)],
      signs: sg
    };
  }

  function runAisho(input) {
    var a = personOf(input.profile, 'profile'), b = personOf(input.profile2, 'profile2');
    var r = relOf(a.star, b.star);
    var blocks = [Reading.block('rel', K + 'lab.blockRel', [para(relKey(r), 1, 'people', null)], 'pair')];
    if (r.group !== 'mei') {
      blocks.push(Reading.block('sideA', K + 'lab.blockSideA', [para('rel.' + r.group + '.' + r.roleA, 0.7, 'people', null)], null));
      blocks.push(Reading.block('sideB', K + 'lab.blockSideB', [para('rel.' + r.group + '.' + r.roleB, 0.7, 'people', null)], null));
    }
    blocks.push(Reading.block('mine', K + 'lab.blockMine', [para('shuku.' + a.star, 0.6, 'general', null)], null));
    if (b.star !== a.star) blocks.push(Reading.block('other', K + 'lab.blockOther', [para('shuku.' + b.star, 0.6, 'general', null)], null));
    var leap = a.lunar.leap || b.lunar.leap;
    var unc = a.unc || b.unc;
    blocks.push(aboutBlock(true, leap, unc));
    return {
      period: null,
      input: { profile: clone(input.profile), profile2: clone(input.profile2) },
      data: { a: a, b: b, rel: r, ring: ringOf(a.star), leap: leap, unc: unc, lifetime: false },
      blocks: blocks,
      signs: { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false }
    };
  }

  /* ── 日の宿 ── */
  /* 期間にかかる日(その人の時間帯の日付)を前から並べる。日付が決まれば宿はどの時間帯でも同じ */
  function dayList(period, me) {
    var tz = period.tz;
    var a = Period.parts(period.start, tz);
    var b = Period.parts(Math.max(period.start, period.end - 1), tz);
    var j0 = Koyomi.jdn(a.y, a.m, a.d), j1 = Koyomi.jdn(b.y, b.m, b.d);
    var t = tab(), out = [];
    for (var j = j0; j <= j1; j++) {
      var g = Koyomi.fromJdn(j);
      var ms = Period.at(g.y, g.m, g.d, 0, 0, tz), end = Period.at(g.y, g.m, g.d + 1, 0, 0, tz);
      if (end <= ms) continue;     // 日付変更線を移して存在しなかった日(Pacific/Apia の 2011-12-30)は数えない
      var l = lunarOf(g.y, g.m, g.d);
      var star = starAt(l.month, l.day);
      out.push({
        y: g.y, m: g.m, d: g.d, wd: (j + 1) % 7, star: star, rel: t.rel[mod27(star - me.star)],
        lm: l.month, ld: l.day, leap: l.leap ? 1 : 0, unc: isUncertain(g.y, g.m, g.d) ? 1 : 0, ms: ms, end: end
      });
    }
    return out;
  }
  /* s〜e(終わりはふくまない)にかかる日の向きの平均。かかった長さで重みを付ける */
  function avgOver(days, s, e) {
    var sum = 0, w = 0, k;
    for (k = 0; k < days.length; k++) {
      var o = Math.min(e, days[k].end) - Math.max(s, days[k].ms);
      if (o > 0) { sum += VAL[days[k].rel] * o; w += o; }
    }
    return w ? sum / w : 0;
  }
  /* s〜e でいちばん長くかかっている日の関係 */
  function mainRel(days, s, e) {
    var tot = {}, k, best = -1, bi = 'mei', i;
    for (k = 0; k < days.length; k++) {
      var o = Math.min(e, days[k].end) - Math.max(s, days[k].ms);
      if (o > 0) tot[days[k].rel] = (tot[days[k].rel] || 0) + o;
    }
    for (i = 0; i < REL_IDS.length; i++) if ((tot[REL_IDS[i]] || 0) > best) { best = tot[REL_IDS[i]] || 0; bi = REL_IDS[i]; }
    return bi;
  }
  /* しるしのこま。日〜週・月〜年は期間のこまのまま。今日・明日・半日(1日の中で宿が変わらない)は日ごとに期間の端で切ったこま */
  function sliceList(period, days) {
    if (period.scale !== 'day' && period.scale !== 'halfday') return period.slices;
    var out = [], i;
    for (i = 0; i < days.length; i++) {
      var s = Math.max(days[i].ms, period.start), e = Math.min(days[i].end, period.end);
      if (e > s) out.push({ start: s, end: e });
    }
    return out.length ? out : period.slices;
  }
  function allThemes(v) {
    var o = Reading.emptyThemes(), i;
    for (i = 0; i < Reading.THEMES.length; i++) o[Reading.THEMES[i]] = v;
    return o;
  }
  function buildSigns(period, days) {
    var slices = [], i, list = sliceList(period, days);
    for (i = 0; i < list.length; i++) {
      var sl = list[i];
      slices.push({ start: sl.start, end: sl.end, themes: allThemes(round3(avgOver(days, sl.start, sl.end))), flow: FLOW[mainRel(days, sl.start, sl.end)] });
    }
    var dates = [];
    for (i = 0; i < days.length; i++) if (VAL[days[i].rel] >= 1) dates.push({ ms: days[i].ms, th: 'general', tone: VAL[days[i].rel], k: K + 'day.' + days[i].rel });
    return {
      themes: allThemes(round3(avgOver(days, period.start, period.end))), flow: FLOW[mainRel(days, period.start, period.end)],
      slices: slices, dates: dates, element: null, timeLuck: true,
      /* 日の宿は日の全体の向きだけを語る(テーマはどれも同じ値)。点数と棒は総合だけ(rated)。
         27日で巡るので、1日と半日だけ点を出し、週と月は日ごとの流れで見せる(flowOnly)。
         3か月以上の期間は、流れも出さず日の一覧で見せる(flowList)。月ごとの棒はほぼ同じ高さで、週ごとの棒が動くのは
         主に期間の端の短い週と、巡りと週の区切りのずれのため(docs/stage1_spec.md 4章) */
      rated: ['general'], flowOnly: period.scale !== 'day' && period.scale !== 'halfday', flowList: period.scale === 'months'
    };
  }
  /* 段落の重み(ひとことで上から選ぶとき用)。その関係の日が多いほど、向きが強いほど大きい */
  function dayWeight(rel, share, way) { return 0.3 + 0.25 * share + 0.15 * Math.abs(VAL[rel]) + (way ? 0.1 : 0); }
  function buildDayBlocks(layout, days, leap, unc) {
    var counts = {}, first = {}, i, order = [];
    for (i = 0; i < days.length; i++) { counts[days[i].rel] = (counts[days[i].rel] || 0) + 1; if (!(days[i].rel in first)) first[days[i].rel] = i; }
    for (i = 0; i < REL_IDS.length; i++) if (counts[REL_IDS[i]]) order.push(REL_IDS[i]);
    if (layout === 'cards') order.sort(function (a, b) { return first[a] - first[b]; });                                    // 日の順
    else order.sort(function (a, b) { return (counts[b] - counts[a]) || (REL_IDS.indexOf(a) - REL_IDS.indexOf(b)); });     // 多い順
    var blocks = [Reading.block('calendar', layout === 'months' ? K + 'lab.blockCalendarMonths' : K + 'lab.blockCalendar', [], 'calendar')];
    for (i = 0; i < order.length; i++) {
      var rel = order[i], share = counts[rel] / days.length;
      blocks.push(Reading.block('d_' + rel,
        layout === 'cards' ? K + 'lab.blockOne_' + rel : K + 'lab.blockMany_' + rel,
        [para('day.' + rel, dayWeight(rel, share, false), 'general', VAL[rel]), para('day.' + rel + '.way', dayWeight(rel, share, true), 'general', VAL[rel])],
        null, layout === 'cards' ? null : { n: counts[rel] }));
    }
    blocks.push(aboutBlock(false, leap, unc));
    return blocks;
  }

  function runDays(input, ctx) {
    var me = personOf(input.profile, 'profile');
    var now = ctx.now != null ? ctx.now : null;
    var period = ctx.period;
    if (!period) {
      var tz0 = ctx.tz || Period.defaultTz();
      period = Period.resolve(input.period || 'today', { now: now != null ? now : Date.now(), tz: tz0, birthMs: Period.at(me.y, me.m, me.d, 12, 0, tz0) });
    }
    var layout = LAYOUT_OF[period.scale] || null;
    var days = layout ? dayList(period, me) : [];
    if (days.length > MAX_DAYS) { layout = null; days = []; }
    var counts = {}, i, leap = me.lunar.leap, unc = me.unc;
    for (i = 0; i < REL_IDS.length; i++) counts[REL_IDS[i]] = 0;
    for (i = 0; i < days.length; i++) { counts[days[i].rel]++; if (days[i].leap) leap = true; if (days[i].unc) unc = true; }
    var life = period.scale === 'life';
    var signs, blocks;
    if (layout) {
      signs = buildSigns(period, days);
      blocks = buildDayBlocks(layout, days, leap, unc);
    } else {
      signs = { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false };
      if (life) blocks = [honmeiBlock(me.star), aboutBlock(false, me.lunar.leap, me.unc)];
      else blocks = [Reading.block('unused', K + 'lab.blockAbout', [para('about', 0.3, 'general', null)], 'unused')];
    }
    return {
      period: period,
      input: { profile: clone(input.profile), period: period.kind },
      data: { a: me, b: null, ring: ringOf(me.star), leap: leap, unc: unc, lifetime: life && !layout, tz: period.tz, scale: period.scale, layout: layout, unused: !layout && !life, days: days, counts: counts },
      blocks: blocks,
      signs: signs,
      _now: now
    };
  }

  /* ── 入力の欄(docs/stage1_spec.md 10章) ── */
  function form(mode) {
    if (mode === 'honmei') return [{ id: 'profile', type: 'profile', label: K + 'lab.f_profile' }];
    if (mode === 'aisho') return [
      { id: 'profile', type: 'profile', label: K + 'lab.f_profile' },
      { id: 'profile2', type: 'profile2', label: K + 'lab.f_profile2' }
    ];
    if (mode === 'days') return [
      { id: 'profile', type: 'profile', label: K + 'lab.f_profile' },
      { id: 'period', type: 'period', label: K + 'lab.f_period', periods: PERIODS.slice(), def: 'today' }
    ];
    throw new Error('FukugoM.sukuyo: 知らない占い方 ' + mode);
  }

  /* 表を読む(ブラウザで一度だけ。Node では最初から入っている)。ctx.files があればそれで読む */
  function load(ctx) {
    if (T) return Promise.resolve();
    var F = (ctx && ctx.files) || Files;
    return F.json(TABLE_PATH).then(function (d) { T = d; TAB = null; });
  }

  function run(mode, input, ctx) {
    if (MODES.indexOf(mode) < 0) throw new Error('FukugoM.sukuyo: 知らない占い方 ' + mode);
    input = input || {};
    ctx = ctx || {};
    var r = mode === 'honmei' ? runHonmei(input) : mode === 'aisho' ? runAisho(input) : runDays(input, ctx);
    var now = ctx.now != null ? ctx.now : (r._now != null ? r._now : (r.period ? r.period.start : Date.now()));
    return {
      v: 1,
      method: ID,
      mode: mode,
      at: now,
      period: r.period,
      input: r.input,
      data: r.data,
      blocks: r.blocks,
      signs: r.signs,
      score: r.signs.timeLuck ? Reading.scoreOf(r.signs) : null
    };
  }

  return {
    id: ID, modes: MODES.slice(), form: form, load: load, run: run,
    needs: { honmei: ['profile'], aisho: ['profile', 'profile2'], days: ['profile', 'period'] },
    isUncertain: isUncertain, UNCERTAIN_FROM: UNC_FROM.slice(), UNCERTAIN_TO: UNC_TO.slice(),
    starAt: starAt, honmeiOf: honmeiOf, relOf: relOf, ringOf: ringOf,
    REL_IDS: REL_IDS.slice(), GROUPS: GROUPS.slice(), DIRECTED: DIRECTED.slice(), VAL: VAL, FLOW: FLOW, PERIODS: PERIODS.slice()
  };
});
