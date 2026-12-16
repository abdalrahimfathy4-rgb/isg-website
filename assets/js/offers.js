/* ISG planner — offers.js
   A4 documents on canvas: عرض السعر (price offer) + العرض الفني (technical offer). */
(function () {
  "use strict";
  var S = window.Sheets;
  var C = S.C, m = S.m;

  var CONTACT = {
    ar: "المجموعة العلمية المتكاملة",
    en: "Integrated Scientific Group",
    addr_ar: "68 شارع عمر بن الخطاب، الماظة، مصر الجديدة، القاهرة",
    addr_en: "68 Omar Ibn El-Khattab St., Almaza, Heliopolis, Cairo",
    phone: "(+2) 2 02 26908394",
    fax: "(+2) 2 02 26908396",
    mobile: "(+2) 010 2600 7171",
    email: "Info@isg-egy.com",
    site: "www.isg-egy.com"
  };

  function L(ar, en) { return S.AR() ? ar : en; }

  // W x D x H in cm, using the printed values (a printed range stays a range)
  function sizeText(g) {
    var p = g.p || {};
    function f(v, mm) { return (v !== undefined && v !== null && String(v).length) ? String(v) : String(Math.round(mm / 10)); }
    return f(p.wl, g.w) + " × " + f(p.dl, g.d) + " × " + f(p.hl, g.h);
  }

  function header(P, snap, docTitle, docNo, dateStr) {
    var ctx = P.ctx, W = m(210);
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, W, m(28));
    ctx.fillStyle = C.purple;
    ctx.fillRect(0, m(28), W, m(1.2));
    S.text(ctx, CONTACT.ar + " — " + CONTACT.en, W - m(12), m(9), { size: 11, weight: 700, color: "#ffffff" });
    S.text(ctx, L("تجهيزات معامل وأثاث طبي — مشروعات تسليم مفتاح", "Laboratory furniture, medical equipment and turnkey projects"),
      W - m(12), m(15), { size: 6.5, color: "#c3c8e6" });
    S.text(ctx, L("القاهرة، مصر", "Cairo, Egypt"), W - m(12), m(21), { size: 6.5, color: "#c3c8e6" });
    S.text(ctx, docTitle, m(12), m(10), { size: 12, weight: 800, color: "#ffffff", align: "left" });
    S.text(ctx, L("رقم المستند: ", "Doc no: ") + docNo, m(12), m(17), { size: 7, color: "#c3c8e6", align: "left" });
    S.text(ctx, L("التاريخ: ", "Date: ") + dateStr, m(12), m(22), { size: 7, color: "#c3c8e6", align: "left" });
  }

  function footer(P, pageNo, total) {
    var ctx = P.ctx, W = m(210), H = m(297);
    S.hline(ctx, m(12), W - m(12), H - m(20), { color: C.line, lw: m(0.25) });
    S.text(ctx, CONTACT.addr_ar, W - m(12), H - m(16), { size: 6.2, color: C.muted });
    // parentheses are stripped for display only: bidi handling in canvas drops the opening bracket
    S.text(ctx, (CONTACT.phone + " · " + CONTACT.fax + " · " + CONTACT.mobile).replace(/[()]/g, ""), W - m(12), H - m(12), { size: 6.2, color: C.muted, ltr: true });
    S.text(ctx, CONTACT.email + " · " + CONTACT.site, W - m(12), H - m(8), { size: 6.2, color: C.muted });
    S.text(ctx, L("صفحة " + pageNo + " من " + total, "Page " + pageNo + " of " + total), m(12), H - m(8), { size: 6.2, color: C.muted, align: "left" });
  }

  function infoTable(P, y, snap, t) {
    var ctx = P.ctx, W = m(210), x = m(12), w = W - m(24), rowH = m(8.5);
    var rows = [
      [L("العميل", "Client"), snap.quote.clientName || "—", L("الجهة / الشركة", "Company"), snap.quote.clientCompany || "—"],
      [L("المشروع", "Project"), snap.quote.projectName || "—", L("مساحة الغرفة (م)", "Room (m)"), (snap.room.w / 1000).toFixed(2) + " × " + (snap.room.d / 1000).toFixed(2) + " × " + ((snap.room.h || 2800) / 1000).toFixed(2)],
      [L("عدد القطع", "Items"), String(t.count) + L(" قطعة", ""), L("عدد البنود", "Line items"), String(snap.groups.length)]
    ];
    var cw = [w * 0.16, w * 0.34, w * 0.16, w * 0.34];
    rows.forEach(function (row, r) {
      var ry = y + r * rowH, cx = x + w;
      for (var c = 0; c < 4; c++) {
        cx -= cw[c];
        S.box(ctx, cx, ry, cw[c], rowH, { fill: c % 2 === 0 ? "#f4f5fb" : "#ffffff", stroke: C.line, lw: m(0.18) });
        // values that are just a dimension pair (e.g. "6.00 × 4.00") are drawn LTR, otherwise bidi reverses them
        var isDim = /^[0-9.]+(\s*×\s*[0-9.]+)+$/.test(String(row[c]));
        S.text(ctx, row[c], cx + cw[c] - m(2), ry + rowH / 2,
          { size: c % 2 === 0 ? 6.4 : 7, weight: c % 2 === 0 ? 400 : 700, color: c % 2 === 0 ? C.muted : C.ink, maxWidth: cw[c] - m(4), ltr: isDim });
      }
    });
    return y + rows.length * rowH;
  }

  function notice(P, y, text, tone) {
    var ctx = P.ctx, W = m(210), x = m(12), w = W - m(24);
    var lines = S.wrap(ctx, text, w - m(8), 7, 400);
    var h = m(4) + lines.length * m(4.2);
    S.box(ctx, x, y, w, h, { fill: tone === "warn" ? "#fff6e2" : "#f4f5fb", stroke: tone === "warn" ? "#e8cf94" : C.line, lw: m(0.25) });
    lines.forEach(function (ln, i) {
      S.text(ctx, ln, x + w - m(4), y + m(3.2) + i * m(4.2), { size: 7, color: tone === "warn" ? "#6b4d10" : C.ink });
    });
    return y + h;
  }

  function itemTable(P, y, snap, cols) {
    var ctx = P.ctx, W = m(210), x = m(12), w = W - m(24), rowH = m(7.4);
    ctx.fillStyle = C.navy; ctx.fillRect(x, y, w, m(8));
    var cx = x + w;
    cols.forEach(function (c) {
      S.text(ctx, c.head, cx - c.w / 2, y + m(4), { size: 6.6, weight: 700, color: "#ffffff", align: c.align || "center" });
      cx -= c.w;
    });
    var ry = y + m(8);
    snap.groups.forEach(function (g, idx) {
      if (idx % 2 === 0) { ctx.fillStyle = "#f7f8fd"; ctx.fillRect(x, ry, w, rowH); }
      S.box(ctx, x, ry, w, rowH, { stroke: C.line, lw: m(0.12) });
      var c2 = x + w;
      var vals = cols.map(function (c) { return c.get(g, idx); });
      cols.forEach(function (c, j) {
        S.text(ctx, vals[j], c2 - (c.align === "right" ? m(1.6) : c.w / 2), ry + rowH / 2,
          { size: 6.6, weight: j === 1 ? 600 : 400, color: C.ink, align: c.align || "center", maxWidth: c.w - m(2.5), ltr: !!c.ltr });
        c2 -= c.w;
      });
      ry += rowH;
    });
    return ry;
  }

  /* ================= price offer ================= */
  function priceOfferPDF(snap) {
    var t = S.totalsOf(snap);
    var dateStr = S.arDate(snap.quote.date);
    var docNo = (snap.quote.no || "ISG") + "-P";
    var pages = [];

    var P = S.page(210, 297);
    header(P, snap, L("عرض سعر مبدئي", "Preliminary price offer"), docNo, dateStr);
    var y = m(34);
    y = notice(P, y, L(
      "الأسعار غير معتمدة بعد. هذا المستند عرض مبدئي للتخطيط فقط وليس عرض سعر ملزمًا؛ تصدر الأسعار الرسمية من إدارة ISG بعد اعتماد قائمة الأسعار.",
      "Prices are not approved yet. This document is a preliminary planning offer and is not a binding quotation; official prices are issued by ISG management after the price list is approved."
    ), "warn") + m(4);

    y = infoTable(P, y, snap, t) + m(5);

    S.text(P.ctx, L("التخطيط المقترح — مسقط أفقي", "Proposed layout — plan"), m(198), y, { size: 9, weight: 800, color: C.navy });
    y += m(3);
    var pw = m(186), ph = m(100);
    var planCv = S.planImage(snap, Math.round(pw * 2), Math.round(ph * 2));
    S.box(P.ctx, m(12), y, pw, ph, { stroke: C.line, lw: m(0.22) });
    P.ctx.drawImage(planCv, m(12), y, pw, ph);
    y += ph + m(5);

    S.text(P.ctx, L("تصور مبدئي ثلاثي الأبعاد", "Preliminary 3D impression"), m(198), y, { size: 9, weight: 800, color: C.navy });
    y += m(3);
    var iw = m(120), ih = m(80);
    var isoCv = S.isoImage(snap, Math.round(iw * 2), Math.round(ih * 2));
    S.box(P.ctx, m(12), y, iw, ih, { stroke: C.line, lw: m(0.22) });
    P.ctx.drawImage(isoCv, m(12), y, iw, ih);
    var ny = y + m(4);
    [
      L("المساحة: ", "Area: ") + (snap.room.w / 1000).toFixed(2) + " × " + (snap.room.d / 1000).toFixed(2) + L(" م", " m"),
      L("عدد القطع: ", "Items: ") + String(t.count) + L(" قطعة", ""),
      L("عدد البنود: ", "Line items: ") + String(snap.groups.length),
      L("الرسم التوضيحي لا يُعتد به للتنفيذ؛ المرجع هو المسقط الأفقي.", "The 3D view is illustrative; the plan is the reference.")
    ].forEach(function (line, i) {
      S.text(P.ctx, line, m(198), ny + i * m(6), { size: 6.8, color: C.body || C.ink });
    });
    footer(P, 1, 2);
    pages.push({ canvas: P.cv, wmm: 210, hmm: 297, quality: 0.92 });

    // page 2
    var P2 = S.page(210, 297);
    header(P2, snap, L("عرض سعر مبدئي", "Preliminary price offer"), docNo, dateStr);
    var y2 = m(36);
    S.text(P2.ctx, L("جدول البنود", "Schedule of items"), m(198), y2, { size: 9.5, weight: 800, color: C.navy });
    y2 += m(4);
    var note = S.priceNote();
    var cols = [
      { head: "#", w: m(10), get: function (g, i) { return String(i + 1); } },
      { head: L("البند", "Item"), w: m(54), align: "right", get: function (g) { return g.p ? (S.AR() ? g.p.ar : g.p.en) : g.pid; } },
      { head: L("الكود", "Code"), w: m(20), ltr: true, get: function (g) { return g.p && g.p.model ? g.p.model : "—"; } },
      { head: L("المقاس (سم)", "Size (cm)"), w: m(38), ltr: true, get: sizeText },
      { head: L("العدد", "Qty"), w: m(16), get: function (g) { return String(g.count); } },
      { head: L("سعر الوحدة", "Unit price"), w: m(24), get: function (g) { return g.price == null ? "—" : S.money(g.price); } },
      { head: L("الإجمالي", "Total"), w: m(24), get: function (g) { return g.price == null ? "—" : S.money(g.price * g.count); } }
    ];
    y2 = itemTable(P2, y2, snap, cols) + m(4);

    var tx = m(120), tw = m(78), th = m(8);
    var rows2 = [
      [L("الإجمالي قبل الضريبة", "Subtotal"), t.hidden ? "—" : S.money(t.subtotal)],
      [L("ض.ق.م 14%", "VAT 14%"), t.hidden ? "—" : S.money(t.vat)],
      [L("الإجمالي التقديري", "Indicative total"), t.hidden ? "—" : S.money(t.total)]
    ];
    rows2.forEach(function (r, i) {
      var ry = y2 + i * th;
      S.box(P2.ctx, tx, ry, tw, th, { fill: i === 2 ? "#eef0f9" : "#ffffff", stroke: C.line, lw: m(0.2) });
      S.text(P2.ctx, r[0], tx + tw - m(2), ry + th / 2, { size: 7.4, weight: i === 2 ? 800 : 400, color: C.ink });
      S.text(P2.ctx, r[1], tx + m(2), ry + th / 2, { size: 7.4, weight: i === 2 ? 800 : 600, color: C.ink, align: "left" });
    });
    y2 += rows2.length * th + m(3);
    y2 = notice(P2, y2, note, "warn") + m(6);

    S.text(P2.ctx, L("ملاحظات وشروط", "Notes and conditions"), m(198), y2, { size: 9, weight: 800, color: C.navy });
    y2 += m(4);
    var conds = S.AR() ? [
      "الأسعار تقديرية وغير نهائية إلى أن تعتمدها إدارة ISG.",
      "لا تشمل الأعمال المدنية أو التمديدات أو التركيب إلا إذا نص العرض الرسمي على غير ذلك.",
      "المقاسات تُراجع بعد المعاينة على الطبيعة.",
      "شروط السداد ومدة التوريد والضمان تُحدد في العرض الرسمي."
    ] : [
      "Prices are preliminary until approved by ISG management.",
      "Civil works, services and installation are excluded unless the official offer states otherwise.",
      "Dimensions to be verified after a site survey.",
      "Payment terms, delivery time and warranty are set in the official offer."
    ];
    conds.forEach(function (c) {
      S.wrap(P2.ctx, "• " + c, m(150), 7, 400).forEach(function (ln) {
        S.text(P2.ctx, ln, m(198), y2, { size: 7, color: C.ink });
        y2 += m(4.2);
      });
    });

    var sy = Math.min(Math.max(y2 + m(12), m(196)), m(244));
    [L("إعداد", "Prepared"), L("اعتماد الإدارة", "Approved"), L("موافقة العميل", "Client acceptance")].forEach(function (lbl, i) {
      var bx = m(12) + i * m(64);
      S.text(P2.ctx, lbl, bx + m(52), sy, { size: 7, weight: 700, color: C.muted });
      S.hline(P2.ctx, bx, bx + m(56), sy + m(14), { color: "#9aa2c4", lw: m(0.25) });
      S.text(P2.ctx, L("الاسم / التوقيع", "Name / signature"), bx + m(52), sy + m(17), { size: 6, color: C.muted });
    });
    footer(P2, 2, 2);
    pages.push({ canvas: P2.cv, wmm: 210, hmm: 297, quality: 0.92 });

    return window.PDFKit.build(pages);
  }

  /* ================= technical offer ================= */
  function techOfferPDF(snap) {
    var t = S.totalsOf(snap);
    var dateStr = S.arDate(snap.quote.date);
    var docNo = (snap.quote.no || "ISG") + "-T";
    var pages = [];

    // cover
    var P = S.page(210, 297);
    var ctx = P.ctx;
    ctx.fillStyle = C.navy; ctx.fillRect(0, 0, m(210), m(120));
    ctx.fillStyle = C.purple; ctx.fillRect(0, m(120), m(210), m(2));
    S.text(ctx, CONTACT.ar, m(198), m(46), { size: 18, weight: 800, color: "#ffffff" });
    S.text(ctx, CONTACT.en, m(198), m(56), { size: 10, color: "#c3c8e6" });
    S.text(ctx, L("تجهيزات معامل وأثاث طبي ومستشفيات — مشروعات تسليم مفتاح",
      "Laboratory furniture, medical equipment and turnkey projects"), m(198), m(66), { size: 7.5, color: "#c3c8e6" });
    S.text(ctx, L("عرض فني", "Technical offer"), m(198), m(92), { size: 24, weight: 800, color: "#ffffff" });
    S.text(ctx, docNo + "  ·  " + dateStr, m(198), m(104), { size: 8, color: "#c3c8e6" });

    var y = m(134);
    var rows = [
      [L("العميل", "Client"), snap.quote.clientName || "—"],
      [L("الجهة / الشركة", "Company"), snap.quote.clientCompany || "—"],
      [L("المشروع", "Project"), snap.quote.projectName || "—"],
      [L("مساحة الغرفة", "Room"), (snap.room.w / 1000).toFixed(2) + " × " + (snap.room.d / 1000).toFixed(2) + L(" م", " m")],
      [L("عدد القطع", "Items"), String(t.count) + L(" قطعة", "") + " · " + String(snap.groups.length) + L(" بند", " line items")]
    ];
    rows.forEach(function (r, i) {
      var ry = y + i * m(10);
      S.box(ctx, m(12), ry, m(186), m(10), { fill: i % 2 === 0 ? "#f7f8fd" : "#ffffff", stroke: C.line, lw: m(0.18) });
      S.text(ctx, r[0], m(196), ry + m(5), { size: 7.4, color: C.muted });
      S.text(ctx, r[1], m(104), ry + m(5), { size: 8, weight: 700, color: C.ink, maxWidth: m(88) });
    });
    y += rows.length * m(10) + m(8);

    S.text(ctx, L("نطاق التوريد", "Scope of supply"), m(198), y, { size: 10, weight: 800, color: C.navy });
    y += m(5);
    var scope = L(
      "يقدم هذا العرض حصرًا مبدئيًا لتجهيز مساحة بمساحة " + (snap.room.w / 1000).toFixed(2) + " × " + (snap.room.d / 1000).toFixed(2) +
      " متر، ويشمل " + t.count + " قطعة موزعة على " + snap.groups.length + " بندًا حسب الجدول المرفق. التوزيع والمقاسات مبنية على التخطيط المرفق في هذا المستند.",
      "This offer sets out a preliminary scope for fitting out a space of " + (snap.room.w / 1000).toFixed(2) + " × " + (snap.room.d / 1000).toFixed(2) +
      " m, covering " + t.count + " items across " + snap.groups.length + " line items as listed overleaf. The layout and dimensions follow the drawing included in this document."
    );
    S.wrap(ctx, scope, m(186), 8.2, 400).forEach(function (ln) {
      S.text(ctx, ln, m(198), y, { size: 8.2, color: C.ink });
      y += m(5);
    });
    footer(P, 1, 3);
    pages.push({ canvas: P.cv, wmm: 210, hmm: 297, quality: 0.92 });

    // page 2: schedule + drawings
    var P2 = S.page(210, 297);
    header(P2, snap, L("عرض فني", "Technical offer"), docNo, dateStr);
    var y2 = m(36);
    S.text(P2.ctx, L("حصر البنود", "Schedule of supply"), m(198), y2, { size: 9.5, weight: 800, color: C.navy });
    y2 += m(4);
    var cols2 = [
      { head: "#", w: m(10), get: function (g, i) { return String(i + 1); } },
      { head: L("البند", "Item"), w: m(76), align: "right", get: function (g) { return g.p ? (S.AR() ? g.p.ar : g.p.en) : g.pid; } },
      { head: L("الكود", "Code"), w: m(20), ltr: true, get: function (g) { return g.p && g.p.model ? g.p.model : "—"; } },
      { head: L("المقاس (سم)", "Size (cm)"), w: m(50), ltr: true, get: sizeText },
      { head: L("العدد", "Qty"), w: m(30), get: function (g) { return String(g.count); } }
    ];
    y2 = itemTable(P2, y2, snap, cols2) + m(4);
    S.text(P2.ctx, L("المواصفات التفصيلية لكل بند حسب كتالوج منتجات ISG المعتمد.",
      "Detailed specifications for each item follow the approved ISG product catalogue."),
      m(198), y2, { size: 7, color: C.muted });
    y2 += m(6);
    var ops = (snap.room && snap.room.openings) || [];
    if (ops.length) {
      var fmt = function (o) { return Math.round(o.w / 10) + "×" + Math.round(o.h / 10); };
      var doors = ops.filter(function (o) { return o.kind === "door"; });
      var wins = ops.filter(function (o) { return o.kind === "window"; });
      var line = L("الأبواب والشبابيك كما حددها العميل: ", "Doors and windows as set by the client: ") +
        (doors.length ? L(doors.length + " باب (" + doors.map(fmt).join("، ") + " سم)",
                          doors.length + " door(s) (" + doors.map(fmt).join(", ") + " cm)") : L("لا أبواب", "no doors")) +
        " · " +
        (wins.length ? L(wins.length + " شباك (" + wins.map(fmt).join("، ") + " سم)",
                         wins.length + " window(s) (" + wins.map(fmt).join(", ") + " cm)") : L("لا شبابيك", "no windows"));
      S.text(P2.ctx, line, m(198), y2, { size: 7, color: C.muted, maxWidth: m(186) });
      y2 += m(8);
    }

    S.text(P2.ctx, L("التخطيط المقترح", "Proposed layout"), m(198), y2, { size: 9, weight: 800, color: C.navy });
    y2 += m(3);
    var pw = m(130), ph = m(88);
    var pcv = S.planImage(snap, Math.round(pw * 2), Math.round(ph * 2));
    S.box(P2.ctx, m(68), y2, pw, ph, { stroke: C.line, lw: m(0.2) });
    P2.ctx.drawImage(pcv, m(68), y2, pw, ph);
    var iw = m(52), ih = m(60);
    var icv = S.isoImage(snap, Math.round(iw * 2), Math.round(ih * 2));
    S.box(P2.ctx, m(12), y2, iw, ih, { stroke: C.line, lw: m(0.2) });
    P2.ctx.drawImage(icv, m(12), y2, iw, ih);
    footer(P2, 2, 3);
    pages.push({ canvas: P2.cv, wmm: 210, hmm: 297, quality: 0.92 });

    // page 3: notes and placeholders
    var P3 = S.page(210, 297);
    header(P3, snap, L("عرض فني", "Technical offer"), docNo, dateStr);
    var y3 = m(38);
    S.text(P3.ctx, L("ملاحظات التنفيذ", "Execution notes"), m(198), y3, { size: 9.5, weight: 800, color: C.navy });
    y3 += m(5);
    var notes = S.AR() ? [
      "التخطيط المرفق توضيحي للتوزيع، ويُراجع نهائيًا بعد معاينة الموقع.",
      "أي تعديل في أبعاد الغرفة أو الخدمات القائمة يؤثر على التوزيع ويُعاد اعتماده.",
      "الأعمال المدنية والكهربائية وتمديدات الصرف والتهوية ليست ضمن هذا النطاق إلا إذا نص العقد على غير ذلك."
    ] : [
      "The attached layout is illustrative and is confirmed after a site survey.",
      "Any change in room dimensions or existing services affects the layout and must be re-approved.",
      "Civil, electrical, drainage and ventilation works are outside this scope unless the contract states otherwise."
    ];
    notes.forEach(function (nline) {
      S.wrap(P3.ctx, "• " + nline, m(184), 7.6, 400).forEach(function (ln) {
        S.text(P3.ctx, ln, m(198), y3, { size: 7.6, color: C.ink });
        y3 += m(4.6);
      });
      y3 += m(1.6);
    });

    y3 += m(6);
    S.text(P3.ctx, L("بيانات تُستكمل من إدارة ISG", "To be completed by ISG management"), m(198), y3, { size: 9.5, weight: 800, color: C.navy });
    y3 += m(5);
    var placeholders = S.AR() ? [
      "[مدة التوريد — تُعتمد من الإدارة]",
      "[الضمان — تُعتمد من الإدارة]",
      "[شروط السداد — تُعتمد من الإدارة]",
      "[نطاق التركيب والتشغيل — يُعتمد من الإدارة]"
    ] : [
      "[Delivery period — to be confirmed by management]",
      "[Warranty — to be confirmed by management]",
      "[Payment terms — to be confirmed by management]",
      "[Installation and commissioning scope — to be confirmed by management]"
    ];
    placeholders.forEach(function (ph) {
      S.box(P3.ctx, m(12), y3 - m(1), m(186), m(9), { fill: "#fff6e2", stroke: "#e8cf94", lw: m(0.2) });
      S.text(P3.ctx, ph, m(196), y3 + m(3.5), { size: 7.6, color: "#6b4d10" });
      y3 += m(10.5);
    });

    var sy3 = m(240);
    [L("إعداد", "Prepared"), L("اعتماد الإدارة", "Approved"), L("موافقة العميل", "Client acceptance")].forEach(function (lbl, i) {
      var bx = m(12) + i * m(64);
      S.text(P3.ctx, lbl, bx + m(52), sy3, { size: 7, weight: 700, color: C.muted });
      S.hline(P3.ctx, bx, bx + m(56), sy3 + m(14), { color: "#9aa2c4", lw: m(0.25) });
      S.text(P3.ctx, L("الاسم / التوقيع", "Name / signature"), bx + m(52), sy3 + m(17), { size: 6, color: C.muted });
    });
    footer(P3, 3, 3);
    pages.push({ canvas: P3.cv, wmm: 210, hmm: 297, quality: 0.92 });

    return window.PDFKit.build(pages);
  }

  window.Offers = { priceOfferPDF: priceOfferPDF, techOfferPDF: techOfferPDF, contact: CONTACT };
})();
