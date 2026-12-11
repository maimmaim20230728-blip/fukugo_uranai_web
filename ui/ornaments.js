/* そよぎ式・複合占い 飾り(FukugoOrnaments)
   ・枠の四隅のつる、区切りの線、見出しの星、9つの占いの紋、鍵のしるし。どれも自前の SVG(線は currentColor = 金)。
   ・style 属性は使わない(Content-Security-Policy のため)。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoOrnaments = factory();
})(this, function () {
  'use strict';
  var NS = 'xmlns="http://www.w3.org/2000/svg"';

  /* 四隅のつる(左上の形。ほかの隅は CSS で裏返す) */
  function corner() {
    return '<svg ' + NS + ' viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">' +
      '<path d="M3 40 V10 Q3 3 10 3 H40" stroke-width="1.3"/>' +
      '<path d="M7 34 V12 Q7 7 12 7 H34" stroke-width="0.7" opacity="0.7"/>' +
      // つるの渦
      '<path d="M12 12 C18 12 22 16 22 21 C22 25 19 27 16.5 26 C14.6 25.2 14.8 22.6 16.8 22.3" stroke-width="1"/>' +
      // 葉
      '<path d="M22 14 C25 10 29 10 31 11 C29 14 25 15 22 14 Z" fill="currentColor" fill-opacity="0.35" stroke-width="0.7"/>' +
      '<path d="M14 22 C10 25 10 29 11 31 C14 29 15 25 14 22 Z" fill="currentColor" fill-opacity="0.35" stroke-width="0.7"/>' +
      // 隅の星
      '<path d="M3 0.5 L4.1 1.9 L5.5 3 L4.1 4.1 L3 5.5 L1.9 4.1 L0.5 3 L1.9 1.9 Z" fill="currentColor" stroke="none"/>' +
      '<circle cx="44" cy="3" r="1" fill="currentColor" stroke="none"/>' +
      '<circle cx="3" cy="44" r="1" fill="currentColor" stroke="none"/>' +
      '</svg>';
  }
  function frame(panel) {
    ['c-tl', 'c-tr', 'c-bl', 'c-br'].forEach(function (c) {
      var s = document.createElement('span');
      s.className = 'corner ' + c;
      s.setAttribute('aria-hidden', 'true');
      s.innerHTML = corner();
      panel.appendChild(s);
    });
  }

  /* 区切りの線(中に四つの光の星、両側に小さな菱形と、端に向かって消える線) */
  function divider(id) {
    id = id || 'dv';
    return '<svg class="divider" ' + NS + ' viewBox="0 0 320 22" aria-hidden="true" fill="none" stroke="currentColor">' +
      '<defs><linearGradient id="' + id + 'l" x1="0" x2="1"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset="1" stop-color="currentColor" stop-opacity="0.9"/></linearGradient>' +
      '<linearGradient id="' + id + 'r" x1="0" x2="1"><stop offset="0" stop-color="currentColor" stop-opacity="0.9"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="M10 11 H128" stroke="url(#' + id + 'l)" stroke-width="1"/>' +
      '<path d="M192 11 H310" stroke="url(#' + id + 'r)" stroke-width="1"/>' +
      '<path d="M134 11 l4 -4 l4 4 l-4 4 Z" fill="currentColor" fill-opacity="0.5" stroke-width="0.8"/>' +
      '<path d="M178 11 l4 -4 l4 4 l-4 4 Z" fill="currentColor" fill-opacity="0.5" stroke-width="0.8"/>' +
      '<path d="M160 1 L162.4 8.6 L170 11 L162.4 13.4 L160 21 L157.6 13.4 L150 11 L157.6 8.6 Z" fill="currentColor" stroke="none"/>' +
      '<circle cx="146" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="174" cy="11" r="1.1" fill="currentColor" stroke="none"/>' +
      '</svg>';
  }

  /* 見出しの横の小さな星 */
  function headStar() {
    return '<svg class="h-star" ' + NS + ' viewBox="0 0 12 12" aria-hidden="true"><path d="M6 0 L7.2 4.8 L12 6 L7.2 7.2 L6 12 L4.8 7.2 L0 6 L4.8 4.8 Z" fill="currentColor"/></svg>';
  }

  /* 鍵のしるし */
  function lock(cls) {
    return '<svg class="' + (cls || 'lock') + '" ' + NS + ' viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5 V7.5 a4 4 0 0 1 8 0 V10.5"/><circle cx="12" cy="15" r="1.3" fill="currentColor"/><path d="M12 16.3 V18"/></svg>';
  }

  /* 地球のしるし(はじめの画面の言語の切りかえ。0.10.1) */
  function globe(cls) {
    return '<svg class="' + (cls || 'globe') + '" ' + NS + ' viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12 H20.5"/><path d="M12 3.5 C9 6.2 9 17.8 12 20.5"/><path d="M12 3.5 C15 6.2 15 17.8 12 20.5"/><path d="M5.2 7.5 H18.8 M5.2 16.5 H18.8"/></svg>';
  }

  /* 9つの占いの紋(設計書 3-1) */
  function star4(x, y, r) {
    var k = r * 0.28;
    return 'M' + x + ' ' + (y - r) + ' L' + (x + k) + ' ' + (y - k) + ' L' + (x + r) + ' ' + y + ' L' + (x + k) + ' ' + (y + k) + ' L' + x + ' ' + (y + r) + ' L' + (x - k) + ' ' + (y + k) + ' L' + (x - r) + ' ' + y + ' L' + (x - k) + ' ' + (y - k) + ' Z';
  }
  var EMBLEM = {
    tarot: function () {
      return '<rect x="14" y="7" width="20" height="34" rx="2.5"/><rect x="17" y="10" width="14" height="28" rx="1.2" stroke-width="0.8" opacity="0.7"/>' +
        '<path d="' + star4(24, 24, 6) + '" fill="currentColor" stroke="none"/><circle cx="24" cy="14.5" r="1" fill="currentColor" stroke="none"/><circle cx="24" cy="33.5" r="1" fill="currentColor" stroke="none"/>';
    },
    iching: function () {
      var ys = [10, 15.6, 21.2, 26.8, 32.4, 38], yin = [false, true, false, true, false, true], s = '';
      for (var i = 0; i < 6; i++) s += yin[i] ? '<path d="M11 ' + ys[i] + ' H21 M27 ' + ys[i] + ' H37" stroke-width="2.6"/>' : '<path d="M11 ' + ys[i] + ' H37" stroke-width="2.6"/>';
      return s;
    },
    astrology: function () {
      var s = '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="11.5" stroke-width="0.9"/>';
      for (var i = 0; i < 12; i++) {
        var a = i * Math.PI / 6, c = Math.cos(a), n = Math.sin(a);
        s += '<path d="M' + (24 + 11.5 * c).toFixed(2) + ' ' + (24 + 11.5 * n).toFixed(2) + ' L' + (24 + 17 * c).toFixed(2) + ' ' + (24 + 17 * n).toFixed(2) + '" stroke-width="0.9"/>';
      }
      return s + '<circle cx="24" cy="24" r="3" fill="currentColor" stroke="none"/><path d="M24 13 V18 M24 30 V35 M13 24 H18 M30 24 H35" stroke-width="0.7" opacity="0.6"/>';
    },
    shichu: function () {
      var s = '<path d="M8 11 H40 M9 38 H39" stroke-width="1.6"/>';
      [12, 19.5, 27, 34.5].forEach(function (x) { s += '<rect x="' + (x - 2.4) + '" y="14" width="4.8" height="21" rx="1"/><path d="M' + (x - 1.4) + ' 20 H' + (x + 1.4) + ' M' + (x - 1.4) + ' 28 H' + (x + 1.4) + '" stroke-width="0.8"/>'; });
      return s;
    },
    sukuyo: function () {
      var s = '';
      for (var i = 0; i < 27; i++) {
        var a = i * 2 * Math.PI / 27 - Math.PI / 2;
        s += '<circle cx="' + (24 + 17 * Math.cos(a)).toFixed(2) + '" cy="' + (24 + 17 * Math.sin(a)).toFixed(2) + '" r="' + (i % 3 === 0 ? 1.4 : 0.8) + '" fill="currentColor" stroke="none"/>';
      }
      return s + '<path d="' + star4(24, 24, 8) + '" fill="currentColor" stroke="none"/><circle cx="24" cy="24" r="12" stroke-width="0.7" opacity="0.6"/>';
    },
    rokuyo: function () {
      var s = '<rect x="10" y="12" width="28" height="27" rx="2.5"/><path d="M10 19 H38" stroke-width="1"/><path d="M17 8.5 V14.5 M31 8.5 V14.5" stroke-width="1.8"/>';
      [17, 24, 31].forEach(function (x) { [25.5, 32.5].forEach(function (y) { s += '<circle cx="' + x + '" cy="' + y + '" r="1.7" fill="currentColor" stroke="none"/>'; }); });
      return s;
    },
    seimei: function () {
      return '<path d="M35 7 L22 27" stroke-width="2.8"/><path d="M21 25.5 L24.5 28.5" stroke-width="3.6"/>' +
        '<path d="M22.5 29 C20 32 17.5 34 14 35.5 C17.5 36 21 34.5 23.6 31.2 Z" fill="currentColor" stroke-width="0.8"/>' +
        '<path d="M9 40 C16 37.5 26 38.5 39 40" stroke-width="1.4"/>';
    },
    dream: function () {
      return '<path d="M30 9 A15 15 0 1 0 39 31 A12 12 0 1 1 30 9 Z" fill="currentColor" fill-opacity="0.25"/>' +
        '<path d="' + star4(36, 14, 4.5) + '" fill="currentColor" stroke="none"/><circle cx="30" cy="22" r="1" fill="currentColor" stroke="none"/>' +
        '<path d="M8 40 C12 37 16 37 19 39 C22 36.5 27 36.5 30 39.5" stroke-width="1.2"/>';
    },
    combo: function () {
      return '<circle cx="24" cy="17" r="10"/><circle cx="16.5" cy="30" r="10"/><circle cx="31.5" cy="30" r="10"/>' +
        '<path d="' + star4(24, 25.5, 4.2) + '" fill="currentColor" stroke="none"/>';
    },
    blood: function () {
      return '<path d="M24 7 C24 7 13 20.5 13 28 A11 11 0 0 0 35 28 C35 20.5 24 7 24 7 Z" fill="currentColor" fill-opacity="0.2"/>' +
        '<path d="M18.5 28.5 A5.5 5.5 0 0 0 22.5 34" stroke-width="1.3"/>';
    }
  };
  var ORDER = ['tarot', 'astrology', 'shichu', 'iching', 'sukuyo', 'rokuyo', 'seimei', 'dream', 'blood'];
  function emblem(name) {
    return '<svg ' + NS + ' viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + EMBLEM[name]() + '</svg>';
  }

  return { corner: corner, frame: frame, divider: divider, headStar: headStar, lock: lock, globe: globe, emblem: emblem, EMBLEMS: ORDER };
});
