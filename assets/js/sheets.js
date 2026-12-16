/* ISG planner — sheets.js
   A3 drawing sheets on canvas (2D plan + isometric) for the site planner.
   Snapshot is millimetre-based: {room:{w,d,h}, items:[{pid,x,y,w,d,h,rot}], quote:{...}, images:{}} */
(function () {
  "use strict";

  var DPI = 150;
  var C = {
    navy: "#1b1f4b", purple: "#6b2f96", gold: "#b8912f",
    ink: "#1a1c33", muted: "#5a6480", line: "#c9cde3", soft: "#f4f5fb", warm: "#fff6e2"
  };
  var FONT = '"IBM Plex Sans Arabic","Tajawal",sans-serif';
  var AR = function () { return (document.documentElement.lang || "ar").slice(0, 2) !== "en"; };

  function m(v) { return v * DPI / 25.4; }
  function pt(v) { return v * DPI / 72; }

  function page(wmm, hmm) {
    var cv = document.createElement("canvas");
    cv.width = Math.round(m(wmm)); cv.height = Math.round(m(hmm));
    var ctx = cv.getContext("2d");
    ctx.direction = AR() ? "rtl" : "ltr";
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
    return { cv: cv, ctx: ctx, wmm: wmm, hmm: hmm };
  }

  function setFont(ctx, sizePt, weight) {
    ctx.font = (weight || 400) + " " + pt(sizePt).toFixed(1) + "px " + FONT;
  }
  function text(ctx, str, x, y, o) {
    o = o || {};
    setFont(ctx, o.size || 9, o.weight || 400);
    ctx.fillStyle = o.color || C.ink;
    ctx.textAlign = o.align || "right";
    ctx.textBaseline = o.baseline || "middle";
    var s = String(str == null ? "" : str);
    var prevDir = ctx.direction;
    if (o.ltr) { ctx.direction = "ltr"; s = "\u200E" + s; }
    if (o.maxWidth) ctx.fillText(s, x, y, o.maxWidth); else ctx.fillText(s, x, y);
    if (o.ltr) ctx.direction = prevDir;
  }
  function textL(ctx, str, x, y, o) { o = o || {}; o.align = "left"; text(ctx, str, x, y, o); }
  function wrap(ctx, str, maxW, sizePt, weight) {
    setFont(ctx, sizePt, weight);
    var words = String(str).split(/\s+/), lines = [], cur = "";
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + " " + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = words[i]; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function box(ctx, x, y, w, h, o) {
    o = o || {};
    if (o.fill) { ctx.fillStyle = o.fill; ctx.fillRect(x, y, w, h); }
    if (o.stroke) {
      ctx.strokeStyle = o.stroke; ctx.lineWidth = o.lw || m(0.3);
      ctx.strokeRect(x, y, w, h);
    }
  }
  function hline(ctx, x1, x2, y, o) {
    o = o || {}; ctx.strokeStyle = o.color || C.line; ctx.lineWidth = o.lw || m(0.25);
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
  }

  /* ---------- data ---------- */
  function byIdMap() {
    var map = {};
    (window.ISG_CATALOG.products || []).forEach(function (p) { map[p.id] = p; });
    return map;
  }
  function foot(it) {
    var swap = (it.rot % 180) !== 0;
    return { w: swap ? it.d : it.w, d: swap ? it.w : it.d };
  }
  function groupsOf(snap, byId) {
    var order = [], map = {};
    snap.items.forEach(function (it) {
      if (!map[it.pid]) {
        map[it.pid] = { pid: it.pid, count: 0, p: byId[it.pid], w: it.w, d: it.d, h: it.h, price: it.price };
        order.push(it.pid);
      }
      map[it.pid].count++;
    });
    return order.map(function (k) { return map[k]; });
  }
  function priceNote() {
    var meta = window.ISG_CATALOG.meta || {};
    return AR() ? (meta.note_ar || "السعر عند اعتماد الإدارة") : (meta.note_en || "Price on management approval");
  }
  function totalsOf(snap) {
    var sub = 0, hidden = false;
    snap.items.forEach(function (it) {
      if (it.price == null) hidden = true; else sub += it.price * (it.qty || 1);
    });
    var rate = 0.14;
    return { subtotal: sub, vat: Math.round(sub * rate), total: sub + Math.round(sub * rate), rate: rate, count: snap.items.length, hidden: hidden };
  }
  function money(n) {
    if (n == null || isNaN(n)) return priceNote();
    var cur = AR() ? (window.ISG_CATALOG.meta.currency_ar || "ج.م") : (window.ISG_CATALOG.meta.currency_en || "EGP");
    return new Intl.NumberFormat("en-US").format(Math.round(n)) + " " + cur;
  }
  function arDate(iso) {
    var d = iso ? new Date(iso) : new Date();
    try {
      return new Intl.DateTimeFormat(AR() ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(d);
    } catch (e) { return d.toISOString().slice(0, 10); }
  }

  /* ---------- 2D plan ---------- */
  function drawPlan(ctx, area, snap, byId, opts) {
    opts = opts || {};
    var room = snap.room;
    var pad = m(opts.pad || 20);
    var ax = area.x + pad, ay = area.y + pad, aw = area.w - pad * 2, ah = area.h - pad * 2;
    var denoms = [20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200];
    var denom = denoms[denoms.length - 1], s = 0;
    for (var i = 0; i < denoms.length; i++) {
      var cand = m(1) / denoms[i];
      if (room.w * cand <= aw && room.d * cand <= ah) { denom = denoms[i]; s = cand; break; }
    }
    if (!s) s = m(1) / denom;
    var dw = room.w * s, dh = room.d * s;
    var ox = ax + (aw - dw) / 2, oy = ay + (ah - dh) / 2;
    function X(mm) { return ox + mm * s; }
    function Y(mm) { return oy + mm * s; }

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(X(0), Y(0), dw, dh);
    for (var gx = 0; gx <= room.w + 1; gx += 500) {
      ctx.strokeStyle = gx % 1000 === 0 ? "#dfe3f2" : "#f0f2f9";
      ctx.lineWidth = m(0.12);
      ctx.beginPath(); ctx.moveTo(X(gx), Y(0)); ctx.lineTo(X(gx), Y(room.d)); ctx.stroke();
    }
    for (var gy = 0; gy <= room.d + 1; gy += 500) {
      ctx.strokeStyle = gy % 1000 === 0 ? "#dfe3f2" : "#f0f2f9";
      ctx.beginPath(); ctx.moveTo(X(0), Y(gy)); ctx.lineTo(X(room.w), Y(gy)); ctx.stroke();
    }

    // items
    var tagOf = {}, tag = 0;
    snap.items.forEach(function (it) { if (!tagOf[it.pid]) { tag++; tagOf[it.pid] = tag; } });

    snap.items.forEach(function (it) {
      var p = byId[it.pid] || {};
      var f = foot(it);
      var x = X(it.x), y = Y(it.y), w = f.w * s, h = f.d * s;
      ctx.fillStyle = p.color || "#cfd3ee";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#3a3b8f"; ctx.lineWidth = m(0.3);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "rgba(27,31,75,.45)";
      if (it.rot === 0) ctx.fillRect(x, y + h - m(1.1), w, m(1.1));
      else if (it.rot === 180) ctx.fillRect(x, y, w, m(1.1));
      else if (it.rot === 90) ctx.fillRect(x, y, m(1.1), h);
      else ctx.fillRect(x + w - m(1.1), y, m(1.1), h);
      if (w > m(14) && h > m(8)) {
        var nm = AR() ? p.ar : p.en;
        if (nm) text(ctx, nm, x + w / 2, y + h / 2, { size: 6.5, color: "#2b3160", align: "center", maxWidth: w - m(3) });
      }
    });

    // tags
    snap.items.forEach(function (it) {
      var f = foot(it);
      var cx = X(it.x + f.w) - m(2.6), cy = Y(it.y) + m(2.6), r = m(3.2);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = C.navy; ctx.fill();
      ctx.fillStyle = "#ffffff";
      setFont(ctx, 7, 700); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(tagOf[it.pid]), cx, cy + m(0.2));
    });

    // room outline (thick)
    ctx.strokeStyle = C.navy; ctx.lineWidth = m(1.3);
    ctx.strokeRect(X(0), Y(0), dw, dh);

    // doors and windows, exactly where the client placed them
    (room.openings || []).forEach(function (op) {
      var a, b, r = op.w * s;
      if (op.wall === "n" || op.wall === "s") {
        var yy = op.wall === "n" ? 0 : room.d;
        a = { x: X(op.at), y: Y(yy) }; b = { x: X(op.at + op.w), y: Y(yy) };
      } else {
        var xx = op.wall === "w" ? 0 : room.w;
        a = { x: X(xx), y: Y(op.at) }; b = { x: X(xx), y: Y(op.at + op.w) };
      }
      ctx.save();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = m(1.9);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
      ctx.save();
      if (op.kind === "door") {
        ctx.strokeStyle = "#8a6a2a"; ctx.lineWidth = m(0.25);
        var s0 = 0, e0 = Math.PI / 2;
        if (op.wall === "s") { s0 = -Math.PI / 2; e0 = 0; }
        if (op.wall === "e") { s0 = Math.PI / 2; e0 = Math.PI; }
        ctx.beginPath(); ctx.arc(a.x, a.y, r, s0, e0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      } else {
        ctx.strokeStyle = "#2f6ba8"; ctx.lineWidth = m(0.55);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.restore();
    });

    // dimensions
    ctx.strokeStyle = C.muted; ctx.lineWidth = m(0.18);
    var dy = Y(room.d) + m(12);
    ctx.beginPath(); ctx.moveTo(X(0), dy); ctx.lineTo(X(room.w), dy); ctx.stroke();
    [0, room.w].forEach(function (mmx) {
      ctx.beginPath(); ctx.moveTo(X(mmx), dy - m(2)); ctx.lineTo(X(mmx), dy + m(2)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(mmx), Y(mmx === 0 ? 0 : room.d)); ctx.lineTo(X(mmx), dy); ctx.stroke();
    });
    text(ctx, String(room.w) + (AR() ? " مم" : " mm"), (X(0) + X(room.w)) / 2, dy - m(3.6), { size: 7, color: C.muted, align: "center" });

    var dx = X(0) - m(12);
    ctx.beginPath(); ctx.moveTo(dx, Y(0)); ctx.lineTo(dx, Y(room.d)); ctx.stroke();
    [0, room.d].forEach(function (mmy) {
      ctx.beginPath(); ctx.moveTo(dx - m(2), Y(mmy)); ctx.lineTo(dx + m(2), Y(mmy)); ctx.stroke();
    });
    ctx.save();
    ctx.translate(dx - m(3.6), (Y(0) + Y(room.d)) / 2);
    ctx.rotate(-Math.PI / 2);
    text(ctx, String(room.d) + (AR() ? " مم" : " mm"), 0, 0, { size: 7, color: C.muted, align: "center" });
    ctx.restore();

    ctx.restore();
    return { denom: denom, s: s };
  }

  /* ---------- isometric (ported from planner.js) ---------- */
  function drawIso(ctx, area, snap, byId) {
    var room = { w: snap.room.w / 1000, d: snap.room.d / 1000 };
    var hmax = 0.9;
    snap.items.forEach(function (it) { var hh = (it.h || 900) / 1000; if (hh > hmax) hmax = hh; });
    var cos = Math.cos(Math.PI / 6), sin = Math.sin(Math.PI / 6);
    var projW = (room.w + room.d) * cos;
    var projH = (room.w + room.d) * sin + hmax;
    var s = Math.min(area.w * 0.9 / projW, area.h * 0.9 / projH);
    var cx = area.x + area.w / 2;
    var cy = area.y + area.h / 2 + hmax * s / 2;

    function proj(x, y, z) {
      return {
        x: cx + (x - room.w / 2) * cos * s - (y - room.d / 2) * cos * s,
        y: cy + (x - room.w / 2) * sin * s + (y - room.d / 2) * sin * s - z * s
      };
    }
    function face(pts, color, stroke) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
      ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = stroke || "rgba(58,59,143,.4)"; ctx.lineWidth = m(0.25); ctx.stroke();
    }
    function shade(hex, pct) {
      var n = parseInt(String(hex || "#cfd3ee").replace("#", ""), 16);
      var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      r = Math.max(0, Math.min(255, Math.round(r + r * pct / 100)));
      g = Math.max(0, Math.min(255, Math.round(g + g * pct / 100)));
      b = Math.max(0, Math.min(255, Math.round(b + b * pct / 100)));
      return "rgb(" + r + "," + g + "," + b + ")";
    }

    var f = [proj(0, 0, 0), proj(room.w, 0, 0), proj(room.w, room.d, 0), proj(0, room.d, 0)];
    ctx.beginPath();
    ctx.moveTo(f[0].x, f[0].y);
    for (var i = 1; i < 4; i++) ctx.lineTo(f[i].x, f[i].y);
    ctx.closePath();
    ctx.fillStyle = "#f7f8fd"; ctx.fill();
    ctx.strokeStyle = "#c9cde3"; ctx.lineWidth = m(0.35); ctx.stroke();

    for (var gx = 1; gx < room.w; gx++) {
      var a = proj(gx, 0, 0), b = proj(gx, room.d, 0);
      ctx.strokeStyle = "#eceef8"; ctx.lineWidth = m(0.15);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (var gy = 1; gy < room.d; gy++) {
      var c = proj(0, gy, 0), d = proj(room.w, gy, 0);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }

    var sorted = snap.items.slice().sort(function (p, q) {
      return ((p.x + p.y) - (q.x + q.y));
    });
    sorted.forEach(function (it) {
      var p = byId[it.pid] || {};
      var fw = foot(it);
      var x0 = it.x / 1000, y0 = it.y / 1000;
      var x1 = x0 + fw.w / 1000, y1 = y0 + fw.d / 1000;
      var h = (it.h || 900) / 1000;
      var base = [proj(x0, y0, 0), proj(x1, y0, 0), proj(x1, y1, 0), proj(x0, y1, 0)];
      var top = [proj(x0, y0, h), proj(x1, y0, h), proj(x1, y1, h), proj(x0, y1, h)];
      var col = p.color || "#cfd3ee";
      face([base[1], base[2], top[2], top[1]], shade(col, -18));
      face([base[3], base[2], top[2], top[3]], shade(col, -34));
      face(top, col);
    });
  }

  function scaleBar(ctx, x, y, denom, opts) {
    opts = opts || {};
    var totalM = opts.metres || 5;
    var wPerM = m(1000) / denom;
    var h = m(2.4);
    text(ctx, (AR() ? "مقياس الرسم 1:" : "Scale 1:") + denom, x + totalM * wPerM, y - m(3.4), { size: 8, weight: 700, color: C.navy });
    for (var i = 0; i < totalM; i++) {
      ctx.fillStyle = i % 2 === 0 ? C.navy : "#ffffff";
      ctx.fillRect(x + i * wPerM, y, wPerM, h);
      ctx.strokeStyle = C.navy; ctx.lineWidth = m(0.15);
      ctx.strokeRect(x + i * wPerM, y, wPerM, h);
    }
    for (var k = 0; k <= totalM; k++) {
      text(ctx, String(k), x + k * wPerM, y + h + m(2.4), { size: 6.2, color: C.muted, align: "center" });
    }
    text(ctx, AR() ? "متر" : "m", x - m(2), y + h + m(2.4), { size: 6.2, color: C.muted, align: "right" });
  }

  function titleBlock(ctx, x, y, w, h, info) {
    box(ctx, x, y, w, h, { fill: "#ffffff", stroke: C.navy, lw: m(0.5) });
    var headH = m(12);
    ctx.fillStyle = C.navy; ctx.fillRect(x, y, w, headH);
    text(ctx, AR() ? "المجموعة العلمية المتكاملة — ISG" : "Integrated Scientific Group — ISG",
      x + w - m(4), y + m(4.6), { size: 9.5, weight: 700, color: "#ffffff" });
    text(ctx, AR() ? "تجهيزات معامل وأثاث طبي — مشروعات تسليم مفتاح" : "Laboratory furniture, medical equipment and turnkey projects",
      x + w - m(4), y + m(9), { size: 6, color: "#c3c8e6" });

    var rows = [
      [AR() ? "المشروع" : "Project", info.project || "—", AR() ? "العميل" : "Client", info.client || "—"],
      [AR() ? "نوع المستند" : "Document", info.docType || "—", AR() ? "رقم المستند" : "Doc no.", info.docNo || "—"],
      [AR() ? "مقياس الرسم" : "Scale", info.denom === "—" ? "—" : "1:" + info.denom, AR() ? "التاريخ" : "Date", info.date || "—"],
      [AR() ? "الغرفة" : "Room", (info.roomW / 1000).toFixed(2) + " × " + (info.roomD / 1000).toFixed(2) + (AR() ? " م" : " m"),
        AR() ? "عدد القطع" : "Items", String(info.count)]
    ];
    var bodyH = (h - headH) / 4, cw = w / 4;
    for (var r = 0; r < 4; r++) {
      var ry = y + headH + r * bodyH;
      for (var c = 0; c < 4; c++) {
        var cx = x + w - (c + 1) * cw;
        if (c % 2 === 0) { ctx.fillStyle = "#f4f5fb"; ctx.fillRect(cx, ry, cw, bodyH); }
        box(ctx, cx, ry, cw, bodyH, { stroke: C.line, lw: m(0.18) });
      }
      for (var c2 = 0; c2 < 2; c2++) {
        var labelX = x + w - (c2 * 2 + 1) * cw;
        var valX = x + w - (c2 * 2 + 2) * cw;
        text(ctx, rows[r][c2 * 2], labelX + cw - m(2), ry + bodyH / 2, { size: 6.2, color: C.muted, maxWidth: cw - m(4) });
        text(ctx, String(rows[r][c2 * 2 + 1] || ""), valX + cw - m(2), ry + bodyH / 2,
          { size: 7, weight: 700, color: C.ink, maxWidth: cw - m(5) });
      }
    }
  }

  function schedule(ctx, x, y, w, maxH, groups) {
    text(ctx, AR() ? "جدول البنود" : "Schedule of items", x + w, y, { size: 9, weight: 800, color: C.navy });
    var top = y + m(5), rowH = m(7);
    var cols = [w * 0.09, w * 0.45, w * 0.32, w * 0.14];
    ctx.fillStyle = C.navy; ctx.fillRect(x, top, w, rowH);
    var heads = AR() ? ["#", "البند", "المقاس (سم)", "العدد"] : ["#", "Item", "Size (cm)", "Qty"];
    var cx = x + w;
    for (var i = 0; i < cols.length; i++) {
      text(ctx, heads[i], cx - cols[i] / 2, top + rowH / 2, { size: 6.8, weight: 700, color: "#ffffff", align: "center" });
      cx -= cols[i];
    }
    var ry = top + rowH;
    groups.forEach(function (g, idx) {
      if (ry + rowH > top + maxH) return;
      if (idx % 2 === 0) { ctx.fillStyle = "#f7f8fd"; ctx.fillRect(x, ry, w, rowH); }
      box(ctx, x, ry, w, rowH, { stroke: C.line, lw: m(0.12) });
      var c2 = x + w;
      var vals = [String(idx + 1), (g.p && (AR() ? g.p.ar : g.p.en)) || g.pid,
        Math.round(g.w / 10) + " × " + Math.round(g.d / 10) + " × " + Math.round(g.h / 10), String(g.count)];
      for (var j = 0; j < cols.length; j++) {
        text(ctx, vals[j], c2 - (j === 1 ? m(1.4) : cols[j] / 2), ry + rowH / 2,
          { size: 6.5, weight: j === 1 ? 600 : 400, color: C.ink, align: j === 1 ? "right" : "center", maxWidth: cols[j] - m(2) });
        c2 -= cols[j];
      }
      ry += rowH;
    });
  }

  function sheetFrame(ctx, P) {
    box(ctx, m(6), m(6), m(P.wmm - 12), m(P.hmm - 12), { stroke: C.navy, lw: m(0.6) });
  }

  function drawingsPDF(snap) {
    var byId = byIdMap();
    var groups = groupsOf(snap, byId);
    var t = totalsOf(snap);
    var pages = [];

    // ----- sheet 1: plan -----
    var P = page(420, 297), ctx = P.ctx;
    sheetFrame(ctx, P);
    var planArea = { x: m(9), y: m(9), w: m(286), h: m(224) };
    box(ctx, planArea.x, planArea.y, planArea.w, planArea.h, { stroke: C.line, lw: m(0.22) });
    var pr = drawPlan(ctx, planArea, snap, byId);
    scaleBar(ctx, m(14), m(242), pr.denom, { metres: 5 });
    schedule(ctx, m(300), m(12), m(110), m(140), groups);

    text(ctx, AR() ? "ملاحظات" : "Notes", m(410), m(162), { size: 9, weight: 800, color: C.navy });
    var notes = AR() ? [
      "المقاسات بالمليمتر. المخطط توضيحي للتوزيع وليس رسمًا تنفيذيًا.",
      "القطع مرقمة حسب جدول البنود أعلى اليمين.",
      "أبعاد الغرفة قابلة للتعديل بعد المعاينة على الطبيعة.",
      "ارتفاع القطع معتمد على كتالوج المنتجات."
    ] : [
      "All dimensions in millimetres. Layout is illustrative, not a construction drawing.",
      "Item tags match the schedule above.",
      "Room dimensions to be confirmed after a site survey.",
      "Item heights are taken from the product catalogue."
    ];
    var ny = m(170);
    notes.forEach(function (nline) {
      wrap(ctx, "• " + nline, m(108), 7, 400).forEach(function (ln) {
        text(ctx, ln, m(410), ny, { size: 7, color: C.ink });
        ny += m(4.4);
      });
      ny += m(1.4);
    });

    titleBlock(ctx, m(250), m(234), m(160), m(54), {
      project: snap.quote.projectName, client: snap.quote.clientCompany || snap.quote.clientName,
      docType: AR() ? "مخطط معماري مبدئي — مسقط أفقي" : "Preliminary layout — plan",
      docNo: (snap.quote.no || "—") + "-D1", denom: pr.denom, date: arDate(snap.quote.date),
      roomW: snap.room.w, roomD: snap.room.d, count: t.count
    });
    pages.push({ canvas: P.cv, wmm: 420, hmm: 297, quality: 0.92 });

    // ----- sheet 2: isometric -----
    var P2 = page(420, 297), c2 = P2.ctx;
    sheetFrame(c2, P2);
    var isoArea = { x: m(9), y: m(9), w: m(402), h: m(212) };
    box(c2, isoArea.x, isoArea.y, isoArea.w, isoArea.h, { stroke: C.line, lw: m(0.22) });
    drawIso(c2, isoArea, snap, byId);
    text(c2, AR() ? "تصور ثلاثي الأبعاد مبدئي — للتوضيح فقط" : "Preliminary 3D impression — illustrative only",
      m(410), m(228), { size: 8.5, weight: 700, color: C.navy });
    titleBlock(c2, m(250), m(234), m(160), m(54), {
      project: snap.quote.projectName, client: snap.quote.clientCompany || snap.quote.clientName,
      docType: AR() ? "تصور ثلاثي الأبعاد مبدئي" : "Preliminary 3D view",
      docNo: (snap.quote.no || "—") + "-D2", denom: "—", date: arDate(snap.quote.date),
      roomW: snap.room.w, roomD: snap.room.d, count: t.count
    });
    pages.push({ canvas: P2.cv, wmm: 420, hmm: 297, quality: 0.9 });

    return window.PDFKit.build(pages);
  }

  /* canvas image helpers for the A4 offers */
  function planImage(snap, wpx, hpx) {
    var cv = document.createElement("canvas");
    cv.width = wpx; cv.height = hpx;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, wpx, hpx);
    drawPlan(ctx, { x: 0, y: 0, w: wpx, h: hpx }, snap, byIdMap(), { pad: 26 });
    return cv;
  }
  function isoImage(snap, wpx, hpx) {
    var cv = document.createElement("canvas");
    cv.width = wpx; cv.height = hpx;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#fbfbfe"; ctx.fillRect(0, 0, wpx, hpx);
    drawIso(ctx, { x: 0, y: 0, w: wpx, h: hpx }, snap, byIdMap());
    return cv;
  }

  window.Sheets = {
    page: page, m: m, pt: pt, text: text, textL: textL, wrap: wrap, box: box, hline: hline,
    setFont: setFont, C: C, FONT: FONT, byIdMap: byIdMap, foot: foot, groupsOf: groupsOf,
    totalsOf: totalsOf, money: money, priceNote: priceNote, arDate: arDate,
    drawPlan: drawPlan, drawIso: drawIso, scaleBar: scaleBar, titleBlock: titleBlock,
    schedule: schedule, sheetFrame: sheetFrame, drawingsPDF: drawingsPDF,
    planImage: planImage, isoImage: isoImage, AR: AR
  };
})();
