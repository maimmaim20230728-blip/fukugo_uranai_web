/* そよぎ式・複合占い タロットの部品(FukugoM.tarot)
   ・78枚(大アルカナ22・小アルカナ56)を、端末の乱数(ctx.rand = FukugoRandom の形)で混ぜて引く。
     混ぜ方は Fisher-Yates(FukugoRandom.shuffle)。逆位置は設定 tarotReversed が true のとき、1枚ごとに bool() で決める。
     ctx.rand が関数(0以上1未満を返す)でも動く。同じ乱数の並びなら、いつも同じ引き。
   ・占い方(mode): one(1枚引き)・three(3枚引き)・soyogi5(そよぎ式5枚引き。0.5.4 から。今の3枚・アドバイス1枚・残った束のいちばん下の1枚=ボトムカードで深層心理)・choice(選ぶ道。2〜4つ。2つなら昔からの二者択一の5枚)・celtic(ケルト十字)・horoscope(ホロスコープ展開)。
     選ぶ道は 今の自分(1枚目)+ 道ごとの近い流れ(2枚目から道の数だけ)+ 道ごとのその先(そのあと道の数だけ)。どの道も同じ枚数・同じ重みで、順位は付けない。
     位置とケルト十字の位置の意味は、Waite『The Pictorial Key to the Tarot』(1910)第3部の § 7 に沿う。
   ・引いた結果は input.draw に入れて返す。input.draw を渡すと、引き直さずにその並びで読む(履歴から開き直すとき・試験)。
   ・読み(blocks)の順: 引いたカードの図(spread) → 自分を表すカード(sig・celtic で選んだとき) → 全体の空気(air・3枚以上・二者択一は出さない) →
     位置ごと(pos1…: 位置の枠の文 frame.・カードの文 card.<id>.<up|rev>.<テーマ>・原典の訳 pkt.) →
     組の読み(pairs・celtic) → 同じ位が重なったとき(rec・Waite §5・同数は正位置の列・二者択一は A の道と B の道を別々に数える) → まとめ(sum・3枚以上で one と choice 以外)。
   ・向き(tone)は data/tarot_tone.json(78枚×正逆×6テーマ・-2〜+2)。位置の重みで平均し、表の平均を 0 に引いて、1枚のときの広がりに戻したものを、しるしのテーマにする
     (枚数が多い展開でも、点とまとめの段が一か所に固まらないように。themeMeans)。
     点数は時の運のときだけ(timeLuck)。choice(二者択一)は点数なし・しるし(テーマ・流れ・元素)は「今の自分(1枚目)」だけで出す。
   ・期間のボタンはどの期間でも出す(その期間についての問いとして引く)。生まれ年を使わないので一生涯は出さない。
   ・渡された引き(input.draw)に逆位置の札があれば、設定 tarotReversed が false でも逆位置ありとして読む(data.reversedOn も true)。
   ・「ひとこと」は重みの大きい文の1行ずつ。1枚引きはカードの文と位置の枠の文の2行だけ(足りない行は出さない)。
   ・元素(西洋): ワンド=火・カップ=水・ソード=風・ペンタクル=地(大アルカナは数えない)。
   ・ケルト十字の「自分を表すカード」(significator)は、選んだら山から抜く(Waite の手順)。読みの札には数えない。
   ・4元素の組み合わせ(Elemental Dignities): The Equinox Vol. I No. 8 (1912) p.206「OF THE DIGNITIES」の文面に沿う(スートと元素は p.147)。
     一列に並ぶ展開(3枚引き・ケルト十字の右の柱 7〜10・ホロスコープ展開の12枚の輪)だけで、小アルカナ(コートカードを含む)の両隣を見る。
     元の文どおり: 両隣が同じスート=大きく強まる・両隣が敵対(ソードとペンタクル・ワンドとカップ)=大きく弱まる・両隣どうしが敵対なら真ん中はほとんど影響を受けない。
     このアプリの取り決め(元の文は両側がそろったときだけ書いている): 片側だけ同じスートなら少し強まる・片側だけ敵対なら少し弱まる・
     同じスートと敵対が1枚ずつなら打ち消し・端のカード(隣が1枚)は少しの段まで・友好の組と水と地は中立・大アルカナは関わらない。
     強さの倍率は、そのカードの段落の重み(w)としるしの向きの値(tone)に掛ける(1.5・1.25・1・0.75・0.5)。読みは rel.ed.* の短い段落(影響があるときだけ)。
     段落のキーは rel.ed.<strongBig|strong|weak|weakBig>.<wands|cups|swords|pentacles>(そのカードのスートごと)と rel.ed.calm(1本)。
     カードの名前・スート・元素・敵対するスートは文に差し込まず、文の中に書き込む(core/i18n.js の決まり。段落はカードの文のすぐあとに付くので、本文は「この札」で指す。ひとことはスートの名前で指す)。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var tone0 = null;
    try { tone0 = require('../data/tarot_tone.json'); } catch (e) { tone0 = null; }
    var dict0 = null;
    try { dict0 = require('../data/qread_ja.json'); } catch (e) { dict0 = null; }
    module.exports = factory(require('./reading.js'), require('./random.js'), require('./files.js'), require('./period.js'), tone0, function () { return require('./tarot_ask.js'); }, dict0);
  } else {
    root.FukugoM = root.FukugoM || {};
    root.FukugoM.tarot = factory(root.FukugoReading, root.FukugoRandom, root.FukugoFiles, root.FukugoPeriod, null, function () { return root.FukugoTarotAsk; }, null);
  }
})(this, function (Reading, Random, Files, Period, toneInit, askOf, dictInit) {
  'use strict';
  var ID = 'tarot';
  var TONE_PATH = 'data/tarot_tone.json';
  var T = toneInit;                       // { v, themes, t: { id: [[上6], [逆6]] } }
  var THEMES = Reading.THEMES;
  var SUITS = ['wands', 'cups', 'swords', 'pents'];
  var RANK_NAMES = ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'page', 'knight', 'queen', 'king'];
  var MODES = ['one', 'three', 'soyogi5', 'choice', 'celtic', 'horoscope', 'ask', 'animal'];
  /* 動物の気持ち('animal'。0.5.0 から): 一緒に暮らす動物の、今の気持ち・してほしいこと・あなたへの思いの3枚。
     札の文は qtarot の役 ani_feel・ani_want・ani_you。組み立ては問いを書いて占うと同じ core/tarot_ask.js(input.animal)。
     問いは書かなくてもよい(強いつらさや気をつける問いの見分けにだけ使う。読みの文には入らない) */
  /* 問いを書いて占う('ask'。0.4.0 から): 読み取りは core/qread.js、札の並べ方と読みは core/tarot_ask.js。
     辞書(data/qread_ja.json)と、時期の札の向きの値(data/qtarot_ev.json)は load で一緒に読む */
  var DICT_PATH = 'data/qread_ja.json', EV_PATH = 'data/qtarot_ev.json';
  var DICT = dictInit, MAX_ASK = 200;
  /* ホロスコープ展開: 12のハウスが、どのテーマを読むか(13枚目は全体の鍵で general) */
  var HOUSE_THEMES = ['general', 'money', 'people', 'general', 'love', 'work', 'love', 'money', 'general', 'work', 'people', 'health'];
  /* ケルト十字の組(Waite の番号で 3=冠・4=下・5=後ろ・6=前) */
  var PAIRS = [[1, 2], [3, 4], [5, 6], [7, 10], [8, 9]];
  var MAX_Q = 100, MAX_OPT = 20;

  /* 4元素の組み合わせ(Elemental Dignities)。敵対: ソードとペンタクル・ワンドとカップ(The Equinox Vol. I No. 8 p.206)。
     友好(ソードとカップ・ソードとワンド・ワンドとペンタクル)と、書かれていない水と地(カップとペンタクル)は効き目が書かれていないので中立 */
  var FOE = { wands: 'cups', cups: 'wands', swords: 'pents', pents: 'swords' };
  var ED_MULT = { strongBig: 1.5, strong: 1.25, none: 1, calm: 1, weak: 0.75, weakBig: 0.5 };
  var ED_LEVELS = ['strongBig', 'strong', 'weak', 'weakBig', 'calm'];            // 段落を足す段(影響が無い none は足さない)
  /* 読みの段落のキーに付けるスートの名前(rel.ed.<段>.<これ>)。スートが決まれば元素(ワンド=火・カップ=水・ソード=風・ペンタクル=地)と敵対するスートも決まるので、
     文の中に書き込む(名前を文に差し込まない)。calm(両隣がたがいに敵対)だけは名前が要らないので1本 */
  var ED_SUIT_KEY = { wands: 'wands', cups: 'cups', swords: 'swords', pents: 'pentacles' };
  /* 一列に並ぶ展開(カードの番号は 0 始まり)。ring は端がつながる輪(ホロスコープ展開の12枚。13枚目は外) */
  var ED_LINES = {
    three: [{ idx: [0, 1, 2], ring: false }],
    soyogi5: [{ idx: [0, 1, 2], ring: false }],          // そよぎ式5枚引きの、横に並ぶ今の3枚
    celtic: [{ idx: [6, 7, 8, 9], ring: false }],
    horoscope: [{ idx: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], ring: true }]
  };
  var ED_W = 0.5;                                                                 // 読みの段落の重み(カードの文より軽く)

  /* 期間のボタン: タロットはどの期間でも「その期間についての問い」として引く(設計書 5-5)ので、点数のある占い方は全部同じ。
     生まれ年を使わないので 'lifetime'(一生涯)は出さない('decade' は出す。同じ引きなので年ごとの点は平らな線になる) */
  var PERIODS = ['halfday', 'today', 'tomorrow', 'week', 'month', '3months', 'halfyear', 'thisyear', 'nextyear', 'decade'];
  var SPREADS = {
    one: { n: 1, weights: [1], timeLuck: true, def: 'today', periods: PERIODS },
    three: { n: 3, weights: [0.8, 1.4, 1.0], timeLuck: true, def: 'week', periods: PERIODS },
    /* そよぎ式5枚引き: 今の3枚は同じ重さ・アドバイス・ボトムカード(深層心理)。bottom は束のいちばん下から開く枚数 */
    soyogi5: { n: 5, weights: [1.2, 1.2, 1.2, 1.0, 0.9], timeLuck: true, def: 'today', periods: PERIODS, bottom: 1 },
    choice: { n: 5, weights: [1, 1, 1, 1.2, 1.2], timeLuck: false, def: null, periods: null },
    celtic: { n: 10, weights: [1.5, 1, 1, 0.8, 0.6, 1.5, 1, 0.9, 0.9, 1.5], timeLuck: true, def: 'month', periods: PERIODS },
    horoscope: { n: 13, weights: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5], timeLuck: true, def: 'thisyear', periods: PERIODS }
  };
  /* 二者択一の2つの道(1 は今の自分で、どちらの道にも入る): A の道 = 1・2・4 枚目、B の道 = 1・3・5 枚目 */
  var CHOICE_SIDES = [[0, 1, 3], [0, 2, 4]];
  /* 選ぶ道(choice)は2〜4つ(0.3.0 から)。道の数は input.ways。無ければ渡された引きの枚数(5・7・9)から、それも無ければ2つ */
  var WAYS = [2, 3, 4], OPTS = ['optA', 'optB', 'optC', 'optD'];
  function waysOf(input) {
    var w = input && input.ways != null ? +input.ways : NaN;
    if (WAYS.indexOf(w) >= 0) return w;
    var dl = input && input.draw && input.draw.length;
    return dl === 7 ? 3 : (dl === 9 ? 4 : 2);
  }
  function choiceSpread(k) {
    if (k === 2) return SPREADS.choice;
    var w = [1], i;
    for (i = 0; i < k; i++) w.push(1);
    for (i = 0; i < k; i++) w.push(1.2);
    return { n: 1 + 2 * k, weights: w, timeLuck: false, def: null, periods: null };
  }
  /* 道ごとの札の番号(0 始まり): 今の自分・その道の近い流れ・その道の先 */
  function choiceSides(k) {
    if (k === 2) return CHOICE_SIDES;
    var out = [], j;
    for (j = 0; j < k; j++) out.push([0, 1 + j, 1 + k + j]);
    return out;
  }
  /* 位置の文のキーに使う展開の名前(2つの道は今までどおり choice・3つと4つは choice3・choice4) */
  function posName(mode, k) { return mode === 'choice' && k > 2 ? 'choice' + k : mode; }

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function K(name) { return ID + '.' + name; }
  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }

  /* カードの一覧と、1枚の素性 */
  var CARDS = [], INFO = {}, COURTS = [], i0, s0, r0;
  for (i0 = 0; i0 < 22; i0++) { CARDS.push('maj' + two(i0)); INFO['maj' + two(i0)] = { id: 'maj' + two(i0), major: true, suit: null, rank: null, no: i0 }; }
  for (s0 = 0; s0 < 4; s0++) {
    for (r0 = 1; r0 <= 14; r0++) {
      var id0 = SUITS[s0] + two(r0);
      CARDS.push(id0);
      INFO[id0] = { id: id0, major: false, suit: SUITS[s0], rank: r0, no: r0 };
      if (r0 >= 11) COURTS.push(id0);
    }
  }
  function info(id) { return INFO[id] || null; }

  /* ── 乱数 ── */
  /* ctx.rand を { int, bool, shuffle } の形にそろえる。関数ならそれを 0 以上 1 未満の乱数として使う */
  function randOf(ctx) {
    var r = ctx && ctx.rand;
    if (!r) return Random;
    if (typeof r === 'function') {
      var f = r;
      var api = {
        int: function (n) { return Math.min(n - 1, Math.floor(f() * n)); },
        bool: function () { return f() < 0.5; },
        shuffle: function (list) {
          var a = list.slice();
          for (var i = a.length - 1; i > 0; i--) { var j = api.int(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
          return a;
        }
      };
      return api;
    }
    return r;
  }

  /* n枚引く。exclude の札は山から抜く。逆位置は reversedOn のときだけ、1枚ごとに bool()。
     bottom(そよぎ式5枚引きの 1)があれば、上から n - bottom 枚を引いたあと、残った束のいちばん下から bottom 枚を開く */
  function deal(n, rand, reversedOn, exclude, bottom) {
    var ids = [], i, b = bottom > 0 && bottom < n ? bottom : 0;
    for (i = 0; i < CARDS.length; i++) if (!exclude || CARDS[i] !== exclude) ids.push(CARDS[i]);
    var order = rand.shuffle(ids), out = [];
    for (i = 0; i < n - b; i++) out.push({ id: order[i], rev: reversedOn ? !!rand.bool() : false });
    for (i = 0; i < b; i++) out.push({ id: order[order.length - 1 - i], rev: reversedOn ? !!rand.bool() : false });
    return out;
  }

  /* 渡された引き(input.draw)を確かめる。ちがえば null */
  function checkDraw(list, n) {
    if (!list || list.length !== n) return null;
    var seen = {}, out = [], i;
    for (i = 0; i < list.length; i++) {
      var c = list[i], id = c && c.id;
      if (!id || !INFO[id] || seen[id]) return null;
      seen[id] = true;
      out.push({ id: id, rev: !!c.rev });
    }
    return out;
  }

  /* ── 向きの表 ── */
  function toneOf(id, rev, th) {
    if (!T) throw new Error('FukugoM.tarot: 表(' + TONE_PATH + ')がまだ読まれていない(load を先に)');
    var row = T.t[id];
    if (!row) throw new Error('FukugoM.tarot: 知らないカード ' + id);
    return row[rev ? 1 : 0][THEMES.indexOf(th)];
  }

  function posTheme(mode, i, theme) { return mode === 'horoscope' ? (i < 12 ? HOUSE_THEMES[i] : 'general') : theme; }

  /* ── 引いた札の関係(設計書 4-8 の3) ── */
  function analyze(cards) {
    var a = { n: cards.length, majors: 0, minors: 0, courts: 0, rev: 0, suit: { wands: 0, cups: 0, swords: 0, pents: 0 }, ranks: {} }, i;
    for (i = 0; i < cards.length; i++) {
      var inf = INFO[cards[i].id];
      if (cards[i].rev) a.rev++;
      if (inf.major) { a.majors++; continue; }
      a.minors++;
      a.suit[inf.suit]++;
      if (inf.rank >= 11) a.courts++;
      if (!a.ranks[inf.rank]) a.ranks[inf.rank] = { rank: inf.rank, count: 0, rev: 0 };
      a.ranks[inf.rank].count++;
      if (cards[i].rev) a.ranks[inf.rank].rev++;
    }
    return a;
  }

  /* 全体の空気のキー(rel.*)。3枚以上のときだけ。reversedOn が false のときは逆位置のことは言わない */
  function relKeys(a, reversedOn) {
    var out = [], s, none = 0;
    if (a.n < 3) return out;
    var share = a.majors / a.n;
    out.push('rel.major.' + (share >= 0.5 ? 'many' : (share < 0.2 ? 'few' : 'some')));
    for (s = 0; s < SUITS.length; s++) if (a.suit[SUITS[s]] >= 3 && a.suit[SUITS[s]] * 2 >= a.minors) out.push('rel.suit.' + SUITS[s] + '.many');
    if (a.minors >= 5) {
      for (s = 0; s < SUITS.length; s++) if (a.suit[SUITS[s]] === 0 && none < 2) { out.push('rel.suit.' + SUITS[s] + '.none'); none++; }
    }
    if (a.courts >= Math.max(2, Math.ceil(a.n * 0.3))) out.push('rel.court.many');
    if (reversedOn) {
      if (a.rev >= Math.ceil(a.n * 0.7)) out.push('rel.rev.many');
      else if (a.rev <= Math.floor(a.n * 0.2)) out.push('rel.rev.few');
    }
    return out;
  }

  /* 同じ位が2枚以上(Waite § 5)。[{ rank: 'king'…'ace', count: 2〜4, rev: 組が逆位置か, key }]。位の大きい順 */
  function recKeys(a) {
    var out = [], r;
    for (r = 14; r >= 1; r--) {
      var g = a.ranks[r];
      if (!g || g.count < 2) continue;
      var rev = g.rev * 2 > g.count;      // 逆位置が過半数のときだけ逆位置の列。同数(2枚で1:1・4枚で2:2)は正位置の列(Waite の表に決まりが無いので、このアプリの決め)
      out.push({ rank: RANK_NAMES[r], count: g.count, rev: rev, key: 'pkt.rec.' + RANK_NAMES[r] + '.' + g.count + '.' + (rev ? 'rev' : 'up') });
    }
    return out;
  }

  /* 選ぶ道の「同じ位の重なり」: 道ごと(2つなら A の道 = 1・2・4枚目と B の道 = 1・3・5枚目)に別々に数え、同じキーは1つにする */
  function choiceRec(cards) {
    var out = [], seen = {}, s, k, list, sides = choiceSides((cards.length - 1) / 2);
    for (s = 0; s < sides.length; s++) {
      list = recKeys(analyze(sides[s].map(function (i) { return cards[i]; })));
      for (k = 0; k < list.length; k++) if (!seen[list[k].key]) { seen[list[k].key] = true; out.push(list[k]); }
    }
    out.sort(function (x, y) { return RANK_NAMES.indexOf(y.rank) - RANK_NAMES.indexOf(x.rank); });
    return out;
  }

  /* ── 4元素の組み合わせ ── */
  /* 隣の札から見た関係: 同じスート +1・敵対 -1・それ以外(友好・水と地・大アルカナ・隣なし)0 */
  function edRel(inf, nb) {
    if (!nb || !nb.suit) return 0;
    if (nb.suit === inf.suit) return 1;
    return FOE[inf.suit] === nb.suit ? -1 : 0;
  }
  /* 引いた札ごとの { level, mult }。level は 'strongBig' 'strong' 'weak' 'weakBig' 'calm'(両隣どうしが敵対)'none'(影響なし)。使わない展開は全部 none。
     大アルカナは自分も none・隣にも数えない(0)。両隣が両方とも小アルカナで、どうしが敵対なら calm(倍率 1)。それ以外は 同じ=+1・敵対=-1 の合計 */
  function dignities(mode, cards) {
    var out = [], i, k, lines = ED_LINES[mode] || [];
    for (i = 0; i < cards.length; i++) out.push({ level: 'none', mult: 1 });
    for (var li = 0; li < lines.length; li++) {
      var idx = lines[li].idx, ring = lines[li].ring, n = idx.length;
      for (k = 0; k < n; k++) {
        if (idx[k] >= cards.length) continue;
        var me = INFO[cards[idx[k]].id];
        if (me.major) continue;
        var lp = k - 1, rp = k + 1;
        if (ring) { lp = (k + n - 1) % n; rp = (k + 1) % n; }
        var ln = lp >= 0 && lp < n ? INFO[cards[idx[lp]].id] : null, rn = rp >= 0 && rp < n ? INFO[cards[idx[rp]].id] : null;
        var level;
        if (ln && rn && ln.suit && rn.suit && FOE[ln.suit] === rn.suit) level = 'calm';
        else {
          var sc = edRel(me, ln) + edRel(me, rn);
          level = sc >= 2 ? 'strongBig' : (sc === 1 ? 'strong' : (sc === 0 ? 'none' : (sc === -1 ? 'weak' : 'weakBig')));
        }
        out[idx[k]] = { level: level, mult: ED_MULT[level] };
      }
    }
    return out;
  }
  /* 読みの段落のキー: rel.ed.<段>.<スート>(calm は rel.ed.calm の1本) */
  function edKey(level, card) { return 'rel.ed.' + level + (level === 'calm' ? '' : '.' + ED_SUIT_KEY[INFO[card.id].suit]); }
  function edMults(mode, cards) { return dignities(mode, cards).map(function (d) { return d.mult; }); }
  function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }

  /* 明るい向き(p)か、気をつける向き(n)か。そのテーマの向きが 0 未満なら n */
  function lean(card, th) { return toneOf(card.id, card.rev, th) < 0 ? 'n' : 'p'; }

  /* 全体の向きを5段に(0 が気をつける向き・4 が明るい向き) */
  /* 点数の下の端(目盛りは FukugoReading.lowScore)。下は20点まで・上は100点まで出してよい・ふつうの日は50点前後(12/18 ヒロさん: 文は悪くないのに一桁の点では不安になる) */
  var SCORE_LOW = 20;
  function sumLevel(m) { return m <= -1.0 ? 0 : (m <= -0.35 ? 1 : (m < 0.35 ? 2 : (m < 1.0 ? 3 : 4))); }
  var SUM_TONE = [-2, -1, 0, 1, 2];
  var PAIR_TONE = { pp: 1, pn: 0, np: 0, nn: -1 };

  /* ── しるし ── */
  /* 向きの表全体の、テーマごとの平均(mean)と標準偏差(sd)。逆位置を使わないときは正位置の列だけ。
     札を何枚か平均すると中央に寄って点が一か所に固まるので、しるしは「表の平均を 0 に・1枚のときの広がりに戻す」形にそろえる(下の themeMeans)。
     逆位置なしの表は平均が +0.59 と明るい側に寄るので、引きの中心を 0(ふだんどおり)に直す役もある */
  /* top は、1枚引きで届くいちばん上の強さ(表の最大 − 平均、2 まで)。点に直すときだけ、ここが 100点になるよう上側を伸ばす(FukugoReading.scoreOf の signs.top)。
     逆位置なしは平均が明るい側に寄るので、いちばん良い札でも +1.3〜1.5 にしか届かない(下は −2 まで届く) */
  var STATS = {};
  function tableStats(reversedOn) {
    var key = reversedOn ? 'on' : 'off';
    if (STATS[key]) return STATS[key];
    var mean = {}, sd = {}, top = {}, j, i, d;
    for (j = 0; j < THEMES.length; j++) {
      var vals = [];
      for (i = 0; i < CARDS.length; i++) {
        vals.push(T.t[CARDS[i]][0][j]);
        if (reversedOn) vals.push(T.t[CARDS[i]][1][j]);
      }
      var m = 0, v = 0, mx = -Infinity;
      for (i = 0; i < vals.length; i++) { m += vals[i]; if (vals[i] > mx) mx = vals[i]; }
      m /= vals.length;
      for (i = 0; i < vals.length; i++) { d = vals[i] - m; v += d * d; }
      mean[THEMES[j]] = m; sd[THEMES[j]] = Math.sqrt(v / vals.length);
      top[THEMES[j]] = round3(Math.min(2, mx - m));
    }
    STATS[key] = { mean: mean, sd: sd, top: top };
    return STATS[key];
  }

  /* 二者択一は「今の自分(1枚目)」だけでしるしを出す(AとBは別の道なので、混ぜた全体の空気は意味が弱い) */
  function signCards(mode, cards) { return mode === 'choice' ? cards.slice(0, 1) : cards; }

  /* 位置の重みで平均したあと、(表の平均を引いて)×(重みの偏りぶんの広がり)で -2〜+2 に。
     広がりの倍率 = Σw / √Σw²(独立に引いた n 枚の平均の標準偏差は 1枚のときの √Σw² / Σw 倍に縮むので、その逆数)。
     1枚のときは 1 倍。同じ並びなら上下の順番は元の平均と同じ */
  function themeMeans(mode, cards, reversedOn) {
    var sp = SPREADS[mode], out = {}, j, i, use = signCards(mode, cards), st = tableStats(reversedOn), mults = edMults(mode, use);
    for (j = 0; j < THEMES.length; j++) {
      var num = 0, den = 0, sq = 0;
      for (i = 0; i < use.length; i++) {
        var rel = mode === 'horoscope' ? (posTheme(mode, i) === THEMES[j] ? 1 : 0.3) : 1;
        var w = sp.weights[i] * rel;
        num += w * mults[i] * toneOf(use[i].id, use[i].rev, THEMES[j]);        // 4元素の組み合わせの倍率は、そのカードの向きの値に掛ける
        den += w; sq += w * w;
      }
      var v = 0;
      if (den) v = (num / den - st.mean[THEMES[j]]) * (den / Math.sqrt(sq));
      out[THEMES[j]] = round3(v < -2 ? -2 : (v > 2 ? 2 : v));
    }
    return out;
  }

  /* 流れ: まず全体の向き(総合)の強さで見て、中間のときだけ札の種類で決める。
     大アルカナが半分以上の中間は 'change'(大きな変わり目の最中)。小アルカナ中心なら、いちばん多いスートで見る。
     ('expand' は、第2段で他の占いと重ねるときの語で、タロット単独では出さない) */
  function flowOf(a, themes) {
    var m = themes.general;
    if (m >= 1.0) return 'advance';
    if (m <= -0.8) return 'pause';
    if (a.n && a.majors / a.n >= 0.5) return 'change';
    var best = null, bn = 0, s;
    for (s = 0; s < SUITS.length; s++) if (a.suit[SUITS[s]] > bn) { bn = a.suit[SUITS[s]]; best = SUITS[s]; }
    if (best === 'wands') return 'advance';
    if (best === 'cups') return 'connect';
    return 'settle';
  }

  function elementOf(a) {
    if (!a.minors) return null;
    return { system: 'west', fire: a.suit.wands, earth: a.suit.pents, air: a.suit.swords, water: a.suit.cups };
  }

  function buildSigns(mode, cards, period, reversedOn) {
    var sp = SPREADS[mode];
    var a = analyze(signCards(mode, cards));
    var themes = themeMeans(mode, cards, reversedOn);
    var flow = flowOf(a, themes);
    var slices = null, i;
    /* 長い期間(10年・一生涯)は年ごとの点の流れにする(同じ引きなので、どの年も同じしるし) */
    if (sp.timeLuck && period && (period.scale === 'decade' || period.scale === 'life')) {
      slices = [];
      for (i = 0; i < period.slices.length; i++) slices.push({ start: period.slices[i].start, end: period.slices[i].end, themes: clone(themes), flow: flow });
    }
    return { themes: themes, flow: flow, slices: slices, dates: null, element: elementOf(a), timeLuck: sp.timeLuck, low: SCORE_LOW, top: clone(tableStats(reversedOn).top) };
  }

  /* ── 読み ── */
  function cleanText(s, max) { return String(s == null ? '' : s).replace(/^[\s　]+|[\s　]+$/g, '').slice(0, max); }

  function buildBlocks(mode, cards, theme, sig, reversedOn, themes) {
    var kw = mode === 'choice' ? (cards.length - 1) / 2 : 0, pn = posName(mode, kw);
    var sp = mode === 'choice' ? choiceSpread(kw) : SPREADS[mode], blocks = [], i, maxW = 0, digs = dignities(mode, cards);
    for (i = 0; i < sp.weights.length; i++) if (sp.weights[i] > maxW) maxW = sp.weights[i];
    var a = analyze(cards);

    blocks.push(Reading.block('spread', K('lab.blockSpread'), [], 'spread', null));
    if (sig) blocks.push(Reading.block('sig', K('lab.blockSig'), [Reading.para(K('frame.celtic.sig'), 0.3, null, null)], null, null));

    /* 全体の空気は二者択一では出さない(AとBは別の道で、混ぜた5枚の偏りは意味が弱い) */
    var rel = mode === 'choice' ? [] : relKeys(a, reversedOn);
    if (rel.length) blocks.push(Reading.block('air', K('lab.blockAir'), rel.map(function (k) { return Reading.para(K(k), 0.6, null, null); }), null, null));

    for (i = 0; i < cards.length; i++) {
      var c = cards[i], th = posTheme(mode, i, theme), dir = c.rev ? 'rev' : 'up', n = i + 1;
      /* 1枚引きは位置の枠の文を一番軽く(ひとことの2行目に、カードの文より先に出ない・枠だけが残らない) */
      var ps = [Reading.para(K('frame.' + pn + '.' + n), mode === 'one' ? 0.1 : 0.3, null, null)];
      if (mode === 'celtic') ps.push(Reading.para(K('pkt.pos.celtic.' + n), 0.1, null, null));
      ps.push(Reading.para(K('card.' + c.id + '.' + dir + '.' + th), round3(clamp01((0.5 + 0.5 * sp.weights[i] / maxW) * digs[i].mult)), th, toneOf(c.id, c.rev, th)));
      if (digs[i].level !== 'none') ps.push(Reading.para(K(edKey(digs[i].level, c)), ED_W, null, null, null));
      ps.push(Reading.para(K('pkt.' + c.id + '.' + dir), 0.1, null, null));
      /* 選ぶ道の、道ごとの札(2枚目から)は、ひとことと要点のテーマの欄に出さない。どの道も、自分のまとまりの中で同じ形で読む
         (同じ重みは先に出た順に並ぶので、出すと A の道ばかりが要約に出てしまう) */
      if (mode === 'choice' && i > 0) ps.forEach(function (p) { p.nb = true; });
      blocks.push(Reading.block('pos' + n, K('lab.pos.' + pn + '.' + n), ps, 'card:' + i, null));
    }

    if (mode === 'celtic') {
      var pp = [];
      for (i = 0; i < PAIRS.length; i++) {
        var x = cards[PAIRS[i][0] - 1], y = cards[PAIRS[i][1] - 1], key = lean(x, theme) + lean(y, theme);
        pp.push(Reading.para(K('pair.' + PAIRS[i][0] + '_' + PAIRS[i][1] + '.' + key), 0.7, null, PAIR_TONE[key]));
      }
      blocks.push(Reading.block('pairs', K('lab.blockPairs'), pp, null, null));
    }

    var rec = mode === 'choice' ? choiceRec(cards) : recKeys(a);
    if (rec.length) blocks.push(Reading.block('rec', K('lab.blockRec'), rec.map(function (r) { return Reading.para(K(r.key), 0.65, null, null); }), null, null));

    if (cards.length >= 3 && mode !== 'choice') {
      var level = sumLevel(themes[theme]);
      blocks.push(Reading.block('sum', K('lab.blockSum'), [Reading.para(K('sum.' + level + '.' + theme), 0.9, null, SUM_TONE[level])], null, null));
    }
    return blocks;
  }

  /* ── 入力の欄(docs/stage1_spec.md 10章) ── */
  function themeField() {
    return { id: 'theme', type: 'choice', label: K('lab.f_theme'), def: 'general',
      options: THEMES.map(function (th) { return { v: th, label: K('lab.theme_' + th) }; }) };
  }
  function periodField(mode) {
    var sp = SPREADS[mode];
    return { id: 'period', type: 'period', label: K('lab.f_period'), periods: sp.periods.slice(), def: sp.def };
  }
  function form(mode) {
    /* 問いを書いて占う: 問いの欄だけ(読む・確かめる・直すの画面は ui/ask.js) */
    if (mode === 'animal') return [{ id: 'question', type: 'text', label: K('lab.f_animalQ'), max: MAX_Q, ph: K('lab.ph_animal'), note: K('lab.noteAnimal') }];
    if (mode === 'ask') return [{ id: 'question', type: 'area', label: 'qtarot.lab.f_q', max: MAX_ASK, ph: 'qtarot.lab.ph_q', note: 'qtarot.lab.note_q' }];
    if (!SPREADS[mode]) throw new Error('FukugoM.tarot: 知らない占い方 ' + mode);
    /* 問い(どの占い方にもある。書かなくてもよい。読みの文には入らず、図の上に出るだけ) */
    var q = { id: 'question', type: 'text', label: K('lab.f_question'), max: MAX_Q, ph: K(mode === 'choice' ? 'lab.ph_questionChoice' : 'lab.ph_question'), note: K('lab.noteQuestion') };
    if (mode === 'one') return [themeField(), periodField(mode), q];
    if (mode === 'three' || mode === 'soyogi5') return [themeField(), periodField(mode), q];
    if (mode === 'choice') {
      /* 道の数(2〜4)。C と D の呼び名の欄は、道の数が足りるときだけ見せる(when) */
      return [themeField(),
        { id: 'ways', type: 'choice', label: K('lab.f_ways'), def: '2', options: WAYS.map(function (w) { return { v: String(w), label: K('lab.ways_' + w) }; }) },
        q,
        { id: 'optA', type: 'text', label: K('lab.f_optA'), max: MAX_OPT },
        { id: 'optB', type: 'text', label: K('lab.f_optB'), max: MAX_OPT, note: K('lab.noteChoice') },
        { id: 'optC', type: 'text', label: K('lab.f_optC'), max: MAX_OPT, when: { f: 'ways', in: ['3', '4'] } },
        { id: 'optD', type: 'text', label: K('lab.f_optD'), max: MAX_OPT, when: { f: 'ways', in: ['4'] } }];
    }
    if (mode === 'celtic') {
      return [themeField(), periodField(mode), q,
        { id: 'significator', type: 'card', label: K('lab.f_significator'), options: COURTS.slice(), def: 'none', none: K('lab.sig_none'), note: K('lab.noteSignificator') }];
    }
    return [periodField(mode), q];
  }

  /* 表を読む(ブラウザで一度だけ。Node では最初から入っている) */
  function load() {
    var ask = askOf();
    var list = [];
    if (!T) list.push(Files.json(TONE_PATH).then(function (d) { T = d; }));
    if (!DICT) list.push(Files.json(DICT_PATH).then(function (d) { DICT = d; }));
    if (ask && !ask.ev()) list.push(Files.json(EV_PATH).then(function (d) { ask.setEv(d); }));
    return Promise.all(list).then(function () { return null; });
  }
  function dict() { return DICT; }

  /* 問いを書いて占うときに、tarot_ask.js へ渡す助け */
  function askHelp() {
    return { deal: deal, rand: function (ctx) { return randOf(ctx); }, toneOf: toneOf, tableStats: tableStats, analyze: analyze, elementOf: elementOf, CARDS: CARDS, info: info, checkDraw: checkDraw };
  }

  function run(mode, input, ctx) {
    if (mode === 'ask' || mode === 'animal') {
      if (!T) throw new Error('FukugoM.tarot: 表(' + TONE_PATH + ')がまだ読まれていない(load を先に)');
      var ask = askOf();
      if (!ask) throw new Error('FukugoM.tarot: 問いを書いて占う部品(core/tarot_ask.js)が無い');
      var c2 = {}, kk;
      for (kk in (ctx || {})) if (Object.prototype.hasOwnProperty.call(ctx, kk)) c2[kk] = ctx[kk];
      c2.dict = DICT;
      if (mode === 'animal') {
        var i2 = {}, k2;
        for (k2 in (input || {})) if (Object.prototype.hasOwnProperty.call(input, k2)) i2[k2] = input[k2];
        i2.animal = true;
        i2.question = cleanText(i2.question, MAX_Q);
        var ra = ask.run(i2, c2, askHelp());
        ra.mode = 'animal';
        return ra;
      }
      return ask.run(input, c2, askHelp());
    }
    var sp = SPREADS[mode];
    if (!sp) throw new Error('FukugoM.tarot: 知らない占い方 ' + mode);
    var ways = mode === 'choice' ? waysOf(input) : 0;
    if (mode === 'choice') sp = choiceSpread(ways);
    if (!T) throw new Error('FukugoM.tarot: 表(' + TONE_PATH + ')がまだ読まれていない(load を先に)');
    input = input || {}; ctx = ctx || {};
    var now = ctx.now != null ? ctx.now : Date.now();
    var theme = mode === 'horoscope' ? 'general' : (input.theme || 'general');
    if (THEMES.indexOf(theme) < 0) throw new Error('FukugoM.tarot: 知らないテーマ ' + theme);
    var reversedOn = !(ctx.settings && ctx.settings.tarotReversed === false);

    var sig = null;
    if (mode === 'celtic' && input.significator && input.significator !== 'none') {
      if (!INFO[input.significator]) throw new Error('FukugoM.tarot: 知らないカード ' + input.significator);
      sig = input.significator;
    }

    var cards;
    if (input.draw) {
      cards = checkDraw(input.draw, sp.n);
      if (!cards) throw new Error('FukugoM.tarot: 渡された引きがこの占い方の形でない');
      if (sig) for (var q = 0; q < cards.length; q++) if (cards[q].id === sig) throw new Error('FukugoM.tarot: 自分を表すカードが引きの中にある');
    } else {
      cards = deal(sp.n, randOf(ctx), reversedOn, sig, sp.bottom || 0);
    }

    var period = null;
    if (sp.timeLuck) {
      period = ctx.period || Period.resolve(sp.def, { now: now, tz: ctx.tz || Period.defaultTz() });
    }

    /* 渡された引きに逆位置の札があれば、設定が「使わない」でも逆位置ありとして読む(引いたときの設定は、開き直しや試験では分からないため) */
    if (!reversedOn) for (var rv = 0; rv < cards.length; rv++) if (cards[rv].rev) reversedOn = true;

    var a = analyze(cards);
    var signs = buildSigns(mode, cards, period, reversedOn);
    var blocks = buildBlocks(mode, cards, theme, sig, reversedOn, signs.themes);
    var digs = dignities(mode, cards);

    var used = {};
    if (mode !== 'horoscope') used.theme = theme;
    var question = cleanText(input.question, MAX_Q);       // 問いはどの占い方にもある(0.3.0 から)
    if (question) used.question = question;
    if (mode === 'choice') {
      for (var oi = 0; oi < ways; oi++) used[OPTS[oi]] = cleanText(input[OPTS[oi]], MAX_OPT);
      if (ways > 2) used.ways = ways;      // 2つのときは今までどおり(履歴の形を変えない)
    }
    if (mode === 'celtic') used.significator = sig || 'none';
    used.draw = cards.map(function (c) { return { id: c.id, rev: c.rev }; });

    var data = {
      spread: mode, theme: theme, n: cards.length, reversedOn: reversedOn, significator: sig,
      cards: cards.map(function (c, i) { return { id: c.id, rev: c.rev, pos: i + 1, th: posTheme(mode, i, theme), ed: digs[i].level === 'none' ? null : digs[i].level }; }),
      counts: { majors: a.majors, minors: a.minors, courts: a.courts, rev: a.rev, suit: clone(a.suit) }
    };
    if (mode === 'choice' && ways > 2) data.ways = ways;
    return {
      v: 1, method: ID, mode: mode, at: now, period: period,
      input: used, data: data, blocks: blocks, signs: signs,
      score: signs.timeLuck ? Reading.scoreOf(signs) : null
    };
  }

  return {
    id: ID, modes: MODES.slice(), draws: true,
    needs: { one: ['question', 'period'], three: ['question', 'period'], soyogi5: ['question', 'period'], choice: ['question'], celtic: ['question', 'period', 'card'], horoscope: ['question', 'period'], ask: ['question'], animal: ['question'] },
    form: form, load: load, run: run, dict: dict, askHelp: askHelp, MAX_ASK: MAX_ASK,
    /* 文の部分(問いを書いて占うは qtarot も)・自分の画面を持つ占い方(ui/ask.js) */
    partsFor: function (mode) { return mode === 'ask' || mode === 'animal' ? [ID, 'qtarot'] : [ID]; }, custom: { ask: true },
    WAYS: WAYS, waysOf: waysOf, choiceSides: choiceSides, CARDS: CARDS, COURTS: COURTS, SUITS: SUITS, THEMES: THEMES.slice(), SPREADS: SPREADS, HOUSE_THEMES: HOUSE_THEMES, PAIRS: PAIRS, RANK_NAMES: RANK_NAMES,
    info: info, deal: deal, analyze: analyze, dignities: dignities, FOE: FOE, ED_MULT: ED_MULT, ED_LEVELS: ED_LEVELS, ED_SUIT_KEY: ED_SUIT_KEY, edKey: edKey, ED_LINES: ED_LINES, ED_W: ED_W, relKeys: relKeys, recKeys: recKeys, sumLevel: sumLevel, lean: lean, toneOf: toneOf, posTheme: posTheme,
    SUM_TONE: SUM_TONE, PAIR_TONE: PAIR_TONE, PERIODS: PERIODS.slice(), CHOICE_SIDES: CHOICE_SIDES, tableStats: tableStats, tone: function () { return T; }
  };
});
