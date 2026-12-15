/* ISG Lab Planner - dxf.js
   تصدير المخطط 2D كملف DXF R12 (مليمتر) يفتح في أوتوكاد / ليبركاد.
   أسماء الطبقات والأكواد إنجليزي لضمان الفتح على أي برنامج. */
(function () {
  "use strict";

  /* الطبقات تُبنى من تصنيفات الكتالوج نفسها، فأي منتج أو تصنيف جديد
     يدخل الملف بلا تعديل كود. الألوان أرقام أوتوكاد القياسية. */
  var LAYER_COLORS = [5, 1, 3, 4, 6];

  function buildLayers(productsById) {
    var byCat = {}, order = [];
    Object.keys(productsById || {}).forEach(function (k) {
      var p = productsById[k];
      if (!p || !p.cat || byCat[p.cat]) return;
      byCat[p.cat] = {
        name: String(p.cat).toUpperCase().replace(/[^A-Z0-9_]/g, "_"),
        color: LAYER_COLORS[order.length % LAYER_COLORS.length]
      };
      order.push(p.cat);
    });
    var list = [{ name: "ROOM", color: 7 }];
    order.forEach(function (c) { list.push(byCat[c]); });
    list.push({ name: "MISC", color: 8 });
    list.push({ name: "LABELS", color: 2 });
    return { list: list, byCat: byCat };
  }

  function n(v) { return (Math.round(v * 1000) / 1000).toString(); }

  function line(out, layer, x1, y1, x2, y2) {
    out.push("0", "LINE", "8", layer,
      "10", n(x1), "20", n(y1), "30", "0",
      "11", n(x2), "21", n(y2), "31", "0");
  }
  function rect(out, layer, x, y, w, d) {
    line(out, layer, x, y, x + w, y);
    line(out, layer, x + w, y, x + w, y + d);
    line(out, layer, x + w, y + d, x, y + d);
    line(out, layer, x, y + d, x, y);
  }
  function text(out, layer, x, y, h, str) {
    out.push("0", "TEXT", "8", layer,
      "10", n(x), "20", n(y), "30", "0",
      "40", n(h), "1", str);
  }
  function ascii(s) {
    return String(s || "").replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, " ").trim();
  }

  /* state: {room:{w,d}, items:[{pid,x,y,rot,w,d}], productsById} */
  function build(state, productsById, meta) {
    var out = [];
    var room = state.room;
    var H = room.d;

    // HEADER
    out.push("0", "SECTION", "2", "HEADER",
      "9", "$ACADVER", "1", "AC1009",
      "9", "$INSUNITS", "70", "4",
      "9", "$EXTMIN", "10", "0", "20", "0", "30", "0",
      "9", "$EXTMAX", "10", n(room.w), "20", n(H), "30", "0",
      "0", "ENDSEC");

    // TABLES / LAYERS
    var lay = buildLayers(productsById);
    out.push("0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", String(lay.list.length));
    lay.list.forEach(function (l) {
      out.push("0", "LAYER", "2", l.name, "70", "0", "62", String(l.color), "6", "CONTINUOUS");
    });
    out.push("0", "ENDTAB", "0", "ENDSEC");

    // ENTITIES
    out.push("0", "SECTION", "2", "ENTITIES");

    // حدود الغرفة
    rect(out, "ROOM", 0, 0, room.w, H);

    // شبكة خفيفة كل متر
    for (var gx = 1000; gx < room.w; gx += 1000) line(out, "ROOM", gx, 0, gx, H);
    for (var gy = 1000; gy < H; gy += 1000) line(out, "ROOM", 0, gy, room.w, gy);

    // القطع
    var tagOf = {};
    var tag = 0;
    state.items.forEach(function (it) {
      var p = productsById[it.pid];
      if (!p) return;
      var swap = (it.rot % 180) !== 0;
      var fw = swap ? it.d : it.w, fd = swap ? it.w : it.d;
      var x = it.x, y = H - (it.y + fd);           // عكس المحور الرأسي لأن DXF يصعد لأعلى
      var layer = lay.byCat[p.cat] ? lay.byCat[p.cat].name : "MISC";
      rect(out, layer, x, y, fw, fd);
      if (!tagOf[it.pid]) { tag++; tagOf[it.pid] = tag; }
      var label = tagOf[it.pid] + " " + ascii(p.en || p.id).toUpperCase();
      if (fw > 300 && fd > 150) text(out, "LABELS", x + 40, y + fd / 2, Math.min(120, fd / 6), label);
    });

    out.push("0", "ENDSEC", "0", "EOF");
    return out.join("\r\n") + "\r\n";
  }

  function save(state, productsById, filename) {
    var content = build(state, productsById);
    var blob = new Blob([content], { type: "application/dxf" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  window.DXF = { build: build, save: save, layers: function (byIdMap) { return buildLayers(byIdMap).list; } };
})();
