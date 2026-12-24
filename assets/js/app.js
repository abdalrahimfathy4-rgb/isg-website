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

  /* -------------------------------------------------- form validation */
  /* One switch for the delivery channel. Empty today: the site is static, so
     the form hands the message to the visitor's mail app. Set FORM_ENDPOINT to
     a POST endpoint (serverless function or forms service) and every form posts
     JSON there instead - no other file changes. Endpoint and credentials stay
     server-side; nothing secret belongs in this file. */
  var FORM_ENDPOINT = "";
  var FORM_COOLDOWN_MS = 30000;     // one submission per half minute per browser

  var MSG = {
    required: AR ? "هذا الحقل مطلوب." : "This field is required.",
    email: AR ? "أدخل بريدًا إلكترونيًا صحيحًا." : "Enter a valid email address.",
    phone: AR ? "أدخل رقم هاتف صحيحًا." : "Enter a valid phone number.",
    short: AR ? "الرجاء كتابة تفاصيل أوضح." : "Please add a little more detail.",
    long: AR ? "النص أطول من الحد المسموح." : "This text is longer than allowed.",
    fix: AR ? "راجع الحقول المعلَّمة بالأحمر." : "Check the fields marked in red.",
    sending: AR ? "جارٍ الإرسال…" : "Sending…",
    sent: AR ? "تم إرسال طلبك. سنعود إليك في أقرب وقت." : "Your request was sent. We will get back to you shortly.",
    failed: AR ? "تعذّر الإرسال. حاول مرة أخرى، أو راسلنا على Info@isg-egy.com." : "Sending failed. Try again, or email Info@isg-egy.com.",
    mailed: AR ? "أعددنا الرسالة في برنامج البريد لديك. وإذا لم يُفتح، أرسل إلى Info@isg-egy.com أو اتصل على 010 2600 7171." : "The message is ready in your mail app. If it did not open, email Info@isg-egy.com or call 010 2600 7171.",
    slow: AR ? "انتظر قليلًا قبل إرسال طلب آخر." : "Please wait a moment before sending again."
  };

  function fieldBox(el) { return el.closest ? el.closest(".field") : el.parentNode; }

  function clearError(el) {
    var box = fieldBox(el);
    if (box) box.classList.remove("is-invalid");
    el.removeAttribute("aria-invalid");
    var err = document.getElementById(el.id + "-err");
    if (err) err.textContent = "";
  }

  function setError(el, msg) {
    var box = fieldBox(el);
    if (box) box.classList.add("is-invalid");
    el.setAttribute("aria-invalid", "true");
    var err = document.getElementById(el.id + "-err");
    if (err) err.textContent = msg;
  }

  function checkField(el, rule) {
    var v = (el.value || "").trim();
    clearError(el);
    if (!v) return rule.required ? MSG.required : "";
    if (rule.min && v.length < rule.min) return rule.min === 10 ? MSG.short : MSG.required;
    if (rule.max && v.length > rule.max) return MSG.long;
    if (rule.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return MSG.email;
    if (rule.phone && !/^[+()\-\s0-9]{6,20}$/.test(v)) return MSG.phone;
    return "";
  }

  function setStatus(id, kind, text) {
    var el = document.getElementById(id);
    if (!el) return;
    el.className = "form-status" + (kind ? " is-" + kind : "");
    el.textContent = text || "";
    el.setAttribute("role", kind === "err" ? "alert" : "status");
    el.setAttribute("aria-live", kind === "err" ? "assertive" : "polite");
  }

  function wireForm(form, opts) {
    var started = Date.now();
    var btn = form.querySelector('button[type="submit"]');
    var btnLabel = btn ? btn.textContent : "";

    opts.fields.forEach(function (rule) {
      var el = document.getElementById(rule.id);
      if (!el) return;
      el.addEventListener("blur", function () {
        var msg = checkField(el, rule);
        if (msg) setError(el, msg);
      });
      el.addEventListener("input", function () {
        if (fieldBox(el) && fieldBox(el).classList.contains("is-invalid")) {
          var msg = checkField(el, rule);
          if (msg) setError(el, msg);
        }
      });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      setStatus(opts.status, "", "");

      var bad = [];
      opts.fields.forEach(function (rule) {
        var el = document.getElementById(rule.id);
        if (!el) return;
        var msg = checkField(el, rule);
        if (msg) { setError(el, msg); bad.push(el); }
      });
      if (bad.length) {
        bad[0].focus();
        setStatus(opts.status, "err", MSG.fix);
        return;
      }

      // spam checks run only on a valid submission, so a fast typist still gets
      // real validation messages: honeypot filled, or sent impossibly fast.
      var pot = form.querySelector('input[name="website"]');
      if ((pot && pot.value) || Date.now() - started < 1500) {
        setStatus(opts.status, "ok", MSG.sent);
        return;
      }
      var last = 0;
      try { last = parseInt(localStorage.getItem("isg-form-last") || "0", 10) || 0; } catch (err) {}
      if (Date.now() - last < FORM_COOLDOWN_MS) { setStatus(opts.status, "err", MSG.slow); return; }

      var name = val(opts.fields[0].id);
      var lines = opts.lines();
      var payload = { page: location.pathname, submitted_at: new Date().toISOString(), lines: lines };
      opts.fields.forEach(function (rule) {
        var el = document.getElementById(rule.id);
        if (el) payload[rule.id] = (el.value || "").trim();
      });
      if (plan) payload.plan = plan;

      if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = MSG.sending; }
      setStatus(opts.status, "busy", MSG.sending);

      function done(ok) {
        if (btn) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = btnLabel; }
        try { localStorage.setItem("isg-form-last", String(Date.now())); } catch (err) {}
        setStatus(opts.status, ok ? "ok" : "err", ok ? MSG.sent : MSG.failed);
      }

      if (!FORM_ENDPOINT) {
        window.location.href = mailto(opts.subject(name), lines);
        if (btn) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = btnLabel; }
        setStatus(opts.status, "ok", MSG.mailed);
        try { localStorage.setItem("isg-form-last", String(Date.now())); } catch (err) {}
        return;
      }

      fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        done(true);
      }).catch(function () { done(false); });
    });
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
    wireForm(quoteForm, {
      status: "quoteStatus",
      subject: function (name) { return (AR ? "طلب عرض سعر — " : "Quote request — ") + name; },
      fields: [
        { id: "q-name", required: true, min: 2, max: 80 },
        { id: "q-org", max: 120 },
        { id: "q-phone", phone: true },
        { id: "q-email", email: true },
        { id: "q-city", max: 80 },
        { id: "q-area", max: 20 },
        { id: "q-notes", max: 2000 }
      ],
      lines: function () {
        var name = val("q-name");
        var out = [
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
        if (plan) { out.push(""); out = out.concat(planLines(plan)); }
        return out;
      }
    });
  }

  var contactForm = document.getElementById("contactForm");
  if (contactForm) {
    wireForm(contactForm, {
      status: "contactStatus",
      subject: function (name) { return (AR ? "رسالة من الموقع — " : "Website message — ") + name; },
      fields: [
        { id: "c-name", required: true, min: 2, max: 80 },
        { id: "c-email", email: true },
        { id: "c-body", required: true, min: 10, max: 2000 }
      ],
      lines: function () {
        return [
          AR ? "رسالة من الموقع" : "Message from the website",
          "",
          (AR ? "الاسم: " : "Name: ") + val("c-name"),
          (AR ? "البريد: " : "Email: ") + val("c-email"),
          "",
          val("c-body")
        ];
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
