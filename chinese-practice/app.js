/* 说吧 Mandarin practice. Plain JS, no dependencies. */
(function () {
  "use strict";

  const STORE_KEY = "shuoba.v1";
  const BOX_DAYS = [0, 0, 1, 3, 7, 14]; // index = Leitner box (0 = new)
  const MAX_BOX = 5;
  const SESSION_SIZE = 10;
  const IDLE_MS = 60 * 1000; // stop counting practice time after 60s without a tap
  const LEVELS = ["All levels", "Basics", "Patterns", "Longer"];
  // ids used by the first release, so early progress carries over
  const LEGACY = {"f01":"我饿了。","f02":"你想吃什么？","f03":"我们去吃饭吧。","f04":"我要一杯咖啡。","f05":"这个好吃吗？","f06":"不要辣，谢谢。","f07":"服务员，买单！","f08":"我吃饱了。","f09":"你喝什么？","f10":"今天我请客。","f11":"可以打包吗？","f12":"这家店的面很好吃。","w01":"我今天很忙。","w02":"我在开会。","w03":"你几点下班？","w04":"我明天要加班。","w05":"这个工作很有意思。","w06":"我做完了。","w07":"你可以帮我一下吗？","w08":"你做什么工作？","w09":"我明白了。","w10":"我们明天再说吧。","w11":"我今天在家工作。","w12":"我的老板人很好。","p01":"你周末有空吗？","p02":"我们几点见面？","p03":"明天见！","p04":"我打算下个月去北京。","p05":"我们一起去吧。","p06":"你什么时候回来？","p07":"我下班以后回家。","p08":"我们在哪儿见？","p09":"我可能会晚一点到。","p10":"今天晚上你想做什么？","p11":"下个星期我要去旅游。","p12":"我们改天吧。","e01":"我今天很开心。","e02":"我有点儿累。","e03":"我很担心他。","e04":"我不太舒服。","e05":"太好了！","e06":"我很想你。","e07":"别担心。","e08":"我觉得很无聊。","e09":"我有点儿紧张。","e10":"你别生气。","e11":"没关系。","e12":"我真的很喜欢。","d01":"你最近怎么样？","d02":"我听得懂，但是不会说。","d03":"请再说一遍。","d04":"请说慢一点。","d05":"洗手间在哪儿？","d06":"这个多少钱？","d07":"我住在这附近。","d08":"现在几点了？","d09":"我先走了。","d10":"你叫什么名字？","d11":"我在学中文。","d12":"他们都不在家。"};
  const $ = (id) => document.getElementById(id);
  const reduceMotion = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------------- small helpers ---------------- */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(inner) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>";
  }
  const ICON = {
    speaker: svg('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    cross: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    trash: svg('<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>')
  };
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function plainPinyin(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ü/g, "u").toLowerCase(); }

  /* ---------------- mascot (original character: a little speech bubble) ---------------- */
  function mascot(mood, size) {
    const ink = "#43110d";
    const eyes = mood === "cheer"
      ? '<path d="M36 50q8-9 16 0M68 50q8-9 16 0" stroke="' + ink + '" stroke-width="5" fill="none" stroke-linecap="round"/>'
      : '<g class="eye"><ellipse cx="44" cy="48" rx="9" ry="10" fill="#fff"/><ellipse cx="76" cy="48" rx="9" ry="10" fill="#fff"/>' +
        '<circle cx="46" cy="49" r="4.6" fill="' + ink + '"/><circle cx="78" cy="49" r="4.6" fill="' + ink + '"/>' +
        '<circle cx="47.6" cy="47.2" r="1.5" fill="#fff"/><circle cx="79.6" cy="47.2" r="1.5" fill="#fff"/></g>';
    const mouth = mood === "cheer"
      ? '<path d="M47 62q13 18 26 0z" fill="' + ink + '"/>'
      : '<path d="M51 64q9 8 18 0" stroke="' + ink + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>';
    return '<svg class="mascot ' + mood + '" viewBox="0 0 120 120" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<ellipse class="shadow" cx="58" cy="111" rx="26" ry="5" fill="rgba(0,0,0,.13)"/>' +
      '<g class="body"><path d="M60 14c26 0 46 17 46 39S86 92 60 92c-5 0-9.8-.6-14.2-1.8L27 101l5.5-17.5C21 76.5 14 65.5 14 53c0-22 20-39 46-39z" fill="#e0453a"/>' +
      '<path d="M29 45c3-10 12-17 23-19" stroke="#fff" stroke-opacity=".35" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<circle cx="31" cy="63" r="5.5" fill="#ff9288" opacity=".75"/><circle cx="89" cy="63" r="5.5" fill="#ff9288" opacity=".75"/>' +
      eyes + mouth + "</g></svg>";
  }

  /* ---------------- storage ---------------- */
  function defaultState() {
    return {
      version: 2,
      progress: {},      // id -> { box, due, got, missed, seen }
      custom: [],        // user phrases
      settings: { goal: 15, filter: "all", level: 0, sound: true, hanzi: true },
      daily: {},         // "YYYY-MM-DD" -> seconds practiced
      metDays: []        // days the goal was reached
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
      metDays: Array.isArray(s.metDays) ? s.metDays.filter((x) => typeof x === "string") : []
    };
    if (out.settings.filter !== "all" && !CATEGORIES.includes(out.settings.filter)) out.settings.filter = "all";
    if (![0, 1, 2, 3].includes(out.settings.level)) out.settings.level = 0;
    if (![10, 15, 20].includes(out.settings.goal)) out.settings.goal = 15;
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
    $("storageInfo").textContent = storageOk
      ? "Saved on this device."
      : "Warning: this browser is not saving progress (private mode or storage full). Export a backup.";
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
  }
  function byId(id) { return MAP.get(id); }
  function filtered() {
    const f = state.settings.filter, lv = state.settings.level;
    return ALL.filter((p) => (f === "all" || p.category === f) && (!lv || (p.level || 1) === lv));
  }
  function prog(id) {
    if (!state.progress[id]) state.progress[id] = { box: 0, due: 0, got: 0, missed: 0, seen: 0 };
    return state.progress[id];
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
  function segment(p) {
    const key = p.hanzi + "|" + p.pinyin;
    if (segCache.has(key)) return segCache.get(key);
    const chars = Array.from(p.hanzi.normalize("NFC")).filter((c) => !PUNCT.test(c));
    const words = p.pinyin.normalize("NFC").split(/\s+/).map((w) => w.replace(/[^\p{L}'’]/gu, "")).filter(Boolean);
    const counts = words.map(syllableCount);
    const total = counts.reduce((a, b) => a + b, 0);
    let chunks;
    if (total === chars.length && counts.every((c) => c > 0)) {
      let i = 0;
      chunks = words.map((w, k) => {
        const text = chars.slice(i, i + counts[k]).join("");
        i += counts[k];
        return { text, pinyin: /^[A-Z]/.test(w) && k > 0 ? w : w.toLowerCase() };
      });
    } else {
      chunks = chars.map((c) => ({ text: c, pinyin: "" })); // fallback: one tile per character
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
  function renderVoiceInfo() {
    const e = $("voiceInfo");
    if (!synth) e.textContent = "This browser has no speech support. Everything else works.";
    else if (zhVoice) e.textContent = "Using voice: " + zhVoice.name + " (" + zhVoice.lang + ").";
    else if (voicesLoaded) e.textContent = "No Mandarin voice found. iPhone: Settings > Accessibility > Spoken Content > Voices > Chinese. Android: Settings > Text-to-speech > install Chinese.";
    else e.textContent = "Voice list not loaded yet. Tap a speaker button to try.";
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener("voiceschanged", pickVoice); else synth.onvoiceschanged = pickVoice;
  }
  // quiet = automatic playback: never nag with error toasts
  function speak(text, quiet) {
    if (!synth) { if (!quiet) toast("Speech isn't supported in this browser."); return; }
    if (voicesLoaded && !zhVoice) { if (!quiet) toast("No Mandarin voice on this device. See More > Voice."); return; }
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      u.rate = 0.85;
      if (zhVoice) u.voice = zhVoice;
      u.onerror = (e) => { if (!quiet && e.error !== "interrupted" && e.error !== "canceled") toast("Couldn't play audio (" + e.error + ")."); };
      synth.speak(u);
    } catch (e) {
      if (!quiet) toast("Couldn't play audio.");
    }
  }

  /* ---------------- sound effects (generated, no files) ---------------- */
  let actx = null;
  const SFX = {
    ok: [[660, 0, 0.1], [990, 0.09, 0.18]],
    bad: [[220, 0, 0.13], [165, 0.12, 0.22]],
    pair: [[784, 0, 0.09]],
    done: [[523, 0, 0.11], [659, 0.1, 0.11], [784, 0.2, 0.11], [1047, 0.3, 0.3]]
  };
  function sfx(kind) {
    if (!state.settings.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === "suspended") actx.resume();
      const t = actx.currentTime;
      SFX[kind].forEach(([freq, delay, len]) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = kind === "bad" ? "triangle" : "sine";
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t + delay);
        g.gain.linearRampToValueAtTime(0.13, t + delay + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + delay + len);
        o.connect(g); g.connect(actx.destination);
        o.start(t + delay); o.stop(t + delay + len + 0.03);
      });
    } catch (e) { /* sound is optional */ }
  }

  /* ---------------- confetti ---------------- */
  let confettiRaf = 0;
  function confetti() {
    if (reduceMotion) return;
    const c = $("confetti"), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = (c.width = innerWidth * dpr), H = (c.height = innerHeight * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    c.hidden = false;
    const colors = ["#17a673", "#e0453a", "#f5a524", "#2f8fe0", "#ffffff", "#8e6bd8"];
    const parts = Array.from({ length: 110 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.25, y: H * 0.38,
      vx: (Math.random() - 0.5) * 22 * dpr, vy: (-Math.random() * 17 - 5) * dpr,
      w: (6 + Math.random() * 7) * dpr, h: (4 + Math.random() * 5) * dpr,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5, c: pick(colors), round: Math.random() < 0.25
    }));
    const start = performance.now();
    cancelAnimationFrame(confettiRaf);
    (function frame(now) {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.8) : 1;
      parts.forEach((p) => {
        p.vy += 0.5 * dpr; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h / 1.4, 0, 6.29); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.4 + 0.6 * Math.abs(Math.cos(p.r * 2))));
        ctx.restore();
      });
      if (t < 2.3) confettiRaf = requestAnimationFrame(frame); else c.hidden = true;
    })(start);
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.hidden = true; void t.offsetWidth; // restart the animation
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ---------------- filter ---------------- */
  function renderFilter() {
    const s = state.settings;
    $("filterLabel").textContent = (s.filter === "all" ? "All topics" : s.filter) + " · " + LEVELS[s.level];
    $("filterCount").textContent = filtered().length + " phrases";
    const topics = $("topicChips"), levels = $("levelChips");
    topics.innerHTML = ""; levels.innerHTML = "";
    ["all"].concat(CATEGORIES).forEach((c) => {
      const b = el("button", "chip" + (s.filter === c ? " active" : ""), c === "all" ? "All topics" : c);
      b.setAttribute("aria-pressed", s.filter === c);
      b.onclick = () => { s.filter = c; applyFilter(); };
      topics.appendChild(b);
    });
    LEVELS.forEach((name, i) => {
      const b = el("button", "chip" + (s.level === i ? " active" : ""), name);
      b.setAttribute("aria-pressed", s.level === i);
      b.onclick = () => { s.level = i; applyFilter(); };
      levels.appendChild(b);
    });
  }
  function applyFilter() { save(); renderFilter(); buildQueue(false); newQuiz(); }
  function openFilter(open) {
    $("filterSheet").hidden = !open;
    $("backdrop").hidden = !open;
  }

  /* ---------------- flashcards (Leitner) ---------------- */
  let queue = [];
  let current = null;
  let revealed = false;
  let busy = false;
  let drillMode = false;
  let session = { total: 0, done: 0, first: {} };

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
  function buildQueue(ahead) {
    drillMode = false;
    const now = Date.now();
    const list = filtered();
    const byBox = (a, b) => prog(a.id).box - prog(b.id).box || prog(a.id).due - prog(b.id).due;
    const due = list.filter((p) => { const pr = state.progress[p.id]; return pr && pr.box > 0 && pr.due <= now; }).sort(byBox);
    const fresh = orderFresh(list.filter((p) => !state.progress[p.id] || state.progress[p.id].box === 0));
    let ids = due.concat(fresh);
    if (ahead && !ids.length) ids = list.slice().sort(byBox);
    startSession(ids.slice(0, SESSION_SIZE).map((p) => p.id), { due: due.length, fresh: fresh.length });
  }
  function startSession(ids, counts) {
    queue = ids;
    session = { total: ids.length, done: 0, first: {}, counts };
    $("sessionDone").hidden = true;
    busy = false;
    nextCard();
  }
  function nextCard() {
    current = queue.length ? byId(queue.shift()) : null;
    if (!current && queue.length) return nextCard(); // skip ids that no longer exist
    revealed = false;
    renderCard();
    if (current && !reduceMotion) {
      const c = $("card");
      c.classList.remove("card-in"); void c.offsetWidth; c.classList.add("card-in");
    }
  }
  function renderCard() {
    const has = !!current;
    const finished = !has && session.total > 0 && session.done >= session.total;
    $("sessionArea").hidden = !has;
    $("cardsEmpty").hidden = has || finished;
    $("sessionDone").hidden = !finished;
    if (!has) {
      if (!finished) $("emptyMascot").innerHTML = mascot("happy", 130);
      return;
    }
    $("cardActions").hidden = !revealed;
    $("sessionFill").style.width = (session.total ? (session.done / session.total) * 100 : 0) + "%";
    $("sessionCount").textContent = session.done + "/" + session.total;
    const c = session.counts;
    $("queueInfo").textContent = drillMode ? "Drilling the phrases you miss most"
      : c ? c.due + " due for review · " + c.fresh + " new" : "";
    const pr = state.progress[current.id];
    $("cardLabel").textContent = "Say it in Mandarin · " + (pr && pr.box ? "review, box " + pr.box : "new");
    $("cardEnglish").textContent = current.english;
    $("card").classList.toggle("revealed", revealed);
    $("cardBack").hidden = !revealed;
    $("cardHint").hidden = revealed;
    if (!revealed) return;
    $("cardPinyin").textContent = current.pinyin;
    $("cardPinyin").classList.toggle("long", current.pinyin.length > 34);
    $("cardHanzi").textContent = current.hanzi;
    fillNote($("cardTip"), "Memory tip", current.tip);
    fillNote($("cardPattern"), "Pattern", current.pattern);
    const w = $("cardWords");
    w.innerHTML = "";
    w.hidden = !(current.words && current.words.length);
    (current.words || []).forEach((x) => {
      const b = el("button", "word");
      b.type = "button";
      const hz = el("span", "hz", x.h); hz.lang = "zh-CN";
      b.append(el("span", "py", x.p), hz, el("span", "en", x.e));
      b.onclick = (e) => { e.stopPropagation(); speak(x.h); };
      w.appendChild(b);
    });
  }
  function fillNote(node, label, text) {
    node.hidden = !text;
    node.innerHTML = "";
    if (!text) return;
    node.append(el("b", null, label), document.createTextNode(text));
  }
  function reveal() {
    if (!current || revealed || busy) return;
    revealed = true;
    const c = $("card");
    const finish = () => { renderCard(); speak(current.hanzi, true); };
    if (reduceMotion) return finish();
    busy = true;
    c.classList.remove("card-in");
    c.classList.add("flip-out");
    setTimeout(() => {
      finish();
      c.classList.remove("flip-out");
      c.classList.add("flip-in");
      busy = false;
      setTimeout(() => c.classList.remove("flip-in"), 240);
    }, 150);
  }
  function grade(gotIt) {
    if (!current || !revealed || busy) return;
    const id = current.id, pr = prog(id);
    pr.seen++;
    if (!(id in session.first)) session.first[id] = gotIt;
    if (gotIt) {
      pr.got++;
      pr.box = pr.box === 0 ? 2 : Math.min(pr.box + 1, MAX_BOX);
      pr.due = addDays(startOfToday(), BOX_DAYS[pr.box]);
      session.done++;
    } else {
      pr.missed++;
      pr.box = 1;
      pr.due = Date.now();
      queue.splice(Math.min(3, queue.length), 0, id); // comes back after a few other cards
    }
    save();
    sfx(gotIt ? "ok" : "bad");
    $("sessionFill").style.width = (session.done / session.total) * 100 + "%";
    $("sessionCount").textContent = session.done + "/" + session.total;
    const c = $("card");
    const go = () => {
      c.classList.remove("out-right", "out-left");
      busy = false;
      if (queue.length) nextCard(); else finishSession();
    };
    if (reduceMotion) return go();
    busy = true;
    c.classList.remove("card-in", "flip-in");
    c.classList.add(gotIt ? "out-right" : "out-left");
    setTimeout(go, 200);
  }
  function finishSession() {
    current = null;
    const firsts = Object.values(session.first);
    const acc = firsts.length ? Math.round((firsts.filter(Boolean).length / firsts.length) * 100) : 100;
    $("doneAcc").textContent = acc + "%";
    $("doneCards").textContent = session.total;
    $("doneMin").textContent = Math.floor(todaySeconds() / 60) + " min";
    $("doneMascot").innerHTML = mascot("cheer", 150);
    renderCard();
    sfx("done");
    confetti();
  }

  /* ---------------- quizzes ---------------- */
  let quizType = "blank";
  const FILLER = new Set(["了", "吗", "吧", "的", "呢", "啊", "呀", "得", "地", "着", "过", "个"]);
  function weightedPick(list) {
    // favour phrases you have met, and among those the ones you miss
    const w = list.map((p) => { const pr = state.progress[p.id]; return pr && pr.seen ? 6 + pr.missed * 3 + (MAX_BOX - pr.box) : 1; });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  function newQuiz() {
    const box = $("quizBox");
    hideSheet();
    box.innerHTML = "";
    box.classList.remove("quiz"); void box.offsetWidth; box.classList.add("quiz");
    if (quizType === "match") return matchQuiz(box);
    const pool = filtered().filter((p) => {
      const n = segment(p).length;
      return quizType === "order" ? n >= 3 && n <= 9 : n >= 2;
    });
    if (!pool.length) { box.appendChild(el("p", "muted", "Not enough phrases in this filter for this quiz.")); return; }
    const p = weightedPick(pool);
    if (quizType === "blank") blankQuiz(p, box); else orderQuiz(p, box);
  }
  function finishQuiz(p, ok) {
    if (p && !ok) { prog(p.id).missed++; save(); }
    sfx(ok ? "ok" : "bad");
    showSheet(ok, p, ok ? pick(["Nice!", "Correct!", "Great job!", "You got it!"]) : "Correct answer:");
  }
  function showSheet(ok, p, title) {
    const s = $("sheet");
    s.className = "sheet " + (ok ? "ok" : "bad");
    $("sheetTitle").innerHTML = '<span class="badge">' + (ok ? ICON.check : ICON.cross) + "</span>";
    $("sheetTitle").appendChild(el("span", null, title));
    const body = $("sheetBody");
    body.innerHTML = "";
    $("sheetSpeak").hidden = !p;
    if (p) {
      const hz = el("div", "hanzi hz", p.hanzi); hz.lang = "zh-CN";
      body.append(el("div", "pinyin", p.pinyin), hz, el("div", "en", p.english));
      if (p.tip) { const n = el("div", "note tip"); fillNote(n, "Memory tip", p.tip); body.appendChild(n); }
      $("sheetSpeak").onclick = () => speak(p.hanzi);
      speak(p.hanzi, true);
    }
    s.hidden = false;
    $("sheetNext").focus({ preventScroll: true });
  }
  function hideSheet() { $("sheet").hidden = true; }

  function blankQuiz(p, box) {
    const chunks = segment(p);
    let idxs = chunks.map((c, i) => i).filter((i) => !FILLER.has(chunks[i].text));
    if (!idxs.length) idxs = chunks.map((c, i) => i);
    // for pattern phrases, usually blank out a piece of the pattern itself
    if (p.pattern && Math.random() < 0.6) {
      const pat = plainPinyin(p.pattern);
      const inPat = idxs.filter((i) => chunks[i].pinyin && new RegExp("(^|[^a-z])" + plainPinyin(chunks[i].pinyin) + "([^a-z]|$)").test(pat));
      if (inPat.length) idxs = inPat;
    }
    const k = pick(idxs);
    const answer = chunks[k];
    box.append(el("div", "quiz-kicker", "Fill in the blank"), el("div", "prompt-en", p.english));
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
      const b = el("button", "opt");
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
        finishQuiz(p, ok);
      };
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }

  function orderQuiz(p, box) {
    const chunks = segment(p);
    const target = chunks.map((c) => c.text).join("");
    let tiles = shuffle(chunks.map((c, i) => ({ c, i })));
    if (tiles.map((t) => t.c.text).join("") === target) tiles = tiles.slice(1).concat(tiles[0]); // never start solved
    box.append(el("div", "quiz-kicker", "Put it in order"), el("div", "prompt-en", p.english));
    const line = el("div", "answer-line");
    const bank = el("div", "tiles");
    const check = el("button", "btn btn-primary wide", "Check");
    check.disabled = true;
    const picked = [];
    const makeTile = (t) => { const b = el("button", "tile"); b.appendChild(stack(t.c.pinyin, t.c.text)); return b; };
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
      finishQuiz(p, ok);
    };
    box.append(line, bank, check);
  }

  function matchQuiz(box) {
    const collect = (list) => {
      const seen = new Set(), out = [];
      list.forEach((p) => (p.words || []).forEach((w) => {
        const key = plainPinyin(w.p);
        if (seen.has(w.h) || seen.has(key) || seen.has(w.e)) return;
        seen.add(w.h); seen.add(key); seen.add(w.e);
        out.push(w);
      }));
      return out;
    };
    let words = collect(shuffle(filtered()));
    if (words.length < 5) words = collect(shuffle(ALL));
    if (words.length < 5) { box.appendChild(el("p", "muted", "Not enough vocabulary yet for this quiz.")); return; }
    words = words.slice(0, 5);
    box.append(el("div", "quiz-kicker", "Match the pairs"), el("div", "prompt-en", "Tap a word, then its meaning"));
    const grid = el("div", "pairs");
    const left = words.map((w) => ({ w, side: "l" })), right = shuffle(words.map((w) => ({ w, side: "r" })));
    let sel = null, matched = 0, lock = false;
    const btn = (item) => {
      const b = el("button", "tile m" + (item.side === "r" ? " en" : ""));
      if (item.side === "l") b.appendChild(stack(item.w.p, item.w.h)); else b.textContent = item.w.e;
      b.onclick = () => {
        if (lock || b.classList.contains("gone")) return;
        if (item.side === "l") speak(item.w.h, true);
        if (!sel || sel.item.side === item.side) {
          if (sel) sel.b.classList.remove("sel");
          sel = { item, b }; b.classList.add("sel");
          return;
        }
        const a = sel; sel = null;
        a.b.classList.remove("sel");
        if (a.item.w === item.w) {
          [a.b, b].forEach((x) => x.classList.add("right", "gone"));
          sfx("pair");
          if (++matched === words.length) setTimeout(() => { sfx("ok"); showSheet(true, null, "All matched!"); }, 350);
        } else {
          lock = true;
          [a.b, b].forEach((x) => x.classList.add("wrong"));
          sfx("bad");
          setTimeout(() => { [a.b, b].forEach((x) => x.classList.remove("wrong")); lock = false; }, 450);
        }
      };
      return b;
    };
    for (let i = 0; i < words.length; i++) grid.append(btn(left[i]), btn(right[i]));
    box.appendChild(grid);
  }

  /* ---------------- phrase rows (library, struggled, custom) ---------------- */
  function phraseRow(p, opts) {
    const li = el("li", "tappable");
    const m = el("div", "li-main");
    const zh = el("div", "li-zh hz", p.hanzi); zh.lang = "zh-CN";
    m.append(el("div", "li-py", p.pinyin), zh, el("div", "li-en", p.english + (opts.meta ? " · " + opts.meta : "")));
    if (p.tip) {
      const tip = el("div", "li-tip", p.tip);
      tip.hidden = true;
      m.appendChild(tip);
      li.onclick = () => { tip.hidden = !tip.hidden; };
    }
    li.appendChild(m);
    if (opts.count) li.appendChild(el("span", "count", "×" + opts.count));
    const s = el("button", "icon-btn"); s.innerHTML = ICON.speaker; s.setAttribute("aria-label", "Play audio");
    s.onclick = (e) => { e.stopPropagation(); speak(p.hanzi); };
    li.appendChild(s);
    if (opts.onDelete) {
      const d = el("button", "icon-btn del"); d.innerHTML = ICON.trash; d.setAttribute("aria-label", "Delete phrase");
      d.onclick = (e) => { e.stopPropagation(); opts.onDelete(); };
      li.appendChild(d);
    }
    return li;
  }

  /* ---------------- library ---------------- */
  function renderLibrary() {
    const q = plainPinyin($("libSearch").value.trim());
    const ul = $("libList");
    ul.innerHTML = "";
    let list = ALL;
    if (q) list = ALL.filter((p) => p.english.toLowerCase().includes(q) || plainPinyin(p.pinyin).includes(q) || p.hanzi.includes(q));
    const seen = Object.values(state.progress).filter((x) => x.seen).length;
    $("libInfo").textContent = q
      ? list.length + " match" + (list.length === 1 ? "" : "es") + (list.length > 60 ? ", showing the first 60" : "")
      : ALL.length + " phrases in the library, " + seen + " practised so far. Tap a phrase for its memory tip.";
    list.slice(0, 60).forEach((p) => ul.appendChild(phraseRow(p, { meta: p.category })));
    if (!list.length) { const li = el("li", "blank-li", "Nothing found. Try another word."); ul.appendChild(li); }
  }

  /* ---------------- struggled ---------------- */
  function struggled() {
    return ALL
      .filter((p) => state.progress[p.id] && state.progress[p.id].missed > 0)
      .sort((a, b) => {
        const A = state.progress[a.id], B = state.progress[b.id];
        return B.missed - A.missed || A.box - B.box;
      })
      .slice(0, 20);
  }
  function renderStruggled() {
    const ol = $("struggledList");
    ol.innerHTML = "";
    const list = struggled();
    if (!list.length) {
      const li = el("li", "blank-li");
      li.innerHTML = mascot("happy", 96);
      li.appendChild(el("div", null, "Nothing here yet. Phrases you miss will collect here."));
      ol.appendChild(li);
      return;
    }
    list.forEach((p) => ol.appendChild(phraseRow(p, { count: state.progress[p.id].missed })));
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
  function struggledText() {
    const list = struggled();
    if (!list.length) return "";
    return "Mandarin phrases I struggle with:\n" + list.map((p, i) =>
      (i + 1) + ". " + p.pinyin + " (" + p.hanzi + ") = " + p.english + " [missed " + state.progress[p.id].missed + "x]"
    ).join("\n");
  }

  /* ---------------- daily goal + streak ---------------- */
  let lastActive = 0;
  let unsavedTicks = 0;
  function todaySeconds() { return state.daily[dayKey()] || 0; }
  function tick() {
    if (document.visibilityState !== "visible" || Date.now() - lastActive > IDLE_MS) return;
    const k = dayKey();
    state.daily[k] = (state.daily[k] || 0) + 1;
    if (state.daily[k] >= state.settings.goal * 60 && !state.metDays.includes(k)) {
      state.metDays.push(k);
      save();
      toast("Daily goal reached. Streak: " + streak() + (streak() === 1 ? " day" : " days"));
      sfx("done");
      confetti();
    }
    if (++unsavedTicks >= 10) { unsavedTicks = 0; save(); }
    renderGoal();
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
    const mins = Math.floor(secs / 60), metToday = state.metDays.includes(dayKey());
    $("goalMinutes").textContent = mins;
    $("goalTarget").textContent = goal;
    $("goalRing").style.strokeDashoffset = 75.4 * (1 - Math.min(1, secs / (goal * 60)));
    $("goalStat").classList.toggle("done", metToday);
    $("streakStat").classList.toggle("lit", metToday);
    $("streakCount").textContent = streak();
    document.querySelectorAll("#goalSeg .seg-btn").forEach((b) => b.classList.toggle("active", +b.dataset.goal === goal));
    $("goalInfo").textContent = "Today: " + mins + " of " + goal + " minutes. Time counts while you are tapping through cards or quizzes. Your streak grows each day you reach the goal.";
  }

  /* ---------------- settings switches ---------------- */
  function renderSwitches() {
    const s = state.settings;
    $("soundSwitch").setAttribute("aria-checked", !!s.sound);
    $("soundSwitch").querySelector(".switch-label").textContent = s.sound ? "On" : "Off";
    $("hanziSwitch").setAttribute("aria-checked", !!s.hanzi);
    $("hanziSwitch").querySelector(".switch-label").textContent = s.hanzi ? "Shown small under the pinyin" : "Hidden, pinyin only";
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
  function renderCustom() {
    const ul = $("customList");
    ul.innerHTML = "";
    state.custom.forEach((p) => ul.appendChild(phraseRow(p, {
      meta: p.category,
      onDelete: () => {
        if (!confirm("Delete this phrase?\n" + p.pinyin)) return;
        state.custom = state.custom.filter((x) => x.id !== p.id);
        delete state.progress[p.id];
        save(); reindex(); renderCustom(); renderFilter(); buildQueue(false);
      }
    })));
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
  function show(view) {
    hideSheet();
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
    $("filterBar").hidden = !(view === "cards" || view === "quiz");
    if (view === "struggled") renderStruggled();
    if (view === "library") renderLibrary();
    if (view === "quiz") newQuiz();
    window.scrollTo(0, 0);
  }
  function refreshAll() {
    reindex(); renderFilter(); renderGoal(); renderSwitches(); renderCustom(); buildQueue(false); renderStruggled();
    $("quizBox").innerHTML = "";
  }

  /* ---------------- wire up ---------------- */
  function init() {
    $("brandMascot").innerHTML = mascot("happy", 38);
    $("btnSpeakCard").innerHTML = ICON.speaker;
    $("sheetSpeak").innerHTML = ICON.speaker;
    CATEGORIES.forEach((c) => { const o = el("option", null, c); o.value = c; $("addCategory").appendChild(o); });

    document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => show(t.dataset.view)));
    $("filterBtn").onclick = () => openFilter(true);
    $("filterDone").onclick = $("backdrop").onclick = () => openFilter(false);

    $("card").onclick = reveal;
    $("card").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reveal(); } };
    $("btnGot").onclick = () => grade(true);
    $("btnMiss").onclick = () => grade(false);
    $("btnSpeakCard").onclick = () => current && speak(current.hanzi);
    $("btnStudyAhead").onclick = () => buildQueue(true);
    $("btnNextSession").onclick = () => buildQueue(false);
    $("sheetNext").onclick = newQuiz;

    document.querySelectorAll("[data-quiz]").forEach((b) => (b.onclick = () => {
      quizType = b.dataset.quiz;
      document.querySelectorAll("[data-quiz]").forEach((x) => x.classList.toggle("active", x === b));
      newQuiz();
    }));

    $("libSearch").addEventListener("input", renderLibrary);

    $("btnCopy").onclick = () => {
      const text = struggledText();
      if (!text) { toast("Nothing to copy yet."); return; }
      copyText(text).then(() => toast("Copied " + struggled().length + " phrases."), () => toast("Copy failed. Long-press the list to select instead."));
    };
    $("btnDrillStruggled").onclick = () => {
      const list = struggled();
      if (!list.length) { toast("No struggled phrases yet."); return; }
      show("cards");
      startSession(list.slice(0, SESSION_SIZE).map((p) => p.id), null);
      drillMode = true;
      renderCard();
    };

    document.querySelectorAll("#goalSeg .seg-btn").forEach((b) => (b.onclick = () => {
      state.settings.goal = +b.dataset.goal;
      if (todaySeconds() >= state.settings.goal * 60 && !state.metDays.includes(dayKey())) state.metDays.push(dayKey());
      save(); renderGoal();
    }));
    $("soundSwitch").onclick = () => { state.settings.sound = !state.settings.sound; save(); renderSwitches(); sfx("ok"); };
    $("hanziSwitch").onclick = () => { state.settings.hanzi = !state.settings.hanzi; save(); renderSwitches(); };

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
      if (!validPhrase(p)) { toast("Please fill in Chinese, pinyin and English."); return; }
      state.custom.push(p);
      save();
      e.target.reset();
      reindex(); renderCustom(); renderFilter(); buildQueue(false);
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
  window.__shuoba = { segment, syllableCount, numberedToMarks, get state() { return state; }, get all() { return ALL; } };

  init();
})();
