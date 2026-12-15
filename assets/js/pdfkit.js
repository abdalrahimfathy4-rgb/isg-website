/* ISG Lab Planner - pdfkit.js
   كاتب PDF صغير بدون مكتبات: كل صفحة صورة JPEG بحجم ورقة حقيقي (مم).
   الرسم نفسه بيتم على canvas بمحرك النصوص العربي في المتصفح، فالخط العربي سليم. */
(function () {
  "use strict";

  function strBytes(s) {
    var a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xff;
    return a;
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), n = bin.length, a = new Uint8Array(n);
    for (var i = 0; i < n; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function pad10(n) {
    var s = String(n);
    while (s.length < 10) s = "0" + s;
    return s;
  }

  /* pages: [{canvas, wmm, hmm, quality}] */
  function build(pages) {
    var objs = [], total = 2 + pages.length * 3, i;
    var kids = [];
    for (i = 0; i < pages.length; i++) kids.push((3 + i * 3) + " 0 R");
    objs[1] = [strBytes("<< /Type /Catalog /Pages 2 0 R >>")];
    objs[2] = [strBytes("<< /Type /Pages /Count " + pages.length + " /Kids [" + kids.join(" ") + "] >>")];

    for (i = 0; i < pages.length; i++) {
      var pg = pages[i];
      var pn = 3 + i * 3, cn = pn + 1, imn = pn + 2;
      var wpt = +(pg.wmm * 72 / 25.4).toFixed(2);
      var hpt = +(pg.hmm * 72 / 25.4).toFixed(2);
      var dataUrl = pg.canvas.toDataURL("image/jpeg", pg.quality || 0.9);
      var jpeg = b64ToBytes(dataUrl.split(",")[1]);
      var content = "q\n" + wpt + " 0 0 " + hpt + " 0 0 cm\n/Im0 Do\nQ\n";
      objs[pn] = [strBytes("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + wpt + " " + hpt +
        "] /Resources << /XObject << /Im0 " + imn + " 0 R >> >> /Contents " + cn + " 0 R >>")];
      objs[cn] = [strBytes("<< /Length " + content.length + " >>\nstream\n" + content + "endstream")];
      objs[imn] = [
        strBytes("<< /Type /XObject /Subtype /Image /Width " + pg.canvas.width + " /Height " + pg.canvas.height +
          " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpeg.length + " >>\nstream\n"),
        jpeg,
        strBytes("\nendstream")
      ];
    }

    var chunks = [], offsets = [0], len = 0;
    function push(u8) { chunks.push(u8); len += u8.length; }
    push(strBytes("%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n"));
    for (var n = 1; n <= total; n++) {
      offsets[n] = len;
      push(strBytes(n + " 0 obj\n"));
      var parts = objs[n];
      for (var k = 0; k < parts.length; k++) push(parts[k]);
      push(strBytes("\nendobj\n"));
    }
    var xrefPos = len;
    var xref = "xref\n0 " + (total + 1) + "\n0000000000 65535 f \n";
    for (var m = 1; m <= total; m++) xref += pad10(offsets[m]) + " 00000 n \n";
    xref += "trailer\n<< /Size " + (total + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefPos + "\n%%EOF\n";
    push(strBytes(xref));

    return new Blob(chunks, { type: "application/pdf" });
  }

  function save(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  window.PDFKit = { build: build, save: save };
})();
