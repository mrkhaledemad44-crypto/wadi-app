/* الوادي — النواة: البيانات، التخزين، التنقّل، الشيتات، القفل، النسخ الاحتياطي */
(function () {
  'use strict';

  var NATIVE = (typeof window.WadiNative !== 'undefined');
  var KEY = 'wadi.v1';
  var DEV_PHOTOS = {};

  window.W = {}; // public namespace

  /* ---------------- utilities ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmt(n) {
    n = round2(n);
    var s = Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return (n < 0 ? '-' : '') + s;
  }
  function cash(n) { return fmt(n) + ' ' + (S.settings.currency || 'ج.م'); }
  function intval(v) { var n = parseInt(String(v).replace(/[^\d-]/g, ''), 10); return isNaN(n) ? 0 : n; }
  function numval(v) { var n = parseFloat(String(v).replace(/[^\d.-]/g, '')); return isNaN(n) ? 0 : n; }
  function todayISO() { var d = new Date(); return d.toISOString().slice(0, 10); }
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function dayDiff(iso) {
    var a = new Date(iso + 'T00:00:00'); var b = new Date(todayISO() + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T00:00:00');
    var dd = dayDiff(iso);
    if (dd === 0) return 'اليوم';
    if (dd === 1) return 'أمس';
    var s = d.getDate() + ' ' + MONTHS[d.getMonth()];
    if (d.getFullYear() !== new Date().getFullYear()) s += ' ' + d.getFullYear();
    return s;
  }
  function monthKey(iso) { return (iso || todayISO()).slice(0, 7); }
  function monthLabel(ym) { var p = ym.split('-'); return MONTHS[parseInt(p[1], 10) - 1] + ' ' + p[0]; }
  function shiftMonth(ym, delta) {
    var p = ym.split('-'); var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function firstLetter(name) { return (name || '؟').trim().charAt(0); }

  /* ---------------- state ---------------- */
  var S = null;
  function blank() {
    return {
      v: 1,
      settings: { shop: 'الوادي', currency: 'ج.م', pin: '', bio: false, lowUnits: 6, lowBoxes: 6 },
      products: [], customers: [], invoices: [], payments: [], productions: [], expenses: [], counter: { invoice: 100 }
    };
  }
  function loadState() {
    var raw = null;
    if (NATIVE) { try { raw = WadiNative.loadData(); } catch (e) { raw = null; } }
    else { raw = localStorage.getItem(KEY); }
    var data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (e) { data = null; } }
    S = data && data.settings ? data : blank();
    ['products', 'customers', 'invoices', 'payments', 'productions', 'expenses'].forEach(function (k) { if (!Array.isArray(S[k])) S[k] = []; });
    if (!S.counter) S.counter = { invoice: 100 };
  }
  var saveTimer = null;
  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var raw = JSON.stringify(S);
      if (NATIVE) { try { WadiNative.saveData(raw); } catch (e) { } }
      else { localStorage.setItem(KEY, raw); }
    }, 60);
  }

  /* ---------------- lookups & math ---------------- */
  function product(id) { for (var i = 0; i < S.products.length; i++) if (S.products[i].id === id) return S.products[i]; return null; }
  function customer(id) { for (var i = 0; i < S.customers.length; i++) if (S.customers[i].id === id) return S.customers[i]; return null; }
  function balanceOf(cid) {
    var bal = 0;
    S.invoices.forEach(function (inv) { if (inv.cid === cid) bal += inv.total; });
    S.payments.forEach(function (p) { if (p.cid === cid) bal -= p.amount; });
    return round2(bal);
  }
  function totalOwed() { var t = 0; S.customers.forEach(function (c) { var b = balanceOf(c.id); if (b > 0) t += b; }); return round2(t); }
  function debtorCount() { return S.customers.filter(function (c) { return balanceOf(c.id) > 0; }).length; }
  function lastPayment(cid) {
    var best = null;
    S.payments.forEach(function (p) { if (p.cid === cid && (!best || p.date > best.date)) best = p; });
    return best;
  }
  function isLow(p) { var u = S.settings.lowUnits, b = S.settings.lowBoxes; return (p.units <= u && p.units > 0) || (p.boxes <= b && p.boxes > 0); }
  function isOut(p) { return p.units <= 0 && p.boxes <= 0; }
  function monthStats(ym) {
    var sales = 0, cogs = 0, exp = 0, prod = 0, byProduct = {};
    S.invoices.forEach(function (inv) {
      if (monthKey(inv.date) !== ym) return;
      sales += inv.total;
      inv.items.forEach(function (it) {
        var c = it.cost * it.qty; cogs += c;
        var rec = byProduct[it.pid] || (byProduct[it.pid] = { name: it.name, profit: 0, qty: 0 });
        rec.profit += it.price * it.qty - c; rec.qty += it.qty;
      });
    });
    S.expenses.forEach(function (e) { if (monthKey(e.date) === ym) exp += e.amount; });
    S.productions.forEach(function (p) { if (monthKey(p.date) === ym) prod += p.cost; });
    var top = Object.keys(byProduct).map(function (k) { return byProduct[k]; }).sort(function (a, b) { return b.profit - a.profit; }).slice(0, 4);
    return { sales: round2(sales), cogs: round2(cogs), expenses: round2(exp), production: round2(prod), net: round2(sales - cogs - exp), top: top };
  }
  function stockValue() { var v = 0; S.products.forEach(function (p) { v += p.units * p.cost; }); return round2(v); }

  /* ---------------- photos ---------------- */
  var photoCache = {};
  function savePhotoFile(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1000, w = img.width, h = img.height;
        if (w > max || h > max) { var r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        var dataUrl = c.toDataURL('image/jpeg', 0.62);
        var b64 = dataUrl.split(',')[1];
        var id = uid('ph');
        photoCache[id] = dataUrl;
        if (NATIVE) { try { WadiNative.savePhoto(id, b64); } catch (e) { } }
        else { DEV_PHOTOS[id] = dataUrl; try { localStorage.setItem('wadi.photos', JSON.stringify(DEV_PHOTOS)); } catch (e) { } }
        cb(id);
      };
      img.onerror = function () { cb(null); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
  function photoSrc(id) {
    if (!id) return '';
    if (photoCache[id]) return photoCache[id];
    if (NATIVE) {
      try { var b = WadiNative.loadPhoto(id); if (b) { photoCache[id] = 'data:image/jpeg;base64,' + b; return photoCache[id]; } } catch (e) { }
      return '';
    }
    if (!Object.keys(DEV_PHOTOS).length) { try { DEV_PHOTOS = JSON.parse(localStorage.getItem('wadi.photos') || '{}'); } catch (e) { } }
    return DEV_PHOTOS[id] || '';
  }
  function deletePhoto(id) { if (!id) return; delete photoCache[id]; if (NATIVE) { try { WadiNative.deletePhoto(id); } catch (e) { } } else { delete DEV_PHOTOS[id]; } }

  /* ---------------- toast / confirm ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  function confirmBox(opts, onYes) {
    var m = el('<div class="mask"></div>');
    var s = el('<div class="sheet" style="border-radius:22px;margin:auto;max-width:340px;transform:none;position:fixed;top:50%;left:50%;right:auto;bottom:auto;width:88%;translate:-50% -50%;max-height:none">' +
      '<div class="sb" style="padding:18px"><div style="font-size:15px;font-weight:800;margin-bottom:6px">' + esc(opts.title || 'تأكيد') + '</div>' +
      '<div style="font-size:12.5px;color:#5b5450;line-height:1.6">' + (opts.html || esc(opts.body || '')) + '</div>' +
      '<div class="acts"><button class="btn g" data-no>إلغاء</button><button class="btn ' + (opts.danger ? 'd' : 'p') + '" data-yes>' + esc(opts.yes || 'تمام') + '</button></div></div></div>');
    document.body.appendChild(m); document.body.appendChild(s);
    requestAnimationFrame(function () { m.classList.add('on'); });
    function close() { m.remove(); s.remove(); }
    m.onclick = close;
    $('[data-no]', s).onclick = close;
    $('[data-yes]', s).onclick = function () { close(); onYes(); };
  }

  /* ---------------- sheets ---------------- */
  var sheetStack = [];
  function openSheet(opts) {
    var mask = el('<div class="mask"></div>');
    var sheet = el('<div class="sheet"><div class="grab"></div><div class="sh"><h3>' + esc(opts.title || '') + '</h3>' +
      '<button class="ico" data-close style="width:30px;height:30px;border-radius:10px">✕</button></div><div class="sb"></div></div>');
    $('.sb', sheet).innerHTML = opts.body || '';
    document.body.appendChild(mask); document.body.appendChild(sheet);
    requestAnimationFrame(function () { mask.classList.add('on'); sheet.classList.add('on'); });
    var entry = { mask: mask, sheet: sheet, onClose: opts.onClose };
    sheetStack.push(entry);
    function close() {
      mask.classList.remove('on'); sheet.classList.remove('on');
      setTimeout(function () { mask.remove(); sheet.remove(); }, 220);
      sheetStack = sheetStack.filter(function (e) { return e !== entry; });
      if (opts.onClose) opts.onClose();
    }
    mask.onclick = close;
    $('[data-close]', sheet).onclick = close;
    entry.close = close;
    if (opts.onMount) opts.onMount(sheet, close);
    return { root: sheet, close: close };
  }
  function closeTopSheet() { if (sheetStack.length) sheetStack[sheetStack.length - 1].close(); }

  /* ---------------- router ---------------- */
  var current = null, currentParam = null, navStack = [];
  function go(name, param, opts) {
    opts = opts || {};
    if (current && !opts.replace) navStack.push({ name: current, param: currentParam });
    current = name; currentParam = param || null;
    render();
    var v = $('#view'); if (v) v.scrollTop = 0;
  }
  function back() {
    var prev = navStack.pop();
    if (prev) { current = prev.name; currentParam = prev.param; render(); }
    else { current = 'home'; currentParam = null; render(); }
  }
  function rerender() { render(); }
  function render() {
    var screen = (window.SCREENS || {})[current];
    if (!screen) { current = 'home'; screen = window.SCREENS.home; }
    var ctx = screen(currentParam);
    $('#chrome').innerHTML = ctx.header || '';
    $('#view').innerHTML = ctx.body || '';
    $('#view').className = ctx.tabs ? 'with-tabs' : '';
    var tabsHtml = ctx.tabs ? '<div class="tabs">' + [
      ['home', 'الرئيسية', 'i-home'], ['stock', 'المخزون', 'i-box'], ['customers', 'العملاء', 'i-users'], ['accounts', 'الحسابات', 'i-chart']
    ].map(function (t) {
      return '<button class="tab ' + (current === t[0] ? 'on' : '') + '" data-tab="' + t[0] + '"><svg width="21" height="21"><use href="#' + t[2] + '"/></svg><span>' + t[1] + '</span></button>';
    }).join('') + '</div>' : '';
    $('#tabs').innerHTML = tabsHtml;
    var fab = $('#fab-host'); if (fab) fab.remove();
    if (ctx.fab) { var f = el(ctx.fab); document.getElementById('app').appendChild(f); }
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      b.onclick = function () { navStack = []; current = b.getAttribute('data-tab'); currentParam = null; render(); $('#view').scrollTop = 0; };
    });
    if (ctx.onMount) ctx.onMount();
    window.scrollTo(0, 0);
  }

  /* ---------------- lock ---------------- */
  var unlocked = false, hiddenAt = 0;
  function hasLock() { return !!(S.settings.pin && S.settings.pin.length >= 4); }
  function showLock() {
    var box = $('#lock'); box.hidden = false; box.innerHTML = '';
    var entered = '';
    var bioBtn = (S.settings.bio && NATIVE && WadiNative.isBiometricReady && WadiNative.isBiometricReady() === '1')
      ? '<button class="act" data-bio style="grid-column:1 / -1;background:#eaf2ee;border-radius:14px;height:44px;color:#1f6b52;font-weight:800;font-size:13px">فتح بالبصمة</button>' : '';
    box.innerHTML =
      '<div class="logo"><img src="logo.png" alt="" style="width:64px;height:64px;object-fit:contain"></div>' +
      '<h2>مخزون وحسابات الوادي</h2>' +
      '<p>ادخل الرقم السري</p>' +
      '<div class="dots" id="dots"></div>' +
      '<div class="err" id="lerr"></div>' +
      '<div class="pad" id="pad">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-k="' + n + '">' + n + '</button>'; }).join('') +
      '<span></span><button data-k="0">0</button><button data-k="del">⌫</button></div>' +
      (bioBtn ? '<button class="btn g" style="margin-top:14px;max-width:240px" data-bio>فتح بالبصمة</button>' : '');
    function paint() {
      var len = Math.max(4, entered.length);
      var dots = '';
      for (var i = 0; i < len; i++) dots += '<i class="' + (i < entered.length ? 'on' : '') + '"></i>';
      $('#dots', box).innerHTML = dots;
    }
    paint();
    function tryUnlock() {
      if (entered === S.settings.pin) { unlocked = true; box.hidden = true; return; }
      entered = ''; paint();
      $('#lerr', box).textContent = 'الرقم غلط، جرب تاني';
      box.classList.add('shake'); setTimeout(function () { box.classList.remove('shake'); }, 320);
    }
    box.querySelectorAll('[data-k]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-k');
        if (k === 'del') { entered = entered.slice(0, -1); paint(); return; }
        if (entered.length >= 6) return;
        entered += k; paint();
        if (entered.length >= (S.settings.pin || '').length) setTimeout(tryUnlock, 120);
      };
    });
    var bio = box.querySelector('[data-bio]');
    if (bio) bio.onclick = function () { WadiNative.requestFingerprint(); };
    window.onBio = function (ok) {
      if (ok) { unlocked = true; $('#lock').hidden = true; }
      else { toast('البصمة مش متطابقة'); }
    };
    if (S.settings.bio && NATIVE && !bio) toast('مفيش بصمة مسجلة على الموبايل');
  }
  function lockNow() { if (hasLock()) { unlocked = false; showLock(); } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); }
    else if (hiddenAt && Date.now() - hiddenAt > 45000 && hasLock()) { lockNow(); }
  });

  /* ---------------- backup ---------------- */
  function exportBackup() {
    save();
    setTimeout(function () {
      if (NATIVE) { try { WadiNative.exportBackup(); } catch (e) { toast('مش عارف أعمل النسخة'); } }
      else {
        var blob = new Blob([JSON.stringify({ data: S, photos: DEV_PHOTOS }, null, 1)], { type: 'application/json' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = 'wadi-backup-' + todayISO() + '.json'; a.click();
      }
    }, 250);
  }
  function importBackup() {
    if (NATIVE) { try { WadiNative.importBackup(); } catch (e) { toast('مش عارف أقرا الملف'); } return; }
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var obj = JSON.parse(r.result);
          var data = obj.data || obj;
          if (!data.settings) throw 0;
          S = data; DEV_PHOTOS = obj.photos || {}; save(); render(); toast('تم استيراد النسخة');
        } catch (e) { toast('الملف مش نسخة صحيحة'); }
      };
      r.readAsText(f);
    };
    inp.click();
  }
  window.onExport = function (ok, msg) { toast(ok ? 'اتحفظت النسخة الاحتياطية' : (msg || 'اتلغت')); };
  window.onImport = function (ok, msg) {
    if (!ok) { toast(msg || 'الملف مش نسخة صحيحة'); return; }
    loadState(); photoCache = {}; navStack = []; current = 'home'; render();
    toast('رجعت البيانات من النسخة');
  };

  /* ---------------- expose ---------------- */
  window.W = {
    get S() { return S; }, save: save, loadState: loadState,
    $: $, el: el, esc: esc, uid: uid, fmt: fmt, cash: cash, round2: round2, intval: intval, numval: numval,
    fmtDate: fmtDate, todayISO: todayISO, monthKey: monthKey, monthLabel: monthLabel, shiftMonth: shiftMonth,
    firstLetter: firstLetter,
    product: product, customer: customer, balanceOf: balanceOf, totalOwed: totalOwed, debtorCount: debtorCount,
    lastPayment: lastPayment, isLow: isLow, isOut: isOut, monthStats: monthStats, stockValue: stockValue,
    savePhotoFile: savePhotoFile, photoSrc: photoSrc, deletePhoto: deletePhoto,
    toast: toast, confirmBox: confirmBox, openSheet: openSheet, closeTopSheet: closeTopSheet,
    go: go, back: back, render: render, rerender: rerender,
    showLock: showLock, lockNow: lockNow, hasLock: hasLock,
    exportBackup: exportBackup, importBackup: importBackup, NATIVE: NATIVE
  };

  /* ---------------- boot ---------------- */
  window.handleBack = function () {
    if (sheetStack.length) { closeTopSheet(); return true; }
    if (navStack.length) { back(); return true; }
    return false;
  };

  document.addEventListener('DOMContentLoaded', function () {
    loadState();
    current = 'home'; currentParam = null;
    render();
    if (hasLock()) { unlocked = false; showLock(); }
    document.addEventListener('backbutton', function () { if (sheetStack.length) closeTopSheet(); else if (navStack.length) back(); }, false);
  });
})();
