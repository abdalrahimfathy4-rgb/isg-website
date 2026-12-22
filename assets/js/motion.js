/* ISG site — motion layer.
   Progressive enhancement: if this file does not run, every element stays
   visible and static. Nothing here blocks first paint or shifts layout. */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;

  /* ---------------------------------------------------- scroll reveals */
  var SELECTOR = [
    ".section-head", ".card", ".step", ".pcard", ".person", ".article", ".quote",
    ".split__media", ".split__body", ".gallery figure", ".stats__item", ".logos img",
    ".timeline li", ".cta-band", ".panel", ".canvas-wrap",
    ".case", ".case__media", ".erow", ".pset", ".partner", ".chapter",
    ".evolve-section", ".pair__fig", ".article-body img"
  ].join(",");

  function reveal(targets) {
    targets.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* The planner is a working tool, not marketing content: never fade its
     panels in, and never gate them behind a scroll threshold. */
  var targets = Array.prototype.slice.call(document.querySelectorAll(SELECTOR))
    .filter(function (el) { return !el.closest(".planner"); });

  if (reduce || !("IntersectionObserver" in window)) {
    reveal(targets);
  } else {
    root.classList.add("anim");
    targets.forEach(function (el) { el.classList.add("reveal"); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0 });
    targets.forEach(function (el) { io.observe(el); });
  }

  /* --------------------------------------------------------- counters */
  var counters = Array.prototype.slice.call(document.querySelectorAll("[data-count]"));
  function settle(el) { el.textContent = el.getAttribute("data-count"); }

  if (!counters.length) {
    /* nothing to count */
  } else if (reduce || !("requestAnimationFrame" in window)) {
    counters.forEach(settle);
  } else {
    var runCounter = function (el) {
      var target = parseInt(el.getAttribute("data-count"), 10);
      if (isNaN(target)) { return; }
      var start = target > 500 ? target - 40 : 0;   /* years count from just below */
      var dur = 900;
      var t0 = 0;
      var from = start;
      var step = function (ts) {
        if (!t0) { t0 = ts; }
        var p = Math.min(1, (ts - t0) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(from + (target - from) * eased);
        if (p < 1) { requestAnimationFrame(step); } else { settle(el); }
      };
      requestAnimationFrame(step);
    };
    if ("IntersectionObserver" in window) {
      var cio = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { runCounter(entry.target); cio.unobserve(entry.target); }
        });
      }, { threshold: 0.4 });
      counters.forEach(function (el) { cio.observe(el); });
    } else {
      counters.forEach(runCounter);
    }
  }

  /* --------------------------------------------- header condense on scroll */
  var header = document.querySelector(".site-header");
  if (header) {
    header.classList.toggle("is-solid", window.scrollY > 60);
    var ticking = false;
    var onScroll = function () {
      if (ticking) { return; }
      ticking = true;
      requestAnimationFrame(function () {
        header.classList.toggle("is-condensed", window.scrollY > 12);
        header.classList.toggle("is-solid", window.scrollY > 60);
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ------------------------------------------------ theme (light default) */
  var toggle = document.querySelector(".theme-toggle");
  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }
  function paintToggle() {
    if (!toggle) { return; }
    toggle.setAttribute("aria-pressed", currentTheme() === "dark" ? "true" : "false");
  }
  if (toggle) {
    paintToggle();
    toggle.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      if (next === "dark") { root.setAttribute("data-theme", "dark"); }
      else { root.removeAttribute("data-theme"); }
      try { localStorage.setItem("isg-theme", next); } catch (e) {}
      paintToggle();
      document.dispatchEvent(new CustomEvent("isg:theme", { detail: next }));
    });
  }
  /* follow the system only while the visitor has made no choice */
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var saved = null;
    try { saved = localStorage.getItem("isg-theme"); } catch (e) {}
    if (!saved) {
      var apply = function (e) {
        if (e.matches) { root.setAttribute("data-theme", "dark"); }
        else { root.removeAttribute("data-theme"); }
        paintToggle();
        document.dispatchEvent(new CustomEvent("isg:theme", { detail: currentTheme() }));
      };
      if (mq.addEventListener) { mq.addEventListener("change", apply); }
      else if (mq.addListener) { mq.addListener(apply); }
    }
  }

  /* ------------------------------------------------------ scroll progress */
  var bar = document.querySelector(".scroll-progress span");
  if (bar) {
    var ticking2 = false;
    var updateBar = function () {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var pct = max > 0 ? (window.scrollY / max) * 100 : 0;
      bar.style.width = Math.max(0, Math.min(100, pct)) + "%";
      ticking2 = false;
    };
    window.addEventListener("scroll", function () {
      if (!ticking2) { ticking2 = true; requestAnimationFrame(updateBar); }
    }, { passive: true });
    updateBar();
  }

  /* ------------------------------------------- quiet page-enter transition */
  if (!reduce) {
    root.classList.add("page-in");
    window.setTimeout(function () { root.classList.add("page-in-done"); }, 520);
  }
})();

