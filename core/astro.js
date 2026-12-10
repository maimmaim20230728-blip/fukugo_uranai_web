/* そよぎ式・複合占い 天体の部品(FukugoAstro)
   ・Astronomy Engine(MIT・vendor/astronomy.browser.min.js)を包んで、占いに要る形で返す。
   ・時刻はすべて UTC のミリ秒(Date.getTime() の値)で受け渡す。日本時などへの直しは呼ぶ側か koyomi.js で行う。
   ・黄経は「その日の春分点に合わせた、地球の中心から見た見かけの黄経」(占星術と暦の両方がこれを使う)。
   ・太陽は VSOP87D(core/vsop87_earth.js)で計算する。Astronomy Engine の太陽は最大2秒角ほどずれ、節入りが最大1分ずれたため。
   ・月の相(朔・上弦・望・下弦)は、月と太陽の見かけの黄経の差から自前で解く。Astronomy Engine の MoonPhase は
     太陽の光行差の扱いが違い、約20秒角(時刻で約40秒)ずれていたため(2026年12月 国立天文台・Horizons と照らして確認)。
   ・ΔT は core/deltat.js の観測の表に差し替える。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('astronomy-engine'), require('./vsop87_earth.js'), require('./deltat.js'));
  else root.FukugoAstro = factory(root.Astronomy, root.FukugoVsop87Earth, root.FukugoDeltaT);
})(this, function (A, earthLBR, DT) {
  'use strict';
  var DAY = 86400000;
  var RAD = Math.PI / 180;
  var ASEC = RAD / 3600;
  DT.install();

  function norm360(x) { x = x % 360; return x < 0 ? x + 360 : x; }
  function toDate(ms) { return new Date(ms); }
  function tms(t) { return t.date.getTime(); }   // AstroTime → UTC ミリ秒

  /* 天体の名前(このアプリで使う10天体) */
  var BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];

  /* 太陽の見かけの黄経・黄緯(度)と距離(天文単位)。VSOP87D(その日の力学的黄道)→ FK5 への補正 → 章動 → 光行差。
     手順は Meeus『Astronomical Algorithms』25章の「高い精度の方法」による */
  function sunApparent(ms) {
    var time = A.MakeTime(toDate(ms));            // time.tt = J2000.0 からの日数(TT)。ΔT は core/deltat.js
    var tm = time.tt / 365250;                    // ユリウス千年
    var e = earthLBR(tm);
    var lam = e.L + Math.PI, bet = -e.B;          // 地心の太陽
    var tc = tm * 10;                             // ユリウス世紀
    var lp = lam - (1.397 * tc + 0.00031 * tc * tc) * RAD;
    lam += (-0.09033 + 0.03916 * (Math.cos(lp) + Math.sin(lp)) * Math.tan(bet)) * ASEC;
    bet += 0.03916 * (Math.cos(lp) - Math.sin(lp)) * ASEC;
    var tilt = A.e_tilt(time);                    // dpsi は秒角
    lam += tilt.dpsi * ASEC - 20.4898 / e.R * ASEC;
    return { lon: norm360(lam / RAD), lat: bet / RAD, dist: e.R };
  }

  /* 太陽の見かけの黄経(度) */
  function sunLongitude(ms) { return sunApparent(ms).lon; }

  /* 天体の見かけの黄経と黄緯(度)。太陽は sunApparent、月は EclipticGeoMoon、ほかは GeoVector(光の時間と光行差あり)→ Ecliptic(その日の黄道) */
  function bodyEcliptic(body, ms) {
    var d = toDate(ms);
    if (body === 'Sun') { var s = sunApparent(ms); return { lon: s.lon, lat: s.lat }; }
    if (body === 'Moon') { var m = A.EclipticGeoMoon(d); return { lon: norm360(m.lon), lat: m.lat }; }
    var v = A.GeoVector(A.Body[body], d, true);
    var e = A.Ecliptic(v);
    return { lon: norm360(e.elon), lat: e.elat };
  }

  /* 黄経の速さ(度/日)。負なら逆行。前後半日の差で出す */
  function bodySpeed(body, ms) {
    var a = bodyEcliptic(body, ms - DAY / 2).lon, b = bodyEcliptic(body, ms + DAY / 2).lon;
    var d = b - a;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    return d;
  }

  function angDiff(a, b) { var d = (a - b) % 360; if (d > 180) d -= 360; else if (d < -180) d += 360; return d; }

  /* f(ms) が target 度になる時刻を、近くの時刻 guess から割線法で詰める(1ミリ秒まで) */
  function refine(f, target, guess) {
    var t0 = guess, f0 = angDiff(f(t0), target);
    var t1 = guess + 600000, f1 = angDiff(f(t1), target);
    for (var i = 0; i < 20 && f1 !== f0; i++) {
      var t2 = t1 - f1 * (t1 - t0) / (f1 - f0);
      t0 = t1; f0 = f1; t1 = t2; f1 = angDiff(f(t1), target);
      if (Math.abs(t1 - t0) < 1) break;
    }
    return Math.round(t1);
  }

  /* 太陽が黄経 lon になる時刻を、startMs から limitDays 日のうちに探す。目安は Astronomy Engine、仕上げは VSOP87D の太陽で */
  function searchSunLongitude(lon, startMs, limitDays) {
    var t = A.SearchSunLongitude(norm360(lon), toDate(startMs), limitDays || 400);
    return t ? refine(sunLongitude, norm360(lon), tms(t)) : null;
  }

  /* 月と太陽の見かけの黄経の差(度、0〜360)。0=朔、90=上弦、180=望、270=下弦 */
  function elongation(ms) { return norm360(A.EclipticGeoMoon(toDate(ms)).lon - sunLongitude(ms)); }

  /* 二十四節気。year 年の小寒(285度)から冬至(270度)までの24個を、UTC の時刻で返す。
     k=0 が小寒。名前は koyomi.js が持つ。始まりは year 年1月1日 00:00(UTC+14 でも1月1日に入る時刻)から探す */
  function solarTermsOfYear(year) {
    var out = [];
    var t = Date.UTC(year, 0, 1) - 14 * 3600000;
    for (var k = 0; k < 24; k++) {
      var lon = norm360(285 + 15 * k);
      var hit = searchSunLongitude(lon, t, 40);
      out.push({ k: k, lon: lon, ms: hit });
      t = hit + DAY;
    }
    return out;
  }

  /* 月の相(0=朔・90=上弦・180=望・270=下弦)の時刻を、startMs から endMs まで並べる */
  function moonQuarters(startMs, endMs) {
    var out = [];
    var q = A.SearchMoonQuarter(toDate(startMs - 2 * DAY));
    for (;;) {
      var ms = refine(elongation, q.quarter * 90, tms(q.time));
      if (ms >= endMs) break;
      if (ms >= startMs) out.push({ quarter: q.quarter, ms: ms });
      q = A.NextMoonQuarter(q);
    }
    return out;
  }

  /* 朔(新月)の時刻だけを並べる */
  function newMoons(startMs, endMs) {
    var out = [];
    var t = startMs;
    for (;;) {
      var hit = A.SearchMoonPhase(0, toDate(t), 40);
      if (!hit) break;
      var ms = refine(elongation, 0, tms(hit));
      if (ms >= endMs) break;
      out.push(ms);
      t = ms + 20 * DAY;   // 朔と朔の間は29日あまりなので、20日進めて次を探す
    }
    return out;
  }

  /* 月の満ち欠けの角度(0〜360、0=新月・180=満月)と、明るい部分の割合(0〜1) */
  function moonPhase(ms) {
    var ang = elongation(ms);
    return { angle: ang, illum: (1 - Math.cos(ang * RAD)) / 2 };
  }

  /* グリニッジの見かけの恒星時(時) */
  function siderealTime(ms) { return A.SiderealTime(toDate(ms)); }

  /* その日の真の黄道傾斜角(度) */
  function obliquity(ms) { return A.e_tilt(A.MakeTime(toDate(ms))).tobl; }

  /* ASC と MC(度)。lat=北緯、lon=東経(西は負)。
     RAMC=地方恒星時×15、MC=atan2(sin RAMC, cos RAMC·cos ε)、ASC=atan2(cos RAMC, −(sin RAMC·cos ε + tan φ·sin ε)) */
  function ascMc(ms, lat, lon) {
    var ramc = norm360(siderealTime(ms) * 15 + lon) * RAD;
    var eps = obliquity(ms) * RAD;
    var phi = lat * RAD;
    var mc = norm360(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) / RAD);
    var asc = norm360(Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / RAD);
    return { asc: asc, mc: mc, ramc: ramc / RAD, eps: eps / RAD };
  }

  /* その場所の見かけの太陽時(時、0〜24)。四柱推命の真太陽時に使う。
     太陽の時角(西回りが正)+12時。lon=東経 */
  function apparentSolarTime(ms, lat, lon) {
    var obs = new A.Observer(lat || 0, lon, 0);
    var ha = A.HourAngle(A.Body.Sun, toDate(ms), obs);
    var t = (ha + 12) % 24;
    return t < 0 ? t + 24 : t;
  }

  return {
    BODIES: BODIES,
    norm360: norm360,
    sunApparent: sunApparent,
    sunLongitude: sunLongitude,
    elongation: elongation,
    bodyEcliptic: bodyEcliptic,
    bodySpeed: bodySpeed,
    searchSunLongitude: searchSunLongitude,
    solarTermsOfYear: solarTermsOfYear,
    moonQuarters: moonQuarters,
    newMoons: newMoons,
    moonPhase: moonPhase,
    siderealTime: siderealTime,
    obliquity: obliquity,
    ascMc: ascMc,
    apparentSolarTime: apparentSolarTime
  };
});
