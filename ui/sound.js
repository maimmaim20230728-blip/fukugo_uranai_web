/* そよぎ式・複合占い 音(FukugoSound)
   ・音楽と効果音は、端末の中でその場で作る(Web Audio)。音のファイルは持たず、どこからも読まない(設計書 3-2)。
   ・音量は設定の2つのつまみ(音楽・効果音。0〜100。初めは30)。0 のほうは鳴らさず、音を作りもしない。
   ・画面に初めて触れるまでは鳴らさない。ブラウザの決まりには頼らず、ここで止める(アプリ版の WebView は触れなくても鳴らせてしまうため)。
   ・音量のつまみに触れたときは、つまみの値を先に入れてから鳴らす(0 にするつもりの指で鳴り出さないように)。
   ・止めるときは素早く(0.15秒で小さくし、そのすぐあとに予約していた音も止める)。画面が隠れたら止め、戻ったら続ける。
   ・音楽は2つの雰囲気。夜(はじめの画面・西洋の占い)と、東(四柱推命・六曜・宿曜・易・姓名判断)。画面を移ると3秒かけて入れかわる。
   ・ピコピコした音にしない: 四角い波・のこぎりの波は使わない。柔らかい倍音の波を低い音域で、余韻を長く、響きを付けて小さめに。
   ・旋律は高くしない(夜 C4〜D5・東 A3〜D5)。金属の倍音を持たない柔らかい音で、和音の音に寄りそう(0.4.0。ランダムに入る高い鈴の音が浮いていたため)。
   ・画面を切りかえる音は「ふわっ」とした息の音(0.4.0。紙をすべらせる音が「バシ」と強かったため)。
   ・揺らぎは決まった種から作る(端末まかせの乱数は使わない)。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。 */
