/* そよぎ式・複合占い service worker(自動生成: tools/make_sw.js。手で直さない)
   ・アプリの本体 158 個(9.31 MB)は、install で端末に全部置く。2回目からは通信なしで動く。
   ・言語の文(LANGFILES。12 言語・全部で 41.41 MB)は、使っている言語のぶんだけ置く。画面が {type:'lang', code} を送ると、その言語を足して {type:'lang', code, ok} を返す。
     更新のときは、古い置き場に置いてあった言語を新しい置き場に引きつぐ(使っていた言語はネットなしで使えるまま)。
     置き場に無い i18n/ のファイルをネットから取れたときは、その場で置き場に足す。
   ・入力したものは扱わない。外のアドレスには一切つながない(同じ場所のファイルだけ)。
   ・新しい版は、準備ができても使っている途中では入れかえない(待機のまま)。入れかわるのは、開き直したときか、画面の「いま開き直す」を押したとき(画面が 'skipWaiting' を送る)。 */
'use strict';
var CACHE = 'fukugo-0.17.0-241005b893';
var FILES = ["./",
  "index.html",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/favicon-32.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon.svg",
  "assets/icons/maskable-512.png",
  "assets/og-card.png",
  "assets/tarot/cups01.webp",
  "assets/tarot/cups02.webp",
  "assets/tarot/cups03.webp",
  "assets/tarot/cups04.webp",
  "assets/tarot/cups05.webp",
  "assets/tarot/cups06.webp",
  "assets/tarot/cups07.webp",
  "assets/tarot/cups08.webp",
  "assets/tarot/cups09.webp",
  "assets/tarot/cups10.webp",
  "assets/tarot/cups11.webp",
  "assets/tarot/cups12.webp",
  "assets/tarot/cups13.webp",
  "assets/tarot/cups14.webp",
  "assets/tarot/maj00.webp",
  "assets/tarot/maj01.webp",
  "assets/tarot/maj02.webp",
  "assets/tarot/maj03.webp",
  "assets/tarot/maj04.webp",
  "assets/tarot/maj05.webp",
  "assets/tarot/maj06.webp",
  "assets/tarot/maj07.webp",
  "assets/tarot/maj08.webp",
  "assets/tarot/maj09.webp",
  "assets/tarot/maj10.webp",
  "assets/tarot/maj11.webp",
  "assets/tarot/maj12.webp",
  "assets/tarot/maj13.webp",
  "assets/tarot/maj14.webp",
  "assets/tarot/maj15.webp",
  "assets/tarot/maj16.webp",
  "assets/tarot/maj17.webp",
  "assets/tarot/maj18.webp",
  "assets/tarot/maj19.webp",
  "assets/tarot/maj20.webp",
  "assets/tarot/maj21.webp",
  "assets/tarot/pents01.webp",
  "assets/tarot/pents02.webp",
  "assets/tarot/pents03.webp",
  "assets/tarot/pents04.webp",
  "assets/tarot/pents05.webp",
  "assets/tarot/pents06.webp",
  "assets/tarot/pents07.webp",
  "assets/tarot/pents08.webp",
  "assets/tarot/pents09.webp",
  "assets/tarot/pents10.webp",
  "assets/tarot/pents11.webp",
  "assets/tarot/pents12.webp",
  "assets/tarot/pents13.webp",
  "assets/tarot/pents14.webp",
  "assets/tarot/swords01.webp",
  "assets/tarot/swords02.webp",
  "assets/tarot/swords03.webp",
  "assets/tarot/swords04.webp",
  "assets/tarot/swords05.webp",
  "assets/tarot/swords06.webp",
  "assets/tarot/swords07.webp",
  "assets/tarot/swords08.webp",
  "assets/tarot/swords09.webp",
  "assets/tarot/swords10.webp",
  "assets/tarot/swords11.webp",
  "assets/tarot/swords12.webp",
  "assets/tarot/swords13.webp",
  "assets/tarot/swords14.webp",
  "assets/tarot/wands01.webp",
  "assets/tarot/wands02.webp",
  "assets/tarot/wands03.webp",
  "assets/tarot/wands04.webp",
  "assets/tarot/wands05.webp",
  "assets/tarot/wands06.webp",
  "assets/tarot/wands07.webp",
  "assets/tarot/wands08.webp",
  "assets/tarot/wands09.webp",
  "assets/tarot/wands10.webp",
  "assets/tarot/wands11.webp",
  "assets/tarot/wands12.webp",
  "assets/tarot/wands13.webp",
  "assets/tarot/wands14.webp",
  "assets/ui/card_back.svg",
  "core/astro.js",
  "core/backup.js",
  "core/combo.js",
  "core/deltat.js",
  "core/files.js",
  "core/history.js",
  "core/i18n.js",
  "core/keep.js",
  "core/koyomi.js",
  "core/m_astrology.js",
  "core/m_blood.js",
  "core/m_dream.js",
  "core/m_iching.js",
  "core/m_rokuyo.js",
  "core/m_seimei.js",
  "core/m_shichu.js",
  "core/m_sukuyo.js",
  "core/m_tarot.js",
  "core/period.js",
  "core/place.js",
  "core/profile.js",
  "core/qread.js",
  "core/random.js",
  "core/reading.js",
  "core/store.js",
  "core/tarot_ask.js",
  "core/vsop87_earth.js",
  "css/app.css",
  "css/m_astrology.css",
  "css/m_blood.css",
  "css/m_combo.css",
  "css/m_dream.css",
  "css/m_iching.css",
  "css/m_rokuyo.css",
  "css/m_seimei.css",
  "css/m_shichu.css",
  "css/m_sukuyo.css",
  "css/m_tarot.css",
  "css/theme.css",
  "data/cities.json",
  "data/dream_feel.json",
  "data/dream_tone.json",
  "data/iching.json",
  "data/qread_ja.json",
  "data/qtarot_ev.json",
  "data/seimei.json",
  "data/sukuyo.json",
  "data/tarot_tone.json",
  "manifest.webmanifest",
  "ui/app.js",
  "ui/ask.js",
  "ui/backup.js",
  "ui/combo.js",
  "ui/draw_astrology.js",
  "ui/draw_blood.js",
  "ui/draw_dream.js",
  "ui/draw_iching.js",
  "ui/draw_rokuyo.js",
  "ui/draw_seimei.js",
  "ui/draw_shichu.js",
  "ui/draw_sukuyo.js",
  "ui/draw_tarot.js",
  "ui/form.js",
  "ui/licenses.js",
  "ui/ornaments.js",
  "ui/result.js",
  "ui/review.js",
  "ui/sky.js",
  "ui/sound.js",
  "ui/views.js",
  "vendor/astronomy.browser.min.js"];
