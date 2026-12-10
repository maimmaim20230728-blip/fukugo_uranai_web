/* そよぎ式・複合占い 夢占いの部品(FukugoM.dream)
   ・夢に出てきた言葉を1つから3つ入れると、辞書(約1,000語)から引いて、その言葉の読みと、言葉の分類どうしの組み合わせの読みを返す。
   ・辞書の見出しと読みと似た言葉は、読みの文の idx.<id>(「見出し|よみ|似た言葉|…」)に書いてある。ctx.part('dream') で読んだ文から引く。
     引き方は、ひらがな・カタカナ・全角半角をならして、完全に一致 → 前が一致 → 含む、の順。見つからないときは近い言葉を返す。
     1文字のひらがな・カタカナは、完全に一致したときだけ見つかる(前が一致で関係のない語を返さない)。
     入れた言葉が辞書の短い語を含む向きの当たりは、かなだけの2文字以下の語には働かない(「うしろ」が牛に・「ひとりで」が鳥に当たらない)。
     1文字の漢字の語は、見出しならいつでも、よみ・似た言葉なら入れた言葉が4文字までのときだけ当たる。
     入れた言葉の終わりの助詞(が・を・に・は・の・と・で・も・や)を落とした形が、語と完全に同じなら、前が一致として見つかる(「いぬが」→犬)。
   ・1つの欄に「犬・猫」「犬、猫」のように区切りの記号で入れたときは、複数の言葉として分ける(合わせて3つまで)。
     空白(半角・全角)で区切ったときも分ける。ただし「歯が 抜ける」のように、つなげた形が辞書と完全に同じなら、1つの言葉として引く。
   ・同じ言葉を2回入れたときは、2つめは読みを出さず、data.words に dup:true を残す。絵(ui/draw_dream.js の 'note')が、同じ言葉は1つにまとめた、と小さく伝える。
   ・run の ctx には part(文の部分を引く関数。ctx.part('dream'))が要る。呼び出し側(画面・履歴・組み合わせ)は必ず渡すこと。
   ・分類・テーマ・向きは data/dream_tone.json(言語によらない表)。
   ・期間は選ばない(点数なし。timeLuck は false)。同じ入力なら、いつも同じ結果。
   ・書き方は docs/stage1_spec.md に従う。古い WebView(Chrome 51 程度)でも動くように、新しい書き方は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./reading.js'), require('./files.js'), require('../data/dream_tone.json'));
  } else {
    root.FukugoM = root.FukugoM || {};
    root.FukugoM.dream = factory(root.FukugoReading, root.FukugoFiles, null);
  }
})(this, function (Reading, Files, toneInit) {
  'use strict';
  var TONE_PATH = 'data/dream_tone.json';
  var MAX_WORDS = 3;
  var MAX_LEN = 40;
  var WEIGHTS = [0.8, 0.7, 0.6];
  var COMBO_WEIGHT = 0.55;                // 1語ごとの読み(0.8/0.7/0.6)より軽く。「ひとこと」では入れた言葉の読みが先に出て、組み合わせは3行目に回る
  var LEVELS = ['', 'exact', 'prefix', 'contains'];
  var T = toneInit;                       // { cats, ths, w: { id: [分類の番号, テーマの番号, 向き] } }
  var cache = { part: null, table: null, index: null };

  /* ── 引くための言葉のならし ── */
  /* NFKC(全角半角・互換文字)→ 小文字 → カタカナをひらがなに → 空白と区切りの記号を除く */
  function norm(s) {
    s = String(s == null ? '' : s);
    if (s.normalize) s = s.normalize('NFKC');
    s = s.toLowerCase();
    s = s.replace(/[ァ-ヶヽヾ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); });
    s = s.replace(/[\s　・･·.,、。「」『』()（）~〜～!?！？_\-]/g, '');
    return s;
  }
  function isKanji(t) { return /[一-鿿]/.test(t); }
  /* 前が一致を認めてよい言葉か(2文字以上、または1文字の漢字・数字)。1文字のひらがな・カタカナ・記号は、完全一致だけ */
  function prefixOk(qn) { return qn.length >= 2 || isKanji(qn) || /[0-9]/.test(qn); }
  /* 区切りの記号(・ 、 , / ; など)。1つの欄に「犬・猫」と入れたときは、複数の言葉として分ける */
  var SPLIT = /[、，,・･\/／;；]/;
  var WS = /[\s　]+/;                       // 空白(半角・全角)。こちらは、つなげた形が辞書に完全にあれば1つの言葉に戻す
  var PARTICLE = /[がをにはのとでもや]$/;     // 入れた言葉の終わりの助詞
  var KANA_ONLY = /^[ぁ-ゖー]+$/;

  /* 終わりの助詞を1つ落とした形(落とすと2文字より短くなるとき、助詞でないときは、そのまま) */
  function stripParticle(qn) {
    return (qn.length >= 3 && PARTICLE.test(qn)) ? qn.slice(0, -1) : qn;
  }
  /* 2つの言葉の違いが1文字までか(入れ替えは数えない) */
  function near1(a, b) {
    var la = a.length, lb = b.length, i = 0;
    if (Math.abs(la - lb) > 1) return false;
    while (i < la && i < lb && a.charAt(i) === b.charAt(i)) i++;
    if (i === la && i === lb) return true;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
    if (la > lb) return a.slice(i + 1) === b.slice(i);
    return a.slice(i) === b.slice(i + 1);
  }
  /* 2文字の言葉どうし: 頭の1文字が同じか、後ろの1文字が同じで頭が同じ行のかな(ぬ・ね など。あ行は除く) */
  var ROWS = ['かきくけこ', 'がぎぐげご', 'さしすせそ', 'ざじずぜぞ', 'たちつてと', 'だぢづでど', 'なにぬねの', 'はひふへほ', 'ばびぶべぼ', 'ぱぴぷぺぽ', 'まみむめも', 'やゆよ', 'らりるれろ'];
  function sameRow(a, b) {
    for (var i = 0; i < ROWS.length; i++) if (ROWS[i].indexOf(a) >= 0 && ROWS[i].indexOf(b) >= 0) return true;
    return false;
  }
  function near2(q, t) {
    return q.charAt(0) === t.charAt(0) || (q.charAt(1) === t.charAt(1) && sameRow(q.charAt(0), t.charAt(0)));
  }
  /* 2文字ずつの重なり。「ー」「っ」を含む2文字は、どんな言葉にもあるので数えない */
  function sharesBigram(q, t) {
    for (var i = 0; i + 2 <= q.length; i++) {
      var g = q.slice(i, i + 2);
      if (g.indexOf('ー') >= 0 || g.indexOf('っ') >= 0) continue;
      if (t.indexOf(g) >= 0) return true;
    }
    return false;
  }

  /* ── 辞書の索引(文の idx.<id> から作る。同じ文なら作り直さない) ── */
  function buildIndex(part) {
    var ids = Object.keys(T.w), out = [];
    for (var i = 0; i < ids.length; i++) {
      var raw = part['idx.' + ids[i]];
      if (typeof raw !== 'string') continue;
      var segs = raw.split('|'), terms = [];
      for (var j = 0; j < segs.length; j++) {
        var n = norm(segs[j]);
        if (n) terms.push({ t: n, kind: j === 0 ? 0 : (j === 1 ? 1 : 2) });
      }
      out.push({ id: ids[i], head: String(segs[0]).replace(/^\s+|\s+$/g, '') || ids[i], order: out.length, terms: terms });
    }
    return out;
  }
  function indexOf(part) {
    if (!part) throw new Error('FukugoM.dream: 夢の言葉の文(ctx.part)が読まれていない');
    if (cache.part !== part || cache.table !== T) { cache = { part: part, table: T, index: buildIndex(part) }; }
    return cache.index;
  }

  function cmp(a, b) {
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }
  /* 1つの項目の、言葉への当たり方: [段階(1 完全 2 前 3 含む), 種類(0 見出し 1 よみ 2 似た言葉), 長さの差, 並び順]。当たらなければ null */
  /* 入れた言葉の中に、辞書の語 t(種類 kind)が含まれるのを、当たりと認めてよいか。
     かなだけの2文字以下の語は認めない(長めの言葉の途中が、関係のない語に当たるため)。1文字の語は、漢字の見出しか、入れた言葉が4文字までのときだけ */
  function containedOk(t, kind, qn) {
    if (t.length >= 3) return true;
    if (t.length === 2) return !KANA_ONLY.test(t);
    return isKanji(t) && (kind === 0 || qn.length <= 4);
  }
  function hit(e, qn, qs) {
    var best = null;
    for (var i = 0; i < e.terms.length; i++) {
      var t = e.terms[i].t, level = 0;
      if (t === qn) level = 1;
      else if (t.indexOf(qn) === 0 && prefixOk(qn)) level = 2;
      else if (qn.length >= 2 && t.indexOf(qn) >= 0) level = 3;
      else if (qn.indexOf(t) >= 0 && containedOk(t, e.terms[i].kind, qn)) level = 3;
      if (!level && qs !== qn && t === qs) level = 2;       // 終わりの助詞を落とした形が、語と同じ
      if (!level) continue;
      var key = [level, e.terms[i].kind, Math.abs(t.length - qn.length), e.order];
      if (!best || cmp(key, best) < 0) best = key;
    }
    return best;
  }
  /* 見つからなかったときの近さ(大きいほど近い。0 は近くない) */
  function nearness(e, qn) {
    var s = 0;
    for (var i = 0; i < e.terms.length; i++) {
      var t = e.terms[i].t, v = 0;
      if (qn.length >= 3 && t.length >= 3 && near1(qn, t)) v = 4;
      else if (qn.length === 2 && t.length === 2 && near2(qn, t)) v = 3;
      else if (qn.length >= 2 && t.length >= 2 && t.slice(0, 2) === qn.slice(0, 2)) v = 3;
      else if (qn.length >= 2 && sharesBigram(qn, t)) v = 2;
      if (v > s) s = v;
    }
    return s;
  }
  function brief(e) { return { id: e.id, head: e.head }; }

  /* 言葉を1つ引く。見つかれば { id, head, level, alts[] }、なければ { id: null, cands[] } */
  function lookupIn(index, q) {
    var qn = norm(q), i;
    if (!qn) return { id: null, head: null, level: null, alts: [], cands: [] };
    var hits = [], qs = stripParticle(qn);
    for (i = 0; i < index.length; i++) {
      var h = hit(index[i], qn, qs);
      if (h) hits.push({ key: h, e: index[i] });
    }
    if (hits.length) {
      hits.sort(function (a, b) { return cmp(a.key, b.key); });
      var top = hits[0], alts = [];
      for (i = 1; i < hits.length && alts.length < 3; i++) if (hits[i].key[0] === top.key[0]) alts.push(brief(hits[i].e));
      return { id: top.e.id, head: top.e.head, level: LEVELS[top.key[0]], alts: alts, cands: [] };
    }
    var near = [];
    for (i = 0; i < index.length; i++) {
      var s = nearness(index[i], qn);
      if (s) near.push({ s: s, e: index[i] });
    }
    near.sort(function (a, b) { return (b.s - a.s) || (a.e.order - b.e.order); });
    var cands = [];
    for (i = 0; i < near.length && cands.length < 5; i++) cands.push(brief(near[i].e));
    return { id: null, head: null, level: null, alts: [], cands: cands };
  }
  function lookup(part, q) { return lookupIn(indexOf(part), q); }

  /* ── しるし ── */
  function flowOf(list) {
    var top = null, i;
    for (i = 0; i < list.length; i++) if (!top || Math.abs(list[i].tone) > Math.abs(top.tone)) top = list[i];
    if (!top) return null;
    if (top.th === 'people' || top.th === 'love') return 'connect';
    if (top.th === 'work') return 'advance';
    if (top.th === 'money') return 'expand';
    if (top.th === 'health') return 'settle';
    return top.tone > 0 ? 'expand' : (top.tone < 0 ? 'pause' : 'change');
  }
  function signsOf(list) {
    var themes = Reading.emptyThemes(), i;
    for (i = 0; i < list.length; i++) {
      var w = list[i];
      themes[w.th] += w.tone;
      if (w.th !== 'general') themes.general += w.tone * 0.5;
    }
    for (var k in themes) if (themes.hasOwnProperty(k)) themes[k] = Math.max(-2, Math.min(2, themes[k]));
    return { themes: themes, flow: flowOf(list), slices: null, dates: null, element: null, timeLuck: false };
  }

  /* ── 結果を作る ── */
  /* 入れた言葉を、1語ずつに分ける。区切りの記号で分け、空白でも分ける(つなげた形が辞書に完全にあるときだけ、空白のまま1語に戻す) */
  function cleanWords(input, index) {
    var src = input && input.words, out = [];
    if (typeof src === 'string') src = [src];
    for (var i = 0; src && i < src.length && out.length < MAX_WORDS; i++) {
      var parts = String(src[i] == null ? '' : src[i]).slice(0, MAX_LEN).split(SPLIT);
      for (var k = 0; k < parts.length && out.length < MAX_WORDS; k++) {
        var s = parts[k].replace(/^[\s　]+|[\s　]+$/g, '');
        if (!s) continue;
        var pieces = s.split(WS);
        if (pieces.length > 1 && lookupIn(index, pieces.join('')).level !== 'exact') {
          for (var m = 0; m < pieces.length && out.length < MAX_WORDS; m++) if (pieces[m]) out.push(pieces[m]);
        } else out.push(s);
      }
    }
    return out;
  }

  function run(mode, input, ctx) {
    if (mode !== 'words') throw new Error('FukugoM.dream: 知らない占い方 ' + mode);
    if (!T) throw new Error('FukugoM.dream: 表(' + TONE_PATH + ')がまだ読まれていない(load を先に)');
    ctx = ctx || {};
    var part = ctx.part ? ctx.part('dream') : null;
    var index = indexOf(part);
    var words = cleanWords(input, index);
    if (!words.length) throw new Error('FukugoM.dream: 夢の言葉が入っていない');
    var data = { words: [], pairs: [], found: 0 };
    var blocks = [], seen = {}, found = [], i, j;
    var missing = false;

    for (i = 0; i < words.length; i++) {
      var r = lookupIn(index, words[i]);
      var item = { q: words[i], id: r.id, head: r.head, level: r.level, cat: null, th: null, tone: null, alts: r.alts, cands: r.cands, dup: false };
      if (r.id) {
        var row = T.w[r.id];
        item.cat = T.cats[row[0]]; item.th = T.ths[row[1]]; item.tone = row[2];
        item.catNo = row[0];
        if (seen[r.id]) item.dup = true;
        else {
          seen[r.id] = true;
          found.push(item);
          data.found++;
          blocks.push(Reading.block('word' + (i + 1), 'dream.lab.blockWord' + (i + 1),
            [Reading.para('dream.w.' + r.id, WEIGHTS[i], item.th, item.tone)], 'word:' + i));
        }
      } else missing = true;
      data.words.push(item);
    }

    /* 2つ以上そろったとき: 分類の組み合わせ(分類の順番で A ≤ B。同じキーは1回だけ) */
    if (found.length >= 2) {
      var paras = [], used = {};
      for (i = 0; i < found.length; i++) for (j = i + 1; j < found.length; j++) {
        var a = Math.min(found[i].catNo, found[j].catNo), b = Math.max(found[i].catNo, found[j].catNo);
        var key = T.cats[a] + '.' + T.cats[b];
        if (used[key]) continue;
        used[key] = true;
        data.pairs.push(key);
        paras.push(Reading.para('dream.combo.' + key, COMBO_WEIGHT, 'general', 0));
      }
      blocks.push(Reading.block('combo', 'dream.lab.blockCombo', paras, null));
    }
    /* 見つからなかった言葉があるときは、そのまとまりを先頭に置く(ひとことの絵は最初のまとまりのものだけが出るため、見つからなかったことが伝わる) */
    if (missing) blocks.unshift(Reading.block('notfound', 'dream.lab.blockNotFound', [], 'notfound'));
    blocks.push(Reading.block('note', 'dream.lab.blockNote', [], 'note'));

    return {
      v: 1, method: 'dream', mode: 'words',
      at: ctx.now != null ? ctx.now : Date.now(),
      period: null,
      input: { words: words, profile: (input && input.profile) || null },
      data: data,
      blocks: blocks,
      signs: signsOf(found),
      score: null
    };
  }

  function form(mode) {
    if (mode !== 'words') return [];
    return [{ id: 'words', type: 'words', label: 'dream.lab.words', max: MAX_WORDS }];
  }

  /* 表を読む(ブラウザで一度だけ。Node では最初から入っている) */
  function load() {
    if (T) return Promise.resolve();
    return Files.json(TONE_PATH).then(function (d) { T = d; });
  }

  return {
    id: 'dream',
    modes: ['words'],
    needs: { words: ['words'] },
    form: form,
    load: load,
    run: run,
    lookup: lookup,
    norm: norm,
    tone: function () { return T; }
  };
});
