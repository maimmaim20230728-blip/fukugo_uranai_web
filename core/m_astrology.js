/* そよぎ式・複合占い 西洋占星術の部品(FukugoM.astrology)
   ・docs/stage1_spec.md の「占いの部品の入り口」と docs/stage1_methods.md 1章に合わせる。画面には触らない。
   ・占い方: natal(生まれの図)・transit(今の星の動きと生まれの図)・lunation(期間の新月と満月)・synastry(二人の図の重ね合わせ)。
   ・天体の位置は FukugoAstro(太陽 VSOP87D、月と惑星 Astronomy Engine)。月の交点は Meeus『Astronomical Algorithms』22章の平均昇交点の式。
   ・ハウスはプラシーダス(半弧を3等分する定義。RAMC に半弧の 1/3・2/3 を足した赤経の点を、その赤緯の半弧で解くくり返し)を標準に、
     ホールサインも選べる。緯度が高くてカスプが求まらないときはホールサインに切り替えて、文で知らせる。
   ・点数に使う「しるし」は transit と lunation だけ(timeLuck=true)。生まれの図と相性には付けない。
   ・同じ入力なら同じ結果。乱数は使わない。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./astro.js'), require('./period.js'), require('./reading.js'), require('./profile.js'));
  } else {
    root.FukugoM = root.FukugoM || {};
    root.FukugoM.astrology = factory(root.FukugoAstro, root.FukugoPeriod, root.FukugoReading, root.FukugoProfile);
  }
})(this, function (Astro, Period, Reading, Profile) {
  'use strict';
  var PART = 'astrology.';
  var DAY = 86400000, HOUR = 3600000, RAD = Math.PI / 180;

  var BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  var ENGINE_NAME = { sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto' };
  var SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
  var ELEMS = ['fire', 'earth', 'air', 'water'];            // 星座 i の元素 = ELEMS[i % 4]
  var QUALS = ['cardinal', 'fixed', 'mutable'];            // 星座 i の区分 = QUALS[i % 3]
  var ASPECTS = ['conj', 'opp', 'trine', 'square', 'sextile'];
  var ANGLES = { conj: [0], opp: [180], trine: [120, -120], square: [90, -90], sextile: [60, -60] };
  /* 許容の幅(度)。表で持ち、あとで直せる。太陽か月が入るときは LUMI_PLUS を足す */
  var ORBS = { conj: 8, opp: 8, trine: 7, square: 7, sextile: 5 };
  var LUMI_PLUS = 1;
  var SYN_BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
  var MILESTONES = ['jupiterReturn', 'saturnSquare', 'saturnOpposition', 'saturnReturn', 'uranusSquare', 'uranusOpposition', 'uranusReturn', 'neptuneSquare', 'neptuneOpposition', 'nodeReturn'];
  var RETRO_BODIES = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
  var THEMES = Reading.THEMES;

  /* ---------- 表(あとで直せるように、数字は表で持つ) ---------- */
  /* 生まれの図の天体の重み(ひとことと要点で、上から選ぶときの大事さ) */
  var PLANET_W = { sun: 0.9, moon: 0.9, mercury: 0.6, venus: 0.65, mars: 0.6, jupiter: 0.5, saturn: 0.5, uranus: 0.35, neptune: 0.35, pluto: 0.35 };
  /* 生まれの図の文のテーマ */
  var NATAL_TH = { sun: 'general', moon: 'general', mercury: 'people', venus: 'love', mars: 'work', jupiter: 'general', saturn: 'work', uranus: 'general', neptune: 'general', pluto: 'general' };
  /* 動いている天体の文のテーマ */
  var TR_TH = { sun: 'general', moon: 'health', mercury: 'people', venus: 'love', mars: 'work', jupiter: 'money', saturn: 'work', uranus: 'general', neptune: 'general', pluto: 'general' };
  /* ハウスのテーマ */
  var HOUSE_TH = ['', 'general', 'money', 'people', 'general', 'love', 'health', 'love', 'money', 'general', 'work', 'people', 'health'];
  /* 動いている天体が、しるしに足すテーマ(設計書 5-3 の案) */
  var THEME_W = {
    sun: { general: 0.6, health: 0.4 }, moon: { general: 0.5, health: 0.3, love: 0.1, people: 0.1 }, mercury: { people: 0.6, work: 0.4 },
    venus: { love: 0.6, money: 0.4 }, mars: { work: 1 }, jupiter: { general: 0.5, money: 0.3, love: 0.1, people: 0.1 }, saturn: { work: 0.7, health: 0.15, people: 0.15 },
    uranus: { general: 0.7, people: 0.15, love: 0.15 }, neptune: { general: 0.7, love: 0.15, health: 0.15 }, pluto: { general: 0.7, people: 0.15, money: 0.15 }
  };
  /* 近づかれる側の生まれの点が足すテーマ(動く天体のテーマと 7:3 で混ぜる)。月だけの半日や、外の星だけの10年でも、棒が全部50で動かないことが無いように */
  var POINT_TW = {
    sun: { general: 1 }, moon: { health: 0.5, general: 0.5 }, mercury: { people: 0.6, work: 0.4 }, venus: { love: 0.6, money: 0.4 }, mars: { work: 0.7, love: 0.3 },
    jupiter: { money: 0.5, general: 0.5 }, saturn: { work: 0.6, health: 0.4 }, uranus: { general: 1 }, neptune: { general: 1 }, pluto: { general: 1 },
    asc: { people: 0.6, health: 0.4 }, mc: { work: 1 }
  };
  var MIX_MOVER = 0.7;
  function twOf(mover, point) {
    var out = {}, th, a = THEME_W[mover], b = POINT_TW[point];
    for (th in a) if (a.hasOwnProperty(th)) out[th] = (out[th] || 0) + a[th] * MIX_MOVER;
    if (b) for (th in b) if (b.hasOwnProperty(th)) out[th] = (out[th] || 0) + b[th] * (1 - MIX_MOVER);
    return out;
  }
  var MOVER_W = { sun: 0.5, moon: 0.35, mercury: 0.45, venus: 0.6, mars: 0.6, jupiter: 0.8, saturn: 0.9, uranus: 0.8, neptune: 0.7, pluto: 0.8 };
  var POINT_W = { sun: 1, moon: 1, asc: 1, mc: 1, mercury: 0.8, venus: 0.8, mars: 0.8, jupiter: 0.7, saturn: 0.7, uranus: 0.5, neptune: 0.5, pluto: 0.5 };
  /* 動いている天体が生まれの点に近づいたと数える幅(度)。ぴったりで1、この幅で0 */
  var WINDOW = { moon: 4, sun: 3, mercury: 3, venus: 3, mars: 3, jupiter: 3, saturn: 3, uranus: 2, neptune: 2, pluto: 2 };
  /* 位置をはかる間隔の上限 */
  var MAX_STEP = { moon: HOUR, sun: 12 * HOUR, mercury: 6 * HOUR, venus: 12 * HOUR, mars: DAY, jupiter: 3 * DAY, saturn: 6 * DAY, uranus: 15 * DAY, neptune: 30 * DAY, pluto: 30 * DAY };
  /* アスペクトの向き(三分・六分 +、矩・衝 −、合は天体で決める) */
  var ASPECT_SIGN = { trine: 1, sextile: 0.5, square: -1, opp: -1.1 };
  var CONJ_SIGN = { sun: 0.2, moon: 0.1, mercury: 0.1, venus: 0.6, mars: -0.7, jupiter: 0.6, saturn: -0.8, uranus: 0, neptune: 0, pluto: 0 };
  var FLOW_OF = { sun: 'advance', moon: 'settle', mercury: 'connect', venus: 'connect', mars: 'advance', jupiter: 'expand', saturn: 'settle', uranus: 'change', neptune: 'pause', pluto: 'change' };
  var K_SOFT = 10;       // しるしの強さの目盛り(2*tanh(K*x/2))
  /* 期間の大きさごとの決まり */
  var SCALE_CFG = {
    halfday: { movers: ['moon'], closeOrb: 1, cap: 8, retro: false, lunar: true, moonsign: true, milestones: false },
    day: { movers: BODIES, closeOrb: 1, cap: 10, retro: false, lunar: true, moonsign: true, milestones: false },
    days: { movers: ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'], closeOrb: 1, cap: 20, retro: true, lunar: true, moonsign: false, milestones: false },
    months: { movers: ['sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'], closeOrb: 0.5, cap: 24, retro: true, lunar: true, moonsign: false, milestones: false },
    decade: { movers: ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'], closeOrb: 0, cap: 30, retro: false, lunar: false, moonsign: false, milestones: true },
    life: { movers: ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'], closeOrb: 0, cap: 0, retro: false, lunar: false, moonsign: false, milestones: true }
  };
  var LUNATION_CAP = 56;   // 800日の中の新月と満月は最大 55 回(2年あまり=767日までは全部数える)

  /* ---------- 小さな道具 ---------- */
  function norm(x) { x = x % 360; return x < 0 ? x + 360 : x; }
  function angDiff(a, b) { var d = (a - b) % 360; if (d > 180) d -= 360; else if (d < -180) d += 360; return d; }
  function signOf(lon) { return Math.floor(norm(lon) / 30) % 12; }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function tanh(x) { var e = Math.exp(2 * x); return (e - 1) / (e + 1); }
  function soft(raw) { return 2 * tanh(K_SOFT * raw / 2); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(ms, tz) { var p = Period.parts(ms, tz); return p.y + '-' + pad2(p.m) + '-' + pad2(p.d); }
  function idx(list, v) { for (var i = 0; i < list.length; i++) if (list[i] === v) return i; return -1; }
  function copy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }

  /* 月の平均昇交点(ドラゴンヘッド)の黄経(度)。Meeus 22章。jde は力学時のユリウス日 */
  function meanNodeJde(jde) {
    var T = (jde - 2451545) / 36525;
    return norm(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441 - T * T * T * T / 60616000);
  }
  /* UTC のミリ秒から(ΔT は見ない。交点は1日に0.05度しか動かないので、70秒で0.00004度) */
  function meanNode(ms) { return meanNodeJde(ms / DAY + 2440587.5); }

  /* ---------- プラシーダス ---------- */
  /* ecliptic 上の点(黄緯0)の赤経 alpha(度)から黄経(度) */
  function lonFromRA(alpha, eps) {
    var a = alpha * RAD;
    return norm(Math.atan2(Math.sin(a), Math.cos(a) * Math.cos(eps * RAD)) / RAD);
  }
  /* 黄経から赤緯(度) */
  function decOfLon(lon, eps) { return Math.asin(Math.sin(eps * RAD) * Math.sin(lon * RAD)) / RAD; }
  /* ASC(上昇点)は東の地平線の点。FukugoAstro.ascMc の式は、北緯・南緯 66.56 度より高い場所で、西の地平線の点を返すことがある。
     ASC の点の時角(RAMC - 赤経)が 0〜180 度(西側)なら、反対側の点(+180度)が東の地平線なので、そちらを ASC にする */
  function eastAsc(am) {
    var a = am.asc * RAD, e = am.eps * RAD;
    var ra = Math.atan2(Math.sin(a) * Math.cos(e), Math.cos(a)) / RAD;
    var h = norm(am.ramc - ra);
    return (h > 0 && h < 180) ? norm(am.asc + 180) : am.asc;
  }

  /* 1つのカスプを解く。diurnal=true は昼の弧(11・12ハウス)、false は夜の弧(2・3ハウス)。f は半弧の何分のいくつか。
     昼の弧: 赤経 = RAMC + f·DSA。夜の弧: 赤経 = RAMC + 180 − f·NSA(NSA = 180 − DSA)。DSA = acos(−tanφ·tanδ)(その点の赤緯 δ の半弧)。
     解けない(周極になる)ときは null */
  function solveCusp(ramc, eps, lat, diurnal, f) {
    var tanPhi = Math.tan(lat * RAD);
    var alpha = ramc + (diurnal ? f * 90 : 180 - f * 90);
    for (var i = 0; i < 400; i++) {
      var lam = lonFromRA(alpha, eps);
      var dec = decOfLon(lam, eps);
      var x = -tanPhi * Math.tan(dec * RAD);
      if (!(x > -1 && x < 1)) return null;
      var dsa = Math.acos(x) / RAD;
      var next = diurnal ? ramc + f * dsa : ramc + 180 - f * (180 - dsa);
      if (Math.abs(next - alpha) < 1e-10) { alpha = next; return lonFromRA(alpha, eps); }
      alpha = next;
    }
    return null;
  }
  /* プラシーダスの12のカスプ(度)。[1ハウス, … , 12ハウス]。求まらないときは null。
     asc と mc は FukugoAstro.ascMc の値 */
  function placidusCusps(ramc, eps, lat, asc, mc) {
    var c11 = solveCusp(ramc, eps, lat, true, 1 / 3), c12 = solveCusp(ramc, eps, lat, true, 2 / 3);
    var c2 = solveCusp(ramc, eps, lat, false, 2 / 3), c3 = solveCusp(ramc, eps, lat, false, 1 / 3);
    if (c11 === null || c12 === null || c2 === null || c3 === null) return null;
    var c = [asc, c2, c3, norm(mc + 180), norm(c11 + 180), norm(c12 + 180), norm(asc + 180), norm(c2 + 180), norm(c3 + 180), mc, c11, c12];
    // 並びの確かめ: 次のカスプまでが 0〜180 度(小さすぎ・大きすぎは求め直しの失敗)
    for (var i = 0; i < 12; i++) {
      var span = norm(c[(i + 1) % 12] - c[i]);
      if (!(span > 0.01 && span < 179.99)) return null;
    }
    return c;
  }
  function wholeCusps(asc) {
    var s = signOf(asc), c = [];
    for (var i = 0; i < 12; i++) c.push(((s + i) % 12) * 30);
    return c;
  }
  /* 黄経 lon が入っているハウス(1〜12) */
  function houseOf(lon, cusps) {
    for (var i = 0; i < 12; i++) {
      var span = norm(cusps[(i + 1) % 12] - cusps[i]);
      if (norm(lon - cusps[i]) < span) return i + 1;
    }
    return 12;
  }

  /* ---------- 文のキーの情報(テーマ・向き・長さの種類) ---------- */
  function toneOf(sg) { return clamp(Math.round(sg * 2), -2, 2); }
  function aspTheme(a, b) { return (a === 'sun' || a === 'moon') ? NATAL_TH[b] : NATAL_TH[a]; }
  function synTheme(a, b) {
    var s = [a, b];
    if (s.indexOf('venus') >= 0 || s.indexOf('mars') >= 0) return 'love';
    if (s.indexOf('mercury') >= 0 || s.indexOf('jupiter') >= 0 || s.indexOf('saturn') >= 0) return 'people';
    return 'general';
  }
  /* キー(部分の中の名前)→ { th, tone, len }。len は書く係に分けるときの長さの種類('long' 段落・'short' 短め) */
  function keyInfo(k) {
    var p = k.split('.'), f = p[0];
    if (f === 'planet') return { th: NATAL_TH[p[1]], tone: null, len: 'long' };
    if (f === 'house') return { th: HOUSE_TH[+p[2]], tone: null, len: 'long' };
    if (f === 'aspect') return { th: aspTheme(p[1], p[2]), tone: null, len: 'long' };   // 生まれの図の角度に、よい悪いの向きは付けない(人の生まれにはよい悪いが無い)
    if (f === 'asc') return { th: 'people', tone: null, len: 'long' };
    if (f === 'mc') return { th: 'work', tone: null, len: 'long' };
    if (f === 'node') return { th: 'general', tone: null, len: 'long' };
    if (f === 'balance') return { th: 'general', tone: null, len: 'long' };
    if (f === 'tr') return { th: TR_TH[p[1]], tone: toneOf(p[3] === 'conj' ? CONJ_SIGN[p[1]] : ASPECT_SIGN[p[3]]), len: 'short' };
    if (f === 'retro') return { th: TR_TH[p[1]], tone: -1, len: 'short' };
    if (f === 'moonsign') return { th: 'general', tone: null, len: 'short' };
    if (f === 'newmoon') return { th: 'general', tone: 1, len: 'short' };
    if (f === 'fullmoon') return { th: 'general', tone: 0, len: 'short' };
    if (f === 'lunhouse') return { th: HOUSE_TH[+p[1]], tone: null, len: 'short' };
    if (f === 'syn') return { th: synTheme(p[1], p[2]), tone: null, len: 'short' };   // 二人の相性にも向きは付けない(人によい悪いを付けない)
    if (f === 'synelem') return { th: 'people', tone: null, len: 'short' };
    if (f === 'milestone') return { th: 'general', tone: null, len: 'long' };
    if (f === 'note') return { th: null, tone: null, len: 'short' };
    throw new Error('astrology: 知らないキー ' + k);
  }
  /* 部品が出しうる文のキーの全部(部分の中の名前)。i18n_src/keys/astrology.json の元 */
  function allKeys() {
    var out = [], i, j, t, a, b;
    for (i = 0; i < BODIES.length; i++) for (j = 0; j < 12; j++) out.push('planet.' + BODIES[i] + '.' + SIGNS[j]);
    for (i = 0; i < BODIES.length; i++) for (j = 1; j <= 12; j++) out.push('house.' + BODIES[i] + '.' + j);
    for (i = 0; i < BODIES.length; i++) for (j = i + 1; j < BODIES.length; j++) for (t = 0; t < 5; t++) out.push('aspect.' + BODIES[i] + '.' + BODIES[j] + '.' + ASPECTS[t]);
    for (j = 0; j < 12; j++) out.push('asc.' + SIGNS[j]);
    for (j = 0; j < 12; j++) out.push('mc.' + SIGNS[j]);
    for (j = 0; j < 12; j++) out.push('node.' + SIGNS[j]);
    for (i = 0; i < 4; i++) { out.push('balance.elem.' + ELEMS[i] + '.many'); out.push('balance.elem.' + ELEMS[i] + '.few'); }
    for (i = 0; i < 3; i++) { out.push('balance.mode.' + QUALS[i] + '.many'); out.push('balance.mode.' + QUALS[i] + '.few'); }
    for (i = 0; i < BODIES.length; i++) for (j = 0; j < 12; j++) for (t = 0; t < 5; t++) out.push('tr.' + BODIES[i] + '.' + (j < 10 ? BODIES[j] : (j === 10 ? 'asc' : 'mc')) + '.' + ASPECTS[t]);
    for (i = 0; i < RETRO_BODIES.length; i++) out.push('retro.' + RETRO_BODIES[i]);
    for (j = 0; j < 12; j++) out.push('moonsign.' + SIGNS[j]);
    for (j = 0; j < 12; j++) out.push('newmoon.' + SIGNS[j]);
    for (j = 0; j < 12; j++) out.push('fullmoon.' + SIGNS[j]);
    for (j = 1; j <= 12; j++) out.push('lunhouse.' + j);
    for (i = 0; i < SYN_BODIES.length; i++) for (j = i; j < SYN_BODIES.length; j++) for (t = 0; t < 5; t++) out.push('syn.' + SYN_BODIES[i] + '.' + SYN_BODIES[j] + '.' + ASPECTS[t]);
    for (a = 0; a < 4; a++) for (b = a; b < 4; b++) out.push('synelem.' + ELEMS[a] + '.' + ELEMS[b]);
    for (i = 0; i < MILESTONES.length; i++) out.push('milestone.' + MILESTONES[i]);
    out.push('note.notime', 'note.wholesign', 'note.moonchange', 'note.lunationcut');
    return out.map(function (k) { var inf = keyInfo(k); return { k: k, th: inf.th, tone: inf.tone, len: inf.len }; });
  }

  /* 文(段落)を作る。k は部分の中の名前 */
  function P(k, w, v) { var inf = keyInfo(k); return Reading.para(PART + k, w, inf.th, inf.tone, v); }
  var LAB = function (name) { return PART + 'lab.' + name; };

  /* ---------- 生まれの図 ---------- */
  function elemCounts(bodies) {
    var e = { fire: 0, earth: 0, air: 0, water: 0 }, q = { cardinal: 0, fixed: 0, mutable: 0 };
    for (var i = 0; i < bodies.length; i++) { e[ELEMS[bodies[i].sign % 4]]++; q[QUALS[bodies[i].sign % 3]]++; }
    return { elem: e, qual: q };
  }

  /* プロフィールから生まれの図を作る。houseSystem は 'placidus'(標準)か 'whole' */
  function chartOf(profile, houseSystem) {
    var b = profile.birth, ms = Profile.birthMs(profile);
    var hasPlace = b.lat != null && b.lon != null;
    var c = { ms: ms, tz: b.tz, timeKnown: !!b.timeKnown, hasHouses: false, houseSystem: null, wholeFallback: false,
      lat: hasPlace ? +b.lat : null, lon: hasPlace ? +b.lon : null,
      bodies: [], node: null, asc: null, mc: null, cusps: null, counts: null, moonChange: false, moonSigns: null };
    var i, e;
    for (i = 0; i < BODIES.length; i++) {
      e = Astro.bodyEcliptic(ENGINE_NAME[BODIES[i]], ms);
      var retro = (BODIES[i] === 'sun' || BODIES[i] === 'moon') ? false : Astro.bodySpeed(ENGINE_NAME[BODIES[i]], ms) < 0;
      c.bodies.push({ id: BODIES[i], lon: e.lon, lat: e.lat, sign: signOf(e.lon), deg: norm(e.lon) % 30, house: null, retro: retro });
    }
    var nl = meanNode(ms);
    c.node = { id: 'node', lon: nl, sign: signOf(nl), deg: nl % 30, house: null, retro: true };
    c.counts = elemCounts(c.bodies);
    if (c.timeKnown && hasPlace) {
      var am = Astro.ascMc(ms, c.lat, c.lon);
      am.asc = eastAsc(am);
      c.asc = { id: 'asc', lon: am.asc, sign: signOf(am.asc), deg: am.asc % 30 };
      c.mc = { id: 'mc', lon: am.mc, sign: signOf(am.mc), deg: am.mc % 30 };
      var cusps = null;
      if (houseSystem !== 'whole') {
        cusps = placidusCusps(am.ramc, am.eps, c.lat, am.asc, am.mc);
        if (cusps) c.houseSystem = 'placidus'; else c.wholeFallback = true;
      }
      if (!cusps) { cusps = wholeCusps(am.asc); c.houseSystem = 'whole'; }
      c.cusps = cusps; c.hasHouses = true;
      for (i = 0; i < c.bodies.length; i++) c.bodies[i].house = houseOf(c.bodies[i].lon, cusps);
      c.node.house = houseOf(c.node.lon, cusps);
      c.asc.house = 1; c.mc.house = 10;
      if (c.houseSystem === 'whole') {   // ホールサインは星座の区切りで数える。MC は第8〜11ハウスなどになりうる(高い緯度)
        var s0 = c.asc.sign;
        for (i = 0; i < c.bodies.length; i++) c.bodies[i].house = ((c.bodies[i].sign - s0 + 12) % 12) + 1;
        c.node.house = ((c.node.sign - s0 + 12) % 12) + 1;
        c.mc.house = ((c.mc.sign - s0 + 12) % 12) + 1;
      } else {
        c.mc.house = houseOf(c.mc.lon, cusps);
      }
    } else if (!c.timeKnown) {
      // 時刻が分からない人: 正午で計算している。月の星座が日の中で変わる日は、そのことを知らせる
      var d0 = Period.at(+b.y, +b.m, +b.d, 0, 0, b.tz), d1 = Period.at(+b.y, +b.m, +b.d + 1, 0, 0, b.tz);
      var s1 = signOf(Astro.bodyEcliptic('Moon', d0).lon), s2 = signOf(Astro.bodyEcliptic('Moon', d1 - 1000).lon);
      c.moonSigns = [s1, s2];
      c.moonChange = s1 !== s2;
    }
    return c;
  }

  /* 2つの黄経のアスペクト。幅に入らなければ null。{ type, orb(ぴったりからの差・度), limit } */
  function aspectBetween(l1, l2, a, b) {
    var d = Math.abs(angDiff(l1, l2)), best = null;
    var lumi = (a === 'sun' || a === 'moon' || b === 'sun' || b === 'moon') ? LUMI_PLUS : 0;
    for (var t = 0; t < ASPECTS.length; t++) {
      var type = ASPECTS[t], target = Math.abs(ANGLES[type][0]);
      var orb = Math.abs(d - target), limit = ORBS[type] + lumi;
      if (orb <= limit && (!best || orb < best.orb)) best = { type: type, orb: orb, limit: limit };
    }
    return best;
  }
  /* 生まれの図の中のアスペクト(10天体どうし。A は B より前) */
  function natalAspects(chart) {
    var out = [], i, j;
    for (i = 0; i < chart.bodies.length; i++) for (j = i + 1; j < chart.bodies.length; j++) {
      if (!chart.timeKnown && (BODIES[i] === 'moon' || BODIES[j] === 'moon')) continue;   // 時刻が分からないと月は日の中で最大±6.5度動くので、月の角度は出さない
      var asp = aspectBetween(chart.bodies[i].lon, chart.bodies[j].lon, BODIES[i], BODIES[j]);
      if (asp) out.push({ a: BODIES[i], b: BODIES[j], type: asp.type, orb: asp.orb, limit: asp.limit });
    }
    return out;
  }
  function aspW(a, b, asp) { return clamp((PLANET_W[a] + PLANET_W[b]) / 2 * (1 - 0.5 * asp.orb / asp.limit), 0.05, 1); }

  /* 生まれの図の段落(core=true なら太陽・月・ASC だけの短い版) */
  function natalBlocks(c, core) {
    var blocks = [], i, p;
    if (core) {
      p = [P('planet.sun.' + SIGNS[c.bodies[0].sign], PLANET_W.sun), P('planet.moon.' + SIGNS[c.bodies[1].sign], PLANET_W.moon)];
      if (c.asc) p.push(P('asc.' + SIGNS[c.asc.sign], 0.85));
      blocks.push(Reading.block('core', LAB('blockCore'), p, null));
      return blocks;
    }
    p = [];
    for (i = 0; i < c.bodies.length; i++) p.push(P('planet.' + c.bodies[i].id + '.' + SIGNS[c.bodies[i].sign], PLANET_W[c.bodies[i].id]));
    p.push(P('node.' + SIGNS[c.node.sign], 0.4));
    blocks.push(Reading.block('planets', LAB('blockPlanets'), p, 'positions'));
    if (c.hasHouses) {
      blocks.push(Reading.block('angles', LAB('blockAngles'), [P('asc.' + SIGNS[c.asc.sign], 0.85), P('mc.' + SIGNS[c.mc.sign], 0.7)], null));
      p = [];
      for (i = 0; i < c.bodies.length; i++) p.push(P('house.' + c.bodies[i].id + '.' + c.bodies[i].house, PLANET_W[c.bodies[i].id] * 0.7));
      blocks.push(Reading.block('houses', LAB('blockHouses'), p, null));
    }
    var asp = natalAspects(c);
    p = [];
    for (i = 0; i < asp.length; i++) p.push(P('aspect.' + asp[i].a + '.' + asp[i].b + '.' + asp[i].type, aspW(asp[i].a, asp[i].b, asp[i])));
    p.sort(function (x, y) { return y.w - x.w; });
    if (p.length) blocks.push(Reading.block('aspects', LAB('blockAspects'), p, null));
    p = [];
    for (i = 0; i < 4; i++) {
      if (c.counts.elem[ELEMS[i]] >= 5) p.push(P('balance.elem.' + ELEMS[i] + '.many', 0.55));
      else if (c.counts.elem[ELEMS[i]] <= 1) p.push(P('balance.elem.' + ELEMS[i] + '.few', 0.45));
    }
    for (i = 0; i < 3; i++) {
      if (c.counts.qual[QUALS[i]] >= 5) p.push(P('balance.mode.' + QUALS[i] + '.many', 0.5));
      else if (c.counts.qual[QUALS[i]] <= 1) p.push(P('balance.mode.' + QUALS[i] + '.few', 0.4));
    }
    if (p.length) blocks.push(Reading.block('balance', LAB('blockBalance'), p, null));
    return blocks;
  }
  /* 知らせ(時刻が分からない・ホールサインに切り替えた・月の星座が変わる日) */
  function noteBlock(charts, extra) {
    var p = [], i, noTime = false, whole = false, moon = false;
    for (i = 0; i < charts.length; i++) {
      if (!charts[i]) continue;
      if (!charts[i].hasHouses) noTime = true;
      if (charts[i].wholeFallback) whole = true;
      if (charts[i].moonChange) moon = true;
    }
    if (noTime) p.push(P('note.notime', 0.2));
    if (whole) p.push(P('note.wholesign', 0.2));
    if (moon) p.push(P('note.moonchange', 0.2));
    if (extra) for (i = 0; i < extra.length; i++) p.push(P(extra[i], 0.2));
    return p.length ? Reading.block('notes', LAB('blockNotes'), p, null) : null;
  }

  /* ---------- 動いている天体と生まれの点(transit) ---------- */
  function sampleTimes(start, end, step) {
    var out = [], t;
    for (t = start; t < end; t += step) out.push(t);
    out.push(end);
    return out;
  }
  /* 割線で、ぴったりになる時刻を詰める。a と b は前後の時刻、ga と gb はそのときの差(度) */
  function refineCross(name, target, a, b, ga, gb) {
    var t = ga === gb ? a : a + (b - a) * ga / (ga - gb);
    var slope = (gb - ga) / (b - a);
    for (var i = 0; i < 3 && slope; i++) {
      var g = angDiff(Astro.bodyEcliptic(name, t).lon, target);
      t = t - g / slope;
      if (t < a) t = a; else if (t > b) t = b;
    }
    return Math.round(t);
  }

  /* 折り返し(逆行の止まり)のそばで、続けて2回ぴったりを通る分。位置をはかる間隔の中に2回交差があっても、前後の差の符号は同じなので、
     符号の変わり目だけを探していると見落とす。差(s 倍して正にそろえたもの)が一番小さくなる時刻を三分探索で見つけ、0 以下なら両側を二分法で詰める。
     t0〜t1 は、差の一番小さいはかり点の前後のはかり点。返すもの: ぴったりの時刻の並び(0〜2個) */
  function turnCrossings(name, target, t0, t1, s) {
    function h(t) { return s * angDiff(Astro.bodyEcliptic(name, t).lon, target); }
    var lo = t0, hi = t1, k, m1, m2;
    for (k = 0; k < 26; k++) {
      m1 = lo + (hi - lo) / 3; m2 = hi - (hi - lo) / 3;
      if (h(m1) < h(m2)) hi = m2; else lo = m1;
    }
    var tm = (lo + hi) / 2;
    if (!(h(tm) <= 0)) return [];
    var out = [], a, b, mid, sides = [[t0, tm], [tm, t1]];
    for (var q = 0; q < 2; q++) {
      a = sides[q][0]; b = sides[q][1];
      for (k = 0; k < 34 && b - a > 1; k++) {
        mid = (a + b) / 2;
        if ((h(mid) > 0) === (q === 0)) a = mid; else b = mid;
      }
      out.push(Math.round((a + b) / 2));
    }
    return out;
  }
  /* 折り返しの探索をするのは、はかり点の差がこの度より小さいとき。止まりのそばで、はかり点の差が折り返しの底から離れる量は、
     天王星(間隔15日)で 0.04 度ほど、海王星・冥王星(間隔30日)で 0.1 度ほど、木星・土星は 0.02 度ほど。その3倍ほどの余裕を取って 0.3 度 */
  var TURN_ORB = 0.3;

  /* points: [{id, lon}](生まれの点)。movers: 動いている天体の id の並び。
     返すもの: entries(動いている天体 × 生まれの点 × 種類 ごとに、期間の中での近づき方) */
  function transitEntries(points, period, movers) {
    var slices = period.slices, S = slices.length, entries = [];
    var span = period.end - period.start;
    for (var mi = 0; mi < movers.length; mi++) {
      var m = movers[mi], name = ENGINE_NAME[m], W = WINDOW[m];
      var times = sampleTimes(period.start, period.end, Math.min(MAX_STEP[m], Math.max(span, 1)));
      var n = times.length, lons = new Array(n), si = new Array(n), i, j = 0;
      for (i = 0; i < n; i++) {
        lons[i] = Astro.bodyEcliptic(name, times[i]).lon;
        while (j < S - 1 && times[i] >= slices[j].end) j++;
        si[i] = j;
      }
      for (var pi = 0; pi < points.length; pi++) {
        for (var ti = 0; ti < ASPECTS.length; ti++) {
          var type = ASPECTS[ti], offs = ANGLES[type];
          var ent = { mover: m, point: points[pi].id, type: type, minOrb: 999, closest: null, exacts: [], sc: zeros(S), scn: zeros(S) };
          for (var oi = 0; oi < offs.length; oi++) {
            var target = norm(points[pi].lon + offs[oi]), prev = 0, gs = new Array(n);
            for (i = 0; i < n; i++) gs[i] = angDiff(lons[i], target);
            for (i = 0; i < n; i++) {
              var g = gs[i], a = Math.abs(g), found = [], q;
              if (a < ent.minOrb) { ent.minOrb = a; ent.closest = times[i]; }
              if (a < W) ent.sc[si[i]] += 1 - a / W;     // こまの中の近づき方は平均(時間でならす)
              ent.scn[si[i]]++;
              if (i > 0 && ((prev < 0 && g >= 0) || (prev > 0 && g <= 0)) && Math.abs(g - prev) < 90) {
                found.push(refineCross(name, target, times[i - 1], times[i], prev, g));
              } else if (i > 0 && i < n - 1 && a < TURN_ORB && g * gs[i - 1] > 0 && g * gs[i + 1] > 0 &&
                  a <= Math.abs(gs[i - 1]) && a <= Math.abs(gs[i + 1]) && Math.abs(gs[i - 1] - g) < 90 && Math.abs(gs[i + 1] - g) < 90) {
                found = turnCrossings(name, target, times[i - 1], times[i + 1], g > 0 ? 1 : -1);
              }
              for (var fi = 0; fi < found.length; fi++) {
                var dup = false;
                for (q = 0; q < ent.exacts.length; q++) if (Math.abs(ent.exacts[q] - found[fi]) < HOUR) dup = true;
                if (!dup) ent.exacts.push(found[fi]);
              }
              prev = g;
            }
          }
          if (ent.exacts.length) { ent.exacts.sort(function (x, y) { return x - y; }); ent.minOrb = 0; ent.closest = ent.exacts[0]; }
          if (ent.minOrb < W) {
            // こまごとの平均に直す。位置を測る点は offs の数だけ重ねて数えているので、同じ回数で割る
            for (var sj = 0; sj < S; sj++) ent.sc[sj] = ent.scn[sj] ? ent.sc[sj] / (ent.scn[sj] / offs.length) : 0;
            delete ent.scn;
            entries.push(ent);
          }
        }
      }
    }
    return entries;
  }
  function entryWeight(e) {
    var W = WINDOW[e.mover];
    return clamp(MOVER_W[e.mover] * POINT_W[e.point] * (1 - 0.5 * e.minOrb / W) * 1.3, 0.05, 1);
  }
  function entrySign(e) { return e.type === 'conj' ? CONJ_SIGN[e.mover] : ASPECT_SIGN[e.type]; }

  /* こまごとのテーマの強さと流れ(entries から)。slices: period.slices */
  function slicesFromEntries(entries, slices) {
    var S = slices.length, out = [], j, k, th;
    for (j = 0; j < S; j++) {
      var raw = Reading.emptyThemes(), best = 0, bestFlow = null;
      for (k = 0; k < entries.length; k++) {
        var e = entries[k], c = e.sc[j];
        if (!(c > 0)) continue;
        var sg = entrySign(e), base = sg * c * MOVER_W[e.mover] * POINT_W[e.point];
        var tw = twOf(e.mover, e.point);
        for (th in tw) if (tw.hasOwnProperty(th)) raw[th] += base * tw[th];
        if (Math.abs(base) > best) {
          best = Math.abs(base);
          bestFlow = (base < 0 && (FLOW_OF[e.mover] === 'advance' || FLOW_OF[e.mover] === 'expand' || FLOW_OF[e.mover] === 'connect')) ? 'pause' : FLOW_OF[e.mover];
        }
      }
      var themes = {};
      for (k = 0; k < THEMES.length; k++) themes[THEMES[k]] = Math.round(soft(raw[THEMES[k]]) * 1000) / 1000;
      out.push({ start: slices[j].start, end: slices[j].end, themes: themes, flow: bestFlow });
    }
    return out;
  }
  function flowOfSlices(sl) {
    var sum = {}, k, best = null, bv = 0;
    for (var j = 0; j < sl.length; j++) {
      if (!sl[j].flow) continue;
      var mag = 0;
      for (k = 0; k < THEMES.length; k++) mag += Math.abs(sl[j].themes[THEMES[k]]);
      sum[sl[j].flow] = (sum[sl[j].flow] || 0) + mag + 0.001;
    }
    for (k in sum) if (sum.hasOwnProperty(k) && sum[k] > bv) { bv = sum[k]; best = k; }
    return best;
  }
  function avgThemes(sl) { return Reading.averageThemes(sl.map(function (x) { return x.themes; })); }
  /* 新月か満月のあるこまだけ(期間の点数用)。無いこまの0で平均を薄めると、新月や満月がいつも「ふだんどおり」に寄るため */
  function evSlices(sl, raw) {
    var out = [];
    for (var i = 0; i < sl.length; i++) if (raw[i].flow) out.push(sl[i]);
    return out.length ? out : sl;
  }
  /* 新月と満月が語ったテーマ(どれかの新月か満月で、角度の寄与が0でないテーマ)。点数と棒はこのテーマだけで出す。
     何も語らなかったテーマを0のまま棒にすると、何も言っていないのに「ふだんどおり」と読めてしまうため。
     1つも無ければ null(そのときは点数も棒も付けない。新月も満月も無いときと同じ扱い) */
  function spokenThemes(sl) {
    var out = [], k, j;
    for (k = 0; k < THEMES.length; k++) {
      for (j = 0; j < sl.length; j++) if (sl[j].flow && Math.abs(sl[j].themes[THEMES[k]]) > 1e-9) { out.push(THEMES[k]); break; }
    }
    return out.length ? out : null;
  }

  /* 逆行の調べ。期間の中の逆行を、[{ from, to, already }] で全部返す。
     from = 逆行に入る日時(期間の初めにすでに逆行中なら期間の初め。already=true)、to = 順行に戻る日時(期間の終わりまで続くなら null)。
     向きは FukugoAstro.bodySpeed の符号(生まれの図の R の印と同じ)。向きが変わる日時は、1時間まで二分法で詰める */
  function retroSpans(id, period) {
    var name = ENGINE_NAME[id], step = (id === 'mercury' || id === 'venus' || id === 'mars') ? 2 * DAY : 5 * DAY;
    var spans = [], cur = null, t = period.start, prev = Astro.bodySpeed(name, t) < 0;
    if (prev) cur = { from: period.start, to: null, already: true };
    while (t < period.end) {
      var nt = Math.min(t + step, period.end), r = Astro.bodySpeed(name, nt) < 0;
      if (r !== prev) {
        var lo = t, hi = nt;
        while (hi - lo > HOUR) {
          var mid = Math.round((lo + hi) / 2);
          if ((Astro.bodySpeed(name, mid) < 0) === prev) lo = mid; else hi = mid;
        }
        if (r) cur = { from: hi, to: null, already: false };
        else if (cur) { cur.to = hi; spans.push(cur); cur = null; }
      }
      prev = r; t = nt;
    }
    if (cur) spans.push(cur);
    return spans;
  }
  /* 段落の {d} に使う日: 期間の中で、逆行に入る日(すでに逆行中なら期間の初め)。逆行が無ければ null */
  function retroInfo(id, period) {
    var sp = retroSpans(id, period);
    return sp.length ? { ms: sp[0].from, already: sp[0].already, spans: sp } : null;
  }

  /* 一生の節目。entries のうち、動いている天体と生まれの同じ天体のもの(木星・土星・天王星・海王星)と、月の交点の戻り */
  var MILESTONE_RULE = { jupiter: { conj: 'jupiterReturn' }, saturn: { square: 'saturnSquare', opp: 'saturnOpposition', conj: 'saturnReturn' },
    uranus: { square: 'uranusSquare', opp: 'uranusOpposition', conj: 'uranusReturn' }, neptune: { square: 'neptuneSquare', opp: 'neptuneOpposition' } };
  function ageAt(ms, birthMs, tz) {
    var b = Period.parts(birthMs, tz), t = Period.parts(ms, tz);
    var a = t.y - b.y;
    if (t.m < b.m || (t.m === b.m && t.d < b.d)) a--;
    return a;
  }
  function milestonesOf(entries, birthMs, nodeLon, period) {
    var raw = [], i, k;
    for (i = 0; i < entries.length; i++) {
      var e = entries[i], rule = MILESTONE_RULE[e.mover];
      if (!rule || e.point !== e.mover || !rule[e.type]) continue;
      // 生まれてから1年のうちは、生まれたときの位置のまわりの行ったり来たり(逆行)なので節目に数えない
      for (k = 0; k < e.exacts.length; k++) if (e.exacts[k] >= birthMs + 365.25 * DAY) raw.push({ name: rule[e.type], ms: e.exacts[k] });
    }
    // 月の交点の戻り: 平均交点が生まれの位置に戻る時刻。生まれから 18.6 年ごと(交点の一周は 6798.38 日)
    for (k = 1; k <= 6; k++) {
      var guess = birthMs + k * 6798.383 * DAY;
      if (guess < period.start - 400 * DAY || guess > period.end + 400 * DAY) continue;
      var t = guess;
      for (i = 0; i < 6; i++) { var g = angDiff(meanNode(t), nodeLon); t = t + g / 0.0529539 * DAY; }
      if (t >= period.start && t < period.end) raw.push({ name: 'nodeReturn', ms: Math.round(t) });
    }
    raw.sort(function (a, b) { return a.ms - b.ms; });
    // 同じ節目の、逆行で何度かぴったりになる分は、最初の1つにまとめる。天王星と海王星は逆行の往復が長く続くので幅を広げる(3年以内。ほかは1.5年以内)
    var out = [], last = {};
    for (i = 0; i < raw.length; i++) {
      var r = raw[i], win = /^(uranus|neptune)/.test(r.name) ? 3 : 1.5;
      if (last[r.name] != null && r.ms - last[r.name] < win * 365.25 * DAY) continue;
      last[r.name] = r.ms;
      out.push({ name: r.name, ms: r.ms, age: null, k: 'milestone.' + r.name });
    }
    return out;
  }

  /* 新月と満月(期間の中)。cap を超えたら切る */
  function lunationEvents(period, natal) {
    var cut = Math.min(period.end, period.start + 800 * DAY);
    var q = Astro.moonQuarters(period.start, cut), ev = [], i;
    for (i = 0; i < q.length; i++) {
      if (q[i].quarter !== 0 && q[i].quarter !== 2) continue;
      var lon = Astro.bodyEcliptic('Moon', q[i].ms).lon;
      var sg = signOf(lon);
      ev.push({ ms: q[i].ms, kind: q[i].quarter === 0 ? 'new' : 'full', lon: lon, sign: sg, deg: lon % 30,
        house: natal && natal.hasHouses ? (natal.houseSystem === 'whole' ? ((sg - natal.asc.sign + 12) % 12) + 1 : houseOf(lon, natal.cusps)) : null });
    }
    var truncated = cut < period.end || ev.length > LUNATION_CAP;
    if (ev.length > LUNATION_CAP) ev = ev.slice(0, LUNATION_CAP);
    return { events: ev, truncated: truncated };
  }
  /* 新月・満月の段落(同じキーは最初の1つだけ) */
  function lunationParas(events, tz, withHouse) {
    var p = [], seen = {}, i;
    for (i = 0; i < events.length; i++) {
      var e = events[i], k = (e.kind === 'new' ? 'newmoon.' : 'fullmoon.') + SIGNS[e.sign];
      var v = { d: isoDate(e.ms, tz) };
      if (!seen[k]) { seen[k] = true; p.push(P(k, 0.7, v)); }
      if (withHouse && e.house) {
        var kh = 'lunhouse.' + e.house;
        if (!seen[kh]) { seen[kh] = true; p.push(P(kh, 0.6, v)); }
      }
    }
    return p;
  }

  function phaseOf(ms) {
    var ph = Astro.moonPhase(ms);
    return { angle: ph.angle, illum: ph.illum, index: Math.round(ph.angle / 45) % 8 };
  }
  function skyAt(ms, tz) {
    var b = [], i;
    for (i = 0; i < BODIES.length; i++) {
      var e = Astro.bodyEcliptic(ENGINE_NAME[BODIES[i]], ms);
      var retro = (BODIES[i] === 'sun' || BODIES[i] === 'moon') ? false : Astro.bodySpeed(ENGINE_NAME[BODIES[i]], ms) < 0;
      b.push({ id: BODIES[i], lon: e.lon, sign: signOf(e.lon), deg: norm(e.lon) % 30, retro: retro });
    }
    return { ms: ms, date: isoDate(ms, tz), bodies: b, phase: phaseOf(ms) };
  }
  /* 動いている天体(外の輪)と生まれの図の点のアスペクト(輪の中の線用。幅は3度まで) */
  function crossAspects(sky, natal, limit) {
    var out = [], i, j, pts = natalPoints(natal);
    for (i = 0; i < sky.bodies.length; i++) for (j = 0; j < pts.length; j++) {
      var d = Math.abs(angDiff(sky.bodies[i].lon, pts[j].lon));
      for (var t = 0; t < ASPECTS.length; t++) {
        var orb = Math.abs(d - Math.abs(ANGLES[ASPECTS[t]][0]));
        if (orb <= limit) out.push({ a: sky.bodies[i].id, b: pts[j].id, type: ASPECTS[t], orb: orb });
      }
    }
    return out;
  }
  function natalPoints(c) {
    var pts = [], i;
    for (i = 0; i < c.bodies.length; i++) {
      if (!c.timeKnown && c.bodies[i].id === 'moon') continue;     // 時刻なしの月は、動いている天体との角度や日付に使わない
      pts.push({ id: c.bodies[i].id, lon: c.bodies[i].lon });
    }
    if (c.hasHouses) { pts.push({ id: 'asc', lon: c.asc.lon }); pts.push({ id: 'mc', lon: c.mc.lon }); }
    return pts;
  }

  /* ---------- 結果の入れ物 ---------- */
  function makeResult(mode, ctx, input, period, data, blocks, signs) {
    var res = { v: 1, method: 'astrology', mode: mode, at: ctx.now, period: period || null, input: input, data: data, blocks: blocks, signs: signs || null, score: null };
    res.score = Reading.scoreOf(res.signs);
    return res;
  }
  function pureNatalSigns(chart) {
    return { themes: Reading.emptyThemes(), flow: null, slices: null, dates: null,
      element: chart ? { system: 'west', fire: chart.counts.elem.fire, earth: chart.counts.elem.earth, air: chart.counts.elem.air, water: chart.counts.elem.water } : null, timeLuck: false };
  }
  function elementOf(chart) { return pureNatalSigns(chart).element; }
  /* ハウスの分け方。入力で選んだ値が先、なければ設定(core/store.js のキーは houses。houseSystem は別名)、どちらも無ければプラシーダス */
  function houseSystemOf(input, ctx) {
    var st = ctx && ctx.settings, v = input.houses || (st && (st.houses || st.houseSystem)) || 'placidus';
    return v === 'whole' ? 'whole' : 'placidus';
  }
  function needProfile(p, label) { if (!p || !p.birth) throw new Error('astrology: ' + label + ' が要る'); }

  /* ---------- 占い方ごと ---------- */
  function runNatal(input, ctx) {
    needProfile(input.profile, 'profile');
    var c = chartOf(input.profile, houseSystemOf(input, ctx));
    var blocks = [Reading.block('wheel', LAB('blockWheel'), [], 'wheel')].concat(natalBlocks(c, false));
    var nb = noteBlock([c]);
    if (nb) blocks.push(nb);
    var data = { chart: c, aspects: natalAspects(c), outer: null, cross: null };
    return makeResult('natal', ctx, { profile: copy(input.profile), houses: houseSystemOf(input, ctx) }, null, data, blocks, pureNatalSigns(c));
  }

  function runSynastry(input, ctx) {
    needProfile(input.profile, 'profile'); needProfile(input.profile2, 'profile2');
    var hs = houseSystemOf(input, ctx);
    var c1 = chartOf(input.profile, hs), c2 = chartOf(input.profile2, hs);
    var cross = [], seen = {}, i, j;
    for (i = 0; i < SYN_BODIES.length; i++) for (j = 0; j < SYN_BODIES.length; j++) {
      var a = SYN_BODIES[i], b = SYN_BODIES[j];
      if ((a === 'moon' && !c1.timeKnown) || (b === 'moon' && !c2.timeKnown)) continue;   // 時刻なしの月の角度は出さない
      var asp = aspectBetween(c1.bodies[idx(BODIES, a)].lon, c2.bodies[idx(BODIES, b)].lon, a, b);
      if (!asp) continue;
      var lo = idx(SYN_BODIES, a) <= idx(SYN_BODIES, b) ? a : b, hi = lo === a ? b : a;
      var k = 'syn.' + lo + '.' + hi + '.' + asp.type;
      var love = (lo === 'venus' && hi === 'mars') || (lo === 'sun' && hi === 'moon') || (lo === 'moon' && hi === 'venus');
      var w = clamp((PLANET_W[lo] + PLANET_W[hi]) / 2 * (1 - 0.5 * asp.orb / asp.limit) * (love ? 1.15 : 1), 0.05, 1);
      if (!seen[k] || seen[k].orb > asp.orb) seen[k] = { k: k, w: w, orb: asp.orb, a: a, b: b, type: asp.type };
    }
    var paras = [];
    for (var kk in seen) if (seen.hasOwnProperty(kk)) paras.push(seen[kk]);
    paras.sort(function (x, y) { return (y.w - x.w) || (x.k < y.k ? -1 : 1); });
    var syn = paras.map(function (x) { cross.push({ a: x.b, b: x.a, type: x.type, orb: x.orb }); return P(x.k, x.w); });   // cross の a=外の輪(相手)、b=内の輪(わたし)
    var e1 = ELEMS[c1.bodies[0].sign % 4], e2 = ELEMS[c2.bodies[0].sign % 4];
    var ea = Math.min(idx(ELEMS, e1), idx(ELEMS, e2)), eb = Math.max(idx(ELEMS, e1), idx(ELEMS, e2));
    var blocks = [Reading.block('wheel', LAB('blockSynWheel'), [], 'wheel'),
      Reading.block('synelem', LAB('blockSynElem'), [P('synelem.' + ELEMS[ea] + '.' + ELEMS[eb], 0.6)], null)];
    if (syn.length) blocks.push(Reading.block('syn', LAB('blockSynAspects'), syn, 'positions'));
    var nb = noteBlock([c1, c2]);
    if (nb) blocks.push(nb);
    var data = { chart: c1, chart2: c2, aspects: natalAspects(c1), outer: { kind: 'partner', bodies: c2.bodies.map(function (x) { return { id: x.id, lon: x.lon, sign: x.sign, deg: x.deg, retro: x.retro }; }), asc: c2.asc, mc: c2.mc }, cross: cross };
    return makeResult('synastry', ctx, { profile: copy(input.profile), profile2: copy(input.profile2), houses: hs }, null, data, blocks, pureNatalSigns(c1));
  }

  function periodOf(input, ctx, chart) {
    if (ctx.period) return ctx.period;
    var opt = { now: ctx.now };
    if (chart) { opt.tz = chart.tz; opt.birthMs = chart.ms; }
    return Period.resolve('week', opt);
  }

  function runTransit(input, ctx) {
    needProfile(input.profile, 'profile');
    var hs = houseSystemOf(input, ctx);
    var c = chartOf(input.profile, hs);
    var period = periodOf(input, ctx, c), cfg = SCALE_CFG[period.scale] || SCALE_CFG.days;
    var tz = period.tz, scale = period.scale;
    var entries = transitEntries(natalPoints(c), period, cfg.movers);
    var slices = slicesFromEntries(entries, period.slices);

    // 段落にする動き: ぴったりになる(または幅の中)ものを、重みの大きい順に cap まで
    var hits = [], i, e;
    for (i = 0; i < entries.length; i++) {
      e = entries[i];
      if (e.exacts.length || e.minOrb <= cfg.closeOrb) hits.push({ e: e, w: entryWeight(e) });
    }
    hits.sort(function (x, y) { return (y.w - x.w) || (x.e.closest - y.e.closest); });
    if (cfg.cap) hits = hits.slice(0, cfg.cap);
    hits.sort(function (x, y) { return x.e.closest - y.e.closest; });

    var blocks = [Reading.block('wheel', LAB('blockWheel'), [], 'wheel')];
    var refMs = clamp(ctx.now, period.start, period.end - 1);
    var sky = skyAt(refMs, tz);
    var lun = null, pLunar = [], pMoon = [];
    if (scale === 'life') blocks = blocks.concat(natalBlocks(c, true));
    if (cfg.moonsign) {
      var step = HOUR, prev = -1, t;
      for (t = period.start; t <= period.end; t += step) {
        var s = signOf(Astro.bodyEcliptic('Moon', Math.min(t, period.end)).lon);
        if (s !== prev) { pMoon.push(P('moonsign.' + SIGNS[s], 0.5, { d: isoDate(Math.min(t, period.end), tz) })); prev = s; }
      }
      if (pMoon.length) blocks.push(Reading.block('moon', LAB('blockMoon'), pMoon, null));
    }
    if (cfg.lunar) {
      lun = lunationEvents(period, c);
      pLunar = lunationParas(lun.events.slice(0, 12), tz, true);
      if (pLunar.length) blocks.push(Reading.block('lunar', LAB('blockLunation'), pLunar, null));
    }
    // 動き
    var ptr = [], dates = [], themeBest = {};
    for (i = 0; i < hits.length; i++) {
      e = hits[i].e;
      var ms = e.exacts.length ? e.exacts[0] : e.closest;
      ptr.push(P('tr.' + e.mover + '.' + e.point + '.' + e.type, hits[i].w, { d: isoDate(ms, tz) }));
    }
    if (scale !== 'life') blocks.push(Reading.block('transit', LAB('blockTransit_' + scale), ptr, 'positions'));
    if (scale === 'decade' || scale === 'life') blocks.push(Reading.block('timeline', LAB('blockTimeline'), [], 'timeline'));
    // 強く出る日(テーマごとに一番強い動き)
    for (i = 0; i < entries.length; i++) {
      e = entries[i];
      if (!(e.exacts.length || e.minOrb <= cfg.closeOrb)) continue;
      var sg = entrySign(e), base = Math.abs(sg) * MOVER_W[e.mover] * POINT_W[e.point] * (1 - e.minOrb / WINDOW[e.mover]);
      var tw = twOf(e.mover, e.point);
      for (var th in tw) if (tw.hasOwnProperty(th)) {
        var val = base * tw[th];
        if (!themeBest[th] || val > themeBest[th].val) themeBest[th] = { val: val, e: e, sg: sg };
      }
    }
    for (i = 0; i < THEMES.length; i++) {
      var tbv = themeBest[THEMES[i]];
      if (!tbv) continue;
      var key = 'tr.' + tbv.e.mover + '.' + tbv.e.point + '.' + tbv.e.type;
      dates.push({ ms: tbv.e.exacts.length ? tbv.e.exacts[0] : tbv.e.closest, th: THEMES[i], tone: toneOf(tbv.sg), k: PART + key });
    }
    dates.sort(function (x, y) { return x.ms - y.ms; });
    // 逆行
    var pRetro = [], retros = [];
    if (cfg.retro) {
      var cand = scale === 'months' ? RETRO_BODIES : ['mercury', 'venus', 'mars'];
      for (i = 0; i < cand.length; i++) {
        var ri = retroInfo(cand[i], period);
        if (ri) {
          pRetro.push(P('retro.' + cand[i], 0.45, { d: isoDate(ri.ms, tz) }));
          for (var rs = 0; rs < ri.spans.length; rs++) retros.push({ id: cand[i], from: ri.spans[rs].from, to: ri.spans[rs].to, already: ri.spans[rs].already });
        }
      }
      if (pRetro.length) blocks.push(Reading.block('retro', LAB('blockRetro'), pRetro, null));
    }
    // 一生の節目
    var miles = [];
    if (cfg.milestones) {
      miles = milestonesOf(entries, c.ms, c.node.lon, period);
      var pm = [], seenM = {};
      for (i = 0; i < miles.length; i++) {
        miles[i].age = ageAt(miles[i].ms, c.ms, tz);
        miles[i].year = Period.parts(miles[i].ms, tz).y;
        if (!seenM[miles[i].name]) { seenM[miles[i].name] = true; pm.push(P(miles[i].k, 0.7, { n: miles[i].age, d: isoDate(miles[i].ms, tz) })); }
      }
      if (pm.length) blocks.push(Reading.block('milestones', LAB('blockMilestones'), pm, null));
    }
    var nb = noteBlock([c]);
    if (nb) blocks.push(nb);
    var signs = { themes: avgThemes(slices), flow: flowOfSlices(slices), slices: slices, dates: dates, element: elementOf(c), timeLuck: true };
    var data = { chart: c, aspects: natalAspects(c), outer: { kind: 'sky', ms: sky.ms, date: sky.date, bodies: sky.bodies }, sky: sky, moon: sky.phase,
      cross: crossAspects(sky, c, 3), hits: hits.map(function (h) { return { mover: h.e.mover, point: h.e.point, type: h.e.type, ms: h.e.exacts.length ? h.e.exacts[0] : h.e.closest, orb: h.e.minOrb, exact: h.e.exacts.length > 0, w: h.w }; }),
      lunations: lun ? lun.events : [], milestones: miles, retros: retros, scale: scale };
    return makeResult('transit', ctx, { profile: copy(input.profile), houses: hs }, period, data, blocks, signs);
  }

  function runLunation(input, ctx) {
    var hasProfile = input.profile && input.profile.birth;
    var hs = houseSystemOf(input, ctx);
    var c = hasProfile ? chartOf(input.profile, hs) : null;
    var period = periodOf(input, ctx, c), tz = period.tz;
    var lun = lunationEvents(period, c), ev = lun.events, i, j;
    var slices = period.slices, S = slices.length, raw = [];
    for (j = 0; j < S; j++) raw.push({ r: Reading.emptyThemes(), flow: null, best: 0 });
    var pts = c ? natalPoints(c) : [], dates = [];
    for (i = 0; i < ev.length; i++) {
      var e = ev[i], sj = -1, th, q;
      for (j = 0; j < S; j++) if (e.ms >= slices[j].start && e.ms < slices[j].end) { sj = j; break; }
      if (sj < 0) sj = S - 1;
      var contrib = [];     // [{ sg, c, w, tw }]
      // その時の空: 金星・火星・木星・土星との角度
      var skyIds = ['venus', 'mars', 'jupiter', 'saturn'];
      for (q = 0; q < skyIds.length; q++) {
        var pl = Astro.bodyEcliptic(ENGINE_NAME[skyIds[q]], e.ms).lon;
        var d = Math.abs(angDiff(e.lon, pl));
        for (var t = 0; t < ASPECTS.length; t++) {
          var orb = Math.abs(d - Math.abs(ANGLES[ASPECTS[t]][0]));
          if (orb <= 5) contrib.push({ sg: ASPECTS[t] === 'conj' ? CONJ_SIGN[skyIds[q]] : ASPECT_SIGN[ASPECTS[t]], c: 1 - orb / 5, w: MOVER_W[skyIds[q]] * 0.8, tw: THEME_W[skyIds[q]] });
        }
      }
      // 生まれの図の点との角度
      for (q = 0; q < pts.length; q++) {
        var dd = Math.abs(angDiff(e.lon, pts[q].lon));
        for (var t2 = 0; t2 < ASPECTS.length; t2++) {
          var orb2 = Math.abs(dd - Math.abs(ANGLES[ASPECTS[t2]][0]));
          if (orb2 <= 5) {
            var pid = pts[q].id, isBody = BODIES.indexOf(pid) >= 0;
            contrib.push({ sg: ASPECTS[t2] === 'conj' ? (isBody ? CONJ_SIGN[pid] : 0.2) : ASPECT_SIGN[ASPECTS[t2]], c: 1 - orb2 / 5, w: POINT_W[pid] * 0.8, tw: isBody ? THEME_W[pid] : { general: 1 } });
          }
        }
      }
      for (q = 0; q < contrib.length; q++) {
        var cc = contrib[q], base = cc.sg * cc.c * cc.w;
        for (th in cc.tw) if (cc.tw.hasOwnProperty(th)) raw[sj].r[th] += base * cc.tw[th];
      }
      var mag = 0;
      for (q = 0; q < contrib.length; q++) mag += Math.abs(contrib[q].sg * contrib[q].c * contrib[q].w);
      if (mag + 0.2 > raw[sj].best) { raw[sj].best = mag + 0.2; raw[sj].flow = e.kind === 'new' ? 'advance' : 'settle'; }
      dates.push({ ms: e.ms, th: e.house ? HOUSE_TH[e.house] : 'general', tone: e.kind === 'new' ? 1 : 0, k: PART + (e.kind === 'new' ? 'newmoon.' : 'fullmoon.') + SIGNS[e.sign] });
    }
    var sl = [];
    for (j = 0; j < S; j++) {
      var themes = {};
      for (i = 0; i < THEMES.length; i++) themes[THEMES[i]] = Math.round(soft(raw[j].r[THEMES[i]]) * 1000) / 1000;
      sl.push({ start: slices[j].start, end: slices[j].end, themes: themes, flow: raw[j].flow });
    }
    var refMs = ev.length ? ev[0].ms : period.start;
    var sky = skyAt(clamp(refMs, period.start, period.end - 1), tz);
    var blocks = [Reading.block('wheel', LAB('blockWheel'), [], 'wheel')];
    var pl2 = lunationParas(ev, tz, !!c);
    var extraNotes = [];
    if (!pl2.length) {
      // 期間の中に新月も満月も無いときは、はじめの月の星座を添える。見出しは「月の星座」(「新月と満月」の下に入れない)
      var ms0 = Astro.bodyEcliptic('Moon', period.start).lon;
      pl2 = [P('moonsign.' + SIGNS[signOf(ms0)], 0.5, { d: isoDate(period.start, tz) })];
      blocks.push(Reading.block('moon', LAB('blockMoon'), pl2, 'positions'));
    } else {
      blocks.push(Reading.block('lunar', LAB('blockLunation'), pl2, 'positions'));
    }
    if (lun.truncated) extraNotes.push('note.lunationcut');
    var nb = noteBlock([c], extraNotes);
    if (nb) blocks.push(nb);
    /* 新月と満月は初めの約800日(最大48回)しか数えない。10年と一生涯(と2年あまりより長い期間)は、年ごとのしるしが数えた分の外で0になり、
       点数が機械的に50になって「ふだんどおり」が続くように見えてしまう。そのときは点数も年ごとの流れも付けない(日付と文は出す) */
    var longScale = period.scale === 'decade' || period.scale === 'life';
    /* 期間の中に新月も満月も無いとき、あっても星との角度がどのテーマにも届かないとき(語るテーマが無いとき)も、点数は付けない
       (点数に中身が無く、付けると「50点 ふだんどおり」と読めてしまうため。こまとテーマは残す) */
    var rated = longScale ? null : spokenThemes(sl);
    var signs = longScale
      ? { themes: Reading.emptyThemes(), flow: null, slices: null, dates: dates.slice(0, 12), element: c ? elementOf(c) : null, timeLuck: false }
      : { themes: avgThemes(evSlices(sl, raw)), flow: flowOfSlices(sl), slices: sl, dates: dates.slice(0, 12), element: c ? elementOf(c) : null, timeLuck: ev.length > 0 && rated !== null, rated: rated,
          /* 3か月・半年・今年・来年は、月に2回ほどの新月と満月をならすので、点がだれでも真ん中に寄る(今年は43〜59ほど)。
             一つの点にせず、週ごと・月ごとの流れと一番よい時で見せる */
          flowOnly: period.scale === 'months', flowNote: 'ui.seriesNoteLunation' };
    var data = { chart: c, aspects: c ? natalAspects(c) : [], outer: { kind: 'sky', ms: sky.ms, date: sky.date, bodies: sky.bodies }, sky: sky, moon: sky.phase,
      cross: c ? crossAspects(sky, c, 3) : [], lunations: ev, truncated: lun.truncated, scale: period.scale };
    return makeResult('lunation', ctx, { profile: hasProfile ? copy(input.profile) : null, houses: hs }, period, data, blocks, signs);
  }

  /* ---------- 入り口 ---------- */
  var MODES = ['natal', 'transit', 'lunation', 'synastry'];
  /* ハウスの分け方は入力の欄にしない。画面(ui/form.js)は欄の初めの値(def)を必ず input に入れるので、欄にあると設定(settings.houses)より先になって
     設定が効かなくなる。選ぶのは設定の画面だけ。input.houses は、部品を直接使うときの上書き用に残してある */
  var LUNATION_PERIODS = ['halfday', 'today', 'tomorrow', 'week', 'month', '3months', 'halfyear', 'thisyear', 'nextyear'];
  function form(mode) {
    var me = { id: 'profile', type: 'profile', label: LAB('f_profile') };
    var other = { id: 'profile2', type: 'profile2', label: LAB('f_profile2') };
    if (mode === 'natal') return [me];
    if (mode === 'transit') return [me, { id: 'period', type: 'period', label: LAB('f_period'), def: 'week' }];
    /* 新月と満月は2年ほどまでの期間で数える(長い期間は点数を付けられない)。初めの選び先は1か月 */
    if (mode === 'lunation') return [{ id: 'profile', type: 'profile', label: LAB('f_profile'), optional: true },
      { id: 'period', type: 'period', label: LAB('f_period'), periods: LUNATION_PERIODS.slice(), def: 'month' }];
    if (mode === 'synastry') return [me, other];
    throw new Error('astrology: 知らない占い方 ' + mode);
  }

  function run(mode, input, ctx) {
    ctx = ctx || {};
    input = input || {};
    if (ctx.now == null) ctx = { now: Date.now(), period: ctx.period, settings: ctx.settings, rand: ctx.rand, history: ctx.history };
    if (mode === 'natal') return runNatal(input, ctx);
    if (mode === 'transit') return runTransit(input, ctx);
    if (mode === 'lunation') return runLunation(input, ctx);
    if (mode === 'synastry') return runSynastry(input, ctx);
    throw new Error('astrology: 知らない占い方 ' + mode);
  }

  return {
    id: 'astrology', modes: MODES, form: form, run: run,
    needs: { natal: ['profile'], transit: ['profile', 'period'], lunation: ['period'], synastry: ['profile', 'profile2'] },
    /* 試験や文の一覧づくりに使う内側の部品 */
    allKeys: allKeys, keyInfo: keyInfo,
    internals: { meanNodeJde: meanNodeJde, meanNode: meanNode, placidusCusps: placidusCusps, solveCusp: solveCusp, wholeCusps: wholeCusps, houseOf: houseOf,
      chartOf: chartOf, eastAsc: eastAsc, aspectBetween: aspectBetween, natalAspects: natalAspects, transitEntries: transitEntries, norm: norm, angDiff: angDiff, signOf: signOf,
      ORBS: ORBS, BODIES: BODIES, SIGNS: SIGNS, ELEMS: ELEMS, QUALS: QUALS, ASPECTS: ASPECTS, MILESTONES: MILESTONES, RETRO_BODIES: RETRO_BODIES, SYN_BODIES: SYN_BODIES,
      SCALE_CFG: SCALE_CFG, HOUSE_TH: HOUSE_TH, MOVER_W: MOVER_W }
  };
});
