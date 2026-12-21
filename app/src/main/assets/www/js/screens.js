/* الوادي — الشاشات: الرئيسية، المخزون، الصنف، الإنتاج */
(function () {
  'use strict';
  var W = window.W;
  var SCREENS = window.SCREENS = window.SCREENS || {};
  function st() { return W.S; }
  function esc(s) { return W.esc(s); }
  function icon(id, size) { return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '"><use href="#' + id + '"/></svg>'; }
  function cash(n) { return W.cash(n); }
  function fmt(n) { return W.fmt(n); }
  W.icon = icon;

  function header(o) {
    return '<div class="top">' +
      (o.back ? '<button class="ico" onclick="W.back()">' + icon('i-back', 18) + '</button>' : '') +
      '<div class="grow"><h1>' + esc(o.title || '') + '</h1>' + (o.sub ? '<div class="sub">' + o.sub + '</div>' : '') + '</div>' +
      (o.actions || '') + '</div>';
  }
  W.header = header;

  /* ================= الرئيسية ================= */
  SCREENS.home = function () {
    var s = st(), ym = W.monthKey(W.todayISO()), m = W.monthStats(ym);
    var owed = W.totalOwed(), debtors = W.debtorCount();
    var lastPay = null;
    s.payments.forEach(function (p) { if (!lastPay || p.date > lastPay.date) lastPay = p; });
    var recent = s.invoices.slice().sort(function (a, b) { return (b.date + b.no) < (a.date + a.no) ? -1 : 1; }).slice(0, 3);
    var low = s.products.filter(function (p) { return W.isLow(p) || W.isOut(p); }).slice(0, 3);

    var h = header({
      title: s.settings.shop || 'الوادي', sub: 'مخزون وحسابات',
      actions: '<button class="ico" onclick="W.go(\'settings\')">' + icon('i-gear', 18) + '</button>'
    });

    var b = '';
    b += '<div class="hero"><div class="k">اللي ليك عند العملاء</div>' +
      '<div class="v"><b class="num">' + fmt(owed) + '</b><span>' + esc(s.settings.currency) + '</span></div>' +
      '<div class="n">' + (debtors ? debtors + ' عملاء عليهم فلوس' : 'مفيش فلوس على حد') +
      (lastPay ? ' · آخر دفعة ' + W.fmtDate(lastPay.date) : '') + '</div></div>';

    b += '<div class="grid2">' +
      '<div class="card mini"><div class="lbl">مبيعات الشهر</div><div class="v num">' + cash(m.sales) + '</div></div>' +
      '<div class="card mini"><div class="lbl">مكسب الشهر</div><div class="v num" style="color:' + (m.net >= 0 ? '#1f6b52' : '#b3412f') + '">' + cash(m.net) + '</div></div>' +
      '</div>';

    b += '<div class="grid3">' +
      qa('invoice', 'فاتورة', 'i-file') + qa('payment', 'دفعة', 'i-cash') +
      qa('production', 'إنتاج', 'i-factory') + qa('expense', 'مصروف', 'i-tag') + '</div>';

    b += '<div class="sec"><h2>آخر الفواتير</h2><a onclick="W.go(\'customers\')">الكل</a></div>';
    if (!recent.length) {
      b += '<div class="card"><div class="empty"><b>مفيش فواتير لسه</b>ابدأ بفاتورة جديدة من الزرار اللي فوق</div></div>';
    } else {
      b += '<div class="card tight">' + recent.map(function (inv) {
        var c = W.customer(inv.cid);
        return '<button class="row" onclick="W.openInvoice(\'' + inv.id + '\')">' +
          '<div class="av">' + icon('i-file', 18) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(c ? c.name : 'عميل') + '</div>' +
          '<div class="mt">' + (inv.no ? 'فاتورة ' + inv.no + ' · ' : '') + W.fmtDate(inv.date) + '</div></div>' +
          '<div class="amt pos num">' + fmt(inv.total) + '</div></button>';
      }).join('') + '</div>';
    }

    b += '<div class="sec"><h2>أصناف قربت تخلص</h2><a onclick="W.go(\'stock\')">المخزون</a></div>';
    if (!low.length) {
      b += '<div class="card"><div class="empty"><b>المخزون تمام</b>مفيش صنف قرب يخلص</div></div>';
    } else {
      b += '<div class="card tight">' + low.map(function (p) {
        var out = W.isOut(p);
        return '<button class="row" onclick="W.go(\'product\',\'' + p.id + '\')">' +
          '<div class="av warm">' + icon('i-box', 18) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(p.name) + '</div><div class="mt">' + p.units + ' قطعة · ' + p.boxes + ' علبة</div></div>' +
          '<span class="badge ' + (out ? 'out' : 'warn') + '">' + (out ? 'خلص' : 'قرب يخلص') + '</span></button>';
      }).join('') + '</div>';
    }
    b += '<div class="note" style="margin:14px 2px 0">الأرقام بتتحدث لوحدها مع كل فاتورة ودفعة وإنتاج ومصروف.</div>';
    return { header: h, body: b, tabs: true };
  };
  function qa(target, label, ic) {
    var act = { invoice: 'W.newInvoice()', payment: 'W.pickCustomerForPayment()', production: 'W.go(\'production\')', expense: 'W.expenseSheet()' }[target];
    return '<button class="qa" onclick="' + act + '">' + icon(ic, 20) + '<div class="t">' + label + '</div></button>';
  }

  /* ================= المخزون ================= */
  var stockFilter = 'all', stockQuery = '';
  SCREENS.stock = function () {
    var s = st();
    var list = s.products.filter(function (p) {
      if (stockQuery && p.name.indexOf(stockQuery) < 0) return false;
      if (stockFilter === 'low') return W.isLow(p);
      if (stockFilter === 'out') return W.isOut(p);
      return true;
    });
    var counts = {
      all: s.products.length,
      low: s.products.filter(W.isLow).length,
      out: s.products.filter(W.isOut).length
    };
    var h = header({
      title: 'المخزون', sub: s.products.length + ' صنف · قيمة المخزون ' + cash(W.stockValue()),
      actions: '<button class="link" onclick="W.productSheet()">+ صنف جديد</button>'
    });
    var b = '<div class="search">' + icon('i-box', 16) + '<input id="q" placeholder="دور على صنف..." value="' + esc(stockQuery) + '"></div>' +
      '<div class="chips">' +
      chip('all', 'الكل ' + counts.all) + chip('low', 'قرب يخلص ' + counts.low) + chip('out', 'خلص ' + counts.out) + '</div>';
    if (!list.length) {
      b += '<div class="card" style="margin-top:12px"><div class="empty"><b>' + (s.products.length ? 'مفيش نتايج' : 'مفيش أصناف لسه') + '</b>' +
        (s.products.length ? 'جرب كلمة تانية' : 'ضيف أول صنف من «+ صنف جديد»') + '</div></div>';
    } else {
      b += '<div class="card tight" style="margin-top:12px">' + list.map(function (p) {
        var out = W.isOut(p), low = W.isLow(p);
        return '<button class="row" onclick="W.go(\'product\',\'' + p.id + '\')">' +
          '<div class="av">' + icon('i-box', 18) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(p.name) + '</div>' +
          '<div class="mt">' + p.units + ' قطعة · ' + p.boxes + ' علبة</div></div>' +
          (out ? '<span class="badge out">خلص</span>' : low ? '<span class="badge warn">قرب يخلص</span>' : '') +
          '<div class="amt num" style="margin-right:6px">' + fmt(p.price) + '</div></button>';
      }).join('') + '</div>';
    }
    return {
      header: h, body: b, tabs: true,
      onMount: function () {
        var q = W.$('#q');
        if (q) q.oninput = function () { stockQuery = this.value; W.rerender(); var n = W.$('#q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
      }
    };
  };
  function chip(key, label) {
    return '<button class="chip ' + (stockFilter === key ? 'on' : '') + '" onclick="W.setStockFilter(\'' + key + '\')">' + label + '</button>';
  }
  W.setStockFilter = function (k) { stockFilter = k; W.rerender(); };

  /* ================= تفاصيل الصنف ================= */
  SCREENS.product = function (id) {
    var p = W.product(id);
    if (!p) { return { header: header({ title: 'الصنف', back: true }), body: '<div class="empty">الصنف مش موجود</div>' }; }
    var h = header({
      title: p.name, sub: 'سعر البيع ' + cash(p.price), back: true,
      actions: '<button class="link" onclick="W.productSheet(\'' + p.id + '\')">تعديل</button>'
    });
    var profit = W.round2(p.price - p.cost);
    var b = '';
    b += '<div class="grid2">' +
      '<div class="card stat"><div class="k">القطع</div><div class="v num" style="color:#1f6b52">' + p.units + '</div>' +
      '<div class="stepper"><button onclick="W.adjustStock(\'' + p.id + '\',\'units\',-1)">−</button><button onclick="W.adjustStock(\'' + p.id + '\',\'units\',1)">+</button></div></div>' +
      '<div class="card stat"><div class="k">العلب</div><div class="v num" style="color:#b4763c">' + p.boxes + '</div>' +
      '<div class="stepper"><button onclick="W.adjustStock(\'' + p.id + '\',\'boxes\',-1)">−</button><button onclick="W.adjustStock(\'' + p.id + '\',\'boxes\',1)">+</button></div></div>' +
      '</div>';
    b += '<div class="note" style="margin:8px 2px">القطع والعلب بيتحركوا مع بعض في كل فاتورة وإنتاج، وتقدر تعدل الرصيد بإيدك من − و +.</div>';
    b += '<div class="card" style="margin-top:4px"><div style="display:flex">' +
      '<div class="kv"><div class="k">تكلفة القطعة</div><div class="v num">' + fmt(p.cost) + '</div></div>' +
      '<div class="kv"><div class="k">سعر البيع</div><div class="v num">' + fmt(p.price) + '</div></div>' +
      '<div class="kv"><div class="k">مكسب القطعة</div><div class="v num" style="color:' + (profit >= 0 ? '#1f6b52' : '#b3412f') + '">' + fmt(profit) + '</div></div>' +
      '</div></div>';
    b += '<div class="acts"><button class="btn g" onclick="W.productSheet(\'' + p.id + '\')">' + icon('i-file', 16) + ' تعديل الصنف</button>' +
      '<button class="btn p" onclick="W.go(\'production\',\'' + p.id + '\')">' + icon('i-factory', 16) + ' إنتاج جديد</button></div>';
    var moves = movements(p.id);
    b += '<div class="sec"><h2>حركة الصنف</h2><span>' + moves.length + '</span></div>';
    if (!moves.length) {
      b += '<div class="card"><div class="empty"><b>مفيش حركة لسه</b>أول فاتورة أو إنتاج هيظهر هنا</div></div>';
    } else {
      b += '<div class="card tight">' + moves.slice(0, 40).map(function (m) {
        return '<div class="row"><div class="av ' + (m.kind === 'in' ? '' : 'warm') + '">' + icon(m.kind === 'in' ? 'i-factory' : 'i-file', 17) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(m.title) + '</div><div class="mt">' + W.fmtDate(m.date) + (m.sub ? ' · ' + esc(m.sub) : '') + '</div></div>' +
          '<div class="amt num" style="color:' + (m.kind === 'in' ? '#1f6b52' : '#b3412f') + '">' + (m.kind === 'in' ? '+' : '-') + m.qty + '</div></div>';
      }).join('') + '</div>';
    }
    return { header: h, body: b };
  };
  function movements(pid) {
    var s = st(), out = [];
    s.invoices.forEach(function (inv) {
      inv.items.forEach(function (it) {
        if (it.pid !== pid) return;
        var c = W.customer(inv.cid);
        out.push({ date: inv.date, kind: 'out', qty: it.qty, title: 'فاتورة ' + (inv.no || ''), sub: c ? c.name : '' });
      });
    });
    s.productions.forEach(function (p) {
      if (p.pid !== pid) return;
      var qty = (p.uq || 0) + (p.bq || 0) > 0 ? (p.mode === 'boxes' ? p.bq : p.mode === 'units' ? p.uq : p.uq) : 0;
      out.push({ date: p.date, kind: 'in', qty: qty, title: 'إنتاج', sub: cash(p.cost) });
    });
    return out.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  }
  W.adjustStock = function (pid, field, delta) {
    var p = W.product(pid); if (!p) return;
    var v = (p[field] || 0) + delta;
    if (v < 0) { W.toast('الرصيد مش بيبقى أقل من صفر'); return; }
    p[field] = v; W.save(); W.rerender();
  };

  /* ================= الإنتاج ================= */
  var prodState = null;
  SCREENS.production = function (pid) {
    var s = st();
    if (!s.products.length) {
      return {
        header: header({ title: 'إنتاج جديد', back: true }),
        body: '<div class="card" style="margin-top:8px"><div class="empty"><b>مفيش أصناف</b>ضيف الصنف الأول من المخزون وبعدها سجّل الإنتاج</div>' +
          '<button class="btn p" style="margin-top:10px" onclick="W.productSheet()">صنف جديد</button></div>'
      };
    }
    if (!prodState || prodState.pid !== pid) prodState = { pid: pid || s.products[0].id, mode: 'both', cost: '', uq: '', bq: '', date: W.todayISO() };
    var p = W.product(prodState.pid) || s.products[0];
    prodState.pid = p.id;
    var cost = W.numval(prodState.cost);
    var uq = W.intval(prodState.uq), bq = W.intval(prodState.bq);
    var produced = prodState.mode === 'both' ? Math.min(uq, bq) : (prodState.mode === 'units' ? uq : bq);
    var after = W.round2((p.cost * Math.max(p.units, 0) + cost) / Math.max(1, Math.max(p.units, 0) + produced));
    var h = header({ title: 'إنتاج جديد', back: true });
    var b = '';
    b += '<div class="field"><label>الصنف اللي بيتنتج</label>' +
      '<select id="prodProduct">' + s.products.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === p.id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
      }).join('') + '</select></div>';
    b += '<div class="field"><label>بتنتج إيه؟</label><div class="seg" id="modeSeg">' +
      segBtn('units', 'قطع بس', prodState.mode) + segBtn('boxes', 'علب بس', prodState.mode) + segBtn('both', 'الاتنين', prodState.mode) +
      '</div><div class="hint">اللي هتسجله هو اللي بيزيد في المخزون، والباقي بيفضل زي ما هو.</div></div>';
    b += '<div class="field"><label>المبلغ اللي اتصرف</label><input id="pCost" type="number" inputmode="decimal" placeholder="0" value="' + esc(prodState.cost) + '">' +
      '<div class="hint">فلوس الخامات والشغل اللي اتصرفت على الدفعة دي.</div></div>';
    if (prodState.mode !== 'boxes') {
      b += '<div class="field"><label>عدد القطع اللي طلعت</label><input id="pUq" type="number" inputmode="numeric" placeholder="0" value="' + esc(prodState.uq) + '"></div>';
    }
    if (prodState.mode !== 'units') {
      b += '<div class="field"><label>عدد العلب اللي طلعت</label><input id="pBq" type="number" inputmode="numeric" placeholder="0" value="' + esc(prodState.bq) + '"></div>';
    }
    b += '<div class="card" style="margin-top:14px"><div style="display:flex">' +
      '<div class="kv"><div class="k">الرصيد الحالي</div><div class="v num">' + p.units + ' / ' + p.boxes + '</div></div>' +
      '<div class="kv"><div class="k">تكلفة القطعة بعد العملية</div><div class="v num">' + fmt(after) + '</div></div>' +
      '</div><div class="note" style="margin-top:8px">التكلفة بتتحسب على الصنف لوحدها: (تكلفة المخزون + المبلغ اللي اتصرف) ÷ عدد القطع.</div></div>';
    b += '<div class="acts"><button class="btn p" id="saveProd" ' + ((produced <= 0 || cost <= 0) ? 'disabled' : '') + '>حفظ الإنتاج</button></div>';
    b += '<div class="note" style="text-align:center;margin-top:10px">المخزون بيزيد ' + produced + ' والتكلفة الجديدة بتتحسب على الصنف.</div>';

    return {
      header: h, body: b,
      onMount: function () {
        var sel = W.$('#prodProduct'); if (sel) sel.onchange = function () { prodState.pid = this.value; prodState.cost = prodState.uq = prodState.bq = ''; W.rerender(); };
        document.querySelectorAll('#modeSeg button').forEach(function (btn) {
          btn.onclick = function () { prodState.mode = btn.getAttribute('data-mode'); W.rerender(); };
        });
        bind('pCost', 'cost'); bind('pUq', 'uq'); bind('pBq', 'bq');
        var sv = W.$('#saveProd'); if (sv) sv.onclick = saveProduction;
      }
    };
  };
  function segBtn(key, label, cur) { return '<button data-mode="' + key + '" class="' + (cur === key ? 'on' : '') + '">' + label + '</button>'; }
  function bind(id, key) {
    var i = W.$('#' + id); if (!i) return;
    i.oninput = function () { prodState[key] = this.value; refreshProdCalc(); };
    i.onblur = function () { W.rerender(); };
  }
  function refreshProdCalc() {
    var p = W.product(prodState.pid); if (!p) return;
    var cost = W.numval(prodState.cost), uq = W.intval(prodState.uq), bq = W.intval(prodState.bq);
    var produced = prodState.mode === 'both' ? Math.min(uq, bq) : (prodState.mode === 'units' ? uq : bq);
    var after = W.round2((p.cost * Math.max(p.units, 0) + cost) / Math.max(1, Math.max(p.units, 0) + produced));
    var kv = document.querySelectorAll('#view .kv .v');
    if (kv.length >= 2) kv[1].textContent = fmt(after);
    var sv = W.$('#saveProd'); if (sv) sv.disabled = !(produced > 0 && cost > 0);
    var note = document.querySelector('#view .note:last-of-type');
    if (note) note.textContent = 'المخزون بيزيد ' + produced + ' والتكلفة الجديدة بتتحسب على الصنف.';
  }
  function saveProduction() {
    var s = st(), p = W.product(prodState.pid);
    var cost = W.numval(prodState.cost), uq = W.intval(prodState.uq), bq = W.intval(prodState.bq);
    var produced = prodState.mode === 'both' ? Math.min(uq, bq) : (prodState.mode === 'units' ? uq : bq);
    if (!p || produced <= 0) { W.toast('اكتب الكمية اللي طلعت'); return; }
    if (cost <= 0) { W.toast('اكتب المبلغ اللي اتصرف'); return; }
    var base = Math.max(p.units, 0);
    p.cost = W.round2((p.cost * base + cost) / (base + produced));
    if (prodState.mode !== 'boxes') p.units += uq;
    if (prodState.mode !== 'units') p.boxes += bq;
    s.productions.push({ id: W.uid('pr'), pid: p.id, date: prodState.date || W.todayISO(), mode: prodState.mode, uq: uq, bq: bq, cost: cost, costAfter: p.cost });
    W.save();
    var msg = 'اتسجل الإنتاج: المخزون زاد ' + produced + ' والتكلفة بقت ' + fmt(p.cost);
    prodState.cost = prodState.uq = prodState.bq = '';
    W.toast(msg);
    W.back();
  }
})();

