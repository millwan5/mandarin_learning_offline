#!/usr/bin/env python3
"""Build sentences.txt for the Sentences side of the Dictionary screen.

    pip install wordfreq opencc-python-reimplemented
    python3 tools/make_sentences.py path/to/sentences.json

Source: Tatoeba (https://tatoeba.org) Mandarin and English sentence pairs, licence CC BY 2.0 FR.
The JSON is a list of [chinese id, chinese, english id, english], as shipped in the npm package
"tatoeba-sentence-pairs-in-mandarin-chinese-english". Run make_dict.py first: readings come from
words.js and dict.txt.

Tatoeba has no pinyin, so it is generated here (pinyin.py): split each sentence into words, look
each word up, then apply rules for the characters that change reading by context (de/dei, le/liao,
zhe/zhao, bu, yi and so on). Checked against the app's own 3,560 phrases the result has the same
syllables in 99.4% of them and identical tones in 86%; nearly all the tone differences are
neutral-tone spellings. It is still machine-made pinyin: expect an occasional wrong tone.

Each output line: characters <tab> pinyin <tab> English <tab> flags
  flags = level digit (1 easy words and short, 2 everyday, 3 harder), then q for a question.
Lines are sorted easiest and shortest first.
"""
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pinyin as pyn  # noqa: E402
from opencc import OpenCC  # noqa: E402

BLOCK = re.compile(r"\b(fuck|shit|sex|sexual|rape|raped|porn|whore|bitch|nigger|suicide|penis|vagina|masturbat\w*|condom|prostitut\w*)\b", re.I)
HAN = re.compile(r"[㐀-鿿]")


def main(src):
    t2s = OpenCC("t2s")
    app = set(re.findall(r'"hanzi": "([^"]+)"', open("phrases.js", encoding="utf-8").read()))
    best = {}
    for _, zh, _, en in json.load(open(src, encoding="utf-8")):
        zh = t2s.convert(zh.strip()).replace(",", "，").replace("?", "？").replace("!", "！")
        en = re.sub(r"\s+", " ", en.strip())
        n = len(HAN.findall(zh))
        if n < 2 or n > 24 or len(en) > 110 or "\t" in zh + en or re.search(r"[A-Za-z0-9０-９]", zh) or BLOCK.search(en) or zh in app:
            continue
        if zh not in best or len(en) < len(best[zh]):
            best[zh] = en
    rows, skipped = [], 0
    for zh, en in best.items():
        py, ok = pyn.convert(zh)
        if not ok:
            skipped += 1
            continue
        words = [w for part in HAN.findall(zh) and re.findall(r"[㐀-鿿]+", zh) for w in pyn.seg(part)]
        rare = min((math.log10(pyn.FREQ[w]) + 9 if pyn.FREQ.get(w) else 0) for w in words)
        n = len(HAN.findall(zh))
        level = 1 if rare >= 5 and n <= 10 else 2 if rare >= 4 and n <= 16 else 3
        flags = str(level) + ("q" if zh.rstrip("”\"").endswith("？") else "")
        rows.append((level, n, py.lower(), "\t".join((zh, py, en, flags))))
    rows.sort()
    with open("sentences.txt", "w", encoding="utf-8", newline="\n") as out:
        out.write("\n".join(r[3] for r in rows))
    print(len(best), "unique sentences ->", len(rows), "written,", skipped, "skipped (a character had no reading)")


if __name__ == "__main__":
    main(sys.argv[1])
