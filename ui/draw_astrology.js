/* そよぎ式・複合占い 西洋占星術の絵(FukugoDraw.astrology)
   ・vis: 'wheel'(星の輪。相性と今の星の動きは二重の輪、内側が生まれの図)・'positions'(天体・星座・度・ハウス・逆行の表)・'timeline'(10年と一生涯の年ごとの点数と節目)。
   ・結果(core/m_astrology.js の result.data)から HTML か SVG の文字を返すだけ。style 属性は使わない(CSP)。色や線は css/m_astrology.css のクラスで付ける。
   ・星座の記号(♈〜♓)と天体の記号(☉☽☿♀♂♃♄♅♆♇と月の交点)は、古い Android の標準フォントに入っていないと豆腐(□)や色つきの絵文字になるので、
     文字を使わず SVG の線で自前で描く(SIGN_GLYPH と GLYPH)。輪の中の AC・MC・R の文字は、ラベル(astrology.lab.wheelAsc など)で引く。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var d = factory();
  if (typeof module === 'object' && module.exports) module.exports = d;
  else { root.FukugoDraw = root.FukugoDraw || {}; root.FukugoDraw.astrology = d; }
})(this, function () {
  'use strict';
  var RAD = Math.PI / 180;
  var BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  var SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
  var PRIME = String.fromCharCode(0x2032), DEG = String.fromCharCode(0xB0);

  /* 天体の記号を、-10〜10 の箱の中に線で描く(中身の SVG の文字)。色や太さは css/m_astrology.css の aw-gl */
  var GLYPH = {
    sun: '<circle cx="0" cy="0" r="8"/><circle class="aw-gl-dot" cx="0" cy="0" r="1.6"/>',
    moon: '<path d="M3 -8.5 A8.5 8.5 0 0 0 3 8.5 A10.5 10.5 0 0 1 3 -8.5 Z"/>',
    mercury: '<circle cx="0" cy="0.5" r="4"/><path d="M-4.2 -8.5 A4.2 4.2 0 0 0 4.2 -8.5"/><path d="M0 4.5 V10 M-3.4 7.5 H3.4"/>',
    venus: '<circle cx="0" cy="-4" r="4.6"/><path d="M0 0.6 V10 M-3.6 6 H3.6"/>',
    mars: '<circle cx="-2.4" cy="3.4" r="5.2"/><path d="M1.4 -0.4 L8 -7 M3.2 -7.6 H8.4 V-2.4"/>',
    jupiter: '<path d="M-8 -5.5 C-8 -10 -1.5 -10 -1.5 -5 C-1.5 -1.5 -5 1.5 -8.5 3 H8.5 M3.5 -9.5 V9.5"/>',
    saturn: '<path d="M-3.5 -10 V3 M-6.5 -7 H-0.5 M-3.5 -2 C0 -5.5 6 -3.5 6 0.5 C6 5 3.5 6 3.5 9.5"/>',
    uranus: '<path d="M-5.5 -9 V3 M5.5 -9 V3 M-5.5 -3 H5.5 M0 -9 V4.5"/><circle cx="0" cy="7" r="2.4"/>',
    neptune: '<path d="M-6.5 -9 C-6.5 1 6.5 1 6.5 -9 M0 -9.5 V10 M-3.6 6 H3.6 M-8.5 -6.5 L-6.5 -9.5 L-4.2 -6.5 M4.2 -6.5 L6.5 -9.5 L8.5 -6.5"/>',
    pluto: '<circle cx="0" cy="-6" r="2.8"/><path d="M-6 -2 A6 6 0 0 0 6 -2 M0 4 V10 M-3.4 7.2 H3.4"/>',
    node: '<path d="M-5.5 5.5 C-9 -9 9 -9 5.5 5.5"/><circle cx="-5.5" cy="6.5" r="2.2"/><circle cx="5.5" cy="6.5" r="2.2"/>'
  };
  var SIGN_GLYPH = [
    '<path d="M0 9 V-1 M0 -1 C0 -8 -2.5 -9.5 -5.5 -9 C-9 -8.5 -9 -3 -6.5 -2.5 M0 -1 C0 -8 2.5 -9.5 5.5 -9 C9 -8.5 9 -3 6.5 -2.5"/>',
    '<circle cx="0" cy="4.5" r="5.2"/><path d="M-7.5 -9 C-7.5 0 7.5 0 7.5 -9"/>',
    '<path d="M-5 -6.5 V6.5 M5 -6.5 V6.5 M-8.5 -9 C-3 -6 3 -6 8.5 -9 M-8.5 9 C-3 6 3 6 8.5 9"/>',
    '<circle cx="-5.5" cy="-3.6" r="2.4"/><path d="M-8.2 -1.6 C-6 -9.5 3 -9.5 8.5 -5.5"/><circle cx="5.5" cy="3.6" r="2.4"/><path d="M8.2 1.6 C6 9.5 -3 9.5 -8.5 5.5"/>',
    '<circle cx="-5" cy="3.5" r="3.2"/><path d="M-1.8 2.5 C-2.5 -4 -1 -9 3.5 -9 C8.5 -9 8.5 -3 5.5 1 C3 4.5 3.5 8 5.5 9.5 C7.5 11 9 9.5 9 8"/>',
    '<path d="M-9 -6 C-6.5 -6.5 -5.5 -6 -5.5 -2 V8 M-5.5 -2 C-5.5 -7.5 0 -7.5 0 -2 V8 M0 -2 C0 -7.5 5.5 -7.5 5.5 -2 V4 C5.5 9 9.5 9 9.5 5 C9.5 1 4.5 2.5 2.5 8"/>',
    '<path d="M-9 8 H9 M-9 3.2 H-4 C-8 -0.5 -6 -8 0 -8 C6 -8 8 -0.5 4 3.2 H9"/>',
    '<path d="M-9 -6 C-6.5 -6.5 -5.5 -6 -5.5 -2 V8 M-5.5 -2 C-5.5 -7.5 0 -7.5 0 -2 V8 M0 -2 C0 -7.5 5.5 -7.5 5.5 -2 V5 C5.5 8.5 7.5 9 9.5 7 M6.5 6 L9.5 7 L8.2 10"/>',
    '<path d="M-8 8.5 L8.5 -8 M0 -8 H8.5 V0.5 M-6.5 0.5 L-0.5 6.5"/>',
    '<path d="M-9 -7 C-6 -7 -5.5 -6 -4.5 -2.5 L-1 8.5 L2 -5 C3 -9.5 8.5 -9 8.5 -4 C8.5 0 5 1.5 4.5 4.5"/><circle cx="6.5" cy="7.2" r="2.8"/>',
    '<path d="M-9 -3.5 L-6 -6.5 L-3 -3.5 L0 -6.5 L3 -3.5 L6 -6.5 L9 -3.5 M-9 3.5 L-6 0.5 L-3 3.5 L0 0.5 L3 3.5 L6 0.5 L9 3.5"/>',
    '<path d="M-6.5 -9 C-0.5 -4.5 -0.5 4.5 -6.5 9 M6.5 -9 C0.5 -4.5 0.5 4.5 6.5 9 M-8.5 0 H8.5"/>'
  ];
  /* scale は 1 で 20 の大きさ(太さも一緒に変わる) */
  function glyphGroup(id, x, y, scale, cls) {
    return '<g class="aw-gl ' + cls + '" transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + scale + ')">' + (GLYPH[id] || '') + '</g>';
  }
  /* 星座の記号。輪の中は位置と大きさ付きの g、表の中は小さな svg */
  function signGroup(i, x, y, scale) {
    return '<g class="aw-gl aw-gl-sign" transform="translate(' + r2(x) + ' ' + r2(y) + ') scale(' + scale + ')">' + SIGN_GLYPH[i] + '</g>';
  }
  function signSvg(i) {
    return '<svg class="aw-gl-svg" viewBox="-11 -11 22 22" aria-hidden="true" focusable="false"><g class="aw-gl aw-gl-tab">' + SIGN_GLYPH[i] + '</g></svg>';
  }
  function norm(x) { x = x % 360; return x < 0 ? x + 360 : x; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function degText(deg) { var d = Math.floor(deg), m = Math.floor((deg - d) * 60); return d + DEG + pad2(m) + PRIME; }

  /* 円の上の点。rot は左(9時)に置く黄経。黄経は反時計まわりに増える */
  function pt(cx, cy, r, lon, rot) {
    var a = (180 + (lon - rot)) * RAD;
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  }
  /* 近い記号を、重ならないように少しずらした黄経を返す(元の並びの順に)。
     近いものをひとかたまりにして、かたまりの真ん中を中心に gap 度ずつ離して並べる。重なるかたまりができたらくり返す */
  function spread(lons, gap) {
    var n = lons.length, items = [], i, k;
    if (n === 0) return [];
    for (i = 0; i < n; i++) items.push({ i: i, d: norm(lons[i]) });
    items.sort(function (a, b) { return a.d - b.d; });
    // いちばん広くあいたところの次から数えはじめて、0度と360度のまたぎをなくす
    var bi = 0, best = -1;
    for (k = 0; k < n; k++) {
      var g = n === 1 ? 360 : norm(items[(k + 1) % n].d - items[k].d);
      if (g > best) { best = g; bi = k; }
    }
    var rot = items.slice(bi + 1).concat(items.slice(0, bi + 1)), u = [];
    for (k = 0; k < n; k++) {
      var v = rot[k].d;
      if (k > 0) while (v < u[k - 1]) v += 360;
      u.push(v);
    }
    for (var it = 0; it < 30 && n > 1; it++) {
      var changed = false, start = 0;
      while (start < n) {
        var end = start;
        while (end + 1 < n && u[end + 1] - u[end] < gap - 1e-9) end++;
        var m = end - start + 1;
        if (m > 1) {
          var sum = 0;
          for (k = start; k <= end; k++) sum += u[k];
          var c = sum / m;
          for (k = start; k <= end; k++) u[k] = c + (k - start - (m - 1) / 2) * gap;
          changed = true;
        }
        start = end + 1;
      }
      if (!changed) break;
    }
    var out = new Array(n);
    for (k = 0; k < n; k++) out[rot[k].i] = norm(u[k]);
    return out;
  }

  /* ---------- 星の輪 ---------- */
  function wheel(result, ctx) {
    var d = result.data, c = d.chart, outer = d.outer, t = ctx.t, esc = ctx.esc;
    if (!c && !outer) return '';
    var CX = 160, CY = 160, RZ0 = 150, RZ1 = 126;
    var dbl = !!(c && outer);
    var RP_OUT = 108, RP_IN = dbl ? 80 : 100, RASP = dbl ? 54 : 64;
    var rot = (c && c.hasHouses) ? c.asc.lon : 0;
    var s = [], i, p, q;
    s.push('<svg class="aw-wheel" viewBox="0 0 320 320" role="img" aria-label="' + esc(t('astrology.lab.wheelAlt')) + '">');
    s.push('<circle class="aw-ring" cx="' + CX + '" cy="' + CY + '" r="' + RZ0 + '"/>');
    s.push('<circle class="aw-ring" cx="' + CX + '" cy="' + CY + '" r="' + RZ1 + '"/>');
    s.push('<circle class="aw-ring-soft" cx="' + CX + '" cy="' + CY + '" r="' + RASP + '"/>');
    // 星座の区切りと記号
    for (i = 0; i < 12; i++) {
      p = pt(CX, CY, RZ0, i * 30, rot); q = pt(CX, CY, RZ1, i * 30, rot);
      s.push('<line class="aw-sign-line" x1="' + r2(p[0]) + '" y1="' + r2(p[1]) + '" x2="' + r2(q[0]) + '" y2="' + r2(q[1]) + '"/>');
      var m = pt(CX, CY, (RZ0 + RZ1) / 2, i * 30 + 15, rot);
      s.push(signGroup(i, m[0], m[1], 0.7));
    }
    // ハウスの線(時刻が分かるときだけ)
    if (c && c.hasHouses) {
      for (i = 0; i < 12; i++) {
        p = pt(CX, CY, RZ1, c.cusps[i], rot); q = pt(CX, CY, RASP, c.cusps[i], rot);
        var strong = (i === 0 || i === 9 || i === 6 || i === 3);
        s.push('<line class="' + (strong ? 'aw-house-line aw-house-axis' : 'aw-house-line') + '" x1="' + r2(p[0]) + '" y1="' + r2(p[1]) + '" x2="' + r2(q[0]) + '" y2="' + r2(q[1]) + '"/>');
        var mid = c.cusps[i] + ((c.cusps[(i + 1) % 12] - c.cusps[i] + 360) % 360) / 2;
        var nn = pt(CX, CY, RASP + 9, mid, rot);
        s.push('<text class="aw-house-no" x="' + r2(nn[0]) + '" y="' + r2(nn[1]) + '" dy="0.35em">' + (i + 1) + '</text>');
      }
      var la = pt(CX, CY, RZ0 + 0, c.asc.lon, rot), lm = pt(CX, CY, RZ1 - 8, c.mc.lon, rot);
      s.push('<text class="aw-axis-label" x="' + r2(la[0] - 2) + '" y="' + r2(la[1] - 4) + '">' + esc(t('astrology.lab.wheelAsc')) + '</text>');
      s.push('<text class="aw-axis-label" x="' + r2(lm[0]) + '" y="' + r2(lm[1] + 3) + '">' + esc(t('astrology.lab.wheelMc')) + '</text>');
    }
    // アスペクトの線(輪の中)
    var lines = dbl ? (d.cross || []) : (d.aspects || []);
    var inner = {};
    if (c) {
      for (i = 0; i < c.bodies.length; i++) inner[c.bodies[i].id] = c.bodies[i].lon;
      if (c.hasHouses) { inner.asc = c.asc.lon; inner.mc = c.mc.lon; }
    }
    var outerLon = {};
    if (outer) for (i = 0; i < outer.bodies.length; i++) outerLon[outer.bodies[i].id] = outer.bodies[i].lon;
    for (i = 0; i < lines.length; i++) {
      var ln = lines[i], la1 = dbl ? outerLon[ln.a] : inner[ln.a], lb1 = inner[ln.b];
      if (la1 == null || lb1 == null) continue;
      p = pt(CX, CY, RASP, la1, rot); q = pt(CX, CY, RASP, lb1, rot);
      s.push('<line class="aw-asp aw-asp-' + ln.type + '" x1="' + r2(p[0]) + '" y1="' + r2(p[1]) + '" x2="' + r2(q[0]) + '" y2="' + r2(q[1]) + '"/>');
    }
    // 天体の記号
    function ring(list, radius, cls) {
      var lons = [], j;
      for (j = 0; j < list.length; j++) lons.push(list[j].lon);
      var disp = spread(lons, 8.5);
      for (j = 0; j < list.length; j++) {
        var a1 = pt(CX, CY, RZ1, list[j].lon, rot), a2 = pt(CX, CY, RZ1 - 5, list[j].lon, rot);
        s.push('<line class="aw-tick" x1="' + r2(a1[0]) + '" y1="' + r2(a1[1]) + '" x2="' + r2(a2[0]) + '" y2="' + r2(a2[1]) + '"/>');
        var g = pt(CX, CY, radius, disp[j], rot);
        s.push(glyphGroup(list[j].id, g[0], g[1], 0.58, cls));
        if (list[j].retro) {
          var rr = pt(CX, CY, radius + 11, disp[j], rot);
          s.push('<text class="aw-retro-mark" x="' + r2(rr[0]) + '" y="' + r2(rr[1]) + '" dy="0.35em">' + esc(t('astrology.lab.wheelRetro')) + '</text>');
        }
      }
    }
    if (c) {
      var list = c.bodies.slice();
      list.push({ id: 'node', lon: c.node.lon, retro: false });
      ring(list, RP_IN, 'aw-gl-in');
    }
    if (outer) ring(outer.bodies, c ? RP_OUT : RP_IN, c ? 'aw-gl-out' : 'aw-gl-in');
    s.push('</svg>');
    var cap = [];
    if (dbl) cap.push(esc(t('astrology.lab.wheelInner')) + ' / ' + esc(t(outer.kind === 'partner' ? 'astrology.lab.wheelOuterPartner' : 'astrology.lab.wheelOuterSky')));
    if (c && !c.hasHouses) cap.push(esc(t('astrology.lab.wheelNoTime')));
    if (d.moon && d.sky) cap.push(esc(t('astrology.lab.moonPhaseLead')) + ': ' + esc(t('astrology.lab.phase_' + d.moon.index)));
    return '<div class="aw-wheelbox">' + s.join('') + (cap.length ? '<p class="aw-cap">' + cap.join('<br>') + '</p>' : '') + '</div>';
  }

  /* ---------- 星の位置の表 ---------- */
  function row(id, sign, deg, house, retro, ctx, nameKey) {
    var t = ctx.t, esc = ctx.esc;
    var glyph = id === 'asc' || id === 'mc' ? '' : '<svg class="aw-gl-svg" viewBox="-11 -11 22 22" aria-hidden="true" focusable="false">' + '<g class="aw-gl aw-gl-tab">' + GLYPH[id] + '</g></svg>';
    /* タイ語(0.17.0): 天体の名前と星座の名前は途中で折らない(.aw-nm)。列の見出しに「ราศี」(星座)があるので、表の中の星座名では頭の「ราศี」を省く */
    var sg = String(t('astrology.lab.sign_' + SIGNS[sign])).replace(/^ราศี/, '');
    var nm = esc(t(nameKey)).split(' ').join('</span> <span class="aw-nm">');
    return '<tr><td><span class="aw-nm"><span class="aw-glyph">' + glyph + '</span>' + nm + '</span>' + (retro ? ' <span class="aw-retro">' + esc(t('astrology.lab.retro')) + '</span>' : '') + '</td>' +
      '<td><span class="aw-nm"><span class="aw-glyph">' + signSvg(sign) + '</span>' + esc(sg) + '</span></td>' +
      '<td class="aw-num">' + degText(deg) + '</td>' +
      (house === undefined ? '' : '<td class="aw-num">' + (house ? esc(t('astrology.lab.houseN', { n: house })) : '') + '</td>') + '</tr>';
  }
  function table(title, bodies, extra, withHouse, ctx) {
    var t = ctx.t, esc = ctx.esc, i, rows = [];
    for (i = 0; i < bodies.length; i++) rows.push(row(bodies[i].id, bodies[i].sign, bodies[i].deg, withHouse ? bodies[i].house : undefined, bodies[i].retro, ctx, 'astrology.lab.body_' + bodies[i].id));
    for (i = 0; i < extra.length; i++) rows.push(row(extra[i].id, extra[i].sign, extra[i].deg, withHouse ? extra[i].house : undefined, false, ctx, extra[i].id === 'node' ? 'astrology.lab.body_node' : 'astrology.lab.point_' + extra[i].id));
    return '<div class="aw-tablebox"><h3 class="aw-tabletitle">' + esc(title) + '</h3><table class="aw-table"><thead><tr><th>' + esc(t('astrology.lab.col_body')) + '</th><th>' + esc(t('astrology.lab.col_sign')) +
      '</th><th>' + esc(t('astrology.lab.col_deg')) + '</th>' + (withHouse ? '<th>' + esc(t('astrology.lab.col_house')) + '</th>' : '') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  /* MC のハウス。プラシーダスは第10ハウスの端。ホールサインは星座で数える(高い緯度では第8〜11ハウスなどになる)。
     部品が mc.house を持っていればそれを使う(前の版の履歴の結果には無いので、そのときは計算し直す) */
  function mcHouse(c) {
    if (c.mc.house) return c.mc.house;
    return c.houseSystem === 'whole' ? ((c.mc.sign - c.asc.sign + 12) % 12) + 1 : 10;
  }
  function chartTable(title, c, ctx) {
    var extra = [{ id: 'node', sign: c.node.sign, deg: c.node.deg, house: c.node.house }];
    if (c.hasHouses) { extra.push({ id: 'asc', sign: c.asc.sign, deg: c.asc.deg, house: 1 }); extra.push({ id: 'mc', sign: c.mc.sign, deg: c.mc.deg, house: mcHouse(c) }); }
    return table(title, c.bodies, extra, c.hasHouses, ctx);
  }
  function positions(result, ctx) {
    var d = result.data, t = ctx.t, out = '';
    if (d.chart2) {
      return chartTable(t('astrology.lab.tableNatal'), d.chart, ctx) + chartTable(t('astrology.lab.tablePartner'), d.chart2, ctx);
    }
    if (d.sky) out = table(t('astrology.lab.tableSky', { d: d.sky.date }), d.sky.bodies, [], false, ctx);
    else if (d.chart) out = chartTable(t('astrology.lab.tableNatal'), d.chart, ctx);
    return out;
  }

  /* ---------- 年表(10年と一生涯) ---------- */
  function yearLabel(ms, tz, ctx) {
    if (ctx.I && ctx.I.formatDate) { try { return ctx.I.formatDate(ms, { year: 'numeric' }, tz); } catch (e) { /* 次へ */ } }
    return String(new Date(ms).getUTCFullYear());
  }
  function timeline(result, ctx) {
    var sc = result.score, d = result.data, t = ctx.t, esc = ctx.esc;
    if (!sc || !sc.series || !sc.series.length) return '';
    var ser = sc.series, n = ser.length, W = 320, H = 130, X0 = 6, X1 = 314, YB = 104, YT = 14, i;
    var bw = (X1 - X0) / n, s = [];
    var tz = result.period ? result.period.tz : 'UTC';
    var marks = {}, ms = d.milestones || [];
    for (i = 0; i < ms.length; i++) {
      for (var j = 0; j < n; j++) if (ms[i].ms >= ser[j].start && ms[i].ms < ser[j].end) { marks[j] = true; break; }
    }
    s.push('<svg class="aw-timeline" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('astrology.lab.tlAlt')) + '">');
    s.push('<line class="aw-axis" x1="' + X0 + '" y1="' + YB + '" x2="' + X1 + '" y2="' + YB + '"/>');
    var mid = YB - (YB - YT) / 2;
    s.push('<line class="aw-axis aw-axis-mid" x1="' + X0 + '" y1="' + r2(mid) + '" x2="' + X1 + '" y2="' + r2(mid) + '"/>');
    var tickEvery = n <= 12 ? 1 : (n <= 40 ? 5 : 10);
    for (i = 0; i < n; i++) {
      var h = Math.max(1, (ser[i].total / 100) * (YB - YT)), x = X0 + i * bw;
      s.push('<rect class="aw-bar" x="' + r2(x + bw * 0.12) + '" y="' + r2(YB - h) + '" width="' + r2(bw * 0.76) + '" height="' + r2(h) + '"/>');
      if (marks[i]) s.push('<circle class="aw-mark" cx="' + r2(x + bw / 2) + '" cy="' + r2(YB - h - 5) + '" r="2.6"/>');
      if (i % tickEvery === 0) {
        var mm = Math.round((ser[i].start + ser[i].end) / 2);
        s.push('<text class="aw-tick-label" x="' + r2(x + bw / 2) + '" y="' + (YB + 12) + '">' + esc(yearLabel(mm, tz, ctx)) + '</text>');
      }
    }
    s.push('</svg>');
    var list = [];
    for (i = 0; i < ms.length; i++) {
      var tx = esc(t('astrology.lab.ms_' + ms[i].name)) + ' ' + esc(t('astrology.lab.tlAge', { n: ms[i].age })) + ' (' + esc(yearLabel(ms[i].ms, tz, ctx)) + ')';
      list.push('<li>' + tx + '</li>');
    }
    return '<div class="aw-timebox"><h3 class="aw-tabletitle">' + esc(t('astrology.lab.tlTitle')) + '</h3>' + s.join('') +
      (list.length ? '<h3 class="aw-tabletitle">' + esc(t('astrology.lab.tlMilestones')) + '</h3><ul class="aw-list">' + list.join('') + '</ul>' : '') + '</div>';
  }

  /* 入り口。vis は結果の blocks の vis の名前 */
  function html(vis, result, ctx) {
    if (!result || !result.data) return '';
    if (vis === 'wheel') return wheel(result, ctx);
    if (vis === 'positions') return positions(result, ctx);
    if (vis === 'timeline') return timeline(result, ctx);
    return '';
  }

  /* 天体の記号を1つ(本文の段落の頭の印に使う。0.5.3) */
  function glyph(id) { return GLYPH[id] ? '<svg class="aw-gl-svg" viewBox="-11 -11 22 22" aria-hidden="true" focusable="false"><g class="aw-gl aw-gl-tab">' + GLYPH[id] + '</g></svg>' : ''; }
  return { html: html, spread: spread, glyph: glyph };
});
