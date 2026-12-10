"""Sentence -> pinyin, using the app's word list and dict.txt for readings."""
import math, re, json, unicodedata, sys
from wordfreq import get_frequency_dict
import os
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '')
FREQ = get_frequency_dict('zh')
HAN = re.compile(r'[㐀-鿿]')
def strip(s):
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if not unicodedata.combining(c))
READ, NAME, MULTI, VERB, COMMON = {}, {}, {}, set(), set()
def load():
    for m in re.finditer(r'^\["([^"]+)", "([^"]+)"', open(APP + 'words.js', encoding='utf-8').read(), re.M):
        READ.setdefault(m.group(1), m.group(2))
    for line in open(APP + 'dict.txt', encoding='utf-8'):
        h, p, e, fl = line.rstrip('\n').split('\t')
        if not HAN.search(h) or any(c in h for c in '，·'): continue
        if len(h) == 1: MULTI.setdefault(h, []).append(p)
        if e.startswith('to ') or '; to ' in e: VERB.add(h)
        if 'n' in fl: NAME.setdefault(h, p)
        else: READ.setdefault(h, p); COMMON.add(h)
load()
# readings that follow the app's own phrases (full tones on direction words, zhīdào)
FIX = {'出来': 'chūlái', '起来': 'qǐlái', '过来': 'guòlái', '回来': 'huílái', '下来': 'xiàlái', '上来': 'shànglái', '进来': 'jìnlái',
       '过去': 'guòqù', '回去': 'huíqù', '出去': 'chūqù', '进去': 'jìnqù', '上去': 'shàngqù', '下去': 'xiàqù', '知道': 'zhīdào', '别人': 'biéren'}
READ.update(FIX)
# words that are almost always a wrong split in everyday sentences
for w in ('穿着', '地陪', '得了', '不了', '不着', '一觉', '了得', '多重', '地道', '着想', '为了让', '人为', '还给'):
    READ.pop(w, None)
READ['还给'] = 'huán gěi'
PRE = set('我 你 他 她 它 您 咱 我们 你们 他们 她们 咱们 大家 就 还 也 都 只 可 又 总 必 才 真 可能 一定 至少 恐怕 每天 今天 明天 现在 以后 看来 还是 总是 只好 非 必须 肯定 大概 也许 确实 的确 所以 因此 那 这 那么 而且 人 人们 谁 什么 的 学生 孩子 '.split())
DEG = set('很 太 非常 不 真 特别 这么 那么 多 好 快 慢 更 有点 十分 挺 比 像 一 连 最 越 极 要 了 到 出 起 上 下 住 过 完 如此 相当 有些 太多 真好 不错 怎么样 怎样 还 都 如何 正 满 远 近 高 低 早 晚 清 干 飞 直 入 开 见 着 动 及 懂 及时 清楚 厉害 漂亮 不得了 要命 要死 多么 蛮 够 那样 这样 一样 比较 跟不上'.split())
COMP = set('了 着 到 完 起 动 好 懂 下 上 住 开 见 及 过 出 清 成 惯 掉 够 饱 进 回 通 着觉 起来 出来 下去 上去 过去 过来 回来 进去 出去 下来 清楚 明白 干净 到底')
NOTV = set('我 你 他 她 它 们 也 都 还 就 才 又 再 很 太 真 并 绝 从 决 可 却 但 要 会 能 想 敢 该 是 的 得 么 这 那 我们 你们 他们 她们 而 且 或 和 跟 对 把 被 让 叫 在 因为 所以 如果 虽然 但是 可是 不过 人 谁 什么 时候 一点 根本 一直 已经 从来 永远 当然 其实 可能 肯定 一定 绝对 完全 几乎 简直 并不 毫 决不 都不 也不 还不 就不 才不 又不 再不 一个 这个 那个 事 话 钱 你的 我的 他的'.split())
def tidy(w, py):
    # app style: a measure word ge and the bu inside verb-bu-result words are neutral
    if len(w) == 2 and w[1] == '个' and w[0] in NUM | set('上下') and py.endswith('gè'): return py[:-2] + 'ge'
    if len(w) == 3 and w[1] == '不' and w[0] != '不': return py.replace('bú', 'bu').replace('bù', 'bu')
    return py
