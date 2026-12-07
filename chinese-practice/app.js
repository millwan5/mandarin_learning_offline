/* 说吧 Mandarin practice. Plain JS, no dependencies. */
(function () {
  "use strict";

  const STORE_KEY = "shuoba.v1";
  const BOX_DAYS = [0, 0, 1, 3, 7, 14]; // index = Leitner box (0 = new)
  const MAX_BOX = 5;
  const IDLE_MS = 60 * 1000; // stop counting practice time after 60s without a tap
  const $ = (id) => document.getElementById(id);

  /* ---------------- storage ---------------- */
  function defaultState() {
    return {
      version: 1,
      progress: {},      // id -> { box, due, got, missed, seen }
      custom: [],        // user phrases
      settings: { goal: 15, filter: "all" },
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
  function normalize(s) {
    const d = defaultState();
    if (!s || typeof s !== "object") return d;
    return {
      version: 1,
      progress: isObj(s.progress) ? s.progress : {},
      custom: Array.isArray(s.custom) ? s.custom.filter(validPhrase) : [],
      settings: Object.assign(d.settings, isObj(s.settings) ? s.settings : {}),
      daily: isObj(s.daily) ? s.daily : {},
      metDays: Array.isArray(s.metDays) ? s.metDays.filter((x) => typeof x === "string") : []
    };
  }
  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function validPhrase(p) {
    return isObj(p) && typeof p.id === "string" && typeof p.hanzi === "string" && p.hanzi.trim() &&
      typeof p.pinyin === "string" && typeof p.english === "string" && CATEGORIES.includes(p.category);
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
  function allPhrases() { return STARTER_PHRASES.concat(state.custom); }
  function byId(id) { return allPhrases().find((p) => p.id === id); }
  function filtered() {
    const f = state.settings.filter;
    return allPhrases().filter((p) => f === "all" || p.category === f);
  }
  function prog(id) {
    if (!state.progress[id]) state.progress[id] = { box: 0, due: 0, got: 0, missed: 0, seen: 0 };
    return state.progress[id];
  }

  /* ---------------- segmentation (pinyin word -> hanzi chunk) ---------------- */
  const VOWELS = "aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";
  const VOWEL_RUN = new RegExp("[" + VOWELS + "]+", "g");
  const PUNCT = /[\p{P}\p{S}\s]/u;
  function syllableCount(word) {
    let n = 0;
    word.toLowerCase().split(/['’]/).forEach((part) => {
      if (!part) return;
      const runs = part.match(VOWEL_RUN);
      n += runs ? runs.length : 0;
      // erhua: final r that is not the bare syllable "er" (儿 is a written character)
      const m = part.match(new RegExp("([^" + VOWELS + "]*)([" + VOWELS + "]+)(ng|n)?r$"));
      if (m && !(m[1] === "" && /^[eēéěè]$/.test(m[2]) && !m[3] && runs.length === 1)) n += 1;
    });
    return n;
  }
  const segCache = {};
  function segment(p) {
    if (segCache[p.id + p.hanzi + p.pinyin]) return segCache[p.id + p.hanzi + p.pinyin];
    const chars = Array.from(p.hanzi.normalize("NFC")).filter((c) => !PUNCT.test(c));
    const words = p.pinyin.normalize("NFC").split(/\s+/)
      .map((w) => w.replace(/[^\p{L}'’]/gu, "")).filter(Boolean);
    const counts = words.map(syllableCount);
    const total = counts.reduce((a, b) => a + b, 0);
    let chunks;
    if (total === chars.length && counts.every((c) => c > 0)) {
      let i = 0;
      chunks = words.map((w, k) => {
        const text = chars.slice(i, i + counts[k]).join("");
        i += counts[k];
        return { text, pinyin: w.toLowerCase() };
      });
    } else {
      chunks = chars.map((c) => ({ text: c, pinyin: "" })); // fallback: one tile per character
    }
    segCache[p.id + p.hanzi + p.pinyin] = chunks;
    return chunks;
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
    const el = $("voiceInfo");
    if (!synth) el.textContent = "This browser has no speech support. Everything else works.";
    else if (zhVoice) el.textContent = "Using voice: " + zhVoice.name + " (" + zhVoice.lang + ").";
    else if (voicesLoaded) el.textContent = "No Mandarin voice found. On Android: Settings > Text-to-speech > install Chinese. On iPhone: Settings > Accessibility > Spoken Content > Voices > Chinese.";
    else el.textContent = "Voice list not loaded yet. Tap 🔊 to try.";
  }
  if (synth) {
    pickVoice();
    synth.addEventListener ? synth.addEventListener("voiceschanged", pickVoice) : (synth.onvoiceschanged = pickVoice);
  }
  function speak(text) {
    if (!synth) { toast("Speech isn't supported in this browser."); return; }
    if (voicesLoaded && !zhVoice) { toast("No Mandarin voice on this device. See More > Voice."); return; }
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      u.rate = 0.85;
      if (zhVoice) u.voice = zhVoice;
      u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") toast("Couldn't play audio (" + e.error + ")."); };
      synth.speak(u);
    } catch (e) {
      toast("Couldn't play audio.");
    }
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ---------------- filters ---------------- */
  function renderFilters() {
    const nav = $("filters");
    nav.innerHTML = "";
    ["all"].concat(CATEGORIES).forEach((c) => {
      const b = document.createElement("button");
      b.className = "chip" + (state.settings.filter === c ? " active" : "");
      b.textContent = c;
      b.setAttribute("aria-pressed", state.settings.filter === c);
      b.onclick = () => {
        state.settings.filter = c;
        save();
        renderFilters();
        buildQueue(false);
        newQuiz();
      };
      nav.appendChild(b);
    });
  }

  /* ---------------- flashcards (Leitner) ---------------- */
  let queue = [];
  let current = null;
  let revealed = false;
  let drillMode = false;

  function buildQueue(ahead) {
    drillMode = false;
    const now = Date.now();
    const list = filtered();
    let due = list.filter((p) => { const pr = state.progress[p.id]; return pr && pr.box > 0 && pr.due <= now; });
    due.sort((a, b) => prog(a.id).box - prog(b.id).box || prog(a.id).due - prog(b.id).due);
    const fresh = list.filter((p) => !state.progress[p.id] || state.progress[p.id].box === 0);
    queue = due.concat(fresh).map((p) => p.id);
    if (ahead && !queue.length) {
      queue = list.slice().sort((a, b) => prog(a.id).box - prog(b.id).box || prog(a.id).due - prog(b.id).due).map((p) => p.id);
    }
    nextCard();
  }
  function nextCard() {
    current = queue.length ? byId(queue.shift()) : null;
    revealed = false;
    renderCard();
  }
  function renderCard() {
    const has = !!current;
    $("card").hidden = !has;
    $("cardsEmpty").hidden = has;
    $("cardActions").hidden = !(has && revealed);
    const remaining = queue.length + (has ? 1 : 0);
    $("queueInfo").textContent = drillMode
      ? "Drilling struggled phrases · " + remaining + " left"
      : remaining + " to review" + (state.settings.filter !== "all" ? " in " + state.settings.filter : "");
    if (!has) return;
    const pr = state.progress[current.id];
    $("cardLabel").textContent = "Say it in Mandarin · " + (pr && pr.box ? "box " + pr.box : "new");
    $("cardEnglish").textContent = current.english;
    $("cardBack").hidden = !revealed;
    $("cardHint").hidden = revealed;
    $("cardHanzi").textContent = current.hanzi;
    $("cardPinyin").textContent = current.pinyin;
    $("cardTrap").hidden = !current.cantoneseNote;
    $("cardTrap").textContent = current.cantoneseNote || "";
  }
  function reveal() {
    if (!current || revealed) return;
    revealed = true;
    renderCard();
    speak(current.hanzi);
  }
  function grade(gotIt) {
    if (!current || !revealed) return;
    const pr = prog(current.id);
    pr.seen++;
    if (gotIt) {
      pr.got++;
      pr.box = pr.box === 0 ? 2 : Math.min(pr.box + 1, MAX_BOX);
      pr.due = addDays(startOfToday(), BOX_DAYS[pr.box]);
    } else {
      pr.missed++;
      pr.box = 1;
      pr.due = Date.now(); // due again now
      // missed cards come back in this session after a few others
      queue.splice(Math.min(3, queue.length), 0, current.id);
    }
    save();
    nextCard();
  }

  /* ---------------- quizzes ---------------- */
  let quizType = "blank";
  const FILLER = new Set(["了", "吗", "吧", "的", "呢", "啊"]);
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function weightedPick(list) {
    // favor phrases you miss and phrases in low boxes
    const w = list.map((p) => { const pr = state.progress[p.id]; return 1 + (pr ? pr.missed * 2 + (MAX_BOX - pr.box) : MAX_BOX); });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  function newQuiz() {
    const box = $("quizBox");
    box.innerHTML = "";
    const pool = filtered().filter((p) => segment(p).length >= (quizType === "order" ? 3 : 2));
    if (!pool.length) { box.innerHTML = "<p class='muted'>Not enough phrases in this filter for a quiz.</p>"; return; }
    const p = weightedPick(pool);
    if (quizType === "blank") blankQuiz(p, box); else orderQuiz(p, box);
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function feedback(box, p, ok) {
    const f = el("div", "feedback");
    f.appendChild(el("p", null, ok ? "✅ Correct!" : "❌ Not quite. Say the full sentence:"));
    const hz = el("div", "hanzi", p.hanzi); hz.lang = "zh-CN"; f.appendChild(hz);
    f.appendChild(el("div", "pinyin", p.pinyin));
    if (p.cantoneseNote) f.appendChild(el("div", "trap", p.cantoneseNote));
    const row = el("div", "row");
    const s = el("button", "btn btn-speak", "🔊"); s.setAttribute("aria-label", "Play audio"); s.onclick = () => speak(p.hanzi);
    const n = el("button", "btn btn-got", "Next"); n.onclick = newQuiz;
    row.append(s, n);
    f.appendChild(row);
    box.appendChild(f);
    const pr = prog(p.id);
    if (!ok) pr.missed++;
    save();
    n.focus();
  }
  function blankQuiz(p, box) {
    const chunks = segment(p);
    let idxs = chunks.map((c, i) => i).filter((i) => !FILLER.has(chunks[i].text));
    if (!idxs.length) idxs = chunks.map((c, i) => i);
    const k = pick(idxs);
    const answer = chunks[k].text;
    box.appendChild(el("div", "prompt-en", p.english));
    const sent = el("div", "sentence"); sent.lang = "zh-CN";
    chunks.forEach((c, i) => {
      if (i === k) sent.appendChild(el("span", "blank", "＿"));
      else sent.appendChild(document.createTextNode(c.text));
    });
    box.appendChild(sent);
    // distractors: other chunks of similar length from other phrases
    const others = [];
    allPhrases().forEach((q) => { if (q.id !== p.id) segment(q).forEach((c) => others.push(c.text)); });
    let pool = shuffle([...new Set(others)].filter((t) => t !== answer && !FILLER.has(t) && !p.hanzi.includes(t)));
    const same = pool.filter((t) => Array.from(t).length === Array.from(answer).length);
    const opts = shuffle([answer].concat(same.concat(pool.filter((t) => !same.includes(t))).slice(0, 3)));
    const grid = el("div", "options");
    opts.forEach((t) => {
      const b = el("button", "opt", t); b.lang = "zh-CN";
      b.onclick = () => {
        if (grid.dataset.done) return;
        grid.dataset.done = "1";
        const ok = t === answer;
        b.classList.add(ok ? "right" : "wrong");
        if (!ok) [...grid.children].forEach((x) => { if (x.textContent === answer) x.classList.add("right"); });
        sent.querySelector(".blank").textContent = answer;
        feedback(box, p, ok);
      };
      grid.appendChild(b);
    });
    box.appendChild(grid);
  }
  function orderQuiz(p, box) {
    const chunks = segment(p);
    const target = chunks.map((c) => c.text).join("");
    let tiles = shuffle(chunks.map((c, i) => ({ text: c.text, i })));
    if (tiles.map((t) => t.text).join("") === target) tiles = tiles.slice(1).concat(tiles[0]); // never start solved
    box.appendChild(el("div", "prompt-en", p.english));
    const line = el("div", "answer-line"); line.lang = "zh-CN";
    const bank = el("div", "tiles"); bank.lang = "zh-CN";
    const picked = [];
    function check() {
      if (picked.length !== tiles.length) return;
      const ok = picked.map((t) => t.text).join("") === target;
      line.classList.add(ok ? "right" : "wrong");
      [...bank.children, ...line.children].forEach((b) => (b.disabled = true));
      feedback(box, p, ok);
    }
    tiles.forEach((t) => {
      const b = el("button", "tile", t.text);
      b.onclick = () => {
        if (b.classList.contains("used")) return;
        b.classList.add("used");
        picked.push(t);
        const lb = el("button", "tile", t.text);
        lb.onclick = () => { // tap to put a tile back
          if (lb.disabled) return;
          picked.splice(picked.indexOf(t), 1);
          lb.remove();
          b.classList.remove("used");
        };
        line.appendChild(lb);
        check();
      };
      bank.appendChild(b);
    });
    box.append(line, bank);
  }

  /* ---------------- struggled ---------------- */
  function struggled() {
    return allPhrases()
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
    if (!list.length) { ol.appendChild(el("li", "muted", "Nothing yet. Missed phrases will collect here.")); return; }
    list.forEach((p) => {
      const li = el("li");
      const m = el("div", "li-main");
      const zh = el("div", "li-zh", p.hanzi); zh.lang = "zh-CN";
      m.append(zh, el("div", "li-py", p.pinyin), el("div", "li-en", p.english));
      const s = el("button", "icon-btn", "🔊"); s.setAttribute("aria-label", "Play audio"); s.onclick = () => speak(p.hanzi);
      li.append(m, el("span", "count", "×" + state.progress[p.id].missed), s);
      ol.appendChild(li);
    });
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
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
  function struggledText() {
    const list = struggled();
    if (!list.length) return "";
    return "Mandarin phrases I struggle with:\n" + list.map((p, i) =>
      (i + 1) + ". " + p.hanzi + " (" + p.pinyin + ") = " + p.english + " [missed " + state.progress[p.id].missed + "x]"
    ).join("\n");
  }

  /* ---------------- daily goal + streak ---------------- */
  let lastActive = 0;
  let unsavedTicks = 0;
  function markActive() { lastActive = Date.now(); }
  function todaySeconds() { return state.daily[dayKey()] || 0; }
  function tick() {
    if (document.visibilityState !== "visible" || Date.now() - lastActive > IDLE_MS) return;
    const k = dayKey();
    state.daily[k] = (state.daily[k] || 0) + 1;
    if (state.daily[k] >= state.settings.goal * 60 && !state.metDays.includes(k)) {
      state.metDays.push(k);
      save();
      toast("🎉 Daily goal reached! Streak: " + streak() + " days");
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
    const goal = state.settings.goal;
    const mins = Math.floor(todaySeconds() / 60);
    $("goalMinutes").textContent = mins;
    $("goalTarget").textContent = goal;
    $("goalFill").style.width = Math.min(100, (todaySeconds() / (goal * 60)) * 100) + "%";
    $("goalPill").classList.toggle("done", state.metDays.includes(dayKey()));
    $("streakCount").textContent = streak();
    document.querySelectorAll("#goalSeg .seg-btn").forEach((b) => b.classList.toggle("active", +b.dataset.goal === goal));
    $("goalInfo").textContent = "Today: " + mins + " of " + goal + " minutes. Time counts while you're tapping through cards or quizzes. Streak = days in a row you hit the goal.";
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
    state.custom.forEach((p) => {
      const li = el("li");
      const m = el("div", "li-main");
      const zh = el("div", "li-zh", p.hanzi); zh.lang = "zh-CN";
      m.append(zh, el("div", "li-py", p.pinyin), el("div", "li-en", p.english + " · " + p.category));
      const del = el("button", "icon-btn", "✕"); del.setAttribute("aria-label", "Delete phrase");
      del.onclick = () => {
        if (!confirm("Delete " + p.hanzi + "?")) return;
        state.custom = state.custom.filter((x) => x.id !== p.id);
        delete state.progress[p.id];
        save(); renderCustom(); buildQueue(false);
      };
      li.append(m, del);
      ul.appendChild(li);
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
  function show(view) {
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
    $("filters").hidden = view === "struggled" || view === "more";
    if (view === "struggled") renderStruggled();
    if (view === "quiz" && !$("quizBox").children.length) newQuiz();
    window.scrollTo(0, 0);
  }
  function refreshAll() {
    renderFilters(); renderGoal(); renderCustom(); buildQueue(false); newQuiz(); renderStruggled();
  }

  /* ---------------- wire up ---------------- */
  function init() {
    // category select
    CATEGORIES.forEach((c) => { const o = el("option", null, c); o.value = c; $("addCategory").appendChild(o); });
    $("toneKeys").outerHTML = "<p class='muted small'>Tip: type tone numbers (ni3 hao3) and they turn into marks (nǐ hǎo).</p>";

    document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => show(t.dataset.view)));
    $("card").onclick = reveal;
    $("card").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reveal(); } };
    $("btnGot").onclick = () => grade(true);
    $("btnMiss").onclick = () => grade(false);
    $("btnSpeakCard").onclick = () => current && speak(current.hanzi);
    $("btnStudyAhead").onclick = () => buildQueue(true);

    document.querySelectorAll("[data-quiz]").forEach((b) => (b.onclick = () => {
      quizType = b.dataset.quiz;
      document.querySelectorAll("[data-quiz]").forEach((x) => x.classList.toggle("active", x === b));
      newQuiz();
    }));

    $("btnCopy").onclick = () => {
      const text = struggledText();
      if (!text) { toast("Nothing to copy yet."); return; }
      copyText(text).then(() => toast("Copied " + struggled().length + " phrases."), () => toast("Copy failed. Long-press the list to select instead."));
    };
    $("btnDrillStruggled").onclick = () => {
      const list = struggled();
      if (!list.length) { toast("No struggled phrases yet."); return; }
      queue = list.map((p) => p.id);
      show("cards");
      nextCard();
      drillMode = true;
      renderCard();
    };

    document.querySelectorAll("#goalSeg .seg-btn").forEach((b) => (b.onclick = () => {
      state.settings.goal = +b.dataset.goal;
      if (todaySeconds() >= state.settings.goal * 60 && !state.metDays.includes(dayKey())) state.metDays.push(dayKey());
      save(); renderGoal();
    }));

    const py = $("addForm").elements.pinyin;
    py.addEventListener("input", () => {
      const pos = py.selectionStart, before = py.value;
      const after = numberedToMarks(before);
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
        category: f.category.value
      };
      const note = f.cantoneseNote.value.trim();
      if (note) p.cantoneseNote = note;
      if (!validPhrase(p)) { toast("Please fill in Chinese, pinyin and English."); return; }
      state.custom.push(p);
      save();
      e.target.reset();
      renderCustom();
      buildQueue(false);
      toast("Added " + p.hanzi);
    };

    $("btnExport").onclick = exportData;
    $("importFile").onchange = (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ""; };
    $("btnReset").onclick = () => {
      if (!confirm("Erase all progress, streaks and your own phrases? Export first if unsure.")) return;
      state = defaultState(); save(); refreshAll(); toast("Reset done.");
    };

    ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, markActive, { passive: true }));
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
        w && w.addEventListener("statechange", () => { if (w.state === "installed") offer(w); });
      });
    }).catch(() => { /* offline support unavailable, app still works online */ });
  }

  // expose for tests
  window.__shuoba = { segment, syllableCount, numberedToMarks, allPhrases, get state() { return state; } };

  init();
})();