var LANGFILES = {
  "bn": ["i18n/bn/astrology.json","i18n/bn/blood.json","i18n/bn/combo.json","i18n/bn/iching.json","i18n/bn/koyomi.json","i18n/bn/rokuyo.json","i18n/bn/shichu.json","i18n/bn/sukuyo.json","i18n/bn/tarot.json","i18n/bn/ui.json"],
  "en": ["i18n/en/astrology.json","i18n/en/blood.json","i18n/en/combo.json","i18n/en/iching.json","i18n/en/koyomi.json","i18n/en/rokuyo.json","i18n/en/shichu.json","i18n/en/sukuyo.json","i18n/en/tarot.json","i18n/en/ui.json"],
  "es": ["i18n/es/astrology.json","i18n/es/blood.json","i18n/es/combo.json","i18n/es/iching.json","i18n/es/koyomi.json","i18n/es/rokuyo.json","i18n/es/shichu.json","i18n/es/sukuyo.json","i18n/es/tarot.json","i18n/es/ui.json"],
  "fr": ["i18n/fr/astrology.json","i18n/fr/blood.json","i18n/fr/combo.json","i18n/fr/iching.json","i18n/fr/koyomi.json","i18n/fr/rokuyo.json","i18n/fr/shichu.json","i18n/fr/sukuyo.json","i18n/fr/tarot.json","i18n/fr/ui.json"],
  "hi": ["i18n/hi/astrology.json","i18n/hi/blood.json","i18n/hi/combo.json","i18n/hi/iching.json","i18n/hi/koyomi.json","i18n/hi/rokuyo.json","i18n/hi/shichu.json","i18n/hi/sukuyo.json","i18n/hi/tarot.json","i18n/hi/ui.json"],
  "ja": ["i18n/ja/astrology.json","i18n/ja/blood.json","i18n/ja/combo.json","i18n/ja/dream.json","i18n/ja/iching.json","i18n/ja/koyomi.json","i18n/ja/qtarot.json","i18n/ja/rokuyo.json","i18n/ja/seimei.json","i18n/ja/shichu.json","i18n/ja/sukuyo.json","i18n/ja/tarot.json","i18n/ja/ui.json"],
  "mr": ["i18n/mr/astrology.json","i18n/mr/blood.json","i18n/mr/combo.json","i18n/mr/iching.json","i18n/mr/koyomi.json","i18n/mr/rokuyo.json","i18n/mr/shichu.json","i18n/mr/sukuyo.json","i18n/mr/tarot.json","i18n/mr/ui.json"],
  "pt": ["i18n/pt/astrology.json","i18n/pt/blood.json","i18n/pt/combo.json","i18n/pt/iching.json","i18n/pt/koyomi.json","i18n/pt/rokuyo.json","i18n/pt/shichu.json","i18n/pt/sukuyo.json","i18n/pt/tarot.json","i18n/pt/ui.json"],
  "ru": ["i18n/ru/astrology.json","i18n/ru/blood.json","i18n/ru/combo.json","i18n/ru/iching.json","i18n/ru/koyomi.json","i18n/ru/rokuyo.json","i18n/ru/shichu.json","i18n/ru/sukuyo.json","i18n/ru/tarot.json","i18n/ru/ui.json"],
  "ta": ["i18n/ta/astrology.json","i18n/ta/blood.json","i18n/ta/combo.json","i18n/ta/iching.json","i18n/ta/koyomi.json","i18n/ta/rokuyo.json","i18n/ta/shichu.json","i18n/ta/sukuyo.json","i18n/ta/tarot.json","i18n/ta/ui.json"],
  "th": ["i18n/th/astrology.json","i18n/th/blood.json","i18n/th/combo.json","i18n/th/iching.json","i18n/th/koyomi.json","i18n/th/rokuyo.json","i18n/th/shichu.json","i18n/th/sukuyo.json","i18n/th/tarot.json","i18n/th/ui.json"],
  "zh": ["i18n/zh/astrology.json","i18n/zh/blood.json","i18n/zh/combo.json","i18n/zh/iching.json","i18n/zh/koyomi.json","i18n/zh/rokuyo.json","i18n/zh/shichu.json","i18n/zh/sukuyo.json","i18n/zh/tarot.json","i18n/zh/ui.json"]
};
/* 言語 code の文のうち、置き場に無いものだけを足す。足せたら true(知らない言語は false) */
function ensureLang(code) {
  if (!Object.prototype.hasOwnProperty.call(LANGFILES, code)) return Promise.resolve(false);
  var want = LANGFILES[code];
  return caches.open(CACHE).then(function (c) {
    return Promise.all(want.map(function (f) { return c.match(f).then(function (hit) { return hit ? null : f; }); })).then(function (miss) {
      miss = miss.filter(function (f) { return f; });
      return miss.length ? c.addAll(miss) : null;
    });
  }).then(function () { return true; }, function () { return false; });
}
self.addEventListener('install', function (e) {
  /* 本体を全部置く。そのあと、古い置き場に ui.json があった言語(使っていた言語)も置く。どちらかが失敗したら install も失敗(全部そろうか何もしないか) */
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES).then(function () { return caches.keys(); }).then(function (keys) {
      var olds = keys.filter(function (k) { return k.indexOf('fukugo-') === 0 && k !== CACHE; });
      return Promise.all(Object.keys(LANGFILES).map(function (code) {
        return Promise.all(olds.map(function (k) { return caches.open(k).then(function (oc) { return oc.match('i18n/' + code + '/ui.json'); }); })).then(function (hits) {
          return hits.some(function (h) { return !!h; }) ? LANGFILES[code] : [];
        });
      })).then(function (lists) {
        var add = [];
        lists.forEach(function (l) { add = add.concat(l); });
        return add.length ? c.addAll(add) : null;
      });
    });
  }));   // すぐには切りかえない(使っている途中で入れかえない)
});
self.addEventListener('message', function (e) {
  var d = e.data;
  if (!d) return;
  if (d.type === 'skipWaiting') self.skipWaiting();                                                 // 画面の「いま開き直す」
  else if (d.type === 'version' && e.source) e.source.postMessage({ type: 'version', cache: CACHE }); // 試験と確認用
  else if (d.type === 'lang' && e.source) {                                                         // 使う言語の文を置く
    var src = e.source, code = d.code;
    e.waitUntil(ensureLang(code).then(function (ok) { src.postMessage({ type: 'lang', code: code, ok: ok }); }));
  }
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('fukugo-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // 外のアドレスには手を出さない(そもそも CSP で読めない)
  var i18nBase = new URL('./i18n/', self.location.href).pathname;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      if (req.mode === 'navigate') return c.match('./').then(function (top) { return top || fetch(req); });
      return fetch(req).then(function (res) {
        /* 置き場に無かった言語の文が取れたら、置き場に足す(次からはネットなしで読める) */
        if (res && res.ok && url.pathname.indexOf(i18nBase) === 0) e.waitUntil(c.put(req, res.clone()).catch(function () { /* 置けなくても返す */ }));
        return res;
      });
    });
  }));
});