def reading(w):
    py = reading0(w)
    return tidy(w, py) if py else py
def reading0(w):
    if w in NAME and w not in COMMON and len(w) > 1: return NAME[w]
    return READ.get(w) or NAME.get(w)
def seg(run):
    n = len(run); best = [(0.0, 0)] + [(1e18, 0)] * n
    for j in range(1, n + 1):
        for L in range(1, min(6, j) + 1):
            w = run[j - L:j]
            if L > 1 and not reading(w): continue
            f = FREQ.get(w)
            c = -math.log(f) if f else (15.0 + 2 * L if L > 1 else 20.0)
            if L > 1 and w not in COMMON and w not in READ: c += 7.0  # a word known only as a name must earn its place
            c += best[j - L][0]
            if c < best[j][0]: best[j] = (c, j - L)
    out, j = [], n
    while j > 0:
        i = best[j][1]; out.append(run[i:j]); j = i
    out = out[::-1]
    # undo splits that everyday grammar makes wrong: "yí ge rén", "mǎi bu dào", "yào bu yào"
    fixed = []
    for w in out:
        prev = fixed[-1] if fixed else ''
        if w == '个人' and prev and prev[-1] in NUM: fixed += ['个', '人']
        elif len(w) >= 2 and w[0] == '不' and prev and (prev == w[1:] or w[1:].startswith(prev) or (w[1:] in COMP and prev in VERB and prev not in NOTV and len(prev) == 1)):
            fixed += ['不', w[1:]]
        else: fixed.append(w)
    return fixed
