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
      room: { w: Math.round(st.room.w * 1000), d: Math.round(st.room.d * 1000), h: 3000 },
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
    techOffer: function () {
      var s = ready(); if (!s) return null;
      var blob = window.Offers.techOfferPDF(s);
      window.PDFKit.save(blob, (s.quote.no || "ISG") + "-technical-offer.pdf");
      toast(AR() ? "تم حفظ العرض الفني (PDF، 3 صفحات)" : "Technical offer saved (PDF, 3 pages)");
      return blob;
    }
  };

  function wire() {
    var map = { btnDrawings: api.drawings, btnDxf: api.dxf, btnPriceOffer: api.priceOffer, btnTechOffer: api.techOffer };
    Object.keys(map).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("click", function (e) { e.preventDefault(); map[id](); });
    });
  }

  window.ISGExports = api;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
