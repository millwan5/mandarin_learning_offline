#!/usr/bin/env python3
"""Build dict.txt for the Dictionary screen from CC-CEDICT.

    pip install wordfreq
    python3 tools/make_dict.py path/to/cedict_1_0_ts_utf-8_mdbg.txt

CC-CEDICT (https://cc-cedict.org, published by MDBG) is licensed CC BY-SA 4.0,
so dict.txt carries the same licence. Get the source file from
https://www.mdbg.net/chinese/dictionary?page=cc-cedict

Each output line: characters <tab> pinyin <tab> English <tab> flags
  flags = one digit (how common, 0 rare to 8 very common), then optional letters:
          n = name or place, i = idiom or saying.
Lines are sorted most common first, so the app can stop early and rank by position.

What this script changes compared with the source:
  - simplified characters only; entries that differ only in traditional form are merged
  - numbered pinyin becomes tone marks, syllables of one word are joined (péngyou)
  - the spoken tone change of bù is written (bú shì); for yī it is written only where
    the rule is safe (see sandhi()), otherwise the dictionary tone is kept
  - cross references keep their pinyin and drop the characters
  - entries that are only "variant of ..." are left out
"""
import math
import re
import sys
import unicodedata

from wordfreq import get_frequency_dict

MARKS = {1: "\u0304", 2: "\u0301", 3: "\u030c", 4: "\u0300"}
SYL = re.compile(r"^([A-Za-z\u00fc\u00dc:]+)([1-5])$")
NUMERALS = set("一二三四五六七八九十百千万亿零〇两")
# after these, 一 is an ordinal ("first ...") and keeps its dictionary tone
ORDINAL_NEXT = set("月日号流等级楼战氧班")
YI_KEEP = {"一年级", "一把手", "一年生"}


def fold(s):
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if c.isalpha() and not unicodedata.combining(c))


def mark(syl, tone):
    """ma + 3 -> mǎ"""
    s = syl.replace("u:", "ü").replace("U:", "Ü").replace("v", "ü")
    if tone not in MARKS:
        return s
    low = s.lower()
    if "a" in low:
        i = low.index("a")
    elif "e" in low:
        i = low.index("e")
    elif "ou" in low:
        i = low.index("o")
    else:
        idx = [k for k, c in enumerate(low) if c in "iouü"]
        i = idx[-1] if idx else len(s) - 1  # m2, ng4: the mark sits on the last letter
    return unicodedata.normalize("NFC", s[: i + 1] + MARKS[tone] + s[i + 1:])


def parse(pin):
    """'ni3 hao3' -> [('ni', 3), ('hao', 3)]; other tokens come back as (text, None)."""
    out = []
    for tok in pin.split():
        m = SYL.match(tok)
        out.append((m.group(1), int(m.group(2))) if m else (tok, None))
    return out


def join(sylls, breaks=None):
    """Join syllables into words. A new word starts at a capital, at a non-syllable token,
    and at every index in `breaks`."""
    words, cur = [], ""
    for k, (s, t) in enumerate(sylls):
        if t is None:
            if cur:
                words.append(cur)
                cur = ""
            if s in ",·":
                if words and s == ",":
                    words[-1] += ","
                continue
            words.append(s)
            continue
        m = mark(s, t)
        new = bool(cur) and (s[0].isupper() or (breaks and k in breaks))
        if new:
            words.append(cur)
            cur = ""
        if cur and m[0].lower() in "aeoāáǎàēéěèōóǒò":
            cur += "'"
        cur += m
    if cur:
        words.append(cur)
    return " ".join(words)


def sandhi(hz, sylls, pieces):
    """Write the spoken tone of 不 and 一. Only when characters and syllables line up."""
    if len(hz) != len(sylls) or any(t is None for _, t in sylls):
        return sylls
    starts = set()
    k = 0
    for p in pieces:
        if len(p) >= 2:
            starts.add(k)
        k += len(p)
    out = list(sylls)
    for i, ch in enumerate(hz[:-1]):
        if ch == "一" and i and hz[i - 1] in "不这那哪每同另":
            starts.add(i)
        s, t = out[i]
        nt = sylls[i + 1][1]
        if ch == "不" and s.lower() == "bu" and t == 4 and nt == 4:
            out[i] = (s, 2)
        elif ch == "一" and s.lower() == "yi" and t == 1 and i in starts and hz not in YI_KEEP:
            nxt = hz[i + 1]
            if nxt in NUMERALS or nxt in ORDINAL_NEXT or all(c in NUMERALS for c in hz):
                continue
            if nt == 4:
                out[i] = (s, 2)
            elif nt in (1, 2, 3):
                out[i] = (s, 4)
    return out


