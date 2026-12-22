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

  var quoteForm = document.getElementById("quoteForm");
  if (quoteForm) {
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
