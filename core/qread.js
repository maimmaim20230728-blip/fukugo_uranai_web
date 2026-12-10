/* そよぎ式・複合占い 問いを読む部品(FukugoQRead)
   ・自由に書いた問いを、端末の中の辞書(data/qread_ja.json)と、決まった読む順番で読む。AI もネットも使わない。
   ・読む順番(設計書 D:\メイン\問いを読むタロット_設計書_20261210.md の3章):
     0 表記をそろえる → 1 気をつける問い → 2 問いを区切る → 3 選ぶものと数 → 4 知りたいことの型 → 5 だれのことか
     → 6 反対の対(軸) → 7 条件 → 8 時の言い方 → 9 確かめのカードに出す形
   ・plan は、読んだ結果から札の並べ方(位置の役)を組む(設計書 5章)。人には順位を付けない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。後ろ読み (?<= と u フラグは使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoQRead = factory();
})(this, function () {
  'use strict';
  var MAX = 200, MAX_Q = 3, MAX_CARDS = 22;
  var CIRCLED = /[\u2460-\u2473]/g;
  var KANJI_N = { '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '十一': 11, '十二': 12 };
  var STATEMENT_END = /(ました|ます|です|でした|ている|ています|ておる|ております|ていて|けど|けれど|ので|から|みたい|ようだ|ようです|らしい|だ|た)$/;
  var REQUEST_Q = /(知りたい|しりたい|教えて(ください|下さい|ほしい)?|ほしい|欲しい)$/;

  /* ── 辞書を正規表現にする(一度だけ) ── */
  var compiled = null, compiledFrom = null;
  function re(s, f) { return new RegExp(s, f || ''); }
  function compile(d) {
    if (compiledFrom === d && compiled) return compiled;
    var c = {
      safety: d.safety.map(function (x) { return { id: x.id, cues: x.cues.map(function (s) { return re(s); }), demote: x.demote.map(function (s) { return re(s); }) }; }),
      weak: re(d.weak, 'g'), conj: re(d.conj), qform: re(d.qform), qword: re(d.qword),
      axes: d.axes.map(function (x) { return { id: x.id, a: re(x.a), b: re(x.b) }; }),
      types: d.types.map(function (x) { return { id: x.id, cues: x.cues.map(function (s) { return re(s); }) }; }),
      person: re(d.person, 'g'), self: re(d.self), optPerson: re(d.optPerson), optThing: re(d.optThing), unit: d.unit,
      cond: d.cond, condSkip: re(d.condSkip),
      time: d.time.map(function (x) { return { unit: x.unit, re: re(x.re) }; }),
      events: d.events.map(function (x) { return { id: x.id, re: re(x.re) }; }),
      themes: d.themes.map(function (x) { return { id: x.id, re: re(x.re) }; }),
      verbs: d.verbs
    };
    compiled = c; compiledFrom = d;
    return c;
  }

  /* ── 0 表記をそろえる ── */
  function toHalf(s) {
    // normalize が無い古いブラウザのための代わり(英数字と記号の全角だけ)
    return s.replace(/[\uFF01-\uFF5E]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); }).replace(/\u3000/g, ' ');
  }
  function hira(s) { return s.replace(/[\u30A1-\u30F6]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0x60); }); }
  function prep(text) {
    var raw = String(text == null ? '' : text).slice(0, MAX);
    var circled = [];
    // 丸数字は、そろえる前に取り出す(そろえると ① が 1 になり、①②③ が 123 につながるため)
    var s = raw.replace(CIRCLED, function (ch) { var n = ch.charCodeAt(0) - 0x2460 + 1; circled.push(n); return '\u3008' + n + '\u3009'; });
    s = s.normalize ? s.normalize('NFKC') : toHalf(s);
    s = s.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ');
    // 範囲の記号をそろえる(A-D・A−D・A~D・A〜D・AからD)
    s = s.replace(/([A-Za-z0-9])(さん|くん|君|ちゃん|社|校|番|月)?\s*[~\u301C\u2010\u2011\u2012\u2212\u30FC\-]\s*([A-Za-z0-9])/g, function (m, a, suf, b) { return a + (suf || '') + '\u301C' + b; });
    s = s.replace(/[?]{2,}/g, '?').replace(/[!]{2,}/g, '!');
    s = s.replace(/([二三四五六七八九十]|十[一二])(つ|人|名|社|校|件|案|か所|ヶ所|通り|択|か月|ヶ月|カ月)/g, function (m, k, u) { return (KANJI_N[k] || k) + u; });
    return { raw: raw, s: s, h: hira(s), circled: circled };
  }
  function test(r, t) { r.lastIndex = 0; return r.test(t.s) || r.test(t.h); }
  function find(r, t) { r.lastIndex = 0; var m = r.exec(t.s); if (!m) { r.lastIndex = 0; m = r.exec(t.h); } return m; }
  function T(s) { return { s: s, h: hira(s) }; }

  /* ── 1 気をつける問い ── */
  function safetyOf(t, c) {
    for (var i = 0; i < c.safety.length; i++) {
      var g = c.safety[i], hit = null;
      for (var j = 0; j < g.cues.length && !hit; j++) hit = find(g.cues[j], t);
      if (!hit) continue;
      if (g.id === 'strong') {
        // 「消えたいくらい恥ずかしい」のような言い回しは一段軽く(受け止めの一言だけ)
        var soft = false;
        for (j = 0; j < g.demote.length; j++) if (test(g.demote[j], t)) soft = true;
        if (soft) return { id: 'none', soft: true, hit: hit[0] };
      }
      return { id: g.id, soft: false, hit: hit[0] };
    }
    c.weak.lastIndex = 0;
    var w = (t.s.match(c.weak) || []).length;
    return { id: 'none', soft: w >= 2, hit: null };
  }

  /* ── 2 問いを区切る ── */
  function split(s, c) {
    var parts = [], cur = '', i, ch;
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i); cur += ch;
      if (ch === '?' || ch === '!' || ch === '\u3002' || ch === '.') { if (cur.replace(/[?!\u3002.\s]/g, '')) parts.push(cur); cur = ''; }
    }
    if (cur.replace(/\s/g, '')) parts.push(cur);
    // 問いでない文(事情の説明)は、次の問いの前置きにする
    var out = [], ctx = '';
    for (i = 0; i < parts.length; i++) {
      var p = parts[i].replace(/^\s+|\s+$/g, ''), body = p.replace(/[?!\u3002.\s]+$/, '');
      var bq = body.replace(/かどうか/g, '');
      var isQ = /\?$/.test(p) || c.qform.test(body) || (c.qword.test(bq) && !STATEMENT_END.test(body));
      var weak = isQ && !/\?$/.test(p) && REQUEST_Q.test(body);
      if (isQ) { if (out.length) out[out.length - 1].next = p; out.push({ text: p, ctx: ctx, weak: weak }); ctx = ''; } else ctx += p;
    }
    if (ctx) { if (out.length) out[out.length - 1].tail = ctx; else out.push({ text: ctx, ctx: '' }); }
    // 「〜を知りたい。〜?」は1つの問い(前の文を前置きにする)
    for (i = out.length - 2; i >= 0; i--) if (out[i].weak) { out[i + 1].ctx = out[i].ctx + out[i].text + out[i + 1].ctx; out.splice(i, 1); }
    // 時だけの短い問い(「今月?来月?」)は前の問いに足す
    for (i = out.length - 1; i >= 1; i--) {
      if (/^(今月|来月|再来月|今日|明日|今週|来週|春|夏|秋|冬)\?$/.test(out[i].text.replace(/\s/g, ''))) { out[i - 1].text += out[i].text; out[i - 1].next = out[i].next; out.splice(i, 1); }
    }
    // 選ぶものを短く並べただけの問い(「男の子?女の子?」「それはAさん?Bさん?」)は、前の問いに足す
    for (i = 1; i < out.length; i++) {
      var tx = out[i].text.replace(/\s/g, '');
      if (/^(それは|それって)?[A-Z](さん|くん|君|ちゃん|社|校|案)?\?$/.test(tx) || (/^(男|女)の子\?$/.test(tx) && /(男|女)の子\?$/.test(out[i - 1].text.replace(/\s/g, '')))) {
        out[i - 1].text += out[i].text; out[i - 1].next = out[i].next; out.splice(i, 1); i--;
      }
    }
    // 空白で区切っただけの2つの問い(「飽きたかな 別れたほうがいい?」)
    var res = [];
    out.forEach(function (o) {
      var m = /^(.{3,}?(かな|かなぁ|ですか|でしょうか|ますか|のか))\s+(.{3,})$/.exec(o.text);
      if (m) { res.push({ text: m[1], ctx: o.ctx, next: m[3] }); res.push({ text: m[3], ctx: '' }); } else res.push(o);
    });
    return res;
  }

  /* ── 3 選ぶものと数 ── */
  var LETTER = /(^|[^A-Za-z])([A-Z])(?![A-Za-z])/g;
  var TW = '(今年|来年|再来年|今月|来月|再来月|年末|年始|年内|月初|月末|月半ば|今週末|来週末|今週|来週|再来週|週末|平日|春|夏|秋|冬|午前|午後|朝|昼|夜|[0-9]+月|[0-9]+日|[日月火水木金土]曜(日)?|前日|当日|年明け|上半期|下半期|今日|明日|明後日|昨日|今夜|前|後|ボーナス前|ボーナス後)';
  var TIME_END = new RegExp(TW + '(に|で|の|ごろ|頃|中)?$'), TIME_START = new RegExp('^' + TW);
  function timeWord(x) { if (/^[日月火水木金土]$/.test(x)) return x; var m = TIME_END.exec(x) || TIME_START.exec(x); return m ? m[1] : null; }
  var YESNO = /(る|れる|える|ける|せる|てる|でる|た|ない|ある|いる|ます|ですか|でしょうか|ますか|かな|かなぁ|かなあ|のか|の|か|かね|かしら)$/;
  function optionsOf(t, c, circled) {
    var s = t.s, m, names = [], n = null, kind = null;
    var rg = /(^|[^A-Za-z])([A-Z])(さん|くん|君|ちゃん|社|校|案)?\u301C([A-Z])(?![A-Za-z])/.exec(s) ||
      /(^|[^A-Za-z])([A-Z])(さん|くん|君|ちゃん|社|校|案)?から([A-Z])(さん|くん|君|ちゃん|社|校|案)?まで/.exec(s);
    if (rg) {
      var a = rg[2].charCodeAt(0), b = rg[4].charCodeAt(0);
      if (b > a && b - a < 12) { for (var k = a; k <= b; k++) names.push(String.fromCharCode(k)); }
    }
    if (!names.length) {
      LETTER.lastIndex = 0;
      while ((m = LETTER.exec(s))) if (names.indexOf(m[2]) < 0) names.push(m[2]);
      if (names.length < 2) names = [];
    }
    // 「ABCの3プラン」「A B C D」のように続けて書いた記号(アルファベット順に2〜6つ)
    if (!names.length && /どれ|どちら|どっち|どの|選|のうち|から/.test(s)) {
      var cl = /(^|[^A-Za-z])([A-Z]{2,6})(?![A-Za-z])/.exec(s);
      if (cl) {
        var okc = true;
        for (var ci = 1; ci < cl[2].length; ci++) if (cl[2].charCodeAt(ci) !== cl[2].charCodeAt(ci - 1) + 1) okc = false;
        if (okc) names = cl[2].split('');
      }
    }
    // 「プランは1〜6」「第1志望から第7志望」「1〜5番」(番号の範囲。月・日・時・人数などの範囲は除く)
    if (!names.length && /(プラン|案|コース|志望|番号|番|位|候補|パターン|タイプ|ランク|段階|班|組|号)/.test(s)) {
      var nr = /第?([0-9]{1,2})(?:プラン|案|コース|志望|番|位|候補|パターン|号|班|組|番目|つ|個)?\s*(?:\u301C|から)\s*第?([0-9]{1,2})/.exec(s);
      if (nr && !/^\s*(月|日|時|年|歳|分|万|円|%|週|回|か月|ヶ月|カ月|kg|キロ|人|名|割)/.test(s.slice(nr.index + nr[0].length)) && +nr[2] > +nr[1] && +nr[2] - +nr[1] < 12) {
        for (var nk = +nr[1]; nk <= +nr[2]; nk++) names.push(String(nk));
      }
    }
    // 「ブログ・動画編集・せどり」(中黒で並べた候補。選ぶ手がかりがあるときだけ)
    if (!names.length && /どれ|どの|どこ|どっち|どちら|いつ|一番|いちばん|中で|うち|迷|選|候補|優先|から(始|やる|やっ)/.test(s)) {
      var ng = /([^\s、,。?・]{1,14}(?:・[^\s、,。?・]{1,14}){1,8})/.exec(s);
      if (ng && !/^[A-Za-z]$/.test(ng[1].charAt(0) + '') ) {
        var gp = ng[1].split('・').map(function (x, gi, ga) {
          if (gi === 0) { var f0 = x.replace(/^.*[はがをにでと](?=.)/, ''); return f0; }
          if (gi === ga.length - 1) { var l0 = x.replace(/(のうち|の中|のなか|のどれ|のどこ|のどちら|のどっち|のいつ|から|で|が|は|を|に|の).*$/, ''); return l0 || x; }
          return x;
        }).filter(function (x) { return x; });
        if (gp.length >= 2 && gp.length <= 12) names = gp;
      }
    }
    var cn = (s.match(/\u3008\d+\u3009/g) || []).length;
    var cr = /\u3008(\d+)\u3009\s*(?:から|\u301C)\s*\u3008(\d+)\u3009/.exec(s);
    if (!names.length && cr && +cr[2] > +cr[1] && +cr[2] - +cr[1] < 12) { for (var q0 = +cr[1]; q0 <= +cr[2]; q0++) names.push(String(q0)); }
    if (!names.length && cn >= 2) { for (var q = 1; q <= cn; q++) names.push(String(q)); }
    var nl = /(?:^|[^0-9])([0-9](?:[、,][0-9])+)(?![0-9])/.exec(s);
    if (!names.length && nl && /どれ|どの|どちら|選/.test(s)) names = nl[1].split(/[、,]/);
    var ur = re(c.unit, 'g'), u, nu = null, unitWord = null;
    var chooseCtx = /どの|どれ|誰|だれ|どちら|どっち|一番|いちばん|中で|うち|択|候補/.test(s);
    while ((u = ur.exec(s))) {
      if (/か月|ヶ月|カ月/.test(u[2])) continue;
      if (u[2] !== '択' && !chooseCtx && !/^\s*(いる|いて|います|ある|あって|あります|から|の中|のうち)/.test(s.slice(u.index + u[0].length))) continue;
      var v = +u[1];
      if (v >= 2 && v <= 12) { nu = v; unitWord = u[2]; break; }
    }
    // 「今年か来年か」「来月か再来月」(時の言葉どうしの二択)
    if (!names.length) {
      var tt = '(?:今年|来年|再来年|今月|来月|再来月|春|夏|秋|冬|今日|明日|今週末|来週末|今週|来週|再来週|年内|年明け|前日|当日|[日月火水木金土]曜日?|[0-9]+月)';
      var tl = new RegExp('(?:' + tt + '[、,か?と]\\s*)+' + tt).exec(s);
      if (tl && /どっち|どちら|どれ|どの|いつ|うち|中で|か$|か[、,\s]/.test(s)) names = tl[0].match(new RegExp(tt, 'g'));
      var wd = /([日月火水木金土])[、,]([日月火水木金土])((?:[、,][日月火水木金土])*)(?:のうち|の中)/.exec(s);
      if (!names.length && wd) names = (wd[1] + wd[2] + wd[3].replace(/[、,]/g, '')).split('');
    }
    // 「AとB」「AかB」(文字でない選択肢)
    if (!names.length) {
      var two = /(男の子|女の子)[?、,\s]*(?:か|それとも)?(女の子|男の子)/.exec(s) ||
        /^([一-龯ァ-ヶーA-Za-z0-9]{2,8})か([一-龯ァ-ヶーA-Za-z0-9]{2,8})か[?]?$/.exec(s) ||
        /^([^\s、,。?]{1,10})\s*(?:or|OR|Or|それとも)\s*([^\s、,。?]{1,10})[?]?$/.exec(s) ||
        /(?:^|[、,])([^\s、,と。?]{1,8})と([^\s、,と。?]{1,8})[、,][^、,。?]{0,12}(?:どっち|どちら)/.exec(s) || /(?:^|[\s、,。])([^\s、,。]{1,14}?)のと[、,]?([^\s、,。]{1,14}?)のと/.exec(s) ||
        /([^\s、,と。]{1,10})と([^\s、,と。]{1,10})と?(?:の|、|,|\s)?(?:どちら|どっち)/.exec(s) ||
        /([^\s、,。]{1,12}?)(?:でしょうか|ですか)[、,]?([^\s、,。]{1,12}?)(?:でしょうか|ですか)/.exec(s) ||
        /([^\s、,か。]{1,10})か[、,]?([^\s、,か。]{1,10})か[、,]?(?:で)?(?:どちら|どっち|どれ)/.exec(s) ||
        /([^\s、,と]{1,12})と([^\s、,と]{1,12})(?:で|の間で|のどちらで)(?:迷|まよ|悩|なや)/.exec(s) ||
        /([^\s、,か。]{1,10})か[、,]?([^\s、,か。]{1,10})か(?:で|、|,)?(?:迷|まよ|悩|なや|決め)/.exec(s);
      // 「コンビニかカフェ」「焼肉か寿司か」(漢字・カタカナの2語を「か」でつなぐ。選ぶ手がかりか、終わりの「か」があるときだけ)
      if (!two && (/どこ|どれ|どっち|どちら|どの|いつ|一番|いちばん|迷|選/.test(s) || /か[?。]?$/.test(s) || /(いい|良い|よい|べき|にする)/.test(s))) two = /(?:^|[^ァ-ヶー一-龯])([ァ-ヶー一-龯]{2,8})か([ァ-ヶー一-龯]{2,8})(?=で|を|に|の|か|、|,|。|\?|$)/.exec(s);
      if (two && !/^(どう|どうう)$/.test(two[2]) && !/どう$/.test(two[2])) {
        names = [two[1], two[2]].map(function (x) {
          // 「友達に謝るなら今日」→「今日」、「お腹の子は男の子」→「男の子」
          var k = x.replace(/^.*(なら|たら|ば|は)(?=.{1,})/, '');
          return k && !/(る|う|く|す|つ|ぬ|む|ぶ|ぐ)$/.test(x) ? k : x;
        });
      }
      // 「転職するか起業するか今のままか」(3つ以上)
      var many = /((?:[^か、,\s?]{2,12}か){3,})/.exec(s);
      if (!many && /どこ|どれ|どっち|どちら|どの|いつ|一番|いちばん/.test(s)) many = /((?:[^か、,\s?。]{2,12}か){2}[^か、,\s?。]{2,12})(?:[。、,]|\?|$)/.exec(s);
      if (!names.length && many && !/(なの|のか)/.test(many[1])) {
        var ps = many[1].split('か').filter(function (x) { return x && !/^(どう|どうう)$/.test(x); });
        if (ps.length >= 3) names = ps;
      }
      // 「東京と大阪と福岡 どこ」「東京、大阪、名古屋のどこ」(選ぶ問いの手がかりがあるときだけ)
      if (!names.length && /どこ|どれ|誰|だれ|どっち|どちら|一番|いちばん|中で|うち|いつ|どの/.test(s)) {
        var ls = /((?:[^と、,\s。?]{1,8}と){2,}[^と、,\s。?]{1,8})(?:[、,\s]|の(?:中|うち|どこ|どれ|どの|どちら|いつ)|から|で|は|が|、)/.exec(s) ||
          /((?:[^、,\s。?]{1,10}[、,]){2,}[^、,\s。?]{1,10}?)(?:の(?:中|うち|どこ|どれ|どの|どちら|いつ)|から|で(?:迷|悩)|の3つ|の4つ)/.exec(s);
        if (ls) { var nm = ls[1].split(/[と、,]/).filter(function (x) { return x; }); if (nm.length >= 3 && nm.length <= 12) names = nm; }
      }
    }
    n = names.length >= 2 ? names.length : null;
    if (nu && (!n || unitWord === '択' || unitWord === '人' || unitWord === '名' || unitWord === '社' || unitWord === 'つ')) n = Math.max(nu, n || 0);
    if (!n) return null;
    if (names.length && names.length !== n && /^[A-Z]$/.test(names[0])) {
      names = []; for (var z = 0; z < n; z++) names.push(String.fromCharCode(65 + z));
    }
    // 人か物か(分からないときは unknown。順位を付けないほうに倒すのは plan の側)
    var pTest = /([A-Z])(さん|くん|君|ちゃん|先輩|氏|子)|[0-9]+(人|名)|(人|男性|女性|(?:男|女)(?!の子)|彼|彼女|相手|方)(が|の|と|を|で|から|\u301C|、|,|$)|(誰|だれ)(と|が|を|に|で|\?|$|でしょう|か)|は誰|候補の人|私のこと(が)?(好|すき)|好きだった人/;
    var thTest = /(男|女)の子|(進路|文系|理系|部署|部活|旅行|行き先|旅行先|色|街|町|犬|猫|保険|選択肢|アパート|マンション|一軒家|温泉|高原|島|ゲーム|映画|バッグ|株|高校|国語|数学|英語|副業|本業|ダックス|プードル|柴犬|チワワ|京都|大阪|東京|沖縄|名古屋|福岡|北海道|[A-Z]と[A-Z](と[A-Z])*(どれ|どっち))|([A-Z])(社|校|大学|大|案|プラン)|[0-9]+(社|校|件|案|物件|部屋|つ)|(会社|企業|学校|大学|物件|部屋|職場|内定|プラン|コース|仕事|バイト|店|服|資格|サークル|どこ(に|が|の|へ))/;
    var verbish = names.length >= 2 && names.every(function (x) { return /(る|う|く|す|つ|ぬ|む|ぶ|ぐ|ない|べき|した|する|たい|続け|辞め|やめ|残|移)$/.test(x) || /する|しない|続け|辞め|進学|就職|転職|起業|同棲|別居|貯蓄|援助|結婚|独身|現状維持|引っ越|離婚|別れ|告白|待つ|送る|残る/.test(x); });
    var famNames = names.length >= 2 && names.every(function (x) { return /(父|母|兄|姉|弟|妹|夫|妻|友達|友だち|彼氏|彼女|上司|先輩|同僚|息子|娘|私|さん|くん|ちゃん|君)/.test(x); });
    if (verbish) kind = 'thing';
    else if (famNames) kind = 'person';
    else if (pTest.test(s) && !/(男|女)の子/.test(s)) kind = 'person';
    else if (thTest.test(s)) kind = 'thing';
    // 具体的な言葉で並べられた選ぶもの(ピアノとスイミング・沖縄か北海道か京都)は、人と分かる手がかりが無ければ物・事柄。A・B のような記号だけなら分からないまま
    else if (names.length >= 2 && !names.every(function (x) { return /^[A-Za-z]$/.test(x); })) kind = 'thing';
    else kind = 'unknown';
    return { kind: kind, n: n, names: names.length === n ? names : [] };
  }

  /* ── 4 型 ── */
  function typeOf(t, c) {
    var hits = [];
    for (var i = 0; i < c.types.length; i++) {
      var g = c.types[i];
      for (var j = 0; j < g.cues.length; j++) if (test(g.cues[j], t)) { hits.push(g.id); break; }
    }
    return hits;
  }

  /* ── 6 反対の対 ── */
  function axisOf(t, c) {
    var one = null;
    for (var i = 0; i < c.axes.length; i++) {
      var x = c.axes[i], a = test(x.a, t), b = test(x.b, t);
      if (a && b) return { id: x.id, both: true };
      if (!one && (a || b)) one = { id: x.id, both: false, pole: a ? 'a' : 'b' };
    }
    return one;
  }

  function otherPole(id, t, c) {
    for (var i = 0; i < c.axes.length; i++) if (c.axes[i].id === id) return test(c.axes[i].a, t) || test(c.axes[i].b, t);
    return false;
  }
  /* 2つの文が同じ語幹を持つか(「進む?進まない?」) */
  function stemShare(a, b) {
    a = a.replace(/[?!。、\s]/g, ''); b = b.replace(/[?!。、\s]/g, '');
    for (var i = 0; i + 2 <= b.length; i++) { var k = b.substr(i, 2); if (/[一-龯ぁ-んァ-ン]{2}/.test(k) && !/^(ない|ほう|いい|する|して|です|ます)$/.test(k) && a.indexOf(k) >= 0) return true; }
    return false;
  }

  /* ── 7 条件 ── */
  function condOf(t, c) {
    var r = re(c.cond, 'g'), m, s = t.s;
    while ((m = r.exec(s))) {
      var before = s.slice(0, m.index);
      if (!before) continue;
      if (c.condSkip.test(before)) continue;
      // 「〜したらいい?」「〜すればいい」は条件ではなく、してよいかの問い
      if (/^(たら|れば|なら)$/.test(m[1]) && /^(いい|よい|良い|ええ|大丈夫)/.test(s.slice(m.index + m[1].length))) continue;
      // 「〜の3人だったら」のような、動きでないもの
      if (/(だっ|でし|じゃなかっ)$/.test(before) && m[1] === 'たら') continue;
      // 「〜たら」の前のいちばん近い動詞の形
      var best = null, at = -1;
      for (var i = 0; i < c.verbs.length; i++) {
        var p = before.lastIndexOf(c.verbs[i][0]);
        if (p < 0) p = hira(before).lastIndexOf(c.verbs[i][0]);
        if (p > at || (p === at && best && c.verbs[i][0].length > best[0].length)) { at = p; best = c.verbs[i]; }
      }
      var verb = null, raw = false;
      if (best && before.length - (at + best[0].length) <= 3 && before.length - at <= 14) verb = best[1];
      else {
        // 辞書に無い動きは、「〜たら」の前の言い方をそのまま持つ(「数学をがんばったら」)
        var clause = before.replace(/^.*[、。,?!\s]/, '');
        if (clause.length > 14) clause = clause.slice(clause.length - 14);
        var okEnd = m[1] === 'なら' ? /[るうくぐすつぬぶむいたりしれけ]$/.test(clause) : clause.length >= 2;
        if (clause.length < 2 || !okEnd || (/^(だ|で)/.test(m[1]) && false)) continue;
        verb = clause + m[1]; raw = true;
      }
      var ref = !raw && (/(それ|そう|その気持ち|その思い)(に|を|が)?[^?]{0,6}$/.test(before.slice(0, at + best[0].length)) || /^(それ|そう)/.test(before.slice(Math.max(0, at - 6), at))) ? 'prev' : null;
      return { verb: verb, ref: ref, at: m.index, raw: raw };
    }
    return null;
  }

  /* ── 8 時 ── */
  function timeOf(t, c) {
    for (var i = 0; i < c.time.length; i++) if (test(c.time[i].re, t)) {
      var u = c.time[i].unit, n = null, m;
      if ((m = /([0-9]+)\s*択/.exec(t.s))) n = +m[1];
      else if ((m = /([0-9]+)\s*(か月|ヶ月|カ月)(の中|のうち|以内)/.exec(t.s))) n = +m[1];
      else if (u === 'month' && /何月|なんがつ|どの月/.test(t.s)) n = 12;
      else if (u === 'season') n = 4;
      else if (u === 'weekday') n = 7;
      else if (u === 'day' && /(今週|来週|再来週)/.test(t.s)) n = 7;
      return { unit: u, n: n };
    }
    return null;
  }
  /* 出来事は、問いの中でいちばん後ろに出てくる動き(「落ちたら諦める」なら諦める)。同じ位置なら辞書の上のほう */
  function lastOf(list, t) {
    var best = null, at = -1;
    for (var i = 0; i < list.length; i++) {
      var r = list[i].re; r.lastIndex = 0;
      var m = r.exec(t.s) || r.exec(t.h);
      if (m && m.index > at) { at = m.index; best = list[i].id; }
    }
    return best;
  }
  function firstOf(list, t) { for (var i = 0; i < list.length; i++) if (test(list[i].re, t)) return list[i].id; return null; }

  /* ── 5 だれのことか ── */
  /* 問いの中心の人: 名前で呼ぶ人(〜さん・〜君)と、「は・が」の付いた人を先に。同じなら後に出た人(問いの動詞に近い) */
  function personOf(t, c) {
    var best = null, bs = -1, m, src = t.s;
    // 「同僚のミカは」「幼なじみのレンは」(さんを付けない名前)
    var nm = /([一-龯ぁ-ん]{1,6})の([ァ-ヶー]{2,4})(?=は|が|を|に|と|の|って)/.exec(src);
    if (nm && /(同僚|友達|友だち|友人|先輩|後輩|幼なじみ|上司|同期|知り合い|親友|隣|クラス|兄|姉|弟|妹|母|父|彼女|彼)$/.test(nm[1])) return nm[2];
    c.person.lastIndex = 0;
    while ((m = c.person.exec(src))) {
      var w = m[0], after = src.charAt(m.index + w.length), sc = 0;
      // 「大丈夫」の夫・「叩かれる」のかれ・「親権」の親は人ではない
      if ((w === '夫' && src.charAt(m.index - 1) === '丈') || (w === 'かれ' && /[ぁ-ん一-龯]/.test(src.charAt(m.index - 1))) || (w === '親' && after === '権')) { if (c.person.lastIndex === m.index) c.person.lastIndex++; continue; }
      if (/(さん|くん|君|ちゃん|先輩|先生|氏|様)$/.test(w)) sc += 3;
      if (/[はが]/.test(after) || src.substr(m.index + w.length, 2) === 'って') sc += 2;
      if (/[のに]/.test(after) && !/(私|わたし|僕|俺|自分)/.test(src.substr(m.index + w.length + 1, 4))) sc -= 1;
      if (sc >= bs) { bs = sc; best = w; }
      if (c.person.lastIndex === m.index) c.person.lastIndex++;
    }
    return best;
  }
  /* 気持ちの主: 相手の気持ち(other)・自分の気持ち(self)・書かれていない(unknown。二択のボタンで聞く) */
  function holderOf(t, c, person) {
    var s = t.s;
    // 「私のこと」「私を」「私に」= 私に向く相手の気持ち
    if (/(私|わたし|あたし|僕|ぼく|俺|おれ|自分|うち)(の)?(こと|事)(を|に|って|は|が)?/.test(s) && !/(私|わたし|僕|俺)(は|が)[^?。]{0,16}(のこと|を)[^?。]{0,8}(どう思|好き)/.test(s)) return 'other';
    if (/(私|わたし|あたし|僕|ぼく|俺|おれ|自分)(を|に)/.test(s)) return 'other';
    // 「私は彼をどう思っているのか」= 私の気持ち
    if (/(私|わたし|僕|俺|自分)(は|が)[^?。]{0,16}(のこと|を)[^?。]{0,8}(どう思|好き)/.test(s)) return 'self';
    // 「私が嫌われている」「避けられてる」= 周りから私への気持ち
    if (/(嫌われ|きらわれ|避けられ|好かれ|うざがられ)/.test(s)) return 'other';
    if (/(への|へ)(私|わたし|僕|俺)の(気持ち|思い|想い)/.test(s)) return 'self';
    if (!person) return 'unknown';
    // 「彼のことどう思ってるんだろう」(は・が が無く、だれの気持ちか決まらない)
    if (/(のこと|を)[、,]?(本当は|ほんとは)?(どう|好き|すき)/.test(s) && !/(は|が)/.test(s.slice(0, Math.max(0, s.indexOf(person) + person.length + 1)).slice(s.indexOf(person))) && !/(私|わたし|僕|俺)/.test(s)) return 'unknown';
    return 'other';
  }

  /* 動物の言葉(ひらがなにそろえた文で見る)・気持ちの言葉・人が主の書き方(0.5.0) */
  var ANI_RE = /(猫|ねこ|にゃんこ|犬|いぬ|わんこ|わんちゃん|ぺっと|子猫|子犬|愛犬|愛猫|うさぎ|兎|はむすたー|もるもっと|ふぇれっと|ちんちら|はりねずみ|でぐー|いんこ|おうむ|文鳥|小鳥|鳥さん|金魚|めだか|熱帯魚|亀|とかげ|やもり|へび|蛇|馬|ぽにー|やぎ|ひよこ|にわとり|動物)/;
  var ANI_FEEL = /(気持ち|きもち|思って|想って|思い|想い|考えて|感じて|幸せ|しあわせ|寂し|さみし|さびし|楽し|たのし|満足|喜んで|よろこんで|好き|すき|嫌|きらい|本音|ほんね|ほしい|欲しい|伝えたい|言いたい|どう思|どうおも|どう感じ|すとれす|不安|安心|うれし|嬉し)/;
  var HUMAN_SUBJ = /(彼|彼女|夫|妻|旦那|嫁|母|父|上司|友達|友人|あの人|相手|子供|子ども|息子|娘|先生|先輩|後輩|恋人|元彼|元カノ)(は|が|って)/;

  /* ── 1つの問いを読む ── */
  function readOne(q, c, all, prevPerson) {
    var whole = q.ctx ? q.ctx + q.text : q.text;
    var t = T(q.text), tw = T(whole + (q.tail || ''));
    var hits = typeOf(t, c), hw = typeOf(tw, c);
    // 弱い「全体の手がかり」(今年・来月など)と「どうなる」は、問いの形や前後の事情を見て決める
    var weakGen = hits.indexOf('generalw') >= 0, dou = hits.indexOf('dounaru') >= 0, mood = hits.indexOf('mood') >= 0;
    var plain = function (x) { return x !== 'generalw' && x !== 'dounaru' && x !== 'mood'; };
    hits = hits.filter(plain); hw = hw.filter(plain);
    // 「どうなる」: 先の長い言い方(これから・今後)や、条件の無い時の言葉(来年どうなる)は全体の流れ。具体的な事柄や条件があれば成り行き
    if (dou) hits.push(/これから|今後|この先|このさき|将来|未来|今ごろ|いまごろ|流れ|人生/.test(t.s) || (!/(たら|れば|なら)/.test(t.s) && /今年|ことし|来年|来月|今月|今週|来週/.test(t.s)) ? 'general' : 'outcome');
    // 「仕事をなくした」「自信を失くした」は失くし物ではない
    if (/(仕事|職|自信|やる気|気力|希望|夢|恋|居場所|お金|信用|信頼)(を|が)(なくし|失くし|無くし|失)/.test(tw.s)) { hits = hits.filter(function (x) { return x !== 'lost'; }); hw = hw.filter(function (x) { return x !== 'lost'; }); }
    // 問いの文に手がかりが無いとき、前置きの文から借りるのは、問いの形を決める型だけ(気持ちや流れの語は前置きに出やすいので借りない)
    if (!hits.length) hits = hw.filter(function (x) { return x === 'lost' || x === 'choose' || x === 'timing' || x === 'relation' || x === 'self'; });
    // 前置きに「自分の気持ちが分からない」があれば、自分の気持ちの問い
    if (hw.indexOf('self') >= 0 && hits.indexOf('feeling') >= 0 && hits.indexOf('self') < 0) hits.unshift('self');
    // 事情の文にある「失くし物・いなくなったペット」は、問いの文が「帰ってくる?」だけでも拾う
    if (hw.indexOf('lost') >= 0 && hits.indexOf('lost') < 0) hits.push('lost');
    var ax = axisOf(t, c) || axisOf(tw, c);
    var opts = optionsOf(tw, c, all.circled);
    if (!opts) opts = optionsOf(T(q.text), c, all.circled);
    // 選ぶものも数も書かれていない選ぶ問い: 「どちら・どっち」なら2つ、「誰」なら人
    var optsOrNone = opts || (hits.indexOf('choose') >= 0 && hits.indexOf('feeling') < 0 ? { kind: /誰|だれ/.test(t.s) ? 'person' : 'unknown', n: /どちら|どっち/.test(t.s) ? 2 : 0, names: [] } : null);
    var axisPair = ax && ax.both && (!opts || !opts.names.length);
    var tm = timeOf(t, c) || timeOf(tw, c);
    var type = null, frag = false;
    // 時の言葉どうしの二択(春と秋・今年と来年・年末と年始)は、選ぶではなく時期
    var tws = opts && opts.names.length >= 2 ? opts.names.map(timeWord) : null;
    var timeOpts = tws && tws.every(function (x) { return x; });
    if (timeOpts) {
      var jw = tws.join(' ');
      type = 'timing';
      tm = { unit: tws.every(function (x) { return /^(春|夏|秋|冬)$/.test(x); }) ? 'season' : tws.every(function (x) { return /^(今年|来年|再来年)$/.test(x); }) ? 'year' : /週/.test(jw) ? 'week' : tws.every(function (x) { return /^([0-9]+月|今月|来月|再来月)$/.test(x); }) ? 'month' : tws.every(function (x) { return /^(今日|明日|明後日|昨日|前日|当日|今夜)$/.test(x); }) ? 'day' : tws.every(function (x) { return /^([日月火水木金土]|[日月火水木金土]曜(日)?)$/.test(x); }) ? 'weekday' : /曜/.test(jw) ? 'weekday' : 'free', n: tws.length, among: tws };
    }
    // 月の範囲(3月から6月・3〜6月のうち): その範囲の月だけを並べる(並べ方の側で年を付ける)
    var mr = /([0-9]{1,2})月?\s*(?:から|〜|~|-|ー|−|‐)\s*([0-9]{1,2})月/.exec(t.s);
    if (mr && +mr[1] >= 1 && +mr[1] <= 12 && +mr[2] >= 1 && +mr[2] <= 12 && +mr[1] !== +mr[2] && (!tm || tm.unit === 'month' || tm.unit === 'free')) {
      var rn = ((+mr[2] - +mr[1] + 12) % 12) + 1;
      tm = { unit: 'month', n: rn, range: [+mr[1], +mr[2]] };
    }
    // 「〜?それとも〜?」の二択で、選ぶものが書かれていないときは、軸(二つの面)
    // 両端の二択: 「それとも」でつなぐか、2つの選択肢が同じ軸の両端(近づくでしょうか、離れるでしょうか)で、選ぶ手がかり(どちら・どれ・誰)が無いとき
    var explicitChoose = /どちら|どっち|どれ|どこ|誰|だれ|どの/.test(t.s);
    var polar = opts && opts.n === 2 && ax && ax.both && !explicitChoose;
    var either = (/それとも|もしくは/.test(t.s + (q.next || '')) && !explicitChoose) || polar;
    if (either && !timeOpts) opts = null;
    if (type) { /* 決まり済み */ }
    else if (hits.indexOf('timing') >= 0 && tm) type = 'timing';
    else if (hits.indexOf('lost') >= 0) type = 'lost';
    else if (dou && /(たら|れば|なら)/.test(t.s) && hits.indexOf('outcome') >= 0) type = 'outcome';
    else if (hits.indexOf('why') >= 0 && !(opts && opts.n >= 2)) type = 'advice';
    // 「どうすれば〜できる?」は、関係や気持ちの問いでも助言
    else if (hits.indexOf('advice') >= 0 && /どう(すれば|したら|やって|すると)/.test(t.s) && !(opts && opts.n >= 2)) type = 'advice';
    // 「幸せと苦労のどちらが多い?」= 軸の両端そのものを問う
    else if (axisPair && hits.indexOf('choose') >= 0) type = 'axis';
    // 「幸せになれる?」「幸せになれない?」= 幸せ/苦労の軸
    else if (ax && !ax.both && ax.id === 'happy_hard' && /(幸せ|しあわせ)に?なれ/.test(t.s) && hits.indexOf('choose') < 0 && hits.indexOf('act') < 0) type = 'axis';
    else if (/(本心|本音|気持ち)は(どっち|どちら)/.test(t.s)) type = 'self';
    else if (hits.indexOf('choose') >= 0 || (opts && opts.n >= 2 && hits.indexOf('feeling') < 0 && hits.indexOf('relation') < 0)) type = 'choose';
    else if ((ax && ax.both) || (either && (hits.indexOf('outcome') >= 0 || !hits.length || hits.indexOf('general') >= 0))) type = 'axis';
    // 相手が書かれていて、気持ちの手がかりもあるなら(「彼の気持ちが分からない」「私は恋人を本当に好き?」)、自分の本心の問いではなく気持ちの問い
    else if (hits.indexOf('self') >= 0 && hits.indexOf('feeling') >= 0 && (personOf(t, c) || personOf(tw, c) || prevPerson) && !/(自分|私|わたし|僕|俺)(自身)?の(本当の)?(気持ち|本心)/.test(t.s)) type = 'feeling';
    else if (hits.indexOf('self') >= 0) type = 'self';
    else if (hits.indexOf('act') >= 0) type = 'act';
    else if (hits.indexOf('feeling') >= 0) type = 'feeling';
    else if (hits.indexOf('relation') >= 0) type = 'relation';
    else if (hits.indexOf('advice') >= 0) type = 'advice';
    else if (hits.indexOf('outcome') >= 0) type = 'outcome';
    else if (hits.indexOf('general') >= 0) type = 'general';
    else if (hits.indexOf('timing') >= 0) type = 'timing';
    // 手がかりの語が無くても、「〜できる?」「〜でしょうか」の形なら成り行き(はい・いいえの問い)
    else if (/^[\x00-\x7F\s]*$/.test(q.text) && /love|life|future|job|work|career|money|health|luck|fortune|year|relationship|tarot/i.test(q.text)) type = 'general';
    else if (/^\s*should i\b/i.test(q.text)) type = 'act';
    else if (/\?$/.test(q.text) || /(か|かな|かなぁ|かなあ|かね|かしら|のか|でしょう|だろう|ですか|ますか|の)$/.test(q.text.replace(/[\s?!。.]+$/, ''))) type = 'outcome';
    // 問いの形は無いが、不安・悩みの言葉(「なんか不安」)は、はっきりしない問い
    else if (weakGen || mood) { type = 'general'; frag = true; }
    // 問いの形は無いが、テーマの言葉がある短い言葉(「恋愛」「明日のテスト」)は、はっきりしない問い=全体の流れ。何の手がかりも無い文(「あああ」)は型なし
    else if (firstOf(c.themes, t) || firstOf(c.themes, tw)) { type = 'general'; frag = true; }
    // 動物の気持ち(0.5.0): 一緒に暮らす動物の気持ち・思い・してほしいことの問い(「うちの猫は今どう感じている?」)。
    // 失くし物(いなくなったペット)・選ぶ・する/しない・時期の問いは、その型のまま。人が主の問い(「彼は猫が好き?」)は動物にしない
    if (type !== 'lost' && type !== 'choose' && type !== 'act' && type !== 'timing' && ANI_RE.test(t.h) && !/馬鹿/.test(t.s) && ANI_FEEL.test(t.h) && !HUMAN_SUBJ.test(t.s)) type = 'animal';
    var person = personOf(t, c) || personOf(tw, c);
    var cond = condOf(t, c);
    var ev = null;
    ev = lastOf(c.events, t);
    // 「一人暮らしを始める」「施設に入居し始める」は始めるより住む所を移す動き
    if (ev === 'start' && /(一人|ひとり|独り)暮らし|入居|移住/.test(t.s)) ev = 'move';
    if (!ev && cond) ev = lastOf(c.events, T(cond.verb));
    if (!ev && (type === 'timing' || type === 'act')) ev = lastOf(c.events, tw) || 'start';
    var theme = firstOf(c.themes, t) || firstOf(c.themes, tw) || 'general';
    return {
      type: type, hits: hits,
      holder: type === 'feeling' ? holderOf(t, c, person) : null,
      person: person,
      cond: cond ? cond.verb : null, condRef: cond ? cond.ref : null, condRaw: cond ? cond.raw : false,
      axis: ax ? ax.id : null, axisBoth: ax ? ax.both : false,
      options: type === 'choose' ? optsOrNone : (type === 'act' && opts ? opts : null),
      time: type === 'timing' ? (tm || { unit: 'free', n: null }) : null,
      event: ev, theme: theme, text: q.text, frag: frag
    };
  }

  /* 問いを読む。dict は data/qread_ja.json の中身 */
  function read(text, dict) {
    var c = compile(dict);
    var p = prep(text);
    var t = { s: p.s, h: p.h };
    var safety = safetyOf(t, c);
    var qs = split(p.s, c);
    var items = [];
    for (var i = 0; i < qs.length; i++) {
      var it = readOne(qs[i], c, p, items.length ? items[items.length - 1].person : null);
      // 「上司は私の時短をどう思ってる?同僚は?」の「同僚は?」は、前の気持ちの問いと同じ問い(主だけ変える)
      if (items.length && items[items.length - 1].type === 'feeling' && it.type !== 'feeling' && /^[^\s?!。.]{1,10}(は|も)\?$/.test(it.text.replace(/\s/g, '')) && !/(いつ|どこ|何|なに|どれ|どう)/.test(it.text)) { it.type = 'feeling'; it.holder = items[items.length - 1].holder; }
      // 「幸せになれる?苦労する?」= 1つの軸の両端は、1つの問い
      var prev = items[items.length - 1];
      if (prev) {
        var other = prev.axis && !prev.axisBoth ? otherPole(prev.axis, T(it.text), c) : false;
        var yn = function (x) { return x === 'outcome' || x === 'axis' || x === null || x === 'general' || x === 'relation'; };
        // 「上がる?下がる?」「受かる?落ちる?」= 1つの軸の両端
        if (other && yn(prev.type) && yn(it.type)) { prev.type = 'axis'; prev.axisBoth = true; prev.text += it.text; continue; }
        // 「〜?それとも〜?」「進む?進まない?」「したほうがいい?しないほうがいい?」= 同じことの二択
        var neg = /ない|ません|なかった/.test(it.text) && !/どうなる|どうなっ/.test(it.text) && stemShare(prev.text, it.text);
        // 「続けるべき?やめるべき?」「行かせたほうがいい?休ませたほうがいい?」「受ける?断る?」= する・しないの二択は1つの問い
        if (it.type === 'act' && prev.type === 'act' && !it.cond && !prev.cond || (prev.type === 'act' && it.text.replace(/[?!。\s]/g, '').length <= 4)) { prev.text += it.text; continue; }
        if (/^それとも|^or/.test(it.text) || (neg && it.text.length <= prev.text.length + 6)) {
          // 気持ちの問いのそれとも(「好き?それとも友達としてだけ?」)は気持ちのまま。成り行きや失くし物の次の「〜したほうがいい?」は別の問い
          if (prev.type === 'feeling') { prev.text += it.text; continue; }
          if (it.type === 'act' && (prev.type === 'lost' || prev.type === 'outcome')) { items.push(it); continue; }
          if (prev.type !== 'act' && prev.type !== 'choose' && prev.type !== 'timing') { prev.type = 'axis'; prev.axisBoth = true; if (!prev.axis) prev.axis = 'custom'; }
          prev.text += it.text; continue;
        }
        // 同じ型の問いが、条件や選ぶもの無しで続く(「彼の本音は?何を隠しているの?」)
        if (it.type === 'feeling' && prev.type === 'feeling' && !it.cond && !/(私|わたし|僕|俺|自分)は/.test(it.text) && (!it.person || it.person === prev.person)) { prev.text += it.text; continue; }
        // 型の読めない短いかけら(軸も条件もない)は、前の問いに足す
        if ((!it.type || it.frag) && !it.axis && !it.cond && it.text.length <= 8) { prev.text += it.text; continue; }
      }
      items.push(it);
    }
    items.forEach(function (x) { delete x.frag; });
    if (!items.length) items.push({ type: null, hits: [], holder: null, person: null, cond: null, condRef: null, axis: null, axisBoth: false, options: null, time: null, event: null, theme: 'general', text: p.s });
    for (i = 1; i < items.length; i++) if (!items[i].person && items[i - 1].person) { items[i].person = items[i - 1].person; items[i].personFrom = 'prev'; if (items[i].type === 'feeling' && items[i].holder === 'unknown') items[i].holder = holderOf(T(items[i].text), c, items[i].person); }
    // 前の問いと同じ事柄の続き(「彼は私が好き?結婚する?いつ?」)は、事柄の手がかりが無ければ前の問いのテーマを引き継ぐ
    for (i = 1; i < items.length; i++) if (items[i].theme === 'general' && items[i - 1].theme !== 'general' && items[i].type !== 'general') items[i].theme = items[i - 1].theme;
    if (safety.id === 'strong') items.forEach(function (x) { if (!x.type) x.type = 'general'; x.theme = 'general'; });
    if (safety.id === 'manipulate') items.forEach(function (x) { x.type = 'refuse'; });
    var read = items.filter(function (x) { return x.type; }).length;
    var level = read === items.length ? 'full' : read ? 'part' : 'none';
    return { v: 1, text: p.raw, norm: p.s, safety: safety.id, soft: safety.soft, safetyHit: safety.hit, nq: items.length, items: items, level: level, over: items.length > MAX_Q };
  }

  /* ── 札の並べ方(設計書 5章) ── */
  var BASE = {
    feeling: ['air', 'other_shown', 'other_hidden', 'other_next', 'advice'],
    outcome: ['air', 'obstacle', 'near', 'far', 'advice'],
    axis: ['air', 'near', 'far', 'axis', 'advice'],
    advice: ['air', 'obstacle', 'self', 'advice'],
    self: ['self', 'hopes', 'past', 'advice'],
    relation: ['self', 'other_shown', 'air', 'obstacle', 'far'],
    general: ['past', 'air', 'near', 'advice', 'around', 'hopes', 'far'],
    lost: ['air', 'near', 'advice'],
    animal: ['ani_feel', 'ani_want', 'ani_you']
  };
  function pos(role, extra) { var o = { role: role }; for (var k in extra) if (extra.hasOwnProperty(k)) o[k] = extra[k]; return o; }
  function monthsFrom(now, tz, n, from) {
    var d = new Date(now), y, m;
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, year: 'numeric', month: 'numeric' }).format(d).split('/');
      m = +parts[0]; y = +parts[1];
    } catch (e) { y = d.getFullYear(); m = d.getMonth() + 1; }
    if (from === 'next') { m++; if (m > 12) { m = 1; y++; } }
    if (from === 'jan') { if (m !== 1) y++; m = 1; }   // これから来る1月から(今が1月なら今月から)
    var out = [];
    for (var i = 0; i < n; i++) { out.push({ y: y, m: m }); m++; if (m > 12) { m = 1; y++; } }
    return out;
  }
  /* 気をつける問いのときの「整理の形」(設計書 3-2): 相手の気持ちや勝ち負け・治る治らないを読まず、あなたの気持ちを整理する3枚 */
  var SORT = { harm: 1, health: 1, money: 1, law: 1, pregnancy: 1, life: 1, manipulate: 1 };
  /* 強いつらさのあとの1枚から抜く札(死・崩れ・痛みの絵)。正位置だけで引く */
  var GENTLE_OUT = ['maj13', 'maj15', 'maj16', 'swords03', 'swords09', 'swords10'];
  /* 書かれた月(3月と7月・今月と来月・3月から6月)を、これから来る年月の列にする。今の年月は端末の時刻帯で数える */
  function monthsOf(now, tz, tm) {
    var cur = monthsFrom(now, tz, 1, 'this')[0], out = [], i;
    function at(m) { return { y: m >= cur.m ? cur.y : cur.y + 1, m: m }; }
    if (tm.range) {
      var a = tm.range[0], b = tm.range[1], len = ((b - a + 12) % 12) + 1, off = (cur.m - a + 12) % 12;
      var st = off < len ? cur : at(a), y = st.y, m = st.m;   // 今月が範囲の中なら今月から(過ぎた月は並べない)
      for (i = 0; i < 12; i++) { out.push({ y: y, m: m }); if (m === b) break; m++; if (m > 12) { m = 1; y++; } }
      return out;
    }
    var seen = {};
    for (i = 0; i < (tm.among || []).length; i++) {
      var w = tm.among[i], x = null, mm = /^([0-9]{1,2})月$/.exec(w);
      if (mm && +mm[1] >= 1 && +mm[1] <= 12) x = at(+mm[1]);
      else if (w === '今月') x = cur;
      else if (w === '来月' || w === '再来月') { var nm = cur.m + (w === '来月' ? 1 : 2), ny = cur.y; if (nm > 12) { nm -= 12; ny++; } x = { y: ny, m: nm }; }
      if (x && !seen[x.y * 100 + x.m]) { seen[x.y * 100 + x.m] = true; out.push(x); }
    }
    out.sort(function (p, q) { return (p.y * 100 + p.m) - (q.y * 100 + q.m); });
    return out;
  }
  var SEASONS = ['spring', 'summer', 'autumn', 'winter'], SEASON_JA = { '春': 'spring', '夏': 'summer', '秋': 'autumn', '冬': 'winter' }, WD_JA = '日月火水木金土';
  /* 占う問いの番号(「今回は占わない」にした問いを除いて、前から3つまで) */
  function askedOf(r, maxQ) {
    var out = [];
    for (var i = 0; i < r.items.length && out.length < maxQ; i++) if (!r.items[i].skip) out.push(i);
    return out;
  }
  function plan(r, opts) {
    opts = opts || {};
    var out = [], i, j, ci, items = r.items, asked = askedOf(r, opts.maxQ || MAX_Q);
    if (r.safety === 'strong') return { positions: [pos('gentle', { it: 0, th: 'general' })], n: 1, gentle: true, noRank: false, dropped: [], asked: [0] };
    if (SORT[r.safety]) {
      return { positions: [pos('self', { ctx: 'sort', it: 0, th: 'general' }), pos('hopes', { it: 0, th: 'general' }), pos('advice', { it: 0, th: 'general' })], n: 3, sort: r.safety, noRank: false, dropped: [], asked: [0] };
    }
    var now = opts.now || 0;
    for (ci = 0; ci < asked.length; ci++) {
      i = asked[ci];
      var it = items[i], ty = it.type, th = it.theme || 'general', cond = it.cond ? { cond: it.cond, ctx: 'cond' } : {};
      var P = function (role, extra) { var o = pos(role, extra || {}); o.it = i; o.th = th; return o; };
      // 読めなかった問いには札を引かない(読めた部分で占う。設計書4章)
      if (!ty || ty === 'refuse') continue;
      if (it.cond && it.condRef === 'prev' && ci > 0 && asked[ci - 1] === i - 1) {
        // 「それに応じた場合」: 前の問いの相手の出方の札は、条件の道の札に置きかえる
        var prev = i - 1;
        out = out.filter(function (p) { return !(p.role === 'other_next' && p.it === prev); });
        out.push(P('obstacle', cond), P('near', cond), P('far', cond));
        if (ty === 'axis') out.push(P('axis', { axis: it.axis || 'custom' }));
        out.push(P('advice', cond));
        continue;
      }
      if (ty === 'choose') {
        var n = it.options && it.options.n ? Math.min(Math.max(it.options.n, 2), 12) : 2, names = it.options && it.options.names ? it.options.names : [];
        var person = !it.options || it.options.kind !== 'thing';
        if (person) n = Math.min(n, 6);
        out.push(P('air', {}), P('values', {}));
        for (j = 0; j < n; j++) {
          var nm = names[j] || null;
          out.push(P(person ? 'grow' : 'near', { path: j, name: nm, ctx: 'path', person: person }));
          if (person || n <= 6) out.push(P(person ? 'ask' : 'far', { path: j, name: nm, ctx: 'path', person: person }));
        }
        continue;
      }
      if (ty === 'act') {
        var verb = it.cond || it.event || null;
        out.push(P('self', {}), P('near', { path: 0, ctx: 'do', verb: verb }), P('far', { path: 0, ctx: 'do', verb: verb }), P('near', { path: 1, ctx: 'not', verb: verb }), P('far', { path: 1, ctx: 'not', verb: verb }), P('advice', {}));
        continue;
      }
      if (ty === 'timing') {
        var tmu = it.time || { unit: 'free', n: null }, ev = it.event || null;
        if (tmu.unit === 'month') {
          var ms = (tmu.range || (tmu.among && tmu.among.length >= 2)) ? monthsOf(now, opts.tz, tmu) : [];
          if (!ms.length) ms = monthsFrom(now, opts.tz, Math.min(tmu.n || 12, 12), opts.monthFrom || 'this');
          ms.forEach(function (x) { out.push(P('month', { y: x.y, m: x.m, event: ev, cond: it.cond || null })); });
        } else if (tmu.unit === 'season') {
          var sl = SEASONS.filter(function (x) { return (tmu.among || []).some(function (w) { return SEASON_JA[w] === x; }); });
          (sl.length >= 2 ? sl : SEASONS).forEach(function (x) { out.push(P('month', { season: x, event: ev })); });
        } else if (tmu.unit === 'weekday') {
          var wl = [];
          (tmu.among || []).forEach(function (w) { var k = WD_JA.indexOf(String(w).charAt(0)); if (k >= 0 && wl.indexOf(k) < 0) wl.push(k); });
          wl.sort();
          if (wl.length < 2) wl = [0, 1, 2, 3, 4, 5, 6];
          wl.forEach(function (k) { out.push(P('month', { wd: k, event: ev })); });
        }
        else { out.push(P('near', { ctx: 'when' }), P('far', { ctx: 'when' })); }
        out.push(P('air', { ctx: tmu.unit === 'month' || tmu.unit === 'season' || tmu.unit === 'weekday' ? 'thread' : null }), P('advice', { ctx: 'timing', event: ev, cond: it.cond || null }));
        continue;
      }
      // 自分の気持ちを知りたい問い(私は彼をどう思っている?)は、相手の札を引かず、自分の気持ちの並べ方
      var roles = ty === 'feeling' && it.holder === 'self' ? BASE.self : (BASE[ty] || BASE.general);
      for (j = 0; j < roles.length; j++) {
        var ex = {};
        if (roles[j] === 'axis') ex.axis = it.axis || 'custom';
        if (/^other_/.test(roles[j])) ex.person = it.person;
        if (it.cond && (roles[j] === 'obstacle' || roles[j] === 'near' || roles[j] === 'far' || roles[j] === 'advice')) { ex.cond = it.cond; ex.ctx = 'cond'; }
        if (ty === 'lost' && roles[j] === 'near') ex.ctx = 'lost';
        out.push(P(roles[j], ex));
      }
    }
    // どの問いも読めなかったとき(画面を通らない呼び方)は、1つ目の問いを全体の流れで読む
    if (!out.length && asked.length) BASE.general.forEach(function (x) { var o = pos(x, {}); o.it = asked[0]; o.th = items[asked[0]].theme || 'general'; out.push(o); });
    // 空気(同じ形のもの)だけは問いをまたいで1枚にまとめる。ほかの役は問いごとに残す(後の問いの札が前の問いに吸われないように)。助言は最後に1枚
    var seen = {}, merged = [], advOf = {};
    for (i = 0; i < out.length; i++) {
      var p = out[i];
      if (p.role === 'advice') { advOf[p.it] = p; continue; }
      if (p.role === 'air') { var key = 'air|' + (p.ctx || ''); if (seen[key]) continue; seen[key] = true; }
      merged.push(p);
    }
    // 札は合わせて22枚まで。超えるときは、後ろの問いから丸ごと外す(黙って一部を切らない。外した問いは知らせる)
    var dropped = [];
    function advFor() {
      var ks = Object.keys(advOf).map(Number).filter(function (k) { return dropped.indexOf(k) < 0; }).sort(function (a, b) { return a - b; });
      return ks.length ? advOf[ks[ks.length - 1]] : null;
    }
    while (merged.length + (advFor() ? 1 : 0) > MAX_CARDS) {
      var last = -1;
      merged.forEach(function (x) { if (x.it > last) last = x.it; });
      if (last <= asked[0]) break;
      merged = merged.filter(function (x) { return x.it !== last; });
      dropped.push(last);
    }
    var adv = advFor();
    if (adv) merged.push(adv);
    if (merged.length > MAX_CARDS) merged = merged.slice(0, MAX_CARDS);   // 1つの問いだけでは超えない(人6人で14枚・月12か月で14枚)。念のため
    var persons = asked.some(function (k) { var x = items[k]; return dropped.indexOf(k) < 0 && x.type === 'choose' && !(x.options && x.options.kind === 'thing'); });
    return { positions: merged, n: merged.length, noRank: persons, dropped: dropped, asked: asked.filter(function (k) { return dropped.indexOf(k) < 0; }) };
  }

  return { read: read, plan: plan, prep: prep, MAX: MAX, MAX_Q: MAX_Q, MAX_CARDS: MAX_CARDS, GENTLE_OUT: GENTLE_OUT, SORT: SORT, monthsFrom: monthsFrom, monthsOf: monthsOf, askedOf: askedOf };
});