NUM = set('一二两三四五六七八九十百千万亿零〇几半数每这那哪第')
OVR = {'吓': 'xià', '咳': 'ké', '教': 'jiāo', '熨': 'yùn', '干': 'gàn', '嗯': 'ǹg', '喂': 'wèi', '哦': 'ò', '啦': 'la', '呀': 'ya', '哇': 'wa', '嘛': 'ma', '吧': 'ba', '呢': 'ne', '啊': 'a', '吗': 'ma', '的': 'de', '谁': 'shéi', '那': 'nà', '哪': 'nǎ', '都': 'dōu', '为': 'wèi', '要': 'yào', '好': 'hǎo', '看': 'kàn', '少': 'shǎo', '行': 'xíng', '会': 'huì', '和': 'hé', '没': 'méi', '把': 'bǎ', '给': 'gěi', '发': 'fā', '更': 'gèng', '累': 'lèi', '难': 'nán', '重': 'zhòng', '差': 'chà', '数': 'shù', '乐': 'lè', '空': 'kōng', '当': 'dāng', '应': 'yīng', '便': 'biàn', '背': 'bèi', '转': 'zhuǎn', '调': 'tiáo', '中': 'zhōng', '分': 'fēn', '大': 'dà', '几': 'jǐ', '号': 'hào', '答': 'dá', '结': 'jié', '假': 'jiǎ', '处': 'chù', '相': 'xiāng', '将': 'jiāng', '正': 'zhèng', '血': 'xuè', '熟': 'shú', '薄': 'báo', '落': 'luò', '色': 'sè', '她': 'tā', '他': 'tā', '它': 'tā', '是': 'shì', '在': 'zài', '有': 'yǒu', '这': 'zhè', '上': 'shàng', '下': 'xià', '说': 'shuō', '过': 'guo', '吃': 'chī', '喝': 'hē', '弹': 'tán', '藏': 'cáng', '朝': 'cháo', '省': 'shěng', '称': 'chēng', '待': 'dài', '量': 'liàng', '兴': 'xìng', '传': 'chuán', '强': 'qiáng', '挑': 'tiāo', '扫': 'sǎo', '散': 'sàn', '切': 'qiē', '担': 'dān', '钉': 'dīng', '卷': 'juǎn', '喷': 'pēn', '曲': 'qǔ', '舍': 'shě', '似': 'sì', '塞': 'sāi', '缝': 'féng', '华': 'huá', '任': 'rèn', '占': 'zhàn', '载': 'zài', '宁': 'nìng', '闷': 'mēn', '撒': 'sā', '恶': 'è', '参': 'cān', '冲': 'chōng', '创': 'chuàng', '间': 'jiān', '禁': 'jìn', '尽': 'jǐn', '角': 'jiǎo', '据': 'jù', '看': 'kàn', '壳': 'ké', '露': 'lù', '率': 'lǜ', '蒙': 'méng', '模': 'mó', '奇': 'qí', '铺': 'pū', '片': 'piàn', '圈': 'quān', '扇': 'shàn', '盛': 'chéng', '识': 'shí', '踏': 'tà', '提': 'tí', '挑': 'tiāo', '通': 'tōng', '吐': 'tǔ', '鲜': 'xiān', '校': 'xiào', '削': 'xiāo', '压': 'yā', '咽': 'yàn', '晕': 'yūn', '炸': 'zhà', '粘': 'zhān', '涨': 'zhǎng', '折': 'zhé', '钻': 'zuān', '作': 'zuò', '系': 'xì', '划': 'huá', '核': 'hé', '横': 'héng', '哄': 'hǒng', '夹': 'jiā', '降': 'jiàng', '嚼': 'jiáo', '劲': 'jìn', '卡': 'kǎ', '拉': 'lā', '俩': 'liǎ', '凉': 'liáng', '淋': 'lín', '笼': 'lóng', '绿': 'lǜ', '抹': 'mǒ', '磨': 'mó', '拧': 'nǐng', '泡': 'pào', '喷': 'pēn', '漂': 'piāo', '亲': 'qīn', '撒': 'sā', '说': 'shuō', '宿': 'sù', '挑': 'tiāo', '帖': 'tiě', '拓': 'tuò', '尾': 'wěi', '吓': 'xià', '咽': 'yàn', '饮': 'yǐn', '晕': 'yūn', '扎': 'zhā', '只': 'zhǐ', '种': 'zhǒng', '长': 'cháng', '还': 'hái', '倒': 'dào', '了': 'le', '着': 'zhe', '得': 'de', '地': 'dì', '觉': 'jué', '个': 'gè', '不': 'bù', '一': 'yī', '儿': 'ér'}
def single(ch, prev, nxt):
    p, n = (prev[-1:] if prev else ''), (nxt[:1] if nxt else '')
    if ch == '得':
        timey = prev in PRE or not prev or (len(prev) >= 2 and prev[-1] in '天晚午年月后前候上次末')
        if nxt == '了' and timey and prev: return 'dé'
        if not nxt or nxt in DEG or n in '很太不真更最越': return 'de'
        if timey: return 'děi'
        return 'de'
    if ch == '儿': return 'r' if prev else 'ér'
    if ch == '不':
        if prev and nxt and (prev == nxt or nxt.startswith(prev)): return 'bu'
        if prev and nxt in COMP and prev in VERB and prev not in NOTV and len(prev) == 1: return 'bu'
        return 'bù'
    if ch == '觉': return 'jiào' if p and p in '一个午' else 'jué'
    if ch == '个': return 'ge' if p else 'gè'
    if ch == '地': return 'de' if (prev and len(prev) >= 2 and nxt and HAN.match(nxt)) else 'dì'
    if ch == '了': return 'liǎo' if prev == '不' else 'le'
    if ch == '只': return 'zhī' if p and p in NUM else 'zhǐ'
    if ch == '长': return 'zhǎng' if n and (n in '大高出成满胖得' or (n in '了着' and prev not in ('太', '很', '真', '好', '更', '最', '那么', '这么', '多', '有点', '比较', '非常'))) else 'cháng'
    if ch == '倒': return 'dǎo' if (n and n in '了下塌闭') or (p and p in '摔跌打推绊晕病') else 'dào'
    if ch == '种': return 'zhòng' if n and n in '树花菜田草了着' and not (p and p in NUM) else 'zhǒng'
    if ch == '还': return 'huán' if (n and n in '钱书债给了') or (prev and not nxt) else 'hái'
    if ch == '系': return 'jì' if nxt in ('好', '上', '紧', '鞋带', '安全带', '领带', '扣子', '围巾') else 'xì'
    if ch == '调': return 'diào' if prev == '被' or nxt in ('到', '走', '来', '去', '货') else 'tiáo'
    if ch == '着': return 'zháo' if prev in ('睡', '找', '猜', '不', '冻') and (not n or n not in '我你他她它一') or prev == '不' else 'zhe'
    return OVR.get(ch) or READ.get(ch) or NAME.get(ch)
