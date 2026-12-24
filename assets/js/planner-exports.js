/* ISG planner — planner-exports.js
   يربط أزرار التصدير بمحرك المستندات. يحتاج window.ISGPlanner من planner.js. */
(function () {
  "use strict";
  var AR = function () { return (document.documentElement.lang || "ar").slice(0, 2) !== "en"; };
  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? String(el.value || "").trim() : ""; }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  var toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "planner-toast";
      toastEl.setAttribute("role", "status");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove("is-on"); }, 2200);
  }

  function quoteNo() {
    var d = new Date();
    return "ISG-" + String(d.getFullYear()).slice(2) + pad2(d.getMonth() + 1) + pad2(d.getDate());
  }

  function snapshot() {
    if (!window.ISGPlanner) return null;
    var st = window.ISGPlanner.getState();
    var items = (st.items || []).map(function (it) {
      return {
        uid: it.uid, pid: it.p.id,
        x: Math.round(it.x * 1000), y: Math.round(it.y * 1000),
        w: Math.round(it.p.w * 1000), d: Math.round(it.p.d * 1000), h: Math.round(it.p.h * 1000),
        rot: (it.rot % 2) * 90, price: (it.p.price == null ? null : it.p.price), qty: 1
      };
    });
    var snap = {
      room: {
        w: Math.round(st.room.w * 1000),
        d: Math.round(st.room.d * 1000),
        h: Math.round((st.room.h || 2.8) * 1000),
        openings: (st.room.openings || []).map(function (o) {
          return {
            kind: o.kind, wall: o.wall,
            at: Math.round(o.at * 1000), w: Math.round(o.w * 1000),
            h: Math.round((o.h || 2.1) * 1000), sill: Math.round((o.sill || 0) * 1000)
          };
        })
      },
      items: items,
      quote: {
        no: quoteNo(), date: new Date().toISOString(),
        clientName: val("qClient"), clientCompany: val("qCompany"), projectName: val("qProject")
      },
      meta: window.ISG_CATALOG.meta
    };
    snap.groups = window.Sheets.groupsOf(snap, window.Sheets.byIdMap());
    return snap;
  }

  function ready() {
    var snap = snapshot();
    if (!snap) { toast(AR() ? "أداة المخطط لم تُحمّل بعد" : "The planner is not loaded"); return null; }
    if (!snap.items.length) {
      toast(AR() ? "أضف عناصر إلى المخطط أولًا" : "Add items to the plan first");
      return null;
    }
    return snap;
  }

  var api = {
    snapshot: snapshot,
    drawings: function () {
      var s = ready(); if (!s) return null;
      var blob = window.Sheets.drawingsPDF(s);
      window.PDFKit.save(blob, (s.quote.no || "ISG") + "-drawings.pdf");
      toast(AR() ? "تم حفظ حزمة المخططات (A3، صفحتان)" : "Drawing pack saved (A3, 2 sheets)");
      return blob;
    },
    dxf: function () {
      var s = ready(); if (!s) return null;
      var text = window.DXF.build(s, window.Sheets.byIdMap());
      var blob = new Blob([text], { type: "application/dxf" });
      window.PDFKit.save(blob, (s.quote.no || "ISG") + ".dxf");
      toast(AR() ? "تم تصدير ملف DXF" : "DXF exported");
      return text;
    },
    priceOffer: function () {
      var s = ready(); if (!s) return null;
      var blob = window.Offers.priceOfferPDF(s);
      window.PDFKit.save(blob, (s.quote.no || "ISG") + "-price-offer.pdf");
      toast(AR() ? "تم حفظ عرض السعر (PDF، صفحتان)" : "Price offer saved (PDF, 2 pages)");
      return blob;
    },
    csv: function () {
      var s = ready(); if (!s) return null;
      var note = AR() ? window.ISG_CATALOG.meta.note_ar : window.ISG_CATALOG.meta.note_en;
      function cell(v) {
        var t = String(v == null ? "" : v);
        return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
      }
      var rows = [];
      rows.push([AR() ? "طلب عرض سعر مبدئي" : "Preliminary quotation request"]);
      rows.push([AR() ? "رقم المستند" : "Document no", s.quote.no]);
      rows.push([AR() ? "التاريخ" : "Date", s.quote.date.slice(0, 10)]);
      rows.push([AR() ? "أبعاد الغرفة (م)" : "Room (m)",
                 (s.room.w / 1000).toFixed(2) + " x " + (s.room.d / 1000).toFixed(2) + " x " + (s.room.h / 1000).toFixed(2)]);
      rows.push([AR() ? "العميل" : "Client", s.quote.clientName || ""]);
      rows.push([AR() ? "الجهة" : "Company", s.quote.clientCompany || ""]);
      rows.push([AR() ? "المشروع" : "Project", s.quote.projectName || ""]);
      rows.push([]);
      rows.push([AR() ? "م" : "#", AR() ? "الصنف" : "Item", AR() ? "الكود" : "Model",
                 "W (cm)", "D (cm)", "H (cm)", AR() ? "العدد" : "Qty",
                 AR() ? "سعر الوحدة" : "Unit price", AR() ? "الإجمالي" : "Total"]);
      s.groups.forEach(function (g, i) {
        var p = g.p || {};
        var cm = function (v, mm) { return (v !== undefined && v !== null && String(v).length) ? String(v) : String(Math.round(mm / 10)); };
        /* where the client's drawing measured the piece, the row carries the
           measured width and depth so the CSV agrees with the plan and the 3D */
        var md = window.ISGPlanner && window.ISGPlanner.measured ? window.ISGPlanner.measured(p) : null;
        rows.push([i + 1, AR() ? (p.ar || g.pid) : (p.en || g.pid), p.model || "",
                   md ? (md.w * 100).toFixed(1) : cm(p.wl, g.w),
                   md ? (md.d * 100).toFixed(1) : cm(p.dl, g.d),
                   cm(p.hl, g.h), g.count,
                   g.price == null ? note : g.price, g.price == null ? note : g.price * g.count]);
      });
      rows.push([]);
      rows.push([AR() ? "الإجمالي التقديري" : "Indicative total",
                 s.totals && s.totals.hidden ? note : (s.totals ? s.totals.total : "")]);
      rows.push([note]);
      var csv = "\ufeff" + rows.map(function (r) { return r.map(cell).join(","); }).join("\r\n");
      var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      window.PDFKit.save(blob, (s.quote.no || "ISG") + "-items.csv");
      toast(AR() ? "تم تصدير جدول العناصر (CSV)" : "Item list exported (CSV)");
      return csv;
    },
    techOffer: function () {
      var s = ready(); if (!s) return null;
      var blob = window.Offers.techOfferPDF(s);
      window.PDFKit.save(blob, (s.quote.no || "ISG") + "-technical-offer.pdf");
      toast(AR() ? "تم حفظ العرض الفني (PDF، 3 صفحات)" : "Technical offer saved (PDF, 3 pages)");
      return blob;
    },
    /* Carries the plan to quote.html so the request the client sends already
       says what the room holds; nothing leaves the browser until they send it. */
    toQuote: function () {
      var s = ready(); if (!s) return null;
      function cm(v, mm) { return (v !== undefined && v !== null && String(v).length) ? String(v) : String(Math.round(mm / 10)); }
      var plan = {
        v: 1,
        no: s.quote.no,
        date: s.quote.date,
        room: { w: s.room.w / 1000, d: s.room.d / 1000, h: s.room.h / 1000 },
        openings: (s.room.openings || []).length,
        client: s.quote.clientName, company: s.quote.clientCompany, project: s.quote.projectName,
        note: (window.ISG_CATALOG.meta || {}).note_ar || "",
        lines: (s.groups || []).map(function (g) {
          var p = g.p || {};
          var md = window.ISGPlanner && window.ISGPlanner.measured ? window.ISGPlanner.measured(p) : null;
          return {
            name: AR() ? (p.ar || g.pid) : (p.en || g.pid),
            model: p.model || "",
            size: md ? (md.w.toFixed(2) + " × " + md.d.toFixed(2) + " m")
                     : (cm(p.wl, g.w) + " × " + cm(p.dl, g.d) + " × " + cm(p.hl, g.h)),
            qty: g.count
          };
        })
      };
      try { localStorage.setItem("isg-plan-v1", JSON.stringify(plan)); } catch (err) {}
      toast(AR() ? "جارٍ فتح طلب عرض السعر مع مخططك" : "Opening the quote request with your plan");
      window.setTimeout(function () { window.location.href = "quote.html"; }, 220);
      return plan;
    }
  };

  function wire() {
    var map = {
      btnDrawings: api.drawings, btnDxf: api.dxf,
      btnPriceOffer: api.priceOffer, btnTechOffer: api.techOffer, btnCsv: api.csv,
      btnToQuote: api.toQuote
    };
    Object.keys(map).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("click", function (e) { e.preventDefault(); map[id](); });
    });
  }

  window.ISGExports = api;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
