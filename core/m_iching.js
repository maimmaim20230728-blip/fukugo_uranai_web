/* そよぎ式・複合占い 易の部品(FukugoM.iching)
   ・ひとつの問い(mode 'ask')に、卦を立てて答える。立て方は2つ: 筮竹の本筮法('yarrow')とコイン3枚の擲銭法('coins')。
   ・本筮法(朱熹『周易本義』筮儀・『易學啓蒙』明蓍策。繫辭上伝「大衍之數五十、其用四十有九」):
       49本を、1変ごとに「二つに分ける・右から1本を掛ける・左右を4本ずつ数えて余り(1〜4)を除く」。これを3回(3変)で1爻、6爻で卦。
       3変とも掛一をする朱熹の形(初回だけ掛ける近世の形は老陽が出すぎる)。1変の掛扐は5か9、2変と3変は4か8。
       3変のあとに残る本数は 36・32・28・24(4で割って 9老陽・8少陰・7少陽・6老陰)。
       二つに分ける位置は、49本の1本ずつが「左に入る」を2分の1で決める(二項分布。左右とも1本以上、右は掛一のあとにも1本残るように)。
       この分け方だと、6・7・8・9 の出る割合が理屈の 1/16・7/16・5/16・3/16 に、百万分の数ほどの差まで近づく。
       「左の本数を一様に選ぶ」分け方は割合が最大2ポイントほどずれる(二変と三変の4と8の比が1対1からずれるため)ので採らない(tests/m_iching.test.js)。
   ・擲銭法: 3枚の値を3か2とし、合計が 9老陽・8少陰・7少陽・6老陰。割合は 1/8・3/8・3/8・1/8。
       「3と2の組み合わせで 9・8・7・6 になる」ことが朱熹『易學啓蒙』の注にあり、それをもとにした取り決め(銭に3と2を当てることも、背・字のどちらを3にするかも、このアプリの取り決め)。
       重・拆・單・交は本筮法の爻の名で、擲銭の名ではない(擲銭の名として古典で確かめたものではないので、画面にも文にも出さない)。
   ・本卦(6本の線の陰陽)、変わる爻(老陽9と老陰6)、之卦(変わる爻を反対にした卦)。
   ・どの文を読むかは、朱熹『易學啓蒙』考變占の決まり(性理大全書 卷十七):
       三爻変(3本)の乾・坤以外の62卦は、朱熹が乾・坤で示した例から決まりを一般化した実装(啓蒙の卦変図の画像は未確認)。
       0本=本卦の卦辞、1本=その爻辞、2本=二つの爻辞で上を主、3本=本卦と之卦の卦辞(初爻が変わるなら本卦=貞を主、変わらないなら之卦=悔を主)、
       4本=之卦の変わらない二つの爻で下を主、5本=之卦の変わらない爻、6本=乾は用九・坤は用六・ほかは之卦の卦辞。
   ・向きは経文の言葉から決める表(TERM_LIST)。吉・元亨・利 +、凶 −、悔・吝・厲 −0.5、无咎 0 など。同じ文なら同じ向き。
   ・点数あり(timeLuck は true)。主に読む文の向きを強く、本卦と之卦の向きをあわせる。変わる爻があるときは、期間の前半は本卦、後半は之卦の気配に寄せる。
     テーマは、選んだテーマと総合を強く、ほかは半分。元素は東洋(本卦の上下の八卦の五行)。
   ・引く占い(draws)。乱数は ctx.rand(FukugoRandom の形か、0以上1未満を返す関数)。同じ乱数の並びなら同じ結果。
     input.lines(6本の値 6〜9)があるときは引かずにそのまま使う(履歴から開き直しても変わらない)。
   ・読み込む表: data/iching.json(tools/build_iching_data.js が data/sources/zhouyi.json から作る)。ブラウザでは load() で読む。
   ・文は書いておいた文を並べるだけ。文のキーは i18n_src/keys/iching.json。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./reading.js'), require('./period.js'), require('./files.js'), require('./random.js'), require('./profile.js'), require('../data/iching.json'));
  } else {
    root.FukugoM = root.FukugoM || {};
    root.FukugoM.iching = factory(root.FukugoReading, root.FukugoPeriod, root.FukugoFiles, root.FukugoRandom, root.FukugoProfile, null);
  }
})(this, function (Reading, Period, Files, Random, Profile, dataInit) {
  'use strict';
  var ID = 'iching';
  var MODES = ['ask'];
  var DATA_PATH = 'data/iching.json';
  var THEMES = ['general', 'love', 'work', 'money', 'health', 'people'];
  var HOWS = ['yarrow', 'coins'];
  var STALKS = 49;
  var OTHER_THEME_SHARE = 0.5;
  var SUB_WEIGHT = 0.6;
  var TILT = 0.5;

  /* ── 経文の言葉の向き(表。長い言葉を先に引く) ── */
  var TERM_LIST = [
    ['无不利', 1.2], ['无攸利', -0.6], ['不利', -0.6], ['元亨', 1.2], ['大吉', 3], ['元吉', 3], ['悔亡', 0.5], ['无悔', 0.3],
    ['无咎', 0], ['无譽', 0], ['吉', 1.2], ['亨', 1], ['利', 0.6], ['凶', -1.5], ['悔', -0.5], ['吝', -0.5], ['厲', -0.5],
    ['咎', -0.7], ['眚', -0.7], ['災', -0.8]
  ];
  var TERMS = TERM_LIST.map(function (x, i) { return { t: x[0], v: x[1], o: i }; }).sort(function (a, b) { return (b.t.length - a.t.length) || (a.o - b.o); });

  function tanh(x) { var e = Math.exp(2 * x); return (e - 1) / (e + 1); }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  /* 引くときの字のならし: 無→无、恆→恒、於→于(無と无は同じに扱う) */
  function normText(s) {
    return String(s == null ? '' : s).replace(/無/g, '无').replace(/恆/g, '恒').replace(/於/g, '于');
  }

  /* 文の向きの元の値(言葉の向きの合計を、なだらかに -2〜+2 に収める) */
  function toneRaw(s) {
    var rest = normText(s), sum = 0, i, idx;
    for (i = 0; i < TERMS.length; i++) {
      idx = rest.indexOf(TERMS[i].t);
      while (idx >= 0) {
        sum += TERMS[i].v;
        rest = rest.slice(0, idx) + '#' + rest.slice(idx + TERMS[i].t.length);
        idx = rest.indexOf(TERMS[i].t);
      }
    }
    return 2 * tanh(sum / 2);
  }
  /* 0.5きざみにした向き(文の一覧の tone と同じ値) */
  function toneOf(s) {
    var r = Math.round(toneRaw(s) * 2) / 2;
    return r === 0 ? 0 : r;
  }

  /* ── 表(data/iching.json) ── */
  var D = null, HEX = null, TRI = {}, BYLINES = {};
  function setData(d) {
    if (!d || !d.hex || d.hex.length !== 64 || !d.trigrams || d.trigrams.length !== 8) throw new Error('FukugoM.iching: 表(' + DATA_PATH + ')の形がおかしい');
    var i;
    D = d; HEX = d.hex; TRI = {}; BYLINES = {};
    for (i = 0; i < d.trigrams.length; i++) TRI[d.trigrams[i].id] = d.trigrams[i];
    for (i = 0; i < 64; i++) BYLINES[HEX[i].lines.join('')] = HEX[i].n;
  }
  if (dataInit) setData(dataInit);
  function need() { if (!D) throw new Error('FukugoM.iching: 表(' + DATA_PATH + ')がまだ読まれていない(load を先に)'); }
  function load(ctx) {
    if (D) return Promise.resolve();
    var files = ctx && ctx.files ? ctx.files : Files;
    return files.json(DATA_PATH).then(function (d) { setData(d); });
  }

  function hexByLines(lines) { need(); var n = BYLINES[lines.join('')]; return n || null; }
  /* 卦の名前(経文の字体。无と無、恒と恆は同じに扱う)から番号。なければ null */
  function hexByName(name) {
    need();
    var q = normText(name), i;
    for (i = 0; i < 64; i++) if (normText(HEX[i].name) === q) return HEX[i].n;
    return null;
  }
  function textOf(n, kind, pos) {
    var h = HEX[n - 1];
    if (kind === 'gua') return h.gua;
    if (kind === 'yong') return h.yong;
    return h.yao[pos - 1];
  }
  function guaTone(n) { return toneOf(HEX[n - 1].gua); }

  /* ── 乱数(FukugoRandom の形 { int, bool } か、0以上1未満を返す関数) ── */
  function makeRand(r) {
    if (typeof r === 'function') return { int: function (n) { return Math.floor(r() * n); }, bool: function () { return r() < 0.5; } };
    if (r && typeof r.int === 'function' && typeof r.bool === 'function') return r;
    if (Random && typeof Random.bool === 'function') return Random;
    throw new Error('FukugoM.iching: 乱数の部品(ctx.rand)がない');
  }

  /* ── 本筮法 ── */
  /* n本を二つに分けたときの左の本数。1本ずつが2分の1で左に入る(二項分布)。左は1本以上、右は2本以上(掛一のあとにも残る) */
  function splitStalks(n, rand) {
    for (;;) {
      var left = 0, i;
      for (i = 0; i < n; i++) if (rand.bool()) left++;
      if (left >= 1 && left <= n - 2) return left;
    }
  }
  /* 1爻: 3変。{ value(6〜9), hang: [3変の掛扐の数], rest(残りの本数) } */
  function yarrowLine(rand) {
    var n = STALKS, hang = [], c;
    for (c = 0; c < 3; c++) {
      var left = splitStalks(n, rand);
      var right = n - left - 1;              // 右の山から1本を掛ける(掛一)
      var rl = left % 4 || 4, rr = right % 4 || 4;   // 4本ずつ数えた余り(割り切れたら4)
      var h = 1 + rl + rr;                   // 掛扐の数
      hang.push(h);
      n -= h;
    }
    return { value: n / 4, hang: hang, rest: n };
  }
  /* ── 擲銭法 ── */
  function coinsLine(rand) {
    var coins = [], i, sum = 0;
    for (i = 0; i < 3; i++) { var c = rand.bool() ? 3 : 2; coins.push(c); sum += c; }
    return { value: sum, coins: coins };
  }
  /* 6爻(初爻から上爻へ)。{ lines: [6本の値], cast: 記録 } */
  function castLines(how, rand) {
    var vals = [], log = [], i;
    for (i = 0; i < 6; i++) {
      var r = how === 'coins' ? coinsLine(rand) : yarrowLine(rand);
      vals.push(r.value);
      log.push(how === 'coins' ? { coins: r.coins, value: r.value } : { hang: r.hang, rest: r.rest, value: r.value });
    }
    return { lines: vals, cast: { how: how, lines: log } };
  }
  function validLines(a) {
    if (!a || a.length !== 6) return false;
    for (var i = 0; i < 6; i++) if (!(a[i] === 6 || a[i] === 7 || a[i] === 8 || a[i] === 9)) return false;
    return true;
  }

  /* ── 本卦・之卦 ── */
  function isYang(v) { return v === 7 || v === 9; }
  function benLines(vals) { return vals.map(function (v) { return isYang(v) ? 1 : 0; }); }
  function zhiLines(vals) { return vals.map(function (v) { return v === 9 ? 0 : (v === 6 ? 1 : (isYang(v) ? 1 : 0)); }); }

  /* ── どの文を読むか(朱熹『易學啓蒙』考變占) ── */
  /* 返す: { n(変わる爻の数), changed(位の並び), items: [{ side, hex, kind, pos, main, yang, text, tone }] }。主に読む文が先 */
  function planReading(vals, ben, zhi) {
    need();
    var C = [], U = [], p;
    for (p = 1; p <= 6; p++) { if (vals[p - 1] === 9 || vals[p - 1] === 6) C.push(p); else U.push(p); }
    var n = C.length, t = [];
    function item(side, hex, kind, pos, main) {
      var h = HEX[hex - 1];
      return {
        side: side, hex: hex, kind: kind, pos: pos, main: main,
        yang: kind === 'gua' ? null : (kind === 'yong' ? (hex === 1 ? 1 : 0) : h.lines[pos - 1]),
        text: textOf(hex, kind, pos), tone: toneOf(textOf(hex, kind, pos))
      };
    }
    if (n === 0) t.push(item('ben', ben, 'gua', 0, true));
    else if (n === 1) t.push(item('ben', ben, 'yao', C[0], true));
    else if (n === 2) { t.push(item('ben', ben, 'yao', C[1], true)); t.push(item('ben', ben, 'yao', C[0], false)); }
    else if (n === 3) {
      if (C[0] === 1) { t.push(item('ben', ben, 'gua', 0, true)); t.push(item('zhi', zhi, 'gua', 0, false)); }   // 初爻が変わる=本卦が貞(主)
      else { t.push(item('zhi', zhi, 'gua', 0, true)); t.push(item('ben', ben, 'gua', 0, false)); }              // 初爻が変わらない=之卦が悔(主)
    }
    else if (n === 4) { t.push(item('zhi', zhi, 'yao', U[0], true)); t.push(item('zhi', zhi, 'yao', U[1], false)); }
    else if (n === 5) t.push(item('zhi', zhi, 'yao', U[0], true));
    else {
      if (ben === 1 || ben === 2) t.push(item('ben', ben, 'yong', 7, true));
      else t.push(item('zhi', zhi, 'gua', 0, true));
    }
    return { n: n, changed: C, items: t };
  }

  /* ── 文の組み立て ── */
  function K(name) { return ID + '.' + name; }
  function suffix(it) { return it.kind === 'gua' ? 'gua' : String(it.pos); }

  function buildBlocks(plan, ben, zhi, theme) {
    var used = {};
    function add(list, key, w, th, tone) {
      if (used[key]) return;
      used[key] = true;
      list.push(Reading.para(K(key), w, th, tone));
    }
    var origin = [], focus = [], now = [], toward = [], i, j, it;
    for (i = 0; i < plan.items.length; i++) {
      it = plan.items[i];
      var base = it.hex + '.' + suffix(it);
      origin.push(Reading.para(K('src.' + base), it.main ? 0.5 : 0.4, null, null));
      origin.push(Reading.para(K('yaku.' + base), it.main ? 0.5 : 0.4, null, null));
    }
    for (i = 0; i < plan.items.length; i++) {
      it = plan.items[i];
      if (it.kind === 'gua') {
        add(focus, 'hex.' + it.hex + '.' + theme, it.main ? 1 : 0.75, theme, it.tone);
        if (theme !== 'general') add(focus, 'hex.' + it.hex + '.general', it.main ? 0.65 : 0.5, 'general', it.tone);
      } else {
        add(focus, 'yao.' + it.hex + '.' + it.pos, it.main ? 1 : 0.75, 'general', it.tone);
      }
    }
    /* 本卦と之卦のテーマ別の読み: 選んだテーマと総合だけ。総合を選んだときは6つとも(関係のないテーマを混ぜない) */
    var order = [theme], th;
    if (theme !== 'general') order.push('general');
    else for (j = 0; j < THEMES.length; j++) if (order.indexOf(THEMES[j]) < 0) order.push(THEMES[j]);
    for (j = 0; j < order.length; j++) {
      th = order[j];
      add(now, 'hex.' + ben + '.' + th, th === theme ? 0.9 : (th === 'general' ? 0.6 : 0.3), th, guaTone(ben));
    }
    if (plan.n > 0) {
      for (j = 0; j < order.length; j++) {
        th = order[j];
        add(toward, 'hex.' + zhi + '.' + th, th === theme ? 0.8 : (th === 'general' ? 0.5 : 0.25), th, guaTone(zhi));
      }
    }
    var blocks = [
      Reading.block('figure', K('lab.blockFigure'), [], 'hexagram', null),
      Reading.block('origin', K('lab.blockRead_' + plan.n), origin, 'origin', null),
      Reading.block('focus', K('lab.blockFocus'), focus, null, null)
    ];
    if (now.length) blocks.push(Reading.block('now', K('lab.blockNow'), now, null, null));
    if (toward.length) blocks.push(Reading.block('toward', K('lab.blockToward'), toward, null, null));
    return blocks;
  }

  /* ── しるし ── */
  function flowOf(tone) { return tone >= 1 ? 'advance' : (tone <= -0.5 ? 'pause' : 'settle'); }

  function buildSigns(period, plan, ben, zhi, theme) {
    var b = guaTone(ben), z = guaTone(zhi), n = plan.n, i, sw = 0, st = 0;
    for (i = 0; i < plan.items.length; i++) { var w = plan.items[i].main ? 1 : SUB_WEIGHT; st += w * plan.items[i].tone; sw += w; }
    var T = sw ? st / sw : 0;
    var G = n === 0 ? b : clamp(0.65 * T + 0.35 * (b + z) / 2, -2, 2);
    var tilt = n === 0 ? 0 : TILT * (z - b);          // 期間の前半は本卦、後半は之卦の気配
    function themesAt(v) {
      var o = Reading.emptyThemes(), j;
      for (j = 0; j < THEMES.length; j++) o[THEMES[j]] = round3((THEMES[j] === 'general' || THEMES[j] === theme) ? v : v * OTHER_THEME_SHARE);
      return o;
    }
    var slices = [], list = period.slices || [], N = list.length;
    for (i = 0; i < N; i++) {
      var f = (i + 0.5) / N;
      var v = clamp(G + tilt * (f - 0.5), -2, 2);
      slices.push({ start: list[i].start, end: list[i].end, themes: themesAt(v), flow: n === 0 ? flowOf(G) : flowOf(f < 0.5 ? b : z) });
    }
    var h = HEX[ben - 1], el = { system: 'east', wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    el[TRI[h.lower].wuxing]++; el[TRI[h.upper].wuxing]++;
    return {
      themes: themesAt(G), flow: n === 0 ? flowOf(G) : 'change', slices: slices.length ? slices : null,
      dates: null, element: el, timeLuck: true,
      /* 易は一つの問いに一つの答えを出す。テーマの値は「選んだテーマか、そうでないか」の違いしかないので、棒は出さず総合だけ(rated)。
         点の大きさは、全部のテーマの平均で出していた今までの点と同じになるように倍率(gain)でそろえる(点の散らばりは変えない。丸めの境目で1点ずれることがある) */
      rated: ['general'], gain: Reading.meanThemes(themesAt(1), null)
    };
  }

  /* ── 入力の欄 ── */
  function themeOptions() { return THEMES.map(function (t) { return { v: t, label: K('lab.theme_' + t) }; }); }
  function form(mode) {
    if (mode !== 'ask') throw new Error('FukugoM.iching: 知らない占い方 ' + mode);
    return [
      { id: 'question', type: 'text', label: K('lab.f_question'), ph: K('lab.ph_question'), max: 80, def: '', optional: true },
      { id: 'theme', type: 'choice', label: K('lab.f_theme'), options: themeOptions(), def: 'general' },
      { id: 'period', type: 'period', label: K('lab.f_period'), def: 'month' },
      { id: 'how', type: 'choice', label: K('lab.f_how'), options: [{ v: 'yarrow', label: K('lab.how_yarrow') }, { v: 'coins', label: K('lab.how_coins') }], def: 'yarrow', note: K('lab.f_howNote') },
      { id: 'profile', type: 'profile', label: K('lab.f_profile'), optional: true }
    ];
  }

  function periodKindOf(v) {
    if (typeof v === 'string') return v;
    if (v && typeof v.kind === 'string') return v.kind;
    return 'month';
  }

  function run(mode, input, ctx) {
    if (mode !== 'ask') throw new Error('FukugoM.iching: 知らない占い方 ' + mode);
    need();
    input = input || {}; ctx = ctx || {};
    var now = ctx.now != null ? ctx.now : Date.now();
    var theme = input.theme == null || input.theme === '' ? 'general' : input.theme;
    if (THEMES.indexOf(theme) < 0) throw new Error('FukugoM.iching: 知らないテーマ ' + theme);
    var how = input.how == null || input.how === '' ? 'yarrow' : input.how;
    if (HOWS.indexOf(how) < 0) throw new Error('FukugoM.iching: 知らない立て方 ' + how);
    var question = input.question == null ? '' : String(input.question).replace(/^\s+|\s+$/g, '').slice(0, 80);
    var period = ctx.period;
    if (!period) {
      var kind = periodKindOf(input.period);
      if (kind === 'custom') kind = 'month';
      var opt = { now: now, tz: ctx.tz || Period.defaultTz() };
      if (input.profile && Profile && input.profile.birth) opt.birthMs = Profile.birthMs(input.profile);
      period = Period.resolve(kind, opt);
    }
    var vals, cast;
    if (validLines(input.lines)) { vals = input.lines.slice(); cast = input.cast ? clone(input.cast) : null; }
    else { var c = castLines(how, makeRand(ctx.rand)); vals = c.lines; cast = c.cast; }
    var bl = benLines(vals), zl = zhiLines(vals);
    var ben = hexByLines(bl), zhi = hexByLines(zl);
    var plan = planReading(vals, ben, zhi);
    var signs = buildSigns(period, plan, ben, zhi, theme);
    var bh = HEX[ben - 1], zh = HEX[zhi - 1];
    return {
      v: 1, method: ID, mode: 'ask', at: now, period: period,
      input: { theme: theme, how: how, question: question, period: period.kind, profile: clone(input.profile), lines: vals.slice(), cast: clone(cast) },
      data: {
        how: how, theme: theme, lines: vals.slice(), cast: clone(cast),
        ben: ben, zhi: zhi, benLines: bl, zhiLines: zl, changed: plan.changed.slice(), n: plan.n,
        tri: { ben: [bh.lower, bh.upper], zhi: [zh.lower, zh.upper] },
        reading: { n: plan.n, items: clone(plan.items) }
      },
      blocks: buildBlocks(plan, ben, zhi, theme), signs: signs,
      score: Reading.scoreOf(signs)
    };
  }

  return {
    id: ID, modes: MODES.slice(), draws: true, needs: { ask: ['question', 'period'] },
    form: form, load: load, run: run,
    /* 試験や文の一覧づくりに使う内側の部品 */
    toneOf: toneOf, toneRaw: toneRaw, normText: normText, hexByName: hexByName, hexByLines: hexByLines, textOf: textOf,
    planReading: planReading, castLines: castLines, yarrowLine: yarrowLine, coinsLine: coinsLine, splitStalks: splitStalks, makeRand: makeRand,
    data: function () { return D; }, TERM_LIST: TERM_LIST, THEMES: THEMES.slice(), HOWS: HOWS.slice()
  };
});