/* الوادي — الفواتير، العملاء، الدفعات */
(function () {
  'use strict';
  var W = window.W, SCREENS = window.SCREENS;
  function st() { return W.S; }
  function esc(s) { return W.esc(s); }
  function icon(id, n) { return W.icon(id, n); }
  function cash(n) { return W.cash(n); }
  function fmt(n) { return W.fmt(n); }
  function header(o) { return W.header(o); }

  /* ================= فاتورة جديدة ================= */
  var draft = null;
  W.newInvoice = function (cid) {
    var s = st();
    if (!s.products.length) { W.toast('ضيف أصناف الأول'); W.go('stock'); return; }
    draft = { cid: cid || (s.customers[0] ? s.customers[0].id : null), items: [], disc: null, photo: null, note: '', date: W.todayISO() };
    W.go('invoice');
  };
  SCREENS.invoice = function () {
    if (!draft) { W.newInvoice(); return { header: '', body: '' }; }
    var s = st();
    var c = W.customer(draft.cid);
    if (draft.disc == null) draft.disc = c ? (c.discount || 0) : 0;
    var subtotal = 0;
    draft.items.forEach(function (it) { subtotal += it.price * it.qty; });
    subtotal = W.round2(subtotal);
    var discAmt = W.round2(subtotal * (Number(draft.disc) || 0) / 100);
    var total = W.round2(subtotal - discAmt);

    var h = header({ title: 'فاتورة جديدة', back: true, actions: '<button class="link" onclick="W.invoiceSave()">حفظ</button>' });
    var b = '';
    b += '<div class="card" style="display:flex;align-items:center;gap:10px">' +
      '<div class="av">' + (c ? esc(W.firstLetter(c.name)) : '؟') + '</div>' +
      '<div class="grow"><div class="nm">' + (c ? esc(c.name) : 'اختار عميل') + '</div>' +
      '<div class="mt">' + (c ? ('خصم العميل ' + (c.discount || 0) + '%') : 'الفاتورة لازم تكون على عميل') + '</div></div>' +
      '<button class="link" onclick="W.pickCustomer(\'invoice\')">تغيير</button></div>';
    if (!s.customers.length) {
      b += '<div class="note" style="margin:8px 2px">مفيش عملاء لسه. <a class="link" style="display:inline" onclick="W.customerSheet()">ضيف عميل</a></div>';
    }
    b += '<div class="sec"><h2>الأصناف</h2><a onclick="W.addItem()">+ ضيف صنف</a></div>';
    if (!draft.items.length) {
      b += '<div class="card"><div class="empty"><b>الفاتورة فاضية</b>ضيف الأصناف اللي بياخدها العميل</div></div>';
    } else {
      b += '<div class="card tight">' + draft.items.map(function (it, i) {
        return '<div class="line"><div class="grow"><div class="nm">' + esc(it.name) + '</div>' +
          '<div class="q num">' + it.qty + ' × ' + fmt(it.price) + '</div></div>' +
          '<div class="stepper" style="width:104px;margin:0"><button onclick="W.itemQty(' + i + ',-1)">−</button>' +
          '<div style="flex:1;display:flex;align-items:center;justify-content:center;font-weight:800" class="num">' + it.qty + '</div>' +
          '<button onclick="W.itemQty(' + i + ',1)">+</button></div>' +
          '<div class="amt num" style="width:56px;text-align:left">' + fmt(it.qty * it.price) + '</div></div>';
      }).join('') + '</div>';
    }
    b += '<div class="field"><label>الخصم (%)</label><input id="disc" type="number" inputmode="decimal" value="' + esc(draft.disc) + '"></div>';
    b += '<div class="sec"><h2>صورة الفاتورة</h2></div>';
    if (draft.photo) {
      b += '<div style="position:relative"><img class="photo-thumb" src="' + W.photoSrc(draft.photo) + '">' +
        '<button class="btn g" style="position:absolute;top:8px;left:8px;width:auto;padding:6px 10px;font-size:11px" onclick="W.dropInvoicePhoto()">مسح</button></div>';
    } else {
      b += '<label class="upload"><input type="file" accept="image/*" id="ph" style="display:none">' + icon('i-camera', 22) +
        '<b>صوّر الفاتورة أو ارفعها</b><span class="note">الصورة بتتحفظ مع الفاتورة للمراجعة</span></label>';
    }
    b += '<div class="card" style="margin-top:14px">' +
      lineRow('الإجمالي قبل الخصم', fmt(subtotal)) +
      lineRow('الخصم' + (draft.disc ? ' (' + draft.disc + '%)' : ''), '-' + fmt(discAmt), '#b3412f') +
      '</div>';
    b += '<div class="total"><div class="t">الإجمالي بعد الخصم<br><span style="font-size:10px;opacity:.85">بيتحسب على رصيد العميل</span></div>' +
      '<div class="v num">' + fmt(total) + '</div></div>';
    b += '<div class="acts"><button class="btn p" onclick="W.invoiceSave()">حفظ الفاتورة</button></div>';
    b += '<div class="note" style="text-align:center;margin-top:10px">الكمية بتتخصم من القطع والعلب مع بعض، ورصيد العميل بيزيد بالإجمالي.</div>';

    return {
      header: h, body: b,
      onMount: function () {
        var d = W.$('#disc');
        if (d) { d.oninput = function () { draft.disc = this.value; refreshTotals(); }; d.onblur = function () { W.rerender(); }; }
        var ph = W.$('#ph');
        if (ph) ph.onchange = function () {
          var f = this.files[0]; if (!f) return;
          W.savePhotoFile(f, function (id) { if (id) { draft.photo = id; W.rerender(); } else W.toast('الصورة مش واضحة'); });
        };
      }
    };
  };
  function lineRow(k, v, color) {
    return '<div class="row" style="border-bottom:0;padding:6px 0"><div class="grow" style="font-size:12.5px;color:#5b5450">' + k + '</div>' +
      '<div class="amt num" style="' + (color ? 'color:' + color : '') + '">' + v + '</div></div>';
  }
  function refreshTotals() {
    var subtotal = 0;
    draft.items.forEach(function (it) { subtotal += it.price * it.qty; });
    var discAmt = W.round2(subtotal * (Number(draft.disc) || 0) / 100);
    var rows = document.querySelectorAll('#view .card .row .amt');
    if (rows.length >= 2) { rows[0].textContent = fmt(subtotal); rows[1].textContent = '-' + fmt(discAmt); }
    var tot = document.querySelector('#view .total .v');
    if (tot) tot.textContent = fmt(W.round2(subtotal - discAmt));
  }
  W.itemQty = function (i, delta) {
    var it = draft.items[i]; if (!it) return;
    it.qty = Math.max(1, it.qty + delta);
    W.rerender();
  };
  W.dropInvoicePhoto = function () { if (draft.photo) W.deletePhoto(draft.photo); draft.photo = null; W.rerender(); };
  W.addItem = function () {
    var s = st();
    var body = '<div class="search" style="margin-bottom:10px"><input id="pickQ" placeholder="دور على صنف..."></div><div id="pickList">' +
      s.products.map(function (p) {
        return '<button class="row" data-pid="' + p.id + '"><div class="av">' + icon('i-box', 17) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(p.name) + '</div><div class="mt">' + p.units + ' قطعة · ' + p.boxes + ' علبة</div></div>' +
          '<div class="amt num">' + fmt(p.price) + '</div></button>';
      }).join('') + '</div>';
    W.openSheet({
      title: 'ضيف صنف للفاتورة', body: body,
      onMount: function (root, close) {
        root.querySelectorAll('[data-pid]').forEach(function (btn) {
          btn.onclick = function () {
            var p = W.product(btn.getAttribute('data-pid'));
            var ex = draft.items.filter(function (it) { return it.pid === p.id; })[0];
            if (ex) ex.qty += 1;
            else draft.items.push({ pid: p.id, name: p.name, qty: 1, price: p.price, cost: p.cost });
            close(); W.rerender();
          };
        });
        var q = W.$('#pickQ', root);
        if (q) q.oninput = function () {
          var v = this.value;
          root.querySelectorAll('[data-pid]').forEach(function (btn) {
            var p = W.product(btn.getAttribute('data-pid'));
            btn.style.display = (!v || p.name.indexOf(v) >= 0) ? '' : 'none';
          });
        };
      }
    });
  };
  W.invoiceSave = function () {
    var s = st();
    if (!draft.cid) { W.toast('اختار العميل الأول'); return; }
    if (!draft.items.length) { W.toast('الفاتورة فاضية'); return; }
    var short = [];
    draft.items.forEach(function (it) {
      var p = W.product(it.pid);
      if (!p) return;
      if (p.units < it.qty) short.push(p.name + ': باقي ' + p.units + ' قطعة');
      if (p.boxes < it.qty) short.push(p.name + ': باقي ' + p.boxes + ' علبة');
    });
    if (short.length) {
      W.confirmBox({ title: 'المخزون مش كفاية', html: short.map(esc).join('<br>') + '<br><br>تحفظ الفاتورة برضه؟', yes: 'احفظ', danger: true }, commitInvoice);
      return;
    }
    commitInvoice();
  };
  function commitInvoice() {
    var s = st();
    var subtotal = 0;
    draft.items.forEach(function (it) { subtotal += it.price * it.qty; });
    subtotal = W.round2(subtotal);
    var discAmt = W.round2(subtotal * (Number(draft.disc) || 0) / 100);
    var total = W.round2(subtotal - discAmt);
    s.counter.invoice = (s.counter.invoice || 100) + 1;
    var inv = {
      id: W.uid('inv'), no: s.counter.invoice, cid: draft.cid, date: draft.date || W.todayISO(),
      items: draft.items.map(function (it) { return { pid: it.pid, name: it.name, qty: it.qty, price: it.price, cost: it.cost }; }),
      disc: Number(draft.disc) || 0, discAmt: discAmt, subtotal: subtotal, total: total,
      photo: draft.photo || null, note: draft.note || ''
    };
    draft.items.forEach(function (it) {
      var p = W.product(it.pid);
      if (p) { p.units -= it.qty; p.boxes -= it.qty; }
    });
    s.invoices.push(inv);
    W.save();
    var cid = inv.cid, no = inv.no, tot = total;
    draft = null;
    W.toast('اتحفظت الفاتورة ' + no + ' بإجمالي ' + fmt(tot));
    W.go('customer', cid, { replace: true });
  }

  /* ================= عرض فاتورة ================= */
  SCREENS.invoiceView = function (id) {
    var s = st();
    var inv = null;
    s.invoices.forEach(function (x) { if (x.id === id) inv = x; });
    if (!inv) return { header: header({ title: 'فاتورة', back: true }), body: '<div class="empty">الفاتورة مش موجودة</div>' };
    var c = W.customer(inv.cid);
    var h = header({ title: 'فاتورة ' + (inv.no || ''), sub: W.fmtDate(inv.date), back: true });
    var b = '<div class="card" style="display:flex;align-items:center;gap:10px"><div class="av">' + esc(W.firstLetter(c ? c.name : '؟')) + '</div>' +
      '<div class="grow"><div class="nm">' + esc(c ? c.name : 'عميل') + '</div><div class="mt">' + esc(inv.date) + '</div></div>' +
      '<div class="amt num" style="font-size:16px">' + fmt(inv.total) + '</div></div>';
    b += '<div class="card tight" style="margin-top:10px">' + inv.items.map(function (it) {
      return '<div class="line"><div class="grow"><div class="nm">' + esc(it.name) + '</div><div class="q num">' + it.qty + ' × ' + fmt(it.price) + '</div></div>' +
        '<div class="amt num">' + fmt(it.qty * it.price) + '</div></div>';
    }).join('') + '</div>';
    b += '<div class="card" style="margin-top:10px">' + lineRow('قبل الخصم', fmt(inv.subtotal)) +
      lineRow('الخصم' + (inv.disc ? ' (' + inv.disc + '%)' : ''), '-' + fmt(inv.discAmt), '#b3412f') + '</div>';
    if (inv.photo) b += '<div class="sec"><h2>صورة الفاتورة</h2></div><img class="photo-thumb" style="height:auto" src="' + W.photoSrc(inv.photo) + '">';
    b += '<div class="acts"><button class="btn d" onclick="W.deleteInvoice(\'' + inv.id + '\')">' + icon('i-trash', 16) + ' امسح الفاتورة</button></div>';
    b += '<div class="note" style="text-align:center;margin-top:10px">لو مسحت الفاتورة، المخزون ورصيد العميل بيرجعوا زي ما كانوا.</div>';
    return { header: h, body: b };
  };
  W.openInvoice = function (id) { W.go('invoiceView', id); };
  W.deleteInvoice = function (id) {
    W.confirmBox({ title: 'مسح الفاتورة', body: 'هيرجع المخزون ورصيد العميل زي الأول. متأكد؟', yes: 'امسح', danger: true }, function () {
      var s = st();
      var inv = null; s.invoices.forEach(function (x) { if (x.id === id) inv = x; });
      if (!inv) return;
      inv.items.forEach(function (it) { var p = W.product(it.pid); if (p) { p.units += it.qty; p.boxes += it.qty; } });
      if (inv.photo) W.deletePhoto(inv.photo);
      s.invoices = s.invoices.filter(function (x) { return x.id !== id; });
      W.save(); W.toast('اتمسحت الفاتورة'); W.back();
    });
  };

  /* ================= العملاء ================= */
  var custQuery = '';
  SCREENS.customers = function () {
    var s = st();
    var list = s.customers.filter(function (c) { return !custQuery || c.name.indexOf(custQuery) >= 0; });
    list.sort(function (a, b) { return W.balanceOf(b.id) - W.balanceOf(a.id); });
    var h = header({ title: 'العملاء', actions: '<button class="link" onclick="W.customerSheet()">+ عميل جديد</button>' });
    var b = '<div class="hero small"><div class="k">إجمالي اللي ليك عند العملاء</div>' +
      '<div class="v"><b class="num">' + fmt(W.totalOwed()) + '</b><span>' + esc(s.settings.currency) + '</span></div>' +
      '<div class="n">' + W.debtorCount() + ' عملاء عليهم فلوس</div></div>';
    b += '<div class="search" style="margin-top:10px">' + icon('i-users', 16) + '<input id="cq" placeholder="دور على عميل..." value="' + esc(custQuery) + '"></div>';
    if (!list.length) {
      b += '<div class="card" style="margin-top:12px"><div class="empty"><b>' + (s.customers.length ? 'مفيش نتايج' : 'مفيش عملاء لسه') + '</b>' +
        (s.customers.length ? 'جرب اسم تاني' : 'ضيف أول عميل من «+ عميل جديد»') + '</div></div>';
    } else {
      b += '<div class="card tight" style="margin-top:12px">' + list.map(function (c) {
        var bal = W.balanceOf(c.id);
        var lp = W.lastPayment(c.id);
        var sub = bal > 0 ? (lp ? 'آخر دفعة ' + W.fmtDate(lp.date) + ' · ' + fmt(lp.amount) : 'مفيش دفعات') : 'مسدد بالكامل';
        return '<button class="row" onclick="W.go(\'customer\',\'' + c.id + '\')">' +
          '<div class="av">' + esc(W.firstLetter(c.name)) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(c.name) + '</div><div class="mt">' + sub + '</div></div>' +
          '<div class="amt ' + (bal > 0 ? 'pos' : 'zero') + ' num">' + fmt(bal) + '</div></button>';
      }).join('') + '</div>';
    }
    b += '<div class="note" style="margin:14px 2px 0">الرصيد بيزيد مع كل فاتورة وبيقل مع كل دفعة. دوس على العميل تشوف كشف حسابه.</div>';
    return {
      header: h, body: b, tabs: true,
      onMount: function () {
        var q = W.$('#cq');
        if (q) q.oninput = function () { custQuery = this.value; W.rerender(); var n = W.$('#cq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
      }
    };
  };

  /* ================= حساب العميل ================= */
  SCREENS.customer = function (id) {
    var s = st(), c = W.customer(id);
    if (!c) return { header: header({ title: 'عميل', back: true }), body: '<div class="empty">العميل مش موجود</div>' };
    var bal = W.balanceOf(id);
    var h = header({
      title: c.name, sub: (c.phone ? esc(c.phone) + ' · ' : '') + 'خصم ' + (c.discount || 0) + '%', back: true,
      actions: '<button class="link" onclick="W.customerSheet(\'' + c.id + '\')">تعديل</button>'
    });
    var b = '<div class="hero"><div class="k">عليه</div><div class="v"><b class="num">' + fmt(bal) + '</b><span>' + esc(s.settings.currency) + '</span></div>' +
      '<div class="n">' + (bal > 0 ? 'عليه فلوس' : bal < 0 ? 'ليه فلوس عندك' : 'حسابه مسدد') + '</div></div>';
    b += '<div class="acts"><button class="btn p" onclick="W.paymentSheet(\'' + c.id + '\')">' + icon('i-cash', 16) + ' تسجيل دفعة</button>' +
      '<button class="btn g" onclick="W.newInvoice(\'' + c.id + '\')">' + icon('i-file', 16) + ' فاتورة جديدة</button></div>';
    var rows = [];
    s.invoices.forEach(function (inv) {
      if (inv.cid !== id) return;
      rows.push({ date: inv.date, kind: 'inv', id: inv.id, title: 'فاتورة ' + (inv.no || ''), sub: inv.items.map(function (i) { return i.name; }).join('، '), amount: inv.total });
    });
    s.payments.forEach(function (p) {
      if (p.cid !== id) return;
      rows.push({ date: p.date, kind: 'pay', id: p.id, title: 'دفعة', sub: p.note || '', amount: -p.amount });
    });
    rows.sort(function (a, b2) { return a.date < b2.date ? -1 : a.date > b2.date ? 1 : 0; });
    var running = 0;
    rows.forEach(function (r) { running = W.round2(running + r.amount); r.balance = running; });
    b += '<div class="sec"><h2>كشف الحساب</h2><span>' + rows.length + ' حركة</span></div>';
    if (!rows.length) {
      b += '<div class="card"><div class="empty"><b>مفيش حركة لسه</b>أول فاتورة أو دفعة هتظهر هنا</div></div>';
    } else {
      b += '<div class="card tight">' + rows.slice().reverse().map(function (r) {
        return '<button class="row" onclick="' + (r.kind === 'inv' ? 'W.openInvoice(\'' + r.id + '\')' : '') + '">' +
          '<div class="av ' + (r.kind === 'pay' ? '' : 'warm') + '">' + icon(r.kind === 'pay' ? 'i-cash' : 'i-file', 17) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(r.title) + '</div><div class="mt">' + W.fmtDate(r.date) +
          ' · الرصيد ' + fmt(r.balance) + '</div></div>' +
          '<div class="amt num" style="color:' + (r.amount < 0 ? '#1f6b52' : '#231f1e') + '">' + (r.amount < 0 ? '-' : '') + fmt(Math.abs(r.amount)) + '</div></button>';
      }).join('') + '</div>';
    }
    b += '<div class="acts" style="margin-top:14px"><button class="btn d" onclick="W.deleteCustomer(\'' + c.id + '\')">' + icon('i-trash', 16) + ' امسح العميل</button></div>';
    return { header: h, body: b };
  };
  W.deleteCustomer = function (id) {
    var s = st();
    var has = s.invoices.some(function (i) { return i.cid === id; }) || s.payments.some(function (p) { return p.cid === id; });
    W.confirmBox({
      title: 'مسح العميل',
      html: has ? 'العميل عنده فواتير أو دفعات. لو مسحته هتتمسح معاه كل حركاته.<br><br>متأكد؟' : 'متأكد إنك عايز تمسح العميل؟',
      yes: 'امسح', danger: true
    }, function () {
      s.invoices.filter(function (i) { return i.cid === id; }).forEach(function (inv) {
        inv.items.forEach(function (it) { var p = W.product(it.pid); if (p) { p.units += it.qty; p.boxes += it.qty; } });
      });
      s.invoices = s.invoices.filter(function (i) { return i.cid !== id; });
      s.payments = s.payments.filter(function (p) { return p.cid !== id; });
      s.customers = s.customers.filter(function (c) { return c.id !== id; });
      W.save(); W.toast('اتمسح العميل'); W.go('customers', null, { replace: true });
    });
  };

  /* ================= اختيار عميل / دفعة ================= */
  W.pickCustomer = function (mode) {
    var s = st();
    if (!s.customers.length) { W.customerSheet(); return; }
    W.openSheet({
      title: 'اختار العميل',
      body: s.customers.map(function (c) {
        return '<button class="row" data-cid="' + c.id + '"><div class="av">' + esc(W.firstLetter(c.name)) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(c.name) + '</div><div class="mt">' + fmt(W.balanceOf(c.id)) + ' ' + esc(s.settings.currency) + '</div></div></button>';
      }).join('') + '<button class="btn g" style="margin-top:12px" data-newcust>+ عميل جديد</button>',
      onMount: function (root, close) {
        root.querySelectorAll('[data-cid]').forEach(function (btn) {
          btn.onclick = function () {
            var cid = btn.getAttribute('data-cid');
            close();
            if (mode === 'invoice') { if (draft) { draft.cid = cid; draft.disc = (W.customer(cid) || {}).discount || 0; W.rerender(); } }
            else if (mode === 'payment') W.paymentSheet(cid);
          };
        });
        var nc = root.querySelector('[data-newcust]');
        if (nc) nc.onclick = function () { close(); W.customerSheet(); };
      }
    });
  };
  W.pickCustomerForPayment = function () {
    var s = st();
    if (!s.customers.length) { W.toast('ضيف عميل الأول'); W.customerSheet(); return; }
    W.pickCustomer('payment');
  };
  W.paymentSheet = function (cid) {
    var s = st(), c = W.customer(cid);
    if (!c) return;
    var bal = W.balanceOf(cid);
    var body = '<div class="note" style="margin-bottom:6px">الرصيد الحالي: <b class="num">' + fmt(bal) + '</b> ' + esc(s.settings.currency) + '</div>' +
      '<div class="field"><label>المبلغ</label><input id="payAmt" type="number" inputmode="decimal" placeholder="0"></div>' +
      '<div class="field"><label>التاريخ</label><input id="payDate" type="date" value="' + W.todayISO() + '"></div>' +
      '<div class="field"><label>ملاحظة (اختياري)</label><input id="payNote" placeholder="كاش، تحويل، ..."></div>' +
      '<div class="acts"><button class="btn g" data-cancel>إلغاء</button><button class="btn p" data-save>سجّل الدفعة</button></div>';
    W.openSheet({
      title: 'تسجيل دفعة — ' + c.name, body: body,
      onMount: function (root, close) {
        root.querySelector('[data-cancel]').onclick = close;
        var amt = W.$('#payAmt', root);
        setTimeout(function () { if (amt) amt.focus(); }, 260);
        root.querySelector('[data-save]').onclick = function () {
          var v = W.numval(amt.value);
          if (v <= 0) { W.toast('اكتب المبلغ'); return; }
          s.payments.push({ id: W.uid('pay'), cid: cid, amount: W.round2(v), date: (W.$('#payDate', root).value || W.todayISO()), note: W.$('#payNote', root).value.trim() });
          W.save(); close(); W.toast('اتسجلت دفعة ' + fmt(v)); W.rerender();
        };
      }
    });
  };
})();

/* الوادي — الحسابات، المصروفات، الإعدادات، النماذج */
(function () {
  'use strict';
  var W = window.W, SCREENS = window.SCREENS;
  function st() { return W.S; }
  function esc(s) { return W.esc(s); }
  function icon(id, n) { return W.icon(id, n); }
  function cash(n) { return W.cash(n); }
  function fmt(n) { return W.fmt(n); }
  function header(o) { return W.header(o); }

  /* ================= الحسابات ================= */
  var accMonth = null;
  SCREENS.accounts = function () {
    var s = st();
    if (!accMonth) accMonth = W.monthKey(W.todayISO());
    var m = W.monthStats(accMonth);
    var h = header({ title: 'الحسابات' });
    var b = '<div class="card" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px">' +
      '<button class="ico" style="width:30px;height:30px;border-radius:9px" onclick="W.accShift(1)">›</button>' +
      '<div style="font-size:13px;font-weight:800">' + W.monthLabel(accMonth) + '</div>' +
      '<button class="ico" style="width:30px;height:30px;border-radius:9px" onclick="W.accShift(-1)">‹</button></div>';
    b += '<div class="hero" style="margin-top:10px"><div class="k">صافي المكسب في ' + W.monthLabel(accMonth) + '</div>' +
      '<div class="v"><b class="num" style="' + (m.net < 0 ? 'color:#ffd9d2' : '') + '">' + fmt(m.net) + '</b><span>' + esc(s.settings.currency) + '</span></div>' +
      '<div class="n">من ' + fmt(m.sales) + ' مبيعات</div></div>';
    b += '<div class="card" style="margin-top:10px">' +
      accRow('المبيعات', m.sales, '#1f6b52') +
      accRow('تكلفة البضاعة', -m.cogs, '#b3412f') +
      accRow('المصروفات', -m.expenses, '#b3412f') +
      '<div class="row" style="border-bottom:0;border-top:1px solid #ece6e0;margin-top:4px;padding-top:9px">' +
      '<div class="grow" style="font-weight:800;font-size:13px">صافي المكسب</div>' +
      '<div class="amt num" style="font-size:15px;color:' + (m.net >= 0 ? '#1f6b52' : '#b3412f') + '">' + fmt(m.net) + '</div></div></div>';
    b += '<div class="note" style="margin:8px 2px">المبيعات ناقص تكلفة البضاعة ناقص المصروفات = صافي المكسب. الخصومات بتنزل من المبيعات على طول.</div>';
    b += '<div class="card" style="margin-top:6px"><div class="row" style="border-bottom:0"><div class="av warm">' + icon('i-factory', 17) + '</div>' +
      '<div class="grow"><div class="nm">فلوس التصنيع الشهر ده</div><div class="mt">رأس مال اتحول لمخزون، مش مصروف</div></div>' +
      '<div class="amt num">' + fmt(m.production) + '</div></div></div>';
    b += '<div class="sec"><h2>أكتر الأصناف مكسب</h2><span>' + W.monthLabel(accMonth) + '</span></div>';
    if (!m.top.length) {
      b += '<div class="card"><div class="empty"><b>مفيش مبيعات الشهر ده</b>لما تبيع هتلاقي مكسب كل صنف هنا</div></div>';
    } else {
      var max = Math.max.apply(null, m.top.map(function (t) { return Math.max(t.profit, 1); }));
      b += '<div class="card">' + m.top.map(function (t) {
        return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700">' +
          '<span>' + esc(t.name) + '</span><span class="num">' + fmt(t.profit) + '</span></div>' +
          '<div class="bar"><i style="width:' + Math.max(6, Math.round(t.profit / max * 100)) + '%"></i></div>' +
          '<div class="note">اتبيع ' + t.qty + ' قطعة</div></div>';
      }).join('') + '<div class="note">المكسب = سعر البيع ناقص تكلفة القطعة، بعد الخصومات.</div></div>';
    }
    return { header: h, body: b, tabs: true };
  };
  function accRow(k, v, color) {
    return '<div class="row" style="border-bottom:0;padding:7px 0"><div class="grow" style="font-size:12.5px;color:#5b5450">' + k + '</div>' +
      '<div class="amt num" style="color:' + color + '">' + fmt(v) + '</div></div>';
  }
  W.accShift = function (d) { accMonth = W.shiftMonth(accMonth || W.monthKey(W.todayISO()), d); W.rerender(); };

  /* ================= المصروفات ================= */
  var expMonth = null;
  SCREENS.expenses = function () {
    var s = st();
    if (!expMonth) expMonth = W.monthKey(W.todayISO());
    var list = s.expenses.filter(function (e) { return W.monthKey(e.date) === expMonth; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var total = list.reduce(function (t, e) { return t + e.amount; }, 0);
    var h = header({ title: 'المصروفات', actions: '<button class="link" onclick="W.expenseSheet()">+ مصروف جديد</button>' });
    var b = '<div class="card" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px">' +
      '<button class="ico" style="width:30px;height:30px;border-radius:9px" onclick="W.expShift(1)">›</button>' +
      '<div style="font-size:13px;font-weight:800">' + W.monthLabel(expMonth) + '</div>' +
      '<button class="ico" style="width:30px;height:30px;border-radius:9px" onclick="W.expShift(-1)">‹</button></div>';
    b += '<div class="hero small" style="margin-top:10px"><div class="k">مصروفات ' + W.monthLabel(expMonth) + '</div>' +
      '<div class="v"><b class="num">' + fmt(total) + '</b><span>' + esc(s.settings.currency) + '</span></div>' +
      '<div class="n">' + list.length + ' مصروف</div></div>';
    if (!list.length) {
      b += '<div class="card" style="margin-top:12px"><div class="empty"><b>مفيش مصروفات الشهر ده</b>سجّل الإيجار والكهربا والنقل وأي مصروف</div></div>';
    } else {
      b += '<div class="card tight" style="margin-top:12px">' + list.map(function (e) {
        return '<button class="row" onclick="W.editExpense(\'' + e.id + '\')"><div class="av warm">' + icon('i-tag', 17) + '</div>' +
          '<div class="grow"><div class="nm">' + esc(e.title) + '</div><div class="mt">' + W.fmtDate(e.date) + '</div></div>' +
          '<div class="amt num">' + fmt(e.amount) + '</div></button>';
      }).join('') + '</div>';
    }
    b += '<div class="note" style="margin:14px 2px 0">المصروفات بتنزل من مكسب الشهر في شاشة الحسابات.</div>';
    return { header: h, body: b, tabs: true };
  };
  W.expShift = function (d) { expMonth = W.shiftMonth(expMonth || W.monthKey(W.todayISO()), d); W.rerender(); };
  W.expenseSheet = function (id) {
    var s = st();
    var e = null;
    if (id) s.expenses.forEach(function (x) { if (x.id === id) e = x; });
    var body = '<div class="field"><label>البند</label><input id="exTitle" placeholder="إيجار، كهربا، نقل، تغليف..." value="' + esc(e ? e.title : '') + '"></div>' +
      '<div class="field"><label>المبلغ</label><input id="exAmt" type="number" inputmode="decimal" placeholder="0" value="' + esc(e ? e.amount : '') + '"></div>' +
      '<div class="field"><label>التاريخ</label><input id="exDate" type="date" value="' + esc(e ? e.date : W.todayISO()) + '"></div>' +
      '<div class="acts">' + (e ? '<button class="btn d" data-del>امسح</button>' : '') +
      '<button class="btn p" data-save>حفظ</button></div>';
    W.openSheet({
      title: e ? 'تعديل مصروف' : 'مصروف جديد', body: body,
      onMount: function (root, close) {
        root.querySelector('[data-save]').onclick = function () {
          var title = W.$('#exTitle', root).value.trim();
          var amount = W.numval(W.$('#exAmt', root).value);
          var date = W.$('#exDate', root).value || W.todayISO();
          if (!title) { W.toast('اكتب البند'); return; }
          if (amount <= 0) { W.toast('اكتب المبلغ'); return; }
          if (e) { e.title = title; e.amount = W.round2(amount); e.date = date; }
          else s.expenses.push({ id: W.uid('ex'), title: title, amount: W.round2(amount), date: date });
          W.save(); close(); W.toast(e ? 'اتعدل المصروف' : 'اتسجل المصروف'); W.rerender();
        };
        var del = root.querySelector('[data-del]');
        if (del) del.onclick = function () {
          close();
          W.confirmBox({ title: 'مسح المصروف', body: 'متأكد؟', yes: 'امسح', danger: true }, function () {
            s.expenses = s.expenses.filter(function (x) { return x.id !== id; });
            W.save(); W.rerender(); W.toast('اتمسح');
          });
        };
      }
    });
  };
  W.editExpense = function (id) { W.expenseSheet(id); };

  /* ================= الإعدادات ================= */
  SCREENS.settings = function () {
    var s = st();
    var h = header({ title: 'الإعدادات', back: true });
    var b = '';
    b += '<div class="card tight">' +
      '<button class="set" onclick="W.editSetting(\'shop\')"><div class="av">' + icon('i-tag', 17) + '</div>' +
      '<div class="grow"><div class="nm">اسم الشغل</div><div class="mt">' + esc(s.settings.shop) + '</div></div>' +
      '<span style="color:#c3bab3">‹</span></button>' +
      '<button class="set" onclick="W.editSetting(\'currency\')"><div class="av blue">' + icon('i-cash', 17) + '</div>' +
      '<div class="grow"><div class="nm">العملة</div><div class="mt">' + esc(s.settings.currency) + '</div></div>' +
      '<span style="color:#c3bab3">‹</span></button></div>';
    b += '<div class="sec"><h2>النسخة الاحتياطية</h2></div>';
    b += '<div class="card tight">' +
      '<button class="set" onclick="W.exportBackup()"><div class="av">' + icon('i-save', 17) + '</div>' +
      '<div class="grow"><div class="nm">تصدير نسخة</div><div class="mt">ملف فيه كل الأصناف والعملاء والفواتير والصور</div></div><span style="color:#c3bab3">‹</span></button>' +
      '<button class="set" onclick="W.importBackup()"><div class="av">' + icon('i-upload', 17) + '</div>' +
      '<div class="grow"><div class="nm">استيراد نسخة</div><div class="mt">برجّع البيانات من ملف</div></div><span style="color:#c3bab3">‹</span></button></div>';
    b += '<div class="sec"><h2>الحماية</h2></div>';
    b += '<div class="card tight">' +
      '<div class="set"><div class="av">' + icon('i-lock', 17) + '</div>' +
      '<div class="grow"><div class="nm">قفل التطبيق برقم سري</div><div class="mt">' + (W.hasLock() ? 'محدد' : 'مش محدد') + '</div></div>' +
      '<button class="toggle ' + (W.hasLock() ? '' : 'off') + '" onclick="W.togglePin()"></button></div>' +
      (W.hasLock() ? '<button class="set" onclick="W.changePin()"><div class="av">' + icon('i-lock', 17) + '</div>' +
        '<div class="grow"><div class="nm">تغيير الرقم السري</div><div class="mt">' + s.settings.pin.length + ' أرقام</div></div><span style="color:#c3bab3">‹</span></button>' : '') +
      '<div class="set"><div class="av">' + icon('i-finger', 17) + '</div>' +
      '<div class="grow"><div class="nm">فتح بالبصمة</div><div class="mt">' + (s.settings.bio ? 'محدد · زي تطبيق المصاريف' : 'مش محدد') + '</div></div>' +
      '<button class="toggle ' + (s.settings.bio ? '' : 'off') + '" onclick="W.toggleBio()"></button></div></div>';
    b += '<div class="sec"><h2>عن التطبيق</h2></div>';
    b += '<div class="card"><div class="row" style="border-bottom:0"><div class="av">' + icon('i-box', 17) + '</div>' +
      '<div class="grow"><div class="nm">مخزون وحسابات الوادي</div><div class="mt">الإصدار 1.0 · شغال من غير إنترنت</div></div></div>' +
      '<div class="note" style="margin-top:6px">البيانات محفوظة على الموبايل. اعمل نسخة احتياطية كل فترة من فوق.</div></div>';
    b += '<div class="acts" style="margin-top:16px"><button class="btn d" onclick="W.wipeData()">مسح كل البيانات</button></div>';
    return { header: h, body: b };
  };
  W.editSetting = function (key) {
    var s = st();
    var isShop = key === 'shop';
    W.openSheet({
      title: isShop ? 'اسم الشغل' : 'العملة',
      body: '<div class="field"><label>' + (isShop ? 'الاسم' : 'رمز العملة') + '</label>' +
        '<input id="setVal" value="' + esc(isShop ? s.settings.shop : s.settings.currency) + '"></div>' +
        '<div class="acts"><button class="btn p" data-save>حفظ</button></div>',
      onMount: function (root, close) {
        root.querySelector('[data-save]').onclick = function () {
          var v = W.$('#setVal', root).value.trim();
          if (!v) { W.toast('اكتب قيمة'); return; }
          if (isShop) s.settings.shop = v; else s.settings.currency = v;
          W.save(); close(); W.rerender();
        };
      }
    });
  };
  W.togglePin = function () {
    var s = st();
    if (W.hasLock()) {
      W.confirmBox({ title: 'تقفل التطبيق؟', body: 'هيتشال الرقم السري، والتطبيق هيفتح على طول.', yes: 'شيل القفل', danger: true }, function () {
        s.settings.pin = ''; s.settings.bio = false; W.save(); W.rerender();
      });
    } else {
      W.changePin();
    }
  };
  W.changePin = function () {
    var s = st();
    W.openSheet({
      title: 'الرقم السري',
      body: '<div class="field"><label>الرقم السري (4 لـ 6 أرقام)</label><input id="pin1" type="tel" inputmode="numeric" maxlength="6" placeholder="••••"></div>' +
        '<div class="field"><label>تأكيد الرقم</label><input id="pin2" type="tel" inputmode="numeric" maxlength="6" placeholder="••••"></div>' +
        '<div class="note">الرقم ده بيفتح التطبيق. لو نسيته مش هتقدر تدخل، فالنسخة الاحتياطية مهمة.</div>' +
        '<div class="acts"><button class="btn p" data-save>حفظ</button></div>',
      onMount: function (root, close) {
        root.querySelector('[data-save]').onclick = function () {
          var a = W.$('#pin1', root).value.trim(), b2 = W.$('#pin2', root).value.trim();
          if (!/^\d{4,6}$/.test(a)) { W.toast('الرقم لازم 4 لـ 6 أرقام'); return; }
          if (a !== b2) { W.toast('الرقمين مش زي بعض'); return; }
          s.settings.pin = a; W.save(); close(); W.rerender(); W.toast('اتحفظ الرقم السري');
        };
      }
    });
  };
  W.toggleBio = function () {
    var s = st();
    if (!W.hasLock()) { W.toast('ظبط الرقم السري الأول'); return; }
    if (!s.settings.bio && !(W.NATIVE && WadiNative.isBiometricReady && WadiNative.isBiometricReady() === '1')) {
      W.toast('مفيش بصمة مسجلة على الموبايل'); return;
    }
    s.settings.bio = !s.settings.bio; W.save(); W.rerender();
  };
  W.wipeData = function () {
    W.confirmBox({ title: 'مسح كل البيانات', html: 'هتتمسح كل الأصناف والعملاء والفواتير والمصروفات.<br><br>اعمل نسخة احتياطية الأول لو محتاجها.', yes: 'امسح الكل', danger: true }, function () {
      var s = st();
      s.products = []; s.customers = []; s.invoices = []; s.payments = []; s.productions = []; s.expenses = [];
      W.save(); W.go('home', null, { replace: true }); W.toast('اتمسحت البيانات');
    });
  };

  /* ================= نماذج الصنف والعميل ================= */
  W.productSheet = function (id) {
    var s = st();
    var p = id ? W.product(id) : null;
    var body = '<div class="field"><label>اسم الصنف</label><input id="pName" placeholder="مثال: مكعبات حروف" value="' + esc(p ? p.name : '') + '"></div>' +
      '<div class="field"><label>سعر البيع للقطعة</label><input id="pPrice" type="number" inputmode="decimal" placeholder="0" value="' + esc(p ? p.price : '') + '"></div>' +
      '<div class="field"><label>تكلفة القطعة</label><input id="pCost" type="number" inputmode="decimal" placeholder="0" value="' + esc(p ? p.cost : '') + '">' +
      '<div class="hint">بتتحدث لوحدها مع كل عملية إنتاج.</div></div>' +
      (p ? '' : '<div class="field"><label>رصيد البداية — قطع</label><input id="pUnits" type="number" inputmode="numeric" placeholder="0" value="0"></div>' +
        '<div class="field"><label>رصيد البداية — علب</label><input id="pBoxes" type="number" inputmode="numeric" placeholder="0" value="0"></div>') +
      '<div class="acts">' + (p ? '<button class="btn d" data-del>امسح</button>' : '') + '<button class="btn p" data-save>حفظ</button></div>';
    W.openSheet({
      title: p ? 'تعديل الصنف' : 'صنف جديد', body: body,
      onMount: function (root, close) {
        root.querySelector('[data-save]').onclick = function () {
          var name = W.$('#pName', root).value.trim();
          var price = W.numval(W.$('#pPrice', root).value);
          var cost = W.numval(W.$('#pCost', root).value);
          if (!name) { W.toast('اكتب اسم الصنف'); return; }
          if (p) { p.name = name; p.price = W.round2(price); p.cost = W.round2(cost); }
          else {
            var units = W.intval(W.$('#pUnits', root).value), boxes = W.intval(W.$('#pBoxes', root).value);
            s.products.push({ id: W.uid('pr'), name: name, price: W.round2(price), cost: W.round2(cost), units: Math.max(0, units), boxes: Math.max(0, boxes), createdAt: W.todayISO() });
          }
          W.save(); close(); W.rerender(); W.toast(p ? 'اتعدل الصنف' : 'اتضاف الصنف');
        };
        var del = root.querySelector('[data-del]');
        if (del) del.onclick = function () {
          close();
          W.confirmBox({ title: 'مسح الصنف', body: 'هيتمسح من المخزون. الفواتير القديمة مش هتتأثر.', yes: 'امسح', danger: true }, function () {
            s.products = s.products.filter(function (x) { return x.id !== id; });
            W.save(); W.go('stock', null, { replace: true }); W.toast('اتمسح الصنف');
          });
        };
      }
    });
  };
  W.customerSheet = function (id) {
    var s = st();
    var c = id ? W.customer(id) : null;
    var body = '<div class="field"><label>اسم العميل</label><input id="cName" placeholder="اسم المحل أو الشخص" value="' + esc(c ? c.name : '') + '"></div>' +
      '<div class="field"><label>التليفون (اختياري)</label><input id="cPhone" type="tel" placeholder="01xxxxxxxxx" value="' + esc(c ? c.phone : '') + '"></div>' +
      '<div class="field"><label>الخصم % (اختياري)</label><input id="cDisc" type="number" inputmode="decimal" placeholder="0" value="' + esc(c ? c.discount : 0) + '">' +
      '<div class="hint">بيتحط لوحده في كل فاتورة للعميل، وتقدر تغيّره في الفاتورة.</div></div>' +
      '<div class="acts"><button class="btn p" data-save>حفظ</button></div>';
    W.openSheet({
      title: c ? 'تعديل العميل' : 'عميل جديد', body: body,
      onMount: function (root, close) {
        root.querySelector('[data-save]').onclick = function () {
          var name = W.$('#cName', root).value.trim();
          if (!name) { W.toast('اكتب اسم العميل'); return; }
          var phone = W.$('#cPhone', root).value.trim();
          var disc = W.numval(W.$('#cDisc', root).value);
          if (c) { c.name = name; c.phone = phone; c.discount = W.round2(disc); }
          else s.customers.push({ id: W.uid('cu'), name: name, phone: phone, discount: W.round2(disc), createdAt: W.todayISO() });
          W.save(); close(); W.rerender(); W.toast(c ? 'اتعدل العميل' : 'اتضاف العميل');
        };
      }
    });
  };
})();
