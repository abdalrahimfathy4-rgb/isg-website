/* ISG lab planner — 2D plan, isometric view, indicative quote */
(function () {
  "use strict";

  var CATALOG = window.ISG_CATALOG;
  if (!CATALOG) return;

  var LANG = (document.documentElement.lang || "ar").slice(0, 2);
  var AR = LANG === "ar";
  var CUR = AR ? CATALOG.meta.currency_ar : CATALOG.meta.currency_en;
  var HIDDEN = AR ? CATALOG.meta.note_ar : CATALOG.meta.note_en;

  // Product photos live in assets/img/products/. The prefix is taken from this
  // script's own URL so /planner.html and /en/planner.html both resolve it.
  var PHOTO_BASE = (function () {
    var s = document.currentScript ||
            document.querySelector('script[src$="planner.js"]');
    if (!s || !s.src) return "assets/img/products/";
    return s.src.replace(/js\/planner\.js.*$/, "img/products/");
  })();

  // money() renders a figure only when the price list is approved.
  function money(n) {
    if (n === null || n === undefined || isNaN(n)) return HIDDEN;
    return n.toLocaleString("en-US") + " " + CUR;
  }

  var canvas = document.getElementById("planCanvas");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");

  var room = { w: 6, d: 4, h: 2.8, openings: [] };   // openings: doors and windows the client sets
  var items = [];          // {uid, p, x, y, rot}
  var selected = null;
  var uid = 0;
  var view = "plan";       // plan | iso
  var drag = null;         // {mode:'move'|'place', uid, dx, dy, prod}
  var armed = null;        // product armed from palette (touch / click)

  var toastEl = null;
  var toastTimer = 0;
  // toast(msg[, {label, fn}]) — the optional action button turns it into an undo bar
  function toast(msg, action) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "planner-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      toastEl.setAttribute("aria-atomic", "true");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = "";
    toastEl.appendChild(document.createTextNode(msg));
    if (action && action.fn) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "planner-toast__btn";
      b.textContent = action.label;
      b.addEventListener("click", function () {
        action.fn();
        toastEl.classList.remove("is-on");
      });
      toastEl.appendChild(b);
      toastEl.classList.add("has-action");
    } else {
      toastEl.classList.remove("has-action");
    }
    toastEl.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove("is-on"); }, action ? 6000 : 1600);
  }

  var el = {
    palette: document.getElementById("palette"),
    bom: document.getElementById("bom"),
    bomEmpty: document.getElementById("bomEmpty"),
    total: document.getElementById("totalPrice"),
    roomW: document.getElementById("roomW"),
    roomD: document.getElementById("roomD"),
    btnPlan: document.getElementById("btnPlan"),
    btnIso: document.getElementById("btnIso"),
    btnRotate: document.getElementById("btnRotate"),
    btnDelete: document.getElementById("btnDelete"),
    btnClear: document.getElementById("btnClear"),
    btnDup: document.getElementById("btnDup"),
    btnPrint: document.getElementById("btnPrint"),
    roomH: document.getElementById("roomH"),
    openings: document.getElementById("openings"),
    btnAddDoor: document.getElementById("btnAddDoor"),
    btnAddWindow: document.getElementById("btnAddWindow"),
    palSearch: document.getElementById("palSearch"),
    palChips: document.getElementById("palChips"),
    helpDlg: document.getElementById("helpDlg"),
    btnHelp: document.getElementById("btnHelp"),
    printArea: document.getElementById("printArea")
  };

  /* ---------------------------------------------------------- geometry */
  function dims(it) {
    var p = it.p;
    return it.rot % 2 ? { w: p.d, d: p.w } : { w: p.w, d: p.d };
  }
  /* Footprints measured on the client's own 3D drawing (111.dwg, AC1032,
     converted to DXF and matched block by block against this catalogue).
     Each entry is the block's width and depth in metres where it agrees with
     the catalogue to within 2 cm - so the catalogue stays the source of truth
     and only the 3D model is drawn on the measured footprint. Height cannot be
     read from the drawing's linework (the solids are ACIS), so height stays the
     catalogue value. */
  var REAL_DIMS = {
    "BB-900": { w: 0.900, d: 0.750 },
    "BB-1200": { w: 1.201, d: 0.750 },
    "MBE-1500": { w: 1.500, d: 0.750 },
    "IBE-1800": { w: 1.814, d: 1.509 },
    "Laboratory Corner Bench": { w: 0.752, d: 0.754 },
    "AR-FH-WI-150": { w: 1.500, d: 1.000 },
    "CAS1-ND4-90-90": { w: 0.900, d: 0.487 },
    "CLASSIC standard L": { w: 0.900, d: 0.620 },
    "CLASSIC standard XL": { w: 1.201, d: 0.620 },
    "Gas Storage Cabinet M": { w: 0.900, d: 0.600 },
    "Gas Storage Cabinet L": { w: 1.201, d: 0.600 },
    "ESD Polyurethane Laboratory Chair": { w: 0.603, d: 0.601 }
  };
  function dims3(it) {
    var d = dims(it);
    var r = REAL_DIMS[it.p.model];
    if (!r) return d;
    return it.rot % 2 ? { w: r.d, d: r.w } : { w: r.w, d: r.d };
  }
  /* The measured footprint where the client's drawing confirms it, in metres.
     Used by the cards, the item table, the print sheet and the CSV so what the
     client reads matches what the model draws. */
  function measuredDims(p) {
    var r = p && REAL_DIMS[p.model];
    return r ? { w: r.w, d: r.d } : null;
  }


  /* ---------------- doors and windows ----------------
     The client sets every opening: which wall, how far along it, and its size.
     A door keeps a swing square clear; a window keeps a strip clear for anything
     tall enough to reach it. Nothing is assumed by us. */
  var WALL_LABEL = { n: { ar: "الشمال", en: "North" }, s: { ar: "الجنوب", en: "South" },
                     w: { ar: "الغرب", en: "West" }, e: { ar: "الشرق", en: "East" } };

  function wallLen(wall) { return (wall === "n" || wall === "s") ? room.w : room.d; }

  function openingZone(op) {
    var depth = op.kind === "door" ? Math.max(0.6, op.w) : 0.3;
    if (op.wall === "n") return { x: op.at, y: 0, w: op.w, d: depth };
    if (op.wall === "s") return { x: op.at, y: room.d - depth, w: op.w, d: depth };
    if (op.wall === "w") return { x: 0, y: op.at, w: depth, d: op.w };
    return { x: room.w - depth, y: op.at, w: depth, d: op.w };
  }

  function openingHits(it, x, y) {
    var s = dims(it);
    for (var i = 0; i < room.openings.length; i++) {
      var op = room.openings[i];
      if (op.kind === "window" && hangBase(it.p) + (it.p.h || 0) <= (op.sill || 1.0)) continue;
      var z = openingZone(op);
      if (x < z.x + z.w - 0.001 && x + s.w > z.x + 0.001 &&
          y < z.y + z.d - 0.001 && y + s.d > z.y + 0.001) return op;
    }
    return null;
  }

  /* A wall-hung piece has its underside above the floor, so it may share the
     footprint of whatever stands below it (a wall cabinet over a bench, as in
     a real lab). Anything resting on the floor still needs its own space, and
     two wall-hung pieces still cannot sit in the same place. */
  var WALL_H = 1.42;
  function hangBase(p) { return familyOf(p) === "wall" ? WALL_H : 0; }
  function isHanging(p) { return hangBase(p) > 1.2; }

  function fits(it, x, y) {
    var s = dims(it);
    if (x < 0 || y < 0 || x + s.w > room.w + 0.001 || y + s.d > room.d + 0.001) return false;
    if (openingHits(it, x, y)) return false;
    for (var i = 0; i < items.length; i++) {
      var o = items[i];
      if (o.uid === it.uid) continue;
      if (isHanging(it.p) !== isHanging(o.p)) continue;
      var os = dims(o);
      if (x < o.x + os.w - 0.001 && x + s.w > o.x + 0.001 &&
          y < o.y + os.d - 0.001 && y + s.d > o.y + 0.001) return false;
    }
    return true;
  }

  /* Snap step in metres. 0.10 by default; the toolbar can drop it to 5 cm or
     1 cm for tight runs. Everything that snaps goes through snap(). */
  var snapStep = 0.10;
  function snap(v) { return Math.round(v / snapStep) * snapStep; }

  /* ------------------------------------------------------------- view */
  function metrics() {
    var pad = 34;
    var W = canvas.width, H = canvas.height;
    var sx = (W - pad * 2) / room.w;
    var sy = (H - pad * 2) / room.d;
    var s = Math.min(sx, sy);
    return {
      s: s, pad: pad, W: W, H: H,
      ox: pad + (W - pad * 2 - room.w * s) / 2,
      oy: pad + (H - pad * 2 - room.d * s) / 2
    };
  }

  function toScreen(mx, my, m) {
    return { x: m.ox + mx * m.s, y: m.oy + my * m.s };
  }

  function toModel(px, py, m) {
    return { x: (px - m.ox) / m.s, y: (py - m.oy) / m.s };
  }

  /* ------------------------------------------------------------ draw */
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(320, Math.round(rect.width));
    var h = Math.round(w * 0.66);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw();
  }

  function draw() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cw = canvas.width / dpr, ch = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    var surface = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#ffffff";
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, cw, ch);
    if (view === "iso") drawIso(cw, ch); else drawPlan(cw, ch);
  }

  function animate() {
    var now = (window.performance || Date).now();
    var live = items.some(function (it) {
      return (it.born && now - it.born < 320) || (it.flash && now - it.flash < 260);
    });
    draw();
    if (live && view === "plan") { window.requestAnimationFrame(animate); }
  }

  /* A dimension in metres, printed the way a drawing prints it: two decimals
     with the unit, Latin digits and an isolated "m" so Arabic does not reorder. */
  function fmtLen(v) {
    return (Math.round(v * 100) / 100).toFixed(2) + " m";
  }
  function dimLine(x1, y1, x2, y2, off, dir, label) {
    var dx = dir === "h" ? 0 : off, dy = dir === "h" ? off : 0;
    var a = { x: x1 + dx, y: y1 + dy }, b = { x: x2 + dx, y: y2 + dy };
    ctx.save();
    ctx.strokeStyle = "#6b7290";
    ctx.fillStyle = "#6b7290";
    ctx.lineWidth = 1;
    // extension lines from the measured edge out to the dimension line
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(a.x + (dir === "h" ? 0 : 0), a.y);
    ctx.moveTo(x2, y2); ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // the dimension line itself with a tick at each end
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    if (dir === "h") {
      ctx.moveTo(a.x, a.y - 4); ctx.lineTo(a.x, a.y + 4);
      ctx.moveTo(b.x, b.y - 4); ctx.lineTo(b.x, b.y + 4);
    } else {
      ctx.moveTo(a.x - 4, a.y); ctx.lineTo(a.x + 4, a.y);
      ctx.moveTo(b.x - 4, b.y); ctx.lineTo(b.x + 4, b.y);
    }
    ctx.stroke();
    // the figure
    ctx.font = "600 10px Tajawal, Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if ("direction" in ctx) ctx.direction = "ltr"; // keep "0.90 m" from flipping in Arabic
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (dir === "h") {
      ctx.fillStyle = "#eef0f8";
      var tw = ctx.measureText(label).width;
      ctx.fillRect(mx - tw / 2 - 3, my - 7, tw + 6, 14);
      ctx.fillStyle = "#4a5170";
      ctx.fillText(label, mx, my);
    } else {
      ctx.save();
      ctx.translate(mx - 10, my);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#eef0f8";
      var th = ctx.measureText(label).width;
      ctx.fillRect(-th / 2 - 3, -7, th + 6, 14);
      ctx.fillStyle = "#4a5170";
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPlan(cw, ch) {
    var m = metrics();
    m.W = cw; m.H = ch;
    m.s = Math.min((cw - 68) / room.w, (ch - 68) / room.d);
    m.ox = (cw - room.w * m.s) / 2;
    m.oy = (ch - room.d * m.s) / 2;

    // grid
    ctx.strokeStyle = "#eceefa";
    ctx.lineWidth = 1;
    for (var gx = 0; gx <= room.w; gx += 0.5) {
      var a = toScreen(gx, 0, m), b = toScreen(gx, room.d, m);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (var gy = 0; gy <= room.d; gy += 0.5) {
      var c = toScreen(0, gy, m), d2 = toScreen(room.w, gy, m);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d2.x, d2.y); ctx.stroke();
    }
    // room outline
    var tl = toScreen(0, 0, m);
    ctx.strokeStyle = "#9aa2c4";
    ctx.lineWidth = 2;
    ctx.strokeRect(tl.x, tl.y, room.w * m.s, room.d * m.s);

    // engineering dimension lines around the room: width below, depth on the left
    dimLine(tl.x, tl.y + room.d * m.s, tl.x + room.w * m.s, tl.y + room.d * m.s, 30, "h", fmtLen(room.w));
    dimLine(tl.x + room.w * m.s, tl.y, tl.x + room.w * m.s, tl.y + room.d * m.s, 34, "v", fmtLen(room.d));
    // and on the selected item, so a piece can be checked against the room
    if (selected && view === "plan") {
      var ss = dims(selected), sp = toScreen(selected.x, selected.y, m);
      dimLine(sp.x, sp.y + ss.d * m.s, sp.x + ss.w * m.s, sp.y + ss.d * m.s, 16, "h", fmtLen(ss.w));
      dimLine(sp.x, sp.y, sp.x, sp.y + ss.d * m.s, -16, "v", fmtLen(ss.d));
    }

    var nowMs = (window.performance || Date).now();
    var blocked = {};
    openingConflicts().forEach(function (c) { blocked[c.it.uid] = 1; });
    items.forEach(function (it) {
      var s = dims(it);
      var p = toScreen(it.x, it.y, m);
      var born = it.born && nowMs - it.born < 320 ? 1 - (nowMs - it.born) / 320 : 0;
      var flash = it.flash && nowMs - it.flash < 260 ? 1 - (nowMs - it.flash) / 260 : 0;
      var glow = Math.max(born, flash);
      ctx.save();
      if (glow > 0) {
        var grow = 4 * glow;
        p = { x: p.x - grow / 2, y: p.y - grow / 2 };
        ctx.shadowColor = "rgba(107,47,150," + (0.35 * glow).toFixed(3) + ")";
        ctx.shadowBlur = 18 * glow;
      }
      ctx.fillStyle = it.p.color || "#cfd3ee";
      ctx.strokeStyle = blocked[it.uid] ? "#c0392b" : (it === selected ? "#6b2f96" : (glow > 0 ? "#6b2f96" : "#3a3b8f"));
      ctx.lineWidth = (it === selected || blocked[it.uid]) ? 3 : 1.5;
      if (blocked[it.uid]) ctx.setLineDash([5, 3]); else ctx.setLineDash([]);
      ctx.beginPath();
      var r = 4;
      var gw = s.w * m.s + (glow > 0 ? 4 * glow : 0);
      var gd = s.d * m.s + (glow > 0 ? 4 * glow : 0);
      ctx.roundRect ? ctx.roundRect(p.x, p.y, gw, gd, r)
                    : ctx.rect(p.x, p.y, gw, gd);
      ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // label
      ctx.fillStyle = "#2b3160";
      ctx.font = "600 11px Tajawal, Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var label = AR ? it.p.ar : it.p.en;
      if (s.w * m.s > 46) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x + 2, p.y + 2, s.w * m.s - 4, s.d * m.s - 4);
        ctx.clip();
        ctx.fillText(label, p.x + (s.w * m.s) / 2, p.y + (s.d * m.s) / 2, s.w * m.s - 8);
        ctx.restore();
      }
    });

    // openings: a gap in the wall, plus the door swing or the window band
    var nowO = (window.performance || Date).now();
    room.openings.forEach(function (op) {
      var a, b, leaf;
      if (op.wall === "n" || op.wall === "s") {
        var yy = op.wall === "n" ? 0 : room.d;
        a = toScreen(op.at, yy, m); b = toScreen(op.at + op.w, yy, m);
      } else {
        var xx = op.wall === "w" ? 0 : room.w;
        a = toScreen(xx, op.at, m); b = toScreen(xx, op.at + op.w, m);
      }
      // clear the wall line under the opening
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
      if (op.kind === "door") {
        // leaf + quarter-circle swing, drawn into the room
        var r = op.w * m.s;
        ctx.save();
        ctx.strokeStyle = "#b08a3e";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        var cx0, cy0, s0, e0;
        if (op.wall === "n") { cx0 = a.x; cy0 = a.y; s0 = 0; e0 = Math.PI / 2; }
        else if (op.wall === "s") { cx0 = a.x; cy0 = a.y; s0 = -Math.PI / 2; e0 = 0; }
        else if (op.wall === "w") { cx0 = a.x; cy0 = a.y; s0 = 0; e0 = Math.PI / 2; }
        else { cx0 = a.x; cy0 = a.y; s0 = Math.PI / 2; e0 = Math.PI; }
        ctx.arc(cx0, cy0, r, s0, e0);
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = "#4a7fb5";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.restore();
      }
    });

    // the room figures now live on the dimension lines drawn above, so the
    // old floating labels are gone; this keeps the plan from printing each
    // measurement twice in two different precisions
  }

  /* ------------------------------------------------ 3D view (isometric) */
  var iso = { yaw: 0, zoom: 1, tYaw: 0, tZoom: 1, drag: null, anim: false, pts: {} };
  var IP = { cs: 1, sn: 0, cos: Math.cos(Math.PI / 6), sin: Math.sin(Math.PI / 6), s: 1, cx: 0, cy: 0, front: 1, side: 1 };
  var C3 = {
    shell: "#f2f4fa", shellDark: "#dfe3ef", plinth: "#b9bdcb", work: "#3f4256",
    steel: "#c6cbd7", glass: "rgba(150,190,225,0.55)", glassEdge: "#5f83a8",
    duct: "#ccd1dd", handle: "#8d93a8", panel: "#e9ebf4"
  };

  function isoP(x, y, z) {
    var rx = x - room.w / 2, ry = y - room.d / 2;
    var vx = rx * IP.cs - ry * IP.sn, vy = rx * IP.sn + ry * IP.cs;
    return {
      x: IP.cx + (vx - vy) * IP.cos * IP.s,
      y: IP.cy + (vx + vy) * IP.sin * IP.s - z * IP.s
    };
  }
  function isoDepth(x, y) {
    var rx = x - room.w / 2, ry = y - room.d / 2;
    return (rx * IP.cs - ry * IP.sn) + (rx * IP.sn + ry * IP.cs);
  }
  function poly(pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  // a solid box: top face always, the two visible side faces by yaw
  function box3(x0, y0, z0, x1, y1, z1, col, stroke) {
    var p = isoP;
    poly([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], col, stroke, 1);
    if (IP.side > 0) poly([p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)], shadeColor(col, -10), stroke, 1);
    else poly([p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1)], shadeColor(col, -10), stroke, 1);
    if (IP.front > 0) poly([p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)], shadeColor(col, -20), stroke, 1);
    else poly([p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)], shadeColor(col, -20), stroke, 1);
  }
  function topRect(z, x0, y0, x1, y1, fill, stroke, lw) {
    var p = isoP;
    poly([p(x0, y0, z), p(x1, y0, z), p(x1, y1, z), p(x0, y1, z)], fill, stroke, lw);
  }
  // a rectangle on the front face of the item (the face turned to the room)
  function frontRect(x0, z0, x1, z1, yFace, fill, stroke, lw) {
    var p = isoP;
    if (IP.front > 0) poly([p(x0, yFace, z0), p(x1, yFace, z0), p(x1, yFace, z1), p(x0, yFace, z1)], fill, stroke, lw);
    else poly([p(x1, yFace, z0), p(x0, yFace, z0), p(x0, yFace, z1), p(x1, yFace, z1)], fill, stroke, lw);
  }
  function handleBar(xc, z0, z1, yFace) {
    frontRect(xc - 0.012, z0, xc + 0.012, z1, yFace, C3.handle, null, 0);
  }
  function drawerFronts(x0, x1, zTop, zBottom, n, yFace) {
    var hh = (zTop - zBottom) / n;
    for (var i = 0; i < n; i++) {
      var a = zBottom + i * hh + 0.008, b = zBottom + (i + 1) * hh - 0.008;
      frontRect(x0 + 0.012, a, x1 - 0.012, b, yFace, C3.panel, "rgba(120,128,150,.45)", 1);
      frontRect((x0 + x1) / 2 - 0.06, (a + b) / 2 - 0.008, (x0 + x1) / 2 + 0.06, (a + b) / 2 + 0.008, yFace, C3.handle, null, 0);
    }
  }
  function doorFronts(x0, x1, z0, z1, yFace, gap) {
    var mid = (x0 + x1) / 2, g = gap || 0.012;
    frontRect(x0 + 0.012, z0 + 0.012, mid - g, z1 - 0.012, yFace, C3.panel, "rgba(120,128,150,.45)", 1);
    frontRect(mid + g, z0 + 0.012, x1 - 0.012, z1 - 0.012, yFace, C3.panel, "rgba(120,128,150,.45)", 1);
    handleBar(mid - 0.05, z0 + 0.10, z1 - 0.10, yFace);
    handleBar(mid + 0.05, z0 + 0.10, z1 - 0.10, yFace);
  }
  function castors(x0, y0, x1, y1, z) {
    var p = isoP, r = 0.045;
    [[x0 + r, y0 + r], [x1 - r, y0 + r], [x1 - r, y1 - r], [x0 + r, y1 - r]].forEach(function (c) {
      var q = p(c[0], c[1], z);
      ctx.beginPath();
      ctx.ellipse(q.x, q.y, r * IP.s * 0.9, r * IP.s * 0.55, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#5c6173";
      ctx.fill();
    });
  }

  function familyOf(p) {
    var m = String(p.model || ""), nm = String(p.ar || "") + " " + String(p.en || "");
    if (p.cat === "hoods") {
      if (/^UTS/i.test(m)) return "ubench";                    // safety cabinet under a bench
      if (/^CLASSIC|^Gas Storage/i.test(m)) return "flammable"; // solid-door Type 90 / gas cabinet
      if (/^ARS|^Class II/i.test(m)) return "safety";           // biosafety cabinet, glass sash
      return "hood";
    }
    if (p.cat === "benches") return "bench";
    if (p.cat === "storage") {
      if (/^WCAB|^90V$|^90B$|^120V$|^120B$/.test(m)) return "wall";
      if (/^MCAB|^CAS1|^CAB4-1PR|بعجل|متحركة/.test(m)) return "mobile";
      if (/^2P0V/.test(m)) return "tallSolid";
      if ((p.h || 0) > 1.5) return "tall";
      return "floor";
    }
    if (p.cat === "services") {
      if (/^SVC-SPINE-C/.test(m)) return "spineCol";           // floor column, measured run
      if (/^SVC-SPINE/.test(m)) return "spine";                // on the bench back, measured run
      if (/^(GAGUA|GAIRE|GARGON|GNITRO|GVACIO|SVC-GAS|SVC-PWR)/.test(m)) return "outlet";
      if (/^GCA|^GCB/i.test(m)) return "gallery";              // service shelf over the bench
      if (/^CEM|Corner CEM/i.test(m)) return "spine";          // service strip, the corner one too
      if ((p.h || 0) > 1.5) return "tall";
      if ((p.d || 1) < 0.2) return "spine";
      return "sink";
    }
    if (p.cat === "accessories") {
      if (/chair|كرسي/i.test(m + " " + nm)) return "chair";
      if (/shower|دش/i.test(m + " " + nm)) return "shower";
      if (/arm|ذراع/i.test(m + " " + nm)) return "arm";
    }
    return "accessory";
  }

  function drawItem3(it) {
    var d = dims3(it);
    var x0 = it.x, y0 = it.y, x1 = it.x + d.w, y1 = it.y + d.d, h = it.p.h || 0.9;
    var w = x1 - x0, dp = y1 - y0;
    var fam = familyOf(it.p);
    var yFace = IP.front > 0 ? y1 : y0;
    var edge = "rgba(70,78,110,.35)";

    // soft shadow on the floor so the item sits in the room
    var cp = isoP((x0 + x1) / 2, (y0 + y1) / 2, 0);
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y, ((w + dp) / 2) * IP.cos * IP.s * 0.78, ((w + dp) / 2) * IP.sin * IP.s * 1.25, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(52,58,86,.10)";
    ctx.fill();

    if (fam === "hood") {
      box3(x0, y0, 0, x1, y1, h, C3.shell, edge);
      // worktop inside the hood
      topRect(0.88, x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, C3.work, null, 0);
      // glass sash and frame
      frontRect(x0 + 0.05, 1.06, x1 - 0.05, h - 0.16, yFace, C3.glass, C3.glassEdge, 1.2);
      frontRect(x0 + 0.02, h - 0.16, x1 - 0.02, h - 0.04, yFace, shadeColor(C3.shell, -18), edge, 1);
      // duct
      box3(x0 + w / 2 - 0.15, y0 + dp / 2 - 0.15, h, x0 + w / 2 + 0.15, y0 + dp / 2 + 0.15, h + 0.45, C3.duct, edge);
      // front frame around the sash
      frontRect(x0, 0.98, x1, 1.06, yFace, shadeColor(C3.shell, -14), edge, 1);
    } else if (fam === "safety") {
      box3(x0, y0, 0, x1, y1, h, C3.shell, edge);
      frontRect(x0 + 0.05, 0.92, x1 - 0.05, h - 0.26, yFace, C3.glass, C3.glassEdge, 1.2);
      frontRect(x0 + 0.02, h - 0.24, x1 - 0.02, h - 0.06, yFace, shadeColor(C3.shell, -22), edge, 1);
      frontRect(x0 + 0.06, h - 0.21, x0 + 0.30, h - 0.09, yFace, "#7f8db3", null, 0);
      box3((x0 + x1) / 2 - 0.14, (y0 + y1) / 2 - 0.14, h, (x0 + x1) / 2 + 0.14, (y0 + y1) / 2 + 0.14, h + 0.30, C3.duct, edge);
    } else if (fam === "bench") {
      // legs
      var lw = 0.05;
      [[x0 + 0.04, y0 + 0.04], [x1 - 0.04 - lw, y0 + 0.04], [x0 + 0.04, y1 - 0.04 - lw], [x1 - 0.04 - lw, y1 - 0.04 - lw]].forEach(function (c) {
        box3(c[0], c[1], 0, c[0] + lw, c[1] + lw, h - 0.04, C3.steel, edge);
      });
      // shelf
      box3(x0 + 0.04, y0 + 0.04, 0.34, x1 - 0.04, y1 - 0.04, 0.37, shadeColor(C3.shell, -6), edge);
      // under-bench cabinet at one end
      var cw = Math.min(0.45, w * 0.4);
      box3(x0 + 0.03, y0 + 0.03, 0.05, x0 + 0.03 + cw, y1 - 0.03, h - 0.06, C3.shell, edge);
      drawerFronts(x0 + 0.03, x0 + 0.03 + cw, h - 0.12, 0.10, 3, yFace);
      // worktop
      box3(x0, y0, h - 0.04, x1, y1, h, C3.work, edge);
    } else if (fam === "floor" || fam === "mobile") {
      var zBase = fam === "mobile" ? 0.10 : 0.06;
      if (fam === "mobile") castors(x0, y0, x1, y1, 0.05);
      else box3(x0 + 0.03, y0 + 0.03, 0, x1 - 0.03, y1 - 0.03, 0.06, C3.plinth, edge);
      box3(x0, y0, zBase, x1, y1, h, C3.shell, edge);
      var drawerBand = h > 0.7 ? 0.20 : 0.16;
      if (fam === "mobile") drawerFronts(x0, x1, h - 0.02, zBase + 0.02, 4, yFace);
      else {
        drawerFronts(x0, x1, h - 0.02, h - drawerBand, 2, yFace);
        doorFronts(x0, x1, zBase + 0.02, h - drawerBand, yFace);
      }
    } else if (fam === "wall") {
      var zb = WALL_H, zt = Math.min(zb + h, (room.h || 2.8) - 0.1);
      box3(x0, y0, zb, x1, y1, zt, C3.shell, edge);
      doorFronts(x0, x1, zb, zt, yFace);
    } else if (fam === "tall") {
      box3(x0 + 0.03, y0 + 0.03, 0, x1 - 0.03, y1 - 0.03, 0.06, C3.plinth, edge);
      box3(x0, y0, 0.06, x1, y1, h, C3.shell, edge);
      frontRect(x0 + 0.012, 0.10, x1 - 0.012, h * 0.55, yFace, C3.panel, "rgba(120,128,150,.45)", 1);
      frontRect(x0 + 0.012, h * 0.55 + 0.01, x1 - 0.012, h - 0.04, yFace, C3.glass, C3.glassEdge, 1.2);
      handleBar((x0 + x1) / 2 - 0.06, h * 0.55 + 0.06, h * 0.55 + 0.30, yFace);
    } else if (fam === "sink") {
      box3(x0 + 0.03, y0 + 0.03, 0, x1 - 0.03, y1 - 0.03, 0.06, C3.plinth, edge);
      box3(x0, y0, 0.06, x1, y1, h - 0.04, C3.shell, edge);
      doorFronts(x0, x1, 0.10, h - 0.06, yFace);
      box3(x0, y0, h - 0.04, x1, y1, h, C3.work, edge);
      topRect(h + 0.001, x0 + 0.10, y0 + 0.10, x1 - 0.10, y1 - 0.10, "#9aa1b4", "#7b8296", 1);
      // tap
      var tx = (x0 + x1) / 2, ty = y0 + 0.10;
      box3(tx - 0.015, ty - 0.015, h, tx + 0.015, ty + 0.015, h + 0.28, C3.steel, edge);
      box3(tx - 0.015, ty - 0.015, h + 0.26, tx + 0.015, ty + 0.13, h + 0.29, C3.steel, edge);
    } else if (fam === "spine") {
      box3(x0, y0, h - 0.16, x1, y1, h, C3.shell, edge);
      for (var sx = x0 + 0.12; sx < x1 - 0.08; sx += 0.22) {
        frontRect(sx - 0.03, h - 0.13, sx + 0.03, h - 0.05, yFace, "#8f97ad", null, 0);
      }
    } else if (fam === "spineCol") {
      // floor-standing service column: the measured run, from the floor to its
      // mounting height, with valve plates along the front
      box3(x0 + 0.02, y0 + 0.02, 0, x1 - 0.02, y1 - 0.02, 0.05, C3.plinth, edge);
      box3(x0, y0, 0.05, x1, y1, h, C3.shell, edge);
      box3(x0, y0, h - 0.05, x1, y1, h, C3.work, edge);
      for (var vx = x0 + 0.14; vx < x1 - 0.10; vx += 0.30) {
        frontRect(vx - 0.05, h * 0.55, vx + 0.05, h * 0.72, yFace, "#9aa1b4", edge, 0.8);
        frontRect(vx - 0.03, h * 0.30, vx + 0.03, h * 0.40, yFace, "#b9c0d2", edge, 0.8);
      }
    } else if (fam === "outlet") {
      /* A valve or socket, drawn where it is used: on the bench top (0.90 m) or
         on the floor column when it stands beside one. h is the device height,
         not a height above the floor. */
      var zO = 0.90;
      box3(x0, y0, zO, x1, y1, zO + h, C3.shell, edge);
      frontRect(x0 + 0.015, zO + 0.02, x1 - 0.015, zO + h - 0.02, yFace, it.p.color || "#bcd6ee", edge, 1);
      box3((x0 + x1) / 2 - 0.012, (y0 + y1) / 2 - 0.012, zO + h, (x0 + x1) / 2 + 0.012, (y0 + y1) / 2 + 0.012, zO + h + 0.06, C3.steel, edge);
    } else if (fam === "chair") {
      // five-star base with castors, gas column, seat, back, foot ring
      var ccx = (x0 + x1) / 2, ccy = (y0 + y1) / 2, rad = Math.min(w, dp) * 0.46;
      for (var li = 0; li < 5; li++) {
        var ang = li * Math.PI * 2 / 5 + 0.3;
        var lx = ccx + Math.cos(ang) * rad, ly = ccy + Math.sin(ang) * rad;
        poly([isoP(ccx - 0.02, ccy - 0.02, 0.09), isoP(ccx + 0.02, ccy + 0.02, 0.09),
              isoP(lx + 0.02, ly + 0.02, 0.02), isoP(lx - 0.02, ly - 0.02, 0.02)], C3.steel, edge, 0.8);
        var cq = isoP(lx, ly, 0.02);
        ctx.beginPath();
        ctx.ellipse(cq.x, cq.y, 0.035 * IP.s * 0.9, 0.035 * IP.s * 0.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#5c6173"; ctx.fill();
      }
      box3(ccx - 0.03, ccy - 0.03, 0.06, ccx + 0.03, ccy + 0.03, 0.44, C3.steel, edge);
      box3(ccx - 0.03, ccy - 0.03, 0.24, ccx + 0.03, ccy + 0.03, 0.27, C3.handle, edge); // foot-ring hub
      var seatR = Math.min(w, dp) * 0.42;
      box3(ccx - seatR, ccy - seatR, 0.44, ccx + seatR, ccy + seatR, 0.50, C3.work, edge);
      box3(ccx - seatR, ccy - seatR, 0.50, ccx + seatR, ccy + seatR, 0.53, "#4a4d63", edge);
      var backZ0 = Math.max(0.60, h - 0.62), backZ1 = Math.min(h, backZ0 + 0.52);
      box3(ccx - seatR, yFace - 0.05, backZ0, ccx + seatR, yFace, backZ1, "#4a4d63", edge);
      box3(ccx - 0.04, yFace - 0.05, 0.50, ccx + 0.04, yFace, backZ0, C3.steel, edge);
    } else if (fam === "shower") {
      // emergency shower: riser, shower head, pull rod, eyewash bowl
      var bx = x0 + 0.06, by = y0 + 0.06;
      box3(bx, by, 0, bx + 0.09, by + 0.09, h - 0.18, C3.steel, edge);
      box3(bx - 0.16, by - 0.16, h - 0.18, bx + 0.25, by + 0.25, h - 0.10, C3.steel, edge);
      box3(bx - 0.10, by - 0.10, h - 0.26, bx + 0.19, by + 0.19, h - 0.18, "#aeb5c4", edge);
      // pull rod with a triangle handle
      box3(bx + 0.11, by + 0.02, 0.95, bx + 0.14, by + 0.05, h - 0.26, C3.handle, edge);
      poly([isoP(bx + 0.05, by + 0.02, 0.95), isoP(bx + 0.20, by + 0.02, 0.95),
            isoP(bx + 0.125, by + 0.02, 0.78)], "#6b7285", edge, 0.8);
      // eyewash bowl on the front of the riser
      box3(bx - 0.02, yFace - 0.30, 0.92, bx + 0.26, yFace - 0.02, 1.00, C3.shell, edge);
      topRect(1.005, bx + 0.02, yFace - 0.26, bx + 0.22, yFace - 0.06, "#9aa1b4", "#7b8296", 0.8);
      box3(bx + 0.10, yFace - 0.26, 1.00, bx + 0.14, yFace - 0.22, 1.08, C3.steel, edge);
    } else if (fam === "arm") {
      // articulated extraction arm: post, two tubes, hood mouth
      var ax = x0 + w * 0.35, ay = y0 + 0.04;
      box3(ax - 0.04, ay, 0, ax + 0.04, ay + 0.08, h * 0.62, C3.steel, edge);
      box3(ax - 0.03, ay - 0.02, h * 0.60, ax + 0.03, ay + dp * 0.45, h * 0.66, C3.handle, edge);
      box3(ax - 0.03, ay + dp * 0.40, h * 0.54, ax + 0.03, ay + dp * 0.82, h * 0.60, C3.handle, edge);
      box3(ax - 0.13, ay + dp * 0.78, h * 0.42, ax + 0.13, ay + dp * 0.98, h * 0.56, C3.shell, edge);
      topRect(h * 0.56, ax - 0.10, ay + dp * 0.80, ax + 0.10, ay + dp * 0.96, "#9aa1b4", edge, 0.8);
    } else if (fam === "ubench") {
      // safety cabinet that lives under a bench: solid doors, vent, no duct
      box3(x0 + 0.02, y0 + 0.02, 0, x1 - 0.02, y1 - 0.02, h, C3.shell, edge);
      doorFronts(x0 + 0.03, x1 - 0.03, 0.04, h - 0.04, yFace);
      frontRect(x0 + 0.08, h - 0.10, x1 - 0.08, h - 0.05, yFace, "#aab1c2", null, 0.8);
    } else if (fam === "flammable") {
      // Type 90 / gas cabinet: solid doors, vent grille, warning band
      box3(x0 + 0.02, y0 + 0.02, 0, x1 - 0.02, y1 - 0.02, h, C3.shell, edge);
      doorFronts(x0 + 0.03, x1 - 0.03, 0.05, h - 0.10, yFace);
      frontRect(x0 + 0.03, h - 0.09, x1 - 0.03, h - 0.04, yFace, "#d9b44a", null, 0.8);
      frontRect(x0 + 0.06, 0.14, x0 + 0.24, 0.24, yFace, "#aab1c2", null, 0.8);
    } else if (fam === "tallSolid") {
      box3(x0 + 0.03, y0 + 0.03, 0, x1 - 0.03, y1 - 0.03, 0.06, C3.plinth, edge);
      box3(x0, y0, 0.06, x1, y1, h, C3.shell, edge);
      doorFronts(x0 + 0.012, x1 - 0.012, 0.10, h - 0.04, yFace);
    } else if (fam === "gallery") {
      // open service shelving over the bench: side panels, shelves, back rail
      box3(x0, y0, h - 0.05, x1, y1, h, C3.shell, edge);
      box3(x0, y0, 0, x0 + 0.03, y1, h - 0.05, C3.steel, edge);
      box3(x1 - 0.03, y0, 0, x1, y1, h - 0.05, C3.steel, edge);
      box3(x0, y0, 0, x1, y0 + 0.02, h - 0.05, shadeColor(C3.shell, -10), edge);
      [0.02, 0.45, 0.90, 1.35, 1.80].forEach(function (sz) {
        if (sz < h - 0.08) box3(x0, y0, sz, x1, y1, sz + 0.03, C3.shell, edge);
      });
    } else {
      box3(x0, y0, 0, x1, y1, h, C3.shell, edge);
      frontRect(x0 + 0.03, h * 0.45, x1 - 0.03, h * 0.55, yFace, shadeColor(C3.shell, -18), edge, 1);
    }

    if (it === selected) {
      var p = isoP;
      var zSel = fam === "outlet" ? 0.90 + h : h; // sockets sit on the bench top
      poly([p(x0, y0, zSel), p(x1, y0, zSel), p(x1, y1, zSel), p(x0, y1, zSel)], null, "#6b2f96", 2.5);
    }
  }

  function drawIso(cw, ch) {
    var RH = room.h || 2.8;
    IP.cos = Math.cos(Math.PI / 6);
    IP.sin = Math.sin(Math.PI / 6);
    IP.cs = Math.cos(iso.yaw);
    IP.sn = Math.sin(iso.yaw);
    IP.side = IP.cs + IP.sn;
    IP.front = IP.cs - IP.sn;
    var spanW = (room.w + room.d) * IP.cos;
    var spanH = (room.w + room.d) * IP.sin + RH;
    var s = Math.min((cw - 56) / spanW, (ch - 56) / spanH) * iso.zoom;
    IP.s = s;
    IP.cx = cw / 2;
    IP.cy = ch / 2 + RH * s / 2;
    var p = isoP;

    // floor
    poly([p(0, 0, 0), p(room.w, 0, 0), p(room.w, room.d, 0), p(0, room.d, 0)], "#f4f5fb", "#c7cbe2", 1.5);
    ctx.strokeStyle = "#e6e8f5";
    ctx.lineWidth = 1;
    for (var gx = 1; gx < room.w; gx++) {
      var a = p(gx, 0, 0), b = p(gx, room.d, 0);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (var gy = 1; gy < room.d; gy++) {
      var c = p(0, gy, 0), d2 = p(room.w, gy, 0);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d2.x, d2.y); ctx.stroke();
    }

    // the two far walls, chosen by the current yaw
    var walls = [
      { id: "n", far: IP.cs > IP.sn, pts: [p(0, 0, 0), p(room.w, 0, 0), p(room.w, 0, RH), p(0, 0, RH)], fill: "rgba(238,240,250,.94)" },
      { id: "s", far: IP.sn > IP.cs, pts: [p(0, room.d, 0), p(room.w, room.d, 0), p(room.w, room.d, RH), p(0, room.d, RH)], fill: "rgba(238,240,250,.94)" },
      { id: "w", far: (IP.cs + IP.sn) > 0, pts: [p(0, 0, 0), p(0, room.d, 0), p(0, room.d, RH), p(0, 0, RH)], fill: "rgba(231,234,245,.94)" },
      { id: "e", far: (IP.cs + IP.sn) < 0, pts: [p(room.w, 0, 0), p(room.w, room.d, 0), p(room.w, room.d, RH), p(room.w, 0, RH)], fill: "rgba(231,234,245,.94)" }
    ];
    walls.forEach(function (wl) { if (wl.far) poly(wl.pts, wl.fill, "#c7cbe2", 1.2); });

    // openings on the far walls
    room.openings.forEach(function (op) {
      var wl = null;
      walls.forEach(function (x) { if (x.id === op.wall && x.far) wl = x; });
      if (!wl) return;
      var z0 = op.kind === "door" ? 0 : (op.sill || 1.0);
      var z1 = z0 + (op.h || (op.kind === "door" ? 2.1 : 1.2));
      var q1, q2, q3, q4;
      if (op.wall === "n") { q1 = p(op.at, 0, z0); q2 = p(op.at + op.w, 0, z0); q3 = p(op.at + op.w, 0, z1); q4 = p(op.at, 0, z1); }
      else if (op.wall === "s") { q1 = p(op.at, room.d, z0); q2 = p(op.at + op.w, room.d, z0); q3 = p(op.at + op.w, room.d, z1); q4 = p(op.at, room.d, z1); }
      else if (op.wall === "w") { q1 = p(0, op.at, z0); q2 = p(0, op.at + op.w, z0); q3 = p(0, op.at + op.w, z1); q4 = p(0, op.at, z1); }
      else { q1 = p(room.w, op.at, z0); q2 = p(room.w, op.at + op.w, z0); q3 = p(room.w, op.at + op.w, z1); q4 = p(room.w, op.at, z1); }
      poly([q1, q2, q3, q4],
        op.kind === "door" ? "#dfe6f5" : "rgba(150,190,225,.55)",
        op.kind === "door" ? "#8d94b8" : "#4a7fb5", 1);
    });

    // height marker on the far corner
    var corners = [[0, 0], [room.w, 0], [room.w, room.d], [0, room.d]];
    var best = corners[0], bestD = 1e9;
    corners.forEach(function (c) { var dd = isoDepth(c[0], c[1]); if (dd < bestD) { bestD = dd; best = c; } });
    var hTop = p(best[0], best[1], RH), hBot = p(best[0], best[1], 0);
    ctx.save();
    ctx.direction = "ltr";
    ctx.strokeStyle = "#9aa2c4";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hTop.x, hTop.y); ctx.lineTo(hBot.x, hBot.y);
    ctx.moveTo(hTop.x - 5, hTop.y); ctx.lineTo(hTop.x + 5, hTop.y);
    ctx.moveTo(hBot.x - 5, hBot.y); ctx.lineTo(hBot.x + 5, hBot.y);
    ctx.stroke();
    ctx.fillStyle = "#5a6480";
    ctx.font = "600 11px Tajawal, Inter, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(RH + " m", hTop.x - 9, (hTop.y + hBot.y) / 2);
    ctx.restore();

    // items, far to near
    items.slice().sort(function (u, v) {
      return isoDepth(u.x + dims(u).w / 2, u.y + dims(u).d / 2) - isoDepth(v.x + dims(v).w / 2, v.y + dims(v).d / 2);
    }).forEach(drawItem3);
  }

  function isoStep() {
    var dy = iso.tYaw - iso.yaw, dz = iso.tZoom - iso.zoom;
    if (Math.abs(dy) < 0.0015 && Math.abs(dz) < 0.0015) {
      iso.yaw = iso.tYaw; iso.zoom = iso.tZoom; iso.anim = false; draw(); return;
    }
    iso.yaw += dy * 0.25;
    iso.zoom += dz * 0.25;
    draw();
    requestAnimationFrame(isoStep);
  }
  function isoKick() {
    if (iso.anim) return;
    iso.anim = true;
    requestAnimationFrame(isoStep);
  }
  function isoPointers(e) {
    iso.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(iso.pts);
    return ids.map(function (k) { return iso.pts[k]; });
  }
  function isoPinchDist(ps) {
    var dx = ps[0].x - ps[1].x, dy = ps[0].y - ps[1].y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  canvas.addEventListener("wheel", function (e) {
    if (view !== "iso") return;
    e.preventDefault();
    iso.tZoom = Math.max(0.6, Math.min(2.6, iso.tZoom * (1 - e.deltaY * 0.0012)));
    isoKick();
  }, { passive: false });

  function shadeColor(hex, pct) {
    var r, g, b, n, m;
    var c = String(hex || "");
    if (c.charAt(0) === "#") {
      n = parseInt(c.slice(1), 16);
      if (c.length === 4) { r = ((n >> 8) & 15) * 17; g = ((n >> 4) & 15) * 17; b = (n & 15) * 17; }
      else { r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255; }
    } else {
      m = c.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
      if (!m) return c;
      r = +m[1]; g = +m[2]; b = +m[3];
    }
    r = Math.max(0, Math.min(255, Math.round(r + (r * pct / 100))));
    g = Math.max(0, Math.min(255, Math.round(g + (g * pct / 100))));
    b = Math.max(0, Math.min(255, Math.round(b + (b * pct / 100))));
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  /* --------------------------------------------------------- palette */
  var filter = { q: "", cat: "all" };

  // Arabic-tolerant normalisation so "فوم" finds "فيوم هود" and "احواض" finds "أحواض"
  function norm(t) {
    return String(t || "").toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[\u0623\u0625\u0622]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/\u0629/g, "\u0647")
      .replace(/\u0624/g, "\u0648")
      .replace(/\u0626/g, "\u064A");
  }

  function palMatch(p) {
    if (filter.cat !== "all" && p.cat !== filter.cat) return false;
    var q = norm(filter.q).trim();
    if (!q) return true;
    var cat = "";
    CATALOG.categories.forEach(function (c) { if (c.id === p.cat) cat = c.ar + " " + c.en; });
    var hay = norm((p.ar || "") + " " + (p.en || "") + " " + (p.model || "") + " " + cat);
    if (hay.indexOf(q) >= 0) return true;
    // fall back to a looser compare that ignores the long vowel ي/ى
    var looseHay = hay.replace(/\u064A/g, ""), looseQ = q.replace(/\u064A/g, "");
    return looseQ.length > 1 && looseHay.indexOf(looseQ) >= 0;
  }

  function countByCat(id) {
    var n = 0;
    CATALOG.products.forEach(function (p) { if (p.cat === id) n++; });
    return n;
  }

  function buildChips() {
    if (!el.palChips) return;
    var html = '<button type="button" class="chip-btn' + (filter.cat === "all" ? " is-active" : "") +
               '" data-cat="all">' + (AR ? "الكل" : "All") +
               ' <span dir="ltr">' + CATALOG.products.length + "</span></button>";
    CATALOG.categories.forEach(function (cat) {
      html += '<button type="button" class="chip-btn' + (filter.cat === cat.id ? " is-active" : "") +
              '" data-cat="' + cat.id + '">' + (AR ? cat.ar : cat.en) +
              ' <span dir="ltr">' + countByCat(cat.id) + "</span></button>";
    });
    el.palChips.innerHTML = html;
    el.palChips.querySelectorAll("[data-cat]").forEach(function (b) {
      b.addEventListener("click", function () {
        filter.cat = b.dataset.cat;
        buildChips();
        buildPalette();
      });
    });
  }

  function buildPalette() {
    var html = "";
    var shown = 0;
    CATALOG.categories.forEach(function (cat) {
      var list = CATALOG.products.filter(function (p) { return p.cat === cat.id && palMatch(p); });
      if (!list.length) return;
      shown += list.length;
      html += '<div class="pal-group"><div class="badge-note" style="margin-bottom:4px">' +
              (AR ? cat.ar : cat.en) + " · " + list.length + "</div>";
      list.forEach(function (p) {
        var thumb = p.photo
          ? '<span class="sw sw-photo"><img src="' + PHOTO_BASE + p.photo +
            '" alt="" loading="lazy" decoding="async"></span>'
          : '<span class="sw" style="background:' + p.color + '"></span>';
        var name = AR ? p.ar : p.en;
        var second = AR ? p.en : p.ar;
        var dims = dimText(p);
        html += '<button type="button" class="pal-item" draggable="true" data-id="' + p.id + '">' +
                thumb +
                '<span class="pal-body">' +
                  '<b class="pal-name">' + name + "</b>" +
                  '<span class="pal-en">' + second + "</span>" +
                  '<span class="pal-meta">' +
                    '<b class="pal-code" dir="ltr">' + (p.model || "") + "</b>" +
                    '<span class="pal-dims" dir="ltr">' + dims + "</span>" +
                  "</span>" +
                  (measuredDims(p) ? '<small class="pal-cat" dir="ltr">' + catText(p) + "</small>" : "") +
                  '<small class="pal-note">' + money(p.price) + "</small>" +
                "</span></button>";
      });
      html += "</div>";
    });
    if (!shown) {
      html = '<div class="empty-state" role="status">' + (AR ? "لا يوجد منتج مطابق. جرّب كلمة أخرى أو" : "No matching product. Try another word or") +
             ' <a href="' + (AR ? "" : "../") + 'quote.html">' + (AR ? "تواصل معنا" : "contact us") + "</a>.</div>";
    }
    el.palette.innerHTML = html;

    el.palette.querySelectorAll(".pal-item").forEach(function (btn) {
      btn.addEventListener("dragstart", function (e) {
        e.dataTransfer.setData("text/plain", btn.dataset.id);
        e.dataTransfer.effectAllowed = "copy";
      });
      btn.addEventListener("click", function () {
        var p = byId(btn.dataset.id);
        armed = p;
        el.palette.querySelectorAll(".pal-item").forEach(function (b) {
          b.classList.remove("is-armed");
        });
        btn.classList.add("is-armed");
      });
    });
  }

  // W x D x H in cm exactly as printed; a printed range such as "75 / 90" stays a range
  function dimText(p) {
    var md = measuredDims(p);
    if (md) return md.w.toFixed(2) + " × " + md.d.toFixed(2) + " m";
    var f = function (v, n) {
      if (v !== undefined && v !== null && String(v).length) return String(v);
      return String(Math.round(n * 100));
    };
    return f(p.wl, p.w) + " × " + f(p.dl, p.d) + " × " + f(p.hl, p.h);
  }
  /* The catalogue label, kept exactly as the catalogue prints it, for the
     order reference under a card that now shows the measured size. */
  function catText(p) {
    var f = function (v, n) {
      if (v !== undefined && v !== null && String(v).length) return String(v);
      return String(Math.round(n * 100));
    };
    return f(p.wl, p.w) + " × " + f(p.dl, p.d) + " × " + f(p.hl, p.h);
  }

  /* ---------------- openings UI ---------------- */
  var opSeq = 0;

  function nextFreeSpot(wall, w) {
    var used = 0;
    room.openings.forEach(function (o) { if (o.wall === wall) used += o.w + 0.2; });
    return Math.round(Math.min(Math.max(0.2, used + 0.2), Math.max(0.2, wallLen(wall) - w - 0.1)) * 10) / 10;
  }

  function addOpening(kind) {
    var w = kind === "door" ? 0.9 : 1.2;
    var wall = "n";
    var best = -1;
    ["n", "s", "w", "e"].forEach(function (wl) {
      var free = wallLen(wl) - room.openings.reduce(function (t, o) { return t + (o.wall === wl ? o.w : 0); }, 0);
      if (free > best) { best = free; wall = wl; }
    });
    room.openings.push({
      id: ++opSeq, kind: kind, wall: wall, at: nextFreeSpot(wall, w), w: w,
      h: kind === "door" ? 2.1 : 1.2, sill: kind === "window" ? 1.0 : 0
    });
    renderOpenings();
    draw();
  }

  function openingConflicts() {
    var out = [];
    items.forEach(function (it) {
      var op = openingHits(it, it.x, it.y);
      if (op) out.push({ it: it, op: op });
    });
    return out;
  }

  function renderOpenings() {
    if (!el.openings) return;
    if (!room.openings.length) {
      el.openings.innerHTML = '<p class="op-empty">' +
        (AR ? "لم تُضف أبوابًا أو شبابيك بعد. أضف كل فتحة بمقاسها ومكانها." : "No doors or windows yet. Add each opening with its size and place.") +
        "</p>";
    } else {
      el.openings.innerHTML = room.openings.map(function (op) {
        var max = Math.max(0, wallLen(op.wall) - op.w);
        return '<div class="op-row" data-id="' + op.id + '">' +
          '<div class="op-head">' +
          '<select class="op-kind" aria-label="' + (AR ? "النوع" : "Type") + '">' +
            '<option value="door"' + (op.kind === "door" ? " selected" : "") + ">" + (AR ? "باب" : "Door") + "</option>" +
            '<option value="window"' + (op.kind === "window" ? " selected" : "") + ">" + (AR ? "شباك" : "Window") + "</option>" +
          "</select>" +
          '<select class="op-wall" aria-label="' + (AR ? "الحيطة" : "Wall") + '">' +
            ["n", "s", "w", "e"].map(function (wl) {
              return '<option value="' + wl + '"' + (op.wall === wl ? " selected" : "") + ">" +
                     (AR ? WALL_LABEL[wl].ar : WALL_LABEL[wl].en) + "</option>";
            }).join("") +
          "</select>" +
          '<button type="button" class="op-del" aria-label="' + (AR ? "حذف" : "Remove") + '">×</button>' +
          "</div>" +
          '<div class="op-fields' + (op.kind === "window" ? " op-fields--4" : "") + '">' +
          '<label class="op-f"><span>' + (AR ? "المسافة" : "From corner") + '</span><input class="op-at" type="number" min="0" max="' + max.toFixed(1) + '" step="0.1" value="' + op.at.toFixed(1) + '"></label>' +
          '<label class="op-f"><span>' + (AR ? "العرض" : "Width") + '</span><input class="op-w" type="number" min="0.4" max="' + wallLen(op.wall).toFixed(1) + '" step="0.1" value="' + op.w.toFixed(1) + '"></label>' +
          '<label class="op-f"><span>' + (AR ? "الارتفاع" : "Height") + '</span><input class="op-h" type="number" min="0.4" max="4" step="0.1" value="' + (op.h || 2.1).toFixed(1) + '"></label>' +
          (op.kind === "window"
            ? '<label class="op-f"><span>' + (AR ? "من الأرض" : "Sill") + '</span><input class="op-s" type="number" min="0" max="3" step="0.1" value="' + (op.sill || 1).toFixed(1) + '"></label>'
            : "") +
          "</div>" +
          "</div>";
      }).join("");
    }

    var conf = openingConflicts();
    if (conf.length) {
      var box = document.createElement("p");
      box.className = "op-warn";
      box.textContent = (AR ? "تنبيه: " : "Warning: ") + conf.length +
        (AR ? " عنصرًا يسد فتحة. حرّكه بعيدًا عن الباب أو الشباك." : " item(s) block an opening. Move them clear of the door or window.");
      el.openings.appendChild(box);
    }

    el.openings.querySelectorAll(".op-row").forEach(function (row) {
      var id = Number(row.dataset.id);
      var op = null;
      room.openings.forEach(function (o) { if (o.id === id) op = o; });
      if (!op) return;
      row.querySelector(".op-kind").addEventListener("change", function (e) {
        op.kind = e.target.value;
        if (op.kind === "window" && !op.sill) op.sill = 1.0;
        renderOpenings(); draw();
      });
      row.querySelector(".op-wall").addEventListener("change", function (e) {
        op.wall = e.target.value;
        op.at = Math.min(op.at, Math.max(0, wallLen(op.wall) - op.w));
        renderOpenings(); draw();
      });
      row.querySelector(".op-at").addEventListener("change", function (e) {
        var v = parseFloat(e.target.value) || 0;
        op.at = Math.max(0, Math.min(wallLen(op.wall) - op.w, v));
        renderOpenings(); draw();
      });
      row.querySelector(".op-w").addEventListener("change", function (e) {
        var v = parseFloat(e.target.value) || 0.9;
        op.w = Math.max(0.4, Math.min(wallLen(op.wall) - op.at, v));
        renderOpenings(); draw();
      });
      row.querySelector(".op-h").addEventListener("change", function (e) {
        op.h = Math.max(0.4, Math.min(4, parseFloat(e.target.value) || 2.1));
        draw();
      });
      var sEl = row.querySelector(".op-s");
      if (sEl) sEl.addEventListener("change", function (e) {
        op.sill = Math.max(0, Math.min(3, parseFloat(e.target.value) || 1));
        draw();
      });
      row.querySelector(".op-del").addEventListener("click", function () {
        room.openings = room.openings.filter(function (o) { return o.id !== id; });
        renderOpenings(); draw();
      });
    });
  }

  function byId(id) {
    for (var i = 0; i < CATALOG.products.length; i++) {
      if (CATALOG.products[i].id === id) return CATALOG.products[i];
    }
    return null;
  }

  /* ------------------------------------------------------------ items */
  function addItem(p, x, y) {
    var it = { uid: ++uid, p: p, x: snap(x), y: snap(y), rot: 0 };
    // centre the item on the drop point
    var s = dims(it);
    it.x = snap(Math.max(0, Math.min(room.w - s.w, x - s.w / 2)));
    it.y = snap(Math.max(0, Math.min(room.d - s.d, y - s.d / 2)));
    if (openingHits(it, it.x, it.y)) {
      var op = openingHits(it, it.x, it.y);
      toast(op.kind === "door"
        ? (AR ? "لا يمكن وضع عنصر أمام الباب" : "This spot blocks a door")
        : (AR ? "العنصر أعلى من الشباك ويسده" : "This item is tall enough to block the window"));
      return false;
    }
    if (!fits(it, it.x, it.y)) {
      // try nudging to the first free spot
      var placed = false;
      for (var yy = 0; yy <= room.d - s.d && !placed; yy += 0.1) {
        for (var xx = 0; xx <= room.w - s.w && !placed; xx += 0.1) {
          if (fits(it, snap(xx), snap(yy))) { it.x = snap(xx); it.y = snap(yy); placed = true; }
        }
      }
      if (!placed) return false;
    }
    items.push(it);
    it.born = (window.performance || Date).now();
    selected = it;
    renderBom();
    draw();
    toast((AR ? "تمت الإضافة: " : "Added: ") + (AR ? p.ar : p.en), {
      label: AR ? "تراجع" : "Undo",
      fn: function () { removeItem(it); }
    });
    return true;
  }

  function removeItem(it) {
    items = items.filter(function (o) { return o !== it; });
    if (selected === it) selected = null;
    renderBom();
    draw();
  }

  function duplicateSelected() {
    if (!selected) { toast(AR ? "اختر عنصرًا أولًا" : "Select an item first"); return; }
    var src = selected;
    var it = { uid: ++uid, p: src.p, x: src.x, y: src.y, rot: src.rot };
    var s = dims(it);
    var spot = null;
    var step = 0.2;
    for (var ring = 1; ring <= 8 && !spot; ring++) {
      var cand = [[ring, 0], [0, ring], [-ring, 0], [0, -ring]];
      for (var c = 0; c < cand.length && !spot; c++) {
        var nx = snap(src.x + cand[c][0] * step), ny = snap(src.y + cand[c][1] * step);
        if (nx >= 0 && ny >= 0 && nx + s.w <= room.w + 0.001 && ny + s.d <= room.d + 0.001 &&
            fits(it, nx, ny)) spot = [nx, ny];
      }
    }
    if (!spot) {
      for (var yy = 0; yy <= room.d - s.d && !spot; yy += 0.1) {
        for (var xx = 0; xx <= room.w - s.w && !spot; xx += 0.1) {
          if (fits(it, snap(xx), snap(yy))) spot = [snap(xx), snap(yy)];
        }
      }
    }
    if (!spot) { toast(AR ? "لا توجد مساحة فاضية لنسخة أخرى" : "No free space for another copy"); return; }
    it.x = spot[0]; it.y = spot[1];
    items.push(it);
    it.born = (window.performance || Date).now();
    selected = it;
    renderBom();
    animate();
    toast((AR ? "تم تكرار: " : "Duplicated: ") + (AR ? src.p.ar : src.p.en), {
      label: AR ? "تراجع" : "Undo",
      fn: function () { removeItem(it); }
    });
  }

  function rotate() {
    if (!selected) return;
    var oldRot = selected.rot;
    selected.rot = (selected.rot + 1) % 2;
    if (!fits(selected, selected.x, selected.y)) { selected.rot = oldRot; return; }
    selected.flash = (window.performance || Date).now();
    renderBom();
    animate();
  }

  /* -------------------------------------------------------------- bom */
  function renderBom() {
    var groups = {};
    items.forEach(function (it) {
      var k = it.p.id;
      groups[k] = groups[k] || { p: it.p, n: 0, first: it };
      groups[k].n++;
    });
    var keys = Object.keys(groups);
    el.bom.innerHTML = keys.map(function (k) {
      var g = groups[k];
      return '<li data-uid="' + g.first.uid + '"><span class="nm">' + (AR ? g.p.ar : g.p.en) +
             ' <span class="qty" dir="ltr">×' + g.n + '</span>' +
             (g.p.model ? '<br><span class="code" dir="ltr">' + g.p.model + "</span>" : "") +
             '</span>' +
             '<span class="pr">' + money(g.p.price === null ? null : g.p.price * g.n) +
             '</span><button type="button" aria-label="' + (AR ? "حذف" : "Remove") +
             '" data-remove="' + k + '">×</button></li>';
    }).join("");
    el.bomEmpty.style.display = keys.length ? "none" : "block";

    el.bom.querySelectorAll("[data-remove]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.remove;
        var keep = [];
        var removedOne = false;
        items.forEach(function (it) {
          if (it.p.id === k && !removedOne) { removedOne = true; return; }
          keep.push(it);
        });
        items = keep;
        selected = null;
        renderBom();
        draw();
      });
    });

    var total = items.reduce(function (s, it) { return s + it.p.price; }, 0);
    var anyHidden = items.some(function (it) { return it.p.price === null || it.p.price === undefined; });
    el.total.textContent = !items.length ? "—" : (anyHidden ? HIDDEN : money(total));
    if (!anyHidden) el.total.setAttribute("dir", "ltr");
  }

  /* ---------------------------------------------------------- pointer */
  function pointerPos(e) {
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cw = canvas.width / dpr, ch = canvas.height / dpr;
    var scale = cw / r.width;
    return { x: (e.clientX - r.left) * scale, y: (e.clientY - r.top) * scale };
  }

  function hitTest(mx, my) {
    var m = { s: Math.min((canvas.width / Math.min(window.devicePixelRatio || 1, 2) - 68) / room.w,
                          (canvas.height / Math.min(window.devicePixelRatio || 1, 2) - 68) / room.d) };
    m.ox = (canvas.width / Math.min(window.devicePixelRatio || 1, 2) - room.w * m.s) / 2;
    m.oy = (canvas.height / Math.min(window.devicePixelRatio || 1, 2) - room.d * m.s) / 2;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i], s = dims(it);
      var x0 = m.ox + it.x * m.s, y0 = m.oy + it.y * m.s;
      if (mx >= x0 && mx <= x0 + s.w * m.s && my >= y0 && my <= y0 + s.d * m.s) return it;
    }
    return null;
  }

  canvas.addEventListener("dragover", function (e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });

  canvas.addEventListener("drop", function (e) {
    e.preventDefault();
    var id = e.dataTransfer.getData("text/plain");
    var p = byId(id);
    if (!p) return;
    var pt = pointerPos(e);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var m = {
      s: Math.min((canvas.width / dpr - 68) / room.w, (canvas.height / dpr - 68) / room.d)
    };
    m.ox = (canvas.width / dpr - room.w * m.s) / 2;
    m.oy = (canvas.height / dpr - room.d * m.s) / 2;
    var model = toModel(pt.x, pt.y, m);
    addItem(p, model.x, model.y);
  });

  canvas.addEventListener("pointerdown", function (e) {
    var pt = pointerPos(e);
    if (view === "iso") {
      isoPointers(e);
      iso.drag = { x: e.clientX, y: e.clientY, pinch: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (armed) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var m = { s: Math.min((canvas.width / dpr - 68) / room.w, (canvas.height / dpr - 68) / room.d) };
      m.ox = (canvas.width / dpr - room.w * m.s) / 2;
      m.oy = (canvas.height / dpr - room.d * m.s) / 2;
      var model = toModel(pt.x, pt.y, m);
      if (addItem(armed, model.x, model.y)) {
        armed = null;
        el.palette.querySelectorAll(".pal-item").forEach(function (b) { b.classList.remove("is-armed"); });
      }
      return;
    }
    if (view !== "plan") return;
    var it = hitTest(pt.x, pt.y);
    selected = it;
    if (it) {
      var dpr2 = Math.min(window.devicePixelRatio || 1, 2);
      var m2 = { s: Math.min((canvas.width / dpr2 - 68) / room.w, (canvas.height / dpr2 - 68) / room.d) };
      m2.ox = (canvas.width / dpr2 - room.w * m2.s) / 2;
      m2.oy = (canvas.height / dpr2 - room.d * m2.s) / 2;
      var model2 = toModel(pt.x, pt.y, m2);
      drag = { uid: it.uid, dx: model2.x - it.x, dy: model2.y - it.y, it: it };
      canvas.setPointerCapture(e.pointerId);
    }
    draw();
  });

  canvas.addEventListener("pointermove", function (e) {
    if (view === "iso") {
      if (!iso.drag) return;
      var ps = isoPointers(e);
      if (ps.length >= 2) {
        var dist = isoPinchDist(ps);
        if (iso.drag.pinch) {
          iso.tZoom = Math.max(0.6, Math.min(2.6, iso.tZoom * (dist / iso.drag.pinch)));
          isoKick();
        }
        iso.drag.pinch = dist;
        return;
      }
      iso.tYaw += (e.clientX - iso.drag.x) * 0.010;
      iso.drag.x = e.clientX;
      iso.drag.y = e.clientY;
      isoKick();
      return;
    }
    if (!drag) {
      if (view === "plan") {
        var hp = pointerPos(e);
        canvas.style.cursor = hitTest(hp.x, hp.y) ? "move" : (armed ? "copy" : "crosshair");
      }
      return;
    }
    var pt = pointerPos(e);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var m = { s: Math.min((canvas.width / dpr - 68) / room.w, (canvas.height / dpr - 68) / room.d) };
    m.ox = (canvas.width / dpr - room.w * m.s) / 2;
    m.oy = (canvas.height / dpr - room.d * m.s) / 2;
    var model = toModel(pt.x, pt.y, m);
    var nx = snap(model.x - drag.dx), ny = snap(model.y - drag.dy);
    if (fits(drag.it, nx, ny)) {
      drag.it.x = nx; drag.it.y = ny;
      draw();
    }
  });

  function endDrag(e) {
    if (e && e.pointerId !== undefined) delete iso.pts[e.pointerId];
    iso.drag = null;
    if (drag) { drag = null; renderBom(); }
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", endDrag);

  document.addEventListener("keydown", function (e) {
    if (!selected) return;
    var tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === "r" || e.key === "R" || e.key === "ى") { rotate(); e.preventDefault(); }
    if (e.key === "Delete" || e.key === "Backspace") { removeItem(selected); e.preventDefault(); }
    if (e.key === "d" || e.key === "D" || e.key === "ي") { duplicateSelected(); e.preventDefault(); }
  });

  /* ---------------------------------------------------------- buttons */
  function setView(v) {
    view = v;
    el.btnPlan.classList.toggle("is-active", v === "plan");
    el.btnIso.classList.toggle("is-active", v === "iso");
    el.btnRotate.disabled = v === "iso";
    draw();
  }
  el.btnPlan.addEventListener("click", function () { setView("plan"); });
  el.btnIso.addEventListener("click", function () { setView("iso"); });
  el.btnRotate.addEventListener("click", rotate);
  el.btnDelete.addEventListener("click", function () { if (selected) removeItem(selected); });
  el.btnClear.addEventListener("click", function () {
    if (!items.length) return;
    items = []; selected = null; renderBom(); draw();
  });
  if (el.btnDup) el.btnDup.addEventListener("click", duplicateSelected);
  if (el.btnAddDoor) el.btnAddDoor.addEventListener("click", function () { addOpening("door"); });
  if (el.btnAddWindow) el.btnAddWindow.addEventListener("click", function () { addOpening("window"); });
  if (el.roomH) el.roomH.addEventListener("change", function () {
    var v = parseFloat(el.roomH.value) || 2.8;
    room.h = Math.max(2, Math.min(6, v));
    el.roomH.value = room.h;
    draw();
  });
  if (el.palSearch) el.palSearch.addEventListener("input", function () {
    filter.q = el.palSearch.value || "";
    buildPalette();
  });
  if (el.btnHelp && el.helpDlg) {
    el.btnHelp.addEventListener("click", function () {
      if (el.helpDlg.showModal) { try { el.helpDlg.showModal(); } catch (e) { el.helpDlg.setAttribute("open", ""); } }
      else el.helpDlg.setAttribute("open", "");
    });
    el.helpDlg.querySelectorAll("[data-close]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (el.helpDlg.close) { try { el.helpDlg.close(); } catch (e) { el.helpDlg.removeAttribute("open"); } }
        else el.helpDlg.removeAttribute("open");
      });
    });
  }

  el.roomW.addEventListener("change", function () {
    var v = parseFloat(el.roomW.value) || 6;
    room.w = Math.max(2, Math.min(30, v));
    el.roomW.value = room.w;
    items = items.filter(function (it) {
      var s = dims(it);
      return it.x + s.w <= room.w + 0.001 && it.y + s.d <= room.d + 0.001;
    });
    clampOpenings(); renderOpenings(); renderBom(); draw();
  });
  el.roomD.addEventListener("change", function () {
    var v = parseFloat(el.roomD.value) || 4;
    room.d = Math.max(2, Math.min(30, v));
    el.roomD.value = room.d;
    items = items.filter(function (it) {
      var s = dims(it);
      return it.x + s.w <= room.w + 0.001 && it.y + s.d <= room.d + 0.001;
    });
    clampOpenings(); renderOpenings(); renderBom(); draw();
  });

  function clampOpenings() {
    room.openings.forEach(function (op) {
      op.w = Math.min(op.w, wallLen(op.wall));
      op.at = Math.max(0, Math.min(op.at, wallLen(op.wall) - op.w));
    });
  }

  /* ------------------------------------------------------------ print */
  el.btnPrint.addEventListener("click", function () {
    if (!items.length) return;
    var groups = {};
    items.forEach(function (it) {
      var k = it.p.id;
      groups[k] = groups[k] || { p: it.p, n: 0 };
      groups[k].n++;
    });
    var rows = "", i = 0, total = 0, anyNull = false;
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      var line = g.p.price === null ? 0 : g.p.price * g.n;
      if (g.p.price === null) anyNull = true;
      total += line;
      i++;
      rows += "<tr><td>" + i + "</td><td>" + (AR ? g.p.ar : g.p.en) + "</td><td>" +
              dimText(g.p) + "</td><td>" + g.n +
              "</td><td>" + money(g.p.price) + "</td><td>" + money(g.p.price === null ? null : line) +
              "</td></tr>";
    });
    var t = el.printArea.querySelector("tbody");
    t.innerHTML = rows;
    el.printArea.querySelector("tfoot").innerHTML =
      '<tr><td colspan="5" class="print-total">' + (AR ? "الإجمالي التقديري" : "Indicative total") +
      '</td><td class="print-total">' + money(anyNull ? null : total) + "</td></tr>";
    var today = new Date().toLocaleDateString(AR ? "ar-EG" : "en-GB");
    document.getElementById("printMeta").innerHTML =
      (AR ? "التاريخ: " : "Date: ") + today + " · " +
      (AR ? "أبعاد الغرفة: " : "Room: ") + room.w + " × " + room.d + " × " + room.h + " m" +
      (room.openings.length
        ? " · " + (AR ? "أبواب: " : "Doors: ") + room.openings.filter(function (o) { return o.kind === "door"; }).length +
          " · " + (AR ? "شبابيك: " : "Windows: ") + room.openings.filter(function (o) { return o.kind === "window"; }).length
        : "");
    el.printArea.style.display = "block";
    window.print();
    setTimeout(function () { el.printArea.style.display = "none"; }, 600);
  });

  /* ------------------------------------------------------------- init */
  document.addEventListener("isg:theme", function () { draw(); });
  buildChips();
  buildPalette();
  renderOpenings();
  renderBom();
  resize();
  window.addEventListener("resize", function () { resize(); });
  setView("plan");

  /* ---- public hooks for the export modules (added) ---- */
  var snapSel = document.getElementById("snapStep");
  if (snapSel) {
    snapSel.addEventListener("change", function () {
      snapStep = parseFloat(snapSel.value) || 0.10;
    });
  }

  window.ISGPlanner = {
    getState: function () { return { room: room, items: items, view: view }; },
    catalog: CATALOG,
    byId: byId,
    family: function (p) { return familyOf(typeof p === "string" ? byId(p) : p); },
    addItem: function (id, x, y) {
      var p = typeof id === "string" ? byId(id) : id;
      return p ? addItem(p, x, y) : false;
    },
    render: function () { draw(); renderBom(); },
    setSnap: function (step) {
      var v = parseFloat(step);
      if (!isFinite(v) || v <= 0) return snapStep;
      snapStep = v;
      return snapStep;
    },
    getSnap: function () { return snapStep; },
    measured: function (p) { return measuredDims(typeof p === "string" ? byId(p) : p); }
  };
})();
