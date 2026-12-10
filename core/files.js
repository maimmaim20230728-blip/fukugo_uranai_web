/* そよぎ式・複合占い アプリの中のファイルを読む部品(FukugoFiles)
   ・読めるのは、アプリの中の i18n/ と data/ の JSON だけ。外のアドレスは読めない(設計書 3-2)。
   ・このアプリで fetch を使うのはここだけ(tests/no_send.test.js で毎回確かめる)。
   ・試験では setReader で、ファイルを直接読む形に差し替える。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoFiles = factory();
})(this, function () {
  'use strict';
  var ALLOW = /^(i18n|data)\/[A-Za-z0-9_\-\/]+\.json$/;
  var cache = {};
  var reader = null;

  function setReader(fn) { reader = fn; cache = {}; }

  /* path の JSON を読む(同じものは一度だけ) */
  function json(path) {
    if (!ALLOW.test(path) || path.indexOf('..') >= 0) return Promise.reject(new Error('FukugoFiles: 読めない場所 ' + path));
    if (cache[path]) return cache[path];
    var p = reader ? Promise.resolve().then(function () { return reader(path); }) :
      fetch(path).then(function (r) {
        if (!r.ok) throw new Error(path + ' ' + r.status);
        return r.json();
      });
    cache[path] = p.then(null, function (e) { delete cache[path]; throw e; });
    return cache[path];
  }

  return { json: json, setReader: setReader };
});
