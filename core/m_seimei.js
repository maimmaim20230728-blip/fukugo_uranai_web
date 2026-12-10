/* そよぎ式・複合占い 姓名判断の部品(FukugoM.seimei)
   ・名前の字の画数から、五格(天格・人格・地格・外格・総格)と三才(天・人・地の五行)を出して、数の持つ流れを読む。
     mode 'name'(一つの名前)と mode 'compare'(姓1つと、名の候補を5つまで。並べて見るだけで、順位は付けない)と、
     mode 'handle'(0.5.0 から。姓と名に分けないハンドルネームなど。区切りが無いので天格・人格・地格・外格は作らず、全部の画数=総格の数と、
     総格の一の位の五行(三才と同じ対応)を読む。区切りを勝手に作らない)。
   ・画数は data/seimei.json(data/sources/kanji_strokes.json から tools/build_seimei_data.js で作った小さな表)。
     設定 kyuji が false(初め)は、書いた字のまま日本の字形の画数。true は、字を旧字体(常用漢字表の括弧の字体)に直してから康熙字典式の画数。
     かなは、筆が紙から離れる回数(濁点は2、半濁点は1、小さい字は大きい字と同じ、ー は1)。
     英字(0.5.0 から)は、社名占いで広く使われる大文字の目安の表(LATIN。お名前.com「アルファベット・英語の社名占いはできる?」の表)。
     小文字は大文字にそろえる(多数派の数え方)。アクセントの付いた字(é など)は元の字で数える。全角の英数字は半角にしてから数える。
     数字は、かなと同じ「筆が紙から離れる回数」(4と5は2、ほかは1)。このアプリの決め方。
     記号(☆・♪・ハイフン・点・絵文字など)は、画数の決まりが無いので数えない(handle のときだけ。社名占いでも除くのが主流)。姓名のときは今までどおり見つからない字として知らせる。々は前の字と同じ(ゝ ヽ も同じ、ゞ ヾ は2を足す)。
     々・ゝ・ゞ・ヽ・ヾ は元データの kana で値が null(数字を持たない)で、表の kn にも入れない。ここ(count)が、直前の字の画数から決まりどおりに数える(null を0として足さない)。漢字の後の々も同じ決まり。
     表に無い字・姓や名が空・長すぎるときは、推し量らずに、run() が Error を投げる(docs/stage1_spec.md 8章の入力の食い違いと同じ流儀)。
     message は ctx.t があれば t(文のキー) に、字があれば空白で区切って並べたもの(ctx.t が無ければキーと字)。err.user = true を付け、
     err.error(文のキー)と err.chars(字の配列)も持たせる。画面(ui/form.js)は message を欄の下に出すだけ。
     先に確かめたいときは check(mode, input, ctx) を使う(問題がなければ null。あれば { error, chars })。
   ・五格の式と霊数(熊崎健翁『運命の神秘 附録・撰名字引』1930 の五格の式と仮成数): 天格=姓の合計、地格=名の合計、人格=姓の最後の字+名の最初の字、
     総格=全部、外格=総格-人格。一字姓は天格に1、一字名は地格に1を足し、外格には仮成数を含め、総格には足さない(両方一字のとき外格は2)。
     82以上は80を引く(熊崎1930の81頁の注: 81を超えたら盈数の80を除く。81を引く流派もある)。
     総格に仮成数を足さないのは熊崎1930の49頁の本文どおり。同じ本の48頁の図と84頁の実例は一字名の総格に足していて食い違う(画面の注 lab.noteReisu に決めつけずに書く)。流派によっては天格・地格にも足さない・20歳以上のときだけ足す・霊数を足さない。
     81の出どころは「熊崎が河図洛書に由来と書いている(1929)」(蔡沈の八十一数を出どころにしない)。三才の「一の位を五行にする」の起源は断言しない。
     熊崎の流派の名乗りや方法の名前は、画面に出る文・部品の文・表に使わない(算法は自前の言葉で書く。理由は docs/research/seimei_rules.md の trademark)。
   ・三才: 天格・人格・地格の一の位の五行(1・2 木、3・4 火、5・6 土、7・8 金、9・0 水。十干の並びと同じ)。木火土金水の相生と相剋(春秋繁露)で関係を見る。
   ・よい悪いの言葉(大吉・凶など)は画面にも文にも出さない。81数の伝統の級は、data/seimei.json の t81 に数(tone: +1〜-1)として持つだけ。
     点数は付けない(timeLuck は false)。期間は使わない(結果の period は null。ctx.period が何でも同じ結果)。
   ・候補の比べ(compare)は、入れた順のまま並べる。順位・おすすめ・点を付けない。
   ・同じ入力なら、いつも同じ結果。乱数は使わない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./reading.js'), require('./files.js'), require('../data/seimei.json'));
  } else {
    root.FukugoM = root.FukugoM || {};
    root.FukugoM.seimei = factory(root.FukugoReading, root.FukugoFiles, null);
  }
})(this, function (Reading, Files, init) {
  'use strict';
  var ID = 'seimei';
  var DATA_PATH = 'data/seimei.json';
  var MODES = ['name', 'compare', 'handle'];
  var KAKU = ['ten', 'jin', 'chi', 'gai', 'so'];          /* 天格 人格 地格 外格 総格(図の並び) */
  var KAKU_ORDER = ['jin', 'so', 'chi', 'gai', 'ten'];    /* 読みの並び(重い順) */
  var ELEMS = ['wood', 'fire', 'earth', 'metal', 'water'];
  var W_NAME = { jin: 1, so: 0.9, chi: 0.6, gai: 0.5, ten: 0.4 };
  var W_KAKU = { jin: 0.15, so: 0.15, chi: 0.15, gai: 0.15, ten: 0.15 };           /* name: 五格の意味の段落(数の段落より軽く) */
  var W_MEANING = { jin: 0.9, so: 0.85, chi: 0.8, gai: 0.7, ten: 0.6 };            /* compare: 五格の意味(ひとことは、どの候補にも偏らないこの段落から出る) */
  var W_CAND = 0.3;                                                                /* compare: 候補ごとの数の段落(どの候補も同じ重み) */
  var W_SANSAI = 0.7;
  var MAX_LEN = 10;                                                                /* 姓・名それぞれの字数の上限 */
  var MAX_CAND = 5;
  var MAX_HANDLE = 20;                                                             /* ハンドルネームの字数の上限(数えない記号もふくむ) */
  var W_HANDLE = { frame: 0.6, num: 1, gyo: 0.7 };
  /* 英字の大文字の画数(目安の表)。小文字は大文字にそろえる */
  var LATIN = { A: 3, B: 2, C: 1, D: 2, E: 4, F: 3, G: 2, H: 3, I: 3, J: 2, K: 3, L: 2, M: 4, N: 3, O: 1, P: 2, Q: 2, R: 3, S: 1, T: 2, U: 1, V: 2, W: 4, X: 2, Y: 3, Z: 3 };
  /* 数字は筆が紙から離れる回数 */
  var DIGIT = { '0': 1, '1': 1, '2': 1, '3': 1, '4': 2, '5': 2, '6': 1, '7': 1, '8': 1, '9': 1 };
  var REP_SAME = { '々': 1, 'ゝ': 1, 'ヽ': 1 };
  var REP_VOICED = { 'ゞ': 1, 'ヾ': 1 };
  var D = null;        /* { S: 字→[日本の字形, 康熙字典式], KY: 新字→旧字, KYM, K: かな→画数, T81 } */

  function K(name) { return ID + '.' + name; }
  function clone(o) { return o == null ? null : JSON.parse(JSON.stringify(o)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function chars(s) { return Array.from(s); }
  function sum(a) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i]; return t; }

  /* 表を読みやすい形にする */
  function setData(d) {
    var S = {}, K2 = {}, key, parts, a, b, list, i, n;
    for (key in d.s) {
      if (!has(d.s, key)) continue;
      parts = key.split('/'); a = +parts[0]; b = parts.length > 1 ? +parts[1] : a;
      list = chars(d.s[key]);
      for (i = 0; i < list.length; i++) S[list[i]] = [a, b];
    }
    for (n in d.kn) {
      if (!has(d.kn, n)) continue;
      list = chars(d.kn[n]);
      for (i = 0; i < list.length; i++) K2[list[i]] = +n;
    }
    D = { S: S, KY: d.ky, KYM: d.kym || {}, K: K2, T81: d.t81, notice: d.notice };
  }
  if (init) setData(init);

  /* 表を読む(ブラウザで一度だけ。Node では最初から入っている) */
  function load() {
    if (D) return Promise.resolve();
    return Files.json(DATA_PATH).then(setData);
  }
  function need() { if (!D) throw new Error('FukugoM.seimei: 表(' + DATA_PATH + ')がまだ読まれていない(load を先に)'); }

  /* ── 入力のならし ── */
  /* 空白を除く。半角カタカナは全角にする。かなの後ろの結合の濁点・半濁点(U+3099・U+309A。分解された形)は、かなとまとめる(か+゛→が)。
     漢字は NFC にかけない(互換漢字の画数が変わるため) */
  /* かな(U+3041〜U+30FF)の直後の結合の濁点・半濁点(U+3099・U+309A)。ソースに直接書くと、エディタの正規化で壊れるので、コードから作る */
  var KANA_MARK = new RegExp('([' + String.fromCharCode(0x3041) + '-' + String.fromCharCode(0x30ff) + '])([' + String.fromCharCode(0x3099, 0x309a) + '])', 'g');
  /* 全角の英数字と記号(U+FF01〜U+FF5E)は半角に */
  var FULL_ASCII = new RegExp('[' + String.fromCharCode(0xff01) + '-' + String.fromCharCode(0xff5e) + ']+', 'g');
  /* 記号として数えない字(handle のときだけ): 半角の記号・ラテン1の記号・句読点や矢印や図形や絵の記号・CJK の記号・中黒・異体字セレクタ・絵文字(サロゲート) */
  var SYM = new RegExp('^(?:[' + String.fromCharCode(0x21) + '-' + String.fromCharCode(0x2f) + String.fromCharCode(0x3a) + '-' + String.fromCharCode(0x40) +
    String.fromCharCode(0x5b) + '-' + String.fromCharCode(0x60) + String.fromCharCode(0x7b) + '-' + String.fromCharCode(0x7e) +
    String.fromCharCode(0xa0) + '-' + String.fromCharCode(0xbf) + String.fromCharCode(0xd7) + String.fromCharCode(0xf7) +
    String.fromCharCode(0x2000) + '-' + String.fromCharCode(0x2bff) + String.fromCharCode(0x3000) + '-' + String.fromCharCode(0x3004) +
    String.fromCharCode(0x3008) + '-' + String.fromCharCode(0x303f) + String.fromCharCode(0x30fb) + String.fromCharCode(0xfe00) + '-' + String.fromCharCode(0xfe0f) +
    String.fromCharCode(0xff61) + '-' + String.fromCharCode(0xff65) + ']|[' + String.fromCharCode(0xd800) + '-' + String.fromCharCode(0xdbff) + '][' + String.fromCharCode(0xdc00) + '-' + String.fromCharCode(0xdfff) + '])$');
  function latinOf(c) {
    var b = c.normalize ? c.normalize('NFD').charAt(0) : c;
    if (/^[A-Za-z]$/.test(b)) return b.toUpperCase();
    return null;
  }
  function clean(s) {
    s = String(s == null ? '' : s);
    s = s.replace(FULL_ASCII, function (m) { return m.normalize ? m.normalize('NFKC') : m; });
    s = s.replace(/[｡-ﾟ]+/g, function (m) { return m.normalize ? m.normalize('NFKC') : m; });
    s = s.replace(KANA_MARK, function (m) { return m.normalize ? m.normalize('NFC') : m; });
    return s.replace(/[\s　]+/g, '');
  }

  /* ── 画数 ──
     字ごとに { c: 書いた字, u: 数えた字(旧字体モードで直したとき・英字は大文字), n: 画数, kind: 'kanji'|'kana'|'rep'|'latin'|'digit'|'skip' }。
     表に無い字は unknown に入れる(その字の画数は 0 で items に残す)。skipSym が true のときは、記号を 'skip'(0画・数えない)にする */
  function count(str, kyuji, skipSym) {
    need();
    var list = chars(clean(str)), items = [], unknown = [], multi = [], i, c, prev = null, it;
    for (i = 0; i < list.length; i++) {
      c = list[i]; it = null;
      if (has(D.K, c)) it = { c: c, u: c, n: D.K[c], kind: 'kana' };
      else if (has(REP_SAME, c) || has(REP_VOICED, c)) {
        if (prev) it = { c: c, u: c, n: prev.n + (has(REP_VOICED, c) ? 2 : 0), kind: 'rep' };
      } else if (has(D.S, c)) {
        if (kyuji) {
          var u = has(D.KY, c) ? D.KY[c] : c;
          if (has(D.KYM, c)) multi.push(c);
          it = { c: c, u: u, n: has(D.S, u) ? D.S[u][1] : D.S[c][1], kind: 'kanji' };
        } else it = { c: c, u: c, n: D.S[c][0], kind: 'kanji' };
      } else if (has(DIGIT, c)) it = { c: c, u: c, n: DIGIT[c], kind: 'digit' };
      else if (latinOf(c)) { var L = latinOf(c); it = { c: c, u: L, n: LATIN[L], kind: 'latin' }; }
      else if (skipSym && SYM.test(c)) it = { c: c, u: c, n: 0, kind: 'skip' };
      if (!it) { unknown.push(c); it = { c: c, u: c, n: 0, kind: 'unknown' }; }
      items.push(it); prev = it;
    }
    return { items: items, unknown: unknown, multi: multi };
  }

  /* ── 五格 ── */
  function fold81(n) { while (n > 81) n -= 80; return n; }
  /* 姓の画数の並びと名の画数の並びから。霊数は一字姓・一字名のとき */
  function kaku(sn, mn) {
    var oneS = sn.length === 1, oneM = mn.length === 1;
    var ss = sum(sn), sm = sum(mn);
    var raw = { ten: ss + (oneS ? 1 : 0), jin: sn[sn.length - 1] + mn[0], chi: sm + (oneM ? 1 : 0), gai: 0, so: ss + sm };
    raw.gai = raw.so - raw.jin + (oneS ? 1 : 0) + (oneM ? 1 : 0);
    var num = {};
    for (var i = 0; i < KAKU.length; i++) num[KAKU[i]] = fold81(raw[KAKU[i]]);
    return { raw: raw, num: num, reisu: { sei: oneS, mei: oneM } };
  }

  /* ── 三才 ── */
  function elemOfDigit(d) { d = ((d % 10) + 10) % 10; return d === 0 ? 4 : Math.floor((d - 1) / 2); }
  /* 五行の番号 a から b への関係: same 同じ・gen aがbを生む・genBy bがaを生む・ov aがbに勝つ・ovBy bがaに勝つ */
  function relation(a, b) {
    if (a === b) return 'same';
    if ((a + 1) % 5 === b) return 'gen';
    if ((b + 1) % 5 === a) return 'genBy';
    if ((a + 2) % 5 === b) return 'ov';
    return 'ovBy';
  }
  var REL_TONE = { same: 0.25, gen: 0.5, genBy: 0.5, ov: -0.5, ovBy: -0.5 };
  function sansaiOf(raw) {
    var e = [elemOfDigit(raw.ten), elemOfDigit(raw.jin), elemOfDigit(raw.chi)];
    var r = [relation(e[0], e[1]), relation(e[1], e[2])];
    return { ten: ELEMS[e[0]], jin: ELEMS[e[1]], chi: ELEMS[e[2]], rel: r, key: ELEMS[e[0]] + '.' + ELEMS[e[1]] + '.' + ELEMS[e[2]] };
  }
  /* 三才の向きの目安(tone)。伝統の相生・相剋から。画面と文には出さない。e は五行の名前3つ */
  function sansaiTone(a, b, c) {
    var ia = ELEMS.indexOf(a), ib = ELEMS.indexOf(b), ic = ELEMS.indexOf(c);
    return REL_TONE[relation(ia, ib)] + REL_TONE[relation(ib, ic)];
  }
  function toneOf(n) { need(); return D.T81[n - 1]; }

  /* ── 結果の部品 ── */
  function para(k, w, tone) { return Reading.para(K(k), w, 'general', tone); }
  function ap(list, a) { for (var i = 0; i < a.length; i++) list.push(a[i]); }

  /* 数え方の注意の段落(ラベルの文。じっくりだけに出る) */
  function noteParas(kyuji, flags, compare) {
    var ps = [];
    if (compare) ps.push(Reading.para(K('lab.noteCompare'), 0.1, null, null));
    ps.push(Reading.para(K(kyuji ? 'lab.noteCountOld' : 'lab.noteCountNew'), 0.1, null, null));
    if (flags.kana) ps.push(Reading.para(K('lab.noteKana'), 0.1, null, null));
    if (flags.latin) ps.push(Reading.para(K('lab.noteLatin'), 0.1, null, null));
    if (flags.digit) ps.push(Reading.para(K('lab.noteDigit'), 0.1, null, null));
    if (flags.multi) ps.push(Reading.para(K('lab.noteKyujiMulti'), 0.1, null, null));
    if (flags.reisu) ps.push(Reading.para(K('lab.noteReisu'), 0.1, null, null));
    if (flags.over) ps.push(Reading.para(K('lab.noteOver81'), 0.1, null, null));
    ps.push(Reading.para(K('lab.noteSansai'), 0.1, null, null));
    ps.push(Reading.para(K('lab.noteOrigin'), 0.1, null, null));
    return ps;
  }

  function flagsOf(partsList, k, multi) {
    var f = { kana: false, latin: false, digit: false, skip: false, reisu: false, over: false, multi: multi.length > 0 }, i, j, items, kd;
    for (i = 0; i < partsList.length; i++) {
      items = partsList[i];
      for (j = 0; j < items.length; j++) {
        kd = items[j].kind;
        if (kd === 'kana' || kd === 'rep') f.kana = true;
        else if (kd === 'latin') f.latin = true;
        else if (kd === 'digit') f.digit = true;
        else if (kd === 'skip') f.skip = true;
      }
    }
    for (i = 0; i < k.length; i++) {
      if (k[i].reisu.sei || k[i].reisu.mei) f.reisu = true;
      for (j = 0; j < KAKU.length; j++) if (k[i].raw[KAKU[j]] > 81) f.over = true;
    }
    return f;
  }

  function nums(items) { var a = [], i; for (i = 0; i < items.length; i++) a.push(items[i].n); return a; }
  function allItems(a) { var o = [], i; for (i = 0; i < a.length; i++) ap(o, a[i]); return o; }
  function uniq(list) { var o = [], i; for (i = 0; i < list.length; i++) if (o.indexOf(list[i]) < 0) o.push(list[i]); return o; }

  function emptySigns() { return { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: null, timeLuck: false }; }
  /* 入力の食い違いは、画面がそのまま出せる文を message にした Error にして投げる */
  function userError(key, bad, ctx) {
    bad = bad || [];
    var msg = ctx && ctx.t ? ctx.t(key) : key;
    if (bad.length) msg += ' ' + bad.join(' ');
    var err = new Error(msg);
    err.user = true; err.error = key; err.chars = bad;
    return err;
  }

  /* 入力を決める。問題があれば { error, chars } を返す。なければ { ok: true, ... } */
  function prepare(mode, input, ctx) {
    if (MODES.indexOf(mode) < 0) throw new Error('FukugoM.seimei: 知らない占い方 ' + mode);
    need();
    input = input || {}; ctx = ctx || {};
    var kyuji = input.kyuji != null ? !!input.kyuji : !!(ctx.settings && ctx.settings.kyuji);
    var sei, meis, used, i;
    if (mode === 'handle') {
      var raw = clean(input.handle);
      used = { handle: raw, kyuji: kyuji };
      if (!raw) return { error: 'seimei.lab.errNeedHandle', chars: [], used: used };
      if (chars(raw).length > MAX_HANDLE) return { error: 'seimei.lab.errHandleTooLong', chars: [], used: used };
      var ch = count(raw, kyuji, true);
      if (ch.unknown.length) return { error: 'seimei.lab.errUnknownChar', chars: uniq(ch.unknown), used: used };
      var cnt = 0;
      for (i = 0; i < ch.items.length; i++) if (ch.items[i].kind !== 'skip') cnt++;
      if (!cnt) return { error: 'seimei.lab.errHandleNoCount', chars: [], used: used };
      return { ok: true, mode: mode, kyuji: kyuji, used: used, items: ch.items, multi: uniq(ch.multi) };
    }
    if (mode === 'name') {
      var nm = input.name;
      if (!nm || (!clean(nm.sei) && !clean(nm.mei))) nm = input.profile && input.profile.name ? input.profile.name : nm;
      if (!nm || (!clean(nm.sei) && !clean(nm.mei))) throw new Error('FukugoM.seimei: 名前が入っていない');
      sei = clean(nm.sei); meis = [clean(nm.mei)];
      used = { name: { sei: sei, mei: meis[0] }, kyuji: kyuji, profile: clone(input.profile) };
    } else {
      var ns = input.names;
      if (!ns) throw new Error('FukugoM.seimei: 名前の候補が入っていない');
      sei = clean(ns.sei); meis = [];
      var src = ns.mei || [];
      for (i = 0; i < src.length && meis.length < MAX_CAND; i++) { var m = clean(src[i]); if (m) meis.push(m); }
      if (!sei && !meis.length) throw new Error('FukugoM.seimei: 名前の候補が入っていない');
      used = { names: { sei: sei, mei: meis.slice() }, kyuji: kyuji };
    }
    var fail = function (key, bad) { return { error: key, chars: bad || [], used: used }; };
    if (!sei) return fail('seimei.lab.errNeedSei');
    if (!meis.length || (mode === 'name' && !meis[0])) return fail('seimei.lab.errNeedMei');
    if (chars(sei).length > MAX_LEN) return fail('seimei.lab.errTooLong');
    for (i = 0; i < meis.length; i++) if (chars(meis[i]).length > MAX_LEN) return fail('seimei.lab.errTooLong');
    var cs = count(sei, kyuji), cm = [], bad = cs.unknown.slice(), multi = cs.multi.slice();
    for (i = 0; i < meis.length; i++) { var c2 = count(meis[i], kyuji); cm.push(c2); ap(bad, c2.unknown); ap(multi, c2.multi); }
    if (bad.length) return fail('seimei.lab.errUnknownChar', uniq(bad));
    return { ok: true, mode: mode, kyuji: kyuji, used: used, sei: cs.items, meis: cm.map(function (x) { return x.items; }), multi: uniq(multi) };
  }

  /* 問題がなければ null。あれば { error, chars }(error は文のキー) */
  function check(mode, input, ctx) {
    var p = prepare(mode, input, ctx);
    return p.ok ? null : { error: p.error, chars: p.chars };
  }

  function stat(sei, mei) {
    var k = kaku(nums(sei), nums(mei)), s = sansaiOf(k.raw);
    return { mei: mei, raw: k.raw, num: k.num, reisu: k.reisu, sansai: s };
  }

  function runName(p, ctx) {
    var st = stat(p.sei, p.meis[0]);
    var blocks = [Reading.block('overview', K('lab.blockOverview'), [], 'kaku')];
    for (var i = 0; i < KAKU_ORDER.length; i++) {
      var id = KAKU_ORDER[i];
      blocks.push(Reading.block(id, K('lab.hKaku_' + id), [
        Reading.para(K('kaku.' + id), W_KAKU[id], 'general', null),
        para('num.' + st.num[id], W_NAME[id], toneOf(st.num[id]))
      ], null, { n: st.raw[id] }));
    }
    blocks.push(Reading.block('sansai', K('lab.blockSansai'), [para('sansai.' + st.sansai.key, W_SANSAI, sansaiTone(st.sansai.ten, st.sansai.jin, st.sansai.chi))], 'sansai'));
    var flags = flagsOf([p.sei, p.meis[0]], [st], p.multi);
    blocks.push(Reading.block('method', K('lab.blockMethod'), noteParas(p.kyuji, flags, false), null));
    /* しるし: 向きは言葉にせず、総合に重みづけた平均で持つ(総格と人格を重く)。元素は三才の五行の数 */
    var sg = emptySigns(), tw = 0, ts = 0, el = { system: 'east', wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (i = 0; i < KAKU.length; i++) { ts += W_NAME[KAKU[i]] * toneOf(st.num[KAKU[i]]); tw += W_NAME[KAKU[i]]; }
    ts += W_SANSAI * sansaiTone(st.sansai.ten, st.sansai.jin, st.sansai.chi); tw += W_SANSAI;
    sg.themes.general = Math.round(ts / tw * 1000) / 1000;
    el[st.sansai.ten]++; el[st.sansai.jin]++; el[st.sansai.chi]++;
    sg.element = el;
    var data = { kyuji: p.kyuji, sei: p.sei, mei: st.mei, raw: st.raw, num: st.num, reisu: st.reisu, sansai: st.sansai, multi: p.multi };
    return { v: 1, method: ID, mode: 'name', at: ctx.now != null ? ctx.now : Date.now(), period: null, input: p.used, data: data, blocks: blocks, signs: sg, score: Reading.scoreOf(sg) };
  }

  /* ハンドルネーム: 区切りが無いので、全部の画数(総格)の数と、その一の位の五行だけを読む */
  function runHandle(p, ctx) {
    var raw = sum(nums(p.items)), num = fold81(raw), el = ELEMS[elemOfDigit(raw)];
    var blocks = [Reading.block('overview', K('lab.blockOverview'), [], 'handle')];
    blocks.push(Reading.block('so', K('lab.hKaku_so'), [
      para('handle.so', W_HANDLE.frame, null),
      para('num.' + num, W_HANDLE.num, toneOf(num))
    ], null, { n: raw }));
    blocks.push(Reading.block('gyo', K('lab.blockGyo'), [para('gyo.' + el, W_HANDLE.gyo, null)], null, null));
    var f = flagsOf([p.items], [], p.multi);
    f.over = raw > 81;
    var ps = [Reading.para(K('lab.noteHandle'), 0.1, null, null)];
    var hasKanji = p.items.some(function (x) { return x.kind === 'kanji'; });
    if (hasKanji) ps.push(Reading.para(K(p.kyuji ? 'lab.noteCountOld' : 'lab.noteCountNew'), 0.1, null, null));
    if (f.kana) ps.push(Reading.para(K('lab.noteKana'), 0.1, null, null));
    if (f.latin) ps.push(Reading.para(K('lab.noteLatin'), 0.1, null, null));
    if (f.digit) ps.push(Reading.para(K('lab.noteDigit'), 0.1, null, null));
    if (f.skip) ps.push(Reading.para(K('lab.noteSkip'), 0.1, null, null));
    if (f.multi) ps.push(Reading.para(K('lab.noteKyujiMulti'), 0.1, null, null));
    if (f.over) ps.push(Reading.para(K('lab.noteOver81'), 0.1, null, null));
    ps.push(Reading.para(K('lab.noteGyo'), 0.1, null, null));
    ps.push(Reading.para(K('lab.noteOrigin'), 0.1, null, null));
    blocks.push(Reading.block('method', K('lab.blockMethod'), ps, null));
    var sg = emptySigns(), elc = { system: 'east', wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    sg.themes.general = toneOf(num);
    elc[el] = 1;
    sg.element = elc;
    var data = { kyuji: p.kyuji, items: p.items, raw: { so: raw }, num: { so: num }, gyo: el, multi: p.multi, handle: true };
    return { v: 1, method: ID, mode: 'handle', at: ctx.now != null ? ctx.now : Date.now(), period: null, input: p.used, data: data, blocks: blocks, signs: sg, score: Reading.scoreOf(sg) };
  }

  function runCompare(p, ctx) {
    var cands = [], i, j;
    for (i = 0; i < p.meis.length; i++) cands.push(stat(p.sei, p.meis[i]));
    var blocks = [Reading.block('cmp', K('lab.blockCompare'), [], 'compare')];
    var meaning = [];
    for (i = 0; i < KAKU_ORDER.length; i++) meaning.push(Reading.para(K('kaku.' + KAKU_ORDER[i]), W_MEANING[KAKU_ORDER[i]], 'general', null));
    blocks.push(Reading.block('meaning', K('lab.blockMeaning'), meaning, null));
    /* 天格は姓だけで決まるので、どの候補も同じ。一度だけ */
    blocks.push(Reading.block('ten', K('lab.hKaku_ten'), [para('num.' + cands[0].num.ten, W_CAND, toneOf(cands[0].num.ten))], null, { n: cands[0].raw.ten }));
    for (i = 0; i < cands.length; i++) {
      var c = cands[i], ps = [], ids = ['jin', 'so', 'chi', 'gai'];
      for (j = 0; j < ids.length; j++) ps.push(para('num.' + c.num[ids[j]], W_CAND, toneOf(c.num[ids[j]])));
      ps.push(para('sansai.' + c.sansai.key, W_CAND, sansaiTone(c.sansai.ten, c.sansai.jin, c.sansai.chi)));
      blocks.push(Reading.block('c' + i, K('lab.hCand'), ps, 'cand' + i, { n: i + 1 }));
    }
    var flags = flagsOf([p.sei].concat(p.meis), cands, p.multi);
    blocks.push(Reading.block('method', K('lab.blockMethod'), noteParas(p.kyuji, flags, true), null));
    var data = { kyuji: p.kyuji, sei: p.sei, cands: cands.map(function (c) { return { mei: c.mei, raw: c.raw, num: c.num, reisu: c.reisu, sansai: c.sansai }; }), multi: p.multi };
    var sg = emptySigns();
    return { v: 1, method: ID, mode: 'compare', at: ctx.now != null ? ctx.now : Date.now(), period: null, input: p.used, data: data, blocks: blocks, signs: sg, score: Reading.scoreOf(sg) };
  }

  function run(mode, input, ctx) {
    ctx = ctx || {};
    var p = prepare(mode, input, ctx);
    if (!p.ok) throw userError(p.error, p.chars, ctx);
    if (mode === 'handle') return runHandle(p, ctx);
    return mode === 'name' ? runName(p, ctx) : runCompare(p, ctx);
  }

  /* ── 入力の欄(docs/stage1_spec.md 10章) ── */
  function form(mode) {
    if (mode === 'name') return [{ id: 'name', type: 'name', label: K('lab.f_name') }];
    if (mode === 'compare') return [{ id: 'names', type: 'names', label: K('lab.f_names'), max: MAX_CAND }];
    if (mode === 'handle') return [{ id: 'handle', type: 'text', label: K('lab.f_handle'), max: MAX_HANDLE, ph: K('lab.ph_handle'), note: K('lab.noteHandleForm') }];
    throw new Error('FukugoM.seimei: 知らない占い方 ' + mode);
  }

  return {
    id: ID,
    modes: MODES.slice(),
    needs: { name: ['name'], compare: ['names'], handle: ['handle'] },
    form: form,
    load: load,
    run: run,
    check: check,
    count: count,
    kaku: kaku,
    fold81: fold81,
    sansaiOf: sansaiOf,
    sansaiTone: sansaiTone,
    elemOfDigit: elemOfDigit,
    relation: function (a, b) { return relation(ELEMS.indexOf(a), ELEMS.indexOf(b)); },
    toneOf: toneOf,
    clean: clean,
    ELEMS: ELEMS.slice(),
    KAKU: KAKU.slice(),
    MAX_CAND: MAX_CAND,
    MAX_LEN: MAX_LEN,
    MAX_HANDLE: MAX_HANDLE,
    LATIN: LATIN,
    DIGIT: DIGIT
  };
});
