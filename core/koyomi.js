/* そよぎ式・複合占い 暦の部品(FukugoKoyomi)
   ・二十四節気の名前、旧暦(太陰太陽暦)、六曜、干支(年・月・日・時の柱)を出す。天体は core/astro.js を使う。
   ・旧暦の決まり: 朔(新月)の日を月の1日とする。冬至を含む月を11月とし、次の冬至を含む月までに13か月あるときは、
     その間で最初の「中気を含まない月」を閏月にして、前の月と同じ番号を付ける。日付の境目は、渡した時間帯(分)で決める。
     日本の旧暦は UTC+9(540)、香港天文台の農暦は UTC+8(480)。
   ・時刻はすべて UTC のミリ秒。日付は {y, m, d}(その時間帯の暦の日付)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./astro.js'));
  else root.FukugoKoyomi = factory(root.FukugoAstro);
})(this, function (Astro) {
  'use strict';
  var DAY = 86400000;

  /* 二十四節気(k=0 が小寒・黄経285度、以後15度ずつ)。偶数の k が「節」、奇数の k が「中気」 */
  var SEKKI = ['小寒', '大寒', '立春', '雨水', '啓蟄', '春分', '清明', '穀雨', '立夏', '小満', '芒種', '夏至',
    '小暑', '大暑', '立秋', '処暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'];
  var KAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var SHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var ROKUYO = ['大安', '赤口', '先勝', '友引', '先負', '仏滅'];   // (旧暦の月+日) を6で割った余りの順

  /* 公暦(グレゴリオ暦)の日付 ↔ ユリウス通日(正午の通日の整数) */
  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function fromJdn(j) {
    var a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
    var d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 };
  }
  /* UTC のミリ秒 → その時間帯(分)の暦の日のユリウス通日 */
  function localJdn(ms, tzMin) { return Math.floor((ms + tzMin * 60000) / DAY) + 2440588; }

  /* 二十四節気の時刻を年ごとに覚えておく(同じ年を何度も計算しない) */
  var termCache = {};
  function termsOfYear(y) {
    if (!termCache[y]) termCache[y] = Astro.solarTermsOfYear(y);
    return termCache[y];
  }

  /* 旧暦の「歳」(冬至を含む月から、次の冬至を含む月の前まで)を作って覚えておく。key = 冬至の年 */
  var suiCache = {};
  function suiOf(wsYear, tzMin) {
    var key = wsYear + ':' + tzMin;
    if (suiCache[key]) return suiCache[key];
    var ws1 = termsOfYear(wsYear)[23].ms, ws2 = termsOfYear(wsYear + 1)[23].ms;
    var ws1j = localJdn(ws1, tzMin), ws2j = localJdn(ws2, tzMin);
    // 朔の日を集める(冬至の45日前から、次の冬至の45日後まで)
    var nm = Astro.newMoons(ws1 - 45 * DAY, ws2 + 45 * DAY).map(function (t) { return localJdn(t, tzMin); });
    // 冬至を含む月の初日 = 冬至の日以前で最後の朔の日
    function startOf(wj) { var s = null; for (var i = 0; i < nm.length; i++) if (nm[i] <= wj) s = i; return s; }
    var a = startOf(ws1j), b = startOf(ws2j);
    // 中気(奇数の k)の日を集める
    var chuki = [];
    [wsYear, wsYear + 1].forEach(function (yy) {
      termsOfYear(yy).forEach(function (t) { if (t.k % 2 === 1) chuki.push(localJdn(t.ms, tzMin)); });
    });
    var leapSui = (b - a) === 13;
    var months = [], no = 11, leapDone = false, newYear = false;
    for (var i = a; i < b; i++) {
      var s = nm[i], e = nm[i + 1];
      var hasChuki = false;
      for (var c = 0; c < chuki.length; c++) if (chuki[c] >= s && chuki[c] < e) { hasChuki = true; break; }
      var leap = false;
      if (i > a) {
        if (leapSui && !leapDone && !hasChuki) { leap = true; leapDone = true; }
        else { no = no % 12 + 1; if (no === 1) newYear = true; }
      }
      // 旧暦の年: 11月と12月(とその閏月)は冬至の年、正月から先は次の年
      months.push({ start: s, end: e, no: no, leap: leap, year: newYear ? wsYear + 1 : wsYear, hasChuki: hasChuki });
    }
    var sui = { a: nm[a], b: nm[b], months: months, leap: leapSui };
    suiCache[key] = sui;
    return sui;
  }

  /* 公暦の日付 → 旧暦 {year, month, leap, day}。tzMin は日付の境目の時間帯(日本=540) */
  function toLunar(y, m, d, tzMin) {
    if (tzMin == null) tzMin = 540;
    var j = jdn(y, m, d);
    // その日を含む「歳」を探す(冬至の年は y−1 か y)
    var cand = [y - 1, y];
    for (var c = 0; c < cand.length; c++) {
      var sui = suiOf(cand[c], tzMin);
      if (j >= sui.a && j < sui.b) {
        for (var i = 0; i < sui.months.length; i++) {
          var mo = sui.months[i];
          if (j >= mo.start && j < mo.end) return { year: mo.year, month: mo.no, leap: mo.leap, day: j - mo.start + 1, monthStart: fromJdn(mo.start), monthDays: mo.end - mo.start };
        }
      }
    }
    return null;
  }

  /* 六曜: 旧暦の (月+日) を6で割った余り。閏月は同じ番号の月として数える */
  function rokuyo(y, m, d, tzMin) {
    var l = toLunar(y, m, d, tzMin == null ? 540 : tzMin);
    return { index: (l.month + l.day) % 6, name: ROKUYO[(l.month + l.day) % 6], lunar: l };
  }

  /* 干支の番号(0=甲子 … 59=癸亥)から名前 */
  function ganzhiName(i) { i = ((i % 60) + 60) % 60; return KAN[i % 10] + SHI[i % 12]; }
  function ganzhiOf(stem, branch) { for (var i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i; return -1; }

  /* 日の干支(その時間帯の暦の日付で)。1949年10月1日=甲子(0) になる式: (ユリウス通日 + 49) mod 60 */
  function dayGanzhi(y, m, d) { return ((jdn(y, m, d) + 49) % 60 + 60) % 60; }

  /* 年の柱(立春で替わる)。ms の瞬間で決まる */
  function yearPillar(ms) {
    var uy = new Date(ms).getUTCFullYear();
    var y = ms < termsOfYear(uy)[2].ms ? uy - 1 : uy;   // k=2 が立春
    return { index: ((y - 4) % 60 + 60) % 60, year: y };
  }

  /* 月の柱(節入りで替わる)。太陽の黄経から、寅月(立春〜啓蟄)を0として何番目の月か。天干は五虎遁(年の天干から寅月の天干を決める) */
  function monthPillar(ms) {
    var lon = Astro.sunLongitude(ms);
    var n = Math.floor(((lon - 315 + 360) % 360) / 30);   // 0=寅月 … 11=丑月
    var ys = yearPillar(ms).index % 10;
    var stem = ((ys % 5) * 2 + 2 + n) % 10, branch = (2 + n) % 12;
    return { index: ganzhiOf(stem, branch), monthNo: n };
  }

  /* 時の柱。localHour は「その人の時刻」(時計の時刻か真太陽時、0〜24の小数)、dayStem はその時に使う日の天干。
     地支: 23時〜1時=子、1時〜3時=丑…。天干は五鼠遁(日の天干から子の刻の天干を決める) */
  function hourPillar(localHour, dayStem) {
    var branch = Math.floor(((localHour + 1) % 24) / 2);
    var stem = ((dayStem % 5) * 2 + branch) % 10;
    return { index: ganzhiOf(stem, branch), branch: branch };
  }

  /* 四柱(年・月・日・時)。
     ms=生まれた瞬間(UTC ミリ秒)、tzMin=その時の時計のずれ(分)、opt:
       ziMode: 'switch23'(23時で日を替える・既定)か 'midnight'(0時で替える。23時台は日の柱はその日のまま、時の天干は翌日の子の刻のもの=夜子時)
       solarTime: { lat, lon } を渡すと真太陽時で時の柱と日の境目を決める(既定は使わない)
     未決: 既定の決め方は第0段の調べの結果で決める(設計書 4-2・11章) */
  function fourPillars(ms, tzMin, opt) {
    opt = opt || {};
    var mode = opt.ziMode || 'switch23';
    var localMs = ms + tzMin * 60000;
    var hour;
    if (opt.solarTime) {
      hour = Astro.apparentSolarTime(ms, opt.solarTime.lat, opt.solarTime.lon);
      // 真太陽時の日付: 時計の日付から、時刻のずれぶん前後させる
      var clockHour = ((localMs % DAY) + DAY) % DAY / 3600000;
      var diff = hour - clockHour; if (diff > 12) diff -= 24; else if (diff < -12) diff += 24;
      localMs += diff * 3600000;
    } else {
      hour = ((localMs % DAY) + DAY) % DAY / 3600000;
    }
    var dj = Math.floor(localMs / DAY) + 2440588;
    var dayIdx = ((dj + 49) % 60 + 60) % 60;
    var nextDayIdx = (dayIdx + 1) % 60;
    var late = hour >= 23;
    var dayPillar = (late && mode === 'switch23') ? nextDayIdx : dayIdx;
    var hourStemDay = late ? nextDayIdx : dayIdx;
    var hp = hourPillar(hour, hourStemDay % 10);
    return {
      year: yearPillar(ms).index,
      month: monthPillar(ms).index,
      day: dayPillar,
      hour: hp.index,
      names: [ganzhiName(yearPillar(ms).index), ganzhiName(monthPillar(ms).index), ganzhiName(dayPillar), ganzhiName(hp.index)]
    };
  }

  /* その瞬間の二十四節気(直前の節気)。{k, name, ms} */
  function currentSekki(ms) {
    var uy = new Date(ms).getUTCFullYear();
    var list = termsOfYear(uy - 1).concat(termsOfYear(uy));
    var hit = null;
    for (var i = 0; i < list.length; i++) if (list[i].ms <= ms) hit = list[i];
    return { k: hit.k, name: SEKKI[hit.k], ms: hit.ms };
  }

  return {
    SEKKI: SEKKI, KAN: KAN, SHI: SHI, ROKUYO: ROKUYO,
    jdn: jdn, fromJdn: fromJdn, localJdn: localJdn,
    termsOfYear: termsOfYear,
    toLunar: toLunar, rokuyo: rokuyo,
    ganzhiName: ganzhiName, dayGanzhi: dayGanzhi,
    yearPillar: yearPillar, monthPillar: monthPillar, hourPillar: hourPillar, fourPillars: fourPillars,
    currentSekki: currentSekki
  };
});
