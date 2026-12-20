/* そよぎ式・複合占い 読みを組み立てる部品(FukugoReading)
   ・占いの部品が返した結果(docs/stage1_spec.md 3章)から、3つの長さ(ひとこと・要点・じっくり)の並びを作る(設計書 5-6)。
   ・AI で要約はしない。書いておいた「ひとこと」(キーに .s を足したもの)を、重みの順に選ぶだけ。
   ・総合点数(設計書 5-7)は「時の運」だけに付ける。しるしの timeLuck が false なら付けない。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoReading = factory();
})(this, function () {
  'use strict';
  var THEMES = ['general', 'love', 'work', 'money', 'health', 'people'];
  var BAR_THEMES = ['love', 'work', 'money', 'health', 'people'];
  var LENGTHS = ['brief', 'points', 'full'];
  /* 点数の目盛り。CURVE.k は、たくさんの日で試して整える(tests/score.test.js)。上下の順番は変えない */
  var CURVE = { k: 1.6, general: 2 };

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function tanh(x) { var e = Math.exp(2 * x); return (e - 1) / (e + 1); }

  /* テーマの強さ(−2〜+2)→ 0〜100 */
  function toScore(v) {
    v = clamp(v || 0, -2, 2);
    return Math.round(50 + 50 * tanh(CURVE.k * v / 2) / tanh(CURVE.k));
  }
  /* テーマの強さの重み付きの平均(総合は general を重く)。
     rated(その占いが語るテーマの一覧)があれば、そのテーマだけで平均する。語らないテーマの0で薄めないため */
  function meanThemes(themes, rated) {
    var sum = 0, w = 0;
    for (var i = 0; i < THEMES.length; i++) {
      var th = THEMES[i], ww = th === 'general' ? CURVE.general : 1;
      if (rated && rated.indexOf(th) < 0) continue;
      if (themes && typeof themes[th] === 'number') { sum += themes[th] * ww; w += ww; }
    }
    return w ? sum / w : 0;
  }
  /* いくつかのテーマの強さを平均する(重み weights は同じ長さの配列、なければ等しく) */
  function averageThemes(list, weights) {
    var out = {}, i, j;
    for (j = 0; j < THEMES.length; j++) {
      var th = THEMES[j], s = 0, w = 0;
      for (i = 0; i < list.length; i++) {
        if (!list[i] || typeof list[i][th] !== 'number') continue;
        var ww = weights ? weights[i] : 1;
        s += list[i][th] * ww; w += ww;
      }
      out[th] = w ? s / w : 0;
    }
    return out;
  }
  /* 下の端を low 点で止める目盛り(強さ −2〜+2 → low〜100)。
     下: まっすぐ下がり、−2 で low 点。上: 50点の近くはゆっくり、+2 でだけ 100点(2分の3乗)。
     ふつうの日(強さ0)は50点で、引いた日の平均も50点前後になる(12/18 ヒロさん: 下は20点未満を出さない・上は100点が出てもよい・ふつうの日は50点前後) */
  function lowScore(v, low) {
    v = clamp(v || 0, -2, 2);
    if (v < 0) return Math.round(50 + (50 - low) / 2 * v);
    return Math.round(50 + 50 * Math.pow(v / 2, 1.5));
  }
  function bandOf(total) { return total >= 80 ? 0 : total >= 60 ? 1 : total >= 40 ? 2 : total >= 20 ? 3 : 4; }

  /* 点数。signs から作る。{ total, band, themes: {love:..}, series: [{start,end,total}] | null }
     signs.rated があれば、総合点とこまの点はそのテーマだけで出し、棒もそのテーマだけ(棒の無い占いは themes が空)。
     signs.gain があれば、点数に直すときだけ強さに掛ける(しるしの強さそのものは変えない。重みの小さい占い用)。
     signs.low があれば、目盛りを lowScore に替える(下は low 点まで・上は100点まで・ふつうの日は50点前後。タロットは1枚の札で端まで振れるので。12/18 ヒロさん)。
     signs.top(テーマごとの「1枚で届く上の端」)があれば、点に直すときだけ、プラスの強さをその端が +2 になるよう伸ばす
     (逆位置なしのタロットは表が明るい側に寄っていて、いちばん良い札でも +1.3〜1.5 にしか届かないので。下と 0 の位置は変えない)。
     signs.flowOnly なら、期間全体の点は出さず、こまごとの流れだけで見せる印を付ける(日ごとに巡る暦の長い期間用)。
     signs.flowList も立っていれば、流れ(series)も作らない(3か月以上の期間を日の一覧で見せる。理由は docs/stage1_spec.md 4章) */
  function scoreOf(signs) {
    if (!signs || !signs.timeLuck) return null;
    var top = signs.top || null;
    function lifted(ths) {
      if (!top || !ths) return ths;
      var o = {};
      for (var k in ths) {
        var v = ths[k];
        o[k] = (typeof v === 'number' && v > 0 && top[k] > 0) ? Math.min(2, v * 2 / top[k]) : v;
      }
      return o;
    }
    var themes = lifted(signs.themes), series = null, i;
    var rated = signs.rated && signs.rated.length ? signs.rated : null;
    var g = typeof signs.gain === 'number' ? signs.gain : 1;
    var low = typeof signs.low === 'number' ? signs.low : 0;
    function sc(v) { return low ? lowScore(g * v, low) : toScore(g * v); }
    var listOnly = !!(signs.flowOnly && signs.flowList);
    if (signs.slices && signs.slices.length && !listOnly) {
      series = [];
      var slThemes = signs.slices.map(function (x) { return lifted(x.themes); });
      for (i = 0; i < signs.slices.length; i++) {
        var sl = signs.slices[i];
        series.push({ start: sl.start, end: sl.end, total: sc(meanThemes(slThemes[i], rated)) });
      }
      if (!themes) themes = averageThemes(slThemes);
    }
    var total = sc(meanThemes(themes, rated));
    var bars = {};
    for (i = 0; i < BAR_THEMES.length; i++) if (!rated || rated.indexOf(BAR_THEMES[i]) >= 0) bars[BAR_THEMES[i]] = sc(themes[BAR_THEMES[i]] || 0);
    var out = { total: total, band: bandOf(total), themes: bars, series: series, flowOnly: !!(signs.flowOnly && (listOnly || (series && series.length > 1))) };
    if (out.flowOnly && signs.flowNote) out.flowNote = signs.flowNote;   // 流れだけのときの注(言葉のキー)。なければ日ごとに巡る暦の注
    return out;
  }

  /* ひとことの無い段落(原文・原文の訳・ラベル)。ひとことと要点には出さず、じっくりだけで出す */
  var NO_SHORT = /^[a-z]+\.(lab|src|idx|yaku|pkt)\./;
  /* 読みではなく、説明の段落(位置や格の意味・占いの楽しみ方・算出のお知らせ・札どうしの強め弱めの仕組み・組み合わせの前書きと注)。
     ひとことと要点には出さず、じっくりだけで出す(12/21 ヒロさん: 要点だけ見たいときに、要点とはいいがたい説明が混ざる)。
     ほかに読みが何も無いとき(使わない期間の宿曜の「宿曜について」だけ、など)は、空にしないために出す。キーで見分けるので、前に残した結果にも効く */
  var EXPLAIN = /^(tarot\.frame\.|tarot\.rel\.ed\.|qtarot\.f\.|seimei\.kaku\.|seimei\.handle\.|sukuyo\.about$|sukuyo\.note\.|blood\.about$|blood\.geno\.about$|astrology\.note\.|combo\.intro\.|combo\.note\.)/;
  function isExplain(k) { return EXPLAIN.test(String(k || '').replace(/\.s$/, '')); }
  /* 段落を重みの順に並べる(同じ重みは出てきた順)。withEx: 説明の段落も入れる */
  function ranked(blocks, withEx) {
    var all = [], i, j, n = 0;
    for (i = 0; i < blocks.length; i++) for (j = 0; j < blocks[i].p.length; j++) {
      var k = blocks[i].p[j].k;
      if (!NO_SHORT.test(k) && (withEx || !isExplain(k))) all.push({ p: blocks[i].p[j], b: i, o: n++ });
    }
    all.sort(function (a, b) { return ((b.p.w || 0) - (a.p.w || 0)) || (a.o - b.o); });
    return all;
  }
  function shortOf(p) { return { k: p.k + '.s', v: p.v || null, th: p.th || null, tone: p.tone == null ? null : p.tone }; }

  /* 読む長さに合わせた並び。
     brief: { score, best, lines[3] }
     points: { score, themes: [{ th, lines[] }], blocks: [{ id, h, hv, lines[] }] }
     full: { score, blocks }(結果の blocks をそのまま) */
  function compose(result, length) {
    var score = result.score || scoreOf(result.signs);
    var blocks = result.blocks || [];
    var best = null, i;
    if (score && score.series && score.series.length > 1) {
      var low = null;
      for (i = 0; i < score.series.length; i++) {
        if (!best || score.series[i].total > best.total) best = score.series[i];
        if (low === null || score.series[i].total < low) low = score.series[i].total;
      }
      // 流れが平ら(全部同じ点)なら「一番よい時」は無い(先頭のこまを一番にしない)
      if (best && best.total === low) best = null;
    }
    if (length === 'full') return { length: 'full', score: score, best: best, blocks: blocks };
    /* 姓名判断の候補の比べは、どれかの候補に偏らないように、候補の読みをひとこととテーマの行に出さない。
       ひとことは前のとおり五格の意味から(候補の読みより重い)、要点は候補ごとのまとまりに1行ずつ */
    var fair = result.method === 'seimei' && result.mode === 'compare';
    if (length === 'brief') {
      var lines = fair ? [] : briefLines(blocks, false);
      if (!lines.length) lines = briefLines(blocks, true);   // 説明しか無いときだけ、説明を出す
      return { length: 'brief', score: score, best: best, lines: lines };
    }
    // points
    var pv = pointsOf(blocks, false, fair);
    if (!pv.themes.length && !pv.blocks.some(function (b) { return b.lines.length; })) pv = pointsOf(blocks, true);
    return { length: 'points', score: score, best: best, themes: pv.themes, blocks: pv.blocks };
  }
  /* ひとこと: 3行。テーマが重ならないように先に選び、足りなければ重みの順に足す */
  function briefLines(blocks, withEx) {
    var r = ranked(blocks, withEx), lines = [], seenK = {}, seenTh = {}, i;
    for (i = 0; i < r.length && lines.length < 3; i++) {
      var p = r[i].p;
      if (p.nb || seenK[p.k] || (p.th && seenTh[p.th])) continue;
      seenK[p.k] = true; if (p.th) seenTh[p.th] = true;
      lines.push(shortOf(p));
    }
    for (i = 0; i < r.length && lines.length < 3; i++) if (!r[i].p.nb && !seenK[r[i].p.k]) { seenK[r[i].p.k] = true; lines.push(shortOf(r[i].p)); }
    return lines;
  }
  /* 要点: テーマごとの行(各2行まで)と、まとまりごとの1行。noTh: テーマの行を作らない(比べ) */
  function pointsOf(blocks, withEx, noTh) {
    var r = ranked(blocks, withEx), byTh = [], used = {}, keep = {}, i, j;
    function usable(x) { return !NO_SHORT.test(x.k) && (withEx || !isExplain(x.k)); }
    function head(bl, lines) { return { id: bl.id, h: bl.h, hv: bl.hv || null, hq: bl.hq || null, hn: bl.hn || null, vis: bl.vis || null, lines: lines }; }
    /* 位置のまとまり(位置の説明と、そこに出たものの読みが並ぶまとまり。タロットの札の位置・姓名判断の格)は、
       一番重い読みをそのまとまりに取っておく。テーマの行へ持っていくと、見出しの下に説明しか残らないので */
    if (!withEx) for (i = 0; i < blocks.length; i++) {
      var bk = blocks[i], hasEx = false, best = null;
      if (bk.all) continue;
      for (j = 0; j < bk.p.length; j++) {
        var q = bk.p[j];
        if (isExplain(q.k)) hasEx = true;
        else if (usable(q) && (!best || (q.w || 0) > (best.w || 0))) best = q;
      }
      if (hasEx && best) { used[best.k] = true; keep[i] = best; }
    }
    for (var t = 0; t < THEMES.length && !noTh; t++) {
      var th = THEMES[t], got = [];
      for (i = 0; i < r.length && got.length < 2; i++) if (r[i].p.th === th && !r[i].p.nb && !used[r[i].p.k]) { used[r[i].p.k] = true; got.push(shortOf(r[i].p)); }
      if (got.length) byTh.push({ th: th, lines: got });
    }
    var outBlocks = [];
    for (i = 0; i < blocks.length; i++) {
      var bl = blocks[i], top = null;
      if (keep[i]) { outBlocks.push(head(bl, [shortOf(keep[i])])); continue; }
      /* all の印のまとまり(問いへの答えなど)は、要点でも段落を全部出す */
      if (bl.all) {
        var all = [];
        for (var a = 0; a < bl.p.length; a++) { var x = bl.p[a]; if (!used[x.k] && usable(x) && !x.nb) { used[x.k] = true; all.push(shortOf(x)); } }
        if (all.length) { outBlocks.push(head(bl, all)); continue; }
      }
      for (j = 0; j < bl.p.length; j++) if (!used[bl.p[j].k] && usable(bl.p[j]) && (!top || (bl.p[j].w || 0) > (top.w || 0))) top = bl.p[j];
      if (top) { used[top.k] = true; outBlocks.push(head(bl, [shortOf(top)])); }
      else if (bl.vis) outBlocks.push(head(bl, []));
    }
    return { themes: byTh, blocks: outBlocks };
  }

  /* 文のキーの一覧(試験と、文のファイルを作るときに使う) */
  function keysOf(result) {
    var out = [], i, j;
    for (i = 0; i < (result.blocks || []).length; i++) {
      var b = result.blocks[i];
      if (b.h) out.push(b.h);
      if (b.hq && b.hq.k) out.push(b.hq.k);
      for (j = 0; j < b.p.length; j++) { out.push(b.p[j].k); if (!NO_SHORT.test(b.p[j].k)) out.push(b.p[j].k + '.s'); }
    }
    return out;
  }

  /* 段落を作る小さな助け */
  function para(k, w, th, tone, v) { return { k: k, v: v || null, w: w == null ? 0.5 : w, th: th || null, tone: tone == null ? null : tone }; }
  function block(id, h, p, vis, hv) { return { id: id, h: h || null, hv: hv || null, vis: vis || null, p: p || [] }; }
  function emptyThemes() { var o = {}; for (var i = 0; i < THEMES.length; i++) o[THEMES[i]] = 0; return o; }

  return { THEMES: THEMES, BAR_THEMES: BAR_THEMES, LENGTHS: LENGTHS, CURVE: CURVE, toScore: toScore, lowScore: lowScore, meanThemes: meanThemes,
    averageThemes: averageThemes, bandOf: bandOf, scoreOf: scoreOf, compose: compose, isExplain: isExplain, keysOf: keysOf, para: para, block: block, emptyThemes: emptyThemes };
});
