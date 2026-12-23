/* ISG site — navigation, reveal, forms */
(function () {
  "use strict";

  var AR = (document.documentElement.lang || "ar").slice(0, 2) === "ar";

  /* ------------------------------------------------------- mobile nav */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("primaryNav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.style.overflow = open ? "hidden" : "";
      document.body.classList.toggle("menu-open", open);
    });
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        document.body.style.overflow = "";
        document.body.classList.remove("menu-open");
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        document.body.style.overflow = "";
        document.body.classList.remove("menu-open");
        toggle.focus();
      }
    });
  }

  /* ------------------------------------------------------------ forms */
  var MAIL = "Info@isg-egy.com";

  function mailto(subject, lines) {
    var body = lines.filter(Boolean).join("\r\n");
    return "mailto:" + MAIL +
      "?subject=" + encodeURIComponent(subject) +
      "&body=" + encodeURIComponent(body);
  }

  function val(id) {
    var el = document.getElementById(id);
    return el ? (el.value || "").trim() : "";
  }

  /* ------------------------- a plan handed over from the planner page */
  var PLAN_KEY = "isg-plan-v1";
  var plan = null;
  try { plan = JSON.parse(localStorage.getItem(PLAN_KEY) || "null"); } catch (e) { plan = null; }
  if (plan && (!plan.lines || !plan.lines.length)) plan = null;

  function planLines(p) {
    var out = [];
    out.push(AR ? "المخطط المرفق — " + (p.no || "") : "Attached plan — " + (p.no || ""));
    out.push((AR ? "أبعاد الغرفة: " : "Room: ") + p.room.w + " × " + p.room.d + (AR ? " م" : " m")
      + (p.openings ? (AR ? " — عدد الفتحات: " + p.openings : " — openings: " + p.openings) : ""));
    if (p.client || p.company || p.project) {
      out.push((AR ? "العميل: " : "Client: ") + [p.client, p.company, p.project].filter(Boolean).join(" — "));
    }
    p.lines.forEach(function (l, i) {
      out.push((i + 1) + ". " + l.name + (l.model ? " (" + l.model + ")" : "")
        + " — " + l.size + (AR ? " سم" : " cm") + (AR ? " — العدد " : " — qty ") + l.qty);
    });
    out.push(AR ? "الأسعار تُعرض بعد اعتماد الإدارة." : "Prices are shown after management approval.");
    return out;
  }

  function planBox(p) {
    var box = document.createElement("div");
    box.className = "plan-box";
    box.id = "planBox";
    var head = AR ? "المخطط المرفق" : "Attached plan";
    var rows = p.lines.map(function (l) {
      return "<li>" + l.name + (l.model ? " — " + l.model : "") +
        " — " + l.size + (AR ? " سم" : " cm") + (AR ? " — العدد " : " — qty ") + l.qty + "</li>";
    }).join("");
    box.innerHTML = '<h3>' + head + '</h3>' +
      '<p class="plan-box__meta">' + (AR ? "الغرفة: " : "Room: ") + p.room.w + " × " + p.room.d +
        (AR ? " م" : " m") + (p.openings ? (AR ? " — " + p.openings + " فتحة" : " — " + p.openings + " openings") : "") +
      '</p><ol class="plan-box__list">' + rows + '</ol>' +
      '<p class="plan-box__note">' + (AR ? "هذا المخطط هيتضمن في الرسالة اللي هتبعتها." : "This plan goes into the message you send.") + '</p>' +
      '<p class="plan-box__actions"><a href="planner.html">' + (AR ? "عدّل المخطط" : "Edit the plan") + '</a>' +
      ' <button type="button" class="linkish" id="planDrop">' + (AR ? "احذف المخطط من الرسالة" : "Remove the plan") + '</button></p>';
    return box;
  }

  var quoteForm = document.getElementById("quoteForm");
  if (quoteForm) {
    if (plan) {
      var box = planBox(plan);
      var host = quoteForm.closest ? quoteForm.closest(".contact-grid") : null;
      (host || quoteForm).parentNode.insertBefore(box, host || quoteForm);
      var area = document.getElementById("q-area");
      if (area && !area.value) area.value = Math.round(plan.room.w * plan.room.d);
      var drop = document.getElementById("planDrop");
      if (drop) drop.addEventListener("click", function () {
        try { localStorage.removeItem(PLAN_KEY); } catch (e) {}
        plan = null;
        box.parentNode.removeChild(box);
      });
    }
    quoteForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = val("q-name");
      if (!name) {
        document.getElementById("q-name").focus();
        return;
      }
      var lines = [
        AR ? "طلب عرض سعر من الموقع" : "Quote request from the website",
        "",
        (AR ? "الاسم: " : "Name: ") + name,
        (AR ? "الجهة: " : "Organisation: ") + val("q-org"),
        (AR ? "الهاتف: " : "Mobile: ") + val("q-phone"),
        (AR ? "البريد: " : "Email: ") + val("q-email"),
        (AR ? "نوع المشروع: " : "Project type: ") + val("q-type"),
        (AR ? "المدينة: " : "City: ") + val("q-city"),
        (AR ? "المساحة: " : "Area: ") + val("q-area"),
        "",
        (AR ? "تفاصيل: " : "Details: ") + val("q-notes")
      ];
      if (plan) {
        lines.push("");
        lines = lines.concat(planLines(plan));
      }
      var href = mailto((AR ? "طلب عرض سعر — " : "Quote request — ") + name, lines);
      window.location.href = href;
      var st = document.getElementById("quoteStatus");
      if (st) {
        st.className = "form-status is-ok";
        st.textContent = AR
          ? "أعددنا الرسالة في برنامج البريد لديك. وإذا لم يُفتح، أرسل إلى Info@isg-egy.com أو اتصل على 010 2600 7171."
          : "The message is ready in your mail app. If it did not open, email Info@isg-egy.com or call 010 2600 7171.";
      }
    });
  }

  var contactForm = document.getElementById("contactForm");
  if (contactForm) {
    contactForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = val("c-name"), body = val("c-body");
      if (!name || !body) {
        (name ? document.getElementById("c-body") : document.getElementById("c-name")).focus();
        return;
      }
      var lines = [
        (AR ? "رسالة من الموقع" : "Message from the website"),
        "",
        (AR ? "الاسم: " : "Name: ") + name,
        (AR ? "البريد: " : "Email: ") + val("c-email"),
        "",
        body
      ];
      window.location.href = mailto((AR ? "رسالة من الموقع — " : "Website message — ") + name, lines);
      var st = document.getElementById("contactStatus");
      if (st) {
        st.className = "form-status is-ok";
        st.textContent = AR
          ? "أعددنا الرسالة في برنامج البريد لديك."
          : "The message is ready in your mail app.";
      }
    });
  }
})();

/* hero sequence: cross-fade the photographs when a page carries more than one */
(function () {
  var slides = [].slice.call(document.querySelectorAll(".hero__slide"));
  if (slides.length < 2) return;
  var dots = [].slice.call(document.querySelectorAll(".hero__dots i"));
  var i = 0, reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function step() {
    slides[i].classList.remove("is-on");
    if (dots[i]) dots[i].classList.remove("is-on");
    i = (i + 1) % slides.length;
    slides[i].classList.add("is-on");
    if (dots[i]) dots[i].classList.add("is-on");
  }
  if (!reduce) window.setInterval(step, 5200);
})();

/* keep the current page's chip visible in the mobile section row (no page scroll) */
(function () {
  var row = document.querySelector(".mnav__list");
  if (!row) return;
  var cur = row.querySelector('a[aria-current="page"]');
  if (!cur) return;
  var move = function () {
    var r = cur.getBoundingClientRect(), lr = row.getBoundingClientRect();
    var delta = (r.left - lr.left) - (lr.width - r.width) / 2;
    if (Math.abs(delta) > 2) { row.scrollLeft += delta; }
  };
  if (document.readyState === "complete") { move(); } else { window.addEventListener("load", move); }
})();
