/* そよぎ式・複合占い 設定の「記録をファイルに保存」と「ファイルから戻す」(案12。0.5.8)
   ・生まれの情報・履歴・メモ・設定を1つの JSON ファイルにして、端末の中で作ってダウンロードさせる。通信しない。
   ・保存の前に、ファイルに生年月日が入ることをやさしく知らせる(「保存する」を押すまで作らない)。
   ・戻すときは中身を確かめ、「いまの記録に足す」か「置き換える」かを選ぶ。置き換えは、もう一度確かめてから。
   ・組み立ては core/backup.js。ここは画面だけ。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。インラインの style 属性も使わない。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, B = window.FukugoBackup;
  var t = I.t, esc = A.esc, $ = A.$, on = A.on;

  A.backupHtml = function () {
    return '<h3 class="sub-h">' + esc(t('ui.bkHeading')) + '</h3>' +
      '<p class="note">' + esc(t('ui.bkLead')) + '</p>' +
      '<div class="bk-box" id="bkBox">' +
        '<button class="btn sub" id="bkSave" type="button">' + esc(t('ui.bkSave')) + '</button>' +
        '<div class="bk-step hidden" id="bkWarn"><p>' + esc(t('ui.bkWarn')) + '</p>' +
          '<button class="btn" id="bkSaveGo" type="button">' + esc(t('ui.bkSaveGo')) + '</button>' +
          '<button class="link-btn" id="bkSaveNo" type="button">' + esc(t('ui.bkCancel')) + '</button></div>' +
        '<button class="btn sub" id="bkLoad" type="button">' + esc(t('ui.bkLoad')) + '</button>' +
        '<input class="hidden" id="bkFile" type="file" accept=".json,application/json" aria-label="' + esc(t('ui.bkLoad')) + '">' +
        '<div class="bk-step hidden" id="bkRestore"></div>' +
        '<p class="form-err" id="bkMsg" role="alert"></p>' +
      '</div>';
  };

  A.backupMount = function (main) {
    var checked = null;
    function msg(key, v, ok) { var el = $('bkMsg'); if (el) { el.textContent = key ? t(key, v || undefined) : ''; el.className = 'form-err' + (ok ? ' ok' : ''); } }
    function show(id, yes) { var el = $(id); if (el) el.classList.toggle('hidden', !yes); }
    function closeRestore() { checked = null; show('bkRestore', false); $('bkRestore').innerHTML = ''; }

    /* ── 保存 ── */
    on($('bkSave'), 'click', function () { msg(''); show('bkWarn', true); show('bkSave', false); });
    on($('bkSaveNo'), 'click', function () { show('bkWarn', false); show('bkSave', true); });
    on($('bkSaveGo'), 'click', function () {
      try {
        var now = Date.now();
        var text = JSON.stringify(B.make(now));
        /* Play 版(Android アプリ)の WebView はダウンロードを受け取れないので、共有の画面で保存先を選んでもらう(android_src/native.js)。
           ok・閉じた=知らせは出さない(送り先のアプリが知らせる。「ダウンロードの場所を見て」は当てはまらない)・書けない=失敗 */
        if (window.FukugoNative && window.FukugoNative.isNative) {
          window.FukugoNative.saveFile(B.fileName(now), text, t('ui.bkSave'), function (r) { msg(r === 'fail' ? 'ui.bkSaveFail' : ''); });
          show('bkWarn', false); show('bkSave', true);
          return;
        }
        var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        var a = document.createElement('a');
        a.href = url; a.download = B.fileName(now); a.className = 'hidden';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); try { URL.revokeObjectURL(url); } catch (e) { /* なし */ } }, 1500);
        msg('ui.bkSaved', null, true);
      } catch (e) {
        msg('ui.bkSaveFail');
        if (window.console) console.error(e);
      }
      show('bkWarn', false); show('bkSave', true);
    });

    /* ── 戻す ── */
    on($('bkLoad'), 'click', function () { msg(''); closeRestore(); var f = $('bkFile'); f.value = ''; f.click(); });
    on($('bkFile'), 'change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      if (f.size > B.MAX_BYTES) { msg('ui.bkErr_size'); return; }
      if (!window.FileReader) { msg('ui.bkErr_read'); return; }
      var rd = new FileReader();
      rd.onerror = function () { msg('ui.bkErr_read'); };
      rd.onload = function () { offer(String(rd.result || '')); };
      rd.readAsText(f);
    });
    function offer(text) {
      var c = B.check(text);
      if (!c.ok) { msg('ui.bkErr_' + c.reason); return; }
      checked = c;
      var n = c.counts;
      var html = '<p>' + esc(t('ui.bkFound', { p: n.profiles, h: n.history, m: n.memos, r: n.reviews })) + (n.settings ? esc(t('ui.bkFoundSettings')) : '') + '</p>' +
        (c.skipped ? '<p class="note">' + esc(t('ui.bkSkipped', { n: c.skipped })) + '</p>' : '') +
        '<p class="note">' + esc(t('ui.bkChoose')) + '</p>' +
        '<button class="btn" id="bkMerge" type="button">' + esc(t('ui.bkMerge')) + '</button><p class="note">' + esc(t('ui.bkMergeNote')) + '</p>' +
        '<button class="btn sub" id="bkReplace" type="button">' + esc(t('ui.bkReplace')) + '</button><p class="note">' + esc(t('ui.bkReplaceNote')) + '</p>' +
        '<button class="link-btn" id="bkNo" type="button">' + esc(t('ui.bkCancel')) + '</button>';
      $('bkRestore').innerHTML = html;
      show('bkRestore', true);
      on($('bkNo'), 'click', closeRestore);
      on($('bkMerge'), 'click', function () { run('merge'); });
      on($('bkReplace'), 'click', function () {
        $('bkRestore').innerHTML = '<p>' + esc(t('ui.bkReplaceSure')) + '</p>' +
          '<button class="btn danger" id="bkReplaceGo" type="button">' + esc(t('ui.bkReplaceGo')) + '</button>' +
          '<button class="link-btn" id="bkNo2" type="button">' + esc(t('ui.bkCancel')) + '</button>';
        on($('bkNo2'), 'click', closeRestore);
        on($('bkReplaceGo'), 'click', function () { run('replace'); });
      });
    }
    function run(mode) {
      var c = checked, r;
      try { r = B.apply(c, mode); } catch (e) { msg('ui.bkErr_apply'); closeRestore(); if (window.console) console.error(e); return; }
      closeRestore();
      if (mode === 'replace') { A.start().then(function () { A.toast(t('ui.bkDoneReplace')); }); return; }
      if (r.notAdded > 0) msg('ui.bkDoneMergeFull', { p: r.profiles, h: r.history, n: r.notAdded, max: window.FukugoHistory.MAX }, true);
      else msg('ui.bkDoneMerge', { p: r.profiles, h: r.history }, true);
    }
  };
})();
