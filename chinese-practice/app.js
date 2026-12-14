/* Manda Cat: Mandarin practice. Plain JS, no dependencies. */
(function () {
  "use strict";

  const STORE_KEY = "shuoba.v1";
  const BOX_DAYS = [0, 0, 1, 3, 7, 14]; // index = Leitner box (0 = new)
  const MAX_BOX = 5;
  const SESSION_SIZE = 10;
  const RECENT_MS = 4 * 3600 * 1000; // cards seen this recently wait at the back of the next session
  const LOG_MAX = 200;               // finished sessions kept for the history
  const SOURCES = [["all", "Everything"], ["saved", "Saved"], ["learned", "Learned"], ["trouble", "Struggles"]];
  const IDLE_MS = 60 * 1000; // stop counting practice time after 60s without a tap
  const LEVELS = ["All levels", "Basics", "Everyday", "Complex"];
  // ids used by the first release, so early progress carries over
  const LEGACY = {"f01":"我饿了。","f02":"你想吃什么？","f03":"我们去吃饭吧。","f04":"我要一杯咖啡。","f05":"这个好吃吗？","f06":"不要辣，谢谢。","f07":"服务员，买单！","f08":"我吃饱了。","f09":"你喝什么？","f10":"今天我请客。","f11":"可以打包吗？","f12":"这家店的面很好吃。","w01":"我今天很忙。","w02":"我在开会。","w03":"你几点下班？","w04":"我明天要加班。","w05":"这个工作很有意思。","w06":"我做完了。","w07":"你可以帮我一下吗？","w08":"你做什么工作？","w09":"我明白了。","w10":"我们明天再说吧。","w11":"我今天在家工作。","w12":"我的老板人很好。","p01":"你周末有空吗？","p02":"我们几点见面？","p03":"明天见！","p04":"我打算下个月去北京。","p05":"我们一起去吧。","p06":"你什么时候回来？","p07":"我下班以后回家。","p08":"我们在哪儿见？","p09":"我可能会晚一点到。","p10":"今天晚上你想做什么？","p11":"下个星期我要去旅游。","p12":"我们改天吧。","e01":"我今天很开心。","e02":"我有点儿累。","e03":"我很担心他。","e04":"我不太舒服。","e05":"太好了！","e06":"我很想你。","e07":"别担心。","e08":"我觉得很无聊。","e09":"我有点儿紧张。","e10":"你别生气。","e11":"没关系。","e12":"我真的很喜欢。","d01":"你最近怎么样？","d02":"我听得懂，但是不会说。","d03":"请再说一遍。","d04":"请说慢一点。","d05":"洗手间在哪儿？","d06":"这个多少钱？","d07":"我住在这附近。","d08":"现在几点了？","d09":"我先走了。","d10":"你叫什么名字？","d11":"我在学中文。","d12":"他们都不在家。"};
  const $ = (id) => document.getElementById(id);
  const reduceMotion = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const PATTERN_DATA = typeof PATTERNS !== "undefined" ? PATTERNS : [];
  const DIALOGUE_DATA = typeof DIALOGUES !== "undefined" ? DIALOGUES : [];
  const WORD_DATA = typeof WORDS !== "undefined" ? WORDS : [];
  const GLOSS_DATA = typeof GLOSSES !== "undefined" ? GLOSSES : {};

  /* ---------------- small helpers ---------------- */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(cls, label, fn) {
    const b = el("button", cls, label);
    b.type = "button";
    if (fn) b.onclick = fn;
    return b;
  }
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function plainPinyin(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ü/g, "u").toLowerCase(); }
  function plural(n, word) { return n.toLocaleString("en") + " " + word + (n === 1 ? "" : "s"); }
  function matches(n) { return n + (n === 1 ? " match" : " matches"); }
  // a short tick on phones that support it
  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern || 8); } catch (e) { /* optional */ } }
  // numbers roll up to their value
  function countUp(node, to, suffix) {
    suffix = suffix || "";
    if (reduceMotion || to < 2) { node.textContent = to + suffix; return; }
    const t0 = performance.now(), dur = 450 + Math.min(550, to * 10);
    node.textContent = "0" + suffix;
    (function frame(now) {
      const k = Math.min(1, (now - t0) / dur);
      node.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suffix;
      if (k < 1) requestAnimationFrame(frame);
    })(t0);
  }
  function countText(node, text) {
    const m = /^(\d+)(%| min)?$/.exec(text);
    if (m) countUp(node, +m[1], m[2] || ""); else node.textContent = text;
  }
  // children of [data-stagger] rise in one after another
  function stagger(root) {
    if (reduceMotion) return;
    root.querySelectorAll("[data-stagger]").forEach((box) => {
      [...box.children].slice(0, 30).forEach((c, i) => { c.style.setProperty("--i", i); c.classList.remove("rise"); });
      void box.offsetWidth;
      [...box.children].slice(0, 30).forEach((c) => c.classList.add("rise"));
    });
  }

  /* ---------------- paged lists ---------------- */
  // Long lists come in pages of 20 with a pager underneath. A page can also be turned by swiping the
  // list sideways: it follows the finger, springs back if let go early, and resists at the first and last page.
  const PAGE = 20;
  function pager(node, ul, page, total, set) {
    const pages = Math.max(1, Math.ceil(total / PAGE));
    const go = (to) => {
      if (to < 0 || to >= pages || to === page) return;
      const dir = to > page ? 1 : -1;
      set(to);
      buzz(6);
      sfx(dir > 0 ? "next" : "prev");
      if (!reduceMotion) { ul.classList.remove("page-next", "page-prev"); void ul.offsetWidth; ul.classList.add(dir > 0 ? "page-next" : "page-prev"); }
      const top = ul.getBoundingClientRect().top;
      if (top < 90) window.scrollTo({ top: Math.max(0, window.scrollY + top - 150), behavior: reduceMotion ? "auto" : "smooth" });
    };
    ul._pg = { page, pages, go };
    if (!ul._swipe) { ul._swipe = true; ul.classList.add("paged"); pageSwipe(ul); }
    node.innerHTML = "";
    node.hidden = pages <= 1;
    if (pages <= 1) return;
    const prev = btn("icon-btn pg-btn", null, () => go(page - 1)), next = btn("icon-btn pg-btn", null, () => go(page + 1));
    prev.innerHTML = ICON.back; prev.disabled = page === 0; prev.setAttribute("aria-label", "Previous page");
    next.innerHTML = ICON.chevron; next.disabled = page >= pages - 1; next.setAttribute("aria-label", "Next page");
    const lab = el("span", "pg-label");
    lab.append("Page ", el("b", null, (page + 1).toLocaleString()), " of " + pages.toLocaleString());
    node.append(prev, lab, next);
  }
  function pageSwipe(ul) {
    let id = null, sx = 0, sy = 0, dx = 0, drag = false;
    const can = (dir) => { const g = ul._pg; return !!g && g.page + dir >= 0 && g.page + dir < g.pages; };
    ul.addEventListener("pointerdown", (e) => { id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; drag = false; });
    ul.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      dx = e.clientX - sx;
      if (!drag) {
        if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(e.clientY - sy) * 1.6) return;
        drag = true;
        try { ul.setPointerCapture(id); } catch (err) { /* fine without */ }
        ul.classList.remove("page-next", "page-prev");
        ul.classList.add("dragging");
      }
      // past the first or last page the list only gives a little, like a stretched band
      ul.style.transform = "translateX(" + (can(dx < 0 ? 1 : -1) ? dx : dx * 0.22) + "px)";
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!drag) return;
      drag = false;
      ul.classList.remove("dragging");
      ul.style.transform = "";
      // the tap that ends a drag must not open a row
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      ul.addEventListener("click", eat, true);
      setTimeout(() => ul.removeEventListener("click", eat, true), 60);
      const dir = dx < 0 ? 1 : -1;
      if (Math.abs(dx) > 70 && can(dir)) ul._pg.go(ul._pg.page + dir);
    };
    ul.addEventListener("pointerup", end);
    ul.addEventListener("pointercancel", end);
  }

  /* ---------------- icons: one custom set on a 24px grid ---------------- */
  // Filled, two-tone: solid shapes in the current colour, class "d" = the lighter second tone,
  // class "s" = a thick round line for the few details that cannot be a shape.
  function fi(inner) { return '<svg class="ic fi" viewBox="0 0 24 24" aria-hidden="true">' + inner + "</svg>"; }
  // small interface marks (check, cross, arrows) stay as heavy round lines
  function svg(inner) {
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  }
  const HEART = '<path d="M12 20.5c-.3 0-.6-.1-.9-.3C8.6 18.5 3.5 14.6 3.5 9.8 3.5 7 5.6 4.8 8.2 4.8c1.5 0 2.9.7 3.8 1.9.9-1.2 2.3-1.9 3.8-1.9 2.6 0 4.7 2.2 4.7 5 0 4.8-5.1 8.7-7.6 10.4-.3.2-.6.3-.9.3z"/>';
  const ICON = {
    words: fi('<rect class="d" x="2.5" y="4.5" width="19" height="15" rx="4.5"/><path class="s" d="M7 15.5l2.6-7 2.6 7M8 13h3.2"/><path d="M16.8 10.2a3 3 0 0 0-2.3 4.9 3 3 0 0 0 2.3 1 1 1 0 0 0 2 0v-5a1 1 0 0 0-2-.9zm0 2v2a1 1 0 0 1 0-2z"/>'),
    rush: fi('<path d="M14.3 2.3c.6-.8 1.9-.2 1.7.8L14.9 9h4.3c.9 0 1.3 1 .8 1.7l-9.3 11c-.7.8-1.9.2-1.7-.8L10.1 15H5.8c-.9 0-1.3-1-.8-1.7z"/>'),
    game: fi('<path class="d" d="M6.5 5H4a1.5 1.5 0 0 0-1.5 1.5v.5a4.5 4.5 0 0 0 4.5 4.5h.5V9.3H7A2.3 2.3 0 0 1 4.7 7v-.3h1.8zM17.5 5H20a1.5 1.5 0 0 1 1.5 1.5v.5a4.5 4.5 0 0 1-4.5 4.5h-.5V9.3H17A2.3 2.3 0 0 0 19.3 7v-.3h-1.8z"/><path d="M6.5 4.5A1.5 1.5 0 0 1 8 3h8a1.5 1.5 0 0 1 1.5 1.5V9a5.5 5.5 0 0 1-4.3 5.4V17h1.8a1.5 1.5 0 0 1 1.5 1.5v1a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5v-1A1.5 1.5 0 0 1 9 17h1.8v-2.6A5.5 5.5 0 0 1 6.5 9z"/>'),
    heart: fi(HEART),
    today: fi('<circle cx="12" cy="12" r="5"/><path class="d s" d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    practice: fi('<rect class="d" x="1.5" y="9" width="3.5" height="6" rx="1.5"/><rect class="d" x="19" y="9" width="3.5" height="6" rx="1.5"/><rect x="4" y="6" width="5" height="12" rx="2"/><rect x="15" y="6" width="5" height="12" rx="2"/><rect x="8" y="10.7" width="8" height="2.6" rx="1"/>'),
    library: fi('<path d="M11 6.3C9.3 5.1 7 4.5 4 4.5A1.5 1.5 0 0 0 2.5 6v11A1.5 1.5 0 0 0 4 18.5c2.8 0 5 .5 6.3 1.4.3.2.7 0 .7-.4z"/><path class="d" d="M13 6.3c1.7-1.2 4-1.8 7-1.8A1.5 1.5 0 0 1 21.5 6v11a1.5 1.5 0 0 1-1.5 1.5c-2.8 0-5 .5-6.3 1.4-.3.2-.7 0-.7-.4z"/>'),
    gear: fi('<path fill-rule="evenodd" d="M10.3 2.5h3.4l.5 2.4 1.5.6 2-1.3 2.4 2.4-1.3 2 .6 1.5 2.4.5v3.4l-2.4.5-.6 1.5 1.3 2-2.4 2.4-2-1.3-1.5.6-.5 2.4h-3.4l-.5-2.4-1.5-.6-2 1.3-2.4-2.4 1.3-2-.6-1.5-2.4-.5v-3.4l2.4-.5.6-1.5-1.3-2 2.4-2.4 2 1.3 1.5-.6zM12 8.7a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z"/>'),
    speaker: fi('<path d="M3 10.2A1.2 1.2 0 0 1 4.2 9H7l4-3.6c.8-.7 2-.1 2 .9v11.4c0 1-1.2 1.6-2 .9L7 15H4.2A1.2 1.2 0 0 1 3 13.8z"/><path class="d s" d="M16 9a4.2 4.2 0 0 1 0 6M18.5 6.5a7.8 7.8 0 0 1 0 11"/>'),
    slow: fi('<path d="M3 15.5a7 7 0 0 1 14 0 1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><circle cx="20" cy="13" r="2.2"/><path class="d s" d="M7 17.5v2M13 17.5v2M17 15.5h2"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    cross: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    search: fi('<circle class="d" cx="10.5" cy="10.5" r="7"/><path class="s" d="M15.8 15.8l4.7 4.7"/><circle class="s" cx="10.5" cy="10.5" r="6"/>'),
    chevron: svg('<path d="M9 5.5l6.5 6.5L9 18.5"/>'),
    back: svg('<path d="M15 5.5L8.5 12l6.5 6.5"/>'),
    filter: fi('<path class="d s" d="M4 7h16M4 17h16"/><circle cx="15.5" cy="7" r="3.2"/><circle cx="8.5" cy="17" r="3.2"/>'),
    flame: fi('<path d="M12.8 2.2c.7 3.6 5.7 5.6 5.7 11a6.5 6.5 0 0 1-13 0c0-2.2.9-4 2-5.2.3-.3.8-.2.9.2.3 1.2.9 2 1.6 2.4-.2-3 .5-6.2 2-8.2.3-.3.7-.3.8-.2z"/>'),
    cards: fi('<rect class="d" x="8" y="3" width="13.5" height="14.5" rx="3.5"/><rect x="2.5" y="6.5" width="13.5" height="14.5" rx="3.5"/>'),
    quiz: fi('<rect class="d" x="3" y="3" width="18" height="18" rx="5.5"/><path class="s" d="M9.4 9.7a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 1.9"/><circle cx="12" cy="17" r="1.3"/>'),
    choice: fi('<rect class="d" x="2.5" y="3.5" width="19" height="7.5" rx="3.2"/><rect x="2.5" y="13" width="19" height="7.5" rx="3.2"/>'),
    pattern: fi('<rect x="2" y="7.5" width="9" height="9" rx="2.8"/><rect class="d" x="13" y="7.5" width="9" height="9" rx="2.8"/><rect x="10" y="10.8" width="4" height="2.4" rx="1"/>'),
    dialogue: fi('<path class="d" d="M11 9.5h8.5A2.5 2.5 0 0 1 22 12v4.5a2.5 2.5 0 0 1-2.5 2.5H19v2.2c0 .5-.6.8-1 .4L15 19h-4a2.5 2.5 0 0 1-2.5-2.5V12A2.5 2.5 0 0 1 11 9.5z"/><path d="M4.5 3h9A2.5 2.5 0 0 1 16 5.5V10a2.5 2.5 0 0 1-2.5 2.5H9l-3 2.7c-.4.4-1 .1-1-.4v-2.3h-.5A2.5 2.5 0 0 1 2 10V5.5A2.5 2.5 0 0 1 4.5 3z"/>'),
    trouble: fi('<path class="d s" d="M5 21.5V4"/><path d="M5 3.5h12.7c.8 0 1.3.9.8 1.6L16.3 8l2.2 2.9c.5.7 0 1.6-.8 1.6H5z"/>'),
    all: fi('<rect x="3" y="3" width="8" height="8" rx="2.5"/><rect class="d" x="13" y="3" width="8" height="8" rx="2.5"/><rect class="d" x="3" y="13" width="8" height="8" rx="2.5"/><rect x="13" y="13" width="8" height="8" rx="2.5"/>'),
    food: fi('<path class="d s" d="M9.5 8L8.2 2.8M13.5 8l.6-5.2"/><path d="M2.5 11.5a1 1 0 0 1 1-1h17a1 1 0 0 1 1 1 9.5 9.5 0 0 1-5.5 8.6v.4a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-.4a9.5 9.5 0 0 1-5.5-8.6z"/>'),
    work: fi('<path class="s" d="M9 7V5.8A1.8 1.8 0 0 1 10.8 4h2.4A1.8 1.8 0 0 1 15 5.8V7"/><rect class="d" x="2.5" y="7" width="19" height="13.5" rx="3.5"/><path d="M2.5 10.5A3.5 3.5 0 0 1 6 7h12a3.5 3.5 0 0 1 3.5 3.5v2.3H14v-.3a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v.3H2.5z"/>'),
    plans: fi('<rect class="d" x="3" y="4.5" width="18" height="16.5" rx="4"/><path d="M3 8.5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4V10H3z"/><path class="s" d="M8 2.8v3M16 2.8v3"/><circle cx="8" cy="14.8" r="1.3"/><circle cx="12" cy="14.8" r="1.3"/><circle cx="16" cy="14.8" r="1.3"/>'),
    feelings: fi('<circle class="d" cx="12" cy="12" r="9.5"/><circle cx="8.8" cy="10" r="1.4"/><circle cx="15.2" cy="10" r="1.4"/><path class="s" d="M8 14.2a4.8 4.8 0 0 0 8 0"/>'),
    "daily life": fi('<circle class="d" cx="12" cy="12" r="9.5"/><path class="s" d="M12 6.8V12l3.5 2.2"/>'),
    "small talk": fi('<path fill-rule="evenodd" d="M5.5 3.5h13A3 3 0 0 1 21.5 6.5v7a3 3 0 0 1-3 3h-7.2l-4.7 3.8c-.4.3-1.1 0-1.1-.5v-3.3A3 3 0 0 1 2.5 13.5v-7a3 3 0 0 1 3-3zM8 8.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm4 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm4 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/>'),
    people: fi('<circle class="d" cx="16.8" cy="8.3" r="3.3"/><path class="d" d="M15.8 13.2a6.3 6.3 0 0 1 6.7 6.3 1 1 0 0 1-1 1h-3.6a8.7 8.7 0 0 0-2.1-7.3z"/><circle cx="8.8" cy="7.5" r="4"/><path d="M1.5 19.5a7.3 7.3 0 0 1 14.6 0 1 1 0 0 1-1 1H2.5a1 1 0 0 1-1-1z"/>'),
    shopping: fi('<path class="s" d="M8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5"/><path d="M5.9 8h12.2a1.5 1.5 0 0 1 1.5 1.4l.8 9.4a2.5 2.5 0 0 1-2.5 2.7H6.1a2.5 2.5 0 0 1-2.5-2.7l.8-9.4A1.5 1.5 0 0 1 5.9 8z"/>'),
    travel: fi('<path fill-rule="evenodd" d="M12 2.5a7.5 7.5 0 0 1 7.5 7.5c0 5-5.2 10-6.8 11.4a1 1 0 0 1-1.4 0C9.7 20 4.5 15 4.5 10A7.5 7.5 0 0 1 12 2.5zm0 4.7a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z"/>'),
    home: fi('<path fill-rule="evenodd" d="M10.7 3.1a2 2 0 0 1 2.6 0l7.5 6.5c.4.4.7.9.7 1.5v8.4a2 2 0 0 1-2 2H4.5a2 2 0 0 1-2-2v-8.4c0-.6.3-1.1.7-1.5zM10 14.5a1 1 0 0 0-1 1v6h6v-6a1 1 0 0 0-1-1z"/>'),
    health: fi('<path d="M10 3h4a1.5 1.5 0 0 1 1.5 1.5v4h4A1.5 1.5 0 0 1 21 10v4a1.5 1.5 0 0 1-1.5 1.5h-4v4A1.5 1.5 0 0 1 14 21h-4a1.5 1.5 0 0 1-1.5-1.5v-4h-4A1.5 1.5 0 0 1 3 14v-4a1.5 1.5 0 0 1 1.5-1.5h4v-4A1.5 1.5 0 0 1 10 3z"/>'),
    tech: fi('<path fill-rule="evenodd" d="M9 2h6a3.5 3.5 0 0 1 3.5 3.5v13A3.5 3.5 0 0 1 15 22H9a3.5 3.5 0 0 1-3.5-3.5v-13A3.5 3.5 0 0 1 9 2zm1.5 15.8a.9.9 0 0 0 0 1.8h3a.9.9 0 0 0 0-1.8z"/>'),
    bookmark: fi('<path d="M7.5 3h9A2.5 2.5 0 0 1 19 5.5v14.7c0 .8-.9 1.3-1.6.8L12 17.3l-5.4 3.7c-.7.5-1.6 0-1.6-.8V5.5A2.5 2.5 0 0 1 7.5 3z"/>'),
    sparkle: fi('<path d="M10.5 3.3c.2-.7 1.1-.7 1.4 0l1.5 4.3c.1.3.3.5.6.6l4.3 1.5c.7.2.7 1.1 0 1.4L14 12.6c-.3.1-.5.3-.6.6l-1.5 4.3c-.2.7-1.1.7-1.4 0L9 13.2c-.1-.3-.3-.5-.6-.6l-4.3-1.5c-.7-.2-.7-1.1 0-1.4l4.3-1.5c.3-.1.5-.3.6-.6z"/><path class="d" d="M18.2 14.8c.1-.4.7-.4.8 0l.6 1.7c0 .1.2.3.3.3l1.7.6c.4.1.4.7 0 .8l-1.7.6c-.1 0-.3.2-.3.3l-.6 1.7c-.1.4-.7.4-.8 0l-.6-1.7c0-.1-.2-.3-.3-.3l-1.7-.6c-.4-.1-.4-.7 0-.8l1.7-.6c.1 0 .3-.2.3-.3z"/>'),
    repeat: fi('<path class="s w" d="M4.5 11.5v-1A4.5 4.5 0 0 1 9 6h5.5"/><path d="M14 2.9c0-.7.8-1.1 1.4-.7l4.3 3.1c.5.4.5 1 0 1.4l-4.3 3.1c-.6.4-1.4 0-1.4-.7z"/><path class="d s w" d="M19.5 12.5v1A4.5 4.5 0 0 1 15 18H9.5"/><path class="d" d="M10 21.1c0 .7-.8 1.1-1.4.7l-4.3-3.1c-.5-.4-.5-1 0-1.4l4.3-3.1c.6-.4 1.4 0 1.4.7z"/>'),
    mix: fi('<path class="d s w" d="M3.5 16.5h2.7c1.6 0 2.7-.7 3.6-1.9M13.8 9.2c.9-1.1 2-1.7 3.5-1.7"/><path class="d" d="M17 4.4c0-.7.8-1.1 1.4-.7l3.7 3.1c.4.4.4 1 0 1.4l-3.7 3.1c-.6.4-1.4 0-1.4-.7z"/><path class="s w" d="M3.5 7.5h2.7c2 0 3.2 1 4.2 2.7l2.2 3.6c1 1.7 2.2 2.7 4.2 2.7h.5"/><path d="M17 13.4c0-.7.8-1.1 1.4-.7l3.7 3.1c.4.4.4 1 0 1.4l-3.7 3.1c-.6.4-1.4 0-1.4-.7z"/>'),
    leaf: fi('<path d="M20.5 3.5c.3 8.5-3 14.5-10 14.5-1.2 0-2.3-.2-3.3-.7L5 20.5a1.1 1.1 0 0 1-1.6-1.6l2.2-2.2A6.5 6.5 0 0 1 5 13.5c0-6 6-9.7 15.5-10z"/>')
  };
  /* ---------------- mascot: an orange cat that is also a mandarin orange ---------------- */
  // The cat is a rig of small layers, one per moving part, each holding its own little <svg> cut from the shape
  // list in mascot.js (all in the drawing's coordinates). Animations only change transform and opacity of whole
  // layers through the Web Animations API, so the compositor plays them at the screen's refresh rate and nothing
  // is repainted. Joints (.mk-j) are empty full-size boxes that carry their children:
  // shadowI > shadow, hop > feet + breath > body > tail, ears, arm, leaf, face > eyes > look > pupils.
  // mkMount(node, first) starts the idle loops and the choreographer for one cat; MK_ACTS holds the acts.
  const MK_S = 0.0892, MK_OX = 1.5, MK_OY = 4;            // drawing units -> the 120 x 120 box
  const MK_PIV = {                                        // pivots, in drawing units
    hop: [700, 700], breath: [700, 1100], body: [700, 1100], face: [715, 540], tailI: [350, 850], tail: [350, 850],
    leafI: [645, 172], leaf: [645, 172], earL: [415, 430], earR: [930, 300], arm: [1068, 728], feet: [725, 1095],
    eyeL: [515, 525], eyeR: [893, 455], lookL: [548, 528], lookR: [860, 458], pupilL: [548, 528], pupilR: [860, 458],
    cheerL: [515, 515], cheerR: [893, 445], sleepL: [515, 550], sleepR: [893, 480], mouth: [716, 585], mouthO: [716, 596], nose: [714, 522],
    armL: [338, 792], squL: [515, 525], squR: [893, 455], spinL: [515, 525], spinR: [893, 455], exL: [515, 525], exR: [893, 455], browL: [515, 440], browR: [893, 380]
  };
  const MK_STILL = { art: 1, eyeL: 1, eyeR: 1 };          // drawn inside a moving joint, never moved on their own
  const MK_SHOW = { cheerL: 1, cheerR: 1, sleepL: 1, sleepR: 1, mouthO: 1, squL: 1, squR: 1, spinL: 1, spinR: 1, exL: 1, exR: 1, browL: 1, browR: 1 }; // hidden at rest, shown by acts
  function mkShape(s) {
    if (s.t === "ellipse") {
      return '<ellipse cx="' + s.x + '" cy="' + s.y + '" rx="' + s.rx + '" ry="' + s.ry + '"' +
        (s.r ? ' transform="rotate(' + s.r + " " + s.x + " " + s.y + ')"' : "") + ' fill="' + s.f + '"/>';
    }
    if (s.t === "stroke") return '<path d="' + s.d + '" fill="none" stroke="' + s.f + '" stroke-width="' + s.w + '" stroke-linecap="round" stroke-linejoin="round"/>';
    return '<path d="' + s.d + '" fill="' + s.f + '"/>';
  }
  // a box around some shapes (control points contain the curves), with room for strokes and edge smoothing
  function mkBox(list) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    list.forEach((s) => {
      const pad = (s.w || 0) / 2 + 14, pts = [];
      if (s.t === "ellipse") { const r = Math.max(s.rx, s.ry); pts.push([s.x - r, s.y - r], [s.x + r, s.y + r]); }
      else { const n = s.d.match(/-?\d+\.?\d*/g).map(Number); for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); }
      pts.forEach(([x, y]) => { x0 = Math.min(x0, x - pad); y0 = Math.min(y0, y - pad); x1 = Math.max(x1, x + pad); y1 = Math.max(y1, y + pad); });
    });
    return [Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0)];
  }
  function mascot(mood, size, shapes) {
    const pc = (v, o) => ((o + v * MK_S) / 1.2).toFixed(3) + "%";
    const runs = [];
    (shapes || MASCOT).forEach((s) => {
      const name = s.k ? "pupil" + s.g.slice(-1) : s.g || "art", last = runs[runs.length - 1];
      if (last && last.name === name) last.list.push(s); else runs.push({ name, m: s.m || "", list: [s] });
    });
    // each part's box is rounded out to whole pixels so its edges land where the single drawing had them
    const u = size / 120, px = (v) => +v.toFixed(4);
    const art = (r) => {
      const b = mkBox(r.list), p = MK_PIV[r.name];
      const l = Math.floor((MK_OX + b[0] * MK_S) * u), t = Math.floor((MK_OY + b[1] * MK_S) * u);
      const w = Math.ceil((MK_OX + (b[0] + b[2]) * MK_S) * u) - l, h = Math.ceil((MK_OY + (b[1] + b[3]) * MK_S) * u) - t;
      const x = (l / u - MK_OX) / MK_S, y = (t / u - MK_OY) / MK_S, vw = w / u / MK_S, vh = h / u / MK_S;
      const org = p ? "transform-origin:" + px((p[0] - x) / vw * 100) + "% " + px((p[1] - y) / vh * 100) + "%;" : "";
      return '<div class="mk-p mk-' + r.name + (MK_STILL[r.name] ? " mk-still" : "") + (r.m ? " mk-m-" + r.m : "") + '" style="left:' + l + "px;top:" + t + "px;width:" + w + "px;height:" + h + "px;" + org +
        '"><svg viewBox="' + [x, y, vw, vh].map(px).join(" ") + '">' + r.list.map(mkShape).join("") + "</svg></div>";
    };
    const joint = (name, inner) => '<div class="mk-j mk-' + name + '" style="transform-origin:' + pc(MK_PIV[name][0], MK_OX) + " " + pc(MK_PIV[name][1], MK_OY) + '">' + inner + "</div>";
    let feet = "", body = "", face = "";
    const eye = { L: "", R: "" };
    runs.forEach((r) => {
      const n = r.name;
      if (n === "feet") feet += art(r);
      else if (n === "tail") body += joint("tailI", art(r));
      else if (n === "leaf") body += joint("leafI", art(r));
      else if (n === "eyeL" || n === "eyeR") eye[n[3]] += art(r);
      else if (n === "pupilL" || n === "pupilR") eye[n[5]] += joint("look" + n[5], art(r));
      else if (/^(cheer|sleep|mouth|nose|squ|spin|ex[LR]|brow)/.test(n)) face += art(r);
      else body += art(r);
    });
    face = joint("eyeL", eye.L) + joint("eyeR", eye.R) + face;
    const sl = Math.floor(30 * u), st = Math.floor(106.8 * u), sw = Math.ceil(94 * u) - sl, sh = Math.ceil(116.8 * u) - st;
    const shadow = '<div class="mk-j mk-shadowI" style="transform-origin:51.667% 93.333%"><div class="mk-p mk-shadow" style="left:' + sl + "px;top:" + st + "px;width:" + sw + "px;height:" + sh + 'px">' +
      '<svg viewBox="' + [sl / u, st / u, sw / u, sh / u].map(px).join(" ") + '"><ellipse cx="62" cy="112" rx="30" ry="3.6" fill="rgba(0,0,0,.1)"/></svg></div></div>';
    return '<div class="mascot ' + mood + '" style="width:' + size + "px;height:" + size + 'px" aria-hidden="true">' +
      shadow + joint("hop", feet + joint("breath", joint("body", body + joint("face", face)))) + "</div>";
  }

  /* ---- mascot motion: curves ---- */
  const MK_E = {
    l: (x) => x, i: (x) => x * x * x, o: (x) => 1 - Math.pow(1 - x, 3), io: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
    s: (x) => x * x * (3 - 2 * x), b: (x) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2) // ease out with a little overshoot
  };
  // piecewise curve: [[ms, value, ease into this key], ...]
  function kf(keys) {
    return (t) => {
      if (t <= keys[0][0]) return keys[0][1];
      for (let i = 1; i < keys.length; i++) {
        const [t1, v1, e] = keys[i];
        if (t <= t1) { const [t0, v0] = keys[i - 1]; return v0 + (v1 - v0) * MK_E[e || "io"]((t - t0) / ((t1 - t0) || 1)); }
      }
      return keys[keys.length - 1][1];
    };
  }
  // a damped spring let go at t0 from value a (settling), or kicked at t0 (wob, starts at 0)
  const settle = (t, t0, a, hz, dec) => (t < t0 ? a : a * Math.exp(-dec * (t - t0) / 1000) * Math.cos(2 * Math.PI * hz * (t - t0) / 1000));
  const wob = (t, t0, a, hz, dec) => (t < t0 ? 0 : a * Math.exp(-dec * (t - t0) / 1000) * Math.sin(2 * Math.PI * hz * (t - t0) / 1000));
  const bump = (t, t0, w) => (t <= t0 || t >= t0 + w ? 0 : Math.pow(Math.sin(Math.PI * (t - t0) / w), 2));
  const win = (t, a, b, c, d) => (t <= a || t >= d ? 0 : t < b ? MK_E.s((t - a) / (b - a)) : t <= c ? 1 : MK_E.s((d - t) / (d - c)));
  const blinkAt = (t, t0) => (t < t0 || t > t0 + 240 ? 1 : kf([[t0, 1], [t0 + 70, 0.08, "i"], [t0 + 110, 0.08, "l"], [t0 + 240, 1, "o"]])(t));
  // one jump: crouch for 140 ms before T, in the air for A ms on a parabola of height H, land at T + A and settle.
  // Squash and stretch keep the body's area (sx = 1 / sy).
  function jump(t, T, A, H, q) {
    q = q || 1;
    const air = (u) => 1 + 0.12 * q * Math.pow(1 - u, 2);
    let y = 0, sy = 1;
    if (t >= T - 140 && t < T) sy = 1 - 0.14 * q * MK_E.o((t - T + 140) / 140);
    else if (t >= T && t < T + A) {
      const u = (t - T) / A;
      y = -H * 4 * u * (1 - u);
      sy = t < T + 70 ? 1 - 0.14 * q + (air(70 / A) - 1 + 0.14 * q) * MK_E.o((t - T) / 70) : air(u);
    } else if (t >= T + A) sy = 1 - 0.24 * q * Math.exp(-7 * (t - T - A) / 1000) * Math.sin(2 * Math.PI * 4 * (t - T - A) / 1000);
    return { y, sy };
  }
  const sq = (sy) => ({ sy, sx: 1 / sy });
  // eyes closed in a happy smile between a and d (fading over a..b and c..d)
  function smile(tr, a, b, c, d) {
    const w = (t) => win(t, a, b, c, d), mix = (own, f) => (t) => Object.assign({}, own ? own(t) : {}, f(t));
    tr.eyeL = mix(tr.eyeL, (t) => ({ o: 1 - w(t) })); tr.eyeR = mix(tr.eyeR, (t) => ({ o: 1 - w(t) }));
    tr.cheerL = tr.cheerR = (t) => ({ o: w(t) });
    return tr;
  }
  function waveArm(t, a, n, amp) { // raise, n swings, lower
    const len = n * 380;
    if (t < a || t > a + len + 500) return 0;
    const up = kf([[a, 0], [a + 220, -10, "o"]])(t), down = t > a + len ? MK_E.io(Math.min(1, (t - a - len) / 280)) : 0;
    return (up + amp * Math.sin(2 * Math.PI * (t - a - 120) / 380) * win(t, a + 100, a + 260, a + len - 60, a + len + 120)) * (1 - down);
  }

  const mkTwitch = (t) => (t < 60 ? 17 * MK_E.o(t / 60) : settle(t, 60, 17, 6.5, 7)) + wob(t, 420, 9, 6, 8); // flick out, settle, a smaller second flick
  /* ---- mascot motion: the acts. Each returns { d: ms, t: { part: (ms) => pose } }. Units are drawing units and degrees. ---- */
  const MK_ACTS = {
    blink: () => ({ d: 260, t: { eyeL: (t) => ({ sy: blinkAt(t, 0) }), eyeR: (t) => ({ sy: blinkAt(t, 0) }) } }),
    blink2: () => ({ d: 600, t: { eyeL: (t) => ({ sy: blinkAt(t, 0) * blinkAt(t, 320) }), eyeR: (t) => ({ sy: blinkAt(t, 0) * blinkAt(t, 320) }) } }),
    earTwitchL: () => ({ d: 1100, t: { earL: (t) => ({ r: -mkTwitch(t) }) } }),
    earTwitchR: () => ({ d: 1100, t: { earR: (t) => ({ r: mkTwitch(t) }) } }),
    earsFlick: () => {
      const e = (t, t0) => (t < t0 + 70 ? 15 * MK_E.o(Math.max(0, t - t0) / 70) : settle(t, t0 + 70, 15, 5.5, 6.5));
      return { d: 1100, t: { earL: (t) => ({ r: -e(t, 0) }), earR: (t) => ({ r: e(t, 60) }), face: (t) => ({ y: -4 * bump(t, 0, 300) }) } };
    },
    tailSwish: () => {
      const r = kf([[0, 0], [280, -24], [640, 18], [1000, -8], [1350, 3], [1600, 0]]);
      return { d: 1600, t: { tail: (t) => ({ r: r(t) }), body: (t) => ({ r: -0.06 * r(t - 120) }) } };
    },
    tailCurl: () => {
      const up = kf([[0, 0], [450, 34], [950, 30, "l"], [1060, -12, "o"]]);
      return { d: 2300, t: { tail: (t) => ({ r: t < 1060 ? up(t) : settle(t, 1060, -12, 2.4, 4.6), s: 1 - 0.08 * win(t, 0, 450, 950, 1100) }) } };
    },
    leafFlutter: () => ({ d: 1700, t: {
      leaf: (t) => ({ r: wob(t, 80, 15, 4.2, 2.6) }),
      lookL: (t) => ({ x: -12 * win(t, 0, 260, 1150, 1500), y: -20 * win(t, 0, 260, 1150, 1500) }),
      lookR: (t) => ({ x: -12 * win(t, 0, 260, 1150, 1500), y: -20 * win(t, 0, 260, 1150, 1500) }),
      face: (t) => ({ y: -5 * win(t, 0, 300, 1100, 1500) })
    } }),
    look: () => {
      const x = kf([[0, 0], [240, -14], [950, -14, "l"], [1250, 22], [1900, 22, "l"], [2200, 0]]);
      const p = (t) => ({ x: x(t), y: 4 * Math.abs(x(t)) / 22 });
      return { d: 2300, t: { lookL: p, lookR: p, face: (t) => ({ x: x(t - 60) * 0.4 }), body: (t) => ({ r: x(t - 100) * 0.08 }) } };
    },
    tilt: () => {
      const r = kf([[0, 0], [420, 7, "io"], [1350, 7, "l"], [1700, 0, "io"]]);
      return { d: 2200, t: {
        body: (t) => ({ r: r(t) + wob(t, 1700, -1.6, 2.5, 5) }), face: (t) => ({ r: r(t - 60) * 0.5, y: -3 * win(t, 0, 400, 1300, 1700) }),
        earL: (t) => ({ r: (r(t - 120) - r(t)) * 1.6 }), earR: (t) => ({ r: (r(t - 120) - r(t)) * 1.6 + 6 * win(t, 300, 500, 1200, 1500) }),
        lookL: (t) => ({ y: -8 * win(t, 200, 500, 1200, 1600) }), lookR: (t) => ({ y: -8 * win(t, 200, 500, 1200, 1600) })
      } };
    },
    hop: () => ({ d: 1300, t: { hop: (t) => ({ y: jump(t, 160, 440, 150).y }), body: (t) => sq(jump(t, 160, 440, 150).sy) } }),
    yawn: () => {
      const st = kf([[0, 1], [700, 1.07], [1500, 1.07, "l"], [1900, 0.97], [2250, 1.01], [2600, 1]]);
      const open = (t) => win(t, 420, 560, 1650, 1820);
      return { d: 2700, t: smile({
        body: (t) => sq(st(t)), face: (t) => ({ y: -8 * win(t, 300, 700, 1500, 1900) }),
        mouth: (t) => ({ o: 1 - open(t) }), mouthO: (t) => ({ o: open(t), s: 0.35 + 0.8 * MK_E.o(win(t, 420, 900, 1500, 1820)) }),
        arm: (t) => ({ r: kf([[0, 0], [700, -26], [1500, -28, "l"], [1900, 5], [2350, 0]])(t) }),
        earL: (t) => ({ r: -7 * win(t, 400, 800, 1500, 1900) }), earR: (t) => ({ r: 7 * win(t, 400, 800, 1500, 1900) })
      }, 350, 560, 1700, 1950) };
    },
    wave: () => ({ d: 2100, t: { arm: (t) => ({ r: waveArm(t, 0, 4, 13) }), body: (t) => ({ r: -1.2 * win(t, 0, 300, 1500, 1900) }), face: (t) => ({ r: -2 * win(t, 0, 300, 1500, 1900) }) } }),
    shimmy: () => {
      const e = (t) => win(t, 0, 250, 1000, 1350), s = (t) => Math.sin(2 * Math.PI * 3.4 * t / 1000);
      return { d: 1450, t: { body: (t) => ({ r: 5 * s(t) * e(t) }), hop: (t) => ({ x: -9 * s(t - 40) * e(t) }), tail: (t) => ({ r: -12 * s(t - 90) * e(t) }), arm: (t) => ({ r: 6 * s(t - 70) * e(t) }) } };
    },
    sniff: () => {
      const p = (t) => bump(t, 150, 130) + bump(t, 330, 130) + bump(t, 510, 130) + 0.6 * bump(t, 900, 140);
      return { d: 1300, t: {
        nose: (t) => ({ s: 1 + 0.18 * p(t) }), mouth: (t) => ({ y: -3 * p(t) }), face: (t) => ({ y: -5 * win(t, 0, 200, 800, 1150) - 2 * p(t) }),
        body: (t) => ({ r: 1.6 * win(t, 0, 250, 800, 1150) }), eyeL: (t) => ({ sy: 1 - 0.1 * win(t, 100, 250, 700, 1000) }), eyeR: (t) => ({ sy: 1 - 0.1 * win(t, 100, 250, 700, 1000) })
      } };
    },
    nod: () => {
      const shut = (t) => win(t, 300, 700, 2350, 2470);
      const fy = kf([[0, 0], [700, 6], [1300, 4], [1900, 18], [2350, 20, "l"], [2470, -7, "o"], [2800, 0]]);
      return { d: 3200, t: {
        eyeL: (t) => ({ o: 1 - shut(t) }), eyeR: (t) => ({ o: 1 - shut(t) }), sleepL: (t) => ({ o: shut(t) }), sleepR: (t) => ({ o: shut(t) }),
        face: (t) => ({ y: fy(t) }), body: (t) => ({ sy: 1 - 0.03 * win(t, 300, 1000, 2300, 2500), sx: 1 + 0.03 * win(t, 300, 1000, 2300, 2500), r: 1.5 * win(t, 300, 1200, 2300, 2500) }),
        earL: (t) => ({ r: -8 * win(t, 400, 1500, 2300, 2420) + wob(t, 2420, -10, 5, 6) }), earR: (t) => ({ r: 8 * win(t, 400, 1500, 2300, 2420) + wob(t, 2420, 10, 5, 6) })
      } };
    },
    squint: () => ({ d: 1900, t: smile({
      body: (t) => sq(1 + 0.03 * win(t, 150, 450, 1300, 1700)), face: (t) => ({ y: -4 * win(t, 150, 450, 1300, 1700) }),
      earL: (t) => ({ r: -5 * win(t, 150, 450, 1300, 1700) }), earR: (t) => ({ r: 5 * win(t, 150, 450, 1300, 1700) })
    }, 180, 360, 1350, 1560) }),
    wink: () => {
      const w = (t) => win(t, 140, 250, 680, 820);
      return { d: 1150, t: { eyeR: (t) => ({ o: 1 - w(t) }), cheerR: (t) => ({ o: w(t) }), body: (t) => ({ r: 3 * win(t, 0, 260, 650, 1000) }), face: (t) => ({ r: 2 * win(t, 0, 260, 650, 1000) }), earR: (t) => ({ r: wob(t, 160, 8, 6, 7) }) } };
    },

    // tap reactions (cycled)
    boing: () => ({ d: 1350, t: smile({
      hop: (t) => ({ y: jump(t, 140, 420, 180, 1.1).y, r: kf([[0, 0], [300, -6], [560, 3], [800, 0]])(t) }), body: (t) => sq(jump(t, 140, 420, 180, 1.1).sy)
    }, 90, 200, 820, 1000) }),
    roll: () => {
      const r = kf([[0, 0], [230, -12, "o"], [870, 360, "io"]]);
      return { d: 1600, t: smile({
        hop: (t) => ({ y: jump(t, 250, 620, 170).y, r: r(t) }), body: (t) => sq(jump(t, 250, 620, 170, 1.1).sy)
      }, 220, 330, 950, 1150) };
    },
    spin: () => ({ d: 1500, t: smile({
      hop: (t) => ({ y: jump(t, 200, 560, 200).y, ry: kf([[0, 0], [230, 0], [760, 360, "io"]])(t) }), body: (t) => sq(jump(t, 200, 560, 200, 1.1).sy)
    }, 150, 260, 900, 1100) }),
    purr: () => {
      const e = (t) => win(t, 0, 220, 1250, 1600);
      return { d: 1700, t: smile({
        body: (t) => ({ r: 2.2 * Math.sin(2 * Math.PI * 9 * t / 1000) * e(t), sy: 1 - 0.03 * e(t), sx: 1 + 0.03 * e(t) }),
        face: (t) => ({ y: 3 * e(t) }), earL: (t) => ({ r: -7 * e(t) }), earR: (t) => ({ r: 7 * e(t) }),
        tail: (t) => ({ r: 16 * Math.sin(2 * Math.PI * 1.1 * t / 1000) * e(t) })
      }, 80, 220, 1300, 1550) };
    },
    startle: () => {
      const wide = kf([[0, 1], [80, 1.18, "o"], [620, 1.14, "l"], [800, 1, "io"]]);
      const oh = (t) => win(t, 40, 100, 600, 760);
      return { d: 1900, t: smile({
        hop: (t) => ({ y: kf([[0, 0], [100, -75, "o"], [330, 0, "i"]])(t) }),
        body: (t) => sq(t < 330 ? kf([[0, 1], [80, 1.14, "o"], [330, 1.02]])(t) : 1 - 0.26 * Math.exp(-7 * (t - 330) / 1000) * Math.sin(2 * Math.PI * 4 * (t - 330) / 1000)),
        eyeL: (t) => ({ s: wide(t) }), eyeR: (t) => ({ s: wide(t) }),
        mouth: (t) => ({ o: 1 - oh(t) }), mouthO: (t) => ({ o: oh(t), s: 0.55 }),
        tail: (t) => ({ s: 1 + 0.14 * win(t, 0, 90, 500, 900), r: 10 * win(t, 0, 90, 500, 900) })
      }, 820, 950, 1450, 1650) };
    },

    // moments
    enter: () => {
      const s = kf([[0, 0.25], [380, 1.08, "o"], [560, 0.96], [760, 1]]);
      return { d: 900, from: true, t: {
        hop: (t) => ({ s: s(t), y: 400 * (1 - s(t)), o: kf([[0, 0], [150, 1, "o"]])(t) }),
        shadowI: (t) => ({ s: kf([[0, 0.2], [380, 1.05, "o"], [620, 1]])(t), o: kf([[0, 0], [200, 1, "o"]])(t) })
      } };
    },
    greet: () => ({ d: 2600, t: smile({
      arm: (t) => ({ r: waveArm(t, 0, 5, 15) }), body: (t) => ({ r: -2 * win(t, 0, 300, 1900, 2400) }), face: (t) => ({ r: -2.5 * win(t, 0, 300, 1900, 2400) }),
      earR: (t) => ({ r: wob(t, 250, 9, 5, 5) })
    }, 300, 480, 1900, 2150) }),
    ready: () => ({ d: 800, t: {
      body: (t) => sq(kf([[0, 1], [110, 0.9, "o"], [260, 1.06], [450, 0.98], [650, 1]])(t)),
      eyeL: (t) => ({ s: 1 + 0.12 * win(t, 0, 90, 400, 650) }), eyeR: (t) => ({ s: 1 + 0.12 * win(t, 0, 90, 400, 650) }),
      earL: (t) => ({ r: -10 * win(t, 0, 90, 300, 600) }), earR: (t) => ({ r: 10 * win(t, 0, 90, 300, 600) }), hop: (t) => ({ y: -40 * bump(t, 150, 400) })
    } }),
    talk: (o) => {
      const d = Math.max(900, (o && o.d) || 1600), syl = [];
      for (let t = 0; t < d - 400; t += 230 + (syl.length % 3) * 40) syl.push(t);
      const m = (t) => syl.reduce((a, t0) => a + bump(t, t0, 200), 0);
      return { d, t: {
        mouth: (t) => ({ o: 1 - Math.min(1, m(t) * 1.6) }), mouthO: (t) => ({ o: Math.min(1, m(t) * 1.6), s: 0.4 + 0.25 * m(t) }),
        face: (t) => ({ y: -4 * m(t) }), body: (t) => sq(1 + 0.025 * m(t))
      } };
    },
    perfect: () => ({ d: 2900, t: smile({
      hop: (t) => ({ y: jump(t, 200, 400, 150).y + jump(t, 800, 400, 150).y + jump(t, 1440, 560, 220).y, ry: kf([[0, 0], [1460, 0, "l"], [1980, 360]])(t) }),
      body: (t) => sq(jump(t, 200, 400, 150).sy * jump(t, 800, 400, 150).sy * jump(t, 1440, 560, 220, 1.1).sy),
      arm: (t) => ({ r: waveArm(t, 150, 3, 14) })
    }, 0, 160, 2300, 2600) }),
    good: () => ({ d: 2500, t: smile({
      hop: (t) => ({ y: jump(t, 160, 380, 110).y }), body: (t) => sq(jump(t, 160, 380, 110).sy),
      face: (t) => ({ y: 7 * (bump(t, 900, 260) + bump(t, 1180, 260)) }), arm: (t) => ({ r: waveArm(t, 800, 3, 12) })
    }, 820, 980, 1900, 2150) }),
    low: () => {
      const droop = (t) => win(t, 0, 450, 850, 1050);
      return { d: 2900, t: smile({
        body: (t) => { const j = jump(t, 1180, 320, 90); return { sy: (1 - 0.06 * droop(t)) * j.sy, sx: (1 + 0.05 * droop(t)) / j.sy }; },
        hop: (t) => ({ y: jump(t, 1180, 320, 90).y }), face: (t) => ({ y: 12 * droop(t) }),
        earL: (t) => ({ r: -16 * droop(t) }), earR: (t) => ({ r: 16 * droop(t) }), tail: (t) => ({ r: -10 * droop(t) }),
        lookL: (t) => ({ y: 14 * droop(t) }), lookR: (t) => ({ y: 14 * droop(t) }), arm: (t) => ({ r: 8 * droop(t) + waveArm(t, 1650, 2, 12) })
      }, 1550, 1700, 2350, 2600) };
    },
    dance: () => {
      const J = [[150, 360, 110], [560, 360, 110], [970, 360, 110], [1380, 360, 110]], side = (t) => kf([[0, 0], [300, -26], [710, 26], [1120, -26], [1530, 26], [1800, 0]])(t);
      const all = (t) => J.reduce((a, [T, A, H]) => { const j = jump(t, T, A, H); return { y: a.y + j.y, sy: a.sy * j.sy }; }, { y: 0, sy: 1 });
      return { d: 3300, t: smile({
        hop: (t) => ({ y: all(t).y + jump(t, 2050, 600, 230).y, x: side(t), r: side(t - 60) * 0.35, ry: kf([[0, 0], [2080, 0, "l"], [2640, 360]])(t) }),
        body: (t) => sq(all(t).sy * jump(t, 2050, 600, 230, 1.1).sy), arm: (t) => ({ r: waveArm(t, 100, 5, 15) }), tail: (t) => ({ r: -side(t - 120) * 0.5 })
      }, 0, 150, 2900, 3200) };
    }
  };
  // idle acts the scheduler picks from, with weights
  const MK_IDLE = { blink2: 3, earTwitchL: 1.5, earTwitchR: 1.5, earsFlick: 2, tailSwish: 3, tailCurl: 2, leafFlutter: 2, look: 3, tilt: 2, hop: 1, yawn: 1, wave: 2, shimmy: 1, sniff: 2, nod: 3, squint: 2, wink: 1 };
  const MK_TAPS = ["boing", "roll", "purr", "spin", "startle"];
  // parts that swing after the body moves (overlapping action): [up-down gain, turn gain, Hz, damping]
  const MK_FOLLOW = { earL: [0.24, 0.4, 4.5, 0.22], earR: [-0.24, 0.4, 4.5, 0.22], leaf: [0.2, 0.35, 3.2, 0.18], tail: [0.16, 0.3, 2.6, 0.25] };

  /* ---- mascot motion: playing acts ---- */
  const mkRigs = new Set();
  let mkIO = null;
  function mkT(v, k, d3, size) {
    const sx = (v.s == null ? 1 : v.s) * (v.sx == null ? 1 : v.sx), sy = (v.s == null ? 1 : v.s) * (v.sy == null ? 1 : v.sy);
    return (d3 ? "perspective(" + size * 5 + "px) " : "") + "translate(" + ((v.x || 0) * k).toFixed(2) + "px," + ((v.y || 0) * k).toFixed(2) + "px) rotate(" + (v.r || 0).toFixed(2) + "deg)" +
      (d3 ? " rotateY(" + (v.ry || 0).toFixed(2) + "deg)" : "") + " scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
  }
  // follow-through: a damped spring per loose part, pushed by how fast the body speeds up, lands and turns
  function mkFollow(tr, d) {
    if (!tr.hop && !tr.body) return;
    const dt = 5, s = dt / 1000, path = [];
    for (let t = -dt; t <= d + 2 * dt; t += dt) {
      const c = Math.max(0, Math.min(d, t)), h = tr.hop ? tr.hop(c) : {}, b = tr.body ? tr.body(c) : {};
      const sy = (b.sy == null ? 1 : b.sy) * (b.s == null ? 1 : b.s);
      path.push([(h.y || 0) + (1 - sy) * 700, (h.r || 0) + (b.r || 0)]);
    }
    Object.keys(MK_FOLLOW).forEach((n) => {
      const [gv, gr, hz, z] = MK_FOLLOW[n], w = 2 * Math.PI * hz, out = [];
      let th = 0, v = 0, big = 0;
      for (let i = 1; i < path.length - 1; i++) {
        const ay = (path[i - 1][0] - 2 * path[i][0] + path[i + 1][0]) / (s * s), ar = (path[i - 1][1] - 2 * path[i][1] + path[i + 1][1]) / (s * s);
        v += (-w * w * th - 2 * z * w * v + gv * ay - gr * ar) * s;
        th = Math.max(-24, Math.min(24, th + v * s));
        out.push(th); big = Math.max(big, Math.abs(th));
      }
      if (big < 0.3) return;
      const own = tr[n];
      tr[n] = (t) => { const p = own ? Object.assign({}, own(t)) : {}; p.r = (p.r || 0) + out[Math.min(out.length - 1, Math.round(t / dt))]; return p; };
    });
  }
  // turn an act into keyframes for each part. Built once per act, size and mood, then reused.
  const mkCache = new Map();
  function mkBuild(name, opt, size, cheer) {
    const key = name + "|" + size + "|" + cheer;
    if (!opt && mkCache.has(key)) return mkCache.get(key);
    const spec = MK_ACTS[name](opt), d = spec.d, tr = Object.assign({}, spec.t), k = size / 120 * MK_S, out = { d, parts: [] };
    mkFollow(tr, d);
    if (tr.hop && !tr.shadowI) {
      const h = tr.hop;
      tr.shadowI = (t) => { const l = Math.min(1, Math.max(0, -(h(t).y || 0)) / 420); return { s: 1 - 0.42 * l, o: 1 - 0.5 * l }; };
    }
    const times = [];
    for (let t = 0; t < d; t += 30) times.push(t);
    times.push(d);
    // ease in from rest over the first 60 ms (unless the act starts away from rest) and back to rest over the last 120 ms
    const weight = (t) => Math.min(spec.from ? 1 : MK_E.s(Math.min(1, t / 60)), spec.hold ? 1 : MK_E.s(Math.min(1, (d - t) / 120)));
    out.hold = !!spec.hold; // a held act keeps its last pose (a knocked-out fighter stays down)
    Object.keys(tr).forEach((pn) => {
      const rest = MK_SHOW[pn] ? (cheer && /^cheer/.test(pn) ? 1 : 0) : 1;
      const vals = times.map((t) => tr[pn](t) || {});
      const hasT = vals.some((v) => v.x || v.y || v.r || v.ry || v.s != null || v.sx != null || v.sy != null), hasO = vals.some((v) => v.o != null);
      const d3 = vals.some((v) => v.ry);
      // whole turns end where they started: drop the turns once complete, with a seamless double key
      const dup = {};
      ["r", "ry"].forEach((key) => {
        const turns = Math.round((vals[vals.length - 1][key] || 0) / 360);
        if (!turns) return;
        const i = vals.findIndex((v, j) => vals.slice(j).every((w) => Math.abs((w[key] || 0) - 360 * turns) < 90));
        vals.forEach((v, j) => { if (j >= i) { if (j === i) dup[j] = Object.assign({}, v); v[key] -= 360 * turns; } });
      });
      const frame = (v, t) => {
        const f = { offset: t / d }, w = weight(t);
        if (hasT) {
          const o = {};
          ["x", "y", "r", "ry"].forEach((q) => { if (v[q]) o[q] = v[q] * w; });
          ["s", "sx", "sy"].forEach((q) => { if (v[q] != null) o[q] = 1 + (v[q] - 1) * w; });
          f.transform = mkT(o, k, d3, size);
        }
        if (hasO) {
          const o = v.o == null ? 1 : v.o, shown = MK_SHOW[pn] ? Math.max(rest, o) : Math.min(rest, o);
          f.opacity = +(rest + (shown - rest) * w).toFixed(3);
        }
        return f;
      };
      const frames = [];
      times.forEach((t, j) => { if (dup[j]) frames.push(frame(dup[j], t)); frames.push(frame(vals[j], t)); });
      // a held pose needs only its first and last key
      const same = (a, b) => a.transform === b.transform && a.opacity === b.opacity;
      const keep = frames.filter((f, j) => j === 0 || j === frames.length - 1 || !(same(f, frames[j - 1]) && same(f, frames[j + 1])));
      if (keep.length > 2 || !same(keep[0], keep[keep.length - 1])) out.parts.push({ pn, frames: keep, hasT, hasO });
    });
    if (!opt) mkCache.set(key, out);
    return out;
  }
  function mkPlay(rig, name, opt) {
    if (!MK_ACTS[name] || !rig || reduceMotion || rig.held) return 0;
    const act = mkBuild(name, opt, rig.size, rig.root.classList.contains("cheer")), d = act.d;
    act.parts.forEach(({ pn, frames, hasT, hasO }) => {
      (rig.parts[pn] || []).forEach((el) => {
        const old = rig.anims.get(el);
        let fr = frames;
        if (old && old.playState === "running") {
          // an act is still moving this part: start from where it is now instead of jumping
          const cs = getComputedStyle(el), first = { offset: 0 };
          if (hasT) first.transform = cs.transform;
          if (hasO) first.opacity = cs.opacity;
          fr = [first].concat(frames.filter((f) => f.offset * d >= 120));
        }
        if (old) old.cancel();
        const a = el.animate(fr, { duration: d, easing: "linear", fill: act.hold ? "forwards" : "none" });
        rig.anims.set(el, a);
        a.onfinish = () => { if (!act.hold && rig.anims.get(el) === a) rig.anims.delete(el); };
      });
    });
    if (act.hold) rig.held = true; // nothing plays over a held pose
    rig.busy = Math.max(rig.busy, performance.now() + (act.hold ? 1e9 : d));
    return d;
  }
  // build the likely acts ahead of time, one per idle moment, so starting one costs almost nothing
  function mkWarm(rig) {
    const todo = Object.keys(MK_IDLE).concat(MK_TAPS, ["blink"]).filter((n) => !mkCache.has(n + "|" + rig.size + "|" + rig.root.classList.contains("cheer")));
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    const next = () => { if (!todo.length || !rig.root.isConnected) return; mkBuild(todo.shift(), null, rig.size, rig.root.classList.contains("cheer")); idle(next); };
    idle(next);
  }
  function mkSeq(rig, names) {
    let at = 0;
    names.forEach((n) => {
      if (!at) { at = mkPlay(rig, n) - 120; return; }
      setTimeout(() => { if (rig.root.isConnected) mkPlay(rig, n); }, at);
      at += (MK_ACTS[n] ? MK_ACTS[n]().d : 0) - 120;
    });
    return at;
  }

  /* ---- mascot motion: idle life, the scheduler, and only while on screen ---- */
  function mkIdle(rig) {
    const k = rig.k, loop = (pn, a, b, ms, delay) => rig.parts[pn].forEach((el) => rig.idle.push(el.animate([{ transform: a }, { transform: b }],
      { duration: ms, delay: delay || 0, iterations: Infinity, direction: "alternate", easing: "cubic-bezier(.45, 0, .55, 1)" })));
    loop("breath", "translate(0px,0px) scale(1,1)", "translate(0px," + (-12 * k).toFixed(2) + "px) scale(.99,1.02)", 1700);
    loop("shadowI", "scale(1,1)", "scale(.93,.93)", 1700);
    loop("tailI", "rotate(-3deg)", "rotate(5deg)", 1300, -450);
    loop("leafI", "rotate(-3deg)", "rotate(4deg)", 1550, -800);
  }
  function mkSchedule(rig, wait) {
    clearTimeout(rig.timer);
    if (rig.on) rig.timer = setTimeout(() => mkTick(rig), wait != null ? wait : 3000 + Math.random() * 4000);
  }
  function mkTick(rig) {
    if (!rig.root.isConnected) return mkDrop(rig);
    if (!rig.on) return;
    const now = performance.now();
    if (now < rig.busy) return mkSchedule(rig, rig.busy - now + 800 + Math.random() * 1500);
    const h = new Date().getHours(), late = h >= 22 || h < 5, cheer = rig.root.classList.contains("cheer");
    const pool = Object.keys(MK_IDLE).filter((n) => n !== rig.last && (n !== "nod" || late) && !(cheer && /^(look|squint|wink|nod|sniff)$/.test(n)));
    let r = Math.random() * pool.reduce((a, n) => a + MK_IDLE[n], 0), name = pool[0];
    for (const n of pool) { r -= MK_IDLE[n]; if (r <= 0) { name = n; break; } }
    rig.last = name;
    const d = mkPlay(rig, name);
    mkSchedule(rig, Math.max(d + 900, 3000 + Math.random() * 4000));
  }
  function mkBlink(rig) {
    clearTimeout(rig.blinkT);
    if (!rig.on) return;
    rig.blinkT = setTimeout(() => {
      if (!rig.root.isConnected) return mkDrop(rig);
      if (performance.now() > rig.busy && !rig.root.classList.contains("cheer")) mkPlay(rig, Math.random() < 0.8 ? "blink" : "blink2");
      mkBlink(rig);
    }, 2400 + Math.random() * 3600);
  }
  function mkActive(rig, on) {
    on = !!on && document.visibilityState === "visible";
    if (rig.on === on) return;
    rig.on = on;
    if (on) { rig.idle.forEach((a) => a.play()); mkSchedule(rig); mkBlink(rig); }
    else { clearTimeout(rig.timer); clearTimeout(rig.blinkT); rig.idle.forEach((a) => a.pause()); }
  }
  function mkDrop(rig) {
    mkActive(rig, false);
    rig.anims.forEach((a) => a.cancel());
    rig.idle.forEach((a) => a.cancel());
    if (mkIO) mkIO.unobserve(rig.root);
    mkRigs.delete(rig);
    rig.root.mk = null;
  }
  // bring one cat to life; first: an act or a list of acts to open with
  function mkMount(root, first) {
    mkRigs.forEach((r) => { if (!r.root.isConnected) mkDrop(r); });
    if (!root || reduceMotion || !root.animate || !root.classList.contains("mascot")) return;
    const size = parseFloat(root.style.width) || 112, parts = {};
    ["shadowI", "hop", "feet", "breath", "body", "tailI", "tail", "earL", "earR", "arm", "leafI", "leaf", "face", "eyeL", "eyeR", "lookL", "lookR",
      "pupilL", "pupilR", "cheerL", "cheerR", "sleepL", "sleepR", "mouth", "mouthO", "nose", "armL", "squL", "squR", "spinL", "spinR", "exL", "exR", "browL", "browR"].forEach((n) => { parts[n] = Array.from(root.querySelectorAll(".mk-" + n)); });
    const rig = { root, parts, size, k: size / 120 * MK_S, anims: new Map(), idle: [], on: false, busy: 0, last: "", taps: Math.floor(Math.random() * MK_TAPS.length), look: { x: 0, y: 0 } };
    root.mk = rig;
    mkRigs.add(rig);
    mkIdle(rig);
    rig.idle.forEach((a) => a.pause());
    if (!mkIO) {
      mkIO = new IntersectionObserver((list) => list.forEach((e) => { const r = e.target.mk; if (r) { r.seen = e.isIntersecting; if (!e.target.isConnected) mkDrop(r); else mkActive(r, r.seen); } }));
      document.addEventListener("visibilitychange", () => mkRigs.forEach((r) => mkActive(r, r.seen)));
    }
    mkIO.observe(root);
    rig.idle.forEach((a) => a.play());
    if (first) mkSeq(rig, [].concat(first));
    setTimeout(() => mkWarm(rig), 1500);
  }
  // the Today cat: pops in, and waves hello the first time each day
  function mkToday(root, met) {
    let hello = false;
    try { hello = localStorage.getItem("shuoba.cat") !== dayKey(); if (hello) localStorage.setItem("shuoba.cat", dayKey()); } catch (e) { /* optional */ }
    mkMount(root, ["enter"].concat(met ? ["boing"] : [], hello ? ["greet"] : []));
  }
  // the result screen: a reaction that fits the score
  function mkResult(o) {
    const t = (o.tiles || []).find((x) => /^(Score|First try|Quiz)$/.test(x[0]));
    let pct = -1;
    if (t) { const m = String(t[1]).match(/(\d+)\s*\/\s*(\d+)/), p = String(t[1]).match(/(\d+)\s*%/); pct = m && +m[2] ? m[1] / m[2] * 100 : p ? +p[1] : -1; }
    if (pct < 0) return o.mood === "cheer" && /best|perfect/i.test(o.title || "") ? "perfect" : "good";
    return pct >= 90 ? "perfect" : pct >= 60 ? "good" : "low";
  }
  function mkHero(name) { const r = $("heroMascot").firstElementChild; if (r && r.mk) mkPlay(r.mk, name); }

  // tap the cat: it reacts (a different way each time) and, on the Today screen, says something in Mandarin
  const SAYINGS = [
    ["加油！", "Jiāyóu!", "You can do it!"], ["你好！", "Nǐ hǎo!", "Hello!"], ["喵！", "Miāo!", "Meow!"],
    ["很棒！", "Hěn bàng!", "Great job!"], ["慢慢来。", "Mànmàn lái.", "Take your time."],
    ["别放弃！", "Bié fàngqì!", "Don't give up!"], ["再来一次！", "Zài lái yí cì!", "One more time!"],
    ["今天也要加油！", "Jīntiān yě yào jiāyóu!", "Keep it up today too!"]
  ];
  let sayTimer = 0;
  function pet(node) {
    const rig = node.mk;
    let d = 0;
    if (rig) { d = mkPlay(rig, MK_TAPS[rig.taps++ % MK_TAPS.length]); mkSchedule(rig, d + 2500 + Math.random() * 3000); }
    else { node.classList.remove("pet"); void node.offsetWidth; node.classList.add("pet"); clearTimeout(node.petTimer); node.petTimer = setTimeout(() => node.classList.remove("pet"), 1200); }
    sfx("pet"); buzz(10);
    if (!node.parentNode || node.parentNode.id !== "heroMascot") return;
    const s = pick(SAYINGS), box = $("heroSay");
    box.innerHTML = "";
    box.append(el("b", null, s[1]), el("span", null, s[2]));
    box.hidden = false;
    box.parentNode.classList.add("talking");
    speak(s[0], true);
    clearTimeout(sayTimer);
    if (rig) setTimeout(() => { if (!box.hidden && rig.on) mkPlay(rig, "talk", { d: 2600 - d }); }, Math.max(0, d - 250));
    sayTimer = setTimeout(() => { box.hidden = true; box.parentNode.classList.remove("talking"); }, 2600);
  }
  // the eyes follow your finger, eased in one animation-frame loop that stops when they settle
  const mkPtr = { x: 0, y: 0, t: -1e9 };
  let mkRaf = 0, mkLast = 0, mkBack = 0;
  function lookAt(e) {
    if (reduceMotion || !mkRigs.size) return;
    mkPtr.x = e.clientX; mkPtr.y = e.clientY; mkPtr.t = performance.now();
    if (!mkRaf) { mkLast = 0; mkRaf = requestAnimationFrame(mkLoop); }
  }
  function mkLoop(now) {
    const dt = mkLast ? Math.min(64, now - mkLast) : 16, fresh = now - mkPtr.t < 2500, a = 1 - Math.exp(-dt / 80);
    mkLast = now;
    let moving = false;
    mkRigs.forEach((rig) => {
      if (!rig.on || !rig.parts.pupilL.length) return;
      let tx = 0, ty = 0;
      if (fresh) {
        const r = rig.root.getBoundingClientRect(), dx = mkPtr.x - (r.left + r.width * 0.58), dy = mkPtr.y - (r.top + r.height * 0.44);
        const dd = Math.hypot(dx, dy) || 1, m = Math.min(1, dd / (r.width * 1.2)) * 24;
        tx = Math.max(-14, Math.min(22, dx / dd * m)); ty = dy / dd * m * 0.9; // the right eye has little room on its left
      }
      const L = rig.look;
      L.x += (tx - L.x) * a; L.y += (ty - L.y) * a;
      if (Math.abs(tx - L.x) > 0.05 || Math.abs(ty - L.y) > 0.05) moving = true; else { L.x = tx; L.y = ty; }
      const s = "translate(" + (L.x * rig.k).toFixed(2) + "px," + (L.y * rig.k).toFixed(2) + "px)";
      if (s !== L.s) { L.s = s; rig.parts.pupilL.concat(rig.parts.pupilR).forEach((p) => { p.style.transform = s; }); }
    });
    mkRaf = moving ? requestAnimationFrame(mkLoop) : 0;
    clearTimeout(mkBack);
    if (!moving && fresh) mkBack = setTimeout(() => { if (!mkRaf) { mkLast = 0; mkRaf = requestAnimationFrame(mkLoop); } }, 2510 - (now - mkPtr.t));
  }

  /* ---------------- storage ---------------- */
  function defaultState() {
    return {
      version: 2,
      progress: {},      // id -> { box, due, got, missed, seen, at }
      custom: [],        // user phrases
      settings: { goal: 15, filter: "all", level: 0, src: "all", sound: true, hanzi: true, tones: true, lib: "mine", typing: true, wtopic: "", wlist: "new", wlevel: 1 },
      daily: {},         // "YYYY-MM-DD" -> seconds practiced
      metDays: [],       // days the goal was reached
      dialogs: {},       // dialogue id -> times completed
      game: { best: 0, stage: 0, plays: 0, rush: 0 }, // Climb and Duel records (duel, st and pw once played; rush, race, drop and ghost are from the removed games)
      words: {},         // word (characters) -> { box, due, seen, got, missed, known, flag, last, missAt }
      pat: {},           // pattern key -> { box, due, ok, seen, missed, missAt, last }
      dict: {},          // words and chunks the learner saved: characters -> [pinyin, short English, id of the phrase it came from]
      ch: {},            // "Which one?" questions: id -> [times right, times wrong, last asked]
      top: 0,            // the highest level points reached (see levelInfo); the rating starts from it
      rk: null,          // the rating (see the rank section): { r, g, d, seen, q, qd }
      resume: null,      // an unfinished card or word session, so it can be continued
      saved: { p: {}, w: {}, t: {} }, // saved phrases (id -> time), words (characters -> time) and starred patterns (key -> time)
      light: [],         // days that counted through a "light day" (5 cards)
      log: []            // finished sessions, newest last: { t, m (mode), n, r (right), x (missed keys) }
    };
  }
  let storageOk = true;
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      return normalize(JSON.parse(raw));
    } catch (e) {
      storageOk = false;
      return defaultState();
    }
  }
  function validPhrase(p) {
    return isObj(p) && typeof p.id === "string" && typeof p.hanzi === "string" && p.hanzi.trim() &&
      typeof p.pinyin === "string" && typeof p.english === "string" && CATEGORIES.includes(p.category);
  }
  function normalize(s) {
    const d = defaultState();
    if (!isObj(s)) return d;
    const out = {
      version: 2,
      progress: isObj(s.progress) ? s.progress : {},
      custom: Array.isArray(s.custom) ? s.custom.filter(validPhrase) : [],
      settings: Object.assign(d.settings, isObj(s.settings) ? s.settings : {}),
      daily: isObj(s.daily) ? s.daily : {},
      metDays: Array.isArray(s.metDays) ? s.metDays.filter((x) => typeof x === "string") : [],
      dialogs: isObj(s.dialogs) ? s.dialogs : {},
      game: d.game,
      words: isObj(s.words) ? s.words : {},
      pat: isObj(s.pat) ? s.pat : {},
      dict: isObj(s.dict) ? s.dict : {},
      ch: isObj(s.ch) ? s.ch : {},
      top: Number.isFinite(s.top) && s.top > 0 ? Math.floor(s.top) : 0,
      rk: isObj(s.rk) && Number.isFinite(s.rk.r) ? { r: Math.max(0, Math.floor(s.rk.r)), g: Number.isFinite(s.rk.g) ? Math.max(0, Math.min(7, Math.floor(s.rk.g))) : 0, d: typeof s.rk.d === "string" ? s.rk.d : "", seen: isObj(s.rk.seen) ? s.rk.seen : {}, q: isObj(s.rk.q) ? s.rk.q : {}, qd: Array.isArray(s.rk.qd) ? s.rk.qd.filter((x) => typeof x === "string") : [] } : null,
      resume: isObj(s.resume) && Array.isArray(s.resume.q || s.resume.items) ? s.resume : null,
      saved: { p: isObj(s.saved) && isObj(s.saved.p) ? s.saved.p : {}, w: isObj(s.saved) && isObj(s.saved.w) ? s.saved.w : {}, t: isObj(s.saved) && isObj(s.saved.t) ? s.saved.t : {} },
      light: Array.isArray(s.light) ? s.light.filter((x) => typeof x === "string") : [],
      log: Array.isArray(s.log) ? s.log.filter((x) => isObj(x) && Number.isFinite(x.t) && typeof x.m === "string").slice(-LOG_MAX) : []
    };
    out.log.forEach((x) => { if (!Array.isArray(x.x)) x.x = []; });
    Object.keys(out.words).forEach((h) => { const r = out.words[h]; if (!isObj(r) || !Number.isFinite(r.box)) delete out.words[h]; });
    Object.keys(out.pat).forEach((k) => { const r = out.pat[k]; if (!isObj(r) || !Number.isFinite(r.box)) delete out.pat[k]; });
    if (typeof out.settings.wtopic !== "string") out.settings.wtopic = "";
    if (![1, 2, 3, 4].includes(out.settings.wlevel)) out.settings.wlevel = 1;
    if (!["new", "learning", "known"].includes(out.settings.wlist)) out.settings.wlist = "new";
    if (isObj(s.game)) ["best", "stage", "plays", "rush", "race", "drop", "duel"].forEach((k) => { if (Number.isFinite(s.game[k]) && s.game[k] > 0) out.game[k] = Math.floor(s.game[k]); });
    if (isObj(s.game) && Array.isArray(s.game.st)) out.game.st = s.game.st.slice(0, 2000).map((x) => (x === 1 || x === 2 || x === 3 ? x : 0));
    if (isObj(s.game) && Array.isArray(s.game.pw)) out.game.pw = s.game.pw.filter((x) => typeof x === "string").slice(0, 2000);
    if (isObj(s.game) && Array.isArray(s.game.ghost)) out.game.ghost = s.game.ghost.filter((x) => Number.isFinite(x) && x >= 0).slice(0, 12);
    if (out.settings.filter !== "all" && !CATEGORIES.includes(out.settings.filter)) out.settings.filter = "all";
    if (![0, 1, 2, 3].includes(out.settings.level)) out.settings.level = 0;
    if (![10, 15, 20].includes(out.settings.goal)) out.settings.goal = 15;
    if (!["mine", "words", "saved", "all"].includes(out.settings.lib)) out.settings.lib = "mine";
    if (!SOURCES.some((x) => x[0] === out.settings.src)) out.settings.src = "all";
    out.custom.forEach((p) => { if (!p.tip && p.cantoneseNote) p.tip = p.cantoneseNote; if (!p.level) p.level = 1; });
    // carry progress over from first-release ids
    const byHanzi = {};
    STARTER_PHRASES.forEach((p) => { byHanzi[p.hanzi] = p.id; });
    Object.keys(LEGACY).forEach((old) => {
      if (!out.progress[old]) return;
      const id = byHanzi[LEGACY[old]];
      if (id && !out.progress[id]) out.progress[id] = out.progress[old];
      delete out.progress[old];
    });
    return out;
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      storageOk = true;
    } catch (e) {
      storageOk = false;
    }
    $("storageInfo").textContent = storageOk ? ""
      : "Progress is not being saved (private mode or full storage). Export a backup.";
  }

  let state = load();

  /* ---------------- dates ---------------- */
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function addDays(ts, n) { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); }

  /* ---------------- phrases ---------------- */
  let ALL = [];
  let MAP = new Map();
  function reindex() {
    ALL = STARTER_PHRASES.concat(state.custom);
    MAP = new Map(ALL.map((p) => [p.id, p]));
    chunkPool = null;
    patternCache = null;
  }
  function byId(id) { return MAP.get(id); }
  // the phrases a practice mode draws from: source (everything, saved, learned, struggles), then topic and level
  function sourceList(src) {
    src = src || state.settings.src;
    if (src === "saved") return savedPhrases();
    if (src === "learned") return learned();
    if (src === "trouble") return trouble();
    return ALL;
  }
  function filtered(src) {
    const f = state.settings.filter, lv = state.settings.level;
    return sourceList(src).filter((p) => (f === "all" || p.category === f) && (!lv || (p.level || 1) === lv));
  }
  function prog(id) {
    if (!state.progress[id]) state.progress[id] = { box: 0, due: 0, got: 0, missed: 0, seen: 0 };
    return state.progress[id];
  }
  function isLearned(p) { const pr = state.progress[p.id]; return !!(pr && pr.got > 0); }
  // every phrase you have got right at least once, newest first
  function learned() {
    return ALL.filter(isLearned).sort((a, b) => (state.progress[b.id].at || 0) - (state.progress[a.id].at || 0));
  }
  // the vocabulary inside those phrases
  function learnedWords(list) {
    const m = new Map();
    (list || learned()).forEach((p) => (p.words || []).forEach((w) => {
      if (m.has(w.h)) m.get(w.h).ids.push(p.id);
      else m.set(w.h, { h: w.h, p: w.p, e: w.e, ids: [p.id] });
    }));
    return [...m.values()];
  }
  function dueList(list) {
    const now = Date.now();
    return list.filter((p) => { const pr = state.progress[p.id]; return pr && pr.box > 0 && pr.due <= now; });
  }
  function isNew(p) { const pr = state.progress[p.id]; return !pr || pr.box === 0; }
  function seenRecently(rec) { return !!(rec && rec.last && Date.now() - rec.last < RECENT_MS); }

  /* ---------------- saved phrases and words ---------------- */
  function isSaved(kind, key) { return kind === "w" ? toLearn(key) : !!state.saved[kind][key]; }
  function savedPhrases() {
    const m = state.saved.p;
    return ALL.filter((p) => m[p.id]).sort((a, b) => m[b.id] - m[a.id]);
  }
  function toggleSaved(kind, key) {
    if (kind === "w") return toggleLearn(key); // words are not bookmarked: they go on the To learn list
    const m = state.saved[kind], on = !m[key];
    if (on) m[key] = Date.now(); else delete m[key];
    save();
    buzz(8);
    sfx(on ? "on" : "off");
    return on;
  }
  // a bookmark button that flips between saved and not saved
  function saveBtn(kind, key, cls) {
    const b = btn("icon-btn save-btn" + (cls ? " " + cls : ""));
    b.innerHTML = ICON.bookmark;
    const paint = () => {
      const on = isSaved(kind, key);
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
      b.setAttribute("aria-label", on ? "Saved. Tap to remove" : "Save");
    };
    b.onclick = (e) => { e.stopPropagation(); toggleSaved(kind, key); paint(); b.classList.remove("just"); void b.offsetWidth; b.classList.add("just"); };
    paint();
    return b;
  }

  /* ---------------- what you struggle with ---------------- */
  // every miss is remembered with its time; recent misses count most (half the weight after a week)
  function noteMiss(rec) {
    rec.missAt = (Array.isArray(rec.missAt) ? rec.missAt : []).concat(Date.now()).slice(-5);
  }
  function heat(rec) {
    if (!rec || !rec.missed) return 0;
    const now = Date.now();
    const recent = (rec.missAt || []).reduce((a, t) => a + Math.pow(0.5, (now - t) / (7 * 864e5)), 0);
    return (recent + rec.missed * 0.05) * (rec.box >= 4 ? 0.5 : 1);
  }
  function lastMiss(rec) { return rec && rec.missAt && rec.missAt.length ? rec.missAt[rec.missAt.length - 1] : 0; }
  // phrases you miss, hottest first
  function trouble() {
    return ALL.filter((p) => state.progress[p.id] && state.progress[p.id].missed > 0)
      .map((p) => [p, heat(state.progress[p.id])])
      .sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }
  function troubleWords() {
    return vocab().filter((w) => { const r = wrec(w.h); return r && r.missed > 0; })
      .map((w) => [w, heat(wrec(w.h))])
      .sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }
  function logSession(mode, n, right, missKeys) {
    if (!n) return;
    state.log.push({ t: Date.now(), m: mode, n, r: right, x: [...new Set(missKeys)].slice(0, 20) });
    if (state.log.length > LOG_MAX) state.log = state.log.slice(-LOG_MAX);
    save();
  }

  /* ---------------- segmentation (pinyin word -> hanzi chunk) ---------------- */
  const VOWELS = "aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";
  const VOWEL_RUN = new RegExp("[" + VOWELS + "]+", "g");
  const ERHUA = new RegExp("([^" + VOWELS + "]*)([" + VOWELS + "]+)(ng|n)?r$");
  const PUNCT = /[\p{P}\p{S}\s]/u;
  function syllableCount(word) {
    let n = 0;
    word.toLowerCase().split(/['’]/).forEach((part) => {
      if (!part) return;
      const runs = part.match(VOWEL_RUN);
      n += runs ? runs.length : 0;
      // erhua: final r that is not the bare syllable "er" (儿 is a written character)
      const m = part.match(ERHUA);
      if (m && !(m[1] === "" && /^[eēéěè]$/.test(m[2]) && !m[3] && runs.length === 1)) n += 1;
    });
    return n;
  }
  const segCache = new Map();
  // chunks: { text (characters), pinyin, raw (pinyin with its punctuation), end (a clause ends here) }
  function segment(p) {
    const key = p.hanzi + "|" + p.pinyin;
    if (segCache.has(key)) return segCache.get(key);
    const chars = Array.from(p.hanzi.normalize("NFC")).filter((c) => !PUNCT.test(c));
    const words = [];
    p.pinyin.normalize("NFC").split(/\s+/).forEach((raw) => {
      const w = raw.replace(/[^\p{L}'’]/gu, "");
      const end = /[,;:，；：.!?。！？]["”']?$/.test(raw);
      if (w) words.push({ w, raw, end });
      else if (words.length) { words[words.length - 1].raw += " " + raw; words[words.length - 1].end = true; }
    });
    const counts = words.map((x) => syllableCount(x.w));
    const total = counts.reduce((a, b) => a + b, 0);
    let chunks;
    if (total === chars.length && counts.every((c) => c > 0)) {
      let i = 0;
      chunks = words.map((x, k) => {
        const text = chars.slice(i, i + counts[k]).join("");
        i += counts[k];
        return { text, pinyin: /^[A-Z]/.test(x.w) && k > 0 ? x.w : x.w.toLowerCase(), raw: x.raw, end: x.end };
      });
    } else {
      chunks = chars.map((c) => ({ text: c, pinyin: "", raw: c, end: false })); // fallback: one tile per character
    }
    segCache.set(key, chunks);
    return chunks;
  }
  let chunkPool = null; // every distinct chunk in the library, for quiz distractors
  function getChunkPool() {
    if (chunkPool) return chunkPool;
    const m = new Map();
    ALL.forEach((p) => segment(p).forEach((c) => { if (c.pinyin && !m.has(c.text)) m.set(c.text, c); }));
    chunkPool = [...m.values()];
    return chunkPool;
  }
  // pinyin big, characters small underneath
  function stack(py, hz, cls) {
    const s = el("span", "stack" + (cls ? " " + cls : ""));
    if (py) s.appendChild(el("span", "py", py));
    const h = el("span", py ? "hz" : "hz solo", hz);
    h.lang = "zh-CN";
    s.appendChild(h);
    return s;
  }

  /* ---------------- tone colours ---------------- */
  const TONE_MARKS = ["āēīōūǖ", "áéíóúǘ", "ǎěǐǒǔǚ", "àèìòùǜ"];
  const NOT_V = "(?![" + VOWELS + "])";
  const SYLLABLE = new RegExp("[^" + VOWELS + "]*[" + VOWELS + "]+(?:(?:ng|n)?r" + NOT_V + "|ng" + NOT_V + "|n" + NOT_V + ")?", "gi");
  function toneOf(syl) {
    const s = syl.toLowerCase();
    for (let t = 0; t < 4; t++) for (const ch of s) if (TONE_MARKS[t].includes(ch)) return t + 1;
    return 0;
  }
  function syllables(word) { return word.match(SYLLABLE) || []; }
  // pinyin text with each syllable wrapped in a span coloured by its tone
  function toned(text) {
    const frag = document.createDocumentFragment();
    if (!state.settings.tones) { frag.append(text); return frag; }
    text.normalize("NFC").split(/(\p{L}+)/u).forEach((part, i) => {
      if (!part) return;
      if (i % 2 === 0) { frag.append(part); return; }
      let last = 0, m;
      SYLLABLE.lastIndex = 0;
      while ((m = SYLLABLE.exec(part))) {
        if (m.index > last) frag.append(part.slice(last, m.index));
        frag.appendChild(el("span", "t" + toneOf(m[0]), m[0]));
        last = SYLLABLE.lastIndex;
      }
      if (last < part.length) frag.append(part.slice(last));
    });
    return frag;
  }

  /* ---------------- speech ---------------- */
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  let zhVoice = null;
  let voicesLoaded = false;
  function pickVoice() {
    if (!synth) return;
    const voices = synth.getVoices();
    if (!voices.length) return;
    voicesLoaded = true;
    zhVoice =
      voices.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
      voices.find((v) => /^cmn/i.test(v.lang)) ||
      voices.find((v) => /^zh/i.test(v.lang) && !/HK|yue/i.test(v.lang)) ||
      null;
    renderVoiceInfo();
  }
  // only speaks up when something is wrong
  function renderVoiceInfo() {
    const e = $("voiceInfo");
    let msg = "";
    if (!synth) msg = "No speech in this browser. Everything else works.";
    else if (voicesLoaded && !zhVoice) msg = "No Mandarin voice found. iPhone: Settings > Accessibility > Spoken Content > Voices > Chinese. Android: Settings > Text-to-speech > install Chinese.";
    e.textContent = msg;
    e.hidden = !msg;
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener("voiceschanged", pickVoice); else synth.onvoiceschanged = pickVoice;
  }
  // quiet = automatic playback: never nag with error toasts. slow = about 60% speed.
  function speak(text, quiet, slow) {
    if (!synth) { if (!quiet) toast("Speech isn't supported in this browser."); return; }
    if (voicesLoaded && !zhVoice) { if (!quiet) toast("No Mandarin voice on this device. See Settings."); return; }
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      u.rate = slow ? 0.55 : 0.9;
      if (zhVoice) u.voice = zhVoice;
      u.onerror = (e) => { if (!quiet && e.error !== "interrupted" && e.error !== "canceled") toast("Couldn't play audio (" + e.error + ")."); };
      synth.speak(u);
    } catch (e) {
      if (!quiet) toast("Couldn't play audio.");
    }
  }
  function hush() { try { if (synth) synth.cancel(); } catch (e) { /* nothing playing */ } }
  // Listen + Slow buttons for one phrase or word
  function fillListen(node, getText) {
    const mk = (icon, label, slow) => {
      const b = btn("pill", null, (e) => { e.stopPropagation(); speak(getText(), false, slow); });
      b.innerHTML = ICON[icon];
      b.appendChild(el("span", null, label));
      return b;
    };
    node.innerHTML = "";
    node.append(mk("speaker", "Listen", false), mk("slow", "Slow", true));
  }

  /* ---------------- sound effects ---------------- */
  // Original sounds made for this app by tools/make_sounds.py (folder sounds/), decoded once and played through
  // Web Audio so they start at once. Loading starts on the first touch or key press. There is no generated fallback:
  // a sound that is not ready within about 150 ms of being asked for is skipped.
  let actx = null, soundsAsked = false;
  const SOUND_FILES = {
    ok: "ok", bad: "bad", done: "done", goal: "goal", pair: "pair", flip: "flip", tap: "tap", pick: "pick",
    open: "open", close: "close", on: "on", off: "off", start: "start", stage: "stage", next: "next", prev: "prev",
    perfect: "perfect", over: "over", pet: "pet", parry: "parry", warn: "warn",
    // the fight
    hit: "punch", slam: "punch2", swing: "swing", slice: "slice", beam: "beam", fire: "fire", thud: "thud", clang: "clang"
  };
  // final mix: the files are all about equally loud, frequent ones are turned down here
  const SOUND_VOL = {
    tap: 0.34, pick: 0.36, flip: 0.45, open: 0.36, close: 0.36, next: 0.38, prev: 0.38, on: 0.45, off: 0.45, pair: 0.5,
    ok: 0.6, bad: 0.45, start: 0.55, pet: 0.5, done: 0.72, perfect: 0.75, stage: 0.7, over: 0.5, goal: 0.8, hit: 0.38, slam: 0.62, parry: 0.5, warn: 0.5,
    swing: 0.36, slice: 0.4, beam: 0.55, fire: 0.6, thud: 0.6, clang: 0.5
  };
  // a small drift in pitch and level on each play, so repeats never sound machine-identical (never enough to sound like another note)
  const SOUND_VARY = { hit: 0.06, slam: 0.04, swing: 0.07, slice: 0.06, thud: 0.04, clang: 0.03, tap: 0.015, pick: 0.015, flip: 0.015, pair: 0.015, on: 0.015, off: 0.015, next: 0.015, prev: 0.015, open: 0.015, close: 0.015, ok: 0.015, bad: 0.015, pet: 0.015 };
  const SBUF = {}, SOFF = {}, SWAIT = {};
  function audioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = actx || new AC();
    if (actx.state === "suspended") actx.resume();
    return actx;
  }
  // MP3 files start with a few ms of encoder padding: find the first audible sample and start there
  function firstAudible(buf) {
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.002) return Math.max(0, i - 4) / buf.sampleRate;
    return 0;
  }
  function loadSounds() {
    if (soundsAsked || !state.settings.sound) return;
    const ctx = audioCtx();
    if (!ctx) return;
    soundsAsked = true;
    Object.keys(SOUND_FILES).forEach((k) => {
      fetch("sounds/" + SOUND_FILES[k] + ".mp3").then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then((b) => new Promise((yes, no) => ctx.decodeAudioData(b, yes, no)))
        .then((buf) => {
          SBUF[k] = buf;
          SOFF[k] = firstAudible(buf);
          const w = SWAIT[k];
          delete SWAIT[k];
          if (w && performance.now() - w.at < 150) playSound(k, w.opts); // asked for just now: still in time
        })
        .catch(() => { delete SWAIT[k]; /* that sound stays silent */ });
    });
  }
  let lastSfx = 0;
  // every button press makes a soft tap (a chip or switcher segment a small pop), unless the press already made a sound
  function tapSound(e) {
    const b = e.target.closest && e.target.closest("button, .btn, [role='button']");
    if (!b || b.disabled || b.closest(".listen") || b.getAttribute("aria-label") === "Play audio") return; // audio buttons speak instead
    setTimeout(() => { if (performance.now() - lastSfx > 120) sfx(b.matches(".chip, .seg-btn") ? "pick" : "tap"); }, 0);
  }
  // sfx(kind) plays one sound. Options: semis (shift in semitones), vol (0 to 1).
  function sfx(kind, opts) {
    if (!state.settings.sound || !SOUND_FILES[kind]) return;
    lastSfx = performance.now();
    try {
      if (!audioCtx()) return;
      loadSounds();
      const o = Object.assign({}, opts);
      if (SBUF[kind]) playSound(kind, o);
      else SWAIT[kind] = { at: performance.now(), opts: o };
    } catch (e) { /* sound is optional */ }
  }
  function playSound(kind, o) {
    try {
      const ctx = actx, src = ctx.createBufferSource(), g = ctx.createGain(), vary = SOUND_VARY[kind] || 0;
      const semis = o.semis || 0;
      src.buffer = SBUF[kind];
      src.playbackRate.value = Math.pow(2, semis / 12) * (1 + (Math.random() * 2 - 1) * vary);
      g.gain.value = (SOUND_VOL[kind] || 0.6) * (o.vol == null ? 1 : o.vol) * (vary ? 1 - Math.random() * 0.06 : 1);
      src.connect(g); g.connect(ctx.destination);
      src.start(0, SOFF[kind] || 0);
    } catch (e) { /* sound is optional */ }
  }
  /* ---------------- light and dark ---------------- */
  const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function applyTheme() {
    const t = state.settings.theme, dark = t === "dark" || (t !== "light" && darkQuery && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const m = $("themeColor");
    if (m) m.content = dark ? "#181614" : "#fffdfa";
    // the tab icon and the icon a phone takes when the app is added to the home screen follow the theme
    [["iconTab", "192"], ["iconTouch", "180"]].forEach(([id, n]) => {
      const l = $(id), href = "icons/app-" + n + (dark ? "-dark" : "") + ".png";
      if (l && l.getAttribute("href") !== href) l.setAttribute("href", href);
    });
  }

  /* ---------------- particles: confetti, sparks, celebrations ---------------- */
  let parts = [], fxRaf = 0, fxLast = 0;
  const FX_COLORS = ["#17a673", "#ff8a1f", "#f5a524", "#2f8fe0", "#ffffff", "#8e6bd8", "#e5484d"];
  // shoot n pieces from (x, y); angle and spread in degrees, 0 = right, -90 = up
  function emit(x, y, n, speed, angle, spread, o) {
    if (reduceMotion) return;
    o = o || {};
    const c = $("confetti"), dpr = Math.min(window.devicePixelRatio || 1, 2), size = o.size || 1;
    if (!c.getContext || !c.getContext("2d")) return;
    if (c.hidden) { c.width = innerWidth * dpr; c.height = innerHeight * dpr; c.hidden = false; }
    for (let i = 0; i < n; i++) {
      const dir = ((angle + (Math.random() - 0.5) * spread) * Math.PI) / 180, v = speed * (0.45 + Math.random() * 0.75) * dpr;
      parts.push({
        x: x * dpr, y: y * dpr, vx: Math.cos(dir) * v, vy: Math.sin(dir) * v,
        w: (5 + Math.random() * 7) * dpr * size, h: (4 + Math.random() * 5) * dpr * size,
        r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5, c: pick(o.colors || FX_COLORS),
        round: Math.random() < (o.round == null ? 0.25 : o.round), age: 0,
        life: (o.life || 2.4) * (0.7 + Math.random() * 0.5), g: (o.gravity == null ? 0.5 : o.gravity) * dpr
      });
    }
    if (!fxRaf) { fxLast = performance.now(); fxRaf = requestAnimationFrame(fxFrame); }
  }
  function fxFrame(now) {
    const c = $("confetti"), ctx = c.getContext("2d"), dt = Math.min(2.5, (now - fxLast) / 16.7);
    fxLast = now;
    ctx.clearRect(0, 0, c.width, c.height);
    parts = parts.filter((p) => (p.age += dt / 60) < p.life);
    parts.forEach((p) => {
      p.vy += p.g * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      ctx.globalAlpha = Math.min(1, (p.life - p.age) / 0.5);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h / 1.4, 0, 6.29); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.4 + 0.6 * Math.abs(Math.cos(p.r * 2))));
      ctx.restore();
    });
    if (parts.length) fxRaf = requestAnimationFrame(fxFrame); else { fxRaf = 0; c.hidden = true; }
  }
  // two cannons from the bottom corners, then a burst in the middle
  function confetti() {
    const w = innerWidth, h = innerHeight;
    emit(0, h * 0.74, 70, 21, -58, 34);
    emit(w, h * 0.74, 70, 21, -122, 34);
    setTimeout(() => emit(w / 2, h * 0.34, 60, 13, -90, 360), 180);
  }
  // a small burst from a button or tile
  function spark(node, colors) {
    const r = node.getBoundingClientRect();
    emit(r.left + r.width / 2, r.top + r.height / 2, 16, 7, -90, 200,
      { life: 0.7, gravity: 0.35, round: 0.6, size: 0.8, colors: colors || ["#17a673", "#7fe3bd", "#f5a524", "#ffffff"] });
  }
  // full-screen moment for the daily goal
  let cheerTimer = 0;
  function celebrate(title, text) {
    let o = $("goalPop");
    if (!o) { o = el("div", "goal-pop"); o.id = "goalPop"; document.body.appendChild(o); }
    o.innerHTML = '<div class="rays"></div>';
    const box = el("div", "goal-box");
    box.innerHTML = mascot("cheer", 180); mkMount(box.firstElementChild, "dance");
    box.append(el("h1", null, title), el("p", null, text));
    o.appendChild(box);
    o.hidden = false;
    o.onclick = () => { o.hidden = true; };
    clearTimeout(cheerTimer);
    cheerTimer = setTimeout(() => { o.hidden = true; }, 4200);
    sfx("goal"); confetti(); buzz([20, 60, 20]);
  }
  // "3 in a row" badge while you keep getting them right
  let rightRun = 0;
  function combo(ok) {
    rightRun = ok ? rightRun + 1 : 0;
    const c = $("combo");
    c.hidden = rightRun < 3;
    if (rightRun < 3) return;
    c.innerHTML = ICON.flame;
    c.appendChild(el("b", null, rightRun + " in a row"));
    c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  // A toast is only for things the screen does not already show (an error, where something went).
  // A button that changes its own look when tapped needs none. It sits at the top and never takes taps.
  function toast(msg) {
    const t = $("toast");
    t.hidden = true; void t.offsetWidth; // restart the animation
    t.textContent = msg;
    showNow(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => leave(t), 2400);
  }
  // Nothing should vanish in one frame: leave() plays the element's way out (CSS class "leaving"),
  // then hides it. showNow() brings it back and cancels a way out that is still playing.
  function leave(n, ms) {
    if (n.hidden || n._leaving) return;
    if (reduceMotion) { n.hidden = true; return; }
    n._leaving = true;
    n.classList.add("leaving");
    n._t = setTimeout(() => { n.hidden = true; n.classList.remove("leaving"); n.style.transform = ""; n._leaving = false; }, ms || 230);
  }
  // replay the soft entrance on content that was just replaced
  function swapIn(n) {
    if (reduceMotion || !n) return;
    n.classList.remove("swap-in"); void n.offsetWidth; n.classList.add("swap-in");
  }
  function showNow(n) {
    clearTimeout(n._t);
    n._leaving = false;
    n.classList.remove("leaving");
    n.style.transform = "";
    n.hidden = false;
  }

  /* ---------------- bottom sheets ---------------- */
  const SHEETS = ["filterSheet", "detailSheet", "addSheet", "cardSheet", "calSheet", "wfilterSheet"];
  function openSheet(id) {
    SHEETS.forEach((x) => { if (x !== id) { clearTimeout($(x)._t); $(x)._leaving = false; $(x).classList.remove("leaving"); $(x).hidden = true; } });
    if ($(id).hidden) sfx("open");
    showNow($(id));
    showNow($("backdrop"));
  }
  let closeSnd = 0;
  function closeSheets() {
    // the closing sound waits a moment, so a sheet that closes because a session starts stays quiet
    if (SHEETS.some((id) => !$(id).hidden && !$(id)._leaving)) { clearTimeout(closeSnd); lastSfx = performance.now(); closeSnd = setTimeout(() => sfx("close"), 40); }
    SHEETS.forEach((id) => leave($(id), 240));
    leave($("backdrop"), 240);
  }

  /* ---------------- filter (Practice only) ---------------- */
  function renderFilter() {
    const s = state.settings;
    const src = SOURCES.find((x) => x[0] === s.src);
    $("filterLabel").textContent = (s.src === "all" ? "" : src[1] + " · ") + (s.filter === "all" ? "All topics" : s.filter) + " · " + LEVELS[s.level];
    $("filterCount").textContent = plural(filtered().length, "phrase");
    const sources = $("srcChips"), topics = $("topicChips"), levels = $("levelChips");
    sources.innerHTML = ""; topics.innerHTML = ""; levels.innerHTML = "";
    SOURCES.forEach(([key, name]) => {
      const n = key === "all" ? 0 : sourceList(key).length;
      const b = btn("chip" + (s.src === key ? " active" : ""), null, () => { s.src = key; save(); renderFilter(); if (currentView === "practice") renderPracticeProgress(); });
      b.appendChild(el("span", null, name));
      if (key !== "all") b.appendChild(el("span", "chip-n", String(n)));
      b.setAttribute("aria-pressed", s.src === key);
      sources.appendChild(b);
    });
    ["all"].concat(CATEGORIES).forEach((c) => {
      const b = btn("chip topic" + (s.filter === c ? " active" : ""), null, () => { s.filter = c; save(); renderFilter(); if (currentView === "practice") renderPracticeProgress(); });
      b.innerHTML = ICON[c] || "";
      b.appendChild(el("span", null, c === "all" ? "All topics" : c));
      b.setAttribute("aria-pressed", s.filter === c);
      topics.appendChild(b);
    });
    LEVELS.forEach((name, i) => {
      const b = btn("chip" + (s.level === i ? " active" : ""), name, () => { s.level = i; save(); renderFilter(); if (currentView === "practice") renderPracticeProgress(); });
      b.setAttribute("aria-pressed", s.level === i);
      levels.appendChild(b);
    });
  }

  /* ---------------- a running session: cards, quiz or dialogue ---------------- */
  let runBack = "today";
  let runPts = 0; // the rating when the session opened, so the result screen can show what it added
  function enterRun(back) {
    runBack = back || "today";
    runPts = rk().r;
    document.body.classList.remove("arcade");
    sfx("start");
    combo(false);
    hideSheet();
    closeSheets();
    clearTimeout(closeSnd);
    show("run");
  }
  function exitRun() {
    hush();
    rushClean();
    document.body.classList.remove("arcade");
    hideSheet();
    const paused = (session && current || wsess) && resumable();
    session = null; quiz = null; dlg = null; current = null; game = null; wsess = null; rush = null;
    combo(false);
    show(runBack);
    if (paused) toast("Saved. Continue from Today.");
  }
  function showRunPart(id) {
    ["cardArea", "quizBox", "dialogBox", "runPanel"].forEach((x) => { $(x).hidden = x !== id; });
    const cards = id === "cardArea"; // cards get one segment each instead of the plain bar
    $("runSegs").hidden = !cards;
    $("view-run").classList.toggle("cards", cards);
    document.body.classList.toggle("glow", cards);
    $("runFill").parentNode.hidden = cards;
    window.scrollTo(0, 0);
  }
  function setRunProgress(done, total) {
    $("runFill").style.width = (total ? Math.min(1, done / total) * 100 : 0) + "%";
    $("runCount").textContent = total ? Math.min(done, total) + "/" + total : "";
  }
  function miniRow(p) {
    const b = btn("mini");
    b.append(el("span", "mini-py", p.pinyin), el("span", "mini-en", p.english));
    b.onclick = () => openDetail(p);
    return b;
  }
  function wordChips(words, flaggable) {
    const frag = document.createDocumentFragment();
    words.forEach((x) => {
      const b = btn("word", null, (e) => {
        e.stopPropagation();
        speak(x.h);
        if (!flaggable) return;
        const w = vocab() && VMAP.get(x.h);
        if (!w) return;
        const on = !toLearn(w.h);
        setFlag(w, on);
        b.classList.toggle("unsure", on);
      });
      if (flaggable && toLearn(x.h)) b.classList.add("unsure");
      const hz = el("span", "hz", x.h); hz.lang = "zh-CN";
      b.append(el("span", "py", x.p), hz, el("span", "en", x.e));
      frag.appendChild(b);
    });
    return frag;
  }
  // every word of a sentence, in order, with its meaning: the phrase's own notes first, then the word list, then the glossary
  function meaningOf(p, text) {
    const own = (p.words || []).find((w) => w.h === text);
    if (own) return own.e;
    const v = vocab() && VMAP.get(text);
    return v ? v.e : GLOSS_DATA[text] || "";
  }
  function breakdown(p) {
    const ch = segment(p);
    if (!ch.length || !ch[0].pinyin) return (p.words || []).map((w) => ({ h: w.h, p: w.p, e: w.e, key: true }));
    const key = new Set((p.words || []).map((w) => w.h));
    return ch.map((c, i) => ({ h: c.text, p: i === 0 && !/^[A-Z]/.test(c.raw.slice(1, 2)) ? c.pinyin.toLowerCase() : c.pinyin, e: meaningOf(p, c.text), key: key.has(c.text) }));
  }
  // the meaning of a run of characters from the dictionary, when it has been loaded
  function dictMeaning(h) {
    if (!DICT.rows) return "";
    const row = DICT.rows.find((r) => r.startsWith(h + "\t"));
    return row ? row.split("\t")[2].split("; ").slice(0, 2).join("; ") : "";
  }
  // Save one word, or several words next to each other as one chunk, to practise in Words.
  function toggleChunk(p, sel) {
    const h = sel.map((x) => x.h).join("");
    const w = vocab() && VMAP.get(h);
    if (toLearn(h)) { setFlag({ h }, false); return false; }
    if (w) { setFlag(w, true); buzz(8); return true; }
    if (!w) {
      state.dict[h] = [sel.map((x) => x.p).join(" "), dictMeaning(h) || sel.map((x) => (x.e || "…").split(/[;,(]/)[0].trim() || "…").join(" + "), p.id];
      // the dictionary may know this chunk as a word: fetch it in the background and use its meaning
      if (!DICT.rows) { DICT.wait = (DICT.wait || []).concat(h); loadDict(DICT); }
      vocabFor = -1;
      vocab();
    }
    setFlag({ h }, true);
    buzz(8);
    return true;
  }
  // the sentence word by word: pinyin on top, meaning underneath. Tap a word to hear it. On a card, tapping also
  // picks it: pick one word, or several next to each other, then save them as one thing to practise.
  function glossRow(p, flaggable) {
    const row = el("div", "gloss"), items = breakdown(p), nodes = [];
    if (!flaggable) {
      items.forEach((x) => {
        const b = btn("gl" + (x.key ? " key" : ""), null, (e) => { e.stopPropagation(); speak(x.h); });
        const py = el("span", "gl-py"); py.appendChild(toned(x.p));
        b.append(py, el("span", "gl-en", x.e || "·"));
        row.appendChild(b);
      });
      return row;
    }
    const wrap = el("div", "gloss-wrap"), bar = el("div", "gl-bar");
    let a = -1, z = -1;
    const kept = (i, j) => toLearn(items.slice(i, j + 1).map((x) => x.h).join(""));
    const paint = () => {
      nodes.forEach((n, i) => {
        n.classList.toggle("sel", a >= 0 && i >= a && i <= z);
        n.classList.toggle("unsure", kept(i, i));
      });
      bar.innerHTML = "";
      if (a < 0) {
        bar.appendChild(el("div", "words-hint", "Tap to hear. Pick words to learn."));
        return;
      }
      const sel = items.slice(a, z + 1), on = kept(a, z);
      const b = btn("btn gl-save" + (on ? " on" : ""), null, (e) => { e.stopPropagation(); toggleChunk(p, sel); a = z = -1; paint(); });
      b.innerHTML = ICON.bookmark;
      b.append(el("span", "gl-save-t", on ? "On your To learn list" : sel.length > 1 ? "Learn as one" : "Add to To learn"), el("span", "gl-save-py", sel.map((x) => x.p).join(" ")));
      bar.appendChild(b);
      const rel = relBox(sel.map((x) => x.h).join(""));
      if (rel) bar.appendChild(rel);
    };
    items.forEach((x, i) => {
      const b = btn("gl" + (x.key ? " key" : ""), null, (e) => {
        e.stopPropagation();
        speak(x.h);
        if (a < 0) a = z = i;
        else if (i === a && i === z) a = z = -1;
        else if (i === a - 1) a = i;
        else if (i === z + 1) z = i;
        else a = z = i;
        paint();
      });
      const py = el("span", "gl-py"); py.appendChild(toned(x.p));
      b.append(py, el("span", "gl-en", x.e || "·"));
      nodes.push(b);
      row.appendChild(b);
    });
    wrap.append(row, bar);
    paint();
    return wrap;
  }
  // the screen between and after rounds
  function panel(o) {
    showRunPart("runPanel");
    setRunProgress(1, 1);
    $("runCount").textContent = "";
    $("combo").hidden = true;
    const box = $("runPanel");
    box.innerHTML = mascot(o.mood || "cheer", 132); mkMount(box.firstElementChild, mkResult(o));
    box.appendChild(el("h1", null, o.title));
    if (o.text) box.appendChild(el("p", "muted", o.text));
    // what this session did to the rating, with the bar moving from where it was
    const now = rk().r, gained = now - runPts;
    if (gained && !o.mid) {
      const was = rankAt(Math.min(runPts, rkCap() - 1)), lv = rankInfo(), up = lv.k > was.k;
      const strip = el("div", "lv-strip" + (up ? " up" : gained < 0 ? " down" : ""));
      const bar = el("div", "progress thin"), fill = el("div");
      fill.style.width = (up ? 0 : was.pct) + "%";
      bar.appendChild(fill);
      strip.append(el("b", null, (up ? "Rank up: " : "") + lv.name), bar, el("span", null, (gained > 0 ? "+" : "\u2212") + Math.abs(gained)));
      box.appendChild(strip);
      setTimeout(() => { fill.style.width = lv.pct + "%"; }, 350);
      if (up) setTimeout(() => { sfx("stage"); spark(strip); }, 700);
      if (lv.ready && !o.gate) box.appendChild(btn("btn wide rk-test", "Take the " + RANKS[lv.w + 1] + " test", () => startRankTest("today")));
      runPts = now;
    }
    if (o.tiles) {
      const t = el("div", "tiles-3");
      o.tiles.forEach(([label, value, color]) => {
        const d = el("div", "stat-tile " + color);
        const b = el("b");
        countText(b, value);
        d.append(el("span", null, label), b);
        t.appendChild(d);
      });
      box.appendChild(t);
    }
    (o.sections || []).forEach(([title, node, act]) => {
      const h = el("h2", "panel-h", title);
      if (act) { h.classList.add("with-act"); h.appendChild(btn("link-btn", act[0], act[1])); }
      box.appendChild(h);
      box.appendChild(node);
    });
    const row = el("div", "actions stackable");
    o.buttons.forEach(([label, cls, fn]) => row.appendChild(btn("btn wide " + cls, label, fn)));
    box.appendChild(row);
    if (o.cheer) { sfx(o.perfect ? "perfect" : "done"); confetti(); }
  }
  // "new this session": the phrases and words that were learned for the first time
  function learnedSections(s) {
    const out = [];
    if (!s) return out;
    const phrases = s.newIds.map(byId).filter(Boolean);
    if (phrases.length) {
      const list = el("div", "mini-list");
      phrases.forEach((p) => list.appendChild(miniRow(p)));
      out.push([plural(phrases.length, "new phrase"), list]);
      const words = learnedWords(phrases).filter((w) => !s.wordsBefore.has(w.h));
      if (words.length) {
        const w = el("div", "words");
        w.appendChild(wordChips(words));
        out.push([plural(words.length, "new word"), w]);
      }
    }
    return out;
  }

  /* ---------------- flashcards (Leitner) ---------------- */
  let queue = [];
  let current = null;
  let revealed = false;
  let busy = false;
  let session = null;

  // new cards: levels take turns (basic, pattern, longer, ...) and each level rotates through topics,
  // so every session mixes easy and complex phrases
  function orderFresh(list) {
    const perLevel = [1, 2, 3].map((lv) => {
      const groups = new Map();
      list.filter((p) => (p.level || 1) === lv).forEach((p) => {
        if (!groups.has(p.category)) groups.set(p.category, []);
        groups.get(p.category).push(p);
      });
      const cols = [...groups.values()], out = [];
      for (let i = 0, more = true; more; i++) {
        more = false;
        cols.forEach((g) => { if (i < g.length) { out.push(g[i]); more = true; } });
      }
      return out;
    });
    const out = [];
    for (let i = 0, more = true; more; i++) {
      more = false;
      perLevel.forEach((l) => { if (i < l.length) { out.push(l[i]); more = true; } });
    }
    return out;
  }
  // Among the next new cards, take first the ones that bring words you have not met, and avoid two
  // cards in a row from one topic. Without this a run of cards keeps reusing the same few words.
  function novelFirst(order) {
    const pool = order.slice(0, 90), known = new Set(learnedWords().map((w) => w.h)), out = [];
    let lastCat = "";
    while (pool.length && out.length < 24) {
      let best = 0, top = -Infinity;
      for (let i = 0; i < pool.length && i < 30; i++) {
        const p = pool[i];
        const sc = Math.min(2, (p.words || []).filter((w) => !known.has(w.h)).length) * 2 - (p.category === lastCat ? 3 : 0) - i * 0.15;
        if (sc > top) { top = sc; best = i; }
      }
      const p = pool.splice(best, 1)[0];
      (p.words || []).forEach((w) => known.add(w.h));
      lastCat = p.category;
      out.push(p);
    }
    return out.concat(pool, order.slice(90));
  }
  // which cards a session gets. mode "new": only unseen phrases. "review": due first, then learned ones
  // you have not seen for longest, so finished phrases can be practised any time. "mix" (default):
  // up to 5 due reviews and the rest new, taking turns. Cards seen in the last few hours go last.
  function planCards(list, mode, size) {
    size = size || SESSION_SIZE;
    const pr = (p) => state.progress[p.id] || {};
    const backOfLine = (arr) => arr.filter((p) => !seenRecently(state.progress[p.id])).concat(arr.filter((p) => seenRecently(state.progress[p.id])));
    const due = backOfLine(dueList(list).sort((a, b) => pr(a).due - pr(b).due || pr(a).box - pr(b).box));
    const dueSet = new Set(due);
    const fresh = novelFirst(orderFresh(list.filter(isNew)));
    const older = backOfLine(list.filter((p) => !isNew(p) && !dueSet.has(p)).sort((a, b) => (pr(a).last || pr(a).at || 0) - (pr(b).last || pr(b).at || 0)));
    let out;
    if (mode === "new") out = fresh;
    else if (mode === "review") out = due.concat(older);
    else {
      const r = due.slice(0, Math.ceil(size / 2)), n = fresh.slice(0, size - r.length);
      out = [];
      for (let i = 0; i < Math.max(r.length, n.length); i++) { if (r[i]) out.push(r[i]); if (n[i]) out.push(n[i]); }
      out = out.concat(due.slice(r.length), older);
    }
    return out.slice(0, size);
  }
  // o: { flow, mode, back, ids }
  function startCards(list, o) {
    o = o || {};
    let ids = o.ids || planCards(list, o.mode, o.size).map((p) => p.id);
    ids = ids.filter(byId);
    if (!ids.length) {
      toast(o.mode === "new" ? "No new phrases left here. Try Review." : o.mode === "review" ? "Nothing learned here yet. Try Learn new." : "No phrases here yet.");
      return;
    }
    queue = ids.slice();
    session = {
      ids, total: ids.length, done: 0, first: {}, got: {}, gap: {}, newIds: [], undo: {}, o, list,
      wordsBefore: new Set(learnedWords().map((w) => w.h))
    };
    busy = false;
    enterRun(o.back);
    showRunPart("cardArea");
    nextCard();
  }
  // an unfinished session is kept so it can be continued after leaving (one at a time, cards or words)
  function snapCards() {
    const s = session;
    if (!s || !current) return;
    const o = Object.assign({}, s.o); delete o.ids;
    state.resume = { k: "cards", t: Date.now(), q: [current.id].concat(queue), s: { ids: s.ids, total: s.total, done: s.done, first: s.first, got: s.got, newIds: s.newIds, undo: s.undo, o } };
    save();
  }
  function snapWords() {
    const s = wsess;
    if (!s) return;
    const o = Object.assign({}, s.o); delete o.only;
    state.resume = {
      k: "words", t: Date.now(), i: s.i - 1, o, left: s.left, miss: s.miss, reviewed: s.reviewed, right: s.right, asked: s.asked,
      items: s.items.map((x) => ({ h: x.w.h, d: x.dir, y: x.type, r: x.retry ? 1 : 0 })), fresh: s.fresh.map((w) => w.h), newDone: s.newDone.map((w) => w.h)
    };
    save();
  }
  const RESUME_MS = 3 * 86400000;
  function resumable() {
    const r = state.resume;
    if (!r || Date.now() - r.t > RESUME_MS) return null;
    const left = r.k === "cards" ? r.q.filter(byId).length : r.items.length - 1 - r.i;
    return left > 0 ? { r, left } : null;
  }
  function resumeRun() {
    const x = resumable();
    if (!x) return;
    const r = x.r;
    quiz = null; dlg = null; game = null; rush = null;
    if (r.k === "cards") {
      wsess = null;
      queue = r.q.filter(byId);
      session = Object.assign({ undo: {} }, r.s, { gap: {}, list: ALL, wordsBefore: new Set(learnedWords().map((w) => w.h)) });
      if (!isObj(session.undo)) session.undo = {};
      busy = false;
      enterRun(r.s.o.back);
      showRunPart("cardArea");
      nextCard();
      return;
    }
    vocab();
    const W = (h) => VMAP.get(h);
    session = null;
    wsess = {
      items: r.items.filter((it) => W(it.h)).map((it) => ({ w: W(it.h), dir: it.d, type: it.y, retry: !!it.r })),
      i: r.i, o: r.o || {}, left: r.left || {}, miss: r.miss || {}, fresh: r.fresh.map(W).filter(Boolean), newDone: r.newDone.map(W).filter(Boolean),
      grad: [], reviewed: r.reviewed || 0, right: r.right || 0, asked: r.asked || 0, pending: null
    };
    enterRun((r.o && r.o.back) || "words");
    wordNext();
  }
  // Look back: tap a finished card's bar at the top to see it again and change its mark. The card you were
  // on waits at the front of the queue. Marking the old card first takes its earlier mark back (undoGrade).
  function lookBack(id) {
    const s = session;
    if (!s || busy || !s.undo[id] || !byId(id) || (current && current.id === id)) return;
    if (!s.back && current) queue.unshift(current.id);
    s.back = true;
    hush();
    current = byId(id);
    revealed = true;
    renderCard();
    if (!reduceMotion) { const c = $("card"); c.classList.remove("card-in"); void c.offsetWidth; c.classList.add("card-in"); }
  }
  function leaveBack() {
    if (!session || !session.back || busy) return;
    session.back = false;
    hush();
    nextCard();
  }
  function undoGrade(id) {
    const s = session, u = s.undo[id];
    if (!u) return;
    if (u.pr) state.progress[id] = u.pr; else delete state.progress[id];
    if (u.rk) { rk().r = Math.max(0, rk().r - u.rk); delete rk().seen["c" + id]; }
    if (u.got) { s.done--; delete s.got[id]; if (u.fresh) s.newIds = s.newIds.filter((x) => x !== id); }
    else { const k = queue.indexOf(id); if (k >= 0) queue.splice(k, 1); }
    if (u.first) delete s.first[id];
    delete s.undo[id];
  }
  function nextCard() {
    current = byId(queue.shift());
    revealed = false;
    snapCards();
    renderCard();
    if (!reduceMotion) {
      const c = $("card");
      c.classList.remove("card-in"); void c.offsetWidth; c.classList.add("card-in");
    }
  }
  // notes read better as short lines: one sentence per line, a leading "term:" in bold tone colours,
  // and a pattern as its formula with the meaning underneath
  function noteLines(text) {
    const parts = text.match(/[^.!?]+(?:[.!?]+["'”’)]*|$)/g) || [text];
    const out = [];
    parts.map((x) => x.trim()).filter(Boolean).forEach((x) => {
      const prev = out[out.length - 1];
      if (prev && (x.length < 14 || /\b(e\.g|i\.e|vs|etc)\.$/i.test(prev) || /^[a-zà-ɏ]/.test(x))) out[out.length - 1] = prev + " " + x;
      else out.push(x);
    });
    return out;
  }
  function fillNote(node, label, text) {
    node.hidden = !text;
    node.innerHTML = "";
    if (!text) return;
    node.appendChild(el("b", "note-h", label));
    if (label === "Pattern" && text.includes(" = ")) {
      const i = text.indexOf(" = ");
      const f = el("div", "note-term"); f.appendChild(toned(text.slice(0, i)));
      node.append(f, el("div", "note-line", text.slice(i + 3)));
      return;
    }
    noteLines(text).forEach((line) => {
      const d = el("div", "note-line");
      const m = /^([^:.]{1,30}):\s+(.+)$/.exec(line);
      if (m && m[1].split(" ").length <= 3) {
        const t = el("b", "note-term");
        if (/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(m[1])) t.appendChild(toned(m[1])); else t.textContent = m[1];
        d.append(t, document.createTextNode(" " + m[2]));
      } else d.textContent = line;
      node.appendChild(d);
    });
  }
  function renderCard() {
    if (!current || !session) return;
    $("cardActions").hidden = !revealed;
    setRunProgress(session.done, session.total);
    const pr = state.progress[current.id];
    const label = $("cardLabel");
    const retry = session.first[current.id] === false, done = isLearned(current);
    label.innerHTML = "";
    if (session.back) label.textContent = "Looking back";
    else if (retry) label.textContent = "Retry";
    else if (done) { label.innerHTML = ICON.check; label.appendChild(document.createTextNode("Learned")); }
    else label.textContent = pr && pr.box ? "Review" : "New";
    label.className = "card-label " + (session.back ? "review" : retry ? "retry" : pr && pr.box ? "review" : "new");
    $("backNow").hidden = !session.back;
    $("cardFind").innerHTML = ICON.search;
    $("cardFind").onclick = openLookup;
    $("cardFind").hidden = !revealed;
    if (!session.back && !session.o.free && !tourSeen(revealed ? "back" : "front")) {
      const was = current, shown = revealed;
      setTimeout(() => { if (current === was && revealed === shown && currentView === "run" && !busy && $("lookup") === null && $("detailSheet").hidden) startTour(shown ? "back" : "front"); }, 650);
    } // looking a word up before answering would give the card away
    renderDots();
    const slot = $("cardSaveSlot");
    slot.innerHTML = "";
    slot.appendChild(saveBtn("p", current.id, "card-save"));
    $("cardEnglish").textContent = current.english;
    $("card").classList.toggle("revealed", revealed);
    $("cardBack").hidden = !revealed;
    // a phrase you know well comes back with one word missing instead of blank
    const gap = null; // fill-the-gap cards are switched off: the owner did not want them (gapFor is kept, unused)
    const gapBox = $("cardGap");
    gapBox.hidden = !gap;
    gapBox.innerHTML = "";
    if (gap) {
      label.textContent = "Fill the gap";
      const line = el("div", "gap-line");
      segment(current).forEach((c, i) => {
        if (i) line.append(" ");
        if (i === gap.i) { line.appendChild(el("span", "gap")); const tail = c.raw.replace(/^[\p{L}'’]+/u, ""); if (tail) line.append(tail); }
        else line.append(c.raw);
      });
      gapBox.append(line, el("div", "gap-hint", "missing: " + gap.e));
    }
    const hint = $("cardHint");
    hint.hidden = revealed;
    hint.textContent = gap ? "Say the whole sentence, then tap" : "Say it, then tap";
    if (!revealed) return;
    const py = $("cardPinyin"), note = $("toneNote");
    py.innerHTML = "";
    note.hidden = true;
    const ch = segment(current);
    if (ch.length && ch[0].pinyin) {
      ch.forEach((c, i) => {
        if (i) py.append(" ");
        const why = sandhiNote(c);
        if (!why) { py.appendChild(toned(c.raw)); return; }
        const sp = el("span", "sandhi");
        sp.setAttribute("role", "button");
        sp.appendChild(toned(c.raw));
        sp.onclick = (e) => { e.stopPropagation(); note.textContent = why; note.hidden = false; };
        py.appendChild(sp);
      });
    } else py.appendChild(toned(current.pinyin));
    py.classList.toggle("long", current.pinyin.length > 34);
    $("cardHanzi").textContent = current.hanzi;
    fillNote($("cardTip"), "Memory tip", current.tip);
    fillNote($("cardPattern"), "Pattern", current.pattern);
    patLink($("cardPattern"), current, true);
    const w = $("cardWords");
    w.innerHTML = "";
    w.hidden = false;
    w.append(el("b", "note-h", "Word by word"), glossRow(current, true));
  }
  // why bù or yī changed tone in this word, or "" when nothing changed
  function sandhiNote(c) {
    const py = c.pinyin.toLowerCase();
    if (c.text.includes("不") && py.includes("bú")) return "bù (not) is said bú before a falling tone, as in bú shì and bú yào. Everywhere else it stays bù.";
    if (c.text.includes("一") && /y[íì]/.test(py)) {
      return py.includes("yí") ? "yī (one) is said yí before a falling tone, as in yíxià and yí ge."
        : "yī (one) is said yì before a flat, rising or dipping tone, as in yìqǐ and yìdiǎn.";
    }
    return "";
  }
  // which word to hide on a card you already know well (box 3 and up), fixed for the session
  function gapFor(p) {
    const s = session, pr = state.progress[p.id];
    if (!s || !pr || pr.box < 3) return null;
    if (p.id in s.gap) return s.gap[p.id];
    const ch = segment(p);
    let pickable = [];
    if (ch.length >= 3 && ch[0].pinyin) {
      const all = ch.map((c, i) => ({ i, e: meaningOf(p, c.text), c })).filter((x) => x.e && !FILLER.has(x.c.text));
      const key = new Set((p.words || []).map((w) => w.h));
      pickable = all.filter((x) => key.has(x.c.text));
      if (!pickable.length) pickable = all.filter((x) => Array.from(x.c.text).length >= 2);
    }
    return (s.gap[p.id] = pickable.length ? pick(pickable) : null);
  }
  // one segment per card: green got it, red missed and coming back, outlined is the current card
  function renderDots() {
    const s = session, box = $("runSegs");
    box.innerHTML = "";
    box.classList.toggle("many", s.ids.length > 14);
    let retry = 0, pos = 0;
    s.ids.forEach((id, i) => {
      const cur = current && current.id === id;
      const missed = s.first[id] === false && !s.got[id];
      if (missed && !cur) retry++;
      if (cur) pos = i + 1;
      const cls = "pseg" + (s.got[id] ? " got" : missed ? " miss" : "") + (cur ? " cur" : "");
      if (s.undo[id] && !cur) { // a finished card: its bar takes you back to it
        const b = btn(cls + " tap", null, () => lookBack(id));
        b.setAttribute("aria-label", "Go back to card " + (i + 1));
        box.appendChild(b);
      } else box.appendChild(el("span", cls));
    });
    box.setAttribute("aria-label", s.done + " of " + s.total + " done");
    $("cardPos").textContent = pos ? pos + " of " + s.ids.length : "";
    const pill = $("retryPill");
    pill.hidden = !retry || !!s.back;
    pill.textContent = retry + " to retry";
  }
  function reveal() {
    if (!current || revealed || busy) return;
    revealed = true;
    sfx("flip");
    const c = $("card");
    const finish = () => { renderCard(); speak(current.hanzi, true); };
    if (reduceMotion) return finish();
    busy = true;
    c.classList.remove("card-in");
    c.classList.add("flip-out");
    setTimeout(() => {
      if (!current) { busy = false; c.classList.remove("flip-out"); return; }
      finish();
      c.classList.remove("flip-out");
      c.classList.add("flip-in");
      busy = false;
      setTimeout(() => c.classList.remove("flip-in"), 240);
    }, 150);
  }
  function grade(gotIt) {
    if (!current || !revealed || busy || !session) return;
    const id = current.id;
    if (session.back) { undoGrade(id); session.back = false; }
    // a right answer turns the glow green for a moment; it fades back to orange by itself
    if (gotIt) { const a = $("aura"); a.classList.add("ok"); clearTimeout(a._t); a._t = setTimeout(() => a.classList.remove("ok"), 700); }
    const u = { pr: state.progress[id] ? JSON.parse(JSON.stringify(state.progress[id])) : null, got: gotIt, first: !(id in session.first), fresh: false };
    session.undo[id] = u;
    const pr = prog(id), owed = !pr.got || !pr.due || pr.due <= Date.now(), r0 = rk().r;
    pr.seen++;
    pr.last = Date.now();
    if (!(id in session.first)) session.first[id] = gotIt;
    if (gotIt) {
      if (!pr.got) { pr.at = Date.now(); session.newIds.push(id); u.fresh = true; }
      pr.got++;
      // "go through again" after a round is free practice: a second right answer does not move the card on
      if (!session.o.free) {
        pr.box = pr.box === 0 ? 2 : Math.min(pr.box + 1, MAX_BOX);
        pr.due = addDays(startOfToday(), BOX_DAYS[pr.box]);
      }
      session.got[id] = true;
      session.done++;
      // self-marked, so it pays a little and only when the card was new or due; a miss never costs anything
      if (!session.o.free) { rate("c", id, true, { pts: u.fresh ? 3 : owed ? pr.box : 0 }); quest("cards"); if (owed && !u.fresh) quest("review"); }
      u.rk = rk().r - r0;
    } else {
      pr.missed++;
      noteMiss(pr);
      pr.box = 1;
      pr.due = addDays(startOfToday(), 1); // it is retried in this session, then again tomorrow
      queue.splice(Math.min(3, queue.length), 0, id); // comes back after a few other cards
    }
    save();
    sfx(gotIt ? "ok" : "bad");
    buzz(gotIt ? 8 : 30);
    if (gotIt) spark($("btnGot"));
    combo(gotIt);
    setRunProgress(session.done, session.total);
    const c = $("card");
    const go = () => {
      c.classList.remove("out-right", "out-left");
      busy = false;
      if (!session) return;
      if (queue.length) nextCard(); else finishCards();
    };
    if (reduceMotion) return go();
    busy = true;
    c.classList.remove("card-in", "flip-in");
    c.classList.add(gotIt ? "out-right" : "out-left");
    setTimeout(go, 240);
  }
  function firstTry(s) {
    const firsts = Object.values(s.first);
    return firsts.length ? Math.round((firsts.filter(Boolean).length / firsts.length) * 100) : 100;
  }
  // a light day: five cards keep the streak alive, at most twice a week (Monday to Sunday)
  const LIGHT_SIZE = 5, LIGHT_PER_WEEK = 2;
  function lightLeft() {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    let used = 0;
    for (let i = 0; i < 7; i++) { if (state.light.includes(dayKey(d))) used++; d.setDate(d.getDate() + 1); }
    return Math.max(0, LIGHT_PER_WEEK - used);
  }
  function finishCards() {
    current = null;
    state.resume = null;
    hush();
    const s = session;
    if (s.o.light && !goalMet()) {
      const k = dayKey();
      if (!state.light.includes(k)) state.light.push(k);
      state.metDays.push(k);
      save();
    }
    const firstMiss = s.ids.filter((id) => s.first[id] === false);
    logSession(s.o.mode === "new" ? "learn" : s.o.mode === "review" ? "review" : "cards", s.total, s.total - firstMiss.length, firstMiss);
    if (s.o.flow) {
      panel({
        mood: "happy", title: "Cards done", mid: true,
        buttons: [
          ["Quick quiz", "btn-primary", () => { if (!startQuiz(s.ids.map(byId), { exact: true, n: 6, flow: s, back: runBack })) doneCards(s); }],
          ["Skip", "", () => doneCards(s)]
        ]
      });
      sfx("ok");
      return;
    }
    doneCards(s);
  }
  // words from this round's cards that are on the To learn list (picked on a card back, or there already)
  function roundWords(s) {
    vocab();
    const out = [], seen = new Set();
    const add = (h) => { if (seen.has(h) || !toLearn(h) || !VMAP.get(h)) return; seen.add(h); out.push(VMAP.get(h)); };
    s.ids.map(byId).filter(Boolean).forEach((p) => {
      breakdown(p).forEach((x) => add(x.h));
      Object.keys(state.dict).forEach((h) => { if (state.dict[h][2] === p.id) add(h); });
    });
    return out;
  }
  function doneCards(s, quizScore) {
    const tiles = [["Cards", String(s.total), "blue"], ["Today", Math.floor(todaySeconds() / 60) + " min", "green"]];
    tiles.unshift(quizScore ? ["Quiz", quizScore, "gold"] : ["First try", firstTry(s) + "%", "gold"]);
    const sections = [];
    const retried = s.ids.filter((id) => s.first[id] === false);
    const marked = roundWords(s);
    const wordRound = () => startWords({ only: marked, back: runBack });
    if (marked.length) {
      const d = el("div", "words");
      d.appendChild(wordChips(marked));
      sections.push(["Words to learn", d, ["Practise " + (marked.length > 1 ? "these " + marked.length : "it"), wordRound]]);
    }
    // the whole round, to look over: a red edge marks a card that needed a retry
    const list = el("div", "mini-list");
    s.ids.map(byId).filter(Boolean).forEach((p) => {
      const b = miniRow(p);
      b.classList.add(s.first[p.id] === false ? "redo" : "ok");
      list.appendChild(b);
    });
    const again = () => startCards(s.list, Object.assign({}, s.o, { ids: s.ids.slice(), free: true, flow: false, light: false, size: 0 }));
    sections.push(["This round", list, ["Go through again", again]]);
    const fresh = learnedSections(s).filter((x) => /word/.test(x[0]));
    const buttons = [[s.o.flow && !goalMet() ? "Keep going" : "One more round", "btn-primary", () => startCards(s.list, Object.assign({}, s.o, { ids: null, free: false, light: false, size: 0 }))]];
    buttons.push(["Done", "", exitRun]);
    panel({
      title: s.o.light ? "Light day done" : s.o.flow ? (goalMet() ? "Goal done for today" : "Round complete") : "Session complete",
      text: s.o.light ? "Streak safe: " + plural(streak(), "day") : s.o.flow && !goalMet() ? minutesLeft() + " min to go today" : "",
      tiles, sections: sections.concat(fresh), cheer: true, perfect: !retried.length && (!quizScore || quizScore.split("/")[0] === quizScore.split("/")[1]),
      buttons
    });
  }

  /* ---------------- quiz: a short round that mixes three question types ---------------- */
  let quiz = null;
  const FILLER = new Set(["了", "吗", "吧", "的", "呢", "啊", "呀", "得", "地", "着", "过", "个"]);
  function weightedPick(list) {
    // favour phrases you have met, and among those the ones you miss
    const w = list.map((p) => { const pr = state.progress[p.id]; return pr && pr.seen ? 6 + pr.missed * 3 + (MAX_BOX - pr.box) : 1; });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  // which stretch of the sentence to rebuild: all of a short one, one clause of a long one
  function orderPlan(p) {
    const ch = segment(p);
    if (ch.length >= 3 && ch.length <= 8) return { from: 0, to: ch.length };
    const clauses = [];
    let s = 0;
    ch.forEach((c, i) => { if (c.end || i === ch.length - 1) { clauses.push({ from: s, to: i + 1 }); s = i + 1; } });
    const ok = clauses.filter((c) => c.to - c.from >= 3 && c.to - c.from <= 8);
    return ok.length ? pick(ok) : null;
  }
  function matchWords(list) {
    const seen = new Set(), out = [];
    list.forEach((p) => (p.words || []).forEach((w) => {
      const key = plainPinyin(w.p);
      if (seen.has(w.h) || seen.has(key) || seen.has(w.e)) return;
      seen.add(w.h); seen.add(key); seen.add(w.e);
      out.push(w);
    }));
    return out.length >= 4 ? shuffle(out).slice(0, 5) : null;
  }
  // o: { exact (use exactly these phrases), n, flow (the card session this follows), back }
  function startQuiz(pool, o) {
    o = o || {};
    const n = o.n || 8;
    const usable = pool.filter((p) => p && segment(p).length >= 2);
    if (usable.length < 2) { toast("Not enough phrases here for a quiz."); return false; }
    let chosen;
    if (o.exact) chosen = shuffle(usable).slice(0, n - 1);
    else {
      chosen = [];
      const left = usable.slice();
      while (chosen.length < n - 1 && left.length) {
        const p = weightedPick(left);
        chosen.push(p);
        left.splice(left.indexOf(p), 1);
      }
    }
    let flip = Math.random() < 0.5;
    const items = chosen.map((p) => {
      const plan = orderPlan(p);
      flip = !flip;
      return plan && flip ? { type: "order", p, plan } : { type: "blank", p };
    });
    const words = matchWords(chosen) || matchWords(shuffle(usable).slice(0, 40));
    if (words) items.splice(Math.ceil(items.length / 2), 0, { type: "match", words });
    quiz = { items, i: -1, asked: items.length, right: 0, missed: [], o, pool };
    enterRun(o.back);
    nextQuestion();
    return true;
  }
  function nextQuestion() {
    hideSheet();
    if (!quiz) return;
    quiz.i++;
    if (quiz.i >= quiz.items.length) return finishQuiz();
    setRunProgress(quiz.i, quiz.items.length);
    showRunPart("quizBox");
    const box = $("quizBox");
    box.innerHTML = "";
    box.classList.remove("quiz"); void box.offsetWidth; box.classList.add("quiz");
    const item = quiz.items[quiz.i];
    if (item.type === "match") matchQuiz(item, box);
    else if (item.type === "order") orderQuiz(item, box);
    else if (item.type === "spot") spotQuiz(item, box);
    else if (item.type === "say") sayQuiz(item, box);
    else if (item.type === "choose") chooseQuiz(item, box);
    else blankQuiz(item, box);
  }
  function answered(item, ok) {
    if (!quiz) return;
    if (item.type === "choose") return choiceAnswered(item, ok);
    if (!item.retry) {
      if (ok) quiz.right++;
      else if (item.p) quiz.missed.push(item.p);
      if (item.p && item.type === "say") { if (ok) rate("c", "s" + item.p.id, true, { pts: 2 }); } // said and self-marked
      else if (item.p) { rate("v", item.p.id, ok, { d: PH_D[item.p.level || 1] }); if (ok) quest("quiz"); }
      else if (ok) { rate("v", "m" + quiz.i, true, { pts: 3 }); quest("quiz"); }
    }
    if (item.g && quiz.patRes) {
      const key = pid(item.g.pt);
      const r = quiz.patRes[key] || (quiz.patRes[key] = { n: 0, right: 0, miss: 0 });
      r.n++;
      if (ok) r.right++;
      else if (!item.retry) r.miss++;
    }
    if (item.p && !ok) {
      const pr = prog(item.p.id);
      pr.missed++;
      noteMiss(pr);
      save();
      if (!item.retry) { // ask it once more at the end, the other way round
        const extra = item.g ? { g: item.g, pat: item.pat } : {};
        if (item.type === "spot" || item.type === "say") quiz.items.push(Object.assign({}, item, { retry: true }));
        else {
          const plan = item.type === "blank" ? orderPlan(item.p) : null;
          quiz.items.push(Object.assign(plan ? { type: "order", p: item.p, plan, retry: true } : { type: "blank", p: item.p, retry: true }, extra));
        }
      }
    }
    setRunProgress(quiz.i + 1, quiz.items.length);
    sfx(ok ? "ok" : "bad");
    buzz(ok ? 8 : 30);
    combo(ok);
    const title = !item.p ? "All matched!" : ok ? pick(["Nice!", "Correct!", "Great job!", "You got it!"]) : "Correct answer";
    showSheet(ok, item.p, title);
  }
  function finishQuiz() {
    const q = quiz;
    const score = q.right + "/" + q.asked;
    if (q.o.choice) return finishChoice(q, score);
    if (q.o.pat) {
      const missKeys = [];
      Object.keys(q.patRes || {}).forEach((key) => {
        const r = q.patRes[key], rec = patProg(key);
        if (r.miss === 0) {
          rec.box = Math.min((rec.box || 0) + 1, MAX_BOX);
          rec.ok = (rec.ok || 0) + 1;
          rec.due = addDays(startOfToday(), BOX_DAYS[rec.box]);
        } else {
          rec.box = 1;
          rec.missed = (rec.missed || 0) + 1;
          noteMiss(rec);
          rec.due = addDays(startOfToday(), 1);
          missKeys.push("t:" + key);
        }
        rec.seen = (rec.seen || 0) + 1;
        rec.last = Date.now();
      });
      save();
      logSession("patterns", q.asked, q.right, missKeys.concat(q.missed.map((p) => p.id)));
      const sections = [];
      const pl = el("div", "mini-list");
      Object.keys(q.patRes || {}).forEach((key) => {
        const g = patGroup(key);
        if (!g) return;
        const row = el("div", "pat-result"), m = el("div", "li-main");
        m.append(el("div", "mini-py", g.pt.t), el("div", "mini-en", q.patRes[key].miss ? "Back tomorrow" : patStatusText(key)));
        row.append(patDot(key), m);
        pl.appendChild(row);
      });
      sections.push(["Patterns", pl]);
      if (q.missed.length) {
        const list = el("div", "mini-list");
        q.missed.forEach((p) => list.appendChild(miniRow(p)));
        sections.push(["Missed", list]);
      }
      panel({
        title: q.right === q.asked ? "Perfect round" : "Drill done",
        tiles: [["Score", score, "gold"], ["Missed", String(q.missed.length), "blue"], ["Today", Math.floor(todaySeconds() / 60) + " min", "green"]],
        sections, cheer: true, perfect: q.right === q.asked,
        buttons: [["Practise again", "btn-primary", () => startPatternDrill(q.keys, q.o)], ["Done", "", exitRun]]
      });
      return;
    }
    logSession("quiz", q.asked, q.right, q.missed.map((p) => p.id));
    if (q.o.gate) return finishRankTest(q, score);
    if (q.o.flow) { doneCards(q.o.flow, score); return; }
    const sections = [];
    if (q.missed.length) {
      const list = el("div", "mini-list");
      q.missed.forEach((p) => list.appendChild(miniRow(p)));
      sections.push(["Missed", list]);
    }
    panel({
      title: q.right === q.asked ? "Perfect round" : "Quiz complete",
      tiles: [["Score", score, "gold"], ["Missed", String(q.missed.length), "blue"], ["Today", Math.floor(todaySeconds() / 60) + " min", "green"]],
      sections, cheer: true, perfect: q.right === q.asked,
      buttons: [["Another round", "btn-primary", () => startQuiz(q.pool, q.o)], ["Done", "", exitRun]]
    });
  }
  function showSheet(ok, p, title, why) {
    const s = $("sheet");
    s.className = "sheet " + (ok ? "ok" : "bad");
    $("sheetTitle").innerHTML = '<span class="badge">' + (ok ? ICON.check : ICON.cross) + "</span>";
    $("sheetTitle").appendChild(el("span", null, title));
    const body = $("sheetBody");
    body.innerHTML = "";
    if (p) {
      const py = el("div", "pinyin"); py.textContent = p.pinyin;
      const hz = el("div", "hanzi hz", p.hanzi); hz.lang = "zh-CN";
      body.append(py, hz, el("div", "en", p.english));
      if (why) { const n = el("div", "note tip"); fillNote(n, "Why", why); body.appendChild(n); }
      else if (!ok && p.tip) { const n = el("div", "note tip"); fillNote(n, "Memory tip", p.tip); body.appendChild(n); }
      const listen = el("div", "listen");
      fillListen(listen, () => p.hanzi);
      body.appendChild(listen);
      speak(p.hanzi, true);
    }
    showNow(s);
    $("sheetNext").focus({ preventScroll: true });
  }
  function hideSheet() { leave($("sheet"), 170); }

  function blankQuiz(item, box) {
    const p = item.p;
    const chunks = segment(p);
    let idxs = chunks.map((c, i) => i).filter((i) => !FILLER.has(chunks[i].text));
    if (!idxs.length) idxs = chunks.map((c, i) => i);
    // for pattern phrases, usually blank out a piece of the pattern itself
    if (p.pattern && (item.pat || Math.random() < 0.6)) {
      const pat = plainPinyin(p.pattern);
      const inPat = idxs.filter((i) => chunks[i].pinyin && new RegExp("(^|[^a-z])" + plainPinyin(chunks[i].pinyin) + "([^a-z]|$)").test(pat));
      if (inPat.length) idxs = inPat;
    }
    const k = pick(idxs);
    const answer = chunks[k];
    box.append(el("div", "quiz-kicker", "Fill the gap"), el("div", "prompt-en", p.english));
    const sent = el("div", "sentence");
    let blankEl;
    chunks.forEach((c, i) => {
      if (i === k) { blankEl = el("span", "blank"); sent.appendChild(blankEl); }
      else sent.appendChild(stack(c.pinyin, c.text));
    });
    box.appendChild(sent);
    const len = Array.from(answer.text).length;
    const inPhrase = new Set(chunks.map((c) => c.text));
    const pool = shuffle(getChunkPool().filter((c) => !inPhrase.has(c.text) && !FILLER.has(c.text) && c.pinyin !== answer.pinyin));
    const same = pool.filter((c) => Array.from(c.text).length === len);
    const opts = shuffle([answer].concat(same.concat(pool).slice(0, 3)));
    const grid = el("div", "options");
    opts.forEach((c) => {
      const b = btn("opt");
      b.appendChild(stack(c.pinyin, c.text));
      b.dataset.t = c.text;
      b.onclick = () => {
        if (grid.dataset.done) return;
        grid.dataset.done = "1";
        const ok = c.text === answer.text;
        b.classList.add(ok ? "right" : "wrong");
        [...grid.children].forEach((x) => { if (!ok && x.dataset.t === answer.text) x.classList.add("right"); x.disabled = true; });
        blankEl.classList.add("filled");
        blankEl.appendChild(stack(answer.pinyin, answer.text));
        answered(item, ok);
      };
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }

  function orderQuiz(item, box) {
    const p = item.p, all = segment(p), plan = item.plan;
    const chunks = all.slice(plan.from, plan.to);
    const partial = chunks.length < all.length;
    const target = chunks.map((c) => c.text).join("");
    let tiles = shuffle(chunks.map((c, i) => ({ c, i })));
    if (tiles.map((t) => t.c.text).join("") === target) tiles = tiles.slice(1).concat(tiles[0]); // never start solved
    box.append(el("div", "quiz-kicker", partial ? "Build the gap" : "Put in order"), el("div", "prompt-en", p.english));
    if (partial) {
      const ctx = el("div", "context");
      const before = all.slice(0, plan.from).map((c) => c.raw).join(" ");
      const after = all.slice(plan.to).map((c) => c.raw).join(" ");
      if (before) ctx.append(before + " ");
      ctx.appendChild(el("span", "gap"));
      if (after) ctx.append(" " + after);
      box.appendChild(ctx);
    }
    const line = el("div", "answer-line");
    const bank = el("div", "tiles");
    const check = btn("btn btn-primary wide", "Check");
    check.disabled = true;
    const picked = [];
    const makeTile = (t) => { const b = btn("tile"); b.appendChild(stack(t.c.pinyin, t.c.text)); return b; };
    tiles.forEach((t) => {
      const b = makeTile(t);
      b.onclick = () => {
        if (b.classList.contains("used") || check.hidden) return;
        b.classList.add("used");
        picked.push(t);
        const lb = makeTile(t);
        lb.onclick = () => { // tap a placed tile to send it back
          if (check.hidden) return;
          picked.splice(picked.indexOf(t), 1);
          lb.remove();
          b.classList.remove("used");
          check.disabled = true;
        };
        line.appendChild(lb);
        check.disabled = picked.length !== tiles.length;
      };
      bank.appendChild(b);
    });
    check.onclick = () => {
      const ok = picked.map((t) => t.c.text).join("") === target;
      [...line.children].forEach((b) => { b.classList.add(ok ? "right" : "wrong"); b.disabled = true; });
      check.hidden = true;
      answered(item, ok);
    };
    box.append(line, bank, check);
  }

  function matchQuiz(item, box) {
    const words = item.words;
    box.append(el("div", "quiz-kicker", "Match the pairs"));
    const grid = el("div", "pairs");
    const left = words.map((w) => ({ w, side: "l" })), right = shuffle(words.map((w) => ({ w, side: "r" })));
    let sel = null, matched = 0, lock = false;
    const mk = (it) => {
      const b = btn("tile m" + (it.side === "r" ? " en" : ""));
      if (it.side === "l") b.appendChild(stack(it.w.p, it.w.h)); else b.textContent = it.w.e;
      b.onclick = () => {
        if (lock || b.classList.contains("gone")) return;
        if (it.side === "l") speak(it.w.h, true);
        if (!sel || sel.it.side === it.side) {
          if (sel) sel.b.classList.remove("sel");
          sel = { it, b }; b.classList.add("sel");
          return;
        }
        const a = sel; sel = null;
        a.b.classList.remove("sel");
        if (a.it.w === it.w) {
          [a.b, b].forEach((x) => x.classList.add("right", "gone"));
          sfx("pair");
          if (++matched === words.length) setTimeout(() => answered(item, true), 350);
        } else {
          lock = true;
          [a.b, b].forEach((x) => x.classList.add("wrong"));
          sfx("bad");
          setTimeout(() => { [a.b, b].forEach((x) => x.classList.remove("wrong")); lock = false; }, 450);
        }
      };
      return b;
    };
    for (let i = 0; i < words.length; i++) grid.append(mk(left[i]), mk(right[i]));
    box.appendChild(grid);
  }

  /* ---------------- climb: an arcade round that gets harder as you go ---------------- */
  let game = null;
  const CLIMB_STEP = 4; // right answers needed to reach the next stage
  function climbRules(stage) {
    return {
      levels: stage <= 2 ? [1] : stage <= 5 ? [1, 2, 2] : [2, 3, 3],
      min: stage <= 1 ? 2 : stage <= 3 ? 3 : stage <= 5 ? 4 : 5,
      max: stage <= 1 ? 3 : stage <= 2 ? 4 : stage <= 3 ? 5 : stage <= 4 ? 6 : stage <= 5 ? 7 : 8,
      extra: stage <= 2 ? 0 : stage <= 4 ? 1 : stage <= 6 ? 2 : 3,
      timed: stage >= 3
    };
  }
  function climbNote(stage) {
    if (stage === 2) return "longer phrases";
    if (stage === 3) return "a timer and a decoy tile";
    if (stage === 5) return "two decoy tiles";
    if (stage === 6) return "complex sentences";
    if (stage === 7) return "three decoy tiles";
    return "less time";
  }
  // which tiles to build: the whole phrase if it fits the stage, else one clause of it
  function climbPlan(p, min, max) {
    const ch = segment(p);
    if (!ch.length || !ch[0].pinyin || ch.length < min) return null;
    if (ch.length <= max) return { from: 0, to: ch.length };
    const clauses = [];
    let s = 0;
    ch.forEach((c, i) => { if (c.end || i === ch.length - 1) { clauses.push({ from: s, to: i + 1 }); s = i + 1; } });
    const ok = clauses.filter((c) => c.to - c.from >= Math.max(3, min) && c.to - c.from <= max);
    return ok.length ? pick(ok) : null;
  }
  function climbPick(g, rules) {
    const level = pick(rules.levels), pool = g.pool;
    for (let i = 0; i < 600; i++) {
      const p = pick(pool);
      if (g.used.has(p.id)) continue;
      if (i < 400 && (p.level || 1) !== level) continue;
      const plan = i < 500 ? climbPlan(p, rules.min, rules.max) : climbPlan(p, 2, 8);
      if (plan) return { p, plan };
    }
    g.used.clear();
    const p = shuffle(pool).find((x) => climbPlan(x, 2, 8));
    return { p, plan: climbPlan(p, 2, 8) };
  }
  function startGame() {
    session = null; quiz = null; dlg = null; wsess = null; rush = null;
    // plays from the Practice filter when it holds enough buildable phrases, otherwise from everything
    let pool = filtered();
    if (pool.length < ALL.length) {
      const usable = pool.filter((p) => climbPlan(p, 2, 8));
      if (usable.length >= 12) pool = usable;
      else { pool = ALL; toast("Filter too small, so Climb uses all phrases."); }
    }
    game = { stage: 1, inStage: 0, score: 0, lives: 3, streak: 0, right: 0, used: new Set(), missed: [], q: null, pool };
    enterRun("practice");
    climbNext();
  }
  function climbNext() {
    const g = game;
    if (!g) return;
    const stage = g.stage, rules = climbRules(stage);
    const pk = climbPick(g, rules);
    const p = pk.p, all = segment(p), chunks = all.slice(pk.plan.from, pk.plan.to);
    g.used.add(p.id);
    const partial = chunks.length < all.length;
    const target = chunks.map((c) => c.text).join("");
    const own = new Set(chunks.map((c) => c.text));
    let tiles = chunks.map((c) => ({ c }));
    const pool = getChunkPool();
    for (let k = 0, t = 0; k < rules.extra && t < 60; t++) {
      const c = pick(pool);
      if (own.has(c.text)) continue;
      own.add(c.text);
      tiles.push({ c });
      k++;
    }
    tiles = shuffle(tiles);
    if (tiles.length === chunks.length && tiles.map((t) => t.c.text).join("") === target) tiles = tiles.slice(1).concat(tiles[0]);

    showRunPart("quizBox");
    hideSheet();
    setRunProgress(g.inStage, CLIMB_STEP);
    $("runCount").textContent = "Stage " + stage;
    const box = $("quizBox");
    box.innerHTML = "";

    const hud = el("div", "climb-hud");
    const hearts = el("div", "hearts");
    const drawHearts = () => {
      hearts.innerHTML = "";
      for (let i = 0; i < 3; i++) { const h = el("span", i < g.lives ? "" : "lost"); h.innerHTML = ICON.heart; hearts.appendChild(h); }
      hearts.setAttribute("aria-label", plural(g.lives, "life").replace("lifes", "lives") + " left");
    };
    drawHearts();
    const score = el("b", "climb-score", String(g.score));
    score.id = "climbScore";
    hud.append(hearts, score);
    const timer = el("div", "climb-timer" + (rules.timed ? "" : " off"));
    const bar = el("div");
    timer.appendChild(bar);
    box.append(hud, timer, el("div", "quiz-kicker", partial ? "Build the gap" : "Put in order"), el("div", "prompt-en", p.english));
    if (partial) {
      const ctx = el("div", "context");
      const before = all.slice(0, pk.plan.from).map((c) => c.raw).join(" ");
      const after = all.slice(pk.plan.to).map((c) => c.raw).join(" ");
      if (before) ctx.append(before + " ");
      ctx.appendChild(el("span", "gap"));
      if (after) ctx.append(" " + after);
      box.appendChild(ctx);
    }
    const line = el("div", "answer-line");
    const bank = el("div", "tiles");
    const foot = el("div", "climb-foot");
    box.append(line, bank, foot);

    const q = { done: false, left: 1, target };
    g.q = q;
    const limit = Math.max(8, 10 + 3 * tiles.length - (stage - 3)) * 1000;
    const picked = [];

    const finish = (ok, timeout) => {
      if (q.done || game !== g) return;
      q.done = true;
      [...line.children].forEach((b) => { b.classList.add(ok ? "right" : "wrong"); b.disabled = true; });
      [...bank.children].forEach((b) => { b.disabled = true; });
      sfx(ok ? "ok" : g.lives > 1 ? "bad" : "over");
      buzz(ok ? 8 : 30);
      combo(ok);
      speak(p.hanzi, true);
      rate("v", p.id, ok, { d: PH_D[p.level || 1] });
      if (ok) quest("quiz");
      if (ok) {
        g.right++;
        g.streak++;
        const pts = 10 * stage + Math.min(g.streak - 1, 10) * 2 + (rules.timed ? Math.round(q.left * 10 * stage) : 0);
        g.score += pts;
        score.textContent = String(g.score);
        score.classList.add("bump");
        hud.appendChild(el("span", "climb-plus", "+" + pts));
        spark(line);
        g.inStage++;
        let up = false;
        if (g.inStage >= CLIMB_STEP) { g.stage++; g.inStage = 0; up = true; }
        setRunProgress(up ? CLIMB_STEP : g.inStage, CLIMB_STEP);
        $("runCount").textContent = "Stage " + stage;
        if (up) { sfx("stage"); confetti(); toast("Stage " + g.stage + ": " + climbNote(g.stage)); }
        setTimeout(() => { if (game === g && g.q === q) climbNext(); }, up ? 1300 : 900);
        return;
      }
      g.lives--;
      g.streak = 0;
      g.missed.push(p);
      const pr = prog(p.id);
      pr.missed++;
      noteMiss(pr);
      save();
      drawHearts();
      hearts.classList.add("hit");
      const ans = el("div", "climb-answer");
      const py = el("div", "pinyin");
      py.textContent = p.pinyin;
      ans.append(el("div", "climb-why", timeout ? "Out of time" : "It was"), py, el("div", "en", p.english));
      const next = btn("btn btn-primary wide", g.lives > 0 ? "Next" : "See score", () => { if (game !== g) return; if (g.lives > 0) climbNext(); else climbOver(); });
      foot.append(ans, next);
      next.focus({ preventScroll: true });
    };

    const makeTile = (t) => { const b = btn("tile"); b.appendChild(stack(t.c.pinyin, t.c.text)); return b; };
    tiles.forEach((t) => {
      const b = makeTile(t);
      b.onclick = () => {
        if (q.done || b.classList.contains("used") || picked.length >= chunks.length) return;
        b.classList.add("used");
        picked.push(t);
        const lb = makeTile(t);
        lb.onclick = () => { // tap a placed tile to send it back
          if (q.done) return;
          picked.splice(picked.indexOf(t), 1);
          lb.remove();
          b.classList.remove("used");
        };
        line.appendChild(lb);
        if (picked.length === chunks.length) finish(picked.map((x) => x.c.text).join("") === target, false);
      };
      bank.appendChild(b);
    });

    if (rules.timed) {
      let last = performance.now(), spent = 0;
      const frame = (now) => {
        if (game !== g || g.q !== q || q.done) return;
        spent += Math.min(now - last, 200); // time away from the app does not count
        last = now;
        q.left = Math.max(0, 1 - spent / limit);
        bar.style.transform = "scaleX(" + q.left + ")";
        bar.classList.toggle("low", q.left < 0.25);
        if (q.left <= 0) { finish(false, true); return; }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  function climbOver() {
    const g = game;
    if (!g) return;
    const rec = state.game;
    const best = g.score > rec.best;
    if (best) rec.best = g.score;
    if (g.stage > rec.stage) rec.stage = g.stage;
    rec.plays++;
    save();
    logSession("climb", g.right + g.missed.length, g.right, g.missed.map((p) => p.id));
    const sections = [];
    if (g.missed.length) {
      const list = el("div", "mini-list");
      g.missed.forEach((p) => list.appendChild(miniRow(p)));
      sections.push(["Missed", list]);
    }
    g.q = null;
    panel({
      title: best && g.score > 0 ? "New best score" : "Game over",
      mood: best && g.score > 0 ? "cheer" : "happy",
      tiles: [["Score", String(g.score), "gold"], ["Stage", String(g.stage), "blue"], ["Best", String(rec.best), "green"]],
      sections, cheer: best && g.score > 0,
      buttons: [["Play again", "btn-primary", startGame], ["Done", "", exitRun]]
    });
  }

  /* ---------------- words: a frequency-ordered vocabulary course ---------------- */
  const TOPIC_NAMES = {
    people: "People", numbers: "Numbers", time: "Time", grammar: "Little words", verbs: "Actions",
    describing: "Describing", feelings: "Feelings", body: "Body and health", food: "Food", places: "Places",
    home: "Home", clothes: "Clothes", shopping: "Shopping", travel: "Travel", work: "Work and school",
    tech: "Tech", fun: "Fun", nature: "Nature", linking: "Linking words", phrases: "From your phrases", dict: "Added by you"
  };
  const WORD_NEW = 5;       // new words per session
  const WORD_TYPE_BOX = 3;  // from this box on, a review is typed instead of picked
  let VOCAB = [], VMAP = new Map(), vocabFor = -1;
  function vocab() {
    if (vocabFor === ALL.length) return VOCAB;
    VOCAB = WORD_DATA.map((x) => ({ h: x[0], p: x[1], e: x[2], t: x[3], n: x[4] }));
    VMAP = new Map(VOCAB.map((w) => [w.h, w]));
    // words taught inside phrases join the end of the list, so any of them can be practised
    ALL.forEach((ph) => (ph.words || []).forEach((w) => {
      if (VMAP.has(w.h)) return;
      const x = { h: w.h, p: w.p, e: w.e, t: "phrases", n: 5 };
      VMAP.set(w.h, x);
      VOCAB.push(x);
    }));
    Object.keys(state.dict).forEach((h) => {
      if (VMAP.has(h)) return;
      const x = { h, p: state.dict[h][0], e: state.dict[h][1], t: "dict", n: 5, c: state.dict[h][2] };
      VMAP.set(h, x);
      VOCAB.push(x);
    });
    vocabFor = ALL.length;
    return VOCAB;
  }
  function wrec(h) { return state.words[h]; }
  function wprog(h) {
    if (!state.words[h]) state.words[h] = { box: 0, due: 0, seen: 0, got: 0, missed: 0 };
    return state.words[h];
  }
  function wordKnown(w) { const r = wrec(w.h); return !!(r && (r.known || r.box >= 4)); }
  function wordStatus(w) { const r = wrec(w.h); return !r || !r.seen ? "new" : wordKnown(w) ? "known" : "learning"; }
  // "To learn": words the learner picked (on a card, in a word sheet, in the dictionary) or that a game sent
  // there. A word leaves the list by itself after LEARN_RUNS right answers in a row, one per session.
  const LEARN_RUNS = 3;
  function toLearn(h) { const r = state.words[h]; return !!(r && r.flag) || !!state.saved.w[h]; }
  function learnRun(h) { const r = state.words[h]; return r && r.run || 0; }
  function flaggedWords() {
    const m = state.saved.w;
    return vocab().filter((w) => toLearn(w.h)).sort((a, b) => (m[b.h] || 0) - (m[a.h] || 0));
  }
  function markLearn(h, on) {
    if (on) {
      const r = wprog(h);
      if (!state.saved.w[h]) state.saved.w[h] = Date.now();
      if (!r.flag) r.run = 0;
      r.flag = true; r.known = false;
      if (r.box > 1) r.box = 1;
    } else {
      delete state.saved.w[h];
      const r = state.words[h];
      if (r) { delete r.flag; delete r.run; }
    }
  }
  function setFlag(w, on) { markLearn(w.h, on); save(); }
  function toggleLearn(h) {
    const on = !toLearn(h);
    // a word from the dictionary joins the word list, so it can be practised like any other
    if (on && !(vocab() && VMAP.has(h)) && DICT_SEEN.has(h)) {
      const d = DICT_SEEN.get(h);
      state.dict[h] = [d.p, d.e];
      vocabFor = -1;
    }
    markLearn(h, on);
    save(); buzz(8); sfx(on ? "on" : "off");
    return on;
  }
  function markKnown(w) {
    const r = wprog(w.h);
    r.known = true; r.seen = 1; r.box = MAX_BOX; delete r.flag; delete r.run; delete state.saved.w[w.h];
    r.due = addDays(startOfToday(), 14); // one typed check later, to catch a wrong "I know this"
    save();
  }
  // phrases from the library that use the word, shortest first
  const usesCache = new Map();
  function wordUses(w) {
    if (usesCache.has(w.h) && usesCache.get(w.h).n === ALL.length) return usesCache.get(w.h).list;
    let list = ALL.filter((p) => p.hanzi.includes(w.h) && segment(p).some((c) => c.text === w.h));
    if (!list.length) list = ALL.filter((p) => p.hanzi.includes(w.h));
    list = list.slice().sort((a, b) => a.hanzi.length - b.hanzi.length).slice(0, 4);
    usesCache.set(w.h, { n: ALL.length, list });
    return list;
  }
  function cleanPinyin(s) { return plainPinyin(s.replace(/v/gi, "ü")).replace(/[^a-z]/g, ""); }
  function normEn(s) {
    return s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9' ]/g, " ").replace(/\b(to|a|an|the)\b/g, " ").replace(/\s+/g, " ").trim();
  }
  function glosses(w) { return w.e.split(/[;\/,]/).map(normEn).filter(Boolean); }
  function enMatches(input, w) { const a = normEn(input); return !!a && glosses(w).includes(a); }
  function enTypable(w) { return glosses(w).some((g) => g.split(" ").length <= 2); }
  function wordOptions(w, dir) {
    const v = vocab(), list = [w], seenEn = new Set(glosses(w)), seenPy = new Set([cleanPinyin(w.p)]);
    const len = Array.from(w.h).length;
    const fits = (x) => x !== w && !glosses(x).some((g) => seenEn.has(g)) && !seenPy.has(cleanPinyin(x.p));
    const near = shuffle(v.filter((x) => x.t === w.t && Math.abs(x.n - w.n) <= 1 && fits(x)));
    const pools = [dir === "en2zh" ? near.filter((x) => Array.from(x.h).length === len) : near, near, shuffle(v.filter(fits).slice(0, 400))];
    pools.forEach((pool) => pool.forEach((x) => {
      if (list.length >= 4 || !fits(x)) return;
      list.push(x);
      glosses(x).forEach((g) => seenEn.add(g));
      seenPy.add(cleanPinyin(x.p));
    }));
    return shuffle(list);
  }

  let wsess = null;
  // mode "new": only new words. "review": unsure and due words, topped up with words you have met but
  // not seen for longest, so known words can be practised too. "mix" (default): both.
  function wordPlan(topic, mode, anyLevel) {
    const now = Date.now();
    const v = vocab().filter((w) => !topic || w.t === topic);
    // new words start at the chosen difficulty; easier ones are left alone, not marked
    const lvl = anyLevel ? 0 : state.settings.wlevel;
    const freshAll = v.filter((w) => { const r = wrec(w.h); return w.n >= lvl && !toLearn(w.h) && (!r || !r.seen); });
    if (mode === "new") return { flagged: [], due: [], fresh: freshAll.slice(0, WORD_NEW + 1) };
    const flagged = flaggedWords().slice(0, 6);
    let due = v.filter((w) => { const r = wrec(w.h); return r && r.seen && !toLearn(w.h) && r.due <= now; })
      .sort((a, b) => wrec(a.h).due - wrec(b.h).due).slice(0, 10 - flagged.length);
    if (mode === "review") {
      if (flagged.length + due.length < 8) {
        const inPlan = new Set(due);
        const older = v.filter((w) => { const r = wrec(w.h); return r && r.seen && !toLearn(w.h) && !inPlan.has(w) && !seenRecently(r); })
          .sort((a, b) => (wrec(a.h).last || 0) - (wrec(b.h).last || 0));
        due = due.concat(older.slice(0, 8 - flagged.length - due.length));
      }
      return { flagged, due, fresh: [] };
    }
    const room = flagged.length + due.length >= 8 ? 3 : WORD_NEW;
    return { flagged, due, fresh: freshAll.slice(0, room) };
  }
  // Every question shows the English and asks for the Chinese: typed as pinyin, or said out loud when typing
  // is off or the session is "say" (o.say). A word never met gets an intro card first.
  function startWords(o) {
    o = o || {};
    let plan;
    const met = (w) => { const r = wrec(w.h); return !!(r && r.seen); };
    if (o.only) { // a chosen list: words you have met are asked straight away, the rest are taught
      const list = o.only.slice(0, 10);
      plan = { flagged: list.filter((w) => !met(w)), due: list.filter(met), fresh: [] };
    } else plan = wordPlan(o.topic || state.settings.wtopic, o.mode, !!o.topic);
    const items = [];
    const count = {};
    const ask = (w) => { items.push({ w, dir: "en2zh", type: "recall" }); count[w.h] = (count[w.h] || 0) + 1; };
    const teach = (list) => list.forEach((w, i) => {
      items.push({ w, type: "intro" });
      if (i > 0) ask(list[i - 1]);
      if (i === list.length - 1) ask(w);
    });
    teach(plan.flagged.filter((w) => !met(w)));
    shuffle(plan.due.concat(plan.flagged.filter(met))).forEach(ask);
    teach(plan.fresh);
    if (!items.length) { toast(o.only ? "No words to practise" : o.mode === "review" ? "Nothing to review yet. Try Learn new." : "No new words left here"); return; }
    session = null; quiz = null; dlg = null; game = null; rush = null;
    wsess = { items, i: -1, o, left: count, miss: {}, fresh: plan.fresh.concat(plan.flagged), newDone: [], grad: [], reviewed: 0, right: 0, asked: 0, pending: null };
    enterRun(o.back || "words");
    wordNext();
  }
  function wordCommit() {
    const s = wsess, pd = s && s.pending;
    if (!pd) return;
    s.pending = null;
    const it = pd.item, h = it.w.h;
    if (!it.retry) { s.asked++; if (pd.ok) s.right++; }
    if (!pd.ok) {
      s.miss[h] = true;
      if (!it.retry) s.items.splice(Math.min(s.items.length, s.i + 4), 0, { w: it.w, dir: "en2zh", type: "recall", retry: true });
    }
    if (it.retry) return;
    if (state.settings.typing && !s.o.say) rate("v", "w" + h, pd.ok, { d: WD_D[Math.min(5, it.w.n || 3)] });
    else if (pd.ok) rate("c", "w" + h, true, { pts: 2 });
    if (pd.ok) quest("words");
    s.left[h]--;
    if (s.left[h] > 0) return;
    const r = wprog(h), was = r.seen;
    r.seen = 1;
    r.last = Date.now();
    if (s.miss[h]) { r.box = 1; r.missed++; r.known = false; noteMiss(r); if (toLearn(h)) r.run = 0; }
    else {
      r.box = Math.min(MAX_BOX, Math.max(1, r.box + 1)); r.got++;
      if (toLearn(h)) { // right often enough: the word leaves the To learn list by itself
        r.run = (r.run || 0) + 1;
        if (r.run >= LEARN_RUNS) { markLearn(h, false); s.grad.push(it.w); }
      }
    }
    r.due = addDays(startOfToday(), BOX_DAYS[r.box]);
    if (!was) s.newDone.push(it.w); else s.reviewed++;
    save();
  }
  function wordNext() {
    hideSheet();
    const s = wsess;
    if (!s) return;
    wordCommit();
    s.i++;
    if (s.i >= s.items.length) return wordsDone();
    setRunProgress(s.i, s.items.length);
    showRunPart("quizBox");
    const box = $("quizBox");
    box.innerHTML = "";
    box.classList.remove("quiz"); void box.offsetWidth; box.classList.add("quiz");
    const it = s.items[s.i];
    snapWords();
    if (it.type === "intro") wordIntro(it, box);
    else if (it.type === "recall") wordRecall(it, box);
    else if (it.type === "type") wordType(it, box);
    else wordChoice(it, box);
  }
  function wordFace(w, big) {
    const d = el("div", "wface" + (big ? " big" : ""));
    const py = el("div", "pinyin"); py.appendChild(toned(w.p));
    const hz = el("div", "hanzi hz", w.h); hz.lang = "zh-CN";
    d.append(py, hz);
    return d;
  }
  // the word inside a phrase, with buttons to hear the whole phrase said (normal and slow)
  function wordExample(w) {
    const ex = w.c && byId(w.c) || wordUses(w)[0];
    if (!ex) return null;
    const n = el("div", "note wex");
    const py = el("div", "wex-py"); py.appendChild(toned(ex.pinyin));
    const listen = el("div", "listen");
    fillListen(listen, () => ex.hanzi);
    listen.firstChild.lastChild.textContent = "Hear the phrase";
    n.append(el("b", "note-h", "In a phrase"), py, el("div", "wex-en", ex.english), listen);
    return n;
  }
  function wordIntro(it, box) {
    const w = it.w, s = wsess, r = wrec(w.h);
    box.append(el("div", "quiz-kicker", toLearn(w.h) ? "To learn" : "New word"), wordFace(w, true), el("div", "wmean", w.e));
    const listen = el("div", "listen");
    fillListen(listen, () => w.h);
    box.appendChild(listen);
    const exNote = wordExample(w);
    if (exNote) box.appendChild(exNote);
    const row = el("div", "actions stackable");
    row.append(
      btn("btn btn-primary wide", "Got it", wordNext),
      btn("btn wide", "I know this", () => {
        markKnown(w);
        s.items = s.items.filter((x, k) => k <= s.i || x.w !== w);
        s.fresh = s.fresh.filter((x) => x !== w);
        toast("Known. Checked again in 2 weeks.");
        wordNext();
      })
    );
    box.appendChild(row);
    speak(w.h, true);
  }
  // "Slight autocorrect": the tone marks, spaces and capitals never matter, ü can be typed as u or v, and one
  // wrong, missing or swapped letter is forgiven (two in a long word) unless what was typed is another word.
  function editDist(a, b) {
    const m = a.length, n = b.length;
    let prev2 = null, prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = cur;
    }
    return prev[n];
  }
  let PY_SET = null, pySetFor = -1;
  function pinyinCheck(input, w) {
    const a = cleanPinyin(input), t = cleanPinyin(w.p);
    if (!a) return { ok: false };
    if (a === t) return { ok: true };
    const v = vocab(), gs = new Set(glosses(w));
    // another word that means the same is right too
    const alt = v.find((x) => x !== w && cleanPinyin(x.p) === a && glosses(x).some((g) => gs.has(g)));
    if (alt) return { ok: true, alt };
    if (pySetFor !== v.length) { PY_SET = new Set(v.map((x) => cleanPinyin(x.p))); pySetFor = v.length; }
    const allow = t.length >= 9 ? 2 : t.length >= 4 ? 1 : 0;
    if (allow && !PY_SET.has(a) && editDist(a, t) <= allow) return { ok: true, typo: true };
    return { ok: false };
  }
  function wordAnswered(it, ok, typed, how) {
    const s = wsess;
    s.pending = { item: it, ok };
    sfx(ok ? "ok" : "bad");
    buzz(ok ? 8 : 30);
    combo(ok);
    const w = it.w;
    how = how || {};
    showSheet(ok, { pinyin: w.p, hanzi: w.h, english: w.e }, how.typo ? "Right, with a small typo" : how.alt ? "Right" : ok ? pick(["Nice!", "Correct!", "You got it!"]) : "Correct answer");
    if (how.typo) $("sheetBody").insertBefore(el("div", "typed-note", "You typed " + how.typed + "."), $("sheetBody").firstChild);
    if (how.alt) $("sheetBody").insertBefore(el("div", "typed-note", how.alt.p + " works too. This is the one we were after."), $("sheetBody").firstChild);
    if (ok && toLearn(w.h) && !it.retry && !s.miss[w.h]) {
      const n = Math.min(LEARN_RUNS, learnRun(w.h) + 1);
      $("sheetBody").appendChild(el("div", "learn-run", n >= LEARN_RUNS ? "Learned. Off your To learn list." : "To learn: " + n + " of " + LEARN_RUNS + " right"));
    }
    const exNote = wordExample(w);
    if (exNote) $("sheetBody").appendChild(exNote);
    if (!ok && typed) {
      $("sheetBody").appendChild(btn("btn wide", "I was right", () => {
        s.pending.ok = true;
        wordNext();
      }));
    }
  }
  function wordPrompt(it, box, kicker) {
    const w = it.w;
    box.appendChild(el("div", "quiz-kicker", kicker));
    if (it.dir === "en2zh") box.appendChild(el("div", "prompt-en", w.e));
    else {
      box.appendChild(wordFace(w, true));
      const listen = el("div", "listen");
      fillListen(listen, () => w.h);
      box.appendChild(listen);
      speak(w.h, true);
    }
  }
  function optionGrid(w, dir, done) {
    const grid = el("div", "options" + (dir === "zh2en" ? " en" : ""));
    wordOptions(w, dir).forEach((x) => {
      const b = btn("opt");
      if (dir === "en2zh") b.appendChild(stack(x.p, x.h));
      else b.textContent = x.e;
      b.onclick = () => {
        if (grid.dataset.done) return;
        grid.dataset.done = "1";
        const ok = x === w;
        b.classList.add(ok ? "right" : "wrong");
        [...grid.children].forEach((n, k) => { n.disabled = true; });
        if (!ok) grid.querySelector("[data-ok]").classList.add("right");
        done(ok);
      };
      if (x === w) b.dataset.ok = "1";
      grid.appendChild(b);
    });
    return grid;
  }
  function wordChoice(it, box) {
    wordPrompt(it, box, it.dir === "en2zh" ? "How do you say it?" : "What does it mean?");
    box.appendChild(optionGrid(it.w, it.dir, (ok) => wordAnswered(it, ok, false)));
  }
  function wordType(it, box) {
    const w = it.w, zh = it.dir === "en2zh";
    wordPrompt(it, box, zh ? "Type the pinyin" : "Type the English");
    const form = el("form", "wtype");
    const input = el("input");
    input.type = "text";
    input.autocomplete = "off"; input.spellcheck = false;
    input.setAttribute("autocapitalize", "off"); input.setAttribute("autocorrect", "off");
    input.placeholder = zh ? "Pinyin, no tone marks" : "English";
    input.setAttribute("aria-label", input.placeholder);
    const check = btn("btn btn-primary wide", "Check");
    check.type = "submit";
    const skip = btn("btn wide", "I don't know", () => finish(false));
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      input.disabled = true; check.disabled = true; skip.disabled = true;
      input.blur();
      wordAnswered(it, ok, true);
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      finish(zh ? cleanPinyin(input.value) === cleanPinyin(w.p) : enMatches(input.value, w));
    };
    form.append(input, check, skip);
    box.appendChild(form);
    setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (e) { /* optional */ } }, 350);
  }
  // Recall: only the English is shown. Type the pinyin, or (typing off, or a "say" session) say it and then
  // look at choices or the answer.
  function wordRecall(it, box) {
    const w = it.w, s = wsess, from = w.c && byId(w.c);
    const typing = state.settings.typing && !s.o.say;
    box.append(el("div", "quiz-kicker", typing ? "Type it in pinyin" : "Say it in Chinese"), el("div", "prompt-en recall-en", w.e));
    if (from) box.appendChild(el("div", "recall-ctx", "As in: " + from.english));
    const area = el("div", "recall-area");
    box.appendChild(area);
    let done = false;
    const choices = () => {
      area.innerHTML = "";
      area.appendChild(optionGrid(w, "en2zh", (ok) => wordAnswered(it, ok, false)));
    };
    const answer = () => {
      area.innerHTML = "";
      const listen = el("div", "listen");
      fillListen(listen, () => w.h);
      const row = el("div", "row pair");
      const mark = (ok) => () => { s.pending = { item: it, ok }; sfx(ok ? "ok" : "bad"); buzz(ok ? 8 : 30); combo(ok); wordNext(); };
      row.append(btn("btn btn-miss", "Not yet", mark(false)), btn("btn btn-primary", "I said it", mark(true)));
      area.append(wordFace(w, true), listen, row);
      speak(w.h, true);
    };
    if (!typing) {
      const row = el("div", "row pair recall-help");
      row.append(btn("btn", "Show choices", choices), btn("btn", "Show answer", answer));
      area.appendChild(row);
      return;
    }
    const form = el("form", "wtype");
    const input = el("input");
    input.type = "text";
    input.autocomplete = "off"; input.spellcheck = false;
    input.setAttribute("autocapitalize", "off"); input.setAttribute("autocorrect", "off");
    input.setAttribute("enterkeyhint", "done");
    input.placeholder = "Pinyin, no tones needed";
    if (!tourSeen("word")) setTimeout(() => { if (input.isConnected && currentView === "run") startTour("word"); }, 700);
    input.setAttribute("aria-label", input.placeholder);
    const check = btn("btn btn-primary wide", "Check");
    check.type = "submit";
    const finish = (ok, how) => {
      if (done) return;
      done = true;
      input.disabled = true; check.disabled = true; skip.disabled = true;
      input.blur();
      wordAnswered(it, ok, !!how, how);
    };
    const skip = btn("link-btn", "I don't know", () => finish(false));
    form.onsubmit = (e) => {
      e.preventDefault();
      if (done || !input.value.trim()) return;
      const res = pinyinCheck(input.value, w);
      res.typed = input.value.trim();
      finish(res.ok, res);
    };
    form.append(input, check);
    area.append(form, skip);
    setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (e) { /* optional */ } }, 350);
  }
  function wordsDone() {
    const s = wsess;
    wsess = null;
    state.resume = null;
    logSession("words", s.asked, s.right, Object.keys(s.miss).map((h) => "w:" + h));
    const sections = [];
    const missed = Object.keys(s.miss).map((h) => VMAP.get(h)).filter(Boolean);
    if (missed.length) { const d = el("div", "words"); d.appendChild(wordChips(missed)); sections.push(["Retried", d]); }
    if (s.newDone.length) { const d = el("div", "words"); d.appendChild(wordChips(s.newDone)); sections.push(["New words", d]); }
    if (s.grad && s.grad.length) { const d = el("div", "words"); d.appendChild(wordChips(s.grad)); sections.push(["Learned, off your To learn list", d]); }
    const known = vocab().filter(wordKnown).length;
    panel({
      title: "Words done",
      text: s.asked ? s.right + " of " + s.asked + " right first time" : "",
      tiles: [["New", String(s.newDone.length), "gold"], ["Reviewed", String(s.reviewed), "blue"], ["Known", String(known), "green"]],
      sections, cheer: true, perfect: s.asked > 0 && s.right === s.asked,
      buttons: [["Keep going", "btn-primary", () => startWords(s.o.only ? {} : s.o)], ["Done", "", exitRun]]
    });
  }

  /* ---------------- Duel: the word game (the variable keeps its old name, rush) ---------------- */
  let rush = null;
  function rushClean() {
    $("runCount").classList.remove("low");
    $("runFill").parentNode.classList.remove("timer", "low", "off");
    vsClean();
  }
  // a short red flash around the screen edge when a life, a step or time is lost
  function gameFlash() {
    if (reduceMotion) return;
    const f = el("div", "hit-flash");
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 500);
  }
  // starts on the commonest words and reaches further down the list as you keep scoring
  function rushPick(r) {
    const lvl = state.settings.wlevel;
    let v = vocab().filter((w) => w.n >= lvl);
    if (v.length < 40) v = vocab();
    const reach = Math.min(v.length, 40 + r.level * 30);
    for (let i = 0; i < 40; i++) {
      const w = v[Math.floor(Math.random() * reach)];
      if (r.recent.includes(w)) continue;
      const rec = wrec(w.h);
      if (rec && rec.seen || Math.random() < 0.45 || i > 25) return w; // words you have met come up more often
    }
    return v[Math.floor(Math.random() * reach)];
  }
  // the rivals: name, what it means (the two numbers belonged to the Race game and are unused)
  const RIVALS = [["Wūguī", "Tortoise", 150, 4.4], ["Xióngmāo", "Panda", 200, 3.8], ["Tùzi", "Rabbit", 260, 3.3], ["Hóuzi", "Monkey", 300, 2.9],
    ["Mǎ", "Horse", 90, 2.6], ["Lǎohǔ", "Tiger", 330, 2.3], ["Lǎoyīng", "Eagle", 230, 2.1], ["Lóng", "Dragon", 120, 1.9]];
  // one question: the prompt and the four answers, not yet on the page
  function gameAsk(r, done) {
    let w = rushPick(r);
    if (r.deck) { // a fight uses the words shown before it, never the same one twice within four questions
      const last = r.recent.slice(-4), pool = r.deck.filter((x) => !last.includes(x));
      w = pool[Math.floor(Math.random() * pool.length)];
    }
    r.recent.push(w);
    if (r.recent.length > 10) r.recent.shift();
    const dir = r.level >= 2 && Math.random() < 0.5 ? "en2zh" : "zh2en";
    const prompt = dir === "en2zh" ? el("div", "prompt-en rush-en", w.e) : wordFace(w, true);
    if (dir === "zh2en") speak(w.h, true);
    const grid = optionGrid(w, dir, (ok) => {
      if (rush !== r) return;
      buzz(ok ? 6 : 30);
      const hit = grid.querySelector(ok ? ".right" : ".wrong");
      if (ok) spark(hit); else gameMiss(r, w);
      done(ok, hit);
    });
    return { w, prompt, grid };
  }
  function gameMiss(r, w) {
    if (!r.missed.includes(w)) r.missed.push(w);
    const rec = wprog(w.h);
    rec.missed++;
    noteMiss(rec);
    gameFlash();
  }
  function gameShake(node) { node.classList.remove("in", "shake"); void node.offsetWidth; node.classList.add("shake"); }
  // Duel: a battle that runs by itself. Both cats attack all the time; a right answer is your special move.
  // Fighting poses for the cat rig (same shape as MK_ACTS above; the rival is the same rig, mirrored).
  // They follow hand-drawn pose sheets: a wind-up before every move, stretch in the move, a settle after it,
  // and a face for each state (squeezed eyes, spiral eyes, crossed eyes, a frown).
  // faces(tr, { squ: w, ... }): fade the normal eyes out and the named pair in, by w(t) from 0 to 1
  function faces(tr, kinds) {
    const names = Object.keys(kinds), all = (t) => Math.min(1, names.reduce((a, n) => Math.max(a, n === "brow" ? 0 : kinds[n](t)), 0));
    const mix = (own) => (t) => Object.assign({}, own ? own(t) : {}, { o: 1 - all(t) });
    tr.eyeL = mix(tr.eyeL); tr.eyeR = mix(tr.eyeR);
    names.forEach((n) => { ["L", "R"].forEach((s) => { const own = tr[n + s]; tr[n + s] = (t) => Object.assign({}, own ? own(t) : {}, { o: kinds[n](t) }); }); });
    return tr;
  }
  const shout = (tr, w, size) => { tr.mouth = (t) => ({ o: 1 - w(t) }); tr.mouthO = (t) => ({ o: w(t), s: (size || 1) * (0.5 + 0.5 * w(t)) }); return tr; };
  const stretch = (k) => ({ sx: 1 + k, sy: 1 / (1 + k) }); // long and low, the same area
  Object.assign(MK_ACTS, {
    // wind the arm back and lean away, whip it forward with the body stretching after it, settle
    fThrow: () => {
      const arm = kf([[0, 0], [100, -52, "o"], [180, 50, "o"], [270, 36], [420, 0]]);
      return { d: 420, t: {
        arm: (t) => ({ r: arm(t) }), armL: (t) => ({ r: kf([[0, 0], [100, 26, "o"], [190, -34, "o"], [420, 0]])(t) }),
        body: (t) => Object.assign({ r: kf([[0, 0], [100, -9, "o"], [190, 11, "o"], [300, 3], [420, 0]])(t) }, stretch(-0.06 * bump(t, 0, 200) + 0.09 * bump(t, 110, 230))),
        hop: (t) => ({ x: -60 * bump(t, 0, 200) + 170 * bump(t, 100, 300) }),
        tail: (t) => ({ r: kf([[0, 0], [100, -16], [200, 22], [420, 0]])(t) })
      } };
    },
    // crouch low, launch long and flat, three slashes, skid to a stop leaning back
    fSlash: () => {
      const low = (t) => win(t, 0, 90, 110, 200), fly = (t) => win(t, 110, 200, 520, 640), skid = (t) => win(t, 520, 600, 660, 820);
      return { d: 820, t: faces({
        body: (t) => { const k = 0.3 * low(t) + 0.2 * fly(t) - 0.07 * skid(t); return Object.assign({ r: wob(t, 640, -5, 5, 9) }, stretch(k)); },
        hop: (t) => ({ r: 15 * fly(t) - 13 * skid(t), y: -70 * fly(t) - 40 * (bump(t, 230, 100) + bump(t, 330, 100) + bump(t, 430, 100)) }),
        arm: (t) => ({ r: -40 * low(t) + (10 + 62 * Math.sin(2 * Math.PI * (t - 215) / 100)) * win(t, 200, 230, 470, 540) }),
        armL: (t) => ({ r: -70 * fly(t) - 30 * Math.cos(2 * Math.PI * (t - 215) / 100) * win(t, 200, 230, 470, 540) }),
        earL: (t) => ({ r: -20 * (low(t) + fly(t)) }), earR: (t) => ({ r: 20 * (low(t) + fly(t)) }),
        tail: (t) => ({ r: 34 * fly(t) - 20 * skid(t) })
      }, { brow: (t) => win(t, 0, 70, 560, 700) }) };
    },
    fBarrage: () => ({ d: 900, t: {
      hop: (t) => ({ y: jump(t, 120, 560, 620).y, ry: kf([[0, 0], [140, 0, "l"], [680, 360]])(t) }),
      body: (t) => sq(jump(t, 120, 560, 620).sy),
      arm: (t) => ({ r: 32 * Math.sin(2 * Math.PI * t / 120) * win(t, 150, 220, 640, 720) }),
      armL: (t) => ({ r: -60 * win(t, 150, 220, 640, 720) + 26 * Math.cos(2 * Math.PI * t / 120) * win(t, 150, 220, 640, 720) })
    } }),
    // gather with both paws at the chest and the eyes shut, swell, thrust both paws out with a shout, brace against the recoil, breathe out
    fCast: () => {
      const gather = (t) => win(t, 0, 160, 300, 420), swell = (t) => win(t, 260, 400, 420, 470), fire = (t) => win(t, 410, 460, 1080, 1220), brace = (t) => win(t, 600, 700, 1060, 1180);
      return { d: 1400, t: shout(faces({
        hop: (t) => ({ x: -50 * gather(t) + 80 * bump(t, 410, 260) - 70 * brace(t) + 10 * Math.sin(t / 13) * fire(t), y: -40 * swell(t) }),
        body: (t) => Object.assign({ r: -6 * gather(t) + 9 * bump(t, 410, 260) - 9 * brace(t) + wob(t, 1180, 4, 4, 7) }, sq(1 - 0.12 * gather(t) + 0.2 * swell(t) + 0.04 * Math.sin(t / 22) * brace(t))),
        arm: (t) => { const g = Math.min(1, gather(t) + swell(t)); return { r: 215 * g + 50 * fire(t), s: 1 - 0.32 * g }; }, // 215: the paw swings down and round to the chest
        armL: (t) => ({ r: -78 * Math.min(1, gather(t) + swell(t)) - 96 * fire(t) }),
        eyeL: (t) => ({ s: 1 + 0.18 * bump(t, 410, 220) }), eyeR: (t) => ({ s: 1 + 0.18 * bump(t, 410, 220) }),
        earL: (t) => ({ r: -16 * (gather(t) + brace(t)) }), earR: (t) => ({ r: 16 * (gather(t) + brace(t)) }), tail: (t) => ({ r: 30 * fire(t) - 12 * gather(t) })
      }, { squ: (t) => Math.max(win(t, 0, 80, 380, 430), win(t, 590, 660, 1100, 1200)) }), (t) => win(t, 400, 450, 1080, 1200), 1.05) };
    },
    // the rival's heavy attack is coming: it coils back, arms raised, shaking harder and harder
    fWind: () => {
      const c = (t) => MK_E.s(Math.min(1, t / 1500));
      return { d: 2200, t: faces({
        body: (t) => Object.assign({ r: -8 * c(t) }, sq(1 - 0.18 * c(t))),
        hop: (t) => ({ x: -110 * c(t) + 30 * c(t) * Math.sin(t / 15) }),
        earL: (t) => ({ r: -24 * c(t) }), earR: (t) => ({ r: 24 * c(t) }),
        arm: (t) => ({ r: -44 * c(t) }), armL: (t) => ({ r: 46 * c(t) }), tail: (t) => ({ r: 36 * c(t) })
      }, { brow: c }) };
    },
    fHeavy: () => ({ d: 520, from: true, t: {
      hop: (t) => ({ x: 340 * bump(t, 0, 380), r: 12 * bump(t, 0, 380) }),
      body: (t) => stretch(0.14 * bump(t, 0, 300)), arm: (t) => ({ r: 50 * bump(t, 0, 360) }), armL: (t) => ({ r: -60 * bump(t, 0, 360) })
    } }),
    // tucked in and rolling: three turns there, one back
    fRoll: () => ({ d: 1250, from: true, t: faces({
      hop: (t) => ({ r: kf([[0, 0], [700, 1080, "i"], [1250, 1440, "o"]])(t), y: -70 * bump(t, 700, 260) }),
      body: (t) => sq(1 - 0.1 * win(t, 0, 80, 700, 800)),
      arm: (t) => ({ r: 215 * win(t, 0, 80, 1000, 1200), s: 1 - 0.3 * win(t, 0, 80, 1000, 1200) }), armL: (t) => ({ r: -50 * win(t, 0, 80, 1000, 1200) })
    }, { squ: (t) => win(t, 0, 60, 1050, 1200) }) }),
    // a high jump with both arms up, landing flat
    fSlam: () => ({ d: 950, from: true, t: shout({
      hop: (t) => ({ y: jump(t, 120, 440, 640).y, r: 10 * bump(t, 120, 440) }),
      body: (t) => sq(jump(t, 120, 440, 640, 1.5).sy),
      arm: (t) => ({ r: -34 * win(t, 60, 180, 520, 600) + 70 * bump(t, 520, 240) }), armL: (t) => ({ r: 140 * win(t, 60, 180, 520, 600) - 40 * bump(t, 520, 240) })
    }, (t) => win(t, 100, 200, 560, 700), 0.8) }),
    // a jump with a throw at the top
    fLeap: () => {
      const arm = kf([[0, 0], [200, -56, "o"], [300, 60, "o"], [480, 20], [760, 0]]);
      return { d: 760, from: true, t: {
        hop: (t) => ({ y: jump(t, 100, 460, 460).y, r: kf([[0, 0], [220, -10], [330, 14], [600, 0]])(t) }),
        body: (t) => sq(jump(t, 100, 460, 460).sy), arm: (t) => ({ r: arm(t) }), armL: (t) => ({ r: -0.9 * arm(t) })
      } };
    },
    // head down, stretched long, then a skid on the way back
    fCharge: () => ({ d: 760, from: true, t: faces({
      hop: (t) => ({ r: 17 * win(t, 0, 80, 300, 400) - 9 * win(t, 380, 460, 560, 740) }),
      body: (t) => stretch(0.26 * win(t, 0, 90, 290, 380) - 0.08 * bump(t, 300, 200)),
      arm: (t) => ({ r: 56 * win(t, 0, 80, 320, 420) }), armL: (t) => ({ r: -70 * win(t, 0, 80, 320, 420) }),
      earL: (t) => ({ r: -24 * win(t, 0, 80, 320, 420) }), earR: (t) => ({ r: 24 * win(t, 0, 80, 320, 420) }), tail: (t) => ({ r: 36 * win(t, 0, 80, 320, 420) })
    }, { brow: (t) => win(t, 0, 60, 420, 560) }) }),
    // a long leap with both paws out, then the claws
    fPounce: () => ({ d: 900, from: true, t: faces({
      hop: (t) => ({ r: kf([[0, 0], [150, -20, "o"], [320, 22], [620, 8], [900, 0]])(t) }),
      body: (t) => stretch(0.24 * win(t, 0, 100, 300, 380)),
      arm: (t) => ({ r: 50 * win(t, 0, 120, 300, 340) + (10 + 56 * Math.sin(2 * Math.PI * (t - 310) / 90)) * win(t, 320, 340, 580, 640) }),
      armL: (t) => ({ r: -92 * win(t, 0, 120, 600, 700) }),
      earL: (t) => ({ r: -22 * win(t, 0, 100, 600, 700) }), earR: (t) => ({ r: 22 * win(t, 0, 100, 600, 700) }), tail: (t) => ({ r: 34 * win(t, 0, 100, 320, 420) })
    }, { brow: (t) => win(t, 0, 60, 620, 760) }) }),
    // up, then nose down with the wings swept back
    fDive: () => ({ d: 1000, from: true, t: faces({
      hop: (t) => ({ r: kf([[0, 0], [300, -24, "o"], [400, 34], [540, 38, "l"], [760, -10], [1000, 0]])(t) }),
      body: (t) => stretch(0.22 * win(t, 320, 400, 520, 600) - 0.1 * bump(t, 540, 200)),
      arm: (t) => ({ r: -60 * win(t, 0, 200, 280, 360) - 30 * win(t, 340, 400, 540, 640) }), armL: (t) => ({ r: 60 * win(t, 0, 200, 700, 900) })
    }, { brow: (t) => win(t, 0, 60, 700, 850) }) }),
    // mouth wide open, leaning into the fire
    fBreath: () => {
      const on = (t) => win(t, 0, 110, 800, 940);
      return { d: 980, from: true, t: shout(faces({
        hop: (t) => ({ x: 70 * on(t) + 9 * Math.sin(t / 12) * on(t), r: 9 * on(t) }),
        body: (t) => sq(1 + 0.08 * on(t) + 0.03 * Math.sin(t / 20) * on(t)),
        arm: (t) => ({ r: -30 * on(t) }), armL: (t) => ({ r: 50 * on(t) }), tail: (t) => ({ r: 30 * on(t) })
      }, { squ: on }), on, 1.5) };
    },
    // flinch: eyes squeezed shut, knocked back and squashed
    fHurt: () => {
      const w = (t) => win(t, 0, 40, 240, 400);
      return { d: 420, t: shout(faces({
        hop: (t) => ({ x: -230 * bump(t, 0, 340), r: -15 * bump(t, 0, 360), y: -40 * bump(t, 0, 260) }),
        body: (t) => sq(1 - 0.16 * bump(t, 0, 220) + wob(t, 220, 0.05, 7, 9)),
        arm: (t) => ({ r: -24 * w(t) }), armL: (t) => ({ r: 50 * w(t) }),
        earL: (t) => ({ r: -22 * bump(t, 0, 360) }), earR: (t) => ({ r: 22 * bump(t, 0, 360) })
      }, { squ: w }), w, 0.55) };
    },
    // spiral eyes turning, swaying on the spot, arms hanging out
    fDizzy: () => {
      const w = (t) => win(t, 0, 150, 1250, 1500);
      return { d: 1500, t: shout(faces({
        hop: (t) => ({ r: 11 * Math.sin(2 * Math.PI * t / 520) * w(t), x: 80 * Math.sin(2 * Math.PI * t / 760) * w(t) }),
        body: (t) => sq(1 - 0.07 * w(t) + 0.03 * Math.sin(2 * Math.PI * t / 260) * w(t)),
        spinL: (t) => ({ r: t * 0.55 }), spinR: (t) => ({ r: -t * 0.55 }),
        earL: (t) => ({ r: -22 * w(t) }), earR: (t) => ({ r: 22 * w(t) }),
        arm: (t) => ({ r: (22 + 10 * Math.sin(2 * Math.PI * t / 520)) * w(t) }), armL: (t) => ({ r: (34 - 10 * Math.sin(2 * Math.PI * t / 520)) * w(t) }),
        leaf: (t) => ({ r: 16 * Math.sin(2 * Math.PI * t / 520 + 1) * w(t) })
      }, { spin: w }), w, 0.5) };
    },
    // parried: thrown back off its feet, then swaying with its eyes shut
    fStagger: () => {
      const w = (t) => win(t, 0, 160, 1700, 2000);
      return { d: 2000, t: shout(faces({
        hop: (t) => ({ x: -220 * w(t), y: -260 * bump(t, 0, 380), r: (-20 + 6 * Math.sin(2 * Math.PI * t / 420)) * w(t) - 14 * bump(t, 0, 380) }),
        body: (t) => sq(1 + 0.1 * bump(t, 0, 300) - 0.2 * bump(t, 330, 260) - 0.06 * w(t)),
        earL: (t) => ({ r: -26 * w(t) }), earR: (t) => ({ r: 26 * w(t) }),
        arm: (t) => ({ r: -30 * bump(t, 0, 420) + 22 * w(t) }), armL: (t) => ({ r: 80 * bump(t, 0, 420) + 30 * w(t) }), tail: (t) => ({ r: -22 * w(t) })
      }, { squ: w }), (t) => win(t, 0, 60, 700, 900), 0.55) };
    },
    // both arms crossed in front, a frown, pushed back a little
    fBlock: () => {
      const w = (t) => win(t, 0, 70, 340, 520);
      return { d: 520, t: faces({
        arm: (t) => ({ r: 215 * w(t), s: 1 - 0.28 * w(t) }), armL: (t) => ({ r: -96 * w(t) }),
        body: (t) => Object.assign({ r: -5 * w(t) }, sq(1 - 0.1 * w(t))),
        hop: (t) => ({ x: -110 * bump(t, 60, 380) }), earL: (t) => ({ r: -12 * w(t) }), earR: (t) => ({ r: 12 * w(t) })
      }, { brow: w }) };
    },
    // knocked out: thrown back in an arc, lands on its back, bounces once and stays down with crossed eyes
    fKo: () => {
      const y = (t) => (t < 520 ? -420 * 4 * (t / 520) * (1 - t / 520) : t < 760 ? -90 * 4 * ((t - 520) / 240) * (1 - (t - 520) / 240) : 0);
      const x = (t) => -260 * MK_E.o(Math.min(1, t / 760)), down = (t) => MK_E.s(Math.min(1, Math.max(0, (t - 300) / 300)));
      return { d: 1000, hold: true, t: shout(faces({
        hop: (t) => ({ y: y(t), x: x(t), r: kf([[0, 0], [520, -98, "o"], [640, -86], [760, -92], [1000, -90]])(t) }),
        shadowI: (t) => ({ x: x(t) * 0.75, s: 1.12 - 0.3 * Math.min(1, -y(t) / 420), o: 1 - 0.4 * Math.min(1, -y(t) / 420) }),
        body: (t) => ({ sx: 1 - 0.13 * bump(t, 500, 150) - 0.06 * bump(t, 740, 140), sy: 1 + 0.13 * bump(t, 500, 150) + 0.06 * bump(t, 740, 140) }),
        arm: (t) => ({ r: -40 * bump(t, 0, 300) + 215 * down(t), s: 1 - 0.3 * down(t) }), armL: (t) => ({ r: 70 * bump(t, 0, 300) - 60 * down(t) }),
        leaf: (t) => ({ r: 44 * down(t) }), tail: (t) => ({ r: -30 * down(t) }),
        earL: (t) => ({ r: -24 }), earR: (t) => ({ r: 24 })
      }, { squ: (t) => win(t, 0, 40, 380, 460), ex: (t) => MK_E.s(Math.min(1, Math.max(0, (t - 400) / 80))) }), (t) => win(t, 0, 50, 2000, 2100), 0.5) };
    },
    fWin: () => ({ d: 1400, t: smile({ // two jumps with both arms up, eyes closed in a smile
      hop: (t) => ({ y: jump(t, 160, 420, 520).y + jump(t, 760, 360, 360).y }),
      body: (t) => sq(jump(t, 160, 420, 520).sy * jump(t, 760, 360, 360).sy),
      arm: (t) => ({ r: -34 * win(t, 120, 260, 1100, 1300) + 16 * Math.sin(2 * Math.PI * t / 190) * win(t, 200, 300, 1050, 1200) }),
      armL: (t) => ({ r: 138 * win(t, 120, 260, 1100, 1300) + 16 * Math.sin(2 * Math.PI * t / 190) * win(t, 200, 300, 1050, 1200) }),
      earL: (t) => ({ r: 12 * win(t, 120, 260, 1100, 1300) }), earR: (t) => ({ r: -12 * win(t, 120, 260, 1100, 1300) }),
      tail: (t) => ({ r: 26 * Math.sin(2 * Math.PI * t / 260) * win(t, 100, 250, 1100, 1300) })
    }, 100, 240, 1150, 1350) }),
    fRun: () => {
      const w = (t) => win(t, 0, 150, 1250, 1400);
      return { d: 1400, t: {
        hop: (t) => ({ y: -130 * Math.abs(Math.sin(2 * Math.PI * t / 280)) * w(t), r: 10 * w(t) }),
        body: (t) => sq(1 + 0.05 * Math.sin(2 * Math.PI * t / 140) * w(t)),
        arm: (t) => ({ r: 28 * Math.sin(2 * Math.PI * t / 280) * w(t) }), armL: (t) => ({ r: -30 * w(t) - 28 * Math.sin(2 * Math.PI * t / 280) * w(t) }), tail: (t) => ({ r: 24 * w(t) }),
        earL: (t) => ({ r: -12 * w(t) }), earR: (t) => ({ r: 12 * w(t) })
      } };
    }
  });
  // name, what it does, effect on the fight at its start, true when it can be owned only once. Won powers are kept for good.
  const POWERS = [
    ["Sharp claws", "Special attacks hit 25% harder", (r) => { r.pow += 0.25; }],
    ["Thick fur", "30 more health", (r) => { r.max += 30; }],
    ["Head start", "Start every fight with 2 energy", (r) => { r.head += 2; }, true],
    ["Quick paws", "Your own shots come 20% faster", (r) => { r.autoEvery *= 0.8; }],
    ["Shield", "Blocks the first heavy attack of a fight", (r) => { r.shield = true; }, true],
    ["Double shot", "You throw two mandarins at a time", (r) => { r.double = true; }, true],
    ["Bite back", "Special attacks heal 4 health", (r) => { r.leech += 4; }],
    ["Long stun", "A parry stuns the rival 1 second longer", (r) => { r.stun += 1000; }],
    ["Burn", "Special attacks set the rival on fire", (r) => { r.burnOn = true; }, true]
  ];
  // how each rival fights. l: light attack [shape, path, damage, ms between, how many, size]; h: heavy attack [kind, damage]
  const MOVES = [
    { l: ["pebble", "arc", 3, 1700, 1, 8], h: ["shell", 18] },
    { l: ["bamboo", "line", 3, 1500, 1, 13], h: ["slam", 20] },
    { l: ["kick", "line", 2, 1500, 2, 12], h: ["rain", 20] },
    { l: ["banana", "wave", 3, 1400, 1, 12], h: ["fan", 21] },
    { l: ["shoe", "arc", 4, 1400, 1, 10], h: ["charge", 24] },
    { l: ["claw", "line", 4, 1300, 1, 15], h: ["pounce", 24] },
    { l: ["feather", "drop", 3, 1300, 2, 11], h: ["dive", 26] },
    { l: ["fire", "line", 5, 1200, 1, 11], h: ["breath", 30] }
  ];
  /* Fighters in a fight are drawn frame by frame from the owner's pose sheets (sprites/cat.png, sprites/rivals.png,
     cut by tools/make_sprites.py), not by the mascot rig. An act is a list of frames with times, plus an optional
     move of the whole picture (a hop, a lunge, a shake). Cat frames are [row, column] in a 6 x 4 sheet: row 0 throw,
     1 claw dash, 2 beam, 3 reactions (hit, knocked back, dizzy, block, knocked out, win). A rival has one row of
     four: 0 stance, 1 wind-up, 2 heavy attack, 3 hit. Rivals are drawn facing left, so for them "back" is to the right. */
  const SPR = { cat: [102, 75], foe: [112, 76] }; // the size of one frame on screen
  const c_ = (r, c, ms) => [[r, c], ms];
  // m: the picture's path as [0..1, x, y, turn, easing into the next key]
  const HOP = (h) => [[0, 0, 0, 0, "ease-out"], [0.5, 0, -h, 0, "ease-in"], [1, 0, 0]];
  const SWAY = [[0, 0, 0, 0], [0.15, -5, 0, -7], [0.4, 5, 0, 7], [0.65, -4, 0, -6], [0.88, 3, 0, 4], [1, 0, 0, 0]];
  const SHAKE = (a) => { const k = [[0, 0, 0, 0]]; for (let i = 1; i < 16; i++) k.push([i / 16, (i % 2 ? a : -a) * (0.4 + 0.6 * i / 16), 0, 0]); k.push([1, 0, 0, 0]); return k; };
  const CAT_ACT = {
    fThrow: { f: [c_(0, 1, 70), c_(0, 2, 60), c_(0, 3, 110), c_(0, 4, 90), c_(0, 5, 90)] },
    fSlash: { f: [c_(1, 0, 110), c_(1, 1, 130), c_(1, 2, 90), c_(1, 3, 80), c_(1, 2, 90), c_(1, 3, 110), c_(1, 4, 130), c_(1, 5, 90)] },
    fBarrage: { f: [c_(0, 1, 150), c_(0, 2, 60), c_(0, 3, 80), c_(0, 2, 60), c_(0, 3, 80), c_(0, 2, 60), c_(0, 3, 80), c_(0, 2, 60), c_(0, 3, 90), c_(0, 4, 100), c_(0, 5, 80)], m: [[0, 0, 0, 0, "ease-out"], [0.14, 0, 3, 0, "ease-out"], [0.45, 0, -34, 0, "ease-in"], [0.8, 0, 0, 0], [1, 0, 0, 0]], d: 900 },
    fCast: { f: [c_(2, 0, 260), c_(2, 1, 160), c_(2, 2, 200), c_(2, 3, 220), c_(2, 4, 260), c_(2, 3, 120), c_(2, 5, 180)], m: [[0, 0, 0, 0], [0.3, -3, 0, 0], [0.33, 4, 0, 0], [0.45, -3, 0, 0], [0.5, -5, 0, 0], [0.55, -3, 0, 0], [0.6, -5, 0, 0], [0.65, -3, 0, 0], [0.7, -5, 0, 0], [0.75, -3, 0, 0], [0.82, -4, 0, 0], [1, 0, 0, 0]], d: 1400 },
    fHurt: { f: [c_(3, 0, 320)], m: [[0, 0, 0, 0, "ease-out"], [0.3, -9, -3, -6, "ease-in-out"], [1, 0, 0, 0]], d: 320 },
    fDizzy: { f: [c_(3, 2, 1450)], m: SWAY, d: 1450 },
    fStagger: { f: [c_(3, 1, 420), c_(3, 2, 1500)], m: [[0, 0, 0, 0, "ease-out"], [0.1, -14, -16, 0, "ease-in"], [0.2, -18, 0, 0], [0.4, -22, 0, -6], [0.6, -14, 0, 6], [0.8, -18, 0, -4], [1, 0, 0, 0]], d: 1920 },
    fBlock: { f: [c_(3, 3, 460)], m: [[0, 0, 0, 0, "ease-out"], [0.25, -6, 0, 0, "ease-in-out"], [1, 0, 0, 0]], d: 460 },
    enter: { f: [c_(1, 3, 260), c_(1, 4, 120), c_(1, 5, 100)], m: [[0, -70, 0, 0, "ease-out"], [0.3, -34, -16, 0, "ease-in"], [0.56, -6, 0, 0, "ease-out"], [1, 0, 0, 0]], d: 480 },
    fKo: { f: [c_(3, 1, 420), c_(3, 4, 0)], m: [[0, 0, 0, 0, "ease-out"], [0.22, -12, -30, -14, "ease-in"], [0.46, -24, 0, 0, "ease-out"], [0.62, -28, -8, 0, "ease-in"], [0.8, -30, 0, 0], [1, -30, 0, 0]], d: 900, hold: true },
    fWin: { f: [c_(3, 5, 1400)], m: [[0, 0, 0, 0, "ease-out"], [0.16, 0, -26, 0, "ease-in"], [0.34, 0, 0, 0, "ease-out"], [0.5, 0, -18, 0, "ease-in"], [0.66, 0, 0, 0], [1, 0, 0, 0]], d: 1400 },
    fRun: { f: [c_(1, 1, 140), c_(1, 3, 140), c_(1, 1, 140), c_(1, 3, 140), c_(1, 1, 140), c_(1, 3, 140), c_(1, 1, 140), c_(1, 3, 140), c_(1, 1, 140), c_(1, 3, 140)], m: [[0, 0, 0, 0], [0.1, 0, -5, 0], [0.2, 0, 0, 0], [0.3, 0, -5, 0], [0.4, 0, 0, 0], [0.5, 0, -5, 0], [0.6, 0, 0, 0], [0.7, 0, -5, 0], [0.8, 0, 0, 0], [0.9, 0, -5, 0], [1, 0, 0, 0]], d: 1400 }
  };
  const FOE_ACT = {
    fThrow: { f: [[1, 130], [0, 0]], m: [[0, 0, 0, 0, "ease-out"], [0.3, 3, 0, 4, "ease-out"], [0.6, -6, 0, -4, "ease-in-out"], [1, 0, 0, 0]], d: 300 },
    fWind: { f: [[1, 2200]], m: SHAKE(3), d: 2200 },
    fHeavy: { f: [[2, 520]], m: [[0, 0, 0, 0, "ease-out"], [0.4, -22, 0, 0, "ease-in-out"], [1, 0, 0, 0]], d: 520 },
    fRoll: { f: [[2, 1250]], m: [[0, 0, 0, 0, "ease-in"], [0.56, 0, 0, -1080, "ease-out"], [1, 0, 0, -1440]], d: 1250 },
    fSlam: { f: [[1, 120], [2, 440], [0, 200]], m: [[0, 0, 0, 0, "ease-out"], [0.36, 0, -46, 0, "ease-in"], [0.6, 0, 0, 0], [0.7, 0, 3, 0], [1, 0, 0, 0]], d: 950 },
    fLeap: { f: [[1, 200], [2, 420]], m: [[0, 0, 0, 0, "ease-out"], [0.4, 0, -30, 0, "ease-in"], [0.75, 0, 0, 0], [1, 0, 0, 0]], d: 760 },
    fCharge: { f: [[2, 400], [0, 360]] },
    fPounce: { f: [[2, 640], [0, 260]] },
    fDive: { f: [[1, 300], [2, 300], [0, 400]] },
    fBreath: { f: [[2, 950]], m: SHAKE(1.5), d: 950 },
    fHurt: { f: [[3, 300]], m: [[0, 0, 0, 0, "ease-out"], [0.3, 9, -3, 6, "ease-in-out"], [1, 0, 0, 0]], d: 300 },
    fDizzy: { f: [[3, 1450]], m: SWAY, d: 1450 },
    fStagger: { f: [[3, 1950]], m: [[0, 0, 0, 0, "ease-out"], [0.1, 14, -16, 8, "ease-in"], [0.2, 18, 0, 0], [0.4, 22, 0, 6], [0.6, 14, 0, -6], [0.8, 18, 0, 4], [1, 0, 0, 0]], d: 1950 },
    fKo: { f: [[3, 0]], m: [[0, 0, 0, 0, "ease-out"], [0.22, 6, -30, 30, "ease-in"], [0.46, 12, 4, 84, "ease-out"], [0.62, 14, -6, 76, "ease-in"], [0.8, 15, 4, 82], [1, 15, 4, 82]], d: 900, hold: true },
    fWin: { f: [[1, 1400]], m: [[0, 0, 0, 0, "ease-out"], [0.16, 0, -26, 0, "ease-in"], [0.34, 0, 0, 0, "ease-out"], [0.5, 0, -18, 0, "ease-in"], [0.66, 0, 0, 0], [1, 0, 0, 0]], d: 1400 },
    fCast: { f: [[1, 420], [2, 760]], m: SHAKE(1.5), d: 1180 },
    fSlash: { f: [[1, 110], [2, 500], [0, 0]] },
    fBarrage: { f: [[1, 180], [2, 500]], m: HOP(30), d: 680 }
  };
  function sprFrame(s, f) {
    const m = s.cat ? SPR.cat : SPR.foe, row = s.cat ? f[0] : s.row, col = s.cat ? f[1] : f, key = row * 8 + col;
    if (s.shown === key) return;
    s.shown = key;
    s.el.style.backgroundPosition = -col * m[0] + "px " + -row * m[1] + "px";
  }
  // put a fighter in its box: "cat", or the rival's number. The shadow stays on the ground under it.
  function sprMake(node, kind) {
    node.innerHTML = '<i class="spr-sh"></i><div class="spr ' + (kind === "cat" ? "spr-cat" : "spr-foe") + '"></div>';
    const s = node.spr = { node, sh: node.firstElementChild, el: node.lastElementChild, cat: kind === "cat", row: kind === "cat" ? 0 : kind, act: null, t: 0, len: 0, dash: null, flash: 0, idle: Math.random() * 1000, held: false, shown: -1, css: "" };
    sprFrame(s, s.cat ? [0, 0] : 0);
    sprPose(s);
  }
  // start an act. ms stretches its last frame (a stagger lasts as long as the stun does).
  function sprPlay(node, name, ms) {
    const s = node.spr, a = s && (s.cat ? CAT_ACT : FOE_ACT)[name];
    if (!a || s.held) return;
    const sum = a.f.reduce((n, f) => n + f[1], 0);
    s.act = a; s.t = 0; s.len = Math.max(ms || 0, a.d || sum); s.extra = Math.max(0, s.len - Math.max(a.d || 0, sum));
    s.held = !!a.hold; // a knocked-out fighter stays down
    if (/^f(Hurt|Stagger|Ko)$/.test(name)) s.flash = 90;
    sprPose(s);
  }
  const SPR_EASE = { "ease-out": (p) => 1 - (1 - p) * (1 - p), "ease-in": (p) => p * p, "ease-in-out": (p) => p * p * (3 - 2 * p) };
  // where a path [[at, x, y, turn, easing], ...] is at u
  function sprAt(keys, u, out) {
    let i = 1;
    while (i < keys.length - 1 && keys[i][0] < u) i++;
    const a = keys[i - 1], b = keys[i], e = SPR_EASE[a[4]];
    let p = b[0] > a[0] ? Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))) : 1;
    if (e) p = e(p);
    out.x += a[1] + (b[1] - a[1]) * p; out.y += a[2] + (b[2] - a[2]) * p; out.r += (a[3] || 0) + ((b[3] || 0) - (a[3] || 0)) * p;
  }
  // set the picture, its place and its shadow from the fighter's state
  function sprPose(s) {
    const o = { x: 0, y: 0, r: 0 }, a = s.act;
    let sx = 1, sy = 1;
    if (a) {
      let t = s.t, i = 0;
      while (i < a.f.length - 1 && t >= a.f[i][1]) t -= a.f[i++][1];
      sprFrame(s, a.f[i][0]);
      if (a.m && !reduceMotion) sprAt(a.m, Math.min(1, s.t / (a.d + s.extra)), o);
    } else {
      sprFrame(s, s.cat ? [0, 0] : 0);
      if (!reduceMotion) { const b = Math.sin(s.idle / 270); sy = 1 + 0.018 * b; sx = 1 - 0.012 * b; } // breathing
    }
    if (s.dash && !reduceMotion) {
      const p = s.dash.pts, t = s.dash.t;
      let i = 0;
      while (i < p.length - 1 && p[i][2] < t) i++;
      const x0 = i ? p[i - 1][0] : 0, y0 = i ? p[i - 1][1] : 0, t0 = i ? p[i - 1][2] : 0, q = SPR_EASE["ease-out"](Math.min(1, Math.max(0, (t - t0) / ((p[i][2] - t0) || 1))));
      o.x += x0 + (p[i][0] - x0) * q; o.y += y0 + (p[i][1] - y0) * q;
    }
    const css = "translate(" + o.x.toFixed(1) + "px," + o.y.toFixed(1) + "px) rotate(" + o.r.toFixed(1) + "deg) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
    if (css !== s.css) {
      s.css = css;
      s.el.style.transform = css;
      const up = Math.min(1, Math.max(0, -o.y) / 60); // higher off the ground: a smaller, fainter shadow
      s.sh.style.transform = "translateX(" + o.x.toFixed(1) + "px) scale(" + (1 - 0.4 * up).toFixed(3) + ")";
      s.sh.style.opacity = (1 - 0.5 * up).toFixed(2);
    }
    const lit = s.flash > 0;
    if (lit !== s.lit) { s.lit = lit; s.el.classList.toggle("lit", lit); }
  }
  // advance both fighters by the fight's own time, so hit-stop, slow motion and the pause hold them too
  function sprTick(r, dt) {
    [r.meEl, r.foeEl].forEach((node) => {
      const s = node && node.spr;
      if (!s || !s.el.isConnected) return;
      s.idle += dt;
      if (s.flash > 0) s.flash -= dt;
      if (s.act) { s.t += dt; if (s.t >= s.len) { if (s.act.hold) s.t = s.len; else s.act = null; } }
      if (s.dash) { s.dash.t += dt; if (s.dash.t >= s.dash.pts[s.dash.pts.length - 1][2]) { s.dash = null; node.style.zIndex = ""; } }
      sprPose(s);
    });
  }
  let DUEL_H = 290; // the arena height, read from the page when a fight starts
  function duelGeo(r) { const W = r.arena.clientWidth, g = DUEL_H - 20; return { W, g, mx: W * 0.2, fx: W * 0.8, y: g - 28 }; } // g is the ground line; the feet end at 88% of a fighter's box, so the box sits 10 px below it
  function duelRig(node) { const m = node.firstElementChild; return m && m.mk; }
  function duelAct(node, name, ms) { if (node.spr) return sprPlay(node, name, ms); const g = duelRig(node); if (g) mkPlay(g, name); }
  function duelAfter(r, ms, fn) { r.q.push({ at: r.sim + ms, fn }); }
  function duelShake(r, hard) {
    if (reduceMotion) return;
    r.stop = hard ? 70 : 0; // hit-stop: the fight freezes for a moment on a big hit
    r.arena.classList.remove("shake2"); void r.arena.offsetWidth; r.arena.classList.add("shake2");
  }
  // move a fighter's box along points [x, y, ms] and back home
  function duelDash(node, pts) {
    if (node.spr) { node.spr.dash = { pts, t: 0 }; node.style.zIndex = 3; return; } // the attacker passes in front
    if (reduceMotion || !node.animate) return;
    const total = pts[pts.length - 1][2], frames = [{ transform: "translate(0, 0)", offset: 0 }];
    pts.forEach((p) => frames.push({ transform: "translate(" + p[0] + "px, " + p[1] + "px)", offset: p[2] / total, easing: "ease-out" }));
    node.animate(frames, { duration: total });
  }
  // the flash where something lands: six frames from the sheet (star, burst, shards, ring, specks)
  function duelBurst(r, x, y, col, n) {
    r.fx.push({ k: "star", x, y, size: n > 8 ? 62 : 36, age: 0, life: n > 8 ? 380 : 280 });
  }
  function duelDust(r, x, n, dir) {
    for (let i = 0; i < Math.ceil(n / 3); i++) r.fx.push({ k: "dust", x: x + (Math.random() - 0.5) * 22, y: DUEL_H - 20, vx: ((dir || 0) + (Math.random() - 0.5)) * 0.05, size: 15 + Math.random() * 6 + Math.min(n, 8), age: 0, life: 420 + Math.random() * 160 });
  }
  function duelLines(r, x0, x1) { const G = duelGeo(r); r.fx.push({ k: "lines", x0, x1, y: G.y, age: 0, life: 280 }); duelDust(r, x0, 3, x0 < x1 ? -1 : 1); }
  function duelZoom(r) { if (reduceMotion) return; r.arena.classList.remove("zoom"); void r.arena.offsetWidth; r.arena.classList.add("zoom"); }
  function duelNum(r, x, y, text, col, big) { r.fx.push({ k: "num", x: x + (Math.random() - 0.5) * 24, y, text, col, big, age: 0, life: 750 }); }
  function duelShot(r, o) {
    const G = duelGeo(r), toFoe = o.to === "foe", sx = toFoe ? G.mx + 24 : G.fx - 24, tx = toFoe ? G.fx : G.mx;
    const s = Object.assign({ k: "shot", x: sx, y: G.y, vx: 0, vy: 0, g: 0, rot: 0, spin: 0.012, age: 0, size: 10, path: "line", speed: 0.42 }, o);
    const dx = tx - s.x;
    if (s.path === "arc") { const T = Math.abs(dx) / s.speed, h = s.h || 60; s.vx = dx / T; s.vy = -4 * h / T; s.g = 8 * h / (T * T); }
    else if (s.path === "drop") { s.x = tx + (Math.random() - 0.5) * 50 + (toFoe ? -60 : 60); s.y = -14; s.vx = (toFoe ? 60 : -60) / 520; s.vy = (G.y + 14) / 520; }
    else if (s.path === "roll") { s.y = G.g - s.size; s.vx = Math.sign(dx) * s.speed; s.spin = Math.sign(dx) * 0.02; }
    else { s.vx = Math.sign(dx) * s.speed; s.y0 = s.y; }
    r.fx.push(s);
  }
  function duelHitFoe(r, d, big) {
    if (!r.live) return;
    const G = duelGeo(r);
    d = Math.max(1, Math.round(d));
    r.foeHp -= d;
    duelNum(r, G.fx, G.y - 44, "-" + d, big ? "#ffd24a" : "#ffffff", big);
    duelBurst(r, G.fx, G.y, big ? "#ffc233" : "#ff9a2e", big ? 14 : 6, big ? 0.24 : 0.14);
    r.fx.push({ k: "glow", x: G.fx, y: G.y, age: 0, life: 130 });
    if (big) { duelDust(r, G.fx, 4, 1); sfx("slam"); } else if (d >= 4) sfx("hit");
    if (!r.f.wind) duelAct(r.foeEl, "fHurt");
    if (big) duelShake(r, true);
    duelBars(r);
    if (r.foeHp <= 0) { if (!reduceMotion) r.slow = 380; if (r.vs) vsEnd(r, 0); else duelWin(r); }
  }
  function duelHitMe(r, d, big) {
    if (!r.live) return;
    const G = duelGeo(r);
    if (big && r.guard) {
      r.guard = false;
      duelAct(r.meEl, "fBlock");
      r.fx.push({ k: "ring", x: G.mx, y: G.y, r0: 20, r1: 60, col: "#7fd4ff", w: 5, age: 0, life: 320 });
      duelNum(r, G.mx, G.y - 44, "Blocked", "#7fd4ff", true);
      sfx("clang", { semis: 4, vol: 0.8 });
      return;
    }
    d = Math.max(1, Math.round(d));
    r.hp -= d;
    duelNum(r, G.mx, G.y - 44, "-" + d, "#ff8a94", big);
    duelBurst(r, G.mx, G.y, "#ff5d6c", big ? 14 : 5, big ? 0.24 : 0.13);
    r.fx.push({ k: "glow", x: G.mx, y: G.y, age: 0, life: 130 });
    if (big) duelDust(r, G.mx, 4, -1); else sfx("hit");
    if (r.dizzy <= 0) duelAct(r.meEl, "fHurt");
    if (big && r.vs) { duelShake(r, true); sfx("slam"); }
    else if (big) { duelShake(r, true); gameFlash(); sfx("slam"); if (r.hp <= 0) sfx("over"); }
    duelBars(r);
    if (r.hp <= 0 && r.vs) { if (!reduceMotion) r.slow = 380; vsEnd(r, 1); }
    else if (r.hp <= 0) {
      r.live = false;
      r.lock = true;
      duelAct(r.meEl, "fKo");
      setTimeout(() => { if (rush === r) sfx("thud"); }, 420);
      r.meEl.classList.add("ko");
      if (!big) sfx("over");
      setTimeout(() => { if (rush === r) duelLose(r); }, 1000);
    }
  }
  function duelBars(r) {
    r.meBar.style.width = r.meBar.previousSibling.style.width = Math.max(0, r.hp / r.max) * 100 + "%";
    r.meNum.textContent = Math.max(0, Math.ceil(r.hp));
    r.foeBar.style.width = r.foeBar.previousSibling.style.width = Math.max(0, r.foeHp / r.foeMax) * 100 + "%";
    r.foeNum.textContent = Math.max(0, Math.ceil(r.foeHp));
    [...r.pips.children].forEach((p, i) => p.classList.toggle("on", i < (r.vs ? r.pl[0].energy : r.energy)));
    if (r.pips2) [...r.pips2.children].forEach((p, i) => p.classList.toggle("on", i < r.pl[1].energy));
  }
  // new words for the fight, ones not in it yet
  function duelWords(r, n) {
    const out = [];
    for (let i = 0; i < 80 && out.length < n; i++) { const w = rushPick(r); if (!r.deck.includes(w) && !out.includes(w)) out.push(w); }
    r.deck.push(...out);
    return out;
  }
  function duelFoe(r) {
    const s = r.s;
    r.foeMax = r.foeHp = s.hp;
    r.f = { mv: MOVES[s.i], mul: s.mul, boss: s.boss, lightT: 900, heavyT: 4200, heavyEvery: Math.max(5000, 8500 - 300 * (s.n - 1)), wind: 0, stagger: 0, again: false };
    r.guard = !!r.shield;
    r.foeName.textContent = s.rv[0];
    r.foeEl.className = "duel-cat foe in" + (s.boss ? " boss" : "");
    sprMake(r.foeEl, s.i);
    r.foeFace.innerHTML = mascot("happy", 30, FIGHTERS[s.i]);
    r.arena.classList.add("z" + s.zone);
    duelBars(r);
  }
  // the rival's light attack
  function duelLight(r) {
    const f = r.f, l = f.mv.l;
    duelAct(r.foeEl, "fThrow");
    for (let k = 0; k < l[4]; k++) duelAfter(r, 120 + k * 170, () => duelShot(r, { to: "me", shape: l[0], path: l[1], dmg: l[2] * f.mul / l[4] * (l[4] > 1 ? 1.4 : 1), size: l[5], h: 50 + Math.random() * 30, speed: l[1] === "arc" ? 0.3 : 0.4 }));
  }
  // the rival's heavy attack, after its wind-up was not parried
  function duelHeavy(r) {
    const f = r.f, G = duelGeo(r), kind = f.mv.h[0], dmg = f.mv.h[1] * f.mul, reach = -(G.fx - G.mx - 46);
    duelAct(r.foeEl, { shell: "fRoll", slam: "fSlam", rain: "fLeap", fan: "fLeap", charge: "fCharge", pounce: "fPounce", dive: "fDive", breath: "fBreath" }[kind] || "fHeavy");
    if (kind === "shell" || kind === "charge" || kind === "pounce") sfx("swing", { semis: -4 });
    if (kind === "shell") { // the tortoise tucks in and rolls across itself
      duelDash(r.foeEl, [[reach, 0, 700], [reach * 0.55, -30, 900], [0, 0, 1250]]);
      for (let k = 1; k < 6; k++) duelAfter(r, k * 110, () => duelDust(r, G.fx + reach * k / 6.4, 2, 1));
      duelAfter(r, 700, () => { duelBurst(r, G.mx + 30, G.g, "#d9c8a0", 10, 0.2); duelHitMe(r, dmg, true); });
    }
    else if (kind === "slam") duelAfter(r, 560, () => { sfx("thud"); duelShake(r); duelDust(r, G.fx, 8, 0); r.fx.push({ k: "ring", x: G.fx, y: G.g, r0: 10, r1: 110, col: "#f1dcb8", w: 5, flat: true, age: 0, life: 420 }); duelShot(r, { to: "me", shape: "shock", path: "roll", dmg, size: 22, speed: 0.36, big: true, spin: 0 }); });
    else if (kind === "rain") for (let k = 0; k < 5; k++) duelAfter(r, 260 + k * 150, () => { if (k % 2 === 0) sfx("swing", { vol: 0.7 }); duelShot(r, { to: "me", shape: "carrot", path: "drop", dmg: dmg / 5, size: 13, big: k === 4, spin: 0 }); });
    else if (kind === "fan") duelAfter(r, 260, () => { sfx("swing"); [40, 90, 140].forEach((h, k) => duelShot(r, { to: "me", shape: "banana", path: "arc", dmg: dmg / 3, size: 13, h, speed: 0.34 - k * 0.05, big: k === 2 })); });
    else if (kind === "charge") { duelLines(r, G.fx, G.mx + 40); duelDash(r.foeEl, [[reach, 0, 300], [reach, 0, 380], [0, 0, 760]]); duelAfter(r, 300, () => { duelBurst(r, G.mx + 30, G.g, "#d9c8a0", 10, 0.2); duelHitMe(r, dmg, true); }); }
    else if (kind === "pounce") {
      duelDash(r.foeEl, [[reach / 2, -70, 170], [reach, 0, 320], [reach, 0, 620], [0, 0, 900]]);
      duelLines(r, G.fx, G.mx + 40);
      for (let k = 0; k < 3; k++) duelAfter(r, 330 + k * 90, () => { if (k !== 1) sfx("slice"); r.fx.push({ k: "slash", x: G.mx, y: G.y, a: -0.8 + k * 0.8, col: "#ffb347", age: 0, life: 220 }); duelHitMe(r, dmg / 3, k === 2); });
    } else if (kind === "dive") {
      duelDash(r.foeEl, [[reach / 3, -130, 320], [reach, 0, 540], [reach / 2, -60, 760], [0, 0, 1000]]);
      duelAfter(r, 320, () => sfx("swing", { semis: -4 }));
      duelAfter(r, 540, () => { duelBurst(r, G.mx, G.y, "#cfe8ff", 14, 0.22); duelDust(r, G.mx, 6, 0); duelHitMe(r, dmg, true); });
    } else if (kind === "breath") {
      r.fx.push({ k: "beam", from: "foe", col: "#ff5a1f", core: "#ffe08a", age: 0, life: 800 });
      sfx("fire");
      duelZoom(r);
      for (let k = 0; k < 3; k++) duelAfter(r, 150 + k * 250, () => duelHitMe(r, dmg / 3, k === 2));
    }
  }
  // your special move for a right answer: claw dash, mandarin barrage, or the beam when the energy is full
  function duelSpecial(r, fast) {
    const G = duelGeo(r), f = r.f, crit = fast ? 1.5 : 1, col = fast ? "#ffd24a" : "#ffb347";
    r.streak++;
    r.top = Math.max(r.top, r.streak);
    r.right++;
    r.energy = Math.min(5, r.energy + 1);
    if (f.wind > 0) { // answered during the wind-up: the heavy attack is cancelled
      f.wind = 0;
      f.again = false;
      f.heavyT = f.heavyEvery;
      f.stagger = 2000 + r.stun;
      duelAct(r.foeEl, "fStagger", f.stagger);
      duelCall(r, "Parry", "blue");
      r.fx.push({ k: "ring", x: G.fx, y: G.y, r0: 16, r1: 80, col: "#7fd4ff", w: 6, age: 0, life: 360 });
      r.fx.push({ k: "star", x: G.fx - 26, y: G.y - 6, col: "#7fd4ff", size: 46, rot: 0.4, age: 0, life: 260 });
      if (!reduceMotion) r.slow = 160;
      sfx("parry");
      sfx("clang");
    }
    r.hp = Math.min(r.max, r.hp + r.leech);
    if (r.burnOn) r.burn = 3000;
    if (r.energy >= 5) {
      r.energy = 0;
      duelAct(r.meEl, "fCast");
      duelCall(r, "Citrus beam");
      sfx("perfect");
      r.fx.push({ k: "charge", x: G.mx + 30, y: G.y - 12, age: 0, life: 420 });
      duelAfter(r, 420, () => { r.fx.push({ k: "beam", from: "me", col: "#ff9a2e", core: "#fff3c4", age: 0, life: 700 }); duelShake(r); duelZoom(r); sfx("beam"); });
      duelAfter(r, 540, () => duelHitFoe(r, 45 * r.pow * crit, true));
    } else if (r.streak % 3 === 0) {
      duelAct(r.meEl, "fBarrage");
      for (let k = 0; k < 5; k++) duelAfter(r, 200 + k * 80, () => { if (k % 2 === 0) sfx("swing", { vol: 0.8 }); duelShot(r, { to: "foe", shape: "mandarin", path: "arc", dmg: 22 * r.pow * crit / 5, size: 11, h: 50 + k * 22, speed: 0.4, big: k === 4 }); });
    } else {
      const reach = G.fx - G.mx - 46;
      duelAct(r.meEl, "fSlash");
      duelDash(r.meEl, [[-16, 0, 110], [reach, 0, 240], [reach, 0, 540], [0, 0, 800]]);
      duelAfter(r, 110, () => duelLines(r, G.mx, G.fx - 40));
      duelAfter(r, 110, () => sfx("swing"));
      for (let k = 0; k < 3; k++) duelAfter(r, 240 + k * 100, () => { if (k !== 1) sfx("slice"); r.fx.push({ k: "slash", x: G.fx, y: G.y, a: 0.8 - k * 0.8, col, age: 0, life: 220 }); duelHitFoe(r, 14 * r.pow * crit / 3, k === 2); });
    }
    if (fast) duelNum(r, G.mx, G.y - 70, "Fast", "#ffd24a", false);
    duelBars(r);
  }
  // a wrong answer: dizzy for a moment, and the rival gets a free shot
  function duelFumble(r) {
    r.streak = 0;
    r.energy = 0;
    r.dizzy = 1500;
    duelAct(r.meEl, "fDizzy");
    sfx("bad");
    if (r.f.stagger <= 0 && r.f.wind <= 0) duelLight(r);
    duelBars(r);
  }
  function duelTick(r, dt) {
    const f = r.f;
    r.sim += dt;
    for (let i = 0; i < r.q.length; i++) if (r.q[i].at <= r.sim) { const e = r.q.splice(i--, 1)[0]; e.fn(); if (!r.live) return; }
    if (r.dizzy > 0) r.dizzy -= dt;
    else if ((r.autoT -= dt) <= 0) {
      r.autoT = r.autoEvery;
      duelAct(r.meEl, "fThrow");
      for (let k = 0; k < (r.double ? 2 : 1); k++) duelAfter(r, 110 + k * 140, () => duelShot(r, { to: "foe", shape: "mandarin", path: "arc", dmg: 3, size: 8, h: 26 + k * 18, speed: 0.46 }));
    }
    if (r.burn > 0) {
      const was = Math.floor(r.burn / 1000);
      r.burn -= dt;
      if (Math.floor(Math.max(0, r.burn) / 1000) < was || r.burn <= 0) { duelHitFoe(r, 2, false); if (!r.live) return; }
    }
    if (f.stagger > 0) { f.stagger -= dt; return; }
    if (f.wind > 0) {
      if ((f.wind -= dt) <= 0) {
        f.wind = 0;
        duelHeavy(r);
        if (f.boss && !f.again) { f.again = true; f.heavyT = 900; } else { f.again = false; f.heavyT = f.heavyEvery; }
      }
      return;
    }
    if ((f.lightT -= dt) <= 0) { f.lightT = f.mv.l[3]; duelLight(r); }
    if ((f.heavyT -= dt) <= 0) { f.wind = 2200; f.lightT = Math.max(f.lightT, 2600); duelAct(r.foeEl, "fWind"); sfx("warn"); }
  }
  // every effect is drawn here, on the canvas that covers the arena.
  // Projectiles, impacts, dust, the beam and fire are pictures from the owner's effects sheet (sprites/fx.png, 6 x 5).
  // FX_BOX: where each picture sits in the sheet [x, y, w, h], named by row and column (printed by tools/make_sprites.py).
  const FX_BOX = {"00": [27, 62, 180, 97], "01": [268, 85, 182, 67], "02": [523, 58, 210, 95], "03": [783, 63, 187, 99], "04": [1041, 59, 195, 103], "05": [1302, 60, 189, 99], "10": [26, 250, 195, 104], "11": [277, 240, 191, 129], "12": [515, 250, 232, 120], "13": [808, 243, 177, 125], "14": [1042, 235, 221, 151], "15": [1334, 240, 165, 142], "20": [80, 473, 81, 74], "21": [279, 424, 183, 155], "22": [556, 427, 175, 151], "23": [801, 433, 168, 140], "24": [1074, 433, 171, 143], "25": [1346, 449, 127, 111], "30": [65, 643, 194, 103], "31": [253, 620, 216, 202], "32": [526, 657, 245, 78], "33": [765, 627, 262, 137], "34": [1021, 653, 257, 83], "35": [1315, 667, 177, 52], "40": [37, 849, 168, 82], "41": [262, 816, 229, 128], "42": [526, 872, 218, 61], "43": [778, 858, 232, 78], "44": [1054, 842, 229, 119], "45": [1277, 818, 247, 157]};
  // a projectile: its picture, how tall it is drawn for a size of 1, and where its body sits along the picture (the rest is its streak)
  const FX_SHOT = { mandarin: ["00", 2.5, 0.74], pebble: ["01", 1.9, 0.74], bamboo: ["02", 2.6, 0.66], banana: ["03", 2.6, 0.7], shoe: ["04", 2.8, 0.7], feather: ["05", 2.7, 0.7], carrot: ["10", 2.8, 0.5], shell: ["11", 2.6, 0.5], fire: ["12", 2.8, 0.68], claw: ["13", 3, 0.5], kick: ["14", 3.2, 0.66], orb: ["15", 2.8, 0.5], shock: ["41", 2.4, 0.5] };
  let FX_IMG = null;
  function fxLoad() { if (!FX_IMG) { FX_IMG = new Image(); FX_IMG.src = "sprites/fx.png"; } return FX_IMG.complete && FX_IMG.naturalWidth > 0; }
  // draw one picture h pixels tall with the point (ax, ay) of it at 0, 0; w stretches it to that width
  function fxPut(c, key, h, ax, ay, w) {
    const b = FX_BOX[key], dw = w || b[2] * h / b[3];
    if (fxLoad()) c.drawImage(FX_IMG, b[0], b[1], b[2], b[3], -dw * (ax == null ? 0.5 : ax), -h * (ay == null ? 0.5 : ay), dw, h);
  }
  function duelShape(c, s) {
    const d = FX_SHOT[s.shape] || FX_SHOT.orb, left = s.vx < 0;
    c.save();
    c.translate(s.x, s.y);
    if (s.path !== "roll") c.rotate(Math.atan2(s.vy, Math.abs(s.vx)) * (left ? -1 : 1));
    if (left) c.scale(-1, 1);
    fxPut(c, d[0], s.size * d[1], d[2], s.shape === "shock" ? 0.8 : 0.5);
    c.restore();
  }
  function duelDraw(r, dt) {
    const c = r.ctx, G = duelGeo(r), f = r.f, dpr = r.dpr, T = 6.283, tm = performance.now() / 1000;
    if (r.cv.width !== Math.round(G.W * dpr)) { r.cv.width = Math.round(G.W * dpr); r.cv.height = Math.round(DUEL_H * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, G.W, DUEL_H);
    c.lineJoin = "round";
    for (let i = 0; i < 7; i++) { // fireflies drifting through the scene
      const x = ((i * 67 + tm * (5 + i)) % (G.W + 20)) - 10, y = 70 + 46 * Math.sin(tm * 0.5 + i * 2.1) + i * 8;
      c.fillStyle = "rgba(255,240,170," + (0.3 + 0.3 * Math.sin(tm * 2 + i * 1.3)) + ")"; c.beginPath(); c.arc(x, y, 1.6, 0, T); c.fill();
    }
    if (r.live && f.wind > 0) { // the heavy attack is coming: the rival glows, a warning sign shows, a reticle closes on you
      const p = 1 - f.wind / 2200, pulse = 0.5 + 0.5 * Math.sin(r.sim / 60), R = 28 + 56 * (1 - p);
      const g = c.createRadialGradient(G.fx, G.y, 6, G.fx, G.y, 66);
      g.addColorStop(0, "rgba(255, 70, 90, " + (0.25 + 0.4 * p) + ")"); g.addColorStop(1, "rgba(255, 70, 90, 0)");
      c.fillStyle = g; c.fillRect(G.fx - 70, G.y - 70, 140, 140);
      c.save(); c.translate(G.mx, G.y); c.rotate(r.sim / 280);
      c.strokeStyle = "rgba(255, 93, 108, " + (0.55 + 0.45 * pulse) + ")"; c.lineWidth = 4.5; c.lineCap = "round";
      c.setLineDash([R * 0.95, R * 0.62]); c.beginPath(); c.arc(0, 0, R, 0, T); c.stroke(); c.setLineDash([]);
      c.lineWidth = 2; c.globalAlpha = 0.5; c.beginPath(); c.arc(0, 0, R + 7, 0, T); c.stroke(); c.globalAlpha = 1;
      c.restore();
      const z = 1 + 0.12 * pulse, wy = G.y - 66 - (f.boss ? 26 : 0);
      c.save(); c.translate(G.fx, wy); c.scale(z, z);
      c.beginPath(); c.moveTo(0, -17); c.lineTo(17, 13); c.lineTo(-17, 13); c.closePath();
      c.lineWidth = 7; c.strokeStyle = "#3a0a14"; c.stroke(); c.fillStyle = "#ff4458"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#ffb3bc"; c.stroke();
      c.font = "900 19px system-ui, sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText("!", 0, 10);
      c.restore();
    }
    if (r.live && r.burn > 0) for (let i = 0; i < 5; i++) { // small flames licking at a burning rival
      const a = r.sim / 90 + i * 1.7, q = ((r.sim / 14 + i * 17) % 50) / 50, x = G.fx + Math.sin(a) * 22, y = G.y + 12 - q * 50;
      c.fillStyle = q < 0.5 ? "rgba(255,200,90," + (1 - q) + ")" : "rgba(255,110,40," + (1 - q) + ")";
      c.beginPath(); c.moveTo(x, y - 7 * (1 - q)); c.quadraticCurveTo(x + 5, y, x, y + 4); c.quadraticCurveTo(x - 5, y, x, y - 7 * (1 - q)); c.fill();
    }
    for (let i = 0; i < r.fx.length; i++) {
      const s = r.fx[i];
      if (!r.live && s.k === "shot") { r.fx.splice(i--, 1); continue; } // nothing lands once the round is over
      s.age += dt;
      let dead = s.life && s.age >= s.life;
      const u = s.life ? Math.min(1, s.age / s.life) : 0;
      if (s.k === "shot") {
        s.x += s.vx * dt; s.vy += s.g * dt; s.y += s.vy * dt; s.rot += s.spin * dt;
        if (s.path === "wave") s.y = s.y0 + Math.sin(s.age / 90) * 26;
        (s.tr || (s.tr = [])).unshift([s.x, s.y]);
        if (s.tr.length > 9) s.tr.pop();
        if (s.path === "roll" && Math.random() < dt / 60) duelDust(r, s.x, 1, -Math.sign(s.vx));
        duelShape(c, s);
        const toFoe = s.to === "foe", hit = s.path === "drop" ? s.y >= G.y - 6 : toFoe ? s.x >= G.fx - 12 : s.x <= G.mx + 12;
        if (hit) { dead = true; if (toFoe) duelHitFoe(r, s.dmg, s.big); else duelHitMe(r, s.dmg, s.big); }
        else if (s.age > 4000 || s.y > DUEL_H + 30) dead = true;
      } else if (s.k === "slash") { // three claw marks that snap in and fade
        c.save(); c.translate(s.x, s.y); if (s.x < G.W / 2) c.scale(-1, 1); c.rotate(s.a * 0.6); c.globalAlpha = u < 0.5 ? 1 : 2 * (1 - u);
        fxPut(c, "13", 40 + 20 * Math.min(1, u * 4));
        c.restore(); c.globalAlpha = 1;
      } else if (s.k === "ring") {
        const e = 1 - Math.pow(1 - u, 3);
        if (s.flat) { c.save(); c.translate(s.x, s.y); c.globalAlpha = 1 - u * u; fxPut(c, "42", 34, 0.5, 0.8, 60 + 150 * e); c.restore(); c.globalAlpha = 1; continue; } // a shockwave lying on the ground
        const R = s.r0 + (s.r1 - s.r0) * e, fy = s.flat ? 0.22 : 1; // flat: a shockwave lying on the ground
        c.globalAlpha = 1 - u; c.strokeStyle = s.col; c.lineWidth = s.w * (1 - u * 0.7); c.beginPath(); c.ellipse(s.x, s.y, R, R * fy, 0, 0, T); c.stroke();
        c.lineWidth = 1.5; c.globalAlpha = 0.6 * (1 - u); c.beginPath(); c.ellipse(s.x, s.y, R * 0.72, R * 0.72 * fy, 0, 0, T); c.stroke(); c.globalAlpha = 1;
      } else if (s.k === "star") { // the impact, frame by frame
        const key = "2" + Math.min(5, Math.floor(u * 6));
        c.save(); c.translate(s.x, s.y);
        fxPut(c, key, s.size * FX_BOX[key][3] / 155);
        c.restore();
      } else if (s.k === "glow") { // the struck fighter flashes white
        const g = c.createRadialGradient(s.x, s.y, 4, s.x, s.y, 46); g.addColorStop(0, "rgba(255,255,255," + 0.8 * (1 - u) + ")"); g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g; c.fillRect(s.x - 48, s.y - 48, 96, 96);
      } else if (s.k === "dust") { // a puff that swells, breaks apart and fades
        c.save(); c.translate(s.x + s.vx * s.age, s.y); c.globalAlpha = u < 0.5 ? 1 : 2 * (1 - u);
        fxPut(c, u < 0.4 ? "40" : "41", s.size * (0.6 + 0.6 * u), 0.5, 1);
        c.restore(); c.globalAlpha = 1;
      } else if (s.k === "lines") { // speed lines behind a dash
        const a = Math.min(1, u * 1.8), b = Math.max(0, u * 1.8 - 0.8), xa = s.x0 + (s.x1 - s.x0) * a, xb = s.x0 + (s.x1 - s.x0) * b;
        c.save(); c.translate((xa + xb) / 2, s.y - 4); c.globalAlpha = 1 - u * u; if (s.x1 < s.x0) c.scale(-1, 1);
        fxPut(c, "43", 40, 0.5, 0.5, Math.max(8, Math.abs(xa - xb)));
        c.restore(); c.globalAlpha = 1;
      } else if (s.k === "charge") { // energy gathering before the beam: a small ball, then a big one pulling streaks in
        c.save(); c.translate(s.x, s.y);
        if (u < 0.45) fxPut(c, "30", 26 + 30 * u); else fxPut(c, "31", 56 + 26 * (u - 0.45) + 2 * Math.sin(s.age / 20), 0.56);
        c.restore();
      } else if (s.k === "num") {
        const pop = s.age < 120 ? 0.5 + s.age / 120 : 1.5 - 0.5 * Math.min(1, (s.age - 120) / 110), px = Math.round((s.big ? 25 : 16) * pop);
        c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
        c.font = "900 " + px + "px system-ui, sans-serif"; c.textAlign = "center";
        c.lineWidth = s.big ? 6 : 4; c.strokeStyle = "rgba(24, 12, 54, .95)"; c.fillStyle = s.col;
        c.strokeText(s.text, s.x, s.y - 36 * u); c.fillText(s.text, s.x, s.y - 36 * u);
        c.globalAlpha = 1;
      } else if (s.k === "beam") {
        const me = s.from === "me", dir = me ? 1 : -1, x0 = me ? G.mx + 30 : G.fx - 30, x1 = me ? G.fx : G.mx, len = Math.abs(x1 - x0), y = G.y - (me ? 12 : f && f.boss ? 26 : 15);
        const k = Math.sin(Math.PI * Math.min(1, u * 1.1)), fl = 0.88 + 0.12 * Math.sin(s.age / 16);
        if (me) { // Citrus beam: thin line, full beam, thinning, sparks. The ends keep their shape and the middle stretches.
          const key = u < 0.1 ? "32" : u < 0.72 ? "33" : u < 0.9 ? "34" : "35", b = FX_BOX[key], h = (key === "33" ? 62 : key === "35" ? 22 : 34) * (key === "33" ? fl : 1), q = h / b[3], cap = Math.min(b[2] * 0.3, len / q / 2);
          if (fxLoad()) {
            const y0 = y - h / 2, L = len + 8, xs = x0 + 6;
            c.drawImage(FX_IMG, b[0], b[1], cap, b[3], xs, y0, cap * q, h);
            c.drawImage(FX_IMG, b[0] + cap, b[1], b[2] - 2 * cap, b[3], xs + cap * q - 0.5, y0, L - 2 * cap * q + 1, h);
            c.drawImage(FX_IMG, b[0] + b[2] - cap, b[1], cap, b[3], xs + L - cap * q, y0, cap * q, h);
          }
          if (u > 0.1 && u < 0.8) { c.save(); c.translate(x1, y); fxPut(c, s.age % 160 < 80 ? "21" : "22", 58); c.restore(); }
        } else { // fire breath: the flame from the sheet, its round head at the far end, flickering
          const reach = Math.min(1, u * 3.4), key = u < 0.16 || u > 0.86 ? "44" : "45", h = (key === "45" ? 78 : 56) * (0.92 + 0.08 * Math.sin(s.age / 28)) * (u > 0.86 ? (1 - u) / 0.14 : 1);
          c.save(); c.translate(x0 + dir * len * reach, y - 6); c.scale(-1, 1);
          fxPut(c, key, h, 0.86, 0.5, Math.max(40, len * reach * 1.12));
          c.restore();
        }
      }
      c.shadowBlur = 0;
      if (dead) { const j = r.fx.indexOf(s); if (j >= 0) { r.fx.splice(j, 1); if (j <= i) i--; } }
    }
  }
  // big game text over the arena ("Fight", "Parry", "Citrus beam"): no box, it belongs to the scene
  function duelCall(r, text, cls) {
    const c = el("div", "duel-call" + (cls ? " " + cls : ""), text);
    r.scene.appendChild(c);
    setTimeout(() => c.remove(), 1000);
  }
  /* The journey. Stage n fights rival (n - 1) % 8; every fourth stage is a boss; the scenery changes every two stages.
     Kept in state.game: duel = stages cleared, st = stars per stage, pw = names of the powers won (they stay for good). */
  const DUEL_ZONES = ["Bamboo forest", "Night market", "Mountain pass", "Temple"];
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.1l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z"/></svg>';
  function duelStage(n) {
    const i = (n - 1) % RIVALS.length, boss = n % 4 === 0;
    return { n, i, boss, rv: RIVALS[i], zone: Math.floor((n - 1) / 2) % 4, mul: 1 + 0.12 * (n - 1), hp: Math.round((120 + 30 * (n - 1)) * (boss ? 1.6 : 1)) };
  }
  function duelRec() {
    const g = state.game;
    if (!Array.isArray(g.st)) g.st = [];
    if (!Array.isArray(g.pw)) g.pw = [];
    for (let k = 0; k < (g.duel || 0); k++) if (!g.st[k]) g.st[k] = 1; // stages won before stars existed count one star
    return g;
  }
  function starRow(n, cls) {
    const d = el("span", "d-stars" + (cls ? " " + cls : ""));
    for (let k = 0; k < 3; k++) { const s = el("i", k < n ? "on" : ""); s.innerHTML = STAR; d.appendChild(s); }
    return d;
  }
  function powerLine(list) {
    const count = {};
    list.forEach((x) => { count[x] = (count[x] || 0) + 1; });
    return Object.keys(count).map((x) => x + (count[x] > 1 ? " ×" + count[x] : "")).join(" · ");
  }
  // every Duel screen is drawn into the same box, in the night scene, without the usual session header
  function duelShell() {
    session = null; quiz = null; dlg = null; game = null; wsess = null; rush = null;
    if (!document.body.classList.contains("arcade")) { enterRun("words"); document.body.classList.add("arcade"); }
    vsClean();
    showRunPart("quizBox");
    const box = $("quizBox");
    box.innerHTML = "";
    return box;
  }
  // three powers to choose from; the one picked is kept for every later fight
  function duelPowers(then) {
    const g = duelRec(), wrap = el("div", "duel-pick"), pick = el("div", "options pats");
    wrap.appendChild(el("div", "duel-lead", "Choose a power"));
    shuffle(POWERS.filter((p) => !(p[3] && g.pw.includes(p[0])))).slice(0, 3).forEach((p) => {
      const b = btn("opt", null, () => {
        if (pick.dataset.done) return;
        pick.dataset.done = "1";
        g.pw.push(p[0]);
        save();
        sfx("ok");
        b.classList.add("right");
        setTimeout(() => { wrap.innerHTML = ""; wrap.appendChild(el("div", "duel-got", p[0])); then(); }, 420);
      });
      b.append(el("b", null, p[0]), el("span", null, p[1]));
      pick.appendChild(b);
    });
    wrap.appendChild(pick);
    return wrap;
  }
  // the map: eight stages on a path through the four places, the one to fight next marked by your cat
  function duelMap(sel) {
    const box = duelShell(), g = duelRec(), done = g.duel || 0, next = done + 1;
    sel = Math.max(1, Math.min(sel || next, next));
    const ch = Math.floor((sel - 1) / 8), first = ch * 8 + 1, chapters = Math.floor(done / 8) + 1;
    const wrap = el("div", "dm"), head = el("div", "dm-head"), mid = el("div", "dm-mid");
    const back = btn("dm-btn", null, exitRun);
    back.innerHTML = ICON.cross;
    back.setAttribute("aria-label", "Close");
    const total = el("span", "dm-total");
    total.innerHTML = STAR;
    total.appendChild(document.createTextNode(g.st.reduce((a, b) => a + (b || 0), 0)));
    if (chapters > 1) { // earlier journeys stay open for more stars
      const turn = (d, ok) => { const b = btn("dm-turn" + (d < 0 ? " prev" : ""), null, () => duelMap(d < 0 ? first - 8 : Math.min(next, first + 8))); b.innerHTML = ICON.chevron; b.disabled = !ok; b.setAttribute("aria-label", d < 0 ? "Earlier journey" : "Later journey"); return b; };
      mid.append(turn(-1, ch > 0), el("b", "dm-title", "Journey " + (ch + 1)), turn(1, ch < chapters - 1));
    } else mid.appendChild(el("b", "dm-title", "Duel"));
    head.append(back, mid, total);
    const path = el("div", "dm-path"), xs = [40, 70, 40, 70, 40, 70, 40, 70], at = (k) => [xs[k], 89 - 11.2 * k];
    for (let z = 3; z >= 0; z--) { const band = el("div", "dm-band z" + z); band.append(el("i", "duel-mid"), el("span", null, DUEL_ZONES[z])); path.appendChild(band); }
    const curve = (a, b) => { let d = "M" + at(a).join(" "); for (let k = a; k < b; k++) { const p = at(k), q = at(k + 1), my = (p[1] + q[1]) / 2; d += " C" + p[0] + " " + my + " " + q[0] + " " + my + " " + q[0] + " " + q[1]; } return d; };
    const reached = Math.max(0, Math.min(7, next - first));
    const line = el("div", "dm-line");
    line.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' + curve(0, 7) + '"/>' + (reached ? '<path class="on" d="' + curve(0, reached) + '"/>' : "") + "</svg>";
    path.appendChild(line);
    const card = el("div", "dm-card"), nodes = [];
    const draw = (n) => {
      const s = duelStage(n), cleared = n <= done;
      nodes.forEach((b) => b.classList.toggle("sel", b.n === n));
      card.innerHTML = "";
      if (g.pw.length < done) { card.appendChild(duelPowers(() => setTimeout(() => draw(n), 500))); return; } // a power still to choose
      const info = el("div", "dm-info"), face = el("span", "dm-rival" + (s.boss ? " boss" : ""));
      info.append(el("span", "dm-stage" + (s.boss ? " boss" : ""), (s.boss ? "Boss · " : "") + "Stage " + n), el("b", "dm-name", s.rv[0]), el("span", "dm-sub", s.rv[1] + " · " + DUEL_ZONES[s.zone]));
      if (cleared) info.appendChild(starRow(g.st[n - 1] || 1));
      face.innerHTML = mascot("happy", 68, FIGHTERS[s.i]);
      card.append(info, face);
      if (g.pw.length) { const pw = el("div", "dm-pw"); powerLine(g.pw).split(" · ").forEach((x) => pw.appendChild(el("span", null, x))); card.appendChild(pw); }
      const go = el("div", "dm-go");
      go.append(btn("btn btn-primary big", cleared ? "Fight again" : "Fight", () => startDuel(n)), btn("btn big", "2 players", () => startVs()));
      card.appendChild(go);
      swapIn(card);
    };
    for (let k = 0; k < 8; k++) {
      const n = first + k, s = duelStage(n), kind = n <= done ? "done" : n === next ? "now" : "lock", p = at(k);
      const b = btn("dm-node " + kind + (s.boss ? " boss" : ""), null, () => { if (n > next) { b.classList.remove("no"); void b.offsetWidth; b.classList.add("no"); return; } draw(n); });
      b.n = n;
      b.style.left = p[0] + "%";
      b.style.top = p[1] + "%";
      b.style.animationDelay = k * 45 + "ms";
      b.setAttribute("aria-label", "Stage " + n + ", " + s.rv[1] + (kind === "lock" ? ", locked" : ""));
      const face = el("span", "dm-face");
      face.innerHTML = mascot("happy", s.boss ? 50 : 42, FIGHTERS[s.i]);
      b.appendChild(face);
      if (kind === "done") b.appendChild(starRow(g.st[n - 1] || 1, "sm"));
      path.appendChild(b);
      nodes.push(b);
      if (kind === "now") { const you = el("span", "dm-you"); you.innerHTML = mascot("happy", 40); you.style.left = p[0] + "%"; you.style.top = p[1] + "%"; path.appendChild(you); }
    }
    wrap.append(head, path, card);
    box.appendChild(wrap);
    draw(sel);
  }
  function startDuel(n, deck, ran) {
    if (vocab().length < 8) { toast("Not enough words"); return; }
    const box = duelShell(), g = duelRec(), s = duelStage(n);
    const r = rush = { kind: "duel", n, s, box, hp: 100, max: 100, pow: 1, autoEvery: 1100, autoT: 600, leech: 0, stun: 0, head: 0, energy: 0, dizzy: 0, burn: 0, sim: 0, stop: 0, slow: 0, last: 0,
      live: false, paused: false, over: false, rk0: rk().r, fx: [], q: [], deck: [], streak: 0, top: 0, right: 0, level: n - 1, missed: [], recent: [], lock: true };
    g.pw.forEach((name) => { const p = POWERS.find((x) => x[0] === name); if (p) p[2](r); });
    r.hp = r.max;
    r.energy = Math.min(4, r.head);
    const scene = r.scene = el("div", "duel"), bars = el("div", "duel-bars"), arena = r.arena = el("div", "duel-arena");
    const side = (name, foe) => {
      const d = el("div", "duel-side" + (foe ? " foe" : "")), top = el("div", "duel-top"), nm = el("b", null, name), num = el("span"), hp = el("div", "duel-hp"), fill = el("i"), face = el("span", "duel-face");
      top.append(face, nm, num);
      hp.append(el("b"), fill);
      d.append(top, hp);
      return [d, nm, num, fill, face];
    };
    const a = side("You"), b = side("", true);
    r.meNum = a[2]; r.meBar = a[3];
    r.foeName = b[1]; r.foeNum = b[2]; r.foeBar = b[3]; r.foeFace = b[4];
    a[4].innerHTML = mascot("happy", 30);
    r.pips = el("span", "duel-energy");
    for (let i = 0; i < 5; i++) r.pips.appendChild(el("i"));
    a[0].appendChild(r.pips);
    const pause = btn("duel-pause-btn", null, () => duelPause(r));
    pause.innerHTML = "<i></i><i></i>";
    pause.setAttribute("aria-label", "Pause");
    bars.append(a[0], pause, b[0]);
    r.meEl = el("div", "duel-cat me");
    sprMake(r.meEl, "cat");
    if (!ran) sprPlay(r.meEl, "enter");
    r.foeEl = el("div", "duel-cat foe");
    r.cv = el("canvas", "duel-fx");
    r.ctx = r.cv.getContext("2d");
    r.dpr = Math.min(2, window.devicePixelRatio || 1);
    const title = el("div", "duel-title" + (s.boss ? " boss" : ""));
    title.append(el("span", null, (s.boss ? "Boss · " : "") + "Stage " + n), el("b", null, s.rv[0]), el("span", null, s.rv[1] + " · " + DUEL_ZONES[s.zone]));
    arena.append(el("i", "duel-far"), el("i", "duel-mid"), el("i", "duel-ground"), r.meEl, r.foeEl, r.cv, title);
    scene.append(arena, bars);
    r.stage = el("div", "rush-stage in");
    box.append(scene, r.stage);
    DUEL_H = arena.clientHeight || 290;
    duelFoe(r);
    const frame = (now) => {
      if (rush !== r) return;
      let dt = Math.min(now - r.last, 50);
      r.last = now;
      if (!r.paused) {
        if (r.slow > 0) { r.slow -= dt; dt *= 0.3; } // slow motion on a parry and on the last hit
        if (r.stop > 0) r.stop -= dt;
        else {
          if (r.live && !document.hidden) duelTick(r, dt);
          if (r.ctx) duelDraw(r, dt);
          sprTick(r, dt);
        }
      }
      requestAnimationFrame(frame);
    };
    r.last = performance.now();
    requestAnimationFrame(frame);
    // the words of this fight and what they mean, before anything starts
    const list = el("div", "words");
    if (deck && deck.length) r.deck = deck.slice(); else duelWords(r, 10);
    list.appendChild(wordChips(r.deck));
    r.stage.classList.add("prep");
    r.stage.append(el("div", "duel-lead", "Your words for this fight"), list, btn("btn btn-primary wide big duel-go", "Fight", () => {
      if (rush !== r || r.started) return;
      r.started = true;
      leave(title, 200);
      r.stage.innerHTML = "";
      r.stage.classList.remove("prep");
      duelCall(r, "Fight");
      setTimeout(() => { if (rush === r) { r.live = true; duelAsk(); } }, reduceMotion ? 0 : 750);
    }));
  }
  function duelPause(r) {
    if (rush !== r || r.paused || r.over) return;
    r.paused = true;
    const ov = el("div", "duel-pause"), card = el("div", "duel-pause-card");
    card.append(el("b", null, "Paused"),
      btn("btn btn-primary wide big", "Resume", () => { r.paused = false; r.last = performance.now(); ov.remove(); }),
      btn("btn wide", "Leave the fight", () => duelMap(r.n || 0)));
    ov.appendChild(card);
    r.box.appendChild(ov);
  }
  function duelAsk() {
    const r = rush;
    if (!r || !r.live) return;
    r.lock = false;
    const st = r.stage, t0 = performance.now();
    const q = gameAsk(r, (ok) => {
      if (!r.live) return;
      r.lock = true;
      rate("v", "w" + q.w.h, ok, { d: WD_D[Math.min(5, q.w.n || 3)], quiet: true });
      if (ok) quest("words", 1, true);
      if (ok) duelSpecial(r, performance.now() - t0 < 2500); else { gameShake(st); duelFumble(r); }
      setTimeout(() => { if (rush === r) duelAsk(); }, ok ? 380 : 1500);
    });
    st.innerHTML = "";
    st.classList.remove("in", "shake"); void st.offsetWidth; st.classList.add("in");
    st.append(q.prompt, q.grid);
  }
  function duelLog(r) {
    save();
    logSession("rush", r.right + r.missed.length, r.right, r.missed.map((w) => "w:" + w.h));
  }
  function duelWin(r) {
    r.live = false;
    r.lock = true;
    r.over = true;
    r.q = [];
    duelAct(r.foeEl, "fKo");
    r.foeEl.classList.add("ko");
    setTimeout(() => { if (rush === r) { duelAct(r.meEl, "fWin"); sfx("thud"); } }, 420);
    sfx("done");
    duelShake(r, true);
    const G = duelGeo(r);
    duelBurst(r, G.fx, G.y, "#ffc233", 26, 0.3);
    r.fx.push({ k: "ring", x: G.fx, y: G.y, r0: 10, r1: 110, col: "#ffffff", w: 6, age: 0, life: 420 });
    duelBars(r);
    const g = duelRec(), first = r.n > (g.duel || 0), stars = r.hp >= r.max * 0.6 ? 3 : r.hp >= r.max * 0.3 ? 2 : 1;
    if (first) g.duel = r.n;
    if (stars > (g.st[r.n - 1] || 0)) g.st[r.n - 1] = stars;
    duelLog(r);
    setTimeout(() => { if (rush === r) duelEnd(r, true, stars, first); }, 1100);
  }
  function duelLose(r) {
    r.over = true;
    duelLog(r);
    duelEnd(r, false);
  }
  // the end of a fight, drawn under the arena: the verdict, stars, a power to choose after a first win, then where to go
  function duelEnd(r, win, stars, first) {
    const st = r.stage, g = duelRec(), s = r.s, foot = el("div", "duel-foot");
    st.innerHTML = "";
    st.classList.remove("in", "shake"); void st.offsetWidth; st.classList.add("in", "end");
    st.appendChild(el("div", "duel-verdict" + (win ? "" : " lost"), win ? (first && s.i === RIVALS.length - 1 ? "Journey complete" : "Victory") : "Knocked out"));
    if (win) { rate("v", "duel" + r.n, true, { pts: first ? 12 : 4, quiet: true }); quest("duel", 1, true); }
    const dr = rk().r - (r.rk0 == null ? rk().r : r.rk0);
    if (dr) st.appendChild(el("div", "duel-rk" + (dr < 0 ? " down" : ""), rankInfo().name + "  " + (dr > 0 ? "+" : "\u2212") + Math.abs(dr)));
    r.rk0 = rk().r;
    if (win) {
      const row = starRow(stars, "big pop");
      [...row.children].forEach((x, k) => { x.style.animationDelay = 250 + k * 260 + "ms"; });
      st.appendChild(row);
      if (!reduceMotion) for (let k = 0; k < stars; k++) setTimeout(() => { if (rush === r) sfx("pick"); }, 300 + k * 260);
    } else {
      st.appendChild(el("div", "duel-sub", s.rv[0] + " had " + Math.max(1, Math.ceil(r.foeHp)) + " health left"));
      if (r.missed.length) { const d = el("div", "words"); d.appendChild(wordChips(r.missed.slice(0, 6))); st.append(el("div", "duel-lead", "Missed"), d); }
    }
    const buttons = () => {
      foot.append(win ? btn("btn btn-primary wide big", "Next stage", () => duelRunOn(r)) : btn("btn btn-primary wide big", "Try again", () => startDuel(r.n, r.deck)),
        btn("btn wide", "Map", () => duelMap(win ? r.n + 1 : r.n)));
      if (r.missed.length) foot.appendChild(btn("link-btn", "Practise " + plural(r.missed.length, "missed word"), () => { const list = r.missed.slice(0, 10); list.forEach((w) => setFlag(w, true)); startWords({ only: list }); }));
      swapIn(foot);
    };
    if (win && g.pw.length < g.duel) st.appendChild(duelPowers(buttons)); else buttons();
    st.appendChild(foot);
  }
  // after a win the cat runs on to the next stage while the scenery scrolls past
  function duelRunOn(r) {
    if (r.running) return;
    r.running = true;
    r.stage.innerHTML = "";
    r.foeEl.className = "duel-cat foe";
    r.foeEl.innerHTML = "";
    r.arena.classList.add("running");
    duelAct(r.meEl, "fRun");
    setTimeout(() => { if (rush === r) startDuel(r.n + 1, null, true); }, reduceMotion ? 0 : 1400);
  }
  /* Two players on one phone, held sideways: the cat on the left, a rival animal on the right, each with their own
     questions under their fighter. It reuses the fight's drawing and hit code (r.vs marks it); nothing is saved,
     logged or counted as a miss, because the second player is somebody else. */
  function vsSpecial(r, p, fast) {
    const G = duelGeo(r), me = p === 0, node = me ? r.meEl : r.foeEl, hit = me ? duelHitFoe : duelHitMe, s = r.pl[p], crit = fast ? 1.5 : 1, dir = me ? 1 : -1;
    s.streak++;
    s.energy = Math.min(5, s.energy + 1);
    if (s.energy >= 5) {
      s.energy = 0;
      duelAct(node, "fCast");
      duelCall(r, me ? "Citrus beam" : "Fire blast", me ? "" : "red");
      sfx("perfect");
      r.fx.push({ k: "charge", x: me ? G.mx + 30 : G.fx - 30, y: G.y - 12, age: 0, life: 420 });
      duelAfter(r, 420, () => { r.fx.push(me ? { k: "beam", from: "me", col: "#ff9a2e", core: "#fff3c4", age: 0, life: 700 } : { k: "beam", from: "foe", col: "#ff5a1f", core: "#ffe08a", age: 0, life: 700 }); duelShake(r); duelZoom(r); sfx(me ? "beam" : "fire"); });
      duelAfter(r, 540, () => hit(r, 40 * crit, true));
    } else if (s.streak % 3 === 0) {
      duelAct(node, "fBarrage");
      for (let k = 0; k < 5; k++) duelAfter(r, 200 + k * 80, () => { if (k % 2 === 0) sfx("swing", { vol: 0.8 }); duelShot(r, { to: me ? "foe" : "me", shape: me ? "mandarin" : r.shape, path: "arc", dmg: 20 * crit / 5, size: 11, h: 40 + k * 16, speed: 0.6, big: k === 4 }); });
    } else {
      const reach = (G.fx - G.mx - 46) * dir;
      duelAct(node, "fSlash");
      duelDash(node, [[-16 * dir, 0, 110], [reach, 0, 240], [reach, 0, 540], [0, 0, 800]]);
      duelAfter(r, 110, () => duelLines(r, me ? G.mx : G.fx, me ? G.fx - 40 : G.mx + 40));
      duelAfter(r, 110, () => sfx("swing"));
      for (let k = 0; k < 3; k++) duelAfter(r, 240 + k * 100, () => { if (k !== 1) sfx("slice"); r.fx.push({ k: "slash", x: me ? G.fx : G.mx, y: G.y, a: (0.8 - k * 0.8) * dir, col: fast ? "#ffd24a" : "#ffb347", age: 0, life: 220 }); hit(r, 12 * crit / 3, k === 2); });
    }
    if (fast) duelNum(r, me ? G.mx : G.fx, G.y - 70, "Fast", "#ffd24a", false);
    duelBars(r);
  }
  function vsTick(r, dt) {
    r.sim += dt;
    for (let i = 0; i < r.q.length; i++) if (r.q[i].at <= r.sim) { const e = r.q.splice(i--, 1)[0]; e.fn(); if (!r.live) return; }
    r.pl.forEach((s, p) => {
      if (s.dizzy > 0) { s.dizzy -= dt; return; }
      if ((s.autoT -= dt) > 0) return;
      s.autoT = 1200;
      duelAct(p ? r.foeEl : r.meEl, "fThrow");
      duelAfter(r, 110, () => duelShot(r, { to: p ? "me" : "foe", shape: p ? r.shape : "mandarin", path: "arc", dmg: 2, size: 8, h: 26, speed: 0.62 }));
    });
    r.dizzy = r.pl[0].dizzy;
  }
  function vsAsk(r, p) {
    const s = r.pl[p], w = rushPick(s), dir = Math.random() < 0.5 ? "en2zh" : "zh2en", t0 = performance.now();
    s.recent.push(w);
    if (s.recent.length > 8) s.recent.shift();
    const grid = optionGrid(w, dir, (ok) => {
      if (rush !== r || !r.live) return;
      buzz(ok ? 6 : 30);
      if (ok) vsSpecial(r, p, performance.now() - t0 < 2500);
      else {
        s.streak = 0; s.energy = 0; s.dizzy = 1500;
        duelAct(p ? r.foeEl : r.meEl, "fDizzy");
        sfx("bad");
        s.pan.classList.remove("shake"); void s.pan.offsetWidth; s.pan.classList.add("shake");
        duelBars(r);
      }
      setTimeout(() => { if (rush === r && r.live) vsAsk(r, p); }, ok ? 380 : 1500);
    });
    s.pan.innerHTML = "";
    s.pan.append(dir === "en2zh" ? el("div", "prompt-en rush-en", w.e) : wordFace(w, true), grid);
  }
  function vsEnd(r, winner) {
    r.live = false;
    r.over = true;
    r.q = [];
    r.wins[winner]++;
    const up = winner ? r.foeEl : r.meEl, down = winner ? r.meEl : r.foeEl;
    duelAct(down, "fKo");
    setTimeout(() => { if (rush === r) sfx("thud"); }, 420);
    down.classList.add("ko");
    setTimeout(() => { if (rush === r) duelAct(up, "fWin"); }, 420);
    sfx("done");
    duelShake(r, true);
    setTimeout(() => {
      if (rush !== r) return;
      r.pl.forEach((s, p) => { s.pan.innerHTML = ""; s.pan.appendChild(el("div", "duel-verdict" + (p === winner ? "" : " lost"), p === winner ? "You win" : "You lose")); });
      r.mid.innerHTML = "";
      r.mid.append(el("b", "vs-score", r.wins[0] + " : " + r.wins[1]), btn("btn btn-primary wide", "Rematch", () => startVs(r.wins)), btn("btn wide", "Map", () => duelMap()));
      swapIn(r.mid);
    }, 1100);
  }
  function vsClean() { document.querySelectorAll(".vs-wrap").forEach((n) => n.remove()); }
  function startVs(wins) {
    if (vocab().length < 8) { toast("Not enough words"); return; }
    duelShell();
    const i = Math.floor(Math.random() * RIVALS.length), wrap = el("div", "vs-wrap");
    const turn = () => wrap.classList.toggle("turn", window.innerHeight > window.innerWidth); // the app is locked upright, so the screen is turned for a phone held sideways
    turn();
    const r = rush = { kind: "duel", vs: true, box: wrap, hp: 150, max: 150, foeHp: 150, foeMax: 150, dizzy: 0, burn: 0, sim: 0, stop: 0, slow: 0, last: 0, live: false, paused: false, over: false, fx: [], q: [],
      wins: wins || [0, 0], shape: MOVES[i].l[0], f: { mv: MOVES[i], mul: 1, boss: false, wind: 0, stagger: 0 },
      pl: [0, 1].map((p) => ({ streak: 0, energy: 0, dizzy: 0, autoT: 700 + p * 600, level: 2, recent: [], pan: el("div", "vs-pan") })) };
    const scene = r.scene = el("div", "duel"), bars = el("div", "duel-bars"), arena = r.arena = el("div", "duel-arena z" + Math.floor(Math.random() * 4));
    const side = (name, foe, shapes) => {
      const d = el("div", "duel-side" + (foe ? " foe" : "")), top = el("div", "duel-top"), num = el("span"), hp = el("div", "duel-hp"), fill = el("i"), face = el("span", "duel-face"), pips = el("span", "duel-energy");
      face.innerHTML = mascot("happy", 30, shapes);
      top.append(face, el("b", null, name), num);
      hp.append(el("b"), fill);
      for (let k = 0; k < 5; k++) pips.appendChild(el("i"));
      d.append(top, hp, pips);
      return [d, num, fill, pips];
    };
    const a = side("Player 1"), b = side("Player 2", true, FIGHTERS[i]);
    r.meNum = a[1]; r.meBar = a[2]; r.pips = a[3];
    r.foeNum = b[1]; r.foeBar = b[2]; r.pips2 = b[3];
    const pause = btn("duel-pause-btn", null, () => duelPause(r));
    pause.innerHTML = "<i></i><i></i>";
    pause.setAttribute("aria-label", "Pause");
    bars.append(a[0], pause, b[0]);
    r.meEl = el("div", "duel-cat me");
    sprMake(r.meEl, "cat");
    sprPlay(r.meEl, "enter");
    r.foeEl = el("div", "duel-cat foe in");
    sprMake(r.foeEl, i);
    r.cv = el("canvas", "duel-fx");
    r.ctx = r.cv.getContext("2d");
    r.dpr = Math.min(2, window.devicePixelRatio || 1);
    arena.append(el("i", "duel-far"), el("i", "duel-mid"), el("i", "duel-ground"), r.meEl, r.foeEl, r.cv);
    scene.append(arena, bars);
    r.mid = el("div", "vs-mid");
    const low = el("div", "vs-low");
    low.append(r.pl[0].pan, r.pl[1].pan, r.mid);
    wrap.append(scene, low);
    document.body.appendChild(wrap);
    DUEL_H = arena.clientHeight || 180;
    fxLoad();
    duelBars(r);
    // two fingers at once make no click on a phone, so the answers also listen for the touch itself
    wrap.addEventListener("pointerdown", (e) => { const o = e.target.closest && e.target.closest(".vs-pan .opt"); if (o && !o.disabled && e.pointerType === "touch") { e.preventDefault(); o.click(); } });
    const frame = (now) => {
      if (rush !== r || !wrap.isConnected) return;
      let dt = Math.min(now - r.last, 50);
      r.last = now;
      turn();
      if (!r.paused) {
        if (r.slow > 0) { r.slow -= dt; dt *= 0.3; }
        if (r.stop > 0) r.stop -= dt;
        else {
          if (r.live && !document.hidden) vsTick(r, dt);
          duelDraw(r, dt);
          sprTick(r, dt);
        }
      }
      requestAnimationFrame(frame);
    };
    r.last = performance.now();
    requestAnimationFrame(frame);
    r.mid.append(el("span", "vs-hint", "One player on each side"), btn("btn btn-primary wide big", "Start", () => {
      if (rush !== r || r.started) return;
      r.started = true;
      r.mid.innerHTML = "";
      duelCall(r, "Fight");
      setTimeout(() => { if (rush === r) { r.live = true; vsAsk(r, 0); vsAsk(r, 1); } }, reduceMotion ? 0 : 750);
    }), btn("btn wide", "Map", () => duelMap()));
  }
  // the Duel card on the Words tab: a slice of the night scene with your cat facing the next rival
  function navDuel() {
    const g = duelRec(), next = (g.duel || 0) + 1, s = duelStage(next), b = btn("nv-duel", null, () => duelMap());
    const t = el("span", "nv-text"), vs = el("span", "nv-duel-vs"), me = el("span"), foe = el("span", "foe");
    t.append(el("b", "nv-title", "Duel"), el("span", "nv-duel-sub", "Stage " + next + " · " + s.rv[0]));
    me.innerHTML = mascot("happy", 58);
    foe.innerHTML = mascot("happy", 58, FIGHTERS[s.i]);
    vs.append(me, el("i", null, "VS"), foe);
    b.append(t, vs);
    return b;
  }
  /* ---------------- words tab ---------------- */
  let wordPage = 0;
  function wordRow(w) {
    const li = el("li", "tappable");
    const m = el("div", "li-main");
    const zh = el("div", "li-zh hz", w.h); zh.lang = "zh-CN";
    m.append(el("div", "li-py", w.p), el("div", "li-en", w.e), zh);
    li.appendChild(m);
    const r = wrec(w.h);
    if (toLearn(w.h)) li.appendChild(el("span", "count learn", learnRun(w.h) + "/" + LEARN_RUNS));
    else if (wordKnown(w)) { const c = el("span", "done-badge"); c.innerHTML = ICON.check; li.appendChild(c); }
    li.appendChild(speakBtn(w.h));
    li.onclick = () => openWord(w);
    return li;
  }
  function renderWords() {
    const s = state.settings, v = vocab();
    const scope = v.filter((w) => !s.wtopic || w.t === s.wtopic);
    const known = scope.filter(wordKnown).length;
    const plan = wordPlan(s.wtopic);
    const flagged = flaggedWords().length;
    countUp($("wordsKnown"), known);
    $("wordsTotal").textContent = "of " + scope.length.toLocaleString() + " words known";
    $("wordsFill").style.width = (scope.length ? known / scope.length * 100 : 0) + "%";
    const freshLeft = scope.filter((w) => w.n >= s.wlevel && wordStatus(w) === "new").length;
    const met = scope.filter((w) => { const r = wrec(w.h); return r && r.seen; }).length;
    const toReview = plan.due.length + plan.flagged.length;
    const menu = $("wordModes");
    menu.innerHTML = "";
    // same shape as Practice: one hero (its sheet holds Continue, Learn new, Review, Mix), a strip, a footer
    menu.appendChild(navHero("Word practice", "words", [toReview ? toReview + " due" : "", freshLeft ? freshLeft.toLocaleString() + " new" : ""], () => askResume("words", () => openWordSheet({ freshLeft, met, flagged, toReview }))));
    const link = v.filter((w) => w.t === "linking"), linkKnown = link.filter(wordKnown).length;
    menu.appendChild(navStrip([
      navTile("say", "Say it", null, () => openStart("Say it", "say", () => startWords({ mode: "review", say: true }))),
      navTile("link", "Linking words", linkKnown ? linkKnown + " / " + link.length : null, () => openStart("Linking words", "link", () => startWords({ topic: "linking" })))
    ], true));
    menu.lastChild.classList.add("two");
    menu.appendChild(navDuel());
    const allKnown = v.filter(wordKnown).length;
    menu.appendChild(navCells([
      ["bookmark", "To learn", flagged, () => openStart("To learn", "learn", () => startWords({ only: flaggedWords() }))],
      ["check", "Known", allKnown, () => { s.wlist = "known"; wordPage = 0; save(); show("wordlist"); }],
      ["search", "All words", scope.length, () => show("wordlist")]
    ]));
    $("wfilterLabel").textContent = (s.wtopic ? TOPIC_NAMES[s.wtopic] : "All topics") + " · from " + ["", "Basics", "Common", "Wider", "Advanced"][s.wlevel];
    $("wfilterCount").textContent = plural(scope.length, "word");

    const chips = $("wordTopics");
    chips.innerHTML = "";
    const topics = [""].concat(Object.keys(TOPIC_NAMES).filter((t) => v.some((w) => w.t === t)));
    topics.forEach((t) => {
      const c = btn("chip" + ((s.wtopic || "") === t ? " active" : ""), t ? TOPIC_NAMES[t] : "All topics", () => {
        s.wtopic = t; wordPage = 0; save(); renderWords();
      });
      chips.appendChild(c);
    });

    const mode = s.wlist || "new";
    document.querySelectorAll("#wordSeg .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.wlist === mode));
    const q = $("wordSearch").value.trim().toLowerCase(), qp = plainPinyin(q).replace(/\s+/g, "");
    document.querySelectorAll("#wordLevel .seg-btn").forEach((b) => b.classList.toggle("active", +b.dataset.wlevel === s.wlevel));
    let list = scope.filter((w) => wordStatus(w) === mode && (mode !== "new" || w.n >= s.wlevel));
    if (q) list = (s.wtopic ? scope : v).filter((w) => w.e.toLowerCase().includes(q) || cleanPinyin(w.p).includes(qp) || w.h.includes(q));
    const ul = $("wordList");
    ul.innerHTML = "";
    if (!list.length) ul.appendChild(emptyRow(q ? "No words match." : mode === "known" ? "Words you know will collect here." : mode === "learning" ? "Words you are learning will show here." : "No new words left here."));
    wordPage = Math.min(wordPage, Math.max(0, Math.ceil(list.length / PAGE) - 1));
    list.slice(wordPage * PAGE, wordPage * PAGE + PAGE).forEach((w) => ul.appendChild(wordRow(w)));
    pager($("wordPager"), ul, wordPage, list.length, (to) => { wordPage = to; renderWords(); });
  }

  /* ---------------- dialogues: the app speaks one side, you say the other ---------------- */
  let dlg = null;
  function startDialogue(d, role) {
    dlg = { d, i: 0, role: role || "B" };
    enterRun("dialogues");
    showRunPart("dialogBox");
    const box = $("dialogBox");
    box.innerHTML = "";
    dlg.log = el("div", "dlg-log");
    dlg.bar = el("div", "actions stackable");
    box.append(el("h1", "dlg-title", d.title), el("p", "muted small", d.scene || ""), dlg.log, dlg.bar);
    dlgStep();
  }
  function bubble(line, mine) {
    const b = btn("bubble " + (mine ? "mine" : "theirs"));
    const py = el("div", "b-py"); py.appendChild(toned(line.p));
    const hz = el("div", "b-hz hz", line.h); hz.lang = "zh-CN";
    if (mine) b.appendChild(el("div", "b-kicker", "Your turn"));
    b.append(el("div", "b-en", line.e), py, hz);
    b.onclick = () => { if (!b.classList.contains("hidden-answer")) speak(line.h); };
    return b;
  }
  function dlgBar(label, fn) {
    dlg.bar.innerHTML = "";
    dlg.bar.appendChild(btn("btn btn-primary wide", label, fn));
  }
  function dlgStep() {
    if (!dlg) return;
    const lines = dlg.d.lines;
    setRunProgress(dlg.i, lines.length);
    if (dlg.i >= lines.length) return dlgDone();
    const line = lines[dlg.i];
    if (line.s !== dlg.role) {
      const b = bubble(line, false);
      dlg.log.appendChild(b);
      speak(line.h, true);
      dlg.i++;
      if (dlg.i >= lines.length || lines[dlg.i].s !== dlg.role) dlgBar(dlg.i >= lines.length ? "Finish" : "Next", dlgStep);
      else dlgStep();
      return;
    }
    const b = bubble(line, true);
    b.classList.add("hidden-answer");
    dlg.log.appendChild(b);
    dlgBar("Check", () => {
      b.classList.remove("hidden-answer");
      speak(line.h, true);
      dlg.i++;
      setRunProgress(dlg.i, lines.length);
      dlgBar(dlg.i >= lines.length ? "Finish" : "Next", dlgStep);
    });
    b.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  }
  function dlgDone() {
    const d = dlg.d, role = dlg.role;
    state.dialogs[d.id] = (state.dialogs[d.id] || 0) + 1;
    save();
    hush();
    panel({
      title: "Dialogue done", text: d.title, cheer: true,
      buttons: [
        ["Switch roles", "btn-primary", () => startDialogue(d, role === "B" ? "A" : "B")],
        ["Done", "", exitRun]
      ]
    });
  }
  function renderDialogues() {
    const ul = $("dialogueList");
    ul.innerHTML = "";
    DIALOGUE_DATA.forEach((d) => {
      const li = el("li", "tappable");
      const ic = el("span", "li-icon"); ic.innerHTML = ICON[d.category] || ICON.dialogue;
      const m = el("div", "li-main");
      m.append(el("div", "li-title", d.title));
      li.append(ic, m);
      if (state.dialogs[d.id]) { const c = el("span", "done-badge"); c.innerHTML = ICON.check; li.appendChild(c); }
      li.onclick = () => startDialogue(d);
      ul.appendChild(li);
    });
    if (!DIALOGUE_DATA.length) ul.appendChild(el("li", "blank-li", "No dialogues yet."));
  }

  /* ---------------- patterns ---------------- */
  let patternCache = null;
  // each phrase goes to the first pattern whose key words appear in its pattern note
  function patternGroups() {
    if (patternCache) return patternCache;
    const groups = PATTERN_DATA.map((pt) => ({ pt, list: [] }));
    const hit = (pt, lab) => pt.k.some((alt) => alt.split("+").every((t) => lab.includes(" " + t + " ")));
    ALL.forEach((p) => {
      if (!p.pattern) return;
      const lab = " " + p.pattern.split("=")[0].normalize("NFC").toLowerCase().replace(/[^\p{L}]+/gu, " ").trim() + " ";
      const g = groups.find((x) => hit(x.pt, lab));
      if (g) g.list.push(p);
    });
    patternCache = groups.filter((g) => g.list.length >= 3);
    patternCache.of = new Map();
    patternCache.forEach((g) => g.list.forEach((p) => patternCache.of.set(p.id, g)));
    return patternCache;
  }
  function pid(pt) { return pt.id || pt.t; }
  // the order patterns are shown and taught in: family by family, the most used pattern of each first
  function patOrdered() {
    const groups = patternGroups();
    if (groups.ordered) return groups.ordered;
    const fam = typeof PATTERN_FAMILIES !== "undefined" ? PATTERN_FAMILIES.map((f) => f.id) : [];
    const rank = (g) => { const i = fam.indexOf(g.pt.f); return i < 0 ? fam.length : i; };
    groups.ordered = groups.slice().sort((a, b) => rank(a) - rank(b) || b.list.length - a.list.length);
    return groups.ordered;
  }
  function patRec(key) { return state.pat[key]; }
  function patProg(key) {
    if (!state.pat[key]) state.pat[key] = { box: 0, due: 0, ok: 0, seen: 0, missed: 0, missAt: [], last: 0 };
    return state.pat[key];
  }
  function patStatus(key) {
    const r = patRec(key);
    if (!r || !r.seen) return "new";
    return r.ok >= 3 ? "known" : "learning";
  }
  function patIsDue(key) { const r = patRec(key); return !!(r && r.seen && r.due <= Date.now()); }
  function patGroup(key) { return patternGroups().find((g) => pid(g.pt) === key); }
  function patDue() {
    return patternGroups().filter((g) => patIsDue(pid(g.pt))).sort((a, b) => patRec(pid(a.pt)).due - patRec(pid(b.pt)).due);
  }
  function patExamples(g, n) {
    n = n || 3;
    const cmp = (a, b) => syllableCount(a.pinyin) - syllableCount(b.pinyin) || (a.level || 1) - (b.level || 1) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const good = g.list.filter((p) => segment(p).length >= 3).sort(cmp);
    const rest = g.list.filter((p) => segment(p).length < 3).sort(cmp);
    return good.concat(rest).slice(0, n);
  }
  function patNext(n) {
    n = n || 2;
    const out = [], seen = new Set();
    const add = (g) => { const k = pid(g.pt); if (!seen.has(k)) { seen.add(k); out.push(g); } };
    patDue().forEach(add);
    patOrdered().filter((g) => state.saved.t[pid(g.pt)] && patStatus(pid(g.pt)) !== "known").forEach(add);
    patOrdered().filter((g) => patStatus(pid(g.pt)) === "new").forEach(add);
    return out.slice(0, n);
  }
  // 4 questions per pattern (spot, blank, order, say); several patterns are interleaved stage by stage
  function startPatternDrill(keys, o) {
    const groups = (keys || []).map(patGroup).filter(Boolean);
    if (!groups.length) { toast("No pattern to practise yet."); return false; }
    const all = patternGroups();
    const stages = [[], [], [], []];
    for (const g of groups) {
      const usable = g.list.filter((p) => segment(p).length >= 2);
      if (usable.length < 3) { toast("Not enough phrases in this pattern yet."); return false; }
      const chosen = [];
      let left = usable.slice();
      while (chosen.length < 4) {
        if (!left.length) left = usable.filter((p) => !chosen.includes(p)).length ? usable.filter((p) => !chosen.includes(p)) : usable.slice();
        const p = weightedPick(left);
        chosen.push(p);
        left.splice(left.indexOf(p), 1);
      }
      // the one you say out loud is the shortest of the four
      const short = chosen.reduce((a, b) => (syllableCount(b.pinyin) < syllableCount(a.pinyin) ? b : a));
      chosen.splice(chosen.indexOf(short), 1);
      chosen.push(short);
      const sp = chosen[0];
      const others = all.filter((x) => x !== g && !x.list.some((q) => q.id === sp.id));
      const fam = shuffle(others.filter((x) => x.pt.f && x.pt.f === g.pt.f));
      const rest = shuffle(others.filter((x) => !fam.includes(x)));
      const dis = fam.concat(rest).slice(0, 2).map((x) => x.pt);
      if (!dis.length) { toast("Not enough patterns to build a drill."); return false; }
      stages[0].push({ type: "spot", p: sp, g, options: shuffle([g.pt].concat(dis)) });
      const bp = chosen[1];
      stages[1].push({ type: "blank", p: bp, g, pat: true });
      const op = chosen[2], plan = orderPlan(op);
      stages[2].push(plan ? { type: "order", p: op, g, plan } : { type: "blank", p: op, g, pat: true });
      stages[3].push({ type: "say", p: chosen[3], g });
    }
    const items = [].concat(...stages).slice(0, 10);
    quiz = { items, i: -1, asked: items.length, right: 0, missed: [], o: Object.assign({ pat: true, back: "patterns" }, o), pool: [], patRes: {}, keys: groups.map((g) => pid(g.pt)) };
    enterRun(quiz.o.back);
    nextQuestion();
    return true;
  }
  function spotQuiz(item, box) {
    const p = item.p, right = pid(item.g.pt);
    box.append(el("div", "quiz-kicker", "Which pattern?"), el("div", "prompt-en", p.english));
    const grid = el("div", "options pats");
    item.options.forEach((pt) => {
      const b = btn("opt");
      b.appendChild(el("b", null, pt.t));
      b.dataset.k = pid(pt);
      b.onclick = () => {
        if (grid.dataset.done) return;
        grid.dataset.done = "1";
        const ok = pid(pt) === right;
        b.classList.add(ok ? "right" : "wrong");
        [...grid.children].forEach((x) => {
          if (!ok && x.dataset.k === right) x.classList.add("right");
          x.disabled = true;
          const o = item.options.find((y) => pid(y) === x.dataset.k);
          if (o) x.appendChild(el("span", null, o.e)); // the meanings appear once you have answered
        });
        answered(item, ok);
      };
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }
  function sayQuiz(item, box) {
    const p = item.p, pt = item.g.pt;
    box.append(el("div", "quiz-kicker", "Say it with this pattern"), el("div", "prompt-en", p.english));
    const frame = el("div", "say-frame");
    frame.appendChild(formula(pt));
    const row = el("div", "row");
    const reveal = btn("btn btn-primary", "Show answer", () => {
      row.innerHTML = "";
      const ans = el("div", "say-answer");
      const py = el("div", "pinyin"); py.appendChild(toned(p.pinyin));
      const hz = el("div", "hanzi hz", p.hanzi); hz.lang = "zh-CN";
      ans.append(py, hz);
      box.insertBefore(ans, row);
      speak(p.hanzi, true);
      const done = (ok) => { row.querySelectorAll("button").forEach((b) => { b.disabled = true; }); answered(item, ok); };
      row.append(btn("btn btn-miss", "Not yet", () => done(false)), btn("btn btn-primary", "Got it", () => done(true)));
    });
    row.appendChild(reveal);
    box.append(frame, row);
  }

  /* ---------------- patterns: the screens ---------------- */
  const FAMILY_DATA = typeof PATTERN_FAMILIES !== "undefined" ? PATTERN_FAMILIES : [];
  const famOpen = {};
  let curPat = null;
  // the formula with its slots drawn as dashed boxes: "yīnwèi [reason], suǒyǐ [result]"
  function formula(pt) {
    const f = document.createDocumentFragment();
    (pt.s || pt.t).split(/(\[[^\]]+\])/).forEach((part) => {
      if (!part) return;
      if (part[0] === "[") f.appendChild(el("span", "pat-slot", part.slice(1, -1)));
      else f.appendChild(document.createTextNode(part));
    });
    return f;
  }
  function patDot(key) { return el("span", "pat-dot " + patStatus(key) + (patIsDue(key) ? " due" : "")); }
  function patStatusText(key) {
    const st = patStatus(key), r = patRec(key);
    if (st === "new") return "New";
    if (patIsDue(key)) return (st === "known" ? "Known" : "Learning") + " · due";
    if (st === "learning") return "Learning · " + r.ok + "/3";
    const days = Math.max(1, Math.round((r.due - startOfToday()) / 864e5));
    return "Known · back in " + plural(days, "day");
  }
  function patOf(p) { patternGroups(); return patternCache.of.get(p.id); }
  function patRow(g) {
    const key = pid(g.pt);
    const b = btn("pat-row", null, () => openPattern(key));
    const m = el("span", "li-main");
    m.append(el("span", "li-py", g.pt.t), el("span", "li-en", g.pt.e));
    b.append(patDot(key), m);
    if (isSaved("t", key)) { const s = el("span", "pat-mark"); s.innerHTML = ICON.bookmark; b.appendChild(s); }
    const ch = el("span", "chev"); ch.innerHTML = ICON.chevron;
    b.appendChild(ch);
    return b;
  }
  function famBox(f, list) {
    const known = list.filter((g) => patStatus(pid(g.pt)) === "known").length;
    const box = el("div", "fam" + (f.id === "mine" ? " mine" : "") + (famOpen[f.id] ? " open" : ""));
    const head = btn("fam-head", null, () => { famOpen[f.id] = !famOpen[f.id]; box.classList.toggle("open", famOpen[f.id]); head.setAttribute("aria-expanded", famOpen[f.id]); });
    head.setAttribute("aria-expanded", !!famOpen[f.id]);
    const t = el("span", "fam-text");
    t.appendChild(el("b", null, f.name));
    const ch = el("span", "chev"); ch.innerHTML = ICON.chevron;
    head.append(t, el("span", "fam-n" + (known === list.length ? " all" : ""), known + "/" + list.length), ch);
    const bar = el("div", "fam-bar"), fill = el("i");
    fill.style.width = (known / list.length * 100) + "%";
    bar.appendChild(fill);
    const rows = el("div", "fam-list"), fold = el("div", "fam-fold");
    list.forEach((g) => rows.appendChild(patRow(g)));
    fold.appendChild(rows);
    box.append(head, bar, fold);
    return box;
  }
  function renderPatterns() {
    const groups = patOrdered();
    const hero = $("patHero");
    hero.innerHTML = "";
    const box = $("patFamilies");
    box.innerHTML = "";
    if (!groups.length) { hero.hidden = true; box.appendChild(el("p", "muted", "No patterns yet.")); return; }
    hero.hidden = false;
    const next = patNext(2), due = patDue().length;
    const n = { new: 0, learning: 0, known: 0 };
    groups.forEach((g) => { n[patStatus(pid(g.pt))]++; });
    hero.appendChild(el("div", "pat-kick", due ? plural(due, "pattern") + " due" : next.length ? "Up next" : "All known"));
    next.forEach((g) => hero.appendChild(el("div", "pat-up", g.pt.t)));
    if (next.length) {
      hero.appendChild(el("div", "pat-sub", next.map((g) => g.pt.e).join(" · ")));
      hero.appendChild(btn("btn btn-primary wide", "Practise", () => startPatternDrill(next.map((g) => pid(g.pt)), { back: "patterns" })));
    }
    const c = el("div", "pat-count");
    [["known", n.known + " known"], ["learning", n.learning + " learning"], ["new", n.new + " new"]].forEach(([cls, text]) => {
      const s = el("span");
      s.append(el("span", "pat-dot " + cls), document.createTextNode(text));
      c.appendChild(s);
    });
    hero.appendChild(c);

    const fams = FAMILY_DATA.length ? FAMILY_DATA.slice() : [{ id: "all", name: "All patterns" }];
    const ids = new Set(FAMILY_DATA.map((f) => f.id));
    const sets = fams.map((f) => [f, groups.filter((g) => !FAMILY_DATA.length || g.pt.f === f.id)]);
    const stray = FAMILY_DATA.length ? groups.filter((g) => !ids.has(g.pt.f)) : [];
    if (stray.length) sets.push([{ id: "more", name: "More patterns" }, stray]);
    const mine = groups.filter((g) => isSaved("t", pid(g.pt)));
    if (mine.length) sets.unshift([{ id: "mine", name: "My patterns" }, mine]);
    const shown = sets.filter((x) => x[1].length);
    // first visit: open the first family that still has something to learn
    if (!Object.keys(famOpen).length) {
      famOpen.mine = true;
      const first = shown.find((x) => x[0].id !== "mine" && x[1].some((g) => patStatus(pid(g.pt)) !== "known")) || shown[0];
      if (first) famOpen[first[0].id] = true;
    }
    shown.forEach(([f, list]) => box.appendChild(famBox(f, list)));
  }
  function openPattern(key) { curPat = key; closeSheets(); show("pattern"); }
  // the phrase's pinyin with the words of the pattern underlined
  function patPinyin(p) {
    const lab = " " + plainPinyin((p.pattern || "").split("=")[0]).toLowerCase().replace(/[^a-zü]+/g, " ") + " ";
    const d = el("div", "pat-ex-py");
    p.pinyin.split(" ").forEach((w, i) => {
      if (i) d.appendChild(document.createTextNode(" "));
      const parts = plainPinyin(w).toLowerCase().split(/[^a-zü]+/).filter(Boolean);
      const s = el("span", parts.length && parts.every((x) => lab.includes(" " + x + " ")) ? "hit" : null, w);
      d.appendChild(s);
    });
    return d;
  }
  function patSummary(g) {
    const pt = g.pt, key = pid(pt), f = document.createDocumentFragment();
    const card = el("div", "pat-card");
    const fo = el("div", "pat-formula"); fo.appendChild(formula(pt));
    const st = el("div", "pat-status");
    st.append(patDot(key), document.createTextNode(patStatusText(key)));
    card.append(fo, el("div", "pat-mean", pt.e), st);
    f.appendChild(card);
    if (pt.h) { const n = el("div", "note tip"); n.append(el("b", "note-h", "Memory hook"), el("div", "note-line", pt.h)); f.appendChild(n); }
    if (pt.x) { const n = el("div", "note warn"); n.append(el("b", "note-h", "Watch out"), el("div", "note-line", pt.x)); f.appendChild(n); }
    return f;
  }
  function renderPattern() {
    const g = curPat && patGroup(curPat);
    if (!g) { show("patterns"); return; }
    const key = pid(g.pt), b = $("patBody");
    const slot = $("patStarSlot");
    slot.innerHTML = "";
    slot.appendChild(saveBtn("t", key));
    b.innerHTML = "";
    b.appendChild(patSummary(g));
    b.appendChild(el("h2", null, "Examples"));
    patExamples(g, 3).forEach((p) => {
      const row = el("div", "pat-ex");
      const m = el("div", "li-main");
      m.append(patPinyin(p), el("div", "li-en", p.english));
      m.onclick = () => openDetail(p);
      const sp = btn("icon-btn", null, () => speak(p.hanzi));
      sp.innerHTML = ICON.speaker;
      sp.setAttribute("aria-label", "Listen");
      row.append(m, sp);
      b.appendChild(row);
    });
    b.appendChild(btn("btn btn-primary big wide", "Practise", () => startPatternDrill([key], { back: "pattern" })));
    b.appendChild(btn("btn wide", "Flashcards · " + g.list.length.toLocaleString(), () => startCards(g.list, { back: "pattern" })));
  }
  // the short version, in a bottom sheet: from a flashcard or a phrase's details
  function openPatternSheet(key, inRun) {
    const g = patGroup(key);
    if (!g) return;
    const b = $("detailBody");
    b.innerHTML = "";
    b.appendChild(patSummary(g));
    b.appendChild(savedToggle("t", key));
    if (!inRun) b.appendChild(btn("btn btn-primary wide", "Open pattern", () => openPattern(key)));
    openSheet("detailSheet");
  }
  // a "See the pattern" link under a phrase's pattern note
  function patLink(node, p, inRun) {
    const g = p.pattern && patOf(p);
    if (!g) return;
    const a = btn("pat-link", "See the pattern", (e) => { e.stopPropagation(); openPatternSheet(pid(g.pt), inRun); });
    const ch = el("span"); ch.innerHTML = ICON.chevron;
    a.appendChild(ch.firstChild);
    node.appendChild(a);
  }

  /* ---------------- phrase and word details ---------------- */
  function savedToggle(kind, key) {
    const b = btn("btn wide save-wide");
    const paint = () => {
      const on = isSaved(kind, key);
      b.innerHTML = ICON.bookmark;
      b.appendChild(document.createTextNode(kind === "w" ? (on ? "On your To learn list · " + learnRun(key) + " of " + LEARN_RUNS : "Add to To learn") : on ? "Saved" : "Save"));
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
    };
    b.onclick = () => {
      toggleSaved(kind, key); paint();
      b.classList.remove("just"); void b.offsetWidth; b.classList.add("just");
      if (currentView === "library") renderLibrary();
      if (kind === "w" && (currentView === "words" || currentView === "wordlist")) renderWords();
    };
    paint();
    return b;
  }
  // a sentence from the sentence bank becomes one of the learner's own phrases, saved for practice
  function addToMine(p) {
    const b = btn("btn wide save-wide");
    b.innerHTML = ICON.bookmark;
    b.appendChild(document.createTextNode("Add to my phrases"));
    b.onclick = () => {
      if (byId(p.id)) return;
      state.custom.push({ id: p.id, hanzi: p.hanzi, pinyin: p.pinyin, english: p.english, category: p.category, level: p.level });
      state.saved.p[p.id] = Date.now();
      save(); reindex(); renderFilter(); buzz(8);
      b.classList.add("on");
      b.lastChild.textContent = "Added";
      toast("Added to Saved and your flashcards.");
      if (currentView === "dict") renderDict();
    };
    return b;
  }
  function openDetail(p) {
    const b = $("detailBody");
    b.innerHTML = "";
    const py = el("div", "pinyin"); py.appendChild(toned(p.pinyin));
    const hz = el("div", "hanzi hz", p.hanzi); hz.lang = "zh-CN";
    const listen = el("div", "listen");
    fillListen(listen, () => p.hanzi);
    b.append(el("div", "detail-en", p.english), py, hz, listen, p.bank ? addToMine(p) : savedToggle("p", p.id));
    if (p.tip) { const n = el("div", "note tip"); fillNote(n, "Memory tip", p.tip); b.appendChild(n); }
    if (p.pattern) { const n = el("div", "note pattern"); fillNote(n, "Pattern", p.pattern); patLink(n, p, currentView === "run"); b.appendChild(n); }
    const w = el("div", "note plainbox");
    w.append(el("b", "note-h", "Word by word"), glossRow(p));
    b.appendChild(w);
    if (state.custom.includes(p)) {
      b.appendChild(btn("btn btn-miss wide", "Delete", () => {
        if (!confirm("Delete this phrase?\n" + p.pinyin)) return;
        state.custom = state.custom.filter((x) => x.id !== p.id);
        delete state.progress[p.id];
        save(); reindex(); closeSheets(); renderFilter(); renderLibrary();
      }));
    }
    openSheet("detailSheet");
    speak(p.hanzi, true);
  }
  function openWord(w) {
    const b = $("detailBody");
    b.innerHTML = "";
    const py = el("div", "pinyin"); py.appendChild(toned(w.p));
    const hz = el("div", "hanzi hz", w.h); hz.lang = "zh-CN";
    const listen = el("div", "listen");
    fillListen(listen, () => w.h);
    if (w.dict) DICT_SEEN.set(w.h, w);
    b.append(py, hz, w.full ? senseList(w.full) : el("div", "detail-en", w.e), listen, savedToggle("w", w.h));
    if (w.full) b.insertBefore(el("div", "detail-en", w.e), py);
    const vw = !w.dict && vocab() && VMAP.get(w.h);
    if (vw) {
      b.appendChild(btn("btn wide", wordKnown(vw) ? "Learn again" : "I know this", () => { if (wordKnown(vw)) { const x = wprog(vw.h); x.known = false; x.box = 1; x.due = 0; save(); } else markKnown(vw); closeSheets(); refreshAll(); }));
    }
    const rel = relBox(w.h);
    if (rel) b.appendChild(rel);
    const uses = w.ids ? w.ids.map(byId).filter(Boolean).slice(0, 5) : wordUses(w);
    if (uses.length) {
      b.appendChild(el("h2", "panel-h", "Used in"));
      const list = el("div", "mini-list");
      uses.forEach((p) => list.appendChild(miniRow(p)));
      b.appendChild(list);
    }
    openSheet("detailSheet");
    speak(w.h, true);
  }

  /* ---------------- related words and the look-up sheet ---------------- */
  // SIMILAR and OPPOSITE (related.js) name words by their characters. A word is shown when the word list knows it,
  // or, for words of two characters or more, when the dictionary has been loaded and has it.
  let REL = null;
  function relWord(h) {
    const v = vocab() && VMAP.get(h);
    if (v) return v;
    if (h.length < 2) return null;
    if (!DICT.rows) { loadDict(DICT); return null; }
    const row = DICT.rows.find((r) => r.startsWith(h + "\t"));
    if (!row) return null;
    const x = row.split("\t");
    return { h, p: x[1], e: x[2].split("; ").slice(0, 2).join("; "), full: x[2], dict: true };
  }
  function related(h) {
    if (!REL) {
      REL = { s: new Map(), o: new Map() };
      const add = (m, a, b) => { if (a === b) return; if (!m.has(a)) m.set(a, []); if (!m.get(a).includes(b)) m.get(a).push(b); };
      (typeof SIMILAR === "undefined" ? [] : SIMILAR).forEach((g) => { const ws = g.split(" "); ws.forEach((a) => ws.forEach((b) => add(REL.s, a, b))); });
      (typeof OPPOSITE === "undefined" ? [] : OPPOSITE).forEach((g) => { const ws = g.split(" "); add(REL.o, ws[0], ws[1]); add(REL.o, ws[1], ws[0]); });
    }
    const list = (m) => (m.get(h) || []).map(relWord).filter(Boolean).slice(0, 8);
    return { s: list(REL.s), o: list(REL.o) };
  }
  // "Similar" and "Opposite" as two short lines of chips, or null when the word has neither
  function relBox(h) {
    const r = related(h);
    if (!r.s.length && !r.o.length) return null;
    const box = el("div", "rel");
    [["Similar", r.s], ["Opposite", r.o]].forEach(([name, ws]) => {
      if (!ws.length) return;
      const line = el("div", "rel-line");
      line.appendChild(el("span", "rel-h", name));
      ws.forEach((w) => {
        const b = btn("rel-chip", null, (e) => { e.stopPropagation(); openWord(w); });
        b.append(el("b", null, w.p), el("span", null, w.e.split(/[;,(]/)[0].trim()));
        line.appendChild(b);
      });
      box.appendChild(line);
    });
    return box;
  }
  // Look up a word or a phrase without leaving the card: the dictionary when it is on the device, else the word list
  function lookupWords(raw) {
    if (DICT.rows) {
      // words of the course come first: they are the everyday ones
      const hits = dictSearch(raw, "all").slice(0, 40).map(dictEntry), inCourse = (d) => (vocab() && VMAP.has(d.h) ? 0 : 1);
      return hits.map((d, i) => [inCourse(d), i, d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    }
    const q = fold(raw.trim()), qp = q.replace(/[^a-z]/g, "").replace(/v/g, "u"), out = [];
    const wb = new RegExp("(^|[^a-z])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z])");
    vocab().forEach((w, i) => {
      const p = fold(w.p).replace(/[^a-z]/g, ""), e = fold(w.e);
      const first = e.split(/[;,]/)[0].replace(/\([^)]*\)/g, "").replace(/^to /, "").trim();
      const s = w.h === raw.trim() || (qp && p === qp) || first === q ? 100 : qp.length > 1 && p.startsWith(qp) ? 55 : wb.test(e) ? 50 : q.length > 2 && e.includes(q) ? 15 : 0;
      if (s) out.push([s * 1e6 - i, w]);
    });
    return out.sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => Object.assign({}, x[1], { full: x[1].e }));
  }
  function lookupPhrases(raw) {
    const q = fold(raw.trim()), out = [];
    if (q.length < 3) return out;
    const qp = q.replace(/[^a-z]/g, "");
    for (let i = 0; i < ALL.length && out.length < 5; i++) {
      const p = ALL[i];
      if (fold(p.english).includes(q) || fold(p.pinyin).replace(/[^a-z]/g, "").includes(qp)) out.push(p);
    }
    return out;
  }
  // A full page laid over the card, with the field at the top: on a phone the keyboard covers the lower half of the
  // screen, so the page is sized to the part that stays visible and the results scroll inside it.
  let lookupLast = "";
  function closeLookup() {
    const n = $("lookup");
    if (!n || n._leaving) return;
    if (window.visualViewport) visualViewport.removeEventListener("resize", n._fit);
    n.querySelector("input").blur();
    leave(n, 200);
    setTimeout(() => n.remove(), 220);
    sfx("close");
  }
  function openLookup() {
    if ($("lookup")) return;
    const page = el("div", "lookup-page"), head = el("div", "lookup-head"), body = el("div", "lookup-body");
    page.id = "lookup";
    page.setAttribute("role", "dialog");
    page.setAttribute("aria-label", "Look up");
    const back = btn("icon-btn ghost", null, closeLookup);
    back.innerHTML = ICON.back || ICON.close;
    back.setAttribute("aria-label", "Back to my card");
    const box = el("div", "search"), inp = el("input"), info = el("p", "muted small lookup-info"), ul = el("ul", "list lookup-list"), ph = el("div", "mini-list");
    box.innerHTML = ICON.search;
    inp.type = "search"; inp.placeholder = "English or pinyin"; inp.value = lookupLast;
    inp.setAttribute("autocomplete", "off"); inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocorrect", "off"); inp.spellcheck = false;
    inp.setAttribute("aria-label", "Look up");
    inp.setAttribute("enterkeyhint", "search");
    box.appendChild(inp);
    head.append(back, box);
    body.append(info, ph, ul);
    page.append(head, body);
    let t = 0;
    const run = () => {
      const q = inp.value.trim();
      lookupLast = q;
      ul.innerHTML = ""; ph.innerHTML = "";
      body.scrollTop = 0;
      if (!q) { info.textContent = "Find any word or phrase. Your card stays where it is."; return; }
      const ws = lookupWords(q), ps = lookupPhrases(q);
      info.textContent = ws.length || ps.length ? "" : "Nothing found.";
      info.hidden = !info.textContent;
      if (ps.length) { ph.appendChild(el("h2", "panel-h", "Phrases")); ps.forEach((p) => ph.appendChild(miniRow(p))); }
      ws.forEach((d) => ul.appendChild(dictRow(d)));
    };
    inp.oninput = () => { info.hidden = false; clearTimeout(t); t = setTimeout(run, 140); };
    inp.onkeydown = (e) => { if (e.key === "Enter") inp.blur(); else if (e.key === "Escape") closeLookup(); };
    // dragging the results puts the keyboard away, as phone apps do
    body.addEventListener("touchmove", () => { if (document.activeElement === inp) inp.blur(); }, { passive: true });
    page._fit = () => { const v = window.visualViewport; if (v) { page.style.height = v.height + "px"; page.style.top = v.offsetTop + "px"; } };
    if (window.visualViewport) visualViewport.addEventListener("resize", page._fit);
    document.body.appendChild(page);
    page._fit();
    if (!DICT.rows) { loadDict(DICT); const wait = setInterval(() => { if (!page.isConnected || DICT.rows || DICT.failed) { clearInterval(wait); if (page.isConnected && DICT.rows) run(); } }, 300); }
    run();
    sfx("open");
    inp.focus();
  }

  /* ---------------- dictionary: all of CC-CEDICT, searched on the device ---------------- */
  // dict.txt: one entry per line, "characters \t pinyin \t English \t flags", most common first.
  // flags = a digit (0 rare to 8 very common), then n for a name or place, i for an idiom.
  const DICT = { file: "dict.txt", rows: null, keys: null, loading: false, failed: false };
  // sentences.txt: Tatoeba sentence pairs, "characters \t pinyin \t English \t flags", easiest and shortest first.
  // flags = level digit (1 easy, 2 everyday, 3 harder), then q for a question.
  const SENT = { file: "sentences.txt", rows: null, keys: null, loading: false, failed: false };
  const SENT_FILTERS = [["all", "All"], ["easy", "Easy"], ["short", "Short"], ["q", "Questions"]];
  let dictMode = "w";
  function bank() { return dictMode === "s" ? SENT : DICT; }
  const DICT_SEEN = new Map(); // characters -> entry opened from the dictionary, so Save knows its pinyin and meaning
  const DICT_FILTERS = [["all", "All"], ["common", "Common"], ["one", "One character"], ["idiom", "Idioms"], ["name", "Names"]];
  const DICT_BROWSE = 1000;
  let dictFilter = "all", dictPage = 0, dictTimer = 0, dictLast = null;
  // lower case, no tone marks, no apostrophes: what a search is compared against
  function fold(s) { return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, ""); }
  function loadDict(B) {
    if (B.rows || B.loading) return;
    B.loading = true;
    B.failed = false;
    fetch(B.file).then((r) => { if (!r.ok) throw new Error("not downloaded"); return r.text(); }).then((t) => {
      B.rows = t.split("\n");
      B.keys = fold(t).split("\n"); // same line numbers as rows
      B.loading = false;
      (B.wait || []).forEach((h) => { const m = dictMeaning(h); if (m && state.dict[h]) { state.dict[h][1] = m; vocabFor = -1; } });
      if (B.wait) { B.wait = null; save(); }
      if (currentView === "dict") renderDict();
    }).catch(() => {
      B.loading = false;
      B.failed = true;
      if (currentView === "dict") renderDict();
    });
  }
  function sentPass(row, f) {
    if (f === "all") return true;
    if (f === "short") return row.indexOf("\t") <= 7;
    const fl = row.slice(row.lastIndexOf("\t") + 1);
    return f === "easy" ? fl.charCodeAt(0) === 49 : fl.indexOf("q") > 0;
  }
  // Sentences: an exact English match first, then whole pinyin words, whole English words, looser matches.
  // Within one kind the easier, shorter sentence wins (lines are stored easiest first).
  function sentSearch(raw, f) {
    const rows = SENT.rows, keys = SENT.keys, n = rows.length, out = [];
    const q = fold(raw.trim()).replace(/\s+/g, " ").replace(/[.?!,]+$/, "");
    if (!q) {
      for (let i = 0; i < n && out.length < DICT_BROWSE; i++) {
        if (f === "easy" && rows[i].charCodeAt(rows[i].lastIndexOf("\t") + 1) !== 49) break;
        if (sentPass(rows[i], f)) out.push(i);
      }
      return out;
    }
    const han = /[\u3400-\u9fff]/.test(q);
    const qw = han ? "" : q.replace(/[^a-z ]/g, "").replace(/v/g, "u").trim(), qp = qw.replace(/ /g, "");
    if (!han && q.length < 2) return out;
    const wb = han ? null : new RegExp("(^|[^a-z])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z])");
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      if (f !== "all" && !sentPass(rows[i], f)) continue;
      const a = k.indexOf("\t"), b = k.indexOf("\t", a + 1), c = k.lastIndexOf("\t");
      let s = 0;
      if (han) s = k.slice(0, a).includes(q) ? 50 : 0;
      else {
        const e = k.slice(b + 1, c);
        if (e.includes(q)) s = e.replace(/[.?!]+$/, "") === q ? 100 : wb.test(e) ? 50 : 15;
        if (s < 60 && qp.length > 1) {
          const p = k.slice(a + 1, b).replace(/[^a-z ]/g, "");
          if (p.includes(qw) && (" " + p + " ").includes(" " + qw + " ")) s = 60;
          else if (!s && qp.length > 3 && p.replace(/ /g, "").includes(qp)) s = 12;
        }
      }
      if (s) out.push([s * 1e6 - i * 10, i]);
    }
    // nothing holds the whole search: look for sentences that hold every word of it
    if (!out.length && !han && q.includes(" ")) {
      const words = q.split(" ").filter((w) => w.length > 2 && !/^(the|and|are|was|you|for|does|did)$/.test(w));
      if (words.length > 1) {
        for (let i = 0; i < n; i++) {
          const k = keys[i];
          if (!k.includes(words[0]) || (f !== "all" && !sentPass(rows[i], f))) continue;
          const e = k.slice(k.indexOf("\t", k.indexOf("\t") + 1) + 1, k.lastIndexOf("\t"));
          if (words.every((w) => e.includes(w))) out.push([-i, i]);
        }
      }
    }
    out.sort((x, y) => y[0] - x[0]);
    return out.map((v) => v[1]);
  }
  function sentId(hanzi) {
    let h = 5381;
    for (let i = 0; i < hanzi.length; i++) h = ((h * 33) ^ hanzi.charCodeAt(i)) >>> 0;
    return "t" + h.toString(36);
  }
  // a rough topic for a sentence added from the bank, so the topic filter still makes sense
  const SENT_TOPICS = [
    ["food", /\b(eat|ate|food|hungry|thirsty|drink|tea|coffee|rice|noodle|meal|breakfast|lunch|dinner|cook|restaurant|delicious|fruit|meat|water)/],
    ["health", /\b(sick|ill|doctor|hospital|medicine|pain|hurt|fever|cold|headache|tired|sleep|health)/],
    ["shopping", /\b(buy|bought|price|cheap|expensive|money|pay|paid|shop|store|sell|sold|cost)/],
    ["travel", /\b(train|bus|plane|airport|station|ticket|hotel|travel|trip|taxi|car|drive|road|map|flight)/],
    ["work", /\b(work|job|office|boss|meeting|school|class|teacher|student|study|exam|homework|company)/],
    ["tech", /\b(phone|computer|internet|email|online|app|battery|password|wifi|website)/],
    ["home", /\b(home|house|room|door|window|kitchen|bed|clean|wash|table|chair|key)/],
    ["plans", /\b(tomorrow|tonight|weekend|next week|plan|will|going to|later|o'clock|when)/],
    ["feelings", /\b(happy|sad|angry|afraid|worried|love|like|hate|feel|sorry|glad|excited|bored)/]
  ];
  function sentTopic(en) {
    const e = en.toLowerCase(), hit = SENT_TOPICS.find((t) => t[1].test(e) && CATEGORIES.includes(t[0]));
    return hit ? hit[0] : CATEGORIES.includes("people") ? "people" : CATEGORIES[0];
  }
  function sentEntry(i) {
    const x = SENT.rows[i].split("\t");
    return { id: sentId(x[0]), hanzi: x[0], pinyin: x[1], english: x[2], category: sentTopic(x[2]), level: Math.min(3, +x[3].charAt(0) || 2), bank: true };
  }
  function sentRow(d) {
    const own = byId(d.id);
    const li = phraseRow(own || d, { mark: !!own });
    li.onclick = () => openDetail(byId(d.id) || d);
    return li;
  }
  function dictPass(row, f) {
    if (f === "all") return true;
    if (f === "one") return row.indexOf("\t") === 1;
    const fl = row.slice(row.lastIndexOf("\t") + 1);
    return f === "common" ? fl.charCodeAt(0) >= 52 : fl.indexOf(f === "idiom" ? "i" : "n") > 0;
  }
  // Returns line numbers, best match first. Exact pinyin or an exact first meaning come first,
  // then pinyin that starts with the search, then whole English words, then looser matches.
  // Within one kind of match the more common word wins (lines are stored most common first).
  function dictSearch(raw, f) {
    const rows = DICT.rows, keys = DICT.keys, n = rows.length, out = [];
    const q = fold(raw.trim()).replace(/\s+/g, " ");
    if (!q) {
      for (let i = 0; i < n && out.length < DICT_BROWSE; i++) {
        if (f === "common" && rows[i].charCodeAt(rows[i].lastIndexOf("\t") + 1) < 52) break;
        if (dictPass(rows[i], f)) out.push(i);
      }
      return out;
    }
    const han = /[㐀-鿿]/.test(q);
    const qp = han ? "" : q.replace(/[^a-z]/g, "").replace(/v/g, "u");
    const short = !han && q.length < 2;
    const wb = han ? null : new RegExp("(^|[^a-z])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z])");
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      if (!(k.includes(q) || (qp && qp !== q && k.includes(qp)))) continue;
      if (f !== "all" && !dictPass(rows[i], f)) continue;
      const a = k.indexOf("\t"), b = k.indexOf("\t", a + 1), c = k.lastIndexOf("\t");
      let s = 0;
      if (han) {
        const h = k.slice(0, a);
        s = h === q ? 100 : h.startsWith(q) ? 60 : h.includes(q) ? 30 : 5;
      } else {
        const p = k.slice(a + 1, b).replace(/ /g, ""), e = k.slice(b + 1, c);
        if (qp && p === qp) s = 100;
        else {
          const senses = e.split("; ");
          for (let j = 0; j < senses.length && !s; j++) {
            const x = senses[j].replace(/\([^)]*\)/g, "").replace(/^to /, "").trim();
            if (x === q || senses[j] === q) s = j ? (j < 6 ? 92 : 88) : 100;
          }
          if (!s && !short) {
            if (qp.length > 1 && p.startsWith(qp)) s = 55;
            else if (wb.test(e)) s = wb.test(senses[0]) ? 50 : 40;
            else if (e.includes(q)) s = 15;
            else if (qp.length > 2 && p.includes(qp)) s = 10;
          }
        }
      }
      // a rare word with an exact match still sinks below a common word with a near-exact one
      if (s) out.push([s * 1e6 - i * 120, i]);
    }
    out.sort((x, y) => y[0] - x[0]);
    return out.map((v) => v[1]);
  }
  function dictEntry(i) {
    const x = DICT.rows[i].split("\t"), senses = x[2].split("; ");
    let e = senses[0];
    for (let j = 1; j < senses.length && j < 3 && (e + senses[j]).length < 64; j++) e += "; " + senses[j];
    return { h: x[0], p: x[1], e, full: x[2], dict: true };
  }
  function senseList(full) {
    const senses = full.split("; ");
    if (senses.length < 2) return el("div", "dict-one");
    const ol = el("ol", "dict-senses");
    senses.forEach((t) => ol.appendChild(el("li", null, t)));
    return ol;
  }
  function dictRow(d) {
    const li = el("li", "tappable");
    const m = el("div", "li-main");
    const zh = el("div", "li-zh hz", d.h); zh.lang = "zh-CN";
    m.append(el("div", "li-py", d.p), el("div", "li-en dict-en", d.full), zh);
    li.appendChild(m);
    rowBadges(li, isSaved("w", d.h), false, 0);
    li.appendChild(speakBtn(d.h));
    li.onclick = () => {
      // a word already in the course opens with its practice buttons, plus the full dictionary meaning
      const vw = vocab() && VMAP.get(d.h);
      openWord(vw && cleanPinyin(vw.p) === cleanPinyin(d.p) ? Object.assign({}, vw, { full: d.full }) : d);
    };
    return li;
  }
  function renderDict() {
    const chips = $("dictChips");
    chips.innerHTML = "";
    const B = bank(), sent = dictMode === "s";
    document.querySelectorAll("#dictSeg .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.dict === dictMode));
    $("dictCredit").textContent = sent
      ? "Sentences: Tatoeba (tatoeba.org), licence CC BY 2.0 FR. Pinyin made by computer."
      : "Dictionary data: CC-CEDICT, published by MDBG, licence CC BY-SA 4.0.";
    (sent ? SENT_FILTERS : DICT_FILTERS).forEach(([id, label]) => chips.appendChild(btn("chip" + (dictFilter === id ? " active" : ""), label, () => {
      dictFilter = id; dictPage = 0; renderDict(); swapIn($("dictList"));
    })));
    const ul = $("dictList"), info = $("dictInfo");
    ul.innerHTML = "";
    if (!B.rows) {
      loadDict(B);
      info.textContent = B.failed
        ? "Not downloaded yet (" + (sent ? 3 : 4) + " MB). Go online once, then it works offline."
        : "Loading…";
      $("dictPager").hidden = true;
      return;
    }
    const q = $("dictSearch").value.trim();
    if (!dictLast || dictLast.q !== q || dictLast.f !== dictFilter || dictLast.m !== dictMode) {
      dictLast = { q, f: dictFilter, m: dictMode, hits: sent ? sentSearch(q, dictFilter) : dictSearch(q, dictFilter) };
    }
    const hits = dictLast.hits;
    info.textContent = q ? matches(hits.length) : B.rows.length.toLocaleString() + (sent ? " sentences" : " entries");
    if (!hits.length) ul.appendChild(emptyRow(dictFilter === "all" ? "Nothing found." : "Nothing found. Try All."));
    dictPage = Math.min(dictPage, Math.max(0, Math.ceil(hits.length / PAGE) - 1));
    hits.slice(dictPage * PAGE, dictPage * PAGE + PAGE).forEach((i) => ul.appendChild(sent ? sentRow(sentEntry(i)) : dictRow(dictEntry(i))));
    pager($("dictPager"), ul, dictPage, hits.length, (to) => { dictPage = to; renderDict(); });
  }

  /* ---------------- library: what you have learned, and everything else ---------------- */
  let libPage = 0;
  function speakBtn(text) {
    const s = btn("icon-btn", null, (e) => { e.stopPropagation(); speak(text); });
    s.innerHTML = ICON.speaker;
    s.setAttribute("aria-label", "Play audio");
    return s;
  }
  function phraseRow(p, opts) {
    opts = opts || {};
    const li = el("li", "tappable");
    const m = el("div", "li-main");
    const zh = el("div", "li-zh hz", p.hanzi); zh.lang = "zh-CN";
    m.append(el("div", "li-py", p.pinyin), el("div", "li-en", p.english), zh);
    li.appendChild(m);
    if (opts.note) m.appendChild(el("div", "li-note", opts.note));
    rowBadges(li, isSaved("p", p.id), opts.mark && isLearned(p), opts.count);
    li.appendChild(speakBtn(p.hanzi));
    li.onclick = () => openDetail(p);
    return li;
  }
  function rowBadges(li, saved, done, count) {
    if (count) li.appendChild(el("span", "count", "×" + count));
    if (saved) { const c = el("span", "saved-badge"); c.innerHTML = ICON.bookmark; c.title = "Saved"; li.appendChild(c); }
    if (done) { const c = el("span", "done-badge"); c.innerHTML = ICON.check; c.title = "Learned"; li.appendChild(c); }
  }
  function libWordRow(w, opts) {
    opts = opts || {};
    const li = el("li", "tappable");
    const m = el("div", "li-main");
    const zh = el("div", "li-zh hz", w.h); zh.lang = "zh-CN";
    m.append(el("div", "li-py", w.p), el("div", "li-en", w.e), zh);
    if (opts.note) m.appendChild(el("div", "li-note", opts.note));
    li.appendChild(m);
    rowBadges(li, isSaved("w", w.h), false, opts.count);
    li.appendChild(speakBtn(w.h));
    li.onclick = () => openWord(w);
    return li;
  }
  function emptyRow(text) {
    const li = el("li", "blank-li");
    li.innerHTML = mascot("happy", 88); mkMount(li.firstElementChild, "enter");
    li.appendChild(el("div", null, text));
    return li;
  }
  function renderLibrary() {
    const mode = state.settings.lib;
    document.querySelectorAll("#libSeg .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.lib === mode));
    const q = plainPinyin($("libSearch").value.trim());
    const ul = $("libList");
    ul.innerHTML = "";
    const hit = (p) => !q || p.english.toLowerCase().includes(q) || plainPinyin(p.pinyin).includes(q) || p.hanzi.includes(q);
    let total = 0, info = "", rows = [];
    if (mode === "words") {
      const words = learnedWords().filter((w) => !q || w.e.toLowerCase().includes(q) || plainPinyin(w.p).includes(q) || w.h.includes(q));
      total = words.length;
      rows = words.map((w) => () => libWordRow(w));
      info = q ? matches(total) : total ? plural(total, "word") : "";
      if (!total) ul.appendChild(emptyRow(q ? "Nothing found." : "Words from learned cards show here."));
    } else if (mode === "saved") {
      const ps = savedPhrases().filter(hit);
      const ws = flaggedWords().filter((w) => !q || w.e.toLowerCase().includes(q) || plainPinyin(w.p).includes(q) || w.h.includes(q));
      total = ps.length + ws.length;
      rows = ps.map((p) => () => phraseRow(p, { mark: true })).concat(ws.map((w) => () => libWordRow(w)));
      info = q ? matches(total) : [ps.length ? plural(ps.length, "phrase") : "", ws.length ? plural(ws.length, "word") : ""].filter(Boolean).join(" · ");
      if (!total) ul.appendChild(emptyRow(q ? "Nothing found." : "Saved phrases and your To learn words show here."));
    } else {
      const list = (mode === "mine" ? learned() : ALL).filter(hit);
      total = list.length;
      rows = list.map((p) => () => phraseRow(p, { mark: mode === "all" }));
      if (q) info = matches(total);
      else info = total ? plural(total, "phrase") : "";
      if (!total) ul.appendChild(emptyRow(q ? "Nothing found." : "Cards you get right show here."));
    }
    $("libInfo").textContent = info;
    $("libInfo").hidden = !info;
    libPage = Math.min(libPage, Math.max(0, Math.ceil(rows.length / PAGE) - 1));
    const first = ul.firstChild; // an empty-state row, when there is one, stays last
    rows.slice(libPage * PAGE, libPage * PAGE + PAGE).forEach((make) => ul.insertBefore(make(), first));
    pager($("libPager"), ul, libPage, rows.length, (to) => { libPage = to; renderLibrary(); });
  }

  /* ---------------- trouble phrases ---------------- */
  function ago(t) {
    if (!t) return "";
    const days = Math.round((startOfToday() - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
    return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 14 ? days + " days ago" : Math.round(days / 7) + " weeks ago";
  }
  const MODE_NAMES = { cards: "Flashcards", learn: "Learn new", review: "Review", quiz: "Quiz", climb: "Climb", words: "Words", rush: "Duel", patterns: "Patterns", choice: "Which one?" };
  function dayTitle(t) {
    const a = ago(t);
    if (a === "today" || a === "yesterday") return a[0].toUpperCase() + a.slice(1);
    return new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  }
  // a missed key from the log: a phrase id, or "w:" and a word's characters
  function keyRow(k) {
    if (k.indexOf("w:") === 0) {
      const w = vocab() && VMAP.get(k.slice(2));
      if (!w) return null;
      const b = btn("mini");
      b.append(el("span", "mini-py", w.p), el("span", "mini-en", w.e));
      b.onclick = () => openWord(w);
      return b;
    }
    if (k.indexOf("t:") === 0) {
      const g = patGroup(k.slice(2));
      if (!g) return null;
      const b = btn("mini");
      b.append(el("span", "mini-py", g.pt.t), el("span", "mini-en", "Pattern · " + g.pt.e));
      b.onclick = () => openPattern(k.slice(2));
      return b;
    }
    const p = byId(k);
    return p ? miniRow(p) : null;
  }
  // one compact row: pinyin (at most two lines), English on one line, a quiet miss count and a speaker.
  // The row opens the normal detail sheet, where the characters, notes and other actions are.
  function troubleRow(py, en, missed, say, open) {
    const li = el("li", "tappable trow");
    const m = el("div", "li-main");
    m.append(el("div", "li-py", py), el("div", "li-en", en));
    const sp = speakBtn(say);
    sp.classList.add("ghost");
    li.append(m, el("span", "tcount", missed + "×"), sp);
    li.onclick = open;
    return li;
  }
  let troubleKind = "p";
  function renderTrouble() {
    const ol = $("troubleList");
    ol.innerHTML = "";
    const ps = trouble(), ws = troubleWords();
    // the switch shows only when both kinds have misses; otherwise the one that has them is shown
    if (!ps.length && ws.length) troubleKind = "w";
    else if (ps.length && !ws.length) troubleKind = "p";
    const seg = $("troubleSeg");
    seg.hidden = !(ps.length && ws.length);
    seg.querySelectorAll(".seg-btn").forEach((b) => {
      const k = b.dataset.tk;
      b.classList.toggle("active", k === troubleKind);
      b.textContent = (k === "p" ? "Phrases " : "Words ") + (k === "p" ? ps.length : ws.length);
    });
    const words = troubleKind === "w", n = words ? ws.length : ps.length;
    $("btnDrill").hidden = !n;
    $("btnDrill").textContent = words ? "Practise words" : "Practise phrases";
    $("btnCopy").hidden = !ps.length && !ws.length;
    if (!n) ol.appendChild(emptyRow("Nothing missed yet."));
    (words ? ws : ps).slice(0, 20).forEach((x) => {
      ol.appendChild(words
        ? troubleRow(x.p, x.e, wrec(x.h).missed, x.h, () => openWord(x))
        : troubleRow(x.pinyin, x.english, state.progress[x.id].missed, x.hanzi, () => openDetail(x)));
    });

    const hist = $("historyList");
    hist.innerHTML = "";
    const log = state.log.slice(-30).reverse();
    if (!log.length) { hist.appendChild(el("p", "muted small", "No sessions yet.")); return; }
    let day = "";
    log.forEach((e) => {
      const d = dayKey(new Date(e.t));
      if (d !== day) { day = d; hist.appendChild(el("div", "hist-day", dayTitle(e.t))); }
      const box = el(e.x.length ? "details" : "div", "hist");
      const head = el(e.x.length ? "summary" : "div", "hist-row");
      head.append(
        el("span", "hist-name", MODE_NAMES[e.m] || e.m),
        el("span", "hist-score", e.r + "/" + e.n),
        el("span", e.x.length ? "count" : "hist-ok", e.x.length ? e.x.length + " missed" : "no misses")
      );
      box.appendChild(head);
      if (e.x.length) {
        const list = el("div", "mini-list");
        e.x.forEach((k) => { const r = keyRow(k); if (r) list.appendChild(r); });
        box.appendChild(list);
      }
      hist.appendChild(box);
    });
  }
  function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    if (!ok) throw new Error("copy failed");
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    return new Promise((res) => res(legacyCopy(text)));
  }
  function troubleText() {
    const ps = trouble().slice(0, 20), ws = troubleWords().slice(0, 20);
    if (!ps.length && !ws.length) return "";
    const out = [];
    if (ps.length) out.push("Mandarin phrases I struggle with:\n" + ps.map((p, i) =>
      (i + 1) + ". " + p.pinyin + " (" + p.hanzi + ") = " + p.english + " [missed " + state.progress[p.id].missed + "x]").join("\n"));
    if (ws.length) out.push("Words I struggle with:\n" + ws.map((w, i) =>
      (i + 1) + ". " + w.p + " (" + w.h + ") = " + w.e + " [missed " + wrec(w.h).missed + "x]").join("\n"));
    return out.join("\n\n");
  }

  /* ---------------- daily goal + streak ---------------- */
  let lastActive = 0;
  let unsavedTicks = 0;
  function todaySeconds() { return state.daily[dayKey()] || 0; }
  function goalMet() { return state.metDays.includes(dayKey()); }
  function minutesLeft() { return Math.max(1, Math.ceil((state.settings.goal * 60 - todaySeconds()) / 60)); }
  function tick() {
    if (document.visibilityState !== "visible" || Date.now() - lastActive > IDLE_MS) return;
    const k = dayKey();
    state.daily[k] = (state.daily[k] || 0) + 1;
    if (state.daily[k] >= state.settings.goal * 60 && !state.metDays.includes(k)) {
      state.metDays.push(k);
      save();
      rate("v", "goal", true, { pts: 15, quiet: true });
      celebrate("Goal reached", "Streak: " + plural(streak(), "day") + " \u00b7 +15 rating");
    }
    if (++unsavedTicks >= 10) { unsavedTicks = 0; save(); }
    if (state.daily[k] % 5 === 0) renderGoal();
  }
  function streak() {
    const met = new Set(state.metDays);
    const d = new Date(); d.setHours(12, 0, 0, 0);
    if (!met.has(dayKey(d))) d.setDate(d.getDate() - 1);
    let n = 0;
    while (met.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function renderGoal() {
    const goal = state.settings.goal, secs = todaySeconds();
    const mins = Math.floor(secs / 60), met = goalMet();
    $("goalMinutes").textContent = mins;
    $("goalOf").textContent = met ? "min" : "/ " + goal + " min"; // past the goal the target drops away
    $("goalCheck").hidden = !met;
    $("goalCheck").innerHTML = ICON.check;
    $("goalFill").style.width = Math.min(1, secs / (goal * 60)) * 100 + "%";
    $("streakStat").classList.toggle("lit", met);
    $("streakCount").textContent = streak();
    document.querySelectorAll("#goalSeg .seg-btn").forEach((b) => b.classList.toggle("active", +b.dataset.goal === goal));
  }

  /* ---------------- level: one number for how far you have come ---------------- */
  // A point for every phrase learned and every word got right at least once, three for a pattern drilled
  // clean. Points only go up (state.top keeps the highest total), so a level is never lost.
  // Level L starts at 10 x L x (L - 1) points: 20, 60, 120, 200 ... about 30 levels for the whole course.
  function levelAt(pts) {
    const lvl = Math.max(1, Math.floor((1 + Math.sqrt(1 + 0.4 * pts)) / 2));
    const from = 10 * lvl * (lvl - 1), to = 10 * (lvl + 1) * lvl;
    return { lvl, pts, from, to, pct: (pts - from) / (to - from) * 100, left: to - pts };
  }
  function levelParts() {
    return {
      p: learned().length,
      w: Object.keys(state.words).filter((h) => { const r = state.words[h]; return r && (r.got > 0 || r.known); }).length,
      t: Object.keys(state.pat).filter((k) => state.pat[k] && state.pat[k].ok > 0).length
    };
  }
  function levelInfo() {
    const x = levelParts(), now = x.p + x.w + 3 * x.t;
    if (now > (state.top || 0)) state.top = now;
    return Object.assign(levelAt(state.top || 0), { parts: x });
  }
  /* ---------------- rank: a rating that every answer moves ---------------- */
  // One number, the rating. Eight ranks named after the Duel rivals, three steps each (Tortoise I ... Dragon III).
  // Step k is 100 + 25k wide, so the last one starts at 8,625. What moves it:
  // - Checked answers (quiz, Which one?, Climb, typed words, Duel questions) work like a chess rating: the item has
  //   a difficulty, a right answer on something above you pays more, a miss on something below you costs more.
  //   A miss never takes you below the start of your step.
  // - Flashcards and anything else you mark yourself cannot be checked, so they pay a little, only when the card
  //   was new or due, and a miss costs nothing: there is nothing to gain by tapping Got it dishonestly, and the
  //   same phrase pays again, and more, when a quiz confirms it.
  // - To enter a new animal you pass a short checked test on phrases you marked learned (the rank test). Rating
  //   earned while a test is waiting is kept and counts as soon as you pass.
  // - Each item pays once a day per kind, so repeating the same round does nothing.
  // - Three quests a day (+10 each, +15 for all three) and +15 for the daily goal.
  const RANKS = RIVALS.map((x) => x[1]), STEPS = ["I", "II", "III"];
  const PH_D = [0, 500, 2200, 4800], WD_D = [0, 300, 1400, 3000, 4800, 6500]; // difficulty of a phrase level and a word tier, as a rating
  const QUESTS = [["cards", "Mark 12 flashcards", 12], ["words", "Get 8 words right", 8], ["quiz", "Get 8 quiz answers right", 8], ["duel", "Win a Duel", 1], ["review", "Review 5 due cards", 5]];
  function rkStart(k) { return 100 * k + 12.5 * k * (k - 1); }
  function rk() {
    if (!state.rk) { // first time: the old level points carry over, and nobody is asked to re-sit a test
      const r = levelInfo().pts * 3;
      state.rk = { r, g: rankAt(r).w, d: "", seen: {}, q: {}, qd: [] };
    }
    const x = state.rk, d = dayKey();
    if (x.d !== d) { x.d = d; x.seen = {}; x.q = {}; x.qd = []; }
    return x;
  }
  function rankAt(r) {
    let k = 0;
    while (k < 23 && r >= rkStart(k + 1)) k++;
    const from = rkStart(k), to = rkStart(k + 1), w = Math.floor(k / 3);
    return { k, w, r, from, to, name: RANKS[w] + " " + STEPS[k % 3], next: k < 23 ? RANKS[Math.floor((k + 1) / 3)] + " " + STEPS[(k + 1) % 3] : "",
      pct: Math.max(0, Math.min(100, (r - from) / (to - from) * 100)), left: Math.max(0, Math.ceil(to - r)), max: k === 23 && r >= to };
  }
  // the rating a rank test holds you at: the start of the next animal
  function rkCap() { const x = rk(); return x.g >= 7 ? Infinity : rkStart(3 * (x.g + 1)); }
  function rankInfo() {
    const x = rk(), cap = rkCap(), ready = x.r >= cap;
    const a = rankAt(ready ? cap - 1 : x.r);
    if (ready) { a.pct = 100; a.left = 0; }
    a.r = x.r; a.ready = ready;
    return a;
  }
  // kind "v" = checked, "c" = self-marked. o.d = the item's difficulty, or o.pts = a fixed amount.
  function rate(kind, key, ok, o) {
    if (rush && rush.vs) return 0;
    const x = rk(), id = kind + key;
    if (x.seen[id]) return 0;
    x.seen[id] = 1;
    let n = 0;
    if (o.pts != null) n = ok ? o.pts : 0;
    else {
      const e = 1 / (1 + Math.pow(10, (o.d - x.r) / 3000)); // the chance you were expected to get it right
      n = ok ? Math.max(1, Math.round(10 * (1 - e))) : -Math.round(6 * e);
    }
    if (n < 0) n = -Math.min(-n, Math.max(0, x.r - rankAt(Math.min(x.r, rkCap() - 1)).from));
    if (!n) return 0;
    x.r += n;
    save();
    if (!o.quiet) rkPop((n > 0 ? "+" : "\u2212") + Math.abs(n), n < 0);
    return n;
  }
  // a small number that floats up beside the session bar
  function rkPop(text, bad) {
    if (reduceMotion || !document.body.classList.contains("in-run") || document.body.classList.contains("arcade")) return;
    const host = $("runCount").parentNode, n = el("span", "rk-pop" + (bad ? " bad" : ""), text);
    host.appendChild(n);
    setTimeout(() => n.remove(), 1000);
  }
  // today's three quests, the same three all day
  function questList() {
    const x = rk(), d = x.d.split("-").map(Number), seed = d[0] * 372 + d[1] * 31 + d[2];
    const skip = [seed % 5, (seed * 7 + 3) % 5];
    if (skip[0] === skip[1]) skip[1] = (skip[1] + 1) % 5;
    return QUESTS.filter((q, i) => !skip.includes(i)).map(([id, text, need]) => ({ id, text, need, have: Math.min(need, x.q[id] || 0), done: x.qd.includes(id) }));
  }
  function quest(id, n, quiet) {
    if (rush && rush.vs) return;
    const x = rk();
    x.q[id] = (x.q[id] || 0) + (n || 1);
    const q = questList().find((y) => y.id === id);
    if (!q || q.done || x.q[id] < q.need) return;
    x.qd.push(id);
    x.r += 10;
    const all = questList().every((y) => y.done);
    if (all) x.r += 15;
    save();
    if (!quiet) setTimeout(() => rkPop(all ? "All quests +25" : "Quest +10"), 500);
  }
  // the test at the door of a new animal: ten checked questions on phrases you marked learned
  function startRankTest(back) {
    const lv = rankInfo();
    if (!lv.ready) return;
    const pool = learned().filter((p) => segment(p).length >= 2);
    if (pool.length < 8) { rk().g++; save(); show("today"); return; } // nothing to test on yet
    hideSheet();
    closeSheets();
    startQuiz(pool, { n: 11, exact: true, gate: lv.w + 1, back: back || "today" });
  }
  function finishRankTest(q, score) {
    const need = Math.ceil(q.asked * 0.8), pass = q.right >= need, name = RANKS[q.o.gate];
    if (pass) { rk().g = Math.max(rk().g, q.o.gate); save(); }
    const sections = [];
    if (q.missed.length) {
      const list = el("div", "mini-list");
      q.missed.forEach((p) => list.appendChild(miniRow(p)));
      sections.push(["Missed", list]);
    }
    panel({
      title: pass ? "You are a " + name + " now" : "Not this time",
      text: pass ? "" : "You need " + need + " of " + q.asked + ". Nothing is lost, and you can try again whenever you like.",
      mood: pass ? "cheer" : "happy",
      gate: true,
      tiles: [["Score", score, "gold"], ["To pass", need + "/" + q.asked, "blue"], ["Rating", rk().r.toLocaleString("en"), "green"]],
      sections, cheer: pass, perfect: pass && q.right === q.asked,
      buttons: pass ? [["Done", "btn-primary", exitRun]] : [["Try again", "btn-primary", () => startRankTest(q.o.back)], ["Done", "", exitRun]]
    });
    if (pass) setTimeout(() => { confetti(); sfx("goal"); }, 500);
  }
  function openRank() {
    const lv = rankInfo(), b = $("detailBody");
    b.innerHTML = "";
    const head = el("div", "rk-head"), em = el("span", "rk-em"), tx = el("div");
    em.innerHTML = mascot("happy", 64, FIGHTERS[lv.w]);
    tx.append(el("h1", "sheet-h", lv.name), el("b", "rk-num", lv.r.toLocaleString("en")));
    head.append(em, tx);
    const bar = el("div", "progress"), fill = el("div");
    fill.style.width = lv.pct + "%";
    bar.appendChild(fill);
    b.append(head, bar, el("p", "muted small", lv.ready ? "You have the rating. Pass the test to become a " + RANKS[lv.w + 1] + "." : lv.max ? "The top of the ladder." : lv.left + " more for " + lv.next));
    if (lv.ready) b.appendChild(btn("btn btn-primary wide", "Take the " + RANKS[lv.w + 1] + " test", () => startRankTest("today")));
    b.appendChild(el("h2", "rk-h", "Today's quests"));
    questList().forEach((q) => {
      const row = el("div", "rk-quest" + (q.done ? " done" : "")), pb = el("div", "progress thin"), pf = el("div");
      pf.style.width = q.have / q.need * 100 + "%";
      pb.appendChild(pf);
      const end = el("span");
      if (q.done) end.innerHTML = ICON.check; else end.textContent = q.need > 1 ? q.have + "/" + q.need : "+10";
      row.append(el("b", null, q.text), pb, end);
      b.appendChild(row);
    });
    b.appendChild(el("h2", "rk-h", "The ladder"));
    const lad = el("div", "rk-ladder");
    RANKS.forEach((name, w) => {
      const c = el("div", "rk-cell" + (w < lv.w ? " past" : w === lv.w ? " now" : " far")), pic = el("span");
      pic.innerHTML = mascot("happy", 40, FIGHTERS[w]);
      c.append(pic, el("b", null, name), el("span", null, rkStart(3 * w).toLocaleString("en")));
      lad.appendChild(c);
    });
    b.appendChild(lad);
    b.appendChild(el("h2", "rk-h", "How it moves"));
    ["Quizzes, typed words, Climb and Duel are checked. Hard ones pay more, and a miss costs a little.",
      "Flashcards pay when a card is new or due. Again never costs anything, so mark them honestly.",
      "A new animal starts with a short test on phrases you have learned."].forEach((t) => b.appendChild(el("p", "muted small rk-how", t)));
    const v = vocab(), parts = levelParts();
    [["Phrases", parts.p, ALL.length], ["Words", parts.w, v.length], ["Patterns", parts.t, patOrdered().length]].forEach(([name, n, of]) => {
      const row = el("div", "lv-row"), pb = el("div", "progress thin"), pf = el("div");
      pf.style.width = (of ? n / of * 100 : 0) + "%";
      pb.appendChild(pf);
      row.append(el("b", null, name), pb, el("span", null, n.toLocaleString() + " / " + of.toLocaleString()));
      b.appendChild(row);
    });
    openSheet("detailSheet");
  }

  /* ---------------- today ---------------- */
  function levelBars(box, list) {
    box.innerHTML = "";
    [1, 2, 3].forEach((lv) => {
      const of = list.filter((p) => (p.level || 1) === lv);
      if (!of.length) return;
      const got = of.filter(isLearned).length;
      const row = el("div", "level");
      const bar = el("div", "progress thin");
      const fill = el("div"); fill.style.width = (got / of.length) * 100 + "%";
      bar.appendChild(fill);
      row.append(el("span", "level-name", LEVELS[lv]), bar, el("span", "level-n", got + "/" + of.length));
      box.appendChild(row);
    });
  }
  // what you missed in the last three days, phrases and words together
  function recentMisses() {
    const since = Date.now() - 3 * 864e5;
    return trouble().filter((p) => lastMiss(state.progress[p.id]) > since).length +
      troubleWords().filter((w) => lastMiss(wrec(w.h)) > since).length;
  }
  function renderToday() {
    const fill = $("goalFill"); // the bar fills from empty each time you come back
    fill.style.transition = "none"; fill.style.width = "0";
    void fill.getBoundingClientRect();
    fill.style.transition = "";
    renderGoal();
    const hour = new Date().getHours();
    $("greet").textContent = hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const met = goalMet(), started = todaySeconds() >= 30;
    const known = learned();
    $("heroMascot").innerHTML = mascot(met ? "cheer" : "happy", 112); mkToday($("heroMascot").firstElementChild, met);
    // say exactly what Start will open
    const plan = planCards(ALL, "mix"), fresh = plan.filter(isNew).length, review = plan.length - fresh;
    const lightToday = state.light.includes(dayKey());
    $("goalNote").textContent = lightToday ? "Light day done" : met ? "Goal reached" : known.length ? "Up next" : "Start here";
    const lb = $("btnLight"), left = lightLeft();
    lb.hidden = met || lightToday || !left || !known.length;
    lb.textContent = "Light day · " + LIGHT_SIZE + " cards";
    $("heroTitle").textContent = [review ? review + " to review" : "", fresh ? plural(fresh, "new phrase") : ""].filter(Boolean).join(" · ") || "All caught up";
    $("btnStart").textContent = met ? "Practise more" : started ? "Continue" : "Start";

    const lv = rankInfo(), qs = questList();
    $("lvTitle").textContent = lv.name;
    $("lvNum").innerHTML = mascot("happy", 44, FIGHTERS[lv.w]);
    $("lvRate").textContent = lv.r.toLocaleString("en");
    $("lvLeft").textContent = (lv.ready ? RANKS[lv.w + 1] + " test ready" : lv.max ? "Top rank" : lv.left + " to " + lv.next) + " \u00b7 Quests " + qs.filter((x) => x.done).length + "/" + qs.length;
    $("lvFill").style.width = lv.pct + "%";

    renderWeek();
    // one nudge at most: recent misses first, then saved phrases
    const nudge = $("nudge"), missed = recentMisses(), saved = savedPhrases();
    const pdue = patDue();
    const back = resumable();
    const tl = flaggedWords();
    nudge.hidden = !missed && !saved.length && !pdue.length && !back && !tl.length;
    if (back) fillNudge(nudge, "repeat", "Continue", (back.r.k === "cards" ? "Flashcards · " : "Words · ") + back.left + " left", resumeRun);
    else if (missed) fillNudge(nudge, "trouble", missed + " missed lately", "", () => show("trouble"));
    else if (pdue.length) fillNudge(nudge, "pattern", plural(pdue.length, "pattern") + " due", "", () => startPatternDrill(pdue.slice(0, 2).map((g) => pid(g.pt)), { back: "today" }));
    else if (tl.length) fillNudge(nudge, "words", plural(tl.length, "word") + " to learn", "", () => startWords({ only: tl, back: "today" }));
    else if (saved.length) fillNudge(nudge, "bookmark", plural(saved.length, "saved phrase"), "", () => startCards(savedPhrases(), { back: "today" }));
  }
  function fillNudge(b, icon, title, sub, fn) {
    b.innerHTML = "";
    const ic = el("span", "mode-icon"); ic.innerHTML = ICON[icon];
    const t = el("span", "mode-text");
    t.append(el("b", null, title), el("span", null, sub));
    const ch = el("span", "chev"); ch.innerHTML = ICON.chevron;
    b.append(ic, t, ch);
    b.onclick = fn;
  }
  // this week, Monday to Sunday: filled = goal met, tinted = some practice
  function renderWeek() {
    const box = $("weekStrip");
    box.innerHTML = "";
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const met = new Set(state.metDays), todayKey = dayKey(today);
    for (let i = 0; i < 7; i++) {
      const d = new Date(today); d.setDate(today.getDate() - ((today.getDay() + 6) % 7) + i);
      const k = dayKey(d);
      const cell = el("span", "wk" + (k === todayKey ? " today" : ""));
      const dot = el("span", "wk-dot" + (d > today ? " future" : met.has(k) ? " met" + (state.light.includes(k) ? " light" : "") : state.daily[k] > 0 ? " some" : ""));
      if (met.has(k)) dot.innerHTML = ICON.check;
      cell.append(el("span", "wk-l", "MTWTFSS"[i]), dot);
      box.appendChild(cell);
    }
  }
  function renderCalendar() {
    const box = $("calendar");
    box.innerHTML = "";
    "MTWTFSS".split("").forEach((d) => box.appendChild(el("span", "cal-h", d)));
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() + 6) % 7) - 21); // Monday, three weeks back
    const met = new Set(state.metDays), todayKey = dayKey(today);
    for (let i = 0; i < 28; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const k = dayKey(d);
      const c = el("span", "cal-d", String(d.getDate()));
      if (d > today) c.classList.add("future");
      else if (met.has(k)) { c.classList.add("met"); if (state.light.includes(k)) c.classList.add("light"); }
      else if (state.daily[k] > 0) c.classList.add("some");
      if (k === todayKey) c.classList.add("today");
      box.appendChild(c);
    }
  }

  // small scenes for the Practice and Words menus, one per activity, in the same filled two-tone family as ICON.
  // Classes: k = green, t = green tint, m = soft green, p = paper, e = dark green line, w = paper line, x = dashed slot.
  const ART = {
    cards: '<g transform="rotate(-20 30 60)"><rect class="t" x="16" y="7" width="28" height="40" rx="6"/></g>' +
      '<g transform="rotate(17 34 60)"><rect class="k" x="20" y="7" width="28" height="40" rx="6"/></g>' +
      '<rect class="p" x="18" y="12" width="28" height="40" rx="6"/><rect class="k" x="24" y="21" width="16" height="5.5" rx="2.75"/>' +
      '<rect class="m" x="24" y="31" width="11" height="4" rx="2"/><rect class="m" x="24" y="39" width="14" height="4" rx="2"/>',
    quiz: '<rect class="p" x="10" y="6" width="44" height="52" rx="9"/>' +
      '<circle class="t" cx="20.5" cy="19" r="4.5"/><rect class="t" x="29" y="16.5" width="17" height="5" rx="2.5"/>' +
      '<circle class="k" cx="20.5" cy="32" r="6"/><path class="w" d="M17.6 32.2l2 2 3.8-4"/><rect class="k" x="29" y="29.5" width="17" height="5" rx="2.5"/>' +
      '<circle class="t" cx="20.5" cy="45" r="4.5"/><rect class="t" x="29" y="42.5" width="12" height="5" rx="2.5"/>',
    choice: '<path class="e" d="M32 58V42c0-7-4-10-11-14M32 42c0-7 4-10 11-14"/>' +
      '<circle class="t" cx="15" cy="18" r="10"/><rect class="m" x="10" y="16" width="10" height="4" rx="2"/>' +
      '<circle class="k" cx="49" cy="18" r="10"/><path class="w" d="M44.5 18.3l3 3 6-6.2"/>',
    dialogue: '<path class="t" d="M15 7h20a9 9 0 0 1 9 9v6a9 9 0 0 1-9 9H21l-7.5 6.2c-.7.6-1.5.1-1.5-.7v-5.9A9 9 0 0 1 6 22v-6a9 9 0 0 1 9-9z"/>' +
      '<rect class="m" x="14" y="15" width="19" height="4" rx="2"/><rect class="m" x="14" y="22" width="11" height="4" rx="2"/>' +
      '<path class="k" d="M29 28h20a9 9 0 0 1 9 9v6a9 9 0 0 1-6 8.5v5.8c0 .8-.9 1.3-1.5.7L43 52H29a9 9 0 0 1-9-9v-6a9 9 0 0 1 9-9z"/>' +
      '<circle class="p" cx="31" cy="40" r="2.8"/><circle class="p" cx="39" cy="40" r="2.8"/><circle class="p" cx="47" cy="40" r="2.8"/>',
    pattern: '<rect class="t" x="1" y="34" width="19" height="20" rx="5.5"/><rect class="x" x="23" y="35" width="18" height="18" rx="5"/>' +
      '<rect class="t" x="44" y="34" width="19" height="20" rx="5.5"/><rect class="m" x="5.5" y="42" width="10" height="4" rx="2"/><rect class="m" x="48.5" y="42" width="10" height="4" rx="2"/>' +
      '<rect class="k" x="22.5" y="4" width="19" height="20" rx="5.5"/><rect class="p" x="27" y="12" width="10" height="4" rx="2"/><path class="e" d="M32 27.5v3"/>',
    game: '<rect class="t" x="4" y="44" width="15" height="14" rx="4.5"/><rect class="t" x="21" y="32" width="15" height="26" rx="4.5"/>' +
      '<rect class="k" x="38" y="20" width="15" height="38" rx="4.5"/><rect class="m" x="8" y="49.5" width="7" height="3.5" rx="1.75"/><rect class="m" x="25" y="37.5" width="7" height="3.5" rx="1.75"/>' +
      '<path class="e" d="M45.5 20V5"/><path class="k" d="M46 4.5h11.2c.8 0 1.2.9.7 1.5L55 9.5l2.9 3.5c.5.6.1 1.5-.7 1.5H46z"/>',
    target: '<circle class="t" cx="32" cy="32" r="26"/><circle class="p" cx="32" cy="32" r="17"/><circle class="k" cx="32" cy="32" r="8"/>',
    say: '<path class="t" d="M12 8h17a8 8 0 0 1 8 8v4a8 8 0 0 1-8 8h-9.5L13 33.4c-.7.6-1.5.1-1.5-.7V28A8 8 0 0 1 4 20v-4a8 8 0 0 1 8-8z"/>' +
      '<rect class="m" x="11" y="14.5" width="17" height="4" rx="2"/><rect class="m" x="11" y="21" width="10" height="4" rx="2"/>' +
      '<path class="k" d="M30 27h22a8 8 0 0 1 8 8v8a8 8 0 0 1-6 7.7v5.6c0 .8-.9 1.3-1.5.7L45 51H30a8 8 0 0 1-8-8v-8a8 8 0 0 1 8-8z"/>' +
      '<rect class="p" x="30" y="36" width="3.6" height="6" rx="1.8"/><rect class="p" x="36" y="32" width="3.6" height="14" rx="1.8"/>' +
      '<rect class="p" x="42" y="34" width="3.6" height="10" rx="1.8"/><rect class="p" x="48" y="36.5" width="3.6" height="5" rx="1.8"/>',
    link: '<rect class="t" x="2" y="18" width="22" height="28" rx="7"/><rect class="t" x="40" y="18" width="22" height="28" rx="7"/>' +
      '<rect class="m" x="7" y="30" width="10" height="4" rx="2"/><rect class="m" x="47" y="30" width="10" height="4" rx="2"/>' +
      '<rect class="ek" x="15" y="25.5" width="19" height="13" rx="6.5"/><rect class="ek" x="30" y="25.5" width="19" height="13" rx="6.5"/>',
    words: '<g transform="rotate(12 36 40)"><rect class="t" x="16" y="12" width="40" height="32" rx="8"/></g>' +
      '<g transform="rotate(-8 30 40)"><rect class="p" x="8" y="18" width="42" height="32" rx="8"/><path class="e" d="M25 27.5l6-4.5"/>' +
      '<rect class="k" x="16" y="31" width="26" height="7" rx="3.5"/><rect class="m" x="16" y="41.5" width="16" height="4" rx="2"/></g>',
    rush: '<rect class="k" x="26" y="3" width="12" height="7" rx="3"/><path class="e" d="M32 10v4M49 17l3-3"/>' +
      '<circle class="t" cx="32" cy="37" r="23"/><circle class="p" cx="32" cy="37" r="17.5"/>' +
      '<path class="k" d="M34.6 23.5c.4-.8 1.6-.4 1.4.5l-1.6 9.5h6.2c.8 0 1.3.9.8 1.6L30.3 51c-.5.8-1.7.3-1.5-.6l1.6-8.9h-6c-.8 0-1.3-.9-.8-1.6z"/>'
  };
  function art(k) { return '<svg class="nv-art" viewBox="0 0 64 64" aria-hidden="true">' + ART[k] + "</svg>"; }

  /* ---------------- practice menu ---------------- */
  // Practice and Words share one shape, learned once: a progress card (with the filter inside), one hero card
  // for the main activity, a strip of picture tiles for the rest, and one compact footer for the look-back lists.
  function navBadge(text, cls) { return el("span", "nv-badge" + (cls ? " " + cls : ""), text); }
  function navHero(title, pic, pills, fn) {
    const b = btn("nv-hero", null, fn);
    const t = el("span", "nv-text"), row = el("span", "nv-pills");
    t.appendChild(el("b", "nv-title", title));
    pills.filter(Boolean).forEach((x) => row.appendChild(navBadge(x, "on-go")));
    if (row.children.length) t.appendChild(row);
    const p = el("span", "nv-pic"); p.innerHTML = art(pic);
    b.append(t, p);
    return b;
  }
  // tiles: a picture, a title and, only when there is news, one small count
  function navTile(pic, title, badge, fn) {
    const b = btn("nv-tile", null, fn);
    const p = el("span", "nv-pic"); p.innerHTML = art(pic);
    b.append(p, el("b", "nv-title", title));
    if (badge) b.appendChild(navBadge(badge));
    return b;
  }
  // a sideways strip; "fill" spreads a few tiles across the width instead of scrolling
  function navStrip(tiles, fill) {
    const s = el("div", "nv-strip" + (fill ? " fill" : ""));
    s.append(...tiles);
    return s;
  }
  // one card split into cells side by side: [icon, label, count, fn]; an empty cell is dimmed and off
  function navCells(cells) {
    const box = el("div", "nv-cells");
    cells.forEach(([icon, label, n, fn]) => {
      const b = btn("nv-cell", null, fn);
      const ic = el("span", "nv-ic"); ic.innerHTML = ICON[icon];
      b.append(ic, el("b", "nv-n", n.toLocaleString()), el("span", "nv-sub", label));
      b.disabled = !n;
      box.appendChild(b);
    });
    return box;
  }
  function navRow(icon, title, badge, fn) {
    const b = btn("nv-row", null, fn);
    const ic = el("span", "nv-ic"); ic.innerHTML = ICON[icon];
    const ch = el("span", "chev"); ch.innerHTML = ICON.chevron;
    b.append(ic, el("b", "nv-title", title));
    if (badge) b.appendChild(navBadge(badge, "plain"));
    b.appendChild(ch);
    return b;
  }
  function modeRow(icon, title, sub, fn) {
    const b = btn("mode", null, fn);
    const ic = el("span", "mode-icon"); ic.innerHTML = ICON[icon];
    const t = el("span", "mode-text");
    t.append(el("b", null, title), el("span", null, sub));
    const ch = el("span", "chev"); ch.innerHTML = ICON.chevron;
    b.append(ic, t, ch);
    return b;
  }
  function cardCounts(list) {
    return { fresh: list.filter(isNew).length, due: dueList(list).length, met: list.filter((p) => !isNew(p)).length };
  }
  function renderPracticeProgress() {
    const list = filtered(), done = list.filter(isLearned).length;
    countUp($("pLearned"), done);
    $("pTotal").textContent = "of " + plural(list.length, "phrase") + " learned";
    $("pFill").style.width = (list.length ? done / list.length * 100 : 0) + "%";
    levelBars($("levelBars"), list);
  }
  // one line under each practice heading that says what you do there
  const ABOUT = {
    cards: "See the English, say it in Mandarin, then flip the card to check.",
    quiz: "Fill the gap, put the words in order and match pairs.",
    choice: "Two words look alike. Pick the one that fits the sentence.",
    game: "Build each phrase from tiles. Three lives, and it gets harder every stage.",
    words: "See the English, type the pinyin. Small typos are forgiven.",
    say: "See the English, say it out loud, then check yourself. No typing.",
    link: "The words that join ideas: but, so, actually, anyway.",
    learn: "Words you picked. Each one leaves the list after " + LEARN_RUNS + " right answers."
  };
  // an activity that starts straight away gets a small sheet first: its name, one line, Start
  function openStart(title, key, fn, note) {
    $("cardSheetTitle").textContent = title;
    $("cardSheetInfo").textContent = ABOUT[key];
    const box = $("cardModes");
    box.innerHTML = "";
    if (note) box.appendChild(el("div", "start-note", note));
    box.appendChild(btn("btn btn-primary wide big", "Start", () => { closeSheets(); fn(); }));
    openSheet("cardSheet");
  }
  // An unfinished session of this kind ("cards" or "words") is offered first: go back to it, or start fresh.
  // Starting fresh replaces it, so the question is asked before anything new begins.
  function askResume(kind, fresh) {
    const x = resumable();
    if (!x || x.r.k !== kind) return fresh();
    $("cardSheetTitle").textContent = "Go back to where you stopped?";
    $("cardSheetInfo").textContent = plural(x.left, kind === "cards" ? "card" : "step") + " left, from " + ago(x.r.t) + ". A new round replaces it.";
    const box = $("cardModes");
    box.innerHTML = "";
    box.append(
      btn("btn btn-primary wide big", "Continue", () => { closeSheets(); resumeRun(); }),
      btn("btn wide", "Start a new round", () => { state.resume = null; save(); fresh(); })
    );
    openSheet("cardSheet");
  }
  function openCardSheet() {
    const list = filtered(), c = cardCounts(list);
    $("cardSheetInfo").textContent = ABOUT.cards;
    $("cardSheetTitle").textContent = "Flashcards";
    const box = $("cardModes");
    box.innerHTML = "";
    const go = (mode) => () => { closeSheets(); startCards(filtered(), { mode, back: "practice" }); };
    box.append(
      modeRow("sparkle", "Learn new", c.fresh ? c.fresh.toLocaleString() + " new" : "None left", go("new")),
      modeRow("repeat", "Review", c.due ? c.due + " due" : c.met ? "" : "Nothing yet", go("review")),
      modeRow("mix", "Mix", "", go("mix"))
    );
    openSheet("cardSheet");
  }
  function renderPractice() {
    renderFilter();
    renderPracticeProgress();
    const n = trouble().length + troubleWords().length;
    const c = cardCounts(filtered());
    const box = $("modeList");
    box.innerHTML = "";
    box.appendChild(navHero("Flashcards", "cards", [c.due ? c.due + " due" : "", c.fresh ? c.fresh.toLocaleString() + " new" : ""], () => askResume("cards", openCardSheet)));
    const pd = patDue().length;
    box.appendChild(navStrip([
      navTile("quiz", "Quiz", null, () => openStart("Quiz", "quiz", () => startQuiz(filtered(), { back: "practice" }))),
      navTile("choice", "Which one?", null, openChoiceSheet),
      navTile("dialogue", "Dialogues", null, () => show("dialogues")),
      navTile("pattern", "Patterns", pd ? pd + " due" : null, () => show("patterns")),
      navTile("game", "Climb", state.game.best ? "Best " + state.game.best : null, () => openStart("Climb", "game", startGame, state.game.best ? "Best " + state.game.best : ""))
    ]));
    box.appendChild(navRow("trouble", "Struggles", n ? n + " missed" : null, () => show("trouble")));
  }
  // word practice: the same sheet as Flashcards, with the three word plans and the unfinished session
  function openWordSheet(o) {
    $("cardSheetTitle").textContent = "Word practice";
    $("cardSheetInfo").textContent = ABOUT.words;
    const box = $("cardModes");
    box.innerHTML = "";
    const go = (mode) => () => { closeSheets(); startWords({ mode }); };
    const rows = [
      [modeRow("sparkle", "Learn new", o.freshLeft ? o.freshLeft.toLocaleString() + " new" : "None left", go("new")), !o.freshLeft],
      [modeRow("repeat", "Review", o.toReview ? o.toReview + " due" : o.met || o.flagged ? "" : "Nothing yet", go("review")), !o.met && !o.flagged],
      [modeRow("mix", "Mix", "", go("mix")), !o.freshLeft && !o.toReview]
    ];
    rows.forEach(([b, off]) => { b.disabled = off; box.appendChild(b); });
    openSheet("cardSheet");
  }

  /* ---------------- which one? (near-synonyms and natural wording) ---------------- */
  let CH_ITEMS = null;
  function choiceItems() {
    if (CH_ITEMS) return CH_ITEMS;
    const src = typeof CHOICES === "undefined" ? [] : CHOICES, n = {};
    const names = {};
    (typeof CHOICE_SETS === "undefined" ? [] : CHOICE_SETS).forEach((x) => { names[x[0]] = x[1]; });
    return (CH_ITEMS = src.map((c) => {
      n[c[0]] = (n[c[0]] || 0) + 1;
      return { id: c[0] + n[c[0]], set: c[0], title: names[c[0]] || "", en: c[1], py: c[2], hz: c[3], opts: c[4], why: c[5] };
    }));
  }
  // a question counts as learned when its right answer is a word the learner has met, in a learned phrase or in Words
  function choiceLearned() {
    const text = ALL.filter(isLearned).map((p) => p.hanzi).join("|") + "|" +
      Object.keys(state.words).filter((h) => { const r = state.words[h]; return r && (r.seen || r.known); }).join("|");
    return choiceItems().filter((c) => text.includes(c.opts[0][1].replace(/[。？！，]/g, "")));
  }
  function openChoiceSheet() {
    const all = choiceItems(), mine = choiceLearned();
    $("cardSheetTitle").textContent = "Which one?";
    $("cardSheetInfo").textContent = ABOUT.choice;
    const box = $("cardModes");
    box.innerHTML = "";
    const go = (every) => () => { closeSheets(); startChoice(every); };
    const a = modeRow("repeat", "Words I know", mine.length >= 4 ? plural(mine.length, "question") : "Not enough yet", go(false));
    a.disabled = mine.length < 4;
    box.append(a, modeRow("sparkle", "Everything", plural(all.length, "question"), go(true)));
    openSheet("cardSheet");
  }
  function startChoice(every) {
    const pool = every ? choiceItems() : choiceLearned();
    if (pool.length < 4) { toast("Not enough questions here yet."); return; }
    // missed more often than right comes first, then never asked, then least recently asked
    const rank = (c) => { const r = state.ch[c.id] || [0, 0, 0]; return (r[1] > r[0] ? 0 : !r[2] ? 1 : 2) * 1e14 + r[2] + Math.random() * 6e7; };
    const sorted = pool.map((c) => [rank(c), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    const perSet = {}, picked = [];
    sorted.forEach((c) => { if (picked.length < 8 && (perSet[c.set] || 0) < 2) { perSet[c.set] = (perSet[c.set] || 0) + 1; picked.push(c); } });
    sorted.forEach((c) => { if (picked.length < 8 && !picked.includes(c)) picked.push(c); });
    const items = shuffle(picked).map((c) => ({ type: "choose", c }));
    quiz = { items, i: -1, asked: items.length, right: 0, missed: [], chMiss: [], o: { choice: true, every, back: "practice" } };
    enterRun("practice");
    nextQuestion();
  }
  function chooseQuiz(item, box) {
    const c = item.c, right = c.opts[0];
    box.append(el("div", "quiz-kicker", "Which sounds natural?"), el("div", "prompt-en", c.en));
    let blankEl = null;
    if (c.py.trim() !== "___") {
      const sent = el("div", "choose-sent"), parts = c.py.split("___");
      blankEl = el("span", "blank");
      if (parts[0].trim()) sent.appendChild(el("span", null, parts[0].trim()));
      sent.appendChild(blankEl);
      if (parts[1] && parts[1].trim()) sent.appendChild(el("span", null, parts[1].trim()));
      box.appendChild(sent);
    }
    const grid = el("div", "options" + (c.opts.some((o) => o[0].length > 14) ? " pats" : ""));
    shuffle(c.opts.slice()).forEach((o) => {
      const b = btn("opt");
      b.appendChild(stack(o[0], o[1]));
      b.dataset.t = o[1];
      b.onclick = () => {
        if (grid.dataset.done) return;
        grid.dataset.done = "1";
        const ok = o === right;
        b.classList.add(ok ? "right" : "wrong");
        [...grid.children].forEach((x) => { if (!ok && x.dataset.t === right[1]) x.classList.add("right"); x.disabled = true; });
        if (blankEl) { blankEl.classList.add("filled"); blankEl.textContent = right[0]; }
        answered(item, ok);
      };
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }
  function choiceAnswered(item, ok) {
    const c = item.c;
    if (!item.retry) {
      rate("v", "ch" + c.id, ok, { d: PH_D[2] });
      if (ok) quest("quiz");
      if (ok) quiz.right++;
      else { quiz.chMiss.push(c); quiz.items.push({ type: "choose", c, retry: true }); } // asked once more at the end
      const r = state.ch[c.id] || (state.ch[c.id] = [0, 0, 0]);
      r[ok ? 0 : 1]++;
      r[2] = Date.now();
      save();
    }
    setRunProgress(quiz.i + 1, quiz.items.length);
    sfx(ok ? "ok" : "bad");
    buzz(ok ? 8 : 30);
    combo(ok);
    // a short note leans on the fuller explanation that opens its set
    const lead = choiceItems().find((x) => x.set === c.set);
    const why = !ok && c.why.length < 70 && lead && lead !== c ? c.why + " " + lead.why : c.why;
    const whole = { pinyin: c.py.replace("___", c.opts[0][0]), hanzi: c.hz.replace("___", c.opts[0][1]), english: c.en };
    showSheet(ok, whole, ok ? pick(["Nice!", "Correct!", "That's the natural one"]) : "The natural one", why);
  }
  function finishChoice(q, score) {
    logSession("choice", q.asked, q.right, []);
    const sections = [];
    if (q.chMiss.length) {
      const list = el("div", "mini-list");
      q.chMiss.forEach((c) => {
        const row = el("div", "pat-result"), m = el("div", "li-main");
        m.append(el("div", "mini-py", c.py.replace("___", c.opts[0][0])), el("div", "mini-en", c.title || c.en));
        row.appendChild(m);
        list.appendChild(row);
      });
      sections.push(["Missed", list]);
    }
    panel({
      title: q.right === q.asked ? "Perfect round" : "Round complete",
      tiles: [["Score", score, "gold"], ["Missed", String(q.chMiss.length), "blue"], ["Today", Math.floor(todaySeconds() / 60) + " min", "green"]],
      sections, cheer: true, perfect: q.right === q.asked,
      buttons: [["Another round", "btn-primary", () => startChoice(q.o.every)], ["Done", "", exitRun]]
    });
  }

  /* ---------------- settings ---------------- */
  function renderSwitches() {
    const s = state.settings;
    $("soundSwitch").setAttribute("aria-checked", !!s.sound);
    document.querySelectorAll("#themeSeg .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.theme === (s.theme || "auto")));
    $("hanziSwitch").setAttribute("aria-checked", !!s.hanzi);
    $("tonesSwitch").setAttribute("aria-checked", !!s.tones);
    $("typingSwitch").setAttribute("aria-checked", !!s.typing);
    $("toneLegend").hidden = !s.tones;
    document.body.classList.toggle("no-hanzi", !s.hanzi);
  }

  /* ---------------- add phrase ---------------- */
  const TONE_MAP = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", "ü": "ǖǘǚǜ" };
  function numberedToMarks(s) {
    // "ni3 hao3" -> "nǐ hǎo"; "lv4" -> "lǜ"
    return s.replace(/([a-zA-ZüÜvV]+)([1-5])/g, (m, syl, tone) => {
      syl = syl.replace(/v/g, "ü").replace(/V/g, "Ü");
      const t = +tone;
      if (t === 5) return syl;
      const lower = syl.toLowerCase();
      let idx = lower.search(/[ae]/);
      if (idx < 0) idx = lower.indexOf("ou");
      if (idx < 0) { for (let i = lower.length - 1; i >= 0; i--) if ("iouü".includes(lower[i])) { idx = i; break; } }
      if (idx < 0) return syl;
      const v = lower[idx];
      let mark = TONE_MAP[v][t - 1];
      if (syl[idx] !== v) mark = mark.toUpperCase();
      return syl.slice(0, idx) + mark + syl.slice(idx + 1);
    });
  }
  /* ---------------- export / import ---------------- */
  function exportData() {
    const data = Object.assign({ app: "shuoba-mandarin", exportedAt: new Date().toISOString() }, state);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "mandarin-practice-backup-" + dayKey() + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("Backup downloaded.");
  }
  function importData(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (!isObj(data) || !isObj(data.progress)) throw new Error("not a backup");
        if (!confirm("Replace all progress on this device with this backup?")) return;
        state = normalize(data);
        save();
        refreshAll();
        toast("Backup imported.");
      } catch (e) {
        toast("That file isn't a valid backup.");
      }
    };
    r.onerror = () => toast("Couldn't read that file.");
    r.readAsText(file);
  }

  /* ---------------- navigation ---------------- */
  const PARENT = { patterns: "practice", pattern: "patterns", dialogues: "practice", trouble: "practice", wordlist: "words", dict: "library" };
  const RENDER = {
    today: renderToday, practice: renderPractice, words: renderWords, library: renderLibrary, patterns: renderPatterns, pattern: renderPattern,
    dialogues: renderDialogues, trouble: renderTrouble, settings: renderSwitches, wordlist: renderWords, dict: renderDict
  };
  let currentView = "today";
  const TAB_ORDER = ["today", "practice", "words", "library"];
  // screens slide the way an app does: tabs sideways, sub-pages push in, a session rises from the bottom
  // quiet: the page was already drawn and slid into place by a swipe, so nothing is redrawn or replayed
  function show(view, quiet) {
    const prev = currentView;
    let enter = "fade";
    if (view === "run") enter = "up";
    else if (prev === "run") enter = "fade";
    else if ((view === "dict" && prev === "library") || (view === "library" && prev === "dict")) enter = view === "dict" ? "right" : "left"; // two halves of one tab, side by side
    else if (view !== prev && (PARENT[view] === prev || view === "settings")) enter = "right";
    else if (view !== prev && (PARENT[prev] === view || prev === "settings")) enter = "left";
    else {
      const i = TAB_ORDER.indexOf(prev), j = TAB_ORDER.indexOf(view);
      if (i >= 0 && j >= 0 && i !== j) enter = j > i ? "right" : "left";
    }
    currentView = view;
    let active = null;
    document.querySelectorAll(".view").forEach((v) => {
      const on = v.id === "view-" + view;
      v.classList.remove("active");
      if (on) active = v;
    });
    let tab = view;
    while (PARENT[tab]) tab = PARENT[tab];
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === tab));
    document.body.classList.toggle("in-run", view === "run");
    document.body.classList.toggle("sub", !!(active && active.querySelector(".subhead"))); // sub-pages hide the streak and settings
    if (quiet) enter = "none";
    else if (RENDER[view]) RENDER[view]();
    if (active) {
      active.dataset.enter = enter;
      void active.offsetWidth; // restart the entrance animation
      active.classList.add("active");
      if (!quiet) stagger(active);
    }
    window.scrollTo(0, 0);
  }
  // Swipe sideways to move between sections: Today, Practice, Words, My library, Dictionary. The sections
  // behave like pages lying side by side: the next one is drawn beside the current one as soon as the drag
  // starts, both follow the finger, and on release both glide to rest at the speed the finger had. Nothing
  // fades or pops. At either end the page only gives a little. On a sub-page a swipe to the right brings the
  // page behind it back in the same way. Sideways strips, paged lists and fields keep their own gestures.
  const SWIPE_ORDER = ["today", "practice", "words", "library", "dict"];
  function swipeTarget(dir) {
    if (document.body.classList.contains("in-run")) return null;
    const i = SWIPE_ORDER.indexOf(currentView);
    if (i >= 0) return SWIPE_ORDER[i + dir] || null;
    if (dir > 0) return null;
    const b = document.querySelector("#view-" + currentView + " .subhead [data-back]");
    return b ? b.dataset.back : null;
  }
  function initTabSwipe() {
    let id = null, sx = 0, sy = 0, dx = 0, drag = false, busy = false, view = null, peek = null, peekTo = null;
    let lx = 0, lt = 0, vx = 0; // finger speed, px per ms
    const own = ".nv-strip:not(.fill), .chips.scroll, .list.paged, input, textarea, select, .seg, .card, .mascot, .tabbar, .sheet, .update, .goal-pop, .tour";
    const GAP = 12; // a sliver of space between two pages
    const span = () => window.innerWidth + GAP;
    const dropPeek = () => {
      if (!peek) return;
      peek.classList.remove("peek", "sliding");
      ["transform", "top", "left", "width"].forEach((k) => { peek.style[k] = ""; });
      peek = null; peekTo = null;
    };
    // draw the neighbouring page and lay it beside the current one
    const setPeek = (to) => {
      if (to === peekTo) return;
      dropPeek();
      const n = to && $("view-" + to);
      if (!n) return;
      if (RENDER[to]) RENDER[to]();
      n.querySelectorAll(".rise").forEach((x) => x.classList.remove("rise")); // no entrance replay: the page is already there
      n.style.top = view.offsetTop + window.scrollY + "px"; // level with the top of the screen, wherever this page is scrolled to
      n.style.left = view.offsetLeft + "px";
      n.style.width = view.offsetWidth + "px";
      n.classList.add("peek");
      peek = n; peekTo = to;
    };
    const place = (x, dir) => {
      view.style.transform = "translateX(" + x + "px)";
      if (peek) peek.style.transform = "translateX(" + (x + dir * span()) + "px)";
    };
    document.addEventListener("pointerdown", (e) => {
      id = null;
      if (busy || document.body.classList.contains("in-run") || !$("backdrop").hidden || (e.target.closest && e.target.closest(own))) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; drag = false;
      lx = sx; lt = performance.now(); vx = 0;
      view = document.querySelector(".view.active");
    });
    document.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id || !view) return;
      const now = performance.now();
      if (now - lt > 0) { vx = vx * 0.6 + ((e.clientX - lx) / (now - lt)) * 0.4; lx = e.clientX; lt = now; }
      if (!drag) {
        const d = e.clientX - sx;
        if (Math.abs(d) < 10 || Math.abs(d) < Math.abs(e.clientY - sy) * 1.5) return;
        drag = true;
        sx = e.clientX; // start from here, so the page does not jump by the distance it took to be sure
        view.classList.add("swiping");
        document.documentElement.classList.add("swipe-on");
      }
      dx = e.clientX - sx;
      const dir = dx < 0 ? 1 : -1, to = swipeTarget(dir);
      setPeek(to);
      place(to ? dx : dx * 0.18, dir);
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!drag || !view) return;
      drag = false;
      const v = view, dir = dx < 0 ? 1 : -1, to = peekTo, n = peek;
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener("click", eat, true);
      setTimeout(() => document.removeEventListener("click", eat, true), 60);
      if (performance.now() - lt > 90) vx = 0; // the finger stopped before lifting
      const w = span(), flick = Math.abs(vx) > 0.35 && vx * dir < 0;
      const go = e.type === "pointerup" && !!to && (flick || Math.abs(dx) > w * 0.4) && !(Math.abs(vx) > 0.35 && vx * dir > 0);
      // glide the rest of the way, unhurried: a full page takes about half a second, a quick flick a little less
      const left = go ? w - Math.abs(dx) : Math.abs(to ? dx : dx * 0.18);
      const quick = Math.min(1, Math.abs(vx) / 2); // 0 for a slow drag, 1 for a hard flick
      settle(v, n, to, dir, go, Math.round((go ? 300 + 280 * (left / w) : 260 + 200 * (left / w)) * (1 - 0.22 * quick)));
    };
    const settle = (v, n, to, dir, go, ms) => {
      const w = span();
      busy = true;
      [v, n].forEach((x) => { if (x) { x.style.transitionDuration = ms + "ms"; x.classList.add("sliding"); } });
      void v.offsetWidth;
      v.style.transform = "translateX(" + (go ? -dir * w : 0) + "px)";
      if (n) n.style.transform = "translateX(" + (go ? 0 : dir * w) + "px)";
      if (go) {
        buzz(6); sfx("next");
        if (to === "library" || to === "dict") { state.settings.libTop = to; save(); }
      }
      setTimeout(() => {
        [v, n].forEach((x) => { if (x) { x.classList.remove("sliding", "swiping"); x.style.transitionDuration = ""; } });
        v.style.transform = "";
        dropPeek();
        document.documentElement.classList.remove("swipe-on");
        if (go) show(to, true);
        busy = false;
      }, ms + 20);
    };
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  }
  function refreshAll() {
    reindex(); renderFilter(); renderGoal(); renderSwitches(); applyTheme();
    show(currentView === "run" ? "today" : currentView);
  }

  /* ---------------- gestures ---------------- */
  // after the flip, swipe the card right for Got it or left for Missed it
  function initSwipe() {
    const c = $("card");
    let id = null, sx = 0, sy = 0, dx = 0, drag = false;
    c.addEventListener("pointerdown", (e) => {
      if (!revealed || busy || e.target.closest("button")) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; drag = false;
    });
    c.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      dx = e.clientX - sx;
      if (!drag) {
        if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(e.clientY - sy) * 1.2) return;
        drag = true;
        try { c.setPointerCapture(id); } catch (err) { /* fine without */ }
        c.classList.remove("card-in", "flip-in");
        c.classList.add("dragging");
      }
      c.style.transform = "translateX(" + dx + "px) rotate(" + dx / 24 + "deg)";
      c.classList.toggle("like", dx > 70);
      c.classList.toggle("nope", dx < -70);
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!drag) return;
      drag = false;
      c.classList.remove("dragging", "like", "nope");
      c.style.transform = "";
      if (Math.abs(dx) > 100) grade(dx > 0);
    };
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
  }
  // Pull a bottom sheet down to close it. The drag can start anywhere on the sheet (when its content
  // is scrolled to the top), not only on the handle. It closes on a long pull or a quick flick down.
  function initSheets() {
    document.querySelectorAll(".sheet.plain").forEach((s) => {
      let y0 = null, x0 = 0, dy = 0, on = false, lastY = 0, lastT = 0, v = 0;
      const scrolled = (n) => { for (; n && n !== s.parentNode; n = n.parentNode) if (n.scrollTop > 0) return true; return false; };
      // a sheet whose content is longer than the sheet scrolls: there only its top strip pulls it down,
      // so a finger moving down on the list always scrolls the list and never drags the sheet away
      const longer = (y) => s.scrollHeight > s.clientHeight + 4 && y - s.getBoundingClientRect().top > 56;
      const start = (x, y, t) => { if (s._leaving || scrolled(t) || longer(y)) return; y0 = y; x0 = x; dy = 0; on = false; lastY = y; lastT = performance.now(); v = 0; };
      const move = (x, y, e, handle) => {
        if (y0 === null) return;
        const d = y - y0;
        if (!on) {
          if (d > 8 && (handle || d > Math.abs(x - x0) * 1.2)) on = true;
          else { if (d < -8 || Math.abs(x - x0) > 12) y0 = null; return; }
        }
        if (e.cancelable) e.preventDefault();
        const now = performance.now();
        if (now > lastT) v = v * 0.4 + ((y - lastY) / (now - lastT)) * 0.6;
        lastY = y; lastT = now;
        dy = Math.max(0, d);
        s.style.transition = "";
        s.style.transform = "translateY(" + dy + "px)";
      };
      const end = () => {
        if (y0 === null) return;
        y0 = null;
        if (!on) return;
        on = false;
        s._drag = Date.now();
        const stale = performance.now() - lastT > 120; // finger rested before letting go: no flick
        if (dy > Math.min(140, s.offsetHeight * 0.28) || (!stale && v > 0.45 && dy > 24)) { closeSheets(); return; } // slides on down from where the finger let go
        s.style.transition = "transform .32s cubic-bezier(.2, 1.3, .35, 1)";
        s.style.transform = "";
        setTimeout(() => { s.style.transition = ""; }, 340);
      };
      s.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (e.touches.length === 1) start(t.clientX, t.clientY, e.target); }, { passive: true });
      s.addEventListener("touchmove", (e) => { const t = e.touches[0]; move(t.clientX, t.clientY, e, e.target.classList.contains("grabber")); }, { passive: false });
      s.addEventListener("touchend", end);
      s.addEventListener("touchcancel", end);
      // a drag must not also press the row under the finger
      s.addEventListener("click", (e) => { if (s._drag && Date.now() - s._drag < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
      // mouse: the handle only
      const g = s.querySelector(".grabber");
      g.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; start(e.clientX, e.clientY, g); try { g.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } });
      g.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") move(e.clientX, e.clientY, e, true); });
      g.addEventListener("pointerup", (e) => { if (e.pointerType === "mouse") end(); });
      g.addEventListener("pointercancel", end);
    });
  }

  /* ---------------- wire up ---------------- */
  /* ---------------- tour: the cat shows you around ---------------- */
  // Each step: [view to open or "", what to point at (a selector or a function) or "", what the cat says].
  // A step whose target is missing or hidden is left out. Which tours were seen is kept in localStorage
  // under "shuoba.tour", outside the backup: a tour is about the device's first look, not about progress.
  const TOURS = {
    app: [
      ["today", "", "Hi, I'm Manda! Let me show you around. It only takes a minute."],
      ["today", "#btnStart", "Tap Start once a day. You get a few flashcards and then a short quiz."],
      ["today", () => $("goalFill").parentNode.parentNode, "This is today's goal. The bar fills up while you practise."],
      ["today", "#levelCard", "This is my rating for you. Right answers push it up, and enough of it moves you up a rank. I set three small quests a day too."],
      ["today", "#weekStrip", "This is your week. Practise a little every day and your streak keeps growing."],
      ["practice", "#modeList .nv-hero", "Flashcards are the main thing here. You read the English, say it in Mandarin out loud, then check the answer."],
      ["practice", "#modeList .nv-strip", "There are other ways to practise too: quizzes, dialogues, grammar patterns and a game. Slide this row sideways to see them all."],
      ["practice", "#modeList .nv-row", "Whatever you get wrong is collected here, so you can go over it again."],
      ["practice", "#filterBtn", "If you only want one topic or one level, pick it here."],
      ["words", "#wordModes .nv-hero", "This is where you learn single words. You see the English and type the pinyin. Don't worry about small typos."],
      ["words", "#wordModes .nv-strip", "Say it is the same practice without typing. Linking words covers words like \"although\" and \"anyway\"."],
      ["words", "#wordModes .nv-duel", "And this is Duel, my game. You fight rivals with the words you know, one stage at a time."],
      ["words", "#wordModes .nv-cells", "Words you pick on a flashcard wait in To learn. Once you know a word well, it leaves the list by itself."],
      ["library", ".tab[data-view=library]", "The Library keeps everything you have learned and saved. You can add your own phrases there too."],
      ["dict", "#view-dict .search", "There is also a full dictionary. Search in English or pinyin, for single words or whole sentences."],
      ["today", "#btnSettings", "Settings are here: your daily goal, dark mode, sounds and backups."],
      ["today", "", "One last thing: you can swipe left and right to move between pages. That's all. Let's get started!"],
    ],
    front: [
      ["", "#card", "Say this in Mandarin, out loud. Then tap the card to see the answer."],
    ],
    back: [
      ["", "#cardListen", "Listen to how it should sound. Slow plays it again at an easier speed."],
      ["", "#cardWords", "Tap a word to hear it on its own. You can add it to your To learn list, and for many words I show similar and opposite ones."],
      ["", "#cardFind", "Curious about another word? Look it up here. Your card will wait for you."],
      ["", "#cardSaveSlot", "The bookmark saves the whole phrase, so you can find it again later."],
      ["", "#cardActions", "Now be honest: did you get it? A card you missed comes back later in the round."],
      ["", "#runSegs", "Tapped the wrong button? Tap one of these bars to go back to that card and change your answer."],
    ],
    word: [
      ["", ".recall-area input", "Type the word in pinyin. You can leave out the tone marks, and a small typo still counts."],
    ],
  };
  let tour = null;
  function tourFlags() { try { return JSON.parse(localStorage.getItem("shuoba.tour") || "{}") || {}; } catch (e) { return null; } }
  function tourSeen(key) { const f = tourFlags(); return !f || !!f[key]; }
  function tourMark(key, on) { const f = tourFlags(); if (!f) return; if (on) f[key] = 1; else delete f[key]; try { localStorage.setItem("shuoba.tour", JSON.stringify(f)); } catch (e) { /* optional */ } }
  function tourNode(step) {
    const t = step[1], n = !t ? null : typeof t === "function" ? t() : document.querySelector(t);
    return n && n.offsetParent !== null && !n.hidden ? n : null;
  }
  function startTour(key, force) {
    if (tour || (!force && tourSeen(key))) return;
    tourMark(key, true); // skipping it counts as seen
    const root = el("div", "tour"), hole = el("div", "tour-hole"), bub = el("div", "tour-bubble");
    const cat = el("div", "tour-cat"), text = el("p", "tour-text"), row = el("div", "tour-row"), count = el("span", "tour-count");
    cat.innerHTML = mascot("happy", 64);
    const skip = btn("tour-skip", "Skip", (e) => { e.stopPropagation(); endTour(); });
    const back = btn("btn tour-back", "Back", (e) => { e.stopPropagation(); tourGo(tour.i - 1, -1); });
    const next = btn("btn btn-primary tour-next", "Next", (e) => { e.stopPropagation(); tourGo(tour.i + 1, 1); });
    row.append(skip, count, back, next);
    const say = el("div", "tour-say");
    say.append(text, row);
    bub.append(cat, say);
    bub.onclick = (e) => e.stopPropagation();
    root.append(hole, bub);
    root.onclick = () => tourGo(tour.i + 1, 1); // a tap anywhere else moves on
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Tour");
    document.body.appendChild(root);
    mkMount(cat.firstElementChild, key === "app" ? "wave" : null);
    tour = { key, steps: TOURS[key], i: -1, root, hole, bub, text, count, back, next, skip, t: 0 };
    tourGo(0, 1);
  }
  function endTour() {
    if (!tour) return;
    const t = tour;
    tour = null;
    clearTimeout(t.t);
    leave(t.root, 200);
    setTimeout(() => t.root.remove(), 220);
    if (t.key === "app" && currentView !== "today") show("today");
    if (t.key === "back") window.scrollTo(0, 0);
  }
  function tourGo(i, dir) {
    const t = tour;
    if (!t) return;
    if (i < 0) return;
    if (i >= t.steps.length) return endTour();
    const step = t.steps[i], moved = step[0] && currentView !== step[0];
    if (moved) show(step[0]);
    clearTimeout(t.t);
    // a page that has just opened is still sliding in: measure once it has settled
    t.t = setTimeout(() => {
      if (tour !== t) return;
      let node = tourNode(step);
      if (step[1] && !node) return tourGo(i + dir, dir); // nothing to point at on this screen: leave the step out
      t.i = i;
      const last = !t.steps.slice(i + 1).some((s) => !s[1] || tourNode(s) || s[0]);
      t.text.textContent = step[2];
      t.count.textContent = t.steps.length > 1 ? i + 1 + " of " + t.steps.length : "";
      t.back.hidden = i === 0;
      t.skip.hidden = last;
      t.next.textContent = last ? (t.steps.length > 1 ? "Done" : "Got it") : "Next";
      if (node) {
        const r0 = node.getBoundingClientRect(), vh0 = window.innerHeight;
        if (r0.top < 70 || r0.bottom > vh0 - 70) node.scrollIntoView({ block: r0.height > vh0 * 0.5 ? "start" : "center" });
      }
      const vv = window.visualViewport, vh = vv ? vv.height : window.innerHeight, vw = window.innerWidth, h = t.hole.style, b = t.bub;
      let top, bottom;
      if (node) {
        const r = node.getBoundingClientRect(), pad = 6;
        top = Math.max(4, r.top - pad); bottom = Math.min(vh - 4, r.bottom + pad);
        const left = Math.max(4, r.left - pad), right = Math.min(vw - 4, r.right + pad);
        h.top = top + "px"; h.left = left + "px"; h.width = right - left + "px"; h.height = bottom - top + "px";
        h.borderRadius = Math.min(22, (bottom - top) / 2) + "px";
      } else {
        h.top = vh * 0.38 + "px"; h.left = vw / 2 + "px"; h.width = "0px"; h.height = "0px";
      }
      const bh = b.offsetHeight;
      // the bubble goes where there is more room: under the thing it talks about, or above it
      let y = !node ? vh * 0.38 - bh / 2 : vh - bottom >= bh + 28 || vh - bottom > top ? bottom + 14 : top - bh - 14;
      y = Math.max(10, Math.min(vh - bh - 10, y));
      b.style.top = y + "px";
      b.classList.toggle("below", !!node && y > top);
      t.root.classList.add("on");
      swapIn(t.text);
    }, moved ? 420 : t.i < 0 ? 60 : 0);
  }

  function init() {
    $("streakIcon").innerHTML = ICON.flame;
    $("btnSettings").innerHTML = ICON.gear;
    $("btnQuit").innerHTML = ICON.cross;
    $("btnAdd").innerHTML = ICON.plus;
    $("searchIcon").innerHTML = ICON.search;
    $("filterIcon").innerHTML = ICON.filter;
    document.querySelectorAll("[data-icon]").forEach((n) => { n.innerHTML = ICON[n.dataset.icon]; });
    document.querySelectorAll("[data-back]").forEach((b) => { b.innerHTML = ICON.back; b.onclick = () => show(b.dataset.back); });
    document.querySelectorAll("[data-close]").forEach((b) => { b.onclick = closeSheets; });
    $("backdrop").onclick = closeSheets;
    CATEGORIES.forEach((c) => { const o = el("option", null, c); o.value = c; $("addCategory").appendChild(o); });
    fillListen($("cardListen"), () => (current ? current.hanzi : ""));

    document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => { buzz(6); const to = t.dataset.view === "library" && state.settings.libTop === "dict" ? "dict" : t.dataset.view; if (!t.classList.contains("active")) sfx("tap"); show(to); }));
    document.querySelectorAll(".lib-top .seg-btn").forEach((b) => (b.onclick = () => { state.settings.libTop = b.dataset.top; save(); sfx("pick"); show(b.dataset.top); }));
    document.querySelectorAll("#themeSeg .seg-btn").forEach((b) => (b.onclick = () => { state.settings.theme = b.dataset.theme; save(); sfx("pick"); applyTheme(); renderSwitches(); }));
    if (darkQuery) { const f = () => applyTheme(); if (darkQuery.addEventListener) darkQuery.addEventListener("change", f); else if (darkQuery.addListener) darkQuery.addListener(f); }
    ["pointerdown", "touchstart", "keydown"].forEach((ev) => document.addEventListener(ev, loadSounds, { once: true, passive: true, capture: true }));
    document.addEventListener("click", tapSound);
    document.addEventListener("click", (e) => { const m = e.target.closest && e.target.closest(".mascot"); if (m) pet(m); });
    ["pointermove", "pointerdown"].forEach((ev) => document.addEventListener(ev, lookAt, { passive: true }));
    initSwipe();
    initTabSwipe();
    initSheets();
    $("btnSettings").onclick = () => show("settings");
    $("btnStart").onclick = () => askResume("cards", () => { closeSheets(); startCards(ALL, { flow: true, back: "today" }); });
    $("btnStart").addEventListener("pointerdown", () => mkHero("ready"), { passive: true });
    $("btnLight").onclick = () => askResume("cards", () => { closeSheets(); startCards(ALL, { mode: "mix", size: LIGHT_SIZE, light: true, back: "today" }); });
    $("levelCard").onclick = openRank;
    $("backNow").onclick = leaveBack;
    $("weekStrip").onclick = () => { renderCalendar(); openSheet("calSheet"); };
    $("filterBtn").onclick = () => openSheet("filterSheet");
    $("wfilterBtn").onclick = () => openSheet("wfilterSheet");

    $("btnTour").onclick = () => { ["app", "front", "back", "word"].forEach((k) => tourMark(k, false)); show("today"); setTimeout(() => startTour("app", true), 450); };
    $("btnQuit").onclick = exitRun;
    $("card").onclick = reveal;
    $("card").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reveal(); } };
    $("btnGot").onclick = () => grade(true);
    $("btnMiss").onclick = () => grade(false);
    $("sheetNext").onclick = () => (wsess ? wordNext() : nextQuestion());
    document.querySelectorAll("#wordLevel .seg-btn").forEach((b) => (b.onclick = () => { state.settings.wlevel = +b.dataset.wlevel; wordPage = 0; save(); renderWords(); }));
    $("wordSearch").oninput = () => { wordPage = 0; renderWords(); };
    $("dictSearch").oninput = () => { clearTimeout(dictTimer); dictTimer = setTimeout(() => { dictPage = 0; renderDict(); }, 140); };
    document.querySelectorAll("#dictSeg .seg-btn").forEach((b) => (b.onclick = () => { dictMode = b.dataset.dict; dictFilter = "all"; dictPage = 0; renderDict(); swapIn($("dictList")); }));
    document.querySelectorAll("#wordSeg .seg-btn").forEach((b) => (b.onclick = () => { state.settings.wlist = b.dataset.wlist; wordPage = 0; save(); renderWords(); }));

    document.querySelectorAll("#libSeg .seg-btn").forEach((b) => (b.onclick = () => {
      state.settings.lib = b.dataset.lib; libPage = 0; save(); renderLibrary();
    }));
    $("libSearch").addEventListener("input", () => { libPage = 0; renderLibrary(); });
    $("btnAdd").onclick = () => openSheet("addSheet");

    $("btnCopy").onclick = () => {
      const text = troubleText();
      if (!text) { toast("Nothing to copy yet."); return; }
      copyText(text).then(() => toast("Copied the list."), () => toast("Copy failed. Long-press the list to select instead."));
    };
    $("btnDrill").onclick = () => {
      if (troubleKind === "w") {
        const list = troubleWords();
        if (!list.length) { toast("No missed words yet."); return; }
        startWords({ only: list.slice(0, 10), back: "trouble" });
        return;
      }
      const list = trouble();
      if (!list.length) { toast("No missed phrases yet."); return; }
      startCards(list, { ids: list.slice(0, SESSION_SIZE).map((p) => p.id), back: "trouble" });
    };
    document.querySelectorAll("#troubleSeg .seg-btn").forEach((b) => (b.onclick = () => {
      if (troubleKind === b.dataset.tk) return;
      troubleKind = b.dataset.tk; sfx("pick"); renderTrouble(); swapIn($("troubleList")); stagger($("view-trouble"));
    }));

    document.querySelectorAll("#goalSeg .seg-btn").forEach((b) => (b.onclick = () => {
      state.settings.goal = +b.dataset.goal;
      if (todaySeconds() >= state.settings.goal * 60 && !goalMet()) state.metDays.push(dayKey());
      save(); renderGoal();
    }));
    const flip = (key) => () => { state.settings[key] = !state.settings[key]; save(); renderSwitches(); sfx(state.settings[key] ? "on" : "off"); };
    $("soundSwitch").onclick = flip("sound");
    $("hanziSwitch").onclick = flip("hanzi");
    $("tonesSwitch").onclick = flip("tones");
    $("typingSwitch").onclick = flip("typing");

    const py = $("addForm").elements.pinyin;
    py.addEventListener("input", () => {
      const pos = py.selectionStart, before = py.value, after = numberedToMarks(before);
      if (after !== before) { py.value = after; const d = before.length - after.length; py.setSelectionRange(pos - d, pos - d); }
    });
    $("addForm").onsubmit = (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const p = {
        id: "c" + Date.now().toString(36),
        hanzi: f.hanzi.value.trim(),
        pinyin: numberedToMarks(f.pinyin.value.trim()),
        english: f.english.value.trim(),
        category: f.category.value,
        level: 1
      };
      const tip = f.tip.value.trim();
      if (tip) p.tip = tip;
      if (!validPhrase(p)) { toast("Fill in pinyin, English and characters."); return; }
      state.custom.push(p);
      save();
      e.target.reset();
      reindex(); closeSheets();
      state.settings.lib = "all";
      $("libSearch").value = p.english;
      renderLibrary();
      toast("Added: " + p.pinyin);
    };

    $("btnExport").onclick = exportData;
    $("importFile").onchange = (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ""; };
    $("btnReset").onclick = () => {
      if (!confirm("Erase all progress, streaks and your own phrases? Export first if unsure.")) return;
      state = defaultState(); save(); refreshAll(); toast("Reset done.");
    };

    ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(); });
    window.addEventListener("pagehide", save);
    setInterval(tick, 1000);

    renderVoiceInfo();
    refreshAll();
    save();
    registerSW();
  }

  /* ---------------- service worker ---------------- */
  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    let refreshing = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing || !hadController) return; // first install: no reload needed
      refreshing = true;
      location.reload();
    });
    navigator.serviceWorker.register("sw.js").then((reg) => {
      const offer = (w) => {
        if (!w || !navigator.serviceWorker.controller) return; // first install: nothing to update
        $("updateBar").hidden = false;
        $("btnUpdate").onclick = () => w.postMessage("skipWaiting");
      };
      if (reg.waiting) offer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (w) w.addEventListener("statechange", () => { if (w.state === "installed") offer(w); });
      });
      // installed apps can stay open for days: look for updates when they come back to the front
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => { /* offline support unavailable, app still works online */ });
  }

  // exposed for automated tests
  window.__shuoba = { mascot, mkMount, mkPlay, duel: { startDuel, duelSpecial, duelHeavy, duelFumble, duelHitMe, duelHitFoe },
    segment, syllableCount, syllables, toneOf, numberedToMarks, patternGroups, orderPlan, patStatus, patDue, patNext, patExamples, patGroup, startPatternDrill, patRec, mascot, celebrate, mascotAct: (name, opt) => { let n = 0; mkRigs.forEach((r) => { if (r.root.isConnected && mkPlay(r, name, opt)) n++; }); return n; }, mascotActs: () => Object.keys(MK_ACTS), get mascotRigs() { return Array.from(mkRigs); },
    vocab, wordPlan, enMatches, pinyinCheck, levelAt, levelInfo, rk, rate, rankAt, rankInfo, quest, questList, startRankTest, answered, toLearn, cleanPinyin, wordOptions, get wsess() { return wsess; }, get rush() { return rush; },
    climbRules, get game() { return game; }, get quiz() { return quiz; }, get state() { return state; }, get all() { return ALL; },
    startTour, endTour, sfx, SBUF, resumable, resumeRun, novelFirst, dictSearch, dictEntry, DICT, sentSearch, sentEntry, SENT, planCards, filtered, trouble, troubleWords, heat, get session() { return session; }, icons: ICON
  };

  init();
  // the first time the app opens, the cat offers to show you around
  setTimeout(() => { if (currentView === "today" && $("backdrop").hidden && $("updateBar").hidden) startTour("app"); }, 900);
})();
