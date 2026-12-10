/* そよぎ式・複合占い プロフィールの部品(FukugoProfile)
   ・生年月日・生まれた時刻と場所・名前・血液型(分かれば遺伝子型も)を、端末の中(FukugoStore)だけに置く。外には送らない(設計書 3-2)。
   ・形は docs/stage1_spec.md 9章。
   ・生まれた時刻が分からない人は、その土地の正午で計算し、ハウスと ASC は出さない(設計書 4-1)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./store.js'), require('./place.js'));
  else root.FukugoProfile = factory(root.FukugoStore, root.FukugoPlace);
})(this, function (Store, Place) {
  'use strict';
  var KEY = 'profiles.v1';
  var BLOODS = ['A', 'B', 'O', 'AB'];
  /* 遺伝子型(分かる人だけ)。A型は AA か AO、B型は BB か BO。O型と AB型は1通りなので持たない */
  var GENOS = ['AA', 'AO', 'BB', 'BO'];

  function list() { return Store.get(KEY, []); }
  function get(id) { var a = list(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function newId(a) { var n = a.length, id; do { id = 'p' + (n++).toString(36); } while (a.some(function (x) { return x.id === id; })); return id; }

  /* 入力の確かめ。おかしいところの名前の一覧を返す(空なら通る) */
  function check(p) {
    var bad = [], b = p && p.birth;
    if (!b) return ['birth'];
    var y = +b.y, m = +b.m, d = +b.d;
    if (!(y >= 1900 && y <= 2100)) bad.push('y');
    if (!(m >= 1 && m <= 12)) bad.push('m');
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (!(d >= 1 && d <= last)) bad.push('d');
    if (b.timeKnown) {
      if (!(b.h >= 0 && b.h <= 23)) bad.push('h');
      if (!(b.mi >= 0 && b.mi <= 59)) bad.push('mi');
    }
    if (!b.tz) bad.push('tz');
    if (b.lat != null && !(b.lat >= -90 && b.lat <= 90)) bad.push('lat');
    if (b.lon != null && !(b.lon >= -180 && b.lon <= 180)) bad.push('lon');
    if (p.blood != null && BLOODS.indexOf(p.blood) < 0) bad.push('blood');
    if (p.bloodGeno != null && (GENOS.indexOf(p.bloodGeno) < 0 || p.bloodGeno.charAt(0) !== p.blood)) bad.push('bloodGeno');
    return bad;
  }

  /* 足すか直す。id が無ければ足す */
  function save(p) {
    var a = list(), i;
    if (check(p).length) throw new Error('FukugoProfile: 入力が足りない ' + check(p).join(','));
    if (!p.id) { p.id = newId(a); a.push(p); }
    else {
      for (i = 0; i < a.length; i++) if (a[i].id === p.id) { a[i] = p; break; }
      if (i === a.length) a.push(p);
    }
    Store.set(KEY, a);
    return p;
  }
  function remove(id) { Store.set(KEY, list().filter(function (x) { return x.id !== id; })); }

  /* 生まれた時刻(UTC のミリ秒)。時刻が分からないときは、その土地の正午 */
  function birthMs(p) {
    var b = p.birth;
    var h = b.timeKnown ? +b.h : 12, mi = b.timeKnown ? +b.mi : 0;
    return Place.localToUtc(+b.y, +b.m, +b.d, h, mi, b.tz).utcMillis;
  }
  /* 生まれた時の、その土地の時差(分) */
  function birthOffset(p) { return Place.tzOffsetMinutes(p.birth.tz, birthMs(p)); }

  return { list: list, get: get, save: save, remove: remove, check: check, birthMs: birthMs, birthOffset: birthOffset, BLOODS: BLOODS, GENOS: GENOS };
});
