/* そよぎ式・複合占い 星空と月(FukugoSky)
   ・星空は画像を使わず、端末の canvas で一度だけ描く(大きさが変わったときだけ描き直す)。
   ・星の並びは決まった種から作るので、開くたびに星が飛ばない。Math.random は使わない。
   ・またたく星と流れ星は CSS の opacity と transform だけで動かす(theme.css)。
   ・月は本当の月齢(core/astro.js の太陽と月の離角)で、欠け方を SVG で描く。北半球から見た向き(満ちていくときは右が明るい)。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FukugoSky = factory();
})(this, function () {
  'use strict';

  /* 決まった種の乱数(見た目のためだけ。占いの結果には使わない) */
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 星空を描く。el は .sky の入れ物 */
  function mountSky(el) {
    var canvas = document.createElement('canvas');
    el.appendChild(canvas);
    var rnd = seeded(20261210);
    // またたく星(24個)
    for (var i = 0; i < 24; i++) {
      var d = document.createElement('i');
      d.className = 'twinkle';
      d.style.left = (rnd() * 100).toFixed(2) + '%';
      d.style.top = (rnd() * 100).toFixed(2) + '%';
      var dur = 3.5 + rnd() * 4;
      d.style.webkitAnimationDuration = d.style.animationDuration = dur.toFixed(2) + 's';
      d.style.webkitAnimationDelay = d.style.animationDelay = (-rnd() * dur).toFixed(2) + 's';
      el.appendChild(d);
    }
    var sh = document.createElement('i');
    sh.className = 'shooting';
    el.appendChild(sh);

    var lastW = 0, lastH = 0;
    function draw() {
      var w = window.innerWidth, h = Math.max(window.innerHeight, 480);
      if (w === lastW && Math.abs(h - lastH) < 80) return;   // スマホのアドレス欄の出入りでは描き直さない
      lastW = w; lastH = h;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      var c = canvas.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      var r = seeded(1909);
      // 天の川のような淡い帯(左下から右上へ)
      var band = c.createLinearGradient(0, h, w, 0);
      band.addColorStop(0.30, 'rgba(160,150,230,0)');
      band.addColorStop(0.50, 'rgba(170,160,240,0.07)');
      band.addColorStop(0.70, 'rgba(160,150,230,0)');
      c.fillStyle = band; c.fillRect(0, 0, w, h);
      var n = Math.round(w * h / 1700);
      for (var k = 0; k < n; k++) {
        var x = r() * w, y = r() * h;
        // 帯のあたりは星を少し多く
        var t = (x / w + (1 - y / h)) / 2;
        if (Math.abs(t - 0.5) > 0.12 && r() < 0.35) continue;
        var m = r();
        var size = m < 0.82 ? 0.35 + r() * 0.5 : (m < 0.97 ? 0.8 + r() * 0.6 : 1.3 + r() * 0.7);
        var a = 0.35 + r() * 0.6;
        var hue = r();
        c.fillStyle = hue < 0.12 ? 'rgba(255,226,190,' + a + ')' : (hue < 0.3 ? 'rgba(200,214,255,' + a + ')' : 'rgba(240,244,255,' + a + ')');
        c.beginPath(); c.arc(x, y, size, 0, Math.PI * 2); c.fill();
        if (size > 1.3) {
          // 明るい星には細い光の筋
          c.strokeStyle = 'rgba(230,236,255,' + (a * 0.5) + ')'; c.lineWidth = 0.5;
          c.beginPath(); c.moveTo(x - size * 4, y); c.lineTo(x + size * 4, y); c.moveTo(x, y - size * 4); c.lineTo(x, y + size * 4); c.stroke();
        }
      }
    }
    draw();
    window.addEventListener('resize', draw);
  }

  /* 月の SVG。angle = 太陽と月の離角(度、0=新月・180=満月)、size = 一辺(px)、id = 中の名前の頭 */
  function moonSvg(angle, size, id) {
    id = id || 'mn';
    var R = 40, cx = 60, cy = 60;
    var a = ((angle % 360) + 360) % 360;
    var rx = Math.abs(Math.cos(a * Math.PI / 180)) * R;
    var top = cx + ' ' + (cy - R), bottom = cx + ' ' + (cy + R);
    var lit;
    if (a < 180) {
      // 満ちていく: 右の半円 + 明暗の境(三日月は右へ、十三夜などは左へふくらむ)
      lit = 'M' + top + ' A' + R + ' ' + R + ' 0 0 1 ' + bottom + ' A' + rx.toFixed(2) + ' ' + R + ' 0 0 ' + (a < 90 ? 0 : 1) + ' ' + top + ' Z';
    } else {
      // 欠けていく: 左の半円
      lit = 'M' + top + ' A' + R + ' ' + R + ' 0 0 0 ' + bottom + ' A' + rx.toFixed(2) + ' ' + R + ' 0 0 ' + (a < 270 ? 0 : 1) + ' ' + top + ' Z';
    }
    var craters = [[48, 46, 7, 5], [70, 40, 4.5, 3.5], [66, 66, 8, 6], [44, 72, 5, 4], [78, 56, 3.5, 3], [56, 84, 4, 3], [36, 58, 3, 2.5], [60, 28, 3, 2.4]];
    var cr = '';
    for (var i = 0; i < craters.length; i++) {
      var q = craters[i];
      cr += '<ellipse cx="' + q[0] + '" cy="' + q[1] + '" rx="' + q[2] + '" ry="' + q[3] + '" fill="#9aa6cc" fill-opacity="0.32"/>';
    }
    return '<svg class="moon" viewBox="0 0 120 120" width="' + size + '" height="' + size + '" role="img" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<radialGradient id="' + id + 'g" cx="50%" cy="50%" r="50%"><stop offset="0.55" stop-color="#cfdcff" stop-opacity="0.30"/><stop offset="1" stop-color="#cfdcff" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + id + 's" cx="42%" cy="40%" r="62%"><stop offset="0" stop-color="#fbfcff"/><stop offset="0.7" stop-color="#e3e9fb"/><stop offset="1" stop-color="#c3cdea"/></radialGradient>' +
      '<clipPath id="' + id + 'c"><path d="' + lit + '"/></clipPath>' +
      '</defs>' +
      '<circle cx="60" cy="60" r="' + (R * 1.45) + '" fill="url(#' + id + 'g)" opacity="' + (0.45 + 0.55 * (1 - Math.cos(a * Math.PI / 180)) / 2).toFixed(2) + '"/>' +
      // 影の側も、地球の照り返しでうっすら見える(新月でも月の形が分かるように)
      '<circle cx="60" cy="60" r="' + R + '" fill="#2a2763" fill-opacity="0.95" stroke="#cfdcff" stroke-opacity="0.38" stroke-width="1"/>' +
      '<circle cx="60" cy="60" r="' + (R - 1) + '" fill="none" stroke="#e8efff" stroke-opacity="0.10" stroke-width="3"/>' +
      '<g clip-path="url(#' + id + 'c)"><circle cx="60" cy="60" r="' + R + '" fill="url(#' + id + 's)"/>' + cr + '</g>' +
      '</svg>';
  }

  return { mountSky: mountSky, moonSvg: moonSvg, seeded: seeded };
});
