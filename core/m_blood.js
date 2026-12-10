/* そよぎ式・複合占い 血液型占いの部品(FukugoM.blood)
   ・血液型(A・B・O・AB)ごとの傾向(mode 'type')と、二人の型の組の付き合い方のヒント(mode 'aisho')を返す。
   ・計算はない。型の確かめと、二人の型を「順番をそろえた組」にする(A-A, A-B, A-O, A-AB, B-B, B-O, B-AB, O-O, O-AB, AB-AB の10組)だけ。
     (A,B)と(B,A)は同じ組になる。型の並びは A, B, O, AB。
   ・血液型占いは時の運ではない。点数は付けない(timeLuck は false。FukugoReading.scoreOf が null を返す)。
     期間も使わない(結果の period は null。ctx.period が何であっても同じ結果になる)。
   ・人の型によい悪いを付けない。しるしのテーマはどれも 0、tone は付けない。
   ・遺伝子型(分かる人だけ): A型は AA か AO、B型は BB か BO。O型(OO)と AB型(AB)は1通りなので選ばない。
     分かるときは、表に出る型の読みに「遺伝子型から見た持ち味」の段落を足す(このアプリの楽しみ方。geno.about に書く)。
     欄 'geno'・'geno2'(choice。初めは 'none')か、プロフィールの bloodGeno(型が同じときだけ)を使う。型と合わない遺伝子型は止める。
   ・文のキーは 'blood.bt.A.general'(型×general/work/people)・'blood.pair.A.B'(10組)・'blood.about'・
     'blood.geno.AO.general'(遺伝子型4つ×3テーマ。ほかに love と rest が各型・各遺伝子型にある=恋愛や大切な人との接し方・つかれたときの休み方)・'blood.geno.about'。
     各段落に .s(ひとこと)を足したキーが、読む長さ「ひとこと」「要点」で使われる。
   ・同じ入力なら、いつも同じ結果。乱数は使わない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./reading.js'));
  else { root.FukugoM = root.FukugoM || {}; root.FukugoM.blood = factory(root.FukugoReading); }
})(this, function (Reading) {
  'use strict';
  var ID = 'blood';
  var TYPES = ['A', 'B', 'O', 'AB'];
  var MODES = ['type', 'aisho'];
  var BT_THEMES = ['general', 'work', 'people'];
  var BT_WEIGHT = { general: 1, work: 0.8, people: 0.8 };
  /* 恋愛や大切な人との接し方(love)と、つかれたときの休み方(rest)。画面のテーマは love と health を使う。
     型の読みでは、それぞれ見出しのついた別のまとまりにする */
  var EXTRA = [
    { id: 'love', th: 'love', w: 0.8, gw: 0.6, block: 'lab.blockLove' },
    { id: 'rest', th: 'health', w: 0.8, gw: 0.6, block: 'lab.blockRest' }
  ];
  /* 遺伝子型。選べるのは A と B の型だけ(O は OO、AB は AB の1通り) */
  var GENO_LIST = ['AA', 'AO', 'BB', 'BO'];
  var GENO_PICK = ['none', 'AA', 'AO', 'BB', 'BO'];
  var GENO_WEIGHT = { general: 0.7, work: 0.6, people: 0.6 };

  function idx(b) { return TYPES.indexOf(b); }
  /* 'a' や ' AB ' や 'Ａ'(全角)や 'A型' も受ける。分からなければ null */
  function norm(b) {
    if (b == null) return null;
    var s = String(b).replace(/\s+/g, '').replace(/[Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).toUpperCase();
    if (s.length > 1 && s.charAt(s.length - 1) === '型') s = s.slice(0, -1);
    return idx(s) >= 0 ? s : null;
  }
  /* 遺伝子型の読み取り。'ao'・'OA'(順番が逆)・全角・数字の 0 も受ける。AA・AO・BB・BO のどれかでなければ null */
  function normGeno(g) {
    if (g == null) return null;
    var s = String(g).replace(/\s+/g, '').replace(/[\uFF21-\uFF3A\uFF41-\uFF5A\uFF10]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).toUpperCase().replace(/0/g, 'O');
    if (s.length > 2 && s.charAt(s.length - 1) === '型') s = s.slice(0, -1);
    if (s === 'OA') s = 'AO';
    if (s === 'OB') s = 'BO';
    return GENO_LIST.indexOf(s) >= 0 ? s : null;
  }
  function typeOfGeno(g) { return g ? g.charAt(0) : null; }
  /* 二人の型を、型の並び(A, B, O, AB)の順にそろえた組にする */
  function pairOf(a, b) { return idx(a) <= idx(b) ? [a, b] : [b, a]; }
  function pairName(a, b) { var p = pairOf(a, b); return p[0] + '.' + p[1]; }

  /* 10組(順番をそろえた組) */
  var PAIRS = [];
  (function () {
    for (var i = 0; i < TYPES.length; i++) for (var j = i; j < TYPES.length; j++) PAIRS.push([TYPES[i], TYPES[j]]);
  })();

  function K(name) { return ID + '.' + name; }
  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }

  /* 欄で選んだ遺伝子型('none' や空は選ばない) */
  function genoField(input, which) {
    var raw = which === 1 ? input.geno : input.geno2;
    if (raw == null || raw === '' || raw === 'none') return null;
    var g = normGeno(raw);
    if (!g) throw new Error('FukugoM.blood: 遺伝子型が AA・AO・BB・BO のどれでもない ' + raw);
    return g;
  }
  /* 型を決める。which=1 は「わたし」、2 は相手。欄で選んだ型が先、なければプロフィールの型、
     どちらも無くて遺伝子型だけ選んであれば、その遺伝子型の表に出る型 */
  function pick(input, which) {
    var raw = which === 1 ? input.blood : input.blood2;
    var prof = which === 1 ? input.profile : input.profile2;
    if (raw != null && raw !== '') {
      var v = norm(raw);
      if (!v) throw new Error('FukugoM.blood: 血液型が A・B・O・AB のどれでもない ' + raw);
      return v;
    }
    var pv = prof ? norm(prof.blood) : null;
    if (pv) return pv;
    var g = genoField(input, which);
    if (g) return typeOfGeno(g);
    throw new Error('FukugoM.blood: 血液型が選ばれていない(' + (which === 1 ? 'blood' : 'blood2') + ')');
  }
  /* 遺伝子型を決める。欄の遺伝子型が先(型と合わなければ止める)、なければプロフィールの bloodGeno(型が同じときだけ)。
     分からなければ null。O型と AB型は選ぶものが無いので null */
  function pickGeno(input, which, type, t) {
    var g = genoField(input, which);
    if (g) {
      if (typeOfGeno(g) !== type) {
        var msg = t ? t(K('lab.errGeno')) : '';
        var err = new Error(msg && msg.charAt(0) !== '[' ? msg : 'FukugoM.blood: 血液型と遺伝子型が合わない ' + type + ' ' + g);
        err.user = true;   // 入力の食い違い(画面はこの文を出すだけで、プログラムの誤りとして記録しない)
        throw err;
      }
      return g;
    }
    var prof = which === 1 ? input.profile : input.profile2;
    var pg = prof ? normGeno(prof.bloodGeno) : null;
    return pg && norm(prof.blood) === type && typeOfGeno(pg) === type ? pg : null;
  }
  /* 遺伝子型の欄(分かる人だけ。初めは「わからない」) */
  function genoFieldDef(id, label) {
    return { id: id, type: 'choice', label: K(label), options: GENO_PICK.map(function (v) { return { v: v, label: K('lab.geno_' + v) }; }), def: 'none', optional: true, note: K('lab.noteGeno') };
  }

  function typeOptions() {
    return TYPES.map(function (b) { return { v: b, label: K('lab.type_' + b) }; });
  }

  /* 入力の欄(docs/stage1_spec.md 10章)。プロフィールの欄は、血液型を選ばないときに使う。
     血液型の欄も optional(選ばなくてよい)。どちらにも型がなければ run() が投げる */
  function form(mode) {
    if (mode === 'type') {
      return [
        { id: 'profile', type: 'profile', label: K('lab.f_profile'), optional: true },
        { id: 'blood', type: 'blood', label: K('lab.f_blood'), options: typeOptions(), def: null, optional: true },
        genoFieldDef('geno', 'lab.f_geno')
      ];
    }
    if (mode === 'aisho') {
      return [
        { id: 'profile', type: 'profile', label: K('lab.f_profile'), optional: true },
        { id: 'blood', type: 'blood', label: K('lab.f_blood'), options: typeOptions(), def: null, optional: true },
        genoFieldDef('geno', 'lab.f_geno'),
        { id: 'profile2', type: 'profile2', label: K('lab.f_profile2'), optional: true },
        { id: 'blood2', type: 'blood2', label: K('lab.f_blood2'), options: typeOptions(), def: null, optional: true },
        genoFieldDef('geno2', 'lab.f_geno2')
      ];
    }
    throw new Error('FukugoM.blood: 知らない占い方 ' + mode);
  }

  function aboutBlock() {
    return Reading.block('about', K('lab.blockAbout'), [Reading.para(K('about'), 0.3, null, null)], null);
  }

  /* しるし。血液型は時の運ではないので、テーマは全部 0・点数なし */
  function signs() {
    return { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false };
  }

  function run(mode, input, ctx) {
    if (MODES.indexOf(mode) < 0) throw new Error('FukugoM.blood: 知らない占い方 ' + mode);
    input = input || {};
    ctx = ctx || {};
    var a = pick(input, 1), b = null, blocks, data, used;
    var ga = pickGeno(input, 1, a, ctx.t), gb = null;
    if (mode === 'type') {
      var ps = BT_THEMES.map(function (th) { return Reading.para(K('bt.' + a + '.' + th), BT_WEIGHT[th], th, null); });
      blocks = [Reading.block('type', K('lab.blockType'), ps, 'drop')];
      EXTRA.forEach(function (x) {
        blocks.push(Reading.block(x.id, K(x.block), [Reading.para(K('bt.' + a + '.' + x.id), x.w, x.th, null)], null));
      });
      if (ga) {
        var gs = BT_THEMES.map(function (th) { return Reading.para(K('geno.' + ga + '.' + th), GENO_WEIGHT[th], th, null); });
        EXTRA.forEach(function (x) { gs.push(Reading.para(K('geno.' + ga + '.' + x.id), x.gw, x.th, null)); });
        gs.push(Reading.para(K('geno.about'), 0.2, null, null));
        blocks.push(Reading.block('geno', K('lab.blockGeno'), gs, null));
      }
      blocks.push(aboutBlock());
      data = { type: a };
      if (ga) data.geno = ga;
      used = { blood: a, profile: clone(input.profile) };
      if (ga) used.geno = ga;
    } else {
      b = pick(input, 2);
      gb = pickGeno(input, 2, b, ctx.t);
      var pr = Reading.block('pair', K('lab.blockPair'), [Reading.para(K('pair.' + pairName(a, b)), 1, 'people', null)], 'pair');
      var each = [Reading.para(K('bt.' + a + '.general'), 0.6, 'general', null)];
      if (ga) each.push(Reading.para(K('geno.' + ga + '.people'), 0.5, 'people', null));
      if (b !== a) each.push(Reading.para(K('bt.' + b + '.general'), 0.6, 'general', null));
      if (gb && gb !== ga) each.push(Reading.para(K('geno.' + gb + '.people'), 0.5, 'people', null));
      blocks = [pr, Reading.block('each', K('lab.blockEach'), each, null)];
      if (ga || gb) blocks.push(Reading.block('geno', K('lab.blockGeno'), [Reading.para(K('geno.about'), 0.2, null, null)], null));
      blocks.push(aboutBlock());
      data = { pair: pairOf(a, b), a: a, b: b };
      if (ga) data.genoA = ga;
      if (gb) data.genoB = gb;
      used = { blood: a, blood2: b, profile: clone(input.profile), profile2: clone(input.profile2) };
      if (ga) used.geno = ga;
      if (gb) used.geno2 = gb;
    }
    var sg = signs();
    return {
      v: 1,
      method: ID,
      mode: mode,
      at: ctx.now != null ? ctx.now : Date.now(),
      period: null,
      input: used,
      data: data,
      blocks: blocks,
      signs: sg,
      score: Reading.scoreOf(sg)
    };
  }

  return { id: ID, modes: MODES.slice(), TYPES: TYPES.slice(), PAIRS: PAIRS.map(function (p) { return p.slice(); }), form: form, run: run,
    pairOf: pairOf, pairName: pairName, normalize: norm, normalizeGeno: normGeno, GENO_LIST: GENO_LIST.slice(), GENO_PICK: GENO_PICK.slice(),
    needs: { type: ['blood'], aisho: ['blood', 'blood2'] } };
});