PUNCT = {'，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '：': ':', '；': ';', '“': '"', '”': '"', '‘': "'", '’': "'", '（': '(', '）': ')', '…': '…', '—': '-', '《': '"', '》': '"', '「': '"', '」': '"', '『': '"', '』': '"', '．': '.', '~': '~', '～': '~'}
TONE = {'̄': 1, '́': 2, '̌': 3, '̀': 4}
def first_tone(py):
    d = unicodedata.normalize('NFD', py)
    seen = False
    for i, c in enumerate(d):
        if c in TONE: return TONE[c]
        if c in 'aeiouü' : seen = True
        elif seen and c not in 'aeiouüng' : break
        elif seen and c in 'ng' and i + 1 < len(d) and d[i + 1] in 'aeiouü': break
    return 0
def retone(py, t):
    d = unicodedata.normalize('NFD', py)
    for c in TONE: d = d.replace(c, '', 1) if c in d else d
    # put the mark back on the first vowel group
    low = d.lower()
    i = low.index('a') if 'a' in low else low.index('e') if 'e' in low else low.index('o') if 'ou' in low else max(low.rfind(v) for v in 'iouü')
    m = {1: '̄', 2: '́', 3: '̌', 4: '̀'}[t]
    return unicodedata.normalize('NFC', d[:i + 1] + m + d[i + 1:])
def convert(s):
    """Returns (pinyin, ok). ok False when a character has no reading."""
    toks = []  # (kind, text) kind: w word, p punct, o other
    for part in re.findall(r'[㐀-鿿]+|[A-Za-z0-9][A-Za-z0-9\'.\-]*|\s+|.', s):
        if HAN.match(part): toks += [('w', w) for w in seg(part)]
        elif part.strip() == '': continue
        elif part in PUNCT: toks.append(('p', PUNCT[part]))
        elif re.match(r'[A-Za-z0-9]', part): toks.append(('o', part))
        else: toks.append(('p', part))
    out = []
    for k, (kind, w) in enumerate(toks):
        if kind != 'w': out.append([kind, w, w]); continue
        prev = toks[k - 1][1] if k and toks[k - 1][0] == 'w' else ''
        nxt = toks[k + 1][1] if k + 1 < len(toks) and toks[k + 1][0] == 'w' else ''
        py = single(w, prev, nxt) if len(w) == 1 else reading(w)
        if not py: return None, False
        if w == '儿' and py == 'r' and out and out[-1][0] == 'w':
            out[-1][1] += w; out[-1][2] += 'r'; continue
        out.append(['w', w, py])
    # tone changes of bu and yi across words
    for k, t in enumerate(out):
        if t[0] != 'w' or len(t[1]) != 1 or t[1] not in '不一' or t[2] == 'bu': continue
        nx = out[k + 1] if k + 1 < len(out) and out[k + 1][0] == 'w' else None
        if not nx: continue
        nt = first_tone(nx[2])
        if nx[1][0] == '个' : nt = 4
        if t[1] == '不' and nt == 4: t[2] = 'bú'
        if t[1] == '一':
            pv = out[k - 1][1][-1] if k and out[k - 1][0] == 'w' else ''
            if (pv and pv in '第十百千万零〇初周') or nx[1][0] in '一二三四五六七八九十百千万亿月号日' : continue
            if nt == 4: t[2] = 'yí'
            elif nt in (1, 2, 3): t[2] = 'yì'
    res = ''
    quote_open = False
    for kind, w, py in out:
        if kind == 'p':
            if py == '"':
                res += (' "' if not quote_open else '"'); quote_open = not quote_open
            elif py in '(': res += ' ('
            else: res += py
        else:
            if res and not res.endswith(('"', '(')) or (res.endswith('"') and not quote_open): res += ' '
            res += py
    res = re.sub(r'\s+', ' ', res).strip()
    res = re.sub(r'^(["(]?)(\w)', lambda m: m.group(1) + m.group(2).upper(), res)
    res = re.sub(r'([.?!] )(\w)', lambda m: m.group(1) + m.group(2).upper(), res)
    return res, True
