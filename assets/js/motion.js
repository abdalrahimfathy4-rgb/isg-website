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
    ".timeline li", ".cta-band", ".panel", ".canvas-wrap"
  ].join(",");

  function reveal(targets) {
    targets.forEach(function (el) { el.classList.add("is-in"); });
  }

  var targets = Array.prototype.slice.call(document.querySelectorAll(SELECTOR));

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
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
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
