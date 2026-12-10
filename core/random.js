/* そよぎ式・複合占い 乱数の部品(FukugoRandom)
   ・端末の暗号用の乱数(crypto.getRandomValues)だけを使う。Math.random は使わない。
   ・整数は「はみ出したら引き直す」方法で、どの数も同じ確からしさにする(割り算の余りの偏りを出さない)。
   ・混ぜ方は Fisher-Yates。78枚のどの並びも同じ確からしさになる。
   ・引いた結果は、乱数そのものではなく「結果」を履歴に残す(設計書 3章)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(function (arr) { return require('crypto').getRandomValues(arr); });
  else root.FukugoRandom = factory(function (arr) { return root.crypto.getRandomValues(arr); });
})(this, function (fill) {
  'use strict';
  var buf = new Uint32Array(256), pos = 256;
  function u32() {
    if (pos >= buf.length) { fill(buf); pos = 0; }
    return buf[pos++];
  }
  /* 0 以上 n 未満の整数(n は 1〜2^32)。はみ出したら引き直す */
  function int(n) {
    if (!(n >= 1 && n <= 4294967296)) throw new Error('FukugoRandom.int: n の範囲外 ' + n);
    if (n === 1) return 0;
    var limit = 4294967296 - (4294967296 % n);
    var x;
    do { x = u32(); } while (x >= limit);
    return x % n;
  }
  /* true / false を半々で */
  function bool() { return (u32() & 1) === 1; }
  /* 配列を混ぜた新しい配列(元は変えない) */
  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = int(i + 1), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  return { int: int, bool: bool, shuffle: shuffle };
});
