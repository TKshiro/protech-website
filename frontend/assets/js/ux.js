!function(){var t,e,n=matchMedia("(hover:hover) and (pointer:fine)").matches,a=matchMedia("(prefers-reduced-motion: reduce)").matches,r=function(t,e){return(e||document).querySelector(t)},i=function(t,e){return[].slice.call((e||document).querySelectorAll(t))};function o(t){t&&!a&&(t.classList.remove("ux-shake"),t.offsetWidth,t.classList.add("ux-shake"))}function s(){t&&(t.hidden=!0),e&&e.setAttribute("aria-expanded","false"),e=null}function c(n){(t=t||document.body.appendChild(document.createElement("div"))).id="ux-tip",t.setAttribute("role","tooltip"),e=n,t.textContent=n.getAttribute("data-tip"),t.hidden=!1,n.setAttribute("aria-expanded","true");var a=n.getBoundingClientRect();t.style.left=Math.max(8,Math.min(a.left,innerWidth-260))+"px",t.style.top=a.bottom+8+"px"}if(document.addEventListener("click",function(t){var n=t.target.closest&&t.target.closest(".glossary-tip");if(!n)return s();t.preventDefault(),e===n?s():c(n)}),document.addEventListener("focusin",function(t){var e=t.target.closest&&t.target.closest(".glossary-tip");e&&c(e)}),i(".faq-chevron").forEach(function(t){if(!t.nextElementSibling||!t.nextElementSibling.classList.contains("faq-mark")){var e=document.createElement("span");e.className="faq-mark",e.setAttribute("aria-hidden","true"),t.after(e),t.setAttribute("aria-hidden","true")}}),n&&!a){var d=r("main .btn-coral");d&&(d.addEventListener("pointermove",function(t){var e=d.getBoundingClientRect(),n=Math.max(-4,Math.min(4,(t.clientX-e.left-e.width/2)/10)),a=Math.max(-4,Math.min(4,(t.clientY-e.top-e.height/2)/10));d.style.translate=n.toFixed(1)+"px "+a.toFixed(1)+"px"}),d.addEventListener("pointerleave",function(){d.style.translate=""})),document.addEventListener("pointermove",function(t){var e=t.target.closest&&t.target.closest(".ux-spot");if(e){var n=e.getBoundingClientRect();e.style.setProperty("--sx",t.clientX-n.left+"px"),e.style.setProperty("--sy",t.clientY-n.top+"px")}},{passive:!0})}function u(t){return i("a,button,input,select,textarea",t).filter(function(t){return!t.disabled&&t.offsetParent})}function l(){var t=document.getElementById("mobile-menu");if(t&&!t.classList.contains("translate-x-full"))return t;var e=document.getElementById("tag-drawer");return e&&e.classList.contains("is-open")?e:null}i(".blog-card,.service-card,.strength-card,.case-card,.pricing-card,.glass-card,#blog-container>a").forEach(function(t){t.classList.add("ux-spot")}),["category-tabs","filter-controls"].forEach(function(t){var e=document.getElementById(t);if(e){var n=function(){!function(t){if(t){var e=r(".tab-indicator",t);e||((e=document.createElement("span")).className="tab-indicator",e.setAttribute("aria-hidden","true"),t.appendChild(e));var n=r('[aria-selected="true"],.is-active,.filter-btn.active',t);n&&(e.style.width=n.offsetWidth+"px",e.style.transform="translateX("+n.offsetLeft+"px)")}}(e)};e.addEventListener("click",function(){requestAnimationFrame(n)}),addEventListener("resize",n),n()}});var m=document.getElementById("menu-btn");m&&m.addEventListener("click",function(){setTimeout(function(){var t=u(l()||document)[0];l()&&t&&t.focus()},0)});var f=document.getElementById("tag-drawer-toggle");if(f&&f.addEventListener("click",function(){setTimeout(function(){var t=l(),e=t&&u(t)[0];e&&e.focus()},30)}),document.addEventListener("keydown",function(t){if("Escape"===t.key)return s(),void(f&&document.getElementById("tag-drawer")&&document.getElementById("tag-drawer").classList.contains("is-open")&&(f.click(),f.focus()));var e="Tab"===t.key&&l();if(e){var n=u(e);if(n.length){var a=n[0],r=n[n.length-1];t.shiftKey&&document.activeElement===a?(t.preventDefault(),r.focus()):t.shiftKey||document.activeElement!==r||(t.preventDefault(),a.focus())}}}),!a&&"IntersectionObserver"in window){var v=new IntersectionObserver(function(t){t.forEach(function(t){if(t.isIntersecting){v.unobserve(t.target);var e=t.target,n=parseFloat(e.getAttribute("data-target"));if(isFinite(n)&&!e.closest("header,.hero,.hero-heading")){var a=e.getAttribute("data-suffix")||"",r=/,/.test(e.textContent),i=performance.now();!function t(o){var s=Math.min(1,(o-i)/900),c=Math.round(n*(1-Math.pow(1-s,3)));e.textContent=(r?c.toLocaleString("en-US"):c)+a,s<1&&requestAnimationFrame(t)}(i)}}})},{threshold:.45});i("[data-target]").forEach(function(t){t.closest("header,.hero,.hero-heading")||v.observe(t)})}i("[data-contact-form]").forEach(function(t){if(t.form_started_at&&!t.form_started_at.value)t.form_started_at.value=String(Date.now());function e(e,n){var a=t.querySelector('[data-error-for="'+e.id+'"]');e.setAttribute("aria-invalid",n?"true":"false"),a&&(a.hidden=!n,a.textContent=n||""),n&&o(e)}t.addEventListener("submit",function(n){n.preventDefault();var hp=t.elements&&(t.elements.website||t.elements.company_url);var started=t.form_started_at&&Number(t.form_started_at.value);var elapsed=Date.now()-(started||0);if((hp&&String(hp.value||"").trim())||!started||elapsed<2500||elapsed>864e5){var se=t.getAttribute("data-error-send"),st=r(".ux-toast")||document.body.appendChild(document.createElement("div"));st.className="ux-toast",st.setAttribute("role","status"),st.textContent=se,clearTimeout(st._t),st._t=setTimeout(function(){st.remove()},4200);return}var a=t.name.value.trim(),i=t.email.value.trim(),s=t.message.value.trim(),c=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i);if(e(t.name,a?"":t.getAttribute("data-error-name")),e(t.email,c?"":t.getAttribute("data-error-email")),e(t.message,s?"":t.getAttribute("data-error-message")),!a||!c||!s)return o(t);var d=r("#submitBtn",t),u=d.textContent;d.disabled=!0,d.textContent=t.getAttribute("data-label-sending")||u;var l="";try{l=window.protechInquiryContext&&window.protechInquiryContext().toString()||""}catch(t){}var m=r('input[name="inquiry_type"]:checked',t),f={id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),date:(new Date).toISOString(),inquiry_type:m?m.value:"その他",name:a,company:t.company.value.trim()||"",email:i,messenger:t.messenger&&t.messenger.value.trim()||"",phone:t.phone&&t.phone.value.trim()||"",budget:t.budget&&t.budget.value||"",referral_source:t.referral_source&&t.referral_source.value||"",website:t.website&&t.website.value.trim()||"",form_started_at:started,message:s+(l?"\n\n相談元情報: "+l:""),status:"未対応"};fetch("/api/contacts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(f)}).then(function(e){if(!e.ok)throw 0;if(typeof gtag==="function"){gtag("event","generate_lead",{event_category:"contact",form_location:window.location.pathname});}d.classList.add("is-success"),d.textContent=t.getAttribute("data-label-send")||u;var n=!1,a=function(){n||(n=!0,location.href=t.getAttribute("data-thanks")||"/contact/thanks")},r=setTimeout(a,2500);function i(){try{emailjs.init("Oa3PmeXJ7kwYjIls0"),emailjs.send("service_zg0cj56","template_9wqf6sc",{name:f.name,company:f.company,email:f.email,messenger:f.messenger,message:f.messenger?f.message+"\n\nWeChat / WhatsApp / LINE: "+f.messenger:f.message}).then(function(){clearTimeout(r),a()},function(){clearTimeout(r),a()})}catch(t){clearTimeout(r),a()}}if(window.emailjs)return i();var o=document.createElement("script");o.src="https://cdn.jsdelivr.net/npm/@emailjs/browser@3/dist/email.min.js",o.onload=i,o.onerror=function(){clearTimeout(r),a()},document.head.appendChild(o)}).catch(function(){var e,n;d.disabled=!1,d.classList.remove("is-success"),d.textContent=u,e=t.getAttribute("data-error-send"),(n=r(".ux-toast")||document.body.appendChild(document.createElement("div"))).className="ux-toast",n.setAttribute("role","status"),n.textContent=e,clearTimeout(n._t),n._t=setTimeout(function(){n.remove()},4200)})})})}();

/* Language switcher: every drawer and desktop header. Equivalent page, else that locale's home. */
(function () {
  var EQUIV = {
    "/": { ja: "/", en: "/en", cn: "/cn" },
    "/services": { ja: "/services", en: "/en/services", cn: "/cn/services" },
    "/company": { ja: "/company", en: "/en/company", cn: "/cn/company" },
    "/contact": { ja: "/contact", en: "/en/contact", cn: "/cn/contact" },
    "/contact/thanks": { ja: "/contact/thanks", en: "/en/contact/thanks", cn: "/cn/contact/thanks" },
    "/cases": { ja: "/cases", en: "/en/cases", cn: "/cn/cases" },
    "/cases/huadiao-zuiji-guo": { ja: "/cases/huadiao-zuiji-guo", en: "/en/cases/huadiao-zuiji-guo", cn: "/cn/cases/huadiao-zuiji-guo" },
    "/blog": { ja: "/blog", en: "/en/blog", cn: "/cn/blog" },
    "/blog/japan-autumn-spots-2026": { ja: "/blog/japan-autumn-spots-2026", en: "/en/blog/japan-autumn-spots-2026", cn: "/cn/blog/japan-autumn-spots-2026" },
    "/blog/japan-hanabi-guide-2026": { ja: "/blog/japan-hanabi-guide-2026", en: "/en/blog/japan-hanabi-guide-2026", cn: "/cn/blog/japan-hanabi-guide-2026" },
    "/blog/japan-summer-spots-2026": { ja: "/blog/japan-summer-spots-2026", en: "/en/blog/japan-summer-spots-2026", cn: "/cn/blog/japan-summer-spots-2026" },
    "/404": { ja: "/404", en: "/en/404", cn: "/cn/404" }
  };
  var TRAVEL = {};
  [
    "/travel", "/travel/en", "/travel/ja", "/travel/zh-tw",
    "/travel/itinerary", "/travel/en/itinerary", "/travel/ja/itinerary", "/travel/zh-tw/itinerary",
    "/travel/itinerary/japan-attraction-restaurant-reservation",
    "/travel/en/itinerary/japan-attraction-restaurant-reservation",
    "/travel/ja/itinerary/japan-attraction-restaurant-reservation",
    "/travel/zh-tw/itinerary/japan-attraction-restaurant-reservation",
    "/travel/itinerary/japan-family-custom-trip",
    "/travel/en/itinerary/japan-family-custom-trip",
    "/travel/ja/itinerary/japan-family-custom-trip",
    "/travel/zh-tw/itinerary/japan-family-custom-trip",
    "/travel/itinerary/japan-senior-friendly-itinerary",
    "/travel/en/itinerary/japan-senior-friendly-itinerary",
    "/travel/ja/itinerary/japan-senior-friendly-itinerary",
    "/travel/zh-tw/itinerary/japan-senior-friendly-itinerary",
    "/travel/itinerary/onsen-ryokan-booking",
    "/travel/en/itinerary/onsen-ryokan-booking",
    "/travel/ja/itinerary/onsen-ryokan-booking",
    "/travel/zh-tw/itinerary/onsen-ryokan-booking",
    "/travel/itinerary/tokyo-fuji-private-car",
    "/travel/en/itinerary/tokyo-fuji-private-car",
    "/travel/ja/itinerary/tokyo-fuji-private-car",
    "/travel/zh-tw/itinerary/tokyo-fuji-private-car",
    "/travel/attractions", "/travel/family-trip", "/travel/hotel-ryokan",
    "/travel/onsen-ryokan", "/travel/private-car", "/travel/senior-trip"
  ].forEach(function (p) { TRAVEL[p] = 1; });

  function pathName() {
    var path = window.location.pathname || "/";
    if (path.length > 1 && path.charAt(path.length - 1) === "/") path = path.slice(0, -1);
    path = path.replace(/\/index\.html$/, "").replace(/\.html$/, "");
    return path || "/";
  }

  function isTravel(path) {
    return path === "/travel" || path.indexOf("/travel/") === 0;
  }

  function marketingTargets(path) {
    var stem = path;
    if (stem === "/en" || stem === "/cn") stem = "/";
    else if (stem.indexOf("/en/") === 0 || stem.indexOf("/cn/") === 0) stem = stem.slice(3);
    if (EQUIV[stem]) return EQUIV[stem];
    var here = path.indexOf("/en") === 0 ? "en" : path.indexOf("/cn") === 0 ? "cn" : "ja";
    var fallback = { ja: "/", en: "/en", cn: "/cn" };
    fallback[here] = path;
    return fallback;
  }

  function travelSplit(path) {
    if (path === "/travel/en" || path.indexOf("/travel/en/") === 0) return { loc: "en", rest: path.slice("/travel/en".length) };
    if (path === "/travel/ja" || path.indexOf("/travel/ja/") === 0) return { loc: "ja", rest: path.slice("/travel/ja".length) };
    if (path === "/travel/zh-tw" || path.indexOf("/travel/zh-tw/") === 0) return { loc: "zh-tw", rest: path.slice("/travel/zh-tw".length) };
    return { loc: "zh", rest: path === "/travel" ? "" : path.slice("/travel".length) };
  }

  function travelUrl(loc, rest) {
    var base = loc === "zh" ? "/travel" : "/travel/" + loc;
    var full = base + (rest || "");
    return TRAVEL[full] ? full : base;
  }

  function targetsFor(path) {
    if (!isTravel(path)) {
      var m = marketingTargets(path);
      var here = path.indexOf("/en") === 0 ? "en" : path.indexOf("/cn") === 0 ? "cn" : "ja";
      return { here: here, links: [
        { key: "ja", label: "JP", href: m.ja },
        { key: "en", label: "EN", href: m.en },
        { key: "cn", label: "CN", href: m.cn }
      ], desktop: [
        { key: "ja", label: "日本語", href: m.ja },
        { key: "en", label: "English", href: m.en },
        { key: "cn", label: "简体中文", href: m.cn }
      ], mark: here === "en" ? "EN" : here === "cn" ? "CN" : "JP" };
    }
    var split = travelSplit(path);
    var order = [
      { key: "ja", short: "JP", long: "日本語", loc: "ja" },
      { key: "en", short: "EN", long: "English", loc: "en" },
      { key: "zh", short: "简", long: "简体中文", loc: "zh" },
      { key: "zh-tw", short: "繁", long: "繁體中文", loc: "zh-tw" }
    ];
    return {
      here: split.loc,
      links: order.map(function (item) { return { key: item.key, label: item.short, href: travelUrl(item.loc, split.rest) }; }),
      desktop: order.map(function (item) { return { key: item.key, label: item.long, href: travelUrl(item.loc, split.rest) }; }),
      mark: split.loc === "en" ? "EN" : split.loc === "ja" ? "JP" : split.loc === "zh-tw" ? "繁" : "简"
    };
  }

  function textOf(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function paint(anchor, href, current) {
    if (anchor.getAttribute("href") !== href) anchor.setAttribute("href", href);
    if (current) anchor.setAttribute("aria-current", "page");
    else anchor.removeAttribute("aria-current");
  }

  function indexByLabel(root, labels) {
    var found = {};
    var links = root.querySelectorAll("a");
    for (var i = 0; i < links.length; i++) {
      var label = textOf(links[i]);
      if (labels[label] && !found[label]) found[label] = links[i];
    }
    return found;
  }

  function makeLink(href, label, current) {
    var a = document.createElement("a");
    a.href = href;
    a.textContent = label;
    a.className = "text-slate-500 hover:text-coral font-bold";
    if (current) a.setAttribute("aria-current", "page");
    return a;
  }

  var path = pathName();
  var plan = targetsFor(path);
  var nav = document.querySelector("nav");
  var menu = document.getElementById("mobile-menu");
  if (!nav && !menu) return;

  var drawerLabels = {};
  var deskLabels = {};
  plan.links.forEach(function (item) { drawerLabels[item.label] = item; });
  plan.desktop.forEach(function (item) { deskLabels[item.label] = item; });

  if (menu) {
    var have = indexByLabel(menu, drawerLabels);
    var keys = Object.keys(have);
    if (!keys.length) {
      var row = document.createElement("div");
      row.className = "locale-switch";
      row.setAttribute("data-locale-switch", "drawer");
      plan.links.forEach(function (item) {
        row.appendChild(makeLink(item.href, item.label, item.key === plan.here));
      });
      var host = menu.querySelector(":scope > div") || menu;
      host.appendChild(row);
    } else {
      plan.links.forEach(function (item) {
        if (have[item.label]) paint(have[item.label], item.href, item.key === plan.here);
      });
    }
  }

  if (nav) {
    var desktop = null;
    var divs = nav.querySelectorAll("div");
    for (var d = 0; d < divs.length; d++) {
      if (divs[d].classList.contains("hidden") && divs[d].classList.contains("md:flex")) desktop = divs[d];
    }
    var scope = desktop || nav;
    var existing = indexByLabel(scope, deskLabels);
    if (!Object.keys(existing).length && desktop) {
      var group = document.createElement("div");
      group.className = "relative group ml-4 whitespace-nowrap shrink-0";
      group.setAttribute("data-locale-switch", "menu");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "whitespace-nowrap shrink-0 flex items-center gap-1 hover:text-coral font-bold transition text-slate-600 cursor-pointer text-xs uppercase tracking-widest";
      button.setAttribute("aria-haspopup", "true");
      button.innerHTML = '<svg class="rd-globe" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>';
      button.appendChild(document.createTextNode(" " + plan.mark));
      var panel = document.createElement("div");
      panel.className = "absolute right-0 top-full mt-2 w-28 bg-white border border-gray-100 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 py-1";
      plan.desktop.forEach(function (item) {
        var a = document.createElement("a");
        a.href = item.href;
        a.className = "block px-4 py-2 text-xs font-bold text-gray-700 hover:bg-slate-50 transition";
        a.textContent = item.label;
        if (item.key === plan.here) a.setAttribute("aria-current", "page");
        panel.appendChild(a);
      });
      group.appendChild(button);
      group.appendChild(panel);
      desktop.appendChild(group);
    } else {
      plan.desktop.forEach(function (item) {
        if (existing[item.label]) paint(existing[item.label], item.href, item.key === plan.here);
      });
    }
  }
})();
