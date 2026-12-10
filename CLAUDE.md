# Manda Cat: handoff notes

Read this first. It is the context a new session needs, so you do not have to rediscover it from the code.
Keep it current: when you change how something works, update the matching section in the same commit.

## What this app is for

Manda Cat is an offline-first Mandarin **speaking** practice app (a PWA) for one specific learner:

- Chinese heritage. Understands Cantonese and Mandarin by ear, but cannot speak Mandarin fluently.
- **Cannot read Chinese characters.** Everything is pinyin-first. Characters are shown small as a secondary aid and can be switched off.
- Wants to learn practical day-to-day phrases and vocabulary, and say them out loud.

Consequences for every change:

- Prompts, answers, tips and UI text are English plus pinyin. Never require reading hanzi to answer anything.
- Memory tips are written without Chinese characters.
- Audio (browser speech synthesis) matters because the learner's ear is strong.

## Hard constraints

- Plain HTML, CSS and JavaScript. No frameworks, no build step, no external libraries, fonts or network calls. It must work fully offline once loaded.
- Everything lives in `chinese-practice/`, which is the folder the owner deploys to their own static host. Use relative paths only.
- Progress is stored in `localStorage` under the key `shuoba.v1`. The key keeps its old name on purpose so existing progress survives. Never rename it, and keep `normalize()` able to read older saved shapes.
- After any change to a shipped file, bump `CACHE_VERSION` in `sw.js` (currently `"v34"`). Without that, installed copies never see the update. A new file must also be added to the `PRECACHE` list in `sw.js` and as a `<script>` in `index.html`.

## Owner preferences (stated in past sessions)