/* ==========================================================================
   v5 motion: scroll-driven plan-to-reality, pointer depth, live preference.
   Additive and optional: nothing here is required to read the page.
   ========================================================================== */
(function () {
  "use strict";
  var mqReduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduce = mqReduce && mqReduce.matches;
  var fine = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)").matches : false;
  var narrow = window.matchMedia ? window.matchMedia("(max-width: 900px)").matches : false;

  /* ---- the drawing becomes the room, driven by scroll position --------- */
  var sections = [].slice.call(document.querySelectorAll("[data-evolve]"));
  if (sections.length && !reduce && !narrow) {
    var frame = null;
    var update = function () {
      var vh = window.innerHeight;
      sections.forEach(function (sec) {
        var stage = sec.querySelector(".evolve__stage");
        if (!stage) { return; }
        var box = sec.getBoundingClientRect();
        var runway = box.height - stage.offsetHeight;
        var p = runway > 0 ? (-box.top + vh * 0.12) / runway : 0;
        p = Math.max(0, Math.min(1, p));
        /* hold the drawing, then swap, then hold the room */
        var q = Math.max(0, Math.min(1, (p - 0.28) / 0.42));
        var eased = q * q * (3 - 2 * q);
        var plan = sec.querySelector(".evolve__frame--plan");
        var photo = sec.querySelector(".evolve__frame--photo");
        var capPlan = sec.querySelector(".evolve__cap--plan");
        var capPhoto = sec.querySelector(".evolve__cap--photo");
        if (plan) { plan.style.opacity = String(1 - eased); }
        if (photo) { photo.style.opacity = String(eased); photo.style.transform = "scale(" + (1.05 - 0.05 * eased) + ")"; }
        if (capPlan) { capPlan.style.opacity = String(1 - eased); }
        if (capPhoto) { capPhoto.style.opacity = String(eased); }
      });
      frame = null;
    };
    var onScroll = function () { if (!frame) { frame = requestAnimationFrame(update); } };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }

  /* ---- pointer depth on cards (desktop pointers only) ------------------ */
  if (fine && !reduce) {
    [].slice.call(document.querySelectorAll(".pcard, .pset, .case")).forEach(function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var dx = (e.clientX - r.left) / r.width - 0.5;
        var dy = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = "perspective(900px) rotateX(" + (-dy * 3.2).toFixed(2) + "deg) rotateY(" + (dx * 3.2).toFixed(2) + "deg) translateY(-2px)";
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; });
    });
  }

  /* ---- follow a change of the OS setting without a reload -------------- */
  if (mqReduce && mqReduce.addEventListener) {
    mqReduce.addEventListener("change", function (e) {
      if (e.matches) {
        document.documentElement.classList.remove("anim");
        document.querySelectorAll(".evolve__frame--photo").forEach(function (f) { f.style.opacity = ""; f.style.transform = ""; });
        document.querySelectorAll(".evolve__frame--plan").forEach(function (f) { f.style.opacity = ""; });
      }
    });
  }
})();