def segment(hz, freq, heads):
    """Split a long entry into likely words (most probable split, pieces of 1 to 4)."""
    n = len(hz)
    if n < 4:
        return [hz]
    best = [(0.0, 0)] + [(1e18, 0)] * n
    for j in range(1, n + 1):
        for L in range(1, min(4, j) + 1):
            if L == n:
                continue
            w = hz[j - L:j]
            f = freq.get(w)
            if f:
                c = -math.log(f)
            elif L > 1 and w in heads:
                c = 16.0
            elif L == 1:
                c = 22.0
            else:
                continue
            c += best[j - L][0]
            if c < best[j][0]:
                best[j] = (c, j - L)
    out, j = [], n
    while j > 0:
        i = best[j][1]
        out.append(hz[i:j])
        j = i
    return out[::-1]


REF1 = re.compile(r"[^\s\[\]/;:,()|]+\|[^\s\[\]/;:,()|]+\[([^\]]+)\]")
REF2 = re.compile(r"[\u3400-\u9fff\u00b7]+\[([^\]]+)\]")
REF3 = re.compile(r"\[([A-Za-z:\u00fc]+[1-5](?: [A-Za-z:\u00fc]+[1-5])*)\]")
BARE = re.compile(r"[\u3400-\u9fff]+\|([\u3400-\u9fff]+)")


def clean_def(d):
    conv = lambda m: join(parse(m.group(1)))
    d = REF1.sub(conv, d)
    d = REF2.sub(conv, d)
    d = REF3.sub(conv, d)
    d = BARE.sub(r"\1", d)
    d = d.replace("CL:", "measure word: ")
    return re.sub(r"\s+", " ", d).strip()


VARIANT = re.compile(r"^(old |archaic |ancient |Japanese |erhua |Taiwan )?variant of ")
LINE = re.compile(r"^(\S+) (\S+) \[([^\]]*)\] /(.*)/\s*$")


def main(src):
    freq = get_frequency_dict("zh")
    raw = []
    for line in open(src, encoding="utf-8"):
        if line.startswith("#"):
            continue
        m = LINE.match(line)
        if m:
            raw.append((m.group(2), m.group(3), m.group(4)))
    heads = {h for h, _, _ in raw}

    merged, order = {}, []
    for hz, pin, defs in raw:
        senses = [clean_def(s) for s in defs.split("/") if s.strip()]
        senses = [s for s in senses if s]
        if not senses or all(VARIANT.match(s) for s in senses):
            continue
        sylls = parse(pin)
        pieces = segment(hz, freq, heads)
        breaks = set()
        if len(hz) == len(sylls) and len(pieces) > 1:
            k = 0
            for p in pieces[:-1]:
                k += len(p)
                breaks.add(k)
        elif len(hz) != len(sylls) and len(sylls) > 3:
            breaks = set(range(1, len(sylls)))
        py = join(sandhi(hz, sylls, pieces), breaks)
        key = (hz, py)
        if key not in merged:
            merged[key] = []
            order.append(key)
        for s in senses:
            if s not in merged[key]:
                merged[key].append(s)

    # A character with several readings: the everyday one keeps the frequency, the others sink.
    # The everyday reading is the one in the app's own word list, else the one with the longest entry.
    course = {}
    try:
        for m in re.finditer(r'^\["([^"]+)", "([^"]+)"', open("words.js", encoding="utf-8").read(), re.M):
            course[m.group(1)] = fold(m.group(2))
    except OSError:
        pass
    main_py = {}
    for hz, py in order:
        size = sum(len(x) for x in merged[(hz, py)]) + (10 ** 6 if course.get(hz) == fold(py) and py[:1].islower() else 0)
        if hz not in main_py or size > main_py[hz][0]:
            main_py[hz] = (size, py)

    rows = []
    for hz, py in order:
        senses = merged[(hz, py)]
        en = "; ".join(senses)
        f = freq.get(hz, 0)
        name = py[:1].isupper()
        if main_py[hz][1] != py:
            f *= 0.001
        # a surname reading of a common character is not itself common
        if name and len(hz) == 1:
            f = min(f, 1e-6)
        band = max(0, min(8, int(math.log10(f) + 9))) if f else 0
        flags = str(band)
        if name:
            flags += "n"
        if "(idiom" in en or "proverb" in en or "(saying" in en:
            flags += "i"
        rows.append((-f, len(hz), py.lower(), "\t".join((hz, py, en, flags))))
    rows.sort()
    with open("dict.txt", "w", encoding="utf-8", newline="\n") as out:
        out.write("\n".join(r[3] for r in rows))
    print(len(raw), "source entries ->", len(rows), "written to dict.txt")


if __name__ == "__main__":
    main(sys.argv[1])