(function (root, factory) {
  var S = factory(typeof window !== 'undefined' ? window : null);
  if (typeof module === 'object' && module.exports) module.exports = S;
  else root.FukugoSound = S;
})(this, function (W) {
  'use strict';
  var AC = W ? (W.AudioContext || W.webkitAudioContext) : null;
  var OAC = W ? (W.OfflineAudioContext || W.webkitOfflineAudioContext) : null;
  var EAST = { shichu: 1, rokuyo: 1, sukuyo: 1, iching: 1, seimei: 1 };
  var LOOK = 1.6;          // 先に予約しておく秒数
  var TICK = 250;          // 予約を足す間かく(ミリ秒)
  var FADE_MOOD = 3;       // 雰囲気が入れかわる秒数
  var FADE_STOP = 0.15;    // 音量を0にしたときに消える秒数
  var DEFAULT_VOL = 30;

  /* 決まった種からの揺らぎ(mulberry32) */
  function prng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clampVol(v) { v = Math.round(+v); return v > 0 ? (v < 100 ? v : 100) : 0; }
  /* つまみの値(0〜100)から音の大きさへ。耳に自然に聞こえるよう、少し曲げる */
  function volGain(v) { v = clampVol(v) / 100; return Math.pow(v, 1.25); }

  /* ── 音の通り道(音楽と効果音のそれぞれに、そのままの音と響きをまぜて音量をかける。最後に強すぎる音を抑える) ── */
  function noiseBuf(ctx, secs, seed) {
    var n = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), r = prng(seed), i;
    for (i = 0; i < n; i++) d[i] = r() * 2 - 1;
    return buf;
  }
  /* 響き(部屋の残響)。後ろほど暗くなる雑音を、なめらかに小さくしていく */
  function impulse(ctx, secs, seed) {
    var sr = ctx.sampleRate, n = Math.floor(sr * secs), buf = ctx.createBuffer(2, n, sr), r = prng(seed), c, i;
    for (c = 0; c < 2; c++) {
      var d = buf.getChannelData(c), y = 0;
      for (i = 0; i < n; i++) {
        var x = i / n, k = 0.55 - 0.47 * x;
        y += k * ((r() * 2 - 1) - y);
        d[i] = y * Math.exp(-6.9 * x) * (i < 132 ? i / 132 : 1);
      }
    }
    return buf;
  }
  function Graph(ctx) {
    var g = this;
    g.ctx = ctx;
    g.lim = ctx.createDynamicsCompressor();
    g.lim.threshold.value = -6; g.lim.knee.value = 6; g.lim.ratio.value = 12; g.lim.attack.value = 0.003; g.lim.release.value = 0.25;
    g.lim.connect(ctx.destination);
    g.bus = {};
    /* trim: つまみが100のときの大きさの調整(つまみ30でも、スマホで聞こえる大きさに) */
    var spec = { music: { verb: 3.2, wet: 0.55, seed: 7, trim: 2 }, sfx: { verb: 1.8, wet: 0.42, seed: 8, trim: 1.6 } };
    for (var name in spec) {
      var vol = ctx.createGain(), dry = ctx.createGain(), send = ctx.createGain(), verb = ctx.createConvolver(), wet = ctx.createGain();
      vol.gain.value = 0;
      verb.buffer = impulse(ctx, spec[name].verb, spec[name].seed);
      dry.gain.value = spec[name].trim; wet.gain.value = spec[name].wet * spec[name].trim;
      dry.connect(vol); send.connect(verb); verb.connect(wet); wet.connect(vol); vol.connect(g.lim);
      g.bus[name] = { vol: vol, dry: dry, send: send };
    }
    g.noise = noiseBuf(ctx, 6, 99);
    /* 柔らかい倍音の波(1倍の音に、2倍・3倍…を少しずつ)。のこぎりの波より角が無い */
    g.warm = ctx.createPeriodicWave ? ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.42, 0.2, 0.1, 0.05, 0.025, 0.012])) : null;
    g.mood = 'night';
    g.n = 0;   // 効果音の揺らぎの数え
  }

  /* 1つの声(音の元をいくつか持ち、全部が鳴り終わったら線を外す) */
  function voice(g, target, sendAmt, pan, track) {
    var ctx = g.ctx, v = { input: ctx.createGain(), nodes: [], srcs: [], left: 0 }, node = v.input;
    v.nodes.push(node);
    if (pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; v.nodes.push(p); }
    node.connect(target.dry);
    if (sendAmt > 0) { var s = ctx.createGain(); s.gain.value = sendAmt; node.connect(s); s.connect(target.send); v.nodes.push(s); }
    v.add = function (n) { v.nodes.push(n); return n; };
    v.start = function (src, t0, t1, off) {
      v.left++; v.srcs.push(src); v.nodes.push(src);
      if (v.t0 == null || t0 < v.t0) v.t0 = t0;
      src.onended = function () {
        v.left--;
        if (v.left > 0) return;
        for (var i = 0; i < v.nodes.length; i++) { try { v.nodes[i].disconnect(); } catch (e) { /* もう外れている */ } }
        if (track) { var k = track.indexOf(v); if (k >= 0) track.splice(k, 1); }
      };
      if (off) src.start(t0, off); else src.start(t0);
      if (t1) src.stop(t1);
    };
    v.kill = function (t) {
      try { v.input.gain.cancelScheduledValues(t); v.input.gain.setValueAtTime(0, t); } catch (e) { /* なし */ }
      for (var i = 0; i < v.srcs.length; i++) { try { v.srcs[i].stop(t + 0.02); } catch (e) { /* 古い端末は2回止められない。音はもう0 */ } }
    };
    if (track) track.push(v);
    else if (g.rec && target === g.bus.sfx) g.rec.v.push(v);   // 鳴らす予定の効果音(画面を移ったら止められるように)
    return v;
  }
  function env(ctx, t, attack, peak, tau) {
    var e = ctx.createGain();
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(peak, t + attack);
    e.gain.setTargetAtTime(0, t + attack, tau);
    return e;
  }
  function osc(ctx, g, f, wave) {
    var o = ctx.createOscillator();
    if (wave === 'warm' && g.warm) o.setPeriodicWave(g.warm); else o.type = 'sine';
    o.frequency.value = f;
    return o;
  }

  /* ── 楽器 ── */
  /* 和音の帯(ゆっくり膨らんで、ゆっくり消える) */
  function pad(g, T, track, f, t0, dur, amp, pan) {
    var ctx = g.ctx, v = voice(g, T, 0.85, pan, track);
    var lp = v.add(ctx.createBiquadFilter());
    lp.type = 'lowpass'; lp.Q.value = 0.4;
    lp.frequency.setValueAtTime(360, t0); lp.frequency.linearRampToValueAtTime(1250, t0 + dur * 0.45); lp.frequency.linearRampToValueAtTime(480, t0 + dur + 3.6);
    var e = v.add(ctx.createGain());
    e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(amp, t0 + 3.2); e.gain.setValueAtTime(amp, t0 + dur); e.gain.linearRampToValueAtTime(0, t0 + dur + 3.8);
    lp.connect(e); e.connect(v.input);
    var det = [-7, 6];
    for (var i = 0; i < det.length; i++) { var o = osc(ctx, g, f, 'warm'); o.detune.value = det[i]; o.connect(lp); v.start(o, t0, t0 + dur + 3.9); }
  }
  /* 低い持続の音 */
  function drone(g, T, track, f, t0, dur, amp) {
    var ctx = g.ctx, v = voice(g, T, 0.3, 0, track);
    var lp = v.add(ctx.createBiquadFilter());
    lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.3;
    var e = v.add(ctx.createGain());
    e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(amp, t0 + 2.8); e.gain.setValueAtTime(amp, t0 + dur); e.gain.linearRampToValueAtTime(0, t0 + dur + 3.4);
    lp.connect(e); e.connect(v.input);
    var o = osc(ctx, g, f, 'warm'); o.connect(lp); v.start(o, t0, t0 + dur + 3.5);
  }
  /* 鈴(1倍の音が主で、上の音は早く消える。立ち上がりは少し丸く) */
  var BELL = [[1, 1, 2.6], [2, 0.26, 1.3], [3.01, 0.09, 0.8], [4.17, 0.045, 0.5], [5.43, 0.02, 0.35]];
  function bell(g, T, track, f, t, amp, pan, send) {
    var ctx = g.ctx, v = voice(g, T, send, pan, track);
    for (var i = 0; i < BELL.length; i++) {
      var p = BELL[i];
      if (f * p[0] > 6500) continue;
      var o = osc(ctx, g, f * p[0], 'sine'), e = v.add(env(ctx, t, 0.012, amp * p[1], p[2] / 4.6));
      o.connect(e); e.connect(v.input);
      v.start(o, t, t + 0.012 + p[2] * 1.5);
    }
  }
  /* 柔らかく打つ音(木の鍵盤のように。倍音は整数だけで、金属の響きを持たない。立ち上がりを丸く) */
  var MALLET = [[1, 1, 2.6], [2, 0.14, 1.2], [3, 0.04, 0.6]];
  function mallet(g, T, track, f, t, amp, pan, send) {
    var ctx = g.ctx, v = voice(g, T, send, pan, track);
    for (var i = 0; i < MALLET.length; i++) {
      var p = MALLET[i], o = osc(ctx, g, f * p[0], 'sine'), e = v.add(env(ctx, t, 0.028, amp * p[1], p[2] / 4.6));
      o.connect(e); e.connect(v.input);
      v.start(o, t, t + 0.028 + p[2] * 1.5);
    }
  }
  /* 息のような長い音(ゆっくり膨らんで消える。笛を遠くで聞くように) */
  function breath(g, T, track, f, t0, dur, amp, pan) {
    var ctx = g.ctx, v = voice(g, T, 0.9, pan, track);
    var lp = v.add(ctx.createBiquadFilter());
    lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 1100;
    var e = v.add(ctx.createGain());
    e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(amp, t0 + dur * 0.45); e.gain.linearRampToValueAtTime(0, t0 + dur);
    lp.connect(e); e.connect(v.input);
    var det = [-5, 4];
    for (var i = 0; i < det.length; i++) { var o = osc(ctx, g, f, i ? 'sine' : 'warm'); o.detune.value = det[i]; o.connect(lp); v.start(o, t0, t0 + dur + 0.05); }
  }
  /* 弦をはじく音(琴のように。はじいた直後だけ少し高い) */
  function pluck(g, T, track, f, t, amp, pan, send) {
    var ctx = g.ctx, v = voice(g, T, send, pan, track);
    for (var n = 1; n <= 6; n++) {
      if (f * n > 6000) break;
      var o = osc(ctx, g, f * n, 'sine'), e = v.add(env(ctx, t, 0.004, amp / Math.pow(n, 1.3), 1.5 / Math.pow(n, 0.8) / 4.6));
      o.detune.setValueAtTime(16, t); o.detune.setTargetAtTime(0, t, 0.03);
      o.connect(e); e.connect(v.input);
      v.start(o, t, t + 0.004 + 1.5 / Math.pow(n, 0.8) * 1.5);
    }
    noiseHit(g, T, t, { f: 2600, q: 1.2, a: 0.002, d: 0.008, amp: amp * 0.18, len: 0.06, pan: pan, send: send * 0.5 }, v);
  }
  /* 雑音を形にした音(紙・風・木の手ざわり) */
  function noiseHit(g, T, t, o, into) {
    var ctx = g.ctx, v = into || voice(g, T, o.send || 0, o.pan || 0, null);
    var src = ctx.createBufferSource(); src.buffer = g.noise;
    var bp = v.add(ctx.createBiquadFilter());
    bp.type = o.type || 'bandpass'; bp.Q.value = o.q || 1;
    bp.frequency.setValueAtTime(o.f, t);
    if (o.f2) bp.frequency.exponentialRampToValueAtTime(o.f2, t + o.len * 0.85);
    var e = v.add(env(ctx, t, o.a, o.amp, o.d));
    src.connect(bp); bp.connect(e); e.connect(v.input);
    g.n++;
    v.start(src, t, t + o.len + o.d * 6, ((g.n * 0.7317) % 4) + 0.01);
    return v;
  }
  /* 短く低い「ぽく」(音の高さが少し下がる) */
  function thump(g, T, t, f0, f1, tau, amp, pan, send) {
    var ctx = g.ctx, v = voice(g, T, send || 0.12, pan || 0, null);
    var o = osc(ctx, g, f0, 'sine'), e = v.add(env(ctx, t, 0.002, amp, tau));
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + tau * 1.2);
    o.connect(e); e.connect(v.input);
    v.start(o, t, t + tau * 8);
  }
  /* 金属の「ちりん」(硬貨) */
  var COIN = [[1, 1, 0.5], [2.76, 0.45, 0.22], [5.4, 0.2, 0.12]];
  function coin(g, T, t, f, amp, pan) {
    var ctx = g.ctx, v = voice(g, T, 0.35, pan, null);
    for (var i = 0; i < COIN.length; i++) {
      var p = COIN[i];
      if (f * p[0] > 7000) continue;
      var o = osc(ctx, g, f * p[0], 'sine'), e = v.add(env(ctx, t, 0.002, amp * p[1], p[2] / 4.6));
      o.connect(e); e.connect(v.input);
      v.start(o, t, t + p[2] * 1.5 + 0.01);
    }
  }

  /* ── 音楽の雰囲気 ── */
  var MOODS = {
    /* 夜: D のドリア/エオリア。Dm7 → B♭maj7 → Gm9 → Asus4。鈴の旋律は D の五音に 9度を足したもの。
       和音はスマホのスピーカーでも聞こえるよう、A3 より上を中心に置く(低い持続の音は小さく) */
    night: {
      len: 9,
      chords: [
        { bass: 50, pad: [57, 60, 62, 65, 69] },
        { bass: 46, pad: [53, 58, 62, 65, 69] },
        { bass: 43, pad: [55, 58, 62, 65, 69] },
        { bass: 45, pad: [52, 57, 62, 64, 69] }
      ],
      scale: [60, 62, 64, 65, 67, 69, 72, 74],
      inst: 'mallet', melody: 'soft', gap: [2.6, 5.2], rest: 0.25, snap: 0.8, noteAmp: 0.13, padAmp: 0.022, bassAmp: 0.03, air: 0.014,
      /* 決まった旋律(和音ごとに [和音の始まりからの秒, 音]) と、息の音(和音ごとに1つ) */
      phrase: [[[2.2, 69], [4.0, 65], [6.0, 62]], [[2.2, 62], [4.0, 65], [6.2, 69]], [[2.2, 70], [3.9, 69], [5.8, 67]], [[2.4, 64], [4.6, 62]]],
      breath: [69, 70, 70, 69], breathAmp: 0.05,
      open: [69, 74, 77], run: [62, 65, 69, 72, 77], reveal: [74, 77, 81], revealPad: [50, 57], select: 74
    },
    /* 東: D の陽音階(D E G A B)。和音は4度と5度を重ねた開いた響き。旋律は琴のようにはじく */
    east: {
      len: 10,
      chords: [
        { bass: 50, pad: [57, 62, 64, 69, 74] },
        { bass: 43, pad: [55, 62, 64, 67, 71] },
        { bass: 52, pad: [52, 59, 64, 67, 71] },
        { bass: 45, pad: [57, 62, 64, 69, 71] }
      ],
      scale: [57, 59, 62, 64, 67, 69, 71, 74],
      inst: 'pluck', melody: 'soft', gap: [2.2, 4.8], rest: 0.25, snap: 0.75, noteAmp: 0.13, padAmp: 0.019, bassAmp: 0.03, air: 0.012,
      phrase: [[[2.2, 69], [3.8, 64], [5.6, 62]], [[2.2, 67], [3.9, 64], [5.8, 62]], [[2.2, 64], [3.8, 67], [5.6, 71]], [[2.4, 69], [4.4, 64]]],
      breath: [69, 67, 67, 69], breathAmp: 0.045,
      open: [69, 74, 76], run: [62, 64, 69, 71, 76], reveal: [74, 76, 81], revealPad: [50, 57], select: 74
    }
  };

  function Player(g, mood, t0, seed, fadeIn) {
    var p = this, ctx = g.ctx;
    p.g = g; p.mood = mood; p.m = MOODS[mood]; p.r = prng(seed); p.track = []; p.alive = true;
    p.mel = g.melody || p.m.melody;   // 旋律の形(soft: 和音に寄りそう / phrase: 決まった旋律 / breath: 息の音だけ)
    p.dry = ctx.createGain(); p.send = ctx.createGain();
    p.dry.connect(g.bus.music.dry); p.send.connect(g.bus.music.send);
    p.T = { dry: p.dry, send: p.send };
    var fi = fadeIn === undefined ? FADE_MOOD : fadeIn;
    p.dry.gain.setValueAtTime(fi > 0 ? 0 : 1, t0); p.send.gain.setValueAtTime(fi > 0 ? 0 : 1, t0);
    if (fi > 0) { p.dry.gain.linearRampToValueAtTime(1, t0 + fi); p.send.gain.linearRampToValueAtTime(1, t0 + fi); }
    p.t0 = t0; p.nextChord = t0; p.ci = 0; p.nextNote = t0 + 3; p.ni = Math.floor(p.m.scale.length / 2) - 1 + Math.floor(p.r() * 3); p.last = -1;
    /* 夜風(ごく小さく、ゆっくり形の変わる雑音) */
    var v = voice(g, p.T, 0.6, 0, p.track), src = ctx.createBufferSource();
    src.buffer = g.noise; src.loop = true;
    var bp = v.add(ctx.createBiquadFilter()); bp.type = 'bandpass'; bp.Q.value = 0.8; bp.frequency.value = 650;
    var lfo = ctx.createOscillator(), depth = v.add(ctx.createGain());
    lfo.frequency.value = 0.045; depth.gain.value = 300; lfo.connect(depth); depth.connect(bp.frequency);
    var e = v.add(ctx.createGain()); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(p.m.air, t0 + 4);
    src.connect(bp); bp.connect(e); e.connect(v.input);
    v.start(src, t0, 0, 0.5); v.start(lfo, t0, 0);
  }
  Player.prototype.note = function (f, t, amp, pan) {
    if (this.m.inst === 'pluck') pluck(this.g, this.T, this.track, f, t, amp, pan, 0.55);
    else mallet(this.g, this.T, this.track, f, t, amp, pan, 0.6);
  };
  Player.prototype.pump = function (until) {
    var p = this, m = p.m, g = p.g;
    if (!p.alive) return;
    while (p.nextChord < until) {
      var k = p.ci % m.chords.length, c = m.chords[k], t = p.nextChord, j;
      for (var i = 0; i < c.pad.length; i++) pad(g, p.T, p.track, mtof(c.pad[i]), t, m.len, m.padAmp, (i - (c.pad.length - 1) / 2) * 0.22);
      drone(g, p.T, p.track, mtof(c.bass), t, m.len, m.bassAmp);
      if (p.mel === 'phrase') {
        /* 決まった旋律。2巡目ごとに最後の音を休む(同じ形が続きすぎないように) */
        var ph = m.phrase[k], odd = Math.floor(p.ci / m.chords.length) % 2 === 1;
        for (j = 0; j < ph.length; j++) {
          if (odd && j === ph.length - 1) continue;
          p.note(mtof(ph[j][1]), t + ph[j][0], m.noteAmp * (j ? 0.85 : 1), (j - 1) * 0.2);
        }
      } else if (p.mel === 'breath') {
        breath(g, p.T, p.track, mtof(m.breath[k]), t + 1.2, m.len - 1.6, m.breathAmp, k % 2 ? 0.15 : -0.15);
      }
      p.ci++; p.nextChord += m.len;
    }
    if (p.mel !== 'soft') return;
    /* 和音に寄りそう旋律: 隣の音へ少しずつ動き、多くは鳴っている和音の音に寄せる。同じ音を3回続けない */
    while (p.nextNote < until) {
      var tn = p.nextNote, r = p.r;
      if (r() < m.rest) { p.nextNote += 2.5 + r() * 3; continue; }   // 一息つく
      var step = [-1, -1, 1, 1, 0, 2, -2][Math.floor(r() * 7)];
      p.ni += step;
      if (p.ni < 0) p.ni = 1;
      if (p.ni > m.scale.length - 1) p.ni = m.scale.length - 2;
      var cc = m.chords[Math.floor(Math.max(0, tn - p.t0) / m.len) % m.chords.length];   // その時に鳴っている和音
      if (r() < m.snap && !inChord(m.scale[p.ni], cc)) {
        if (p.ni + 1 < m.scale.length && inChord(m.scale[p.ni + 1], cc)) p.ni++;
        else if (p.ni > 0 && inChord(m.scale[p.ni - 1], cc)) p.ni--;
      }
      var note = m.scale[p.ni];
      if (note === p.last && step === 0) { p.ni = p.ni > 0 ? p.ni - 1 : 1; note = m.scale[p.ni]; }
      p.last = note;
      var pan = (r() - 0.5) * 0.6, amp = m.noteAmp * (0.8 + r() * 0.25);
      p.note(mtof(note), tn, amp, pan);
      p.nextNote += m.gap[0] + r() * (m.gap[1] - m.gap[0]);
    }
  };
  function inChord(note, c) { for (var i = 0; i < c.pad.length; i++) if ((c.pad[i] - note) % 12 === 0) return true; return false; }
  Player.prototype.stop = function (t, fade) {
    var p = this;
    if (!p.alive) return;
    p.alive = false;
    var nodes = [p.dry, p.send];
    for (var i = 0; i < nodes.length; i++) {
      var gp = nodes[i].gain;
      try { gp.cancelScheduledValues(t); } catch (e) { /* なし */ }
      gp.setValueAtTime(gp.value, t); gp.linearRampToValueAtTime(0, t + fade);
    }
    var list = p.track.slice();
    for (var k = 0; k < list.length; k++) list[k].kill(t + fade + 0.03);
    if (W && W.setTimeout) W.setTimeout(function () { try { p.dry.disconnect(); p.send.disconnect(); } catch (e) { /* なし */ } }, (fade + 0.6) * 1000);
  };

  /* ── 効果音 ── */
  function scaleOf(g) { return MOODS[g.mood] || MOODS.night; }
  var SFX = {
    /* ボタン: 木を軽くたたく「ぽく」(角を丸く) */
    tap: function (g, T, t) {
      thump(g, T, t, 440, 300, 0.035, 0.26, 0, 0.16);
      noiseHit(g, T, t, { f: 1500, q: 1.2, a: 0.002, d: 0.01, amp: 0.045, len: 0.04, send: 0.1 });
    },
    /* 選ぶ: 「ぽく」と、小さな鈴 */
    select: function (g, T, t) {
      thump(g, T, t, 520, 330, 0.03, 0.18, 0, 0.12);
      bell(g, T, null, mtof(scaleOf(g).select), t + 0.005, 0.1, 0, 0.45);
    },
    /* 占いを開く: 鈴を3つ、和音で */
    open: function (g, T, t) {
      var n = scaleOf(g).open;
      for (var i = 0; i < n.length; i++) bell(g, T, null, mtof(n[i]), t + i * 0.07, 0.09, (i - 1) * 0.3, 0.5);
    },
    /* めくる・切りかえる: 「ふわっ」とした息の音(ゆっくり立ち上がり、低めの帯で、響きを多めに) */
    page: function (g, T, t) {
      noiseHit(g, T, t, { f: 380, f2: 950, q: 0.55, a: 0.07, d: 0.08, amp: 0.16, len: 0.3, send: 0.45 });
    },
    /* 占う: 風が上がって、鈴が順に鳴る */
    run: function (g, T, t) {
      var m = scaleOf(g), n = m.run;
      noiseHit(g, T, t, { f: 900, f2: 5200, q: 1.1, a: 0.25, d: 0.15, amp: 0.09, len: 0.6, send: 0.5 });
      for (var i = 0; i < n.length; i++) bell(g, T, null, mtof(n[i]), t + 0.05 + i * 0.08, 0.075, (i - 2) * 0.2, 0.6);
      thump(g, T, t, 98, 70, 0.45, 0.14, 0, 0.4);
    },
    /* 入力が足りない: 低く短く一つ */
    nope: function (g, T, t) { thump(g, T, t, 300, 220, 0.05, 0.22, 0, 0.1); },
    /* タロットを混ぜる: 紙の束を2回はじく */
    shuffle: function (g, T, t) {
      var at = [0.02, 0.08, 0.13, 0.19, 0.24, 0.29, 0.62, 0.68, 0.73, 0.79, 0.84, 0.89];
      for (var i = 0; i < at.length; i++) noiseHit(g, T, t + at[i], { f: 2400 + (i % 3) * 400, q: 1.5, a: 0.002, d: 0.008 + (i % 4) * 0.002, amp: 0.1 + (i % 3) * 0.03, len: 0.03, pan: ((i % 5) - 2) * 0.12, send: 0.2 });
      thump(g, T, t + 1.02, 170, 120, 0.05, 0.16, 0, 0.15);
    },
    /* タロットをめくる: 「ぱさっ」 */
    flip: function (g, T, t) {
      noiseHit(g, T, t, { f: 2600, f2: 1300, q: 0.7, a: 0.004, d: 0.035, amp: 0.26, len: 0.12, send: 0.2 });
      thump(g, T, t + 0.01, 160, 120, 0.04, 0.16, 0, 0.1);
    },
    /* 易の線(筮竹): 木の棒が軽く当たる「からっ」 */
    yarrow: function (g, T, t) {
      for (var i = 0; i < 3; i++) {
        thump(g, T, t + i * 0.035, 1100 + i * 130, 900 + i * 110, 0.012, 0.18, (i - 1) * 0.25, 0.2);
        noiseHit(g, T, t + i * 0.035, { f: 3200, q: 2, a: 0.001, d: 0.006, amp: 0.09, len: 0.02, send: 0.15 });
      }
    },
    /* 易の線(硬貨): 「ちりん」を2つ */
    coin: function (g, T, t) {
      coin(g, T, t, 980, 0.12, -0.2);
      coin(g, T, t + 0.06, 1170, 0.09, 0.2);
      noiseHit(g, T, t, { f: 4000, q: 2, a: 0.001, d: 0.004, amp: 0.05, len: 0.02, send: 0.1 });
    },
    /* 結果が出た: 鈴の和音と、ふわっと広がる帯 */
    reveal: function (g, T, t) {
      var m = scaleOf(g), n = m.reveal, ctx = g.ctx;
      for (var i = 0; i < n.length; i++) bell(g, T, null, mtof(n[i]), t + i * 0.09, 0.07, (i - 1) * 0.35, 0.6);
      for (var k = 0; k < m.revealPad.length; k++) {
        var v = voice(g, T, 0.7, (k - 0.5) * 0.4, null), lp = v.add(ctx.createBiquadFilter());
        lp.type = 'lowpass'; lp.frequency.value = 1200; lp.Q.value = 0.3;
        var e = v.add(ctx.createGain());
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.05, t + 0.45); e.gain.linearRampToValueAtTime(0, t + 2.2);
        var o = osc(ctx, g, mtof(m.revealPad[k]), 'warm'); o.connect(lp); lp.connect(e); e.connect(v.input);
        v.start(o, t, t + 2.3);
      }
    }
  };
  /* 効果音の長さの目安(試験で「鳴り終わる」ことを確かめるため) */
  var SFX_LEN = { tap: 0.4, select: 3.2, open: 3.4, page: 0.9, run: 3.6, nope: 0.6, shuffle: 1.6, flip: 0.6, yarrow: 0.5, coin: 1, reveal: 3.4 };

  /* ── 端末で鳴らす ── */
  var vols = { music: DEFAULT_VOL, sfx: DEFAULT_VOL };
  var ctx = null, g = null, player = null, timer = null, unlocked = false, mood = 'night', seed = 1, last = {}, hidden = false, played = [];
  var nPlayed = 0;   // これまでに鳴らした効果音の数(試験で、ある時からあとの音を切り出すため)
  var pend = [];   // 遅らせて鳴らす効果音の記録 { t: 鳴り始め, end, v: [声] }

  function sceneOf(id) { return id && EAST[id] ? 'east' : 'night'; }
  function want() { return vols.music > 0 || vols.sfx > 0; }
  function ensure() {
    if (ctx || !AC || !unlocked || !want()) return !!ctx;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    g = new Graph(ctx);
    g.mood = mood;
    g.bus.music.vol.gain.value = volGain(vols.music);
    g.bus.sfx.vol.gain.value = volGain(vols.sfx);
    timer = W.setInterval(tick, TICK);
    return true;
  }
  function resume() { if (ctx && !hidden && ctx.state !== 'running' && ctx.resume) { try { ctx.resume(); } catch (e) { /* なし */ } } }
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    if (player) player.pump(ctx.currentTime + LOOK);
  }
  function startMusic(fadeIn) {
    if (!ctx || player || vols.music <= 0) return;
    player = new Player(g, mood, ctx.currentTime + 0.05, seed++, fadeIn);
    tick();
  }
  function stopMusic(fade) {
    if (!player) return;
    player.stop(ctx.currentTime, fade);
    player = null;
  }
  function setGain(kind) {
    if (!g) return;
    var gp = g.bus[kind].vol.gain, t = ctx.currentTime;
    try { gp.cancelScheduledValues(t); } catch (e) { /* なし */ }
    gp.setValueAtTime(gp.value, t);
    gp.linearRampToValueAtTime(volGain(vols[kind]), t + (vols[kind] > 0 ? 0.08 : FADE_STOP));
  }

  var S = {
    MOODS: MOODS, SFX_NAMES: Object.keys(SFX), SFX_LEN: SFX_LEN, DEFAULT_VOL: DEFAULT_VOL,
    volGain: volGain, sceneOf: sceneOf,
    /* 保存してある設定から音量を入れる(音は作らない) */
    configure: function (s) {
      var m = clampVol(s && s.musicVol != null ? s.musicVol : DEFAULT_VOL), x = clampVol(s && s.sfxVol != null ? s.sfxVol : DEFAULT_VOL);
      var musicWas = vols.music;
      vols.music = m; vols.sfx = x;
      if (!ctx) return;
      setGain('music'); setGain('sfx');
      if (m === 0 && musicWas > 0) stopMusic(FADE_STOP);
      if (m > 0 && !player && unlocked) startMusic();
    },
    /* 画面に触れた(最初の一回で鳴らしはじめる) */
    unlock: function () {
      unlocked = true;
      if (!ensure()) return;
      resume();
      if (vols.music > 0 && !player) startMusic();
    },
    /* 音量のつまみ(つまみの値を先に入れてから鳴らす)。commit が false(つまみを動かしている途中)なら、音楽を鳴らし始めない。
       0 へ動かすつもりの指が、途中の値で音楽を鳴らし始めないように。鳴らし始めるのは指を離したとき(change) */
    setVolume: function (kind, v, commit) {
      if (kind !== 'music' && kind !== 'sfx') return;
      var was = vols[kind];
      vols[kind] = clampVol(v);
      unlocked = true;
      if (!ensure()) return;
      resume();
      setGain(kind);
      if (kind === 'music') {
        if (vols.music === 0 && was > 0) stopMusic(FADE_STOP);
        else if (vols.music > 0 && !player && commit !== false) startMusic(1.2);
      }
    },
    /* 効果音を鳴らす(delay 秒あと)。同じ音を 40ms 以内に重ねない */
    play: function (name, delay) {
      if (!SFX[name] || vols.sfx <= 0 || !unlocked || hidden) return false;
      if (!ensure()) return false;
      resume();
      var t = ctx.currentTime + 0.01 + (delay > 0 ? delay : 0);
      if (last[name] && Math.abs(t - last[name]) < 0.04) return false;
      last[name] = t;
      var rec = { t: t, end: t + (SFX_LEN[name] || 1), v: [] };
      g.rec = rec;
      try { SFX[name](g, g.bus.sfx, t); } finally { g.rec = null; }
      var now = ctx.currentTime;
      pend = pend.filter(function (x) { return x.end > now; });
      if (delay > 0.02) pend.push(rec);
      played.push(name); if (played.length > 40) played.shift();
      nPlayed++;
      return true;
    },
    /* 画面を移った: まだ鳴り始めていない、遅らせた効果音を止める(前の画面の めくる・線・結果の音が、次の画面で鳴らないように) */
    hush: function () {
      if (!ctx) return 0;
      var now = ctx.currentTime, n = 0;
      pend = pend.filter(function (x) {
        if (x.t > now + 0.03) { for (var i = 0; i < x.v.length; i++) x.v[i].kill(now); n++; return false; }
        return x.end > now;
      });
      return n;
    },
    /* 画面の雰囲気(占いの id。無いときは夜) */
    scene: function (id) {
      var m = sceneOf(id);
      if (m === mood) return;
      mood = m;
      if (g) g.mood = m;
      if (!ctx || !player) return;
      player.stop(ctx.currentTime, FADE_MOOD);
      player = new Player(g, m, ctx.currentTime + 0.05, seed++);
      tick();
    },
    /* 画面が隠れた・戻った */
    visibility: function (isHidden) {
      hidden = !!isHidden;
      if (!ctx) return;
      if (hidden) { if (ctx.suspend) { try { ctx.suspend(); } catch (e) { /* なし */ } } }
      else if (unlocked && want()) resume();
    },
    /* 試験のための今のようす */
    state: function () {
      return {
        ctx: ctx ? ctx.state : 'none', unlocked: unlocked, hidden: hidden, music: vols.music, sfx: vols.sfx, mood: mood,
        playing: !!player, playerMood: player ? player.mood : null, voices: player ? player.track.length : 0,
        musicGain: g ? g.bus.music.vol.gain.value : null, sfxGain: g ? g.bus.sfx.vol.gain.value : null, played: played.slice(), nPlayed: nPlayed
      };
    },
    /* 試験のため: 端末で鳴らさずに音を作って返す(OfflineAudioContext)。
       o = { secs, mood, music(0〜100), sfx(0〜100), events: [[秒, 効果音の名前], …], seed, sr } */
    render: function (o) {
      if (!OAC) return Promise.reject(new Error('no OfflineAudioContext'));
      var sr = o.sr || 44100, oc = new OAC(2, Math.ceil(sr * o.secs), sr), og = new Graph(oc);
      og.mood = o.mood || 'night';
      if (o.melody) og.melody = o.melody;   // 旋律の形を試すとき
      og.bus.music.vol.gain.value = volGain(o.music || 0);
      og.bus.sfx.vol.gain.value = volGain(o.sfx || 0);
      if (o.music > 0 && o.mood) { var p = new Player(og, o.mood, 0, o.seed || 1, o.fadeIn); p.pump(o.secs); }
      var ev = o.events || [];
      for (var i = 0; i < ev.length; i++) if (o.sfx > 0 && SFX[ev[i][1]]) SFX[ev[i][1]](og, og.bus.sfx, ev[i][0]);
      return new Promise(function (res, rej) {
        oc.oncomplete = function (e) { res(e.renderedBuffer); };
        var pr = oc.startRendering();
        if (pr && pr.then) pr.then(res, rej);
      });
    }
  };

  /* 画面に触れたら鳴らしはじめる。音量のつまみに触れたときは、つまみのほうで値を入れてから鳴らす */
  if (W && W.document && W.addEventListener) {
    var first = function (e) {
      var tg = e && e.target;
      if (tg && tg.tagName === 'INPUT' && tg.type === 'range') return;
      S.unlock();
    };
    ['pointerdown', 'touchend', 'mousedown', 'keydown', 'click'].forEach(function (ev) { W.document.addEventListener(ev, first, true); });
    W.document.addEventListener('visibilitychange', function () { S.visibility(W.document.hidden); });
    W.addEventListener('pagehide', function () { S.visibility(true); });
    W.addEventListener('pageshow', function () { S.visibility(W.document.hidden); });
    /* ボタンの音(決まった場所の音は、その部品が鳴らす) */
    W.document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('button, a, summary, input[type=checkbox]') : null;
      if (!el || el.disabled) return;
      var cl = el.classList || { contains: function () { return false; } };
      if (el.id === 'runBtn' || cl.contains('tr-btn')) return;
      var name = 'tap';
      if (cl.contains('emblem')) name = 'open';
      else if (cl.contains('chip')) name = 'select';
      else if (cl.contains('len') || cl.contains('tab') || el.id === 'gNext' || el.id === 'gPrev' || el.tagName === 'SUMMARY') name = 'page';
      S.play(name);
    }, false);
  }
  return S;
});
