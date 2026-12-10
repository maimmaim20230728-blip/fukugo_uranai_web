/* そよぎ式・複合占い 問いを書いて占う(タロットの6つ目の占い方 'ask'。FukugoTarotAsk)
   設計書 = D:\メイン\問いを読むタロット_設計書_20261210.md
   ・問いの読み取り(core/qread.js の read)と並べ方(plan)から、札を引き、位置ごとの読みと、問いへの答えの文を組む。AI もネットも使わない。
   ・文は qtarot の部分(i18n/<言語>/qtarot.json)。いまの空気と「問いに関わらない1枚」は、今のタロットの文 tarot.card.<札>.<正逆>.<テーマ> を使う。
     成り行きのまとめは tarot.sum.<段>.<テーマ>。原典の訳 tarot.pkt.<札>.<正逆> は、じっくりのときだけ(今のあなたへの一枚には付けない)。
   ・文に名前は差し込まない。人や選ぶものの呼び名(問いの中の言葉)は、札の図と位置の小さな札の横に、そのまま出す(data.cards[i].name)。
   ・人には順位を付けない(人を選ぶ問いは、道ごとに「育ちやすいもの」「求めるもの」を同じ形で並べ、答えの文を出さない)。
     月・季節・曜日と、人ではない選ぶもの(会社・学校など)には、向きやすさの群(向きやすい・ふつう・慎重にしたい)を出す。
   ・答えの数え方:
     二つの面: すぐ先(1)・その先(1.2)・二つの面の札(1.5)の重みで、そのテーマの向きの平均をとり、表の平均を引いて1枚の広がりに戻す(m_tarot の themeMeans と同じ形)。
       AX_T 以上で明るい側・-AX_T 以下で重い側・その間は両方。
     時期: 時期の札ごとの、出来事への向きの値 v(data/qtarot_ev.json。書く係が札の文と一緒に決めた -2〜+2)。1以上は向きやすい・-1以下は慎重にしたい。
     人ではない選ぶもの: 道ごとに、すぐ先とその先の向きの平均(同じく広がりに戻す)。PATH_T 以上は向きやすい・-PATH_T 以下は慎重にしたい。
     する・しない: 二つの道の差が DIFF_T 以上なら、明るいほうの道。それより小さければ同じくらい。いつごろ(近いうち・もう少し先)も同じ形で WHEN_T。
     相手の気持ち: 見せている札と内側の札の、そのテーマの向きの符号(0 以上は明るい向き)。
     成り行き・全体の流れ・二人の関わり: その問いの札の向きを5段にして、今のタロットのまとめの文。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var ev0 = null;
    try { ev0 = require('../data/qtarot_ev.json'); } catch (e) { ev0 = null; }
    module.exports = factory(require('./reading.js'), require('./qread.js'), ev0);
  } else {
    root.FukugoTarotAsk = factory(root.FukugoReading, root.FukugoQRead, null);
  }
})(this, function (Reading, QRead, evInit) {
  'use strict';
  var EV = evInit;                              // { v, ev: { 札: { up: { end: v, ... }, rev: {...} } } }
  var EVENTS = ['end', 'start', 'tell', 'move', 'wait', 'meet', 'keep', 'none'];
  var AX_T = 0.5, PATH_T = 0.5, DIFF_T = 0.7, WHEN_T = 0.5;   // 答えの境目(tools/qtarot/thresholds.js で、表の実際の分布から、答えがほぼ3分の1ずつに分かれるように決めた。設計書 6章)
  var MAX_Q = 200;
  var NEUTRAL = { past: 1, self: 1, around: 1, hopes: 1, shown: 1, hidden: 1, next: 1, values: 1, grow: 1, ask: 1, ani_feel: 1, ani_want: 1, ani_you: 1 };
  var ROLE_KEY = { other_shown: 'shown', other_hidden: 'hidden', other_next: 'next' };
  var ROLE_W = { air: 0.8, advice: 0.75, axis: 0.72, far: 0.7, shown: 0.72, hidden: 0.7, next: 0.66, near: 0.65, obstacle: 0.6, self: 0.62, hopes: 0.58, past: 0.55, around: 0.55, values: 0.6, grow: 0.6, ask: 0.6, month: 0.6, gentle: 0.9, single: 0.9, ani_feel: 0.75, ani_want: 0.73, ani_you: 0.72 };

  function K(part, name) { return part + '.' + name; }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function setEv(d) { EV = d; }
  function evOf(id, rev, event) {
    if (!EV || !EV.ev || !EV.ev[id]) return 0;
    var row = EV.ev[id][rev ? 'rev' : 'up'] || {};
    var v = row[EVENTS.indexOf(event) >= 0 ? event : 'none'];
    return typeof v === 'number' ? v : 0;
  }

  /* 位置の役 → 札の文のキー(部分つき)。th はその位置のテーマ */
  function roleOf(p) { return ROLE_KEY[p.role] || p.role; }
  function textKey(p, c) {
    var role = roleOf(p), dir = c.rev ? 'rev' : 'up';
    if (role === 'air' || role === 'single') return K('tarot', 'card.' + c.id + '.' + dir + '.' + (p.th || 'general'));
    if (role === 'month') return K('qtarot', 'r.month.' + c.id + '.' + dir + '.' + (EVENTS.indexOf(p.event) >= 0 ? p.event : 'none'));
    if (role === 'gentle') return K('qtarot', 'r.gentle.' + c.id + '.up');
    if (NEUTRAL[role]) return K('qtarot', 'r.' + role + '.' + c.id + '.' + dir);
    return K('qtarot', 'r.' + role + '.' + c.id + '.' + dir + '.' + (p.th || 'general'));
  }
  /* 位置の枠の文 */
  function frameKey(p) {
    var role = roleOf(p);
    if (role === 'air') return K('qtarot', p.ctx === 'thread' ? 'f.air.thread' : 'f.air');
    if (role === 'axis') return K('qtarot', 'f.axis.' + (p.axis || 'custom'));
    if (role === 'self' && p.ctx === 'sort') return K('qtarot', 'f.self.sort');
    if (role === 'near' || role === 'far') {
      if (p.ctx === 'lost') return K('qtarot', 'f.lost');
      if (p.ctx === 'cond' || p.ctx === 'do' || p.ctx === 'not' || p.ctx === 'path' || p.ctx === 'when') return K('qtarot', 'f.' + role + '.' + p.ctx);
      return K('qtarot', 'f.' + role);
    }
    if (role === 'obstacle' && p.ctx === 'cond') return K('qtarot', 'f.obstacle.cond');
    if (role === 'advice' && (p.ctx === 'cond' || p.ctx === 'timing')) return K('qtarot', 'f.advice.' + p.ctx);
    if (role === 'single') return null;
    return K('qtarot', 'f.' + role);
  }
  /* 位置の見出し(部分つき)と、差し込む数(年・月・道の番号) */
  function headOf(p) {
    var role = roleOf(p);
    if (role === 'month') {
      if (p.season) return { h: K('qtarot', 'lab.h_season_' + p.season), hv: null };
      if (p.wd != null) return { h: K('qtarot', 'lab.h_wd_' + p.wd), hv: null };
      return { h: K('qtarot', 'lab.h_month'), hv: { y: p.y, m: p.m } };
    }
    if (role === 'air' && p.ctx === 'thread') return { h: K('qtarot', 'lab.h_thread'), hv: null };
    if (role === 'single') return { h: K('qtarot', 'lab.h_gentle'), hv: null };
    if ((role === 'near' || role === 'far') && p.ctx === 'when') return { h: K('qtarot', 'lab.h_when_' + role), hv: null };
    if (p.ctx === 'path') return { h: K('qtarot', 'lab.h_path_' + role), hv: { n: p.path + 1 } };
    if (p.ctx === 'do' || p.ctx === 'not') return { h: K('qtarot', 'lab.h_' + p.ctx + '_' + role), hv: null };
    if (p.ctx === 'cond' && (role === 'near' || role === 'far' || role === 'obstacle' || role === 'advice')) return { h: K('qtarot', 'lab.h_cond_' + role), hv: null };
    return { h: K('qtarot', 'lab.h_' + role), hv: null };
  }

  /* ── 答え ── */
  /* 位置の札の、そのテーマの向き。H.toneOf(id, rev, th) */
  function spreadMean(list, H, st) {
    var num = 0, den = 0, sq = 0, i;
    for (i = 0; i < list.length; i++) { var w = list[i].w; num += w * H.toneOf(list[i].c.id, list[i].c.rev, list[i].th); den += w; sq += w * w; }
    if (!den) return 0;
    var th = list[0].th;
    return round3((num / den - st.mean[th]) * (den / Math.sqrt(sq)));
  }
  function grpOf(x, t) { return x >= t ? 'good' : (x <= -t ? 'care' : 'mid'); }
  function sumLevel(m) { return m <= -1.0 ? 0 : (m <= -0.35 ? 1 : (m < 0.35 ? 2 : (m < 1.0 ? 3 : 4))); }

  function answers(reading, plan, cards, H, reversedOn) {
    var st = H.tableStats(reversedOn), out = [], i;
    var pos = plan.positions;
    function ofItem(it, roles, filter) {
      var l = [];
      for (var j = 0; j < pos.length; j++) if (pos[j].it === it && roles.indexOf(pos[j].role) >= 0 && (!filter || filter(pos[j]))) l.push({ p: pos[j], c: cards[j], th: pos[j].th || 'general', i: j });
      return l;
    }
    if (plan.gentle || plan.sort) return out;
    var items = reading.items;
    for (i = 0; i < items.length; i++) {
      var it = items[i], ty = it.type, th = it.theme || 'general';
      if (!ty || ty === 'refuse') continue;
      if (!pos.some(function (x) { return x.it === i; })) continue;   // 札を引いていない問い(占わない・外した・読めない)には答えない
      var axisPos = ofItem(i, ['axis']);
      if (axisPos.length) {
        var near = ofItem(i, ['near']).concat(ofItem(i - 1, ['near'], function (p) { return p.ctx === 'cond'; }).filter(function () { return it.condRef === 'prev'; }));
        var far = ofItem(i, ['far']).concat(ofItem(i - 1, ['far'], function (p) { return p.ctx === 'cond'; }).filter(function () { return it.condRef === 'prev'; }));
        var l = [];
        near.forEach(function (x) { x.w = 1; l.push(x); });
        far.forEach(function (x) { x.w = 1.2; l.push(x); });
        axisPos.forEach(function (x) { x.w = 1.5; l.push(x); });
        var m = spreadMean(l, H, st);
        out.push({ kind: 'axis', it: i, axis: axisPos[0].p.axis || 'custom', side: m >= AX_T ? 'a' : (m <= -AX_T ? 'b' : 'both'), m: m });
        continue;
      }
      /* 動物の気持ち(0.5.0): 今の気持ちの札と、あなたへの思いの札の向き(総合)の符号 */
      if (ty === 'animal') {
        var af = ofItem(i, ['ani_feel']), ay = ofItem(i, ['ani_you']);
        if (af.length && ay.length) out.push({ kind: 'ani', it: i, key: (H.toneOf(af[0].c.id, af[0].c.rev, 'general') < 0 ? 'n' : 'p') + (H.toneOf(ay[0].c.id, ay[0].c.rev, 'general') < 0 ? 'n' : 'p') });
        continue;
      }
      if (ty === 'timing') {
        var ms = ofItem(i, ['month']);
        if (ms.length) {
          /* 向きやすい時期は、いちばん高い向きの時期だけ(+2 があれば +2 の時期、無ければ +1 の時期)。様子を見たい時期も、いちばん低い向きの時期だけ。
             「何月が良い?」に、しぼった形で答えるため(+1 以上を全部出すと、12か月の半分ほどが並んでしまう) */
          var good = [], care = [], hi = -9, lo = 9;
          ms.forEach(function (x) { var v = evOf(x.c.id, x.c.rev, x.p.event); x.v = v; cards[x.i].v = v; if (v > hi) hi = v; if (v < lo) lo = v; });
          ms.forEach(function (x) {
            x.p.grp = hi >= 1 && x.v === hi ? 'good' : (lo <= -1 && x.v === lo ? 'care' : 'mid');
            cards[x.i].grp = x.p.grp;
            if (x.p.grp === 'good') good.push(x.i); else if (x.p.grp === 'care') care.push(x.i);
          });
          out.push({ kind: 'time', it: i, event: EVENTS.indexOf(it.event) >= 0 ? it.event : 'none', good: good, care: care });
        } else {
          var wn = ofItem(i, ['near'], function (p) { return p.ctx === 'when'; }), wf = ofItem(i, ['far'], function (p) { return p.ctx === 'when'; });
          if (wn.length && wf.length) {
            wn[0].w = 1; wf[0].w = 1;
            var d = spreadMean([wn[0]], H, st) - spreadMean([wf[0]], H, st);
            out.push({ kind: 'when', it: i, side: d >= WHEN_T ? 'near' : (d <= -WHEN_T ? 'far' : 'both') });
          }
        }
        continue;
      }
      if (ty === 'choose') {
        var paths = {}, order = [];
        ofItem(i, ['near', 'far', 'grow', 'ask'], function (p) { return p.ctx === 'path'; }).forEach(function (x) {
          if (!paths[x.p.path]) { paths[x.p.path] = []; order.push(x.p.path); }
          x.w = x.p.role === 'far' ? 1.2 : 1;
          paths[x.p.path].push(x);
        });
        if (!order.length) continue;
        if (plan.noRank && !(it.options && it.options.kind === 'thing')) { out.push({ kind: 'person', it: i }); continue; }
        var gd = [], cr = [];
        order.forEach(function (k) {
          var g = grpOf(spreadMean(paths[k], H, st), PATH_T);
          paths[k].forEach(function (x) { cards[x.i].grp = g; });
          if (g === 'good') gd.push(k); else if (g === 'care') cr.push(k);
        });
        out.push({ kind: 'thing', it: i, good: gd, care: cr, n: order.length });
        continue;
      }
      if (ty === 'act') {
        var dp = ofItem(i, ['near', 'far'], function (p) { return p.ctx === 'do'; }), np = ofItem(i, ['near', 'far'], function (p) { return p.ctx === 'not'; });
        dp.concat(np).forEach(function (x) { x.w = x.p.role === 'far' ? 1.2 : 1; });
        if (dp.length && np.length) {
          var dd = spreadMean(dp, H, st) - spreadMean(np, H, st);
          out.push({ kind: 'act', it: i, side: dd >= DIFF_T ? 'do' : (dd <= -DIFF_T ? 'not' : 'even') });
        }
        continue;
      }
      if (ty === 'feeling') {
        var sh = ofItem(i, ['other_shown']), hd = ofItem(i, ['other_hidden']);
        if (sh.length && hd.length) {
          var lk = (H.toneOf(sh[0].c.id, sh[0].c.rev, th) < 0 ? 'n' : 'p') + (H.toneOf(hd[0].c.id, hd[0].c.rev, th) < 0 ? 'n' : 'p');
          out.push({ kind: 'feel', it: i, key: lk });
        }
        continue;
      }
      if (ty === 'outcome' || ty === 'general' || ty === 'relation') {
        var all = ofItem(i, ['air', 'near', 'far', 'obstacle', 'past', 'hopes', 'around', 'self', 'other_shown']);
        all.forEach(function (x) { x.w = x.p.role === 'far' ? 1.3 : (x.p.role === 'near' ? 1.1 : 1); x.th = th; });
        if (all.length) out.push({ kind: 'sum', it: i, th: th, level: sumLevel(spreadMean(all, H, st)) });
      }
    }
    return out;
  }

  /* 答えの段落に添える小さな札(chips)。名前は文に入れず、ここに出す(結果の画面が段落のあとに並べる)。
     { k: 文のキー, v: 差し込む数 } か、問いの中の言葉そのまま { s: 呼び名 } */
  function chipOfCard(c) {
    if (c.season) return { k: K('qtarot', 'lab.season_' + c.season) };
    if (c.wd != null) return { k: K('qtarot', 'lab.h_wd_' + c.wd) };
    if (c.y) return { k: K('qtarot', 'lab.h_month'), v: { y: c.y, m: c.m } };
    return null;
  }
  function chipOfPath(cards, path, it) {
    for (var i = 0; i < cards.length; i++) if (cards[i].it === it && cards[i].ctx === 'path' && cards[i].path === path && cards[i].name) return { s: cards[i].name };
    return { k: K('qtarot', 'lab.path_no'), v: { n: path + 1 } };
  }
  function chipsOf(list, cards, kind, it) {
    var out = [];
    list.forEach(function (x) { var c = kind === 'path' ? chipOfPath(cards, x, it) : chipOfCard(cards[x]); if (c) out.push(c); });
    return out.length ? { chips: out } : null;
  }

  /* 答えの段落(重みは一番上) */
  function answerParas(a, k, cards) {
    var w = 1 - k * 0.02, P = Reading.para;
    if (a.kind === 'axis') return [P(K('qtarot', 'a.axis.' + a.axis + '.' + a.side), w, null, a.side === 'a' ? 1 : (a.side === 'b' ? -1 : 0))];
    if (a.kind === 'time') {
      var l = [];
      if (a.good.length) l.push(P(K('qtarot', 'a.time.' + a.event + '.good'), w, null, 1, chipsOf(a.good, cards, 'card')));
      else l.push(P(K('qtarot', 'a.time.nogood'), w, null, 0));
      if (a.care.length) l.push(P(K('qtarot', 'a.time.care'), w - 0.01, null, -1, chipsOf(a.care, cards, 'card')));
      return l;
    }
    if (a.kind === 'thing') {
      var t = [];
      if (!a.good.length && !a.care.length) return [P(K('qtarot', 'a.thing.flat'), w, null, 0)];
      if (a.good.length) t.push(P(K('qtarot', 'a.thing.good'), w, null, 1, chipsOf(a.good, cards, 'path', a.it)));
      if (a.care.length) t.push(P(K('qtarot', 'a.thing.care'), w - 0.01, null, -1, chipsOf(a.care, cards, 'path', a.it)));
      return t;
    }
    if (a.kind === 'act') return [P(K('qtarot', 'a.act.' + a.side), w, null, 0)];
    if (a.kind === 'when') return [P(K('qtarot', 'a.when.' + a.side), w, null, 0)];
    if (a.kind === 'feel') return [P(K('qtarot', 'a.feel.' + a.key), w, null, a.key === 'pp' ? 1 : (a.key === 'nn' ? -1 : 0))];
    if (a.kind === 'ani') return [P(K('qtarot', 'a.animal.' + a.key), w, null, a.key === 'pp' ? 1 : (a.key === 'nn' ? -1 : 0))];
    if (a.kind === 'sum') return [P(K('tarot', 'sum.' + a.level + '.' + a.th), w, null, [-2, -1, 0, 1, 2][a.level])];
    return [];
  }

  /* 読み取った結果を、履歴に残せる短い形にする(関数や正規表現は入らない) */
  function compactReading(r) {
    return JSON.parse(JSON.stringify({ v: r.v || 1, text: r.text, safety: r.safety, soft: !!r.soft, nq: r.nq, level: r.level, over: !!r.over, items: (r.items || []).map(function (x) {
      return { type: x.type || null, hits: x.hits || [], holder: x.holder || null, person: x.person || null, cond: x.cond || null, condRef: x.condRef || null, axis: x.axis || null, axisBoth: !!x.axisBoth,
        options: x.options || null, time: x.time || null, event: x.event || null, theme: x.theme || 'general', text: x.text || '', skip: !!x.skip, personFrom: x.personFrom || null };
    }) }));
  }

  /* ── 札を引いて読む ── H は m_tarot が渡す助け { deal, shuffle(list), toneOf, tableStats, analyze, elementOf, CARDS, info, checkDraw } ── */
  function run(input, ctx, H) {
    input = input || {}; ctx = ctx || {};
    var now = ctx.now != null ? ctx.now : Date.now();
    var question = String(input.question == null ? '' : input.question).replace(/^[\s　]+|[\s　]+$/g, '').slice(0, MAX_Q);
    var reading = input.reading ? compactReading(input.reading) : null;
    if (!reading) { if (!ctx.dict) throw new Error('FukugoTarotAsk: 辞書がまだ読まれていない'); reading = compactReading(QRead.read(question, ctx.dict)); }
    var single = !!input.single;
    /* 動物の気持ちの占い方(m_tarot の 'animal'。0.5.0): 問いは書かなくてもよい。強いつらさ・気をつける問いは今までどおり。
       それ以外は、問いの中身にかかわらず、動物の気持ちの1つの問いとして読む */
    var animal = !!input.animal;
    if (animal && !single && !input.reading && reading.safety !== 'strong' && !QRead.SORT[reading.safety]) {
      reading.items = [{ type: 'animal', hits: [], holder: null, person: null, cond: null, condRef: null, axis: null, axisBoth: false, options: null, time: null, event: null, theme: 'general', text: question, skip: false, personFrom: null }];
      reading.level = 'full'; reading.nq = 1; reading.over = false;
    }
    var mnow = input.now != null ? +input.now : now;   // 月を数えた時刻(開き直しても同じ月の名前になるように、入力に残す)
    var plan;
    if (single) plan = { positions: [{ role: 'single', it: 0, th: 'general' }], n: 1, single: true, noRank: false };
    else plan = QRead.plan(reading, { now: mnow, tz: ctx.tz, monthFrom: input.monthFrom || 'this' });
    if (!plan.positions.length) { var e0 = new Error('この問いの形では占えません'); e0.user = true; throw e0; }
    var n = plan.positions.length;
    var reversedOn = !(ctx.settings && ctx.settings.tarotReversed === false);
    var cards;
    if (input.draw) {
      cards = H.checkDraw(input.draw, n);
      if (!cards) throw new Error('FukugoTarotAsk: 渡された引きがこの並べ方の形でない');
    } else if (plan.gentle) {
      var pool = H.CARDS.filter(function (id) { return QRead.GENTLE_OUT.indexOf(id) < 0; });
      cards = [{ id: H.rand(ctx).shuffle(pool)[0], rev: false }];
    } else {
      cards = H.deal(n, H.rand(ctx), reversedOn, null);
    }
    if (plan.gentle) cards = cards.map(function (c) { return { id: c.id, rev: false }; });
    if (!reversedOn) for (var rv = 0; rv < cards.length; rv++) if (cards[rv].rev) reversedOn = true;

    var data = { spread: 'ask', n: n, reversedOn: reversedOn, significator: null, cards: [], answers: [], q: { level: reading.level, safety: reading.safety, soft: !!reading.soft, nq: reading.nq, over: !!reading.over, gentle: !!plan.gentle, sort: plan.sort || null, noRank: !!plan.noRank, single: single, dropped: (plan.dropped || []).slice() } };
    /* 問いが2つ以上の札には、どの問いの札かの印(問い1・問い2)。空気と助言は問いをまたぐので付けない */
    var its = {};
    plan.positions.forEach(function (x) { if (x.role !== 'air' && x.role !== 'advice') its[x.it == null ? 0 : x.it] = true; });
    var multiQ = Object.keys(its).length > 1;
    for (var i = 0; i < n; i++) {
      var p = plan.positions[i], c = cards[i];
      var dc = { id: c.id, rev: c.rev, pos: i + 1, role: roleOf(p), ctx: p.ctx || null, th: p.th || 'general', it: p.it == null ? 0 : p.it };
      if (p.path != null) dc.path = p.path;
      if (p.name) dc.name = String(p.name).slice(0, 20);
      if (p.cond) dc.cond = String(p.cond).slice(0, 20);
      if (p.y) { dc.y = p.y; dc.m = p.m; }
      if (p.season) dc.season = p.season;
      if (p.wd != null) dc.wd = p.wd;
      if (p.axis) dc.axis = p.axis;
      if (p.event) dc.event = p.event;
      if (p.person != null) dc.person = !!p.person;
      if (multiQ && p.role !== 'air' && p.role !== 'advice') dc.q = dc.it + 1;
      data.cards.push(dc);
    }
    data.answers = answers(reading, plan, data.cards, H, reversedOn);

    /* ── 読みのまとまり ── */
    var P = Reading.para, B = Reading.block, blocks = [];
    /* 知らせ: 強いつらさのあとの一枚・気をつける問いの整理の形・人を選ぶ問い。公的な窓口へのリンク(vis 'help:<窓口>')は、押したときだけネットにつながる */
    var notice = [], help = null;
    if (plan.gentle) { notice.push(P(K('qtarot', 'n.strong'), 1, null, null)); help = 'help:mamoru'; }
    if (plan.sort) { notice.push(P(K('qtarot', 'n.' + plan.sort), 1, null, null)); if (plan.sort === 'harm') help = 'help:dv'; }
    if (reading.soft && !plan.gentle && !plan.sort && !single) { notice.push(P(K('qtarot', 'n.soft'), 1, null, null)); help = 'help:mamoru'; }
    if (plan.noRank) notice.push(P(K('qtarot', 'n.person'), 0.95, null, null));
    if (!plan.gentle && !plan.sort && plan.positions.some(function (x) { return /^ani_/.test(x.role); })) notice.push(P(K('qtarot', 'n.animal'), 0.5, null, null));
    if (notice.length) blocks.push(B('notice', K('qtarot', 'lab.blockNotice'), notice, help, null));
    /* 答え: 問いが2つ以上なら問いごとのまとまり(問い1への答え)。要点の長さでも、答えの段落は全部出す(all) */
    var byQ = {}, qOrder = [];
    data.answers.forEach(function (a, k) {
      var q = a.it == null ? 0 : a.it;
      if (!byQ[q]) { byQ[q] = []; qOrder.push(q); }
      answerParas(a, k, data.cards).forEach(function (x) { byQ[q].push(x); });
    });
    qOrder.forEach(function (q) {
      if (!byQ[q].length) return;
      var ab = multiQ ? B('answer' + (q + 1), K('qtarot', 'lab.blockAnswerQ'), byQ[q], null, { n: q + 1 }) : B('answer', K('qtarot', 'lab.blockAnswer'), byQ[q], null, null);
      ab.all = true;
      blocks.push(ab);
    });
    blocks.push(B('spread', K('qtarot', 'lab.blockSpread'), [], 'spread', null));
    var monthFrame = false;
    for (i = 0; i < n; i++) {
      var pp = plan.positions[i], cc = data.cards[i], role = cc.role, ps = [];
      var fk = frameKey(pp);
      if (role === 'month') { if (!monthFrame) { ps.push(P(K('qtarot', 'f.month'), 0.3, null, null)); monthFrame = true; } }
      else if (fk) ps.push(P(fk, role === 'gentle' ? 0.2 : 0.3, null, null));
      var tone = role === 'month' ? (cc.v == null ? null : cc.v) : (role === 'gentle' ? null : H.toneOf(cc.id, cc.rev, cc.th));
      var tp = P(textKey(pp, cc), ROLE_W[role] || 0.6, null, tone);
      ps.push(tp);
      if (role !== 'gentle') ps.push(P(K('tarot', 'pkt.' + cc.id + '.' + (cc.rev ? 'rev' : 'up')), 0.1, null, null));
      /* 道・時期の札は、ひとことと要点の上の欄に出さない(先に出た道や月ばかりが出ないように。どの道も自分のまとまりの中で同じ形で読む) */
      if (cc.ctx === 'path' || cc.ctx === 'do' || cc.ctx === 'not' || role === 'month') ps.forEach(function (x) { x.nb = true; });
      var hd = headOf(pp), pb = B('pos' + (i + 1), hd.h, ps, 'card:' + i, hd.hv);
      if (cc.q) pb.hq = { k: K('qtarot', 'lab.q_no'), v: { n: cc.q } };   // 見出しの前の「問い2」
      /* 道に問いの中の呼び名(A・山田さん・A社)があるときは、見出しを「A: この道で育ちやすいもの」に(名前は見出しだけに出し、文には入れない) */
      if (cc.ctx === 'path' && cc.name) { pb.hn = cc.name; pb.h = K('qtarot', 'lab.h_' + role); pb.hv = null; }
      blocks.push(pb);
    }
    var end = [];
    if (plan.noRank) end.push(P(K('qtarot', 'a.person.close'), 0.5, null, null));
    if (single) end.push(P(K('qtarot', 'a.single'), 0.95, null, null));
    else if (reading.level === 'part') end.push(P(K('qtarot', 'a.unread'), 0.5, null, null));
    if (input.typeOnly) end.push(P(K('qtarot', 'a.typeonly'), 0.5, null, null));
    var skipped = !single && !plan.gentle && !plan.sort && ((plan.dropped && plan.dropped.length) || reading.items.some(function (x) { return x.skip; }) || reading.nq > QRead.MAX_Q);
    if (skipped) end.push(P(K('qtarot', 'a.skipped'), 0.5, null, null));
    if (end.length) blocks.push(B('end', K('qtarot', 'lab.blockEnd'), end, null, null));

    var a = H.analyze(cards);
    var used = { question: question, reading: reading, draw: cards.map(function (x) { return { id: x.id, rev: x.rev }; }) };
    if (input.monthFrom && input.monthFrom !== 'this') used.monthFrom = input.monthFrom;
    if (data.cards.some(function (x) { return x.y; })) used.now = mnow;   // 月の札があるときは、月を数えた時刻を残す
    if (single) used.single = true;
    if (animal) used.animal = true;
    if (input.typeOnly) used.typeOnly = true;
    data.counts = { majors: a.majors, minors: a.minors, courts: a.courts, rev: a.rev, suit: JSON.parse(JSON.stringify(a.suit)) };
    return {
      v: 1, method: 'tarot', mode: 'ask', at: now, period: null,
      input: used, data: data, blocks: blocks,
      signs: { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null, element: H.elementOf(a), timeLuck: false },
      score: null
    };
  }

  return { run: run, setEv: setEv, evOf: evOf, textKey: textKey, frameKey: frameKey, headOf: headOf, answers: answers, compactReading: compactReading, EVENTS: EVENTS,
    AX_T: AX_T, PATH_T: PATH_T, DIFF_T: DIFF_T, WHEN_T: WHEN_T, MAX_Q: MAX_Q, ev: function () { return EV; } };
});
