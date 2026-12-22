/**
 * Consultation prompt.
 *
 * Blog articles (JA / EN / ZH) get a centered modal. The modal is created only
 * after a qualifying gesture, so it is absent from the initial HTML: the
 * article stays crawlable and nothing shifts when the page loads.
 *
 * It opens after the reader scrolls about halfway through the article, or when
 * a fine pointer leaves through the top of the desktop viewport, whichever
 * comes first. It does not open on load. A session shows it at most once
 * (sessionStorage). Closing it also hides it for 7 days, and a CTA click hides
 * it for 30 days (localStorage).
 *
 * Other pages keep the compact corner card: 50% page scroll or 30 seconds.
 */
(function () {
  var DWELL_MS = 30000;
  var DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
  var CTA_MS = 30 * 24 * 60 * 60 * 1000;
  var STORAGE_KEY = "protechConsultCooldown";
  var SESSION_KEY = "protechConsultShown";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function pathName() {
    var path = window.location.pathname || "/";
    if (path.length > 1 && path.charAt(path.length - 1) === "/") path = path.slice(0, -1);
    path = path.replace(/\/index\.html$/, "").replace(/\.html$/, "");
    return path || "/";
  }

  function isExcluded() {
    var path = pathName();
    if (path === "/" || path === "/index") return true;
    var blocked = ["/contact", "/en/contact", "/cn/contact", "/admin", "/blog-post"];
    for (var i = 0; i < blocked.length; i++) {
      if (path === blocked[i] || path.indexOf(blocked[i] + "/") === 0) return true;
    }
    return false;
  }

  function isBlogArticle() {
    return /^(?:\/(?:en|cn))?\/blog\/[^/]+$/.test(pathName());
  }

  function cooldownActive() {
    try {
      return parseInt(window.localStorage.getItem(STORAGE_KEY) || "0", 10) > Date.now();
    } catch (err) {
      return false;
    }
  }

  function remember(ms) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now() + ms));
    } catch (err) {}
  }

  function sessionSeen() {
    try {
      return window.sessionStorage.getItem(SESSION_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function markSession() {
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch (err) {}
  }

  function language() {
    var lang = (document.documentElement.getAttribute("lang") || "").toLowerCase();
    var path = pathName();
    if (lang.indexOf("en") === 0 || path === "/en" || path.indexOf("/en/") === 0) return "en";
    if (lang === "zh-tw" || lang === "zh-hant" || path.indexOf("/zh-tw") !== -1) return "zh-Hant";
    if (lang.indexOf("zh") === 0 || path === "/cn" || path.indexOf("/cn/") === 0) return "zh-Hans";
    return "ja";
  }

  function copyFor(lang) {
    if (lang === "en") {
      return { label: "Consultation", text: "Ask about Xiaohongshu, Dianping, and inbound marketing for Japanese businesses.", cta: "Free Consultation", close: "Close", href: "/en/contact" };
    }
    if (lang === "zh-Hans") {
      return { label: "咨询", text: "欢迎咨询面向日本企业的小红书、大众点评与入境营销。", cta: "免费咨询", close: "关闭", href: "/cn/contact" };
    }
    if (lang === "zh-Hant") {
      return { label: "諮詢", text: "歡迎諮詢面向日本企業的小紅書、大眾點評與入境行銷。", cta: "免費諮詢", close: "關閉", href: "/cn/contact" };
    }
    return { label: "ご相談", text: "小紅書・大衆点評など、中国SNSとインバウンド集客のご相談を受け付けています。", cta: "無料相談する", close: "閉じる", href: "/contact" };
  }

  function scrollY() {
    var doc = document.documentElement;
    return window.scrollY || doc.scrollTop || document.body.scrollTop || 0;
  }

  function readDepth() {
    var article = document.querySelector("article");
    var y = scrollY();
    if (article && article.offsetHeight > 0) {
      var top = article.getBoundingClientRect().top + y;
      return ((y + window.innerHeight) - top) / article.offsetHeight;
    }
    var doc = document.documentElement;
    var max = Math.max(doc.scrollHeight, document.body.scrollHeight) - window.innerHeight;
    if (max <= 8) return 0;
    return y / max;
  }

  function allowsExitIntent() {
    if (window.innerWidth < 768) return false;
    return !window.matchMedia("(pointer: coarse)").matches;
  }

  function injectStyle(id, css) {
    if (document.getElementById(id)) return;
    var style = document.createElement("style");
    style.id = id;
    style.textContent = css;
    document.head.appendChild(style);
  }

  function injectCardStyles() {
    injectStyle("protech-consult-style", [
      "#protech-consult{position:fixed;z-index:70;right:16px;bottom:16px;width:min(340px,calc(100vw - 32px));pointer-events:none;font-family:\"Noto Sans JP\",\"Noto Sans SC\",\"Noto Sans TC\",sans-serif;opacity:0;transform:translateY(8px);transition:opacity .28s ease,transform .28s ease;}",
      "#protech-consult.is-in{opacity:1;transform:none;}",
      "#protech-consult.is-out{opacity:0;transform:translateY(8px);}",
      "#protech-consult .protech-consult__card{pointer-events:auto;background:#fff;color:#001A33;border:1px solid rgba(0,26,51,.08);border-radius:16px;box-shadow:0 12px 32px rgba(0,26,51,.16);padding:16px 16px 14px;}",
      "#protech-consult .protech-consult__label{margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#B4495A;}",
      "#protech-consult .protech-consult__text{margin:0 0 12px;font-size:13px;line-height:1.6;color:#334155;}",
      "#protech-consult .protech-consult__actions{display:flex;align-items:center;gap:8px;}",
      "#protech-consult .protech-consult__cta{display:inline-flex;align-items:center;justify-content:center;flex:1;background:#B4495A;color:#fff;text-decoration:none;border-radius:999px;padding:10px 14px;font-size:12px;font-weight:700;letter-spacing:.04em;}",
      "#protech-consult .protech-consult__cta:hover{opacity:.88;}",
      "#protech-consult .protech-consult__close{display:inline-flex;align-items:center;gap:4px;background:transparent;border:0;color:#475569;font-size:12px;font-weight:700;cursor:pointer;padding:8px;}",
      "@media (max-width:640px){#protech-consult{left:8px;right:8px;bottom:8px;width:auto;max-height:72px;}#protech-consult .protech-consult__card{display:flex;flex-wrap:nowrap;align-items:center;gap:8px;max-height:72px;overflow:hidden;box-sizing:border-box;padding:8px 10px;border-radius:14px;}#protech-consult .protech-consult__label{display:none;}#protech-consult .protech-consult__text{flex:1 1 auto;margin:0;font-size:12px;line-height:1.3;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;}#protech-consult .protech-consult__actions{flex:0 0 auto;}#protech-consult .protech-consult__cta{padding:6px 8px;}}",
      "@media (prefers-reduced-motion:reduce){#protech-consult{transition:none;transform:none;}}"
    ].join(""));
  }

  function injectModalStyles() {
    injectStyle("protech-consult-modal-style", [
      "#protech-consult.is-modal{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:24px 16px;font-family:\"Noto Sans JP\",\"Noto Sans SC\",\"Noto Sans TC\",sans-serif;}",
      "#protech-consult.is-modal .protech-consult__backdrop{position:absolute;inset:0;background:rgba(0,26,51,.72);opacity:0;transition:opacity .28s ease;}",
      "#protech-consult.is-modal.is-in .protech-consult__backdrop{opacity:1;}",
      "#protech-consult.is-modal.is-out .protech-consult__backdrop{opacity:0;}",
      "#protech-consult.is-modal .protech-consult__dialog{position:relative;z-index:1;width:min(600px,100%);max-height:calc(100vh - 48px);max-height:min(640px,calc(100dvh - 48px));overflow:auto;box-sizing:border-box;background:#fff;color:#001A33;border-radius:24px;box-shadow:0 28px 70px rgba(0,26,51,.32);padding:40px 40px 36px;opacity:0;transform:translateY(16px);transition:opacity .28s ease,transform .28s ease;scrollbar-color:#B4495A transparent;}",
      "#protech-consult.is-modal.is-in .protech-consult__dialog{opacity:1;transform:none;}",
      "#protech-consult.is-modal.is-out .protech-consult__dialog{opacity:0;transform:translateY(16px);}",
      "#protech-consult.is-modal .protech-consult__head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin:0 0 12px;}",
      "#protech-consult.is-modal .protech-consult__title{margin:0;font-size:40px;line-height:1.2;font-weight:700;color:#001A33;text-wrap:balance;}",
      "#protech-consult.is-modal .protech-consult__text{margin:0 0 28px;max-width:38em;font-size:20px;line-height:1.7;color:#16324d;text-wrap:pretty;}",
      "#protech-consult.is-modal .protech-consult__text::selection,#protech-consult.is-modal .protech-consult__title::selection{background:#F6D5DB;color:#001A33;}",
      "#protech-consult.is-modal .protech-consult__cta{display:flex;align-items:center;justify-content:center;width:100%;min-height:56px;box-sizing:border-box;background:#B4495A;color:#fff;text-decoration:none;border-radius:999px;padding:16px 24px;font-size:18px;font-weight:700;letter-spacing:.04em;}",
      "#protech-consult.is-modal .protech-consult__cta:hover{background:#9a3d4c;}",
      "#protech-consult.is-modal .protech-consult__cta:focus-visible,#protech-consult.is-modal .protech-consult__close:focus-visible,#protech-consult.is-modal .protech-consult__dialog:focus-visible{outline:3px solid #001A33;outline-offset:3px;}",
      "#protech-consult.is-modal .protech-consult__close{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:48px;min-height:48px;margin:-8px -8px 0 0;padding:0 16px 0 12px;border-radius:999px;border:2px solid #001A33;background:#fff;color:#001A33;font-family:inherit;font-size:15px;font-weight:700;line-height:1;cursor:pointer;}",
      "#protech-consult.is-modal .protech-consult__close svg{display:block;flex:0 0 auto;}",
      "#protech-consult.is-modal .protech-consult__close:hover{background:#001A33;color:#fff;}",
      "@media (max-width:640px){#protech-consult.is-modal{padding:16px;}#protech-consult.is-modal .protech-consult__dialog{padding:24px 22px 22px;border-radius:20px;}#protech-consult.is-modal .protech-consult__title{font-size:28px;}#protech-consult.is-modal .protech-consult__text{font-size:17px;margin-bottom:22px;}#protech-consult.is-modal .protech-consult__cta{min-height:52px;font-size:16px;}#protech-consult.is-modal .protech-consult__close{min-width:52px;min-height:52px;padding:0 16px 0 14px;font-size:16px;}}",
      "@media (prefers-reduced-motion:reduce){#protech-consult.is-modal .protech-consult__backdrop,#protech-consult.is-modal .protech-consult__dialog{transition:none;transform:none;}}"
    ].join(""));
  }

  function closeIcon() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M6 6l12 12M18 6L6 18");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2.2");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    return svg;
  }

  function focusElement(node) {
    if (!node || typeof node.focus !== "function") return;
    try {
      node.focus({ preventScroll: true });
    } catch (err) {
      try { node.focus(); } catch (err2) {}
    }
  }

  function removeAfter(root) {
    var remove = function () {
      if (root.parentNode) root.parentNode.removeChild(root);
    };
    if (reduce) {
      remove();
      return;
    }
    var start = performance.now();
    var done = false;
    var finish = function () {
      if (done) return;
      done = true;
      remove();
    };
    root.addEventListener("transitionend", finish);
    var watch = function (now) {
      if (done) return;
      if (now - start >= 420) {
        finish();
        return;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }

  function dismissCard(root, ms) {
    remember(ms);
    root.classList.remove("is-in");
    root.classList.add("is-out");
    var remove = function () {
      if (root.parentNode) root.parentNode.removeChild(root);
    };
    if (reduce) { remove(); return; }
    root.addEventListener("transitionend", remove, { once: true });
    window.setTimeout(remove, 360);
  }

  function showCard(copy) {
    if (document.getElementById("protech-consult")) return;
    injectCardStyles();
    var root = document.createElement("aside");
    root.id = "protech-consult";
    root.setAttribute("role", "complementary");
    root.setAttribute("aria-label", copy.cta);
    var card = document.createElement("div");
    card.className = "protech-consult__card";
    var label = document.createElement("p");
    label.className = "protech-consult__label";
    label.textContent = copy.label;
    var text = document.createElement("p");
    text.className = "protech-consult__text";
    text.textContent = copy.text;
    var actions = document.createElement("div");
    actions.className = "protech-consult__actions";
    var cta = document.createElement("a");
    cta.className = "protech-consult__cta";
    cta.href = copy.href;
    cta.textContent = copy.cta;
    cta.addEventListener("click", function () { remember(CTA_MS); });
    var close = document.createElement("button");
    close.type = "button";
    close.className = "protech-consult__close";
    close.setAttribute("aria-label", copy.close);
    close.appendChild(document.createTextNode("×"));
    var closeWord = document.createElement("span");
    closeWord.textContent = copy.close;
    close.appendChild(closeWord);
    close.addEventListener("click", function () { dismissCard(root, DISMISS_MS); });
    actions.appendChild(cta);
    actions.appendChild(close);
    card.appendChild(label);
    card.appendChild(text);
    card.appendChild(actions);
    root.appendChild(card);
    document.body.appendChild(root);
    if (reduce) root.classList.add("is-in");
    else requestAnimationFrame(function () { root.classList.add("is-in"); });
  }

  function showModal(copy) {
    if (document.getElementById("protech-consult")) return;
    markSession();
    injectModalStyles();
    var previous = document.activeElement;
    var root = document.createElement("div");
    root.id = "protech-consult";
    root.className = "protech-consult is-modal";

    var backdrop = document.createElement("div");
    backdrop.className = "protech-consult__backdrop";

    var dialog = document.createElement("div");
    dialog.className = "protech-consult__dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "protech-consult-title");
    dialog.setAttribute("aria-describedby", "protech-consult-text");
    dialog.tabIndex = -1;

    var head = document.createElement("div");
    head.className = "protech-consult__head";
    var title = document.createElement("p");
    title.id = "protech-consult-title";
    title.className = "protech-consult__title";
    title.textContent = copy.label;
    var close = document.createElement("button");
    close.type = "button";
    close.className = "protech-consult__close";
    close.appendChild(closeIcon());
    var closeWord = document.createElement("span");
    closeWord.className = "protech-consult__close-word";
    closeWord.textContent = copy.close;
    close.appendChild(closeWord);

    var text = document.createElement("p");
    text.id = "protech-consult-text";
    text.className = "protech-consult__text";
    text.textContent = copy.text;

    var cta = document.createElement("a");
    cta.className = "protech-consult__cta";
    cta.href = copy.href;
    cta.textContent = copy.cta;
    cta.addEventListener("click", function () { remember(CTA_MS); });

    head.appendChild(title);
    head.appendChild(close);
    dialog.appendChild(head);
    dialog.appendChild(text);
    dialog.appendChild(cta);
    root.appendChild(backdrop);
    root.appendChild(dialog);

    var inerted = [];
    function setInert(on) {
      if (on) {
        Array.prototype.forEach.call(document.body.children, function (child) {
          if (child === root || child.hasAttribute("inert")) return;
          child.setAttribute("inert", "");
          inerted.push(child);
        });
        return;
      }
      inerted.forEach(function (child) { child.removeAttribute("inert"); });
      inerted = [];
    }

    function focusables() {
      return [close, cta].filter(function (node) {
        return node && !node.disabled;
      });
    }

    function onKey(event) {
      if (root.getAttribute("data-closing") === "1") return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        dismiss(DISMISS_MS);
        return;
      }
      if (event.key !== "Tab") {
        var scrolling = [" ", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "Home", "End"];
        if (scrolling.indexOf(event.key) !== -1 && dialog.scrollHeight <= dialog.clientHeight + 1) {
          event.preventDefault();
        }
        return;
      }
      var nodes = focusables();
      if (!nodes.length) {
        event.preventDefault();
        return;
      }
      var first = nodes[0];
      var last = nodes[nodes.length - 1];
      var active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === dialog || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function blockScroll(event) {
      if (dialog.contains(event.target) && dialog.scrollHeight > dialog.clientHeight + 1) return;
      event.preventDefault();
    }

    function dismiss(ms) {
      if (root.getAttribute("data-closing") === "1") return;
      root.setAttribute("data-closing", "1");
      remember(ms);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("wheel", blockScroll, { capture: true });
      document.removeEventListener("touchmove", blockScroll, { capture: true });
      setInert(false);
      root.classList.remove("is-in");
      root.classList.add("is-out");
      focusElement(previous);
      removeAfter(root);
    }

    close.addEventListener("click", function () { dismiss(DISMISS_MS); });
    backdrop.addEventListener("click", function () { dismiss(DISMISS_MS); });
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("wheel", blockScroll, { capture: true, passive: false });
    document.addEventListener("touchmove", blockScroll, { capture: true, passive: false });

    document.body.appendChild(root);
    setInert(true);
    if (reduce) {
      root.classList.add("is-in");
      focusElement(dialog);
    } else {
      requestAnimationFrame(function () {
        root.classList.add("is-in");
        focusElement(dialog);
      });
    }
  }

  function startCard(copy) {
    var shown = false;
    function fire() {
      if (shown || cooldownActive()) return;
      shown = true;
      showCard(copy);
    }
    window.setTimeout(fire, DWELL_MS);
    window.addEventListener("scroll", function onScroll() {
      var doc = document.documentElement;
      var max = Math.max(doc.scrollHeight, document.body.scrollHeight) - window.innerHeight;
      var y = scrollY();
      if (max > 8 && y / max >= 0.5) {
        window.removeEventListener("scroll", onScroll);
        fire();
      }
    }, { passive: true });
  }

  function startArticle(copy) {
    var shown = false;
    var lastY = scrollY();
    function fire() {
      if (shown || cooldownActive() || sessionSeen()) return;
      shown = true;
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mouseout", onLeave);
      showModal(copy);
    }
    function onScroll() {
      var y = scrollY();
      var moved = Math.abs(y - lastY) > 2;
      lastY = y;
      if (!moved) return;
      if (readDepth() >= 0.5) fire();
    }
    function onLeave(event) {
      if (!allowsExitIntent()) return;
      if (event.relatedTarget || event.toElement) return;
      if (event.clientY > 0) return;
      fire();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mouseout", onLeave);
  }

  function start() {
    if (isExcluded() || cooldownActive()) return;
    var copy = copyFor(language());
    if (isBlogArticle()) {
      if (sessionSeen()) return;
      startArticle(copy);
      return;
    }
    startCard(copy);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
