/* ISG lab planner — 2D plan, isometric view, indicative quote */
(function () {
  "use strict";

  var CATALOG = window.ISG_CATALOG;
  if (!CATALOG) return;

  var LANG = (document.documentElement.lang || "ar").slice(0, 2);
  var AR = LANG === "ar";
  var CUR = AR ? CATALOG.meta.currency_ar : CATALOG.meta.currency_en;
  var HIDDEN = AR ? CATALOG.meta.note_ar : CATALOG.meta.note_en;

  // money() renders a figure only when the price list is approved.
  function money(n) {
    if (n === null || n === undefined || isNaN(n)) return HIDDEN;
    return n.toLocaleString("en-US") + " " + CUR;
  }

  var canvas = document.getElementById("planCanvas");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");

  var room = { w: 6, d: 4 };
  var items = [];          // {uid, p, x, y, rot}
  var selected = null;
  var uid = 0;
  var view = "plan";       // plan | iso
  var drag = null;         // {mode:'move'|'place', uid, dx, dy, prod}
  var armed = null;        // product armed from palette (touch / click)

  var toastEl = null;
  var toastTimer = 0;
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
    toastTimer = window.setTimeout(function () { toastEl.classList.remove("is-on"); }, 1500);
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
    btnPrint: document.getElementById("btnPrint"),
    printArea: document.getElementById("printArea")
  };

  /* ---------------------------------------------------------- geometry */
  function dims(it) {
    var p = it.p;
    return it.rot % 2 ? { w: p.d, d: p.w } : { w: p.w, d: p.d };
  }

  function fits(it, x, y) {
    var s = dims(it);
    if (x < 0 || y < 0 || x + s.w > room.w + 0.001 || y + s.d > room.d + 0.001) return false;
    for (var i = 0; i < items.length; i++) {
      var o = items[i];
      if (o.uid === it.uid) continue;
      var os = dims(o);
      if (x < o.x + os.w - 0.001 && x + s.w > o.x + 0.001 &&
          y < o.y + os.d - 0.001 && y + s.d > o.y + 0.001) return false;
    }
    return true;
  }

  function snap(v) { return Math.round(v * 10) / 10; }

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

    var nowMs = (window.performance || Date).now();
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
      ctx.strokeStyle = it === selected ? "#6b2f96" : (glow > 0 ? "#6b2f96" : "#3a3b8f");
      ctx.lineWidth = it === selected ? 3 : 1.5;
      ctx.beginPath();
      var r = 4;
      var gw = s.w * m.s + (glow > 0 ? 4 * glow : 0);
      var gd = s.d * m.s + (glow > 0 ? 4 * glow : 0);
      ctx.roundRect ? ctx.roundRect(p.x, p.y, gw, gd, r)
                    : ctx.rect(p.x, p.y, gw, gd);
      ctx.fill(); ctx.stroke();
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

    // dimensions
    ctx.direction = "ltr";
    ctx.fillStyle = "#5a6480";
    ctx.font = "600 12px Tajawal, Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(room.w + " m", tl.x + (room.w * m.s) / 2, tl.y - 10);
    ctx.save();
    ctx.translate(tl.x - 12, tl.y + (room.d * m.s) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(room.d + " m", 0, 0);
    ctx.restore();
  }

  function drawIso(cw, ch) {
    var s = Math.min((cw - 90) / (room.w + room.d) * 1.45, (ch - 110) / 2.6);
    var cx = cw / 2, cy = ch * 0.60;
    var cos = Math.cos(Math.PI / 6), sin = Math.sin(Math.PI / 6);
    var kx = (room.w - room.d) / 2 * 0.5;

    function proj(x, y, z) {
      return {
        x: cx + (x - room.w / 2) * cos * s - (y - room.d / 2) * cos * s,
        y: cy + (x - room.w / 2) * sin * s + (y - room.d / 2) * sin * s - z * s
      };
    }

    // floor
    var f = [proj(0, 0, 0), proj(room.w, 0, 0), proj(room.w, room.d, 0), proj(0, room.d, 0)];
    ctx.beginPath();
    ctx.moveTo(f[0].x, f[0].y);
    for (var i = 1; i < 4; i++) ctx.lineTo(f[i].x, f[i].y);
    ctx.closePath();
    ctx.fillStyle = "#f4f5fb";
    ctx.fill();
    ctx.strokeStyle = "#c7cbe2";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // floor grid 1m
    ctx.strokeStyle = "#e6e8f5";
    ctx.lineWidth = 1;
    for (var gx = 1; gx < room.w; gx++) {
      var a = proj(gx, 0, 0), b = proj(gx, room.d, 0);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (var gy = 1; gy < room.d; gy++) {
      var c = proj(0, gy, 0), d = proj(room.w, gy, 0);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }

    // sort far to near
    var sorted = items.slice().sort(function (p, q) {
      return (p.x + p.y) - (q.x + q.y);
    });

    sorted.forEach(function (it) {
      var s2 = dims(it);
      var x0 = it.x, y0 = it.y, x1 = it.x + s2.w, y1 = it.y + s2.d, h = it.p.h || 0.9;
      var base = [proj(x0, y0, 0), proj(x1, y0, 0), proj(x1, y1, 0), proj(x0, y1, 0)];
      var top = [proj(x0, y0, h), proj(x1, y0, h), proj(x1, y1, h), proj(x0, y1, h)];
      var shade = it.p.color || "#cfd3ee";

      // two visible side faces
      function face(pts, color) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "rgba(58,59,143,.45)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // right face (x1 side) and front face (y1 side)
      face([base[1], base[2], top[2], top[1]], shadeColor(shade, -18));
      face([base[3], base[2], top[2], top[3]], shadeColor(shade, -32));
      // top
      face(top, it === selected ? "#efe3f7" : shade);
      if (it === selected) {
        ctx.strokeStyle = "#6b2f96";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(top[0].x, top[0].y);
        for (var k = 1; k < 4; k++) ctx.lineTo(top[k].x, top[k].y);
        ctx.closePath();
        ctx.stroke();
      }
    });
  }

  function shadeColor(hex, pct) {
    var n = parseInt(hex.replace("#", ""), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r + (r * pct / 100))));
    g = Math.max(0, Math.min(255, Math.round(g + (g * pct / 100))));
    b = Math.max(0, Math.min(255, Math.round(b + (b * pct / 100))));
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  /* --------------------------------------------------------- palette */
  function buildPalette() {
    var html = "";
    CATALOG.categories.forEach(function (cat) {
      html += '<div class="pal-group"><div class="badge-note" style="margin-bottom:4px">' +
              (AR ? cat.ar : cat.en) + "</div>";
      CATALOG.products.filter(function (p) { return p.cat === cat.id; }).forEach(function (p) {
        html += '<button type="button" class="pal-item" draggable="true" data-id="' + p.id + '">' +
                '<span class="sw" style="background:' + p.color + '"></span>' +
                "<span><b>" + (AR ? p.ar : p.en) + "</b><small>" +
                '<span dir="ltr">' + Math.round(p.w * 100) + " × " + Math.round(p.d * 100) +
                " cm</span> · " + money(p.price) +
                "</small></span></button>";
      });
      html += "</div>";
    });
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
    toast(AR ? "تمت الإضافة إلى المخطط" : "Added to the plan");
    return true;
  }

  function removeItem(it) {
    items = items.filter(function (o) { return o !== it; });
    if (selected === it) selected = null;
    renderBom();
    draw();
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
             ' <span class="qty" dir="ltr">×' + g.n + '</span></span>' +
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

  function endDrag() {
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
  el.roomW.addEventListener("change", function () {
    var v = parseFloat(el.roomW.value) || 6;
    room.w = Math.max(2, Math.min(30, v));
    el.roomW.value = room.w;
    items = items.filter(function (it) {
      var s = dims(it);
      return it.x + s.w <= room.w + 0.001 && it.y + s.d <= room.d + 0.001;
    });
    renderBom(); draw();
  });
  el.roomD.addEventListener("change", function () {
    var v = parseFloat(el.roomD.value) || 4;
    room.d = Math.max(2, Math.min(30, v));
    el.roomD.value = room.d;
    items = items.filter(function (it) {
      var s = dims(it);
      return it.x + s.w <= room.w + 0.001 && it.y + s.d <= room.d + 0.001;
    });
    renderBom(); draw();
  });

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
              Math.round(g.p.w * 100) + " × " + Math.round(g.p.d * 100) + "</td><td>" + g.n +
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
      (AR ? "أبعاد الغرفة: " : "Room: ") + room.w + " × " + room.d + " m";
    el.printArea.style.display = "block";
    window.print();
    setTimeout(function () { el.printArea.style.display = "none"; }, 600);
  });

  /* ------------------------------------------------------------- init */
  document.addEventListener("isg:theme", function () { draw(); });
  buildPalette();
  renderBom();
  resize();
  window.addEventListener("resize", function () { resize(); });
  setView("plan");
  /* ---- public hooks for the export modules (added) ---- */
  window.ISGPlanner = {
    getState: function () { return { room: room, items: items, view: view }; },
    catalog: CATALOG,
    byId: byId,
    render: function () { draw(); renderBom(); }
  };
})();