- Never use em dashes in replies or in app text.
- Be direct and precise. Say plainly what was not verified.
- Final summaries are short: what changed, what could not be verified, what to do by hand.
- For big features: plan first, then build.
- Do not waste usage. Work directly. Use helper agents only when asked (the word list was written by cheaper helper agents at the owner's request).
- Icons: one filled two-tone style, and every icon tile is the same green (`.mode-icon`), as are the speaker buttons and the Listen and Slow pills. The owner asked for one colour, so do not bring back per-mode colours.
- Brand orange (`--brand`, `--brand-soft`, `--brand-text`) marks where you are and today's goal: the active tab (a soft orange box around icon and label, asked for by the owner), selected chips, the goal bar, today's ring in the week strip. Green stays for actions, right answers and icon tiles. The top bar shows only the wordmark; the owner had the app icon removed from it.
- Toasts (the small pop-up message): only when the screen does not already show what happened (errors, "Saved. Continue it from Today."). No toast for save or remove buttons, which change their own look. It sits at the top, never over buttons, and takes no taps.
- Sounds: the owner asked for real sound files instead of generated beeps, and for more events. `sfx(kind)` plays: ok, bad, done, goal, pair, flip (card reveal), tap (tabs), open and close (sheets), on and off (save buttons, switches), start (a session opens), stage (Climb), next and prev (page turns). Any other button press plays tap through one document click listener (`tapSound`), which stays silent when the press already made a sound and for audio buttons. The old generated beeps remain only as a fallback while a file has not loaded.
- UI taste: Duolingo-like but not "vibe coded". Simple, not overloaded, feels like a phone app, polished animation.
- The mascot is an orange cat that is also a mandarin orange, redrawn closely from a picture the owner supplied. Do not restyle it without being asked.
- The flashcards are the feature the owner values most.
- The owner rejected a goal ring with text inside it twice (cramped). Keep the goal as number plus bar.
- Ideas the owner turned down: fill-the-gap flashcards, listen-and-repeat mode, record-and-compare, reminder notifications. Typing was turned down for phrase quizzes but later asked for in the Words tab, so typing exists only there and has an off switch.

## Files

| File | What it holds |
|---|---|
| `index.html` | All views and sheets as static markup. Script order: mascot, phrases, words, patterns, dialogues, glosses, choices, app. |
| `app.js` | All logic, one IIFE, about 3,000 lines. Sections are marked with `/* ---- name ---- */` comments. |
| `style.css` | All styles. Light and dark via CSS variables; dark is `:root[data-theme="dark"]`, not a media query (Settings has Automatic, Light, Dark in `settings.theme`; a script in the head of `index.html` sets the attribute before first paint and `applyTheme()` keeps it current). Later blocks override earlier ones. |
| `phrases.js` | 3,560 phrases: id, hanzi, pinyin, english, category (12), level (1 to 3), tip, optional pattern and words. |
| `words.js` | 4,036 everyday words (150 of them in the topic `linking`: actually, although, anyway and the like): `[hanzi, pinyin, english, topic, tier]`, most useful first. Tier 1 = basics, 4 = less frequent. |
| `patterns.js` | 163 grammar patterns `{id, t, e, k, f, s, h, x}` matched against each phrase's pattern note (specific ones first), and `PATTERN_FAMILIES` (9, in teaching order). `s` = formula with `[slots]`, `h` = memory hook, `x` = optional common mistake. |
| `glosses.js` | `GLOSSES`: 525 short meanings `{characters: "meaning"}` for sentence pieces that are in no word list. Used by the word-by-word line. |
| `choices.js` | "Which one?" practice: 148 questions in 32 contrast sets (`CHOICE_SETS`, `CHOICES`). Each is an English line, a pinyin sentence with a gap, 2 or 3 options (the first is the right one) and a "why". A question's id is its set key plus its position in the set, so only add at the end of a set. |
| `dict.txt` | The dictionary: 118,836 entries built from CC-CEDICT by `tools/make_dict.py`. One line each: characters, pinyin, English, flags (tab separated), most common first. Not a script: fetched when the Dictionary screen opens. Licence CC BY-SA 4.0, credit shown on the screen. |
| `sentences.txt` | The sentence bank: 60,933 Mandarin sentences with English from Tatoeba (licence CC BY 2.0 FR, credit shown on the screen), built by `tools/make_sentences.py`. Same line shape as `dict.txt`; flags are a level digit (1 easy to 3 harder) and `q` for a question. Easiest and shortest first. The pinyin is generated by `tools/pinyin.py`. |
| `tools/make_sentences.py`, `tools/pinyin.py` | Rebuild `sentences.txt`. `pinyin.py` turns a sentence into pinyin: it splits the sentence into words, reads each from `words.js` and `dict.txt`, then applies context rules (de or děi, le or liǎo, zhe or zháo, neutral bu, yī and bù tone changes, erhua). Needs `pip install wordfreq opencc-python-reimplemented`. |
| `tools/make_dict.py` | Rebuilds `dict.txt` from a CC-CEDICT download. Needs `pip install wordfreq` for the frequency order. |
| `dialogues.js` | 40 six-line dialogues, strictly alternating speakers A and B. |
| `mascot.js` | The mascot as a list of shapes. Used by the app (SVG) and by the icon script. |
| `sw.js` | Service worker: precache, cache-first, version bump shows a "New version ready" bar. |
| `sounds/` | 15 short MP3 sound effects (108 KB), public domain (CC0), the "rubber" set of the uisfx library taken from the npm package `@wubbleai/community-sfx`. Licence text in `sounds/LICENSE-AUDIO.txt`. `SOUND_FILES` in `app.js` maps app events to files; each file is also in `PRECACHE`. |
| `manifest.json`, `icons/` | PWA install data. Icons are generated, do not edit them by hand. |
| `tools/make_icons.py` | Regenerates the icons from `mascot.js`. Run `python3 tools/make_icons.py` inside `chinese-practice`. |
| `README.md` | User-facing description and deploy steps. |

## How the app is organised

Four tabs plus Settings (gear icon):

- **Today:** greeting, then one hero card (cat, today's minutes as a big number with "/ 15 min" beside it and a bar under it; once the goal is met the target is replaced by a green tick, an "Up next" line computed from `planCards(ALL, "mix")` so it says what Start opens, Start button). Below: this week as 7 dots (tap for the 4-week calendar sheet), Phrases and Words progress cards, and at most one nudge (recent misses, else saved phrases). Start runs mixed flashcards, then a short quiz, then a summary. Fits one screen; keep it that way.
- **Practice:** progress box with level bars for the current filter, the filter button, Flashcards as the featured card (opens a sheet: Learn new, Review, Mix), a 2-column grid (Quiz, Climb, Patterns, Dialogues), then Which one? and Struggles. The filter (`settings.src` source: everything, saved, learned, struggles; plus topic and level) applies to Flashcards, Quiz and Climb. Climb falls back to all phrases when the filter has fewer than 12 buildable ones.
- **Words:** progress, three start tiles (Learn new, Review, Mix), one filter button (topic and start level, in a sheet), then Word Rush, Saved words, Unsure words and All words (browse and search, sub-page `wordlist`).
- **Library:** one tab with a switch at the top (`.lib-top`): My library (view `library`: learned phrases, learned words, saved, all phrases, add your own phrase) and Dictionary (view `dict`). The owner asked for the two to be merged. The tab reopens whichever half was used last (`settings.libTop`).
- **Struggles** (view id `trouble`): phrases and words ranked by recent misses, plus a history of the last 30 finished sessions with what was missed in each.

Anything interactive (cards, quiz, dialogue, games, word sessions) runs inside one full-screen view, `view-run`. `enterRun(back)` opens it and `exitRun()` closes it and clears every session variable (`session`, `quiz`, `dlg`, `game`, `wsess`, `rush`). `showRunPart(id)` picks which box is visible. `panel({...})` draws the result screen.

Long lists (Dictionary, All words, Library) are paged, 20 rows a page: `pager(node, ul, page, total, set)` draws "Page N of M" with previous and next, and `pageSwipe` lets the list be dragged sideways to turn the page (it follows the finger, springs back if released early, and only gives a little at the first and last page). The owner asked for pages instead of an endless list, and for native-feeling touches like edge bounce, so `html, body` use `overscroll-behavior-y: contain` (it was `none`, which removed the rubber band). Keep that level of care in new screens: pressed states, springs, nothing that snaps.

Nothing should snap. To hide something use `leave(node, ms)` (adds the class `leaving`, plays the exit animation, then sets `hidden`) and to show it `showNow(node)`; `swapIn(node)` replays a soft entrance when content is replaced in place. Sheets, the backdrop, the answer sheet and the toast all close this way, and pattern families fold open and shut (`.fam-fold`). All of it is skipped under reduced motion. Bottom sheets can be pulled down from anywhere on the sheet, not only the handle (`initSheets`): the drag starts when the content is scrolled to the top, and it closes on a long pull (about a quarter of the sheet) or a quick flick; otherwise it springs back.

Navigation is `show(view)`. Each view has a render function in the `RENDER` map.

## Learning rules

- **Phrases:** Leitner boxes, `BOX_DAYS = [0, 0, 1, 3, 7, 14]`, 10 cards per session. "Learned" means got right at least once. `planCards(list, mode)` builds a session: "new" = unseen only; "review" = due, then learned ones least recently seen (so finished phrases can be practised any time); "mix" (default, also Today) = up to 5 due reviews alternating with new ones. Cards seen in the last 4 hours (`pr.last`, `RECENT_MS`) go to the back. A miss puts the card back in the session after 3 others and sets it due tomorrow (not now, which made the same cards open every session). The card screen header shows one segment per card (`.pseg` inside `.psegs`; green got it, red coming back, outlined current) in place of the plain bar, with "Card N of M" and an "N to retry" pill under it; retried cards are labelled Retry, learned ones Learned.
  - Card backs and detail sheets show a word-by-word line: `breakdown(p)` walks `segment(p)` and `meaningOf()` looks up each piece in the phrase's own words, then the word list, then `GLOSSES`. Tips and pattern notes are formatted by `fillNote()` (one sentence per line, a leading "term:" in bold).
  - Fill the gap cards (pinyin with one word left out, `gapFor`) are switched off in `renderCard`: the owner asked not to have them. Do not bring them back.
  - Tone taps: on a revealed card, bú, yí and yì are underlined and a tap explains the change (`sandhiNote`).
  - New cards go through `novelFirst()`: among the next candidates it prefers phrases whose words the learner has not met and avoids two in a row from one topic. The owner complained that sessions kept reusing the same few words.
  - Saving from a card back: in the word-by-word line a tap plays the word and picks it; picking neighbours extends the pick, and a "Save as one" button saves the chunk (`toggleChunk`). A chunk is stored like a dictionary word in `state.dict[characters] = [pinyin, meaning, phrase id]`, saved and flagged unsure. Its meaning comes from the dictionary when that has an entry, else the pieces joined with "+"; recall shows "As in: <the phrase's English>" under it.
- **Resume:** `state.resume` holds one unfinished card or word session (`snapCards`, `snapWords`, written at every step, cleared when the session finishes, ignored after 3 days). Today's nudge shows "Continue where you stopped" first (`resumeRun`); the same offer is the first row of the Flashcards sheet (card sessions) and sits above the start tiles on the Words tab (word sessions). Quizzes, pattern drills, dialogues and games are not resumable.
- **Light day:** a text button under Start runs 5 mixed cards with no quiz and counts the day for the streak. At most 2 per week (`LIGHT_PER_WEEK`), days kept in `state.light`.
- **Saved:** `state.saved = { p: {id: time}, w: {characters: time} }`. Bookmark on the card, Save in the phrase and word detail sheets.
- **Struggles:** every miss (cards, quiz, Climb, Words, Rush) increments `missed` and appends a time to `missAt` (last 5). `heat()` ranks by recent misses, halving each week. `state.log` keeps the last 200 finished sessions `{t, m, n, r, x}`; `x` holds missed phrase ids and `"w:" + characters` for words.
- **Patterns** (views `patterns` and `pattern`): the list shows an "Up next" card (`patNext(2)`), My patterns (saved, `state.saved.t`) and one collapsible box per family, ordered by `patOrdered()` (family order, then most phrases first). A pattern page shows the formula, hook, mistake, 3 examples (`patExamples`) and two buttons: the drill and plain flashcards. `startPatternDrill(keys)` reuses the quiz engine with `o.pat`: per pattern one "spot" (English sentence, pick the pattern), one forced pattern blank, one word order and one "say" (say it, reveal, self-mark; always the shortest phrase). `finishQuiz` then updates `state.pat[key] = {box, due, ok, seen, missed, missAt, last}`: a clean round moves the box up and counts towards Known (`ok >= 3`), any miss sends it to box 1, due tomorrow. Misses are logged as `"t:" + key`. The pattern note on a card back and in phrase details has a "See the pattern" link (`openPatternSheet`). Practice shows the due count; Today's nudge offers due patterns after recent misses. The pattern key is `pt.id`; never change an id once shipped.
- **Quiz:** fill the blank, word order (one clause for long sentences) and word matching. A missed question is asked once more at the end. Misses feed Struggles.
- **Words:** state in `state.words`, keyed by the characters. `wordPlan(topic, mode)`: "new" = up to 6 new words only; "review" = unsure and due words, topped up with met words least recently seen; "mix" = the original plan. A new word gets an intro card, then multiple choice in both directions. From box 3 the review is typed (pinyin without tone marks, or English). Each word's box moves at most once per session. A miss sends it to box 1 and repeats it later in the session. At most 5 new words per session, 3 when many are due.
  - Recall (`type: "recall"`, option `recall`): only the English is shown. The learner types the pinyin, or says it and taps Show choices or Show answer (self-marked). Used by "Say it from English" (review plan), Saved words and Unsure words, because the owner saves words to be able to say them, not to recognise them.
  - Example phrase: `wordExample(w)` shows the word in a phrase with "Hear the phrase" and Slow buttons, on the intro card and in the answer sheet after every word question. The owner asked to be able to hear the example.
  - "Linking words" on the Words tab starts a session on topic `linking` at any level (`startWords({ topic })`).
  - "I already know this" sets the word to known and schedules one typed check 14 days later.
  - "New words start from" (`settings.wlevel`, 1 to 4) skips easier tiers without marking them known.
  - Tapping a word on a flashcard back marks it unsure (`flag`), which puts it at the front of the next Words session.
  - Words that only appear inside phrases are appended to the list with topic `phrases` and tier 5.
- **Which one?** (Practice): near-synonyms and natural wording (when to add dōu, bù or méi, háishi or huòzhě). `openChoiceSheet` offers "Words I have learned" (`choiceLearned()`: the right answer appears in a learned phrase or a met word) and "Everything". `startChoice` picks 8, at most 2 per set, missed ones first, then never asked. It runs in the quiz engine as item type `choose`; the answer sheet always shows the "Why" note, and a miss is asked once more at the end. Results live in `state.ch[id] = [right, wrong, last]`.
- **Dictionary** (view `dict`, the second half of the Library tab): `loadDict()` fetches `dict.txt` once and keeps two parallel line arrays, `DICT.rows` and a folded copy `DICT.keys` (lower case, no tone marks, no apostrophes). `dictSearch(text, filter)` returns line numbers, best first: exact pinyin or exact first meaning, then exact later meaning, pinyin prefix, whole English word, looser matches; within a kind the more common word wins. Filters: All, Common (flag digit 4 or more), One character, Idioms, Names and places. With no search text it lists the most common entries. Saving a word that is not in the course stores it in `state.dict[characters] = [pinyin, short English]`, and `vocab()` appends those with topic `dict`, so they can be practised from Saved words. The service worker keeps `dict.txt` and `sentences.txt` in their own cache (`DICT_CACHE`), which survives app updates; change that name only when one of those files changes.
  - The screen has a Words and Sentences switch (`dictMode`). Sentences use `SENT`, `sentSearch` (exact English, whole pinyin words, whole English words, then looser; if nothing holds the whole search, sentences holding every word of it) and the filters All, Easy, Short, Questions. A sentence opens in the normal phrase sheet with "Add to my phrases" (`addToMine`), which copies it into `state.custom` with a stable id (`sentId`, a hash of the characters), a guessed topic (`sentTopic`) and marks it saved, so it joins flashcards and quizzes.
- **Climb:** build phrases from tiles. 3 lives, 4 right answers per stage. Later stages add longer phrases, a timer, decoy tiles and complex sentences. Best score in `state.game`.
- **Word Rush:** 60 seconds of multiple choice, streak multiplier up to 4, a miss costs 3 seconds. Best score in `state.game.rush`.

## Pinyin conventions

- Tone marks, never tone numbers.
- Spoken tone changes for bù and yī are written (bú shì, yíxià, yìqǐ). Third-tone sandhi is not written.
- Neutral tones carry no mark. Non-erhua forms preferred.
- Phrases: words separated by spaces. Word list: each word written joined (péngyou).

## Testing

There is no test suite in the repository. Past sessions tested with throwaway Playwright scripts against a local server:

```
cd chinese-practice && python3 -m http.server 8765
```

`window.__shuoba` exposes internals for such scripts (state, vocab, segment, wordPlan, game, wsess, rush and others). `style.css` is one flat file, so check a new class name is not already taken before adding it (`.seg` is the tab switcher; reusing it for the card segments once squashed every switcher in the app). After a CSS change, look at every screen, not only the one you touched. At minimum run `node --check app.js`, open the app, and exercise the feature you touched in light and dark mode at phone width (390 px).

## Known gaps

- The sound set was chosen by name, length and loudness figures; nobody has listened to it.
- Never verified on a real phone: animation smoothness, swipe feel, frosted bars, audio, typing with a phone keyboard.
- No native speaker has reviewed the helper-written content: the word list, the dialogues, the glosses, the tips rewritten in December 2026 and the 2,229 phrases added that month. A script checked that every character has a valid pinyin reading in order, and nothing else. Wrong tones that are still valid readings, neutral tones, English meanings, tier placement and the Cantonese sound bridges in tips are unchecked. Some glosses for fragments of longer words are loose guesses.
- English meanings: in December 2026 a helper model read all 3,560 phrases for English that leaves out something the Chinese says (clothes, eating, which relative). It flagged 50 and 44 were changed. It was cautious, so more loose translations may remain.
- Memory tips: in December 2026 a script removed tips that were only word glosses ("x = meaning", already shown in the word-by-word line): 78 phrases now have no tip and 494 lost trailing glosses. The app shows no tip box when the tip is empty. The remaining tips were not rewritten or re-judged one by one.
- The "Which one?" questions and explanations were written in one pass and not reviewed by a native speaker.
- 878 of the 4,010 listed words (mostly the 1,205 added last) have no example phrase yet.
- 105 phrases with a pattern note fall into none of the 163 pattern groups (one-off labels). The slot formulas, hooks and "watch out" lines were written by a helper model and not reviewed by a native speaker.
- Struggles does not rank missed patterns; they only appear in the session history.
- Dictionary: the data is CC-CEDICT (release of November 2023), not helper-written, so it is far more reliable than the rest, but the conversion is automatic. Tone changes for yī are written only at the start of a word; `赶不上` style words get bú where speech uses a neutral bu. A check against `words.js` found the same pinyin for 3,808 of 3,867 shared words; the 59 differences are almost all neutral-tone spellings, plus a few where the dictionary is probably right and the word list wrong (发小 fàxiǎo, 下载 xiàzǎi, 泄露 xièlù). The word list was not changed. Searching pinyin for a multi-word entry typed without spaces (beijingdaxue) finds nothing.
- Sentence bank: Tatoeba sentences are written by volunteers, so some are odd or not by native speakers. Their pinyin is machine-made. Run on the app's own 3,560 phrases the generator gives identical pinyin for 3,100, the same syllables with a tone or neutral-tone difference for 454 (mostly neutral-tone spelling such as shàng or shang), and different syllables for 5. So expect an occasional wrong tone, mainly on characters with two readings (调, 落, 穿着). Sentences with digits or Latin letters were left out.
- The stylesheet has no single spacing scale; later blocks override earlier ones.
- Ideas offered but not built: listening stages and typing stages in Climb, a daily challenge, situation packs.
- Pattern ideas offered in December 2026, not built yet, in suggested order:
  1. Swap-one-word drill: show a known sentence, change one slot, the learner says the new sentence. Fits inside the pattern drill.
  2. One due pattern mixed into Today's Start (today only the nudge card offers due patterns).
  3. Missed patterns ranked in Struggles, with a one-tap drill of the weakest three.
  4. Pattern of the day: one line on Today with the formula and one example with audio.

## Workflow

- Commit and push after each finished change. Open a pull request only when asked.
- Hosting: GitHub Pages for this repository. On 10 December 2026 its deployment records showed it publishing from the branch `claude/festive-wozniak-iqs865`, not `main`, so a push to `main` or to a session branch did not reach the installed app. Check the `github-pages` entries in `gh api repos/<owner>/<repo>/deployments` to see which branch is live before telling the owner to tap Update. The owner then said to push finished work to `claude/festive-wozniak-iqs865` from now on (standing permission), so push there after each finished change, keep `main` in step, and tell the owner once the deploy has succeeded.
- No model names in commits, code or files.
- Tell the owner how to get the change: redeploy the `chinese-practice` folder, open the app, tap Update. On iPhone the home screen icon only changes when the app is removed and added again (export a backup in Settings first).
