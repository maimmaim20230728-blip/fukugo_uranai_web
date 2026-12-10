/* そよぎ式・複合占い 期間の部品(FukugoPeriod)
   ・半日から一生涯まで、占う期間を「始まり・終わり・1こまの長さ」に直す(設計書 5-5、docs/stage1_spec.md 5章)。
   ・日の区切りは、その人の時間帯(IANA の名前)の0時。夏時間の日も、その土地の0時で切る。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./place.js'));
  else root.FukugoPeriod = factory(root.FukugoPlace);
})(this, function (Place) {
  'use strict';
  var HOUR = 3600000, DAY = 86400000;
  /* 画面のボタンの順(設計書 5-5) */
  var KINDS = ['halfday', 'today', 'tomorrow', 'week', 'month', '3months', 'halfyear', 'thisyear', 'nextyear', 'decade', 'lifetime'];
  var MAX_SLICES = 400;

  function defaultTz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo'; } catch (e) { return 'Asia/Tokyo'; }
  }

  /* その時刻の、その土地の年月日時分と曜日(0=日曜) */
  function parts(ms, tz) {
    var off = Place.tzOffsetMinutes(tz, ms);
    var d = new Date(ms + off * 60000);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wd: d.getUTCDay(), off: off };
  }

  /* その土地の年月日時分 → UTC のミリ秒。月や日のはみ出し(13月・32日)はくり上げる */
  function at(y, m, d, h, mi, tz) {
    var n = new Date(0);
    n.setUTCFullYear(y, m - 1, d);
    n.setUTCHours(h || 0, mi || 0, 0, 0);
    return Place.localToUtc(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate(), n.getUTCHours(), n.getUTCMinutes(), tz).utcMillis;
  }

  function dayStart(ms, tz) { var p = parts(ms, tz); return at(p.y, p.m, p.d, 0, 0, tz); }
  function addDays(ms, n, tz) { var p = parts(ms, tz); return at(p.y, p.m, p.d + n, p.h, p.mi, tz); }
  function addMonths(ms, n, tz) {
    var p = parts(ms, tz);
    var y = p.y, m = p.m + n;
    while (m > 12) { m -= 12; y++; }
    while (m < 1) { m += 12; y--; }
    var last = new Date(Date.UTC(2000, m, 0)).getUTCDate();       // その月の日数(年は閏年の2月だけ別に)
    if (m === 2) last = ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28;
    return at(y, m, Math.min(p.d, last), p.h, p.mi, tz);
  }
  function addYears(ms, n, tz) { return addMonths(ms, 12 * n, tz); }

  /* 1こまずつに分ける */
  function slicesOf(start, end, unit, tz) {
    var out = [], t = start, next;
    while (t < end && out.length < MAX_SLICES) {
      if (unit === '2h') next = t + 2 * HOUR;
      else if (unit === 'day') next = addDays(dayStart(t, tz), 1, tz);
      else if (unit === 'week') next = addDays(dayStart(t, tz), 7, tz);
      else if (unit === 'month') { var p = parts(t, tz); next = at(p.y, p.m + 1, 1, 0, 0, tz); }
      else if (unit === 'year') { var q = parts(t, tz); next = at(q.y + 1, 1, 1, 0, 0, tz); }
      else throw new Error('FukugoPeriod: 知らない単位 ' + unit);
      if (next <= t) next = t + HOUR;       // 念のため(進まない時刻の並びを作らない)
      out.push({ start: t, end: Math.min(next, end) });
      t = next;
    }
    return out;
  }

  /* 長さから、scale(設計書 5-5 の列)と unit(1こま)を決める */
  function scaleOf(len) {
    if (len <= 12 * HOUR + 60000) return { scale: 'halfday', unit: '2h' };
    if (len <= 1.5 * DAY) return { scale: 'day', unit: '2h' };
    if (len <= 62 * DAY) return { scale: 'days', unit: 'day' };
    if (len <= 200 * DAY) return { scale: 'months', unit: 'week' };
    if (len <= 2.1 * 365.25 * DAY) return { scale: 'months', unit: 'month' };
    if (len <= 20.5 * 365.25 * DAY) return { scale: 'decade', unit: 'year' };
    return { scale: 'life', unit: 'year' };
  }

  /* 期間を決める。opt = { now, tz, birthMs(一生涯のとき), start, end(custom のとき) } */
  function resolve(kind, opt) {
    opt = opt || {};
    var now = opt.now || Date.now();
    var tz = opt.tz || defaultTz();
    var start, end, scale, unit;
    var today = dayStart(now, tz), p = parts(now, tz);
    if (kind === 'halfday') { start = now; end = now + 12 * HOUR; scale = 'halfday'; unit = '2h'; }
    else if (kind === 'today') { start = today; end = addDays(today, 1, tz); scale = 'day'; unit = '2h'; }
    else if (kind === 'tomorrow') { start = addDays(today, 1, tz); end = addDays(today, 2, tz); scale = 'day'; unit = '2h'; }
    else if (kind === 'week') { start = today; end = addDays(today, 7, tz); scale = 'days'; unit = 'day'; }
    else if (kind === 'month') { start = today; end = addMonths(today, 1, tz); scale = 'days'; unit = 'day'; }
    else if (kind === '3months') { start = today; end = addMonths(today, 3, tz); scale = 'months'; unit = 'week'; }
    else if (kind === 'halfyear') { start = today; end = addMonths(today, 6, tz); scale = 'months'; unit = 'week'; }
    else if (kind === 'thisyear') { start = at(p.y, 1, 1, 0, 0, tz); end = at(p.y + 1, 1, 1, 0, 0, tz); scale = 'months'; unit = 'month'; }
    else if (kind === 'nextyear') { start = at(p.y + 1, 1, 1, 0, 0, tz); end = at(p.y + 2, 1, 1, 0, 0, tz); scale = 'months'; unit = 'month'; }
    else if (kind === 'decade') { start = at(p.y, 1, 1, 0, 0, tz); end = at(p.y + 10, 1, 1, 0, 0, tz); scale = 'decade'; unit = 'year'; }
    else if (kind === 'lifetime') {
      var b = opt.birthMs != null ? opt.birthMs : now;
      var bp = parts(b, tz);
      start = at(bp.y, 1, 1, 0, 0, tz); end = at(bp.y + 100, 1, 1, 0, 0, tz); scale = 'life'; unit = 'year';
    }
    else if (kind === 'custom') {
      start = opt.start; end = opt.end;
      if (!(start < end)) throw new Error('FukugoPeriod: 終わりが始まりより前');
      var s = scaleOf(end - start); scale = s.scale; unit = s.unit;
    }
    else throw new Error('FukugoPeriod: 知らない期間 ' + kind);
    return { kind: kind, scale: scale, start: start, end: end, tz: tz, unit: unit, slices: slicesOf(start, end, unit, tz) };
  }

  /* 履歴と点数の「同じ期間」を見分ける文字(例 'today|2026-12-10') */
  function keyOf(period) {
    var p = parts(period.start, period.tz), q = parts(period.end - 1, period.tz);
    function ymd(x) { return x.y + '-' + (x.m < 10 ? '0' : '') + x.m + '-' + (x.d < 10 ? '0' : '') + x.d; }
    if (period.kind === 'halfday') return 'halfday|' + ymd(p) + 'T' + p.h;
    return period.kind + '|' + ymd(p) + '|' + ymd(q);
  }

  return { KINDS: KINDS, resolve: resolve, slicesOf: slicesOf, scaleOf: scaleOf, parts: parts, at: at,
    dayStart: dayStart, addDays: addDays, addMonths: addMonths, addYears: addYears, keyOf: keyOf, defaultTz: defaultTz, HOUR: HOUR, DAY: DAY };
});
