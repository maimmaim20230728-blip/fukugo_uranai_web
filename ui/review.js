/* そよぎ式・複合占い 月ごとのふりかえりの画面(#/review/2026-12 など。0.5.8)
   ・その月に何回占ったか・よく使った占い・総合点の流れを、端末の中の履歴だけから数えて1画面に出す。AI は使わない。
     数と、前もって書いた短い一文(ui.review…)を組み合わせるだけ。どこにも送らない。
   ・月が変わったら、はじめの画面のいちばん下に小さく案内を出す(先月に占った記録があり、まだ開いていないときだけ)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, Store = window.FukugoStore, H = window.FukugoHistory, Period = window.FukugoPeriod;
  var t = I.t, esc = A.esc, panel = A.panel;
  var SEEN = 'review.seen.v1';

  function mkey(y, m) { return y + '-' + m; }
  /* 年と月(1〜12)を、前や後ろにずらす */
  function shift(y, m, n) {
    var k = y * 12 + (m - 1) + n;
    return { y: Math.floor(k / 12), m: (k % 12) + 1 };
  }
  function bounds(y, m, tz) { return { start: Period.at(y, m, 1, 0, 0, tz), end: Period.at(y, m + 1, 1, 0, 0, tz) }; }
  function kindName(kind) { return kind === 'combo' ? t('ui.m_combo') : A.methodName(kind); }

  /* 総合点の流れ(占った順の棒)。ラベルは日にち */
  function flowSvg(scores, tz) {
    var n = scores.length, W = 320, Hh = 100, pad = 18, bw = (W - 2) / n, every = Math.max(1, Math.ceil(n / 8)), i;
    var s = '<svg class="series rv-flow" viewBox="0 0 ' + W + ' ' + (Hh + pad) + '" role="img" aria-label="' + esc(t('ui.reviewFlowLabel')) + '">' +
      '<line x1="0" x2="' + W + '" y1="' + (Hh / 2) + '" y2="' + (Hh / 2) + '" class="mid"/>';
    for (i = 0; i < n; i++) {
      var v = scores[i].total, bh = Math.max(2, v * (Hh - 4) / 100), x = 1 + i * bw;
      s += '<rect x="' + (x + bw * 0.15).toFixed(1) + '" y="' + (Hh - bh).toFixed(1) + '" width="' + Math.max(1, bw * 0.7).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="1.5" class="sb"/>';
      if (i % every === 0) s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (Hh + 13) + '" text-anchor="middle" class="sl">' + esc(String(Period.parts(scores[i].at, tz).d)) + '</text>';
    }
    return s + '</svg>';
  }

  A.views.review = function (main, args) {
    var tz = Period.defaultTz(), now = Date.now(), cur = Period.parts(now, tz);
    var y = cur.y, m = cur.m, mm = /^(\d{4})-(\d{1,2})$/.exec(args[0] || '');
    if (mm && +mm[1] >= 2000 && +mm[1] <= 2100 && +mm[2] >= 1 && +mm[2] <= 12) { y = +mm[1]; m = +mm[2]; }
    var b = bounds(y, m, tz), all = H.list(), S = H.summarize(all, b.start, b.end);
    var prev = shift(y, m, -1), next = shift(y, m, 1), pv = shift(cur.y, cur.m, -1);
    if (mkey(y, m) === mkey(pv.y, pv.m)) Store.set(SEEN, mkey(y, m));   // 先月のふりかえりを開いたら、はじめの画面の案内は出さない
    var title = I.formatDate(b.start, { year: 'numeric', month: 'long' }, tz);

    var lead = S.count === 0 ? 'ui.reviewLead0' : S.count <= 3 ? 'ui.reviewLead1' : S.count <= 10 ? 'ui.reviewLead2' : 'ui.reviewLead3';
    var body = '<div class="score"><div class="score-num"><span class="n">' + esc(I.formatNumber(S.count)) + '</span><span class="of">' + esc(I.tn('ui.reviewTimes', S.count)) + '</span></div>' +
      '<p class="score-way">' + esc(t(lead)) + '</p></div>';

    if (S.count) {
      var top = S.top.map(kindName);
      body += '<h3 class="sub-h">' + esc(t('ui.reviewKindsHeading')) + '</h3>' +
        '<p>' + esc(S.top.length === 1 ? t('ui.reviewTop', { name: top[0], n: S.kinds[0].n }) : t('ui.reviewTopTie', { names: top.join(t('ui.listSep')), n: S.kinds[0].n })) + '</p><ul class="rv-kinds">';
      S.kinds.forEach(function (k) { body += '<li><span class="rv-kn">' + esc(kindName(k.kind)) + '</span><span class="rv-kc">' + esc(I.tn('ui.reviewCountOf', k.n, { n: k.n })) + '</span></li>'; });
      body += '</ul>';
      if (S.scores.length) {
        body += '<h3 class="sub-h">' + esc(t('ui.reviewFlowHeading')) + '</h3>' + flowSvg(S.scores, tz) +
          '<p>' + esc(t('ui.reviewAvg', { n: I.formatNumber(S.avg) })) + '</p>';
        if (S.trend) body += '<p>' + esc(t('ui.reviewTrend_' + S.trend)) + '</p>';
        else body += '<p class="note">' + esc(t('ui.reviewScoreFew')) + '</p>';
        body += '<p class="note">' + esc(t('ui.reviewScoreNote')) + '</p>';
      }
      if (S.rvCount) {
        body += '<h3 class="sub-h">' + esc(t('ui.reviewRvHeading')) + '</h3>' +
          '<p>' + esc(t('ui.reviewRv', { hit: S.rv.hit, half: S.rv.half, miss: S.rv.miss, unknown: S.rv.unknown })) + '</p>';
      }
    }
    var oldest = all.length ? all[all.length - 1].at : null;
    var nav = '<div class="rv-nav">';
    if (oldest != null && oldest < b.start) nav += '<a class="btn sub" href="#/review/' + mkey(prev.y, prev.m) + '">' + esc(t('ui.reviewPrev')) + '</a>';
    if (bounds(next.y, next.m, tz).start <= now) nav += '<a class="btn sub" href="#/review/' + mkey(next.y, next.m) + '">' + esc(t('ui.reviewNext')) + '</a>';
    nav += '</div>';
    main.innerHTML = panel('review', t('ui.reviewTitle', { d: title }), body + '<p class="note center">' + esc(t('ui.reviewLocal')) + '</p>') + nav +
      '<p class="center"><a class="link-btn" href="#/history">' + esc(t('ui.toHistory')) + '</a></p>';
  };

  /* はじめの画面のいちばん下に、月が変わったときの小さな案内を足す */
  var homeView = A.views.home;
  if (homeView) {
    A.views.home = function (main, args, alive) {
      var r = homeView(main, args, alive);
      return Promise.resolve(r).then(function () {
        if (alive && !alive()) return;
        try {
          var tz = Period.defaultTz(), cur = Period.parts(Date.now(), tz), pv = shift(cur.y, cur.m, -1), b = bounds(pv.y, pv.m, tz);
          if (Store.get(SEEN, null) === mkey(pv.y, pv.m)) return;
          var any = H.list().some(function (x) { return x.at >= b.start && x.at < b.end; });
          if (!any) return;
          main.insertAdjacentHTML('beforeend', '<p class="center note rv-home"><a class="rv-home-link" href="#/review/' + mkey(pv.y, pv.m) + '">' + esc(t('ui.reviewHome', { m: pv.m })) + '</a></p>');
        } catch (e) { if (window.console) console.error(e); }
      });
    };
  }
})();
