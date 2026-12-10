#!/usr/bin/env python3
"""Render the app's sound effects into sounds/*.mp3.

Every sound is synthesised here from scratch: struck bars (marimba and
glockenspiel, with the inharmonic modes of a real bar), a soft wooden tap,
pitched water-drop pops and airy swishes. One key (C major) and one small
palette, so the sounds work as a family.

Run inside chinese-practice:  python3 tools/make_sounds.py
Needs numpy and ffmpeg with libmp3lame. The output is deterministic (seeded).
"""
import math
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
SEED = 20261210
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "sounds")
BITRATE = "96k"

# note names to frequency (equal temperament, A4 = 440)
NAMES = {"C": -9, "D": -7, "E": -5, "F": -4, "G": -2, "A": 0, "B": 2}


def hz(name):
    """'C5', 'G#4' and the like."""
    base, octv = name[0], int(name[-1])
    semi = NAMES[base] + (1 if "#" in name else 0) + 12 * (octv - 4)
    return 440.0 * 2 ** (semi / 12)


rng = np.random.default_rng(SEED)


# ---------------------------------------------------------------- filters
def biquad(x, kind, fc, q=0.707, gain_db=0.0):
    """RBJ cookbook biquad, direct form I. Short signals, so a plain loop is fine."""
    w0 = 2 * math.pi * fc / SR
    cw, sw = math.cos(w0), math.sin(w0)
    alpha = sw / (2 * q)
    a = 10 ** (gain_db / 40)
    if kind == "lp":
        b0, b1, b2 = (1 - cw) / 2, 1 - cw, (1 - cw) / 2
        a0, a1, a2 = 1 + alpha, -2 * cw, 1 - alpha
    elif kind == "hp":
        b0, b1, b2 = (1 + cw) / 2, -(1 + cw), (1 + cw) / 2
        a0, a1, a2 = 1 + alpha, -2 * cw, 1 - alpha
    elif kind == "bp":
        b0, b1, b2 = alpha, 0.0, -alpha
        a0, a1, a2 = 1 + alpha, -2 * cw, 1 - alpha
    elif kind == "hs":
        sq = 2 * math.sqrt(a) * alpha
        b0 = a * ((a + 1) + (a - 1) * cw + sq)
        b1 = -2 * a * ((a - 1) + (a + 1) * cw)
        b2 = a * ((a + 1) + (a - 1) * cw - sq)
        a0 = (a + 1) - (a - 1) * cw + sq
        a1 = 2 * ((a - 1) - (a + 1) * cw)
        a2 = (a + 1) - (a - 1) * cw - sq
    else:
        raise ValueError(kind)
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0
    y = np.empty_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x.tolist()):
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o
        y[i] = o
    return y


def sweep_bp(x, fc, q):
    """State variable band-pass with a moving centre frequency (fc is an array)."""
    y = np.empty_like(x)
    lo = bp = 0.0
    damp = 1.0 / q
    for i, v in enumerate(x.tolist()):
        f = 2 * math.sin(math.pi * min(fc[i], SR / 6) / SR)
        hi = v - lo - damp * bp
        bp += f * hi
        lo += f * bp
        y[i] = bp
    return y


def end_fade(y, ms=40):
    """Every note fades to zero at its end, so cutting it to length never clicks."""
    k = min(len(y) // 2, int(SR * ms / 1000))
    y[-k:] *= np.cos(0.5 * math.pi * np.arange(k) / k) ** 2
    return y


def noise(n):
    return rng.standard_normal(n)


def secs(n):
    return np.arange(n) / SR


# ---------------------------------------------------------------- instruments
MARIMBA = dict(ratios=(1.0, 3.93, 9.2), amps=(1.0, 0.28, 0.07), tdiv=(1.0, 3.6, 9.0))
# a bar damped by a soft hand: more of the second mode, so small phone speakers still carry it
MUTED = dict(ratios=(1.0, 3.93, 9.2), amps=(1.0, 0.5, 0.08), tdiv=(1.0, 2.6, 7.0))
GLOCK = dict(ratios=(1.0, 2.756, 5.404, 8.933), amps=(1.0, 0.22, 0.08, 0.03), tdiv=(1.0, 3.0, 7.0, 12.0))


def bar(f, vel=1.0, tau=None, kind=MARIMBA, mallet=1.0, length=None, body=0.18):
    """One struck bar: decaying inharmonic modes, a mallet noise burst and a little resonator tube."""
    f *= 2 ** (rng.normal(0, 3) / 1200)  # a few cents of detune, like real tuning
    vel *= 1 + rng.normal(0, 0.04)
    if tau is None:
        tau = min(0.55, 0.36 * math.sqrt(523.25 / f))
    n = int(SR * (length or tau * 6))
    t = secs(n)
    y = np.zeros(n)
    bright = vel ** 1.6
    for r, a, d in zip(kind["ratios"], kind["amps"], kind["tdiv"]):
        fr = f * r
        if fr > 15000:
            continue
        amp = a * (1 if r == 1.0 else bright)
        y += amp * np.sin(2 * math.pi * fr * t + rng.uniform(0, 0.3)) * np.exp(-t / (tau / d))
    # resonator tube: same pitch, swells in over a few ms and rings a little longer
    if body:
        y += body * np.sin(2 * math.pi * f * 1.0006 * t) * (1 - np.exp(-t / 0.006)) * np.exp(-t / (tau * 1.25))
    # soft attack, about one millisecond
    y *= 1 - np.exp(-t / 0.0007)
    # mallet: a very short low-passed noise burst
    m = min(n, int(SR * 0.012))
    burst = noise(m) * np.exp(-secs(m) / 0.0014)
    burst = biquad(burst, "lp", min(9000, f * 3.2 * (0.6 + 0.4 * vel)), 0.6)
    y[:m] += 0.22 * mallet * vel * burst
    return end_fade(vel * y)


def wood(f, vel=1.0, length=0.07):
    """A soft wooden tap: a small block with fast decaying modes and a felt thump."""
    f *= 2 ** (rng.normal(0, 4) / 1200)
    n = int(SR * length)
    t = secs(n)
    y = np.zeros(n)
    for r, a, tau in ((1.0, 1.0, 0.016), (2.57, 0.35, 0.007), (4.1, 0.12, 0.004)):
        y += a * np.sin(2 * math.pi * f * r * t) * np.exp(-t / tau)
    y += 0.55 * np.sin(2 * math.pi * f * 0.24 * t) * np.exp(-t / 0.011)  # body
    y *= 1 - np.exp(-t / 0.0005)
    m = int(SR * 0.008)
    burst = biquad(noise(m) * np.exp(-secs(m) / 0.001), "bp", f * 1.8, 1.2)
    y[:m] += 0.35 * burst
    return end_fade(vel * y, 15)


def drop(f0, rise=0.7, tau=0.022, vel=1.0, length=0.09, down=False):
    """A pitched water-drop pop. The pitch glides up (or down) as it fades, like a real bubble."""
    n = int(SR * length)
    t = secs(n)
    glide = 1 + rise * (1 - np.exp(-t / 0.018))
    if down:
        glide = 1 / glide
    freq = f0 * glide
    ph = 2 * math.pi * np.cumsum(freq) / SR
    env = (1 - np.exp(-t / 0.0015)) * np.exp(-t / tau)
    y = (np.sin(ph) + 0.12 * np.sin(2 * ph)) * env
    m = int(SR * 0.004)
    y[:m] += 0.05 * biquad(noise(m), "hp", 2500) * np.exp(-secs(m) / 0.0008)
    return end_fade(vel * y, 20)


def swish(dur, f_from, f_to, vel=1.0, q=1.6, peak_at=0.6):
    """Airy swish: noise through a band-pass whose centre moves, with a soft swell and fade."""
    n = int(SR * dur)
    t = np.linspace(0, 1, n)
    fc = f_from * (f_to / f_from) ** t
    y = sweep_bp(noise(n), fc, q)
    # asymmetric bell envelope
    env = np.where(t < peak_at, np.sin(0.5 * math.pi * t / peak_at) ** 2,
                   np.cos(0.5 * math.pi * (t - peak_at) / (1 - peak_at)) ** 2)
    y = y * env
    return vel * y / (np.max(np.abs(y)) + 1e-9)


def chirp(f0, length=0.3, vel=1.0):
    """The cat: a springy, rounded chirp. Pitch springs up, overshoots and wobbles to rest."""
    n = int(SR * length)
    t = secs(n)
    contour = 1 + 0.55 * (1 - np.exp(-t / 0.018)) + 0.09 * np.exp(-t / 0.07) * np.sin(2 * math.pi * 17 * t)
    ph = 2 * math.pi * np.cumsum(f0 * contour) / SR
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.075)
    y = (np.sin(ph) + 0.22 * np.sin(2 * ph + 0.4) + 0.06 * np.sin(3 * ph)) * env
    return end_fade(vel * y)


# ---------------------------------------------------------------- mixing helpers
def mix(parts, extra=0.0):
    """parts: list of (start seconds, signal). Adds a few ms of human looseness except on the first."""
    end = 0
    placed = []
    for k, (start, sig) in enumerate(parts):
        if k and start > 0:
            start = max(0.0, start + rng.normal(0, 0.0035))
        i = int(round(start * SR))
        placed.append((i, sig))
        end = max(end, i + len(sig))
    y = np.zeros(end + int(extra * SR))
    for i, sig in placed:
        y[i:i + len(sig)] += sig
    return y


def conv(a, b):
    n = len(a) + len(b) - 1
    size = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, size) * np.fft.rfft(b, size), size)[:n]


def room(y, wet=0.18, length=0.13):
    """A small synthetic room: a few early reflections and a short decaying noise tail."""
    n = int(SR * length)
    ir = np.zeros(n)
    for ms, g in ((6.3, 0.30), (9.7, 0.25), (13.1, 0.2), (17.9, 0.16), (23.3, 0.12), (29.5, 0.09)):
        ir[int(ms * SR / 1000)] += g * rng.choice((-1, 1))
    t = secs(n)
    tail = noise(n) * np.exp(-t / 0.035) * (t > 0.012)
    tail = biquad(tail, "lp", 3500)
    ir += 0.05 * tail
    out = np.concatenate([y, np.zeros(n)])
    c = conv(y, ir)
    out[: len(c)] += wet * c
    return out


def finish(y, lp=9000.0, drive=1.3, wet=0.18, trim_db=-48.0):
    """Common chain: room, gentle saturation, low-pass, DC removal, tight trim and clean fades."""
    if wet:
        y = room(y, wet)
    y = y / (np.max(np.abs(y)) + 1e-12)
    y = np.tanh(drive * y) / math.tanh(drive)
    y = biquad(y, "lp", lp, 0.6)
    y = biquad(y, "hp", 35, 0.6)
    # trim the tail where it falls trim_db below the peak (10 ms envelope)
    env = np.convolve(np.abs(y), np.ones(441) / 441, mode="same")
    above = np.nonzero(env > np.max(env) * 10 ** (trim_db / 20))[0]
    y = y[: min(len(y), above[-1] + 1)]
    fade_in = int(SR * 0.0008)
    y[:fade_in] *= np.sin(0.5 * math.pi * np.arange(fade_in) / fade_in) ** 2
    fade_out = min(len(y) // 3, int(SR * 0.03))
    y[-fade_out:] *= np.cos(0.5 * math.pi * np.arange(fade_out) / fade_out) ** 2
    y -= np.mean(y) * np.hanning(len(y)) / np.mean(np.hanning(len(y)))  # remove any DC left, without a step
    return y


# ---------------------------------------------------------------- loudness
def loudness(y):
    """Short-term level in dB: loudest 100 ms window after a K-weighting style pre-filter."""
    k = biquad(biquad(y, "hs", 1500, 0.707, 4.0), "hp", 60, 0.5)
    w = int(SR * 0.1)
    p = np.concatenate([k ** 2, np.zeros(w)])
    c = np.cumsum(p)
    ms = (c[w:] - c[:-w]) / w
    return 10 * math.log10(np.max(ms) + 1e-12)


TARGET_DB = -16.5
PEAK_MAX = 10 ** (-1.5 / 20)  # leave room for the encoder; the decoded files peak below -1 dBFS


def normalise(y):
    y = y * 10 ** ((TARGET_DB - loudness(y)) / 20)
    peak = np.max(np.abs(y))
    if peak > PEAK_MAX:
        y *= PEAK_MAX / peak
    return y


# ---------------------------------------------------------------- the sounds
def s_tap():
    return finish(wood(1050, 0.9, 0.07), lp=6500, wet=0.05, trim_db=-36)


def s_pick():
    return finish(mix([(0, drop(1250, 0.55, 0.016, 1.0, 0.07))]), lp=8000, wet=0.05, trim_db=-38)


def s_flip():
    sw = swish(0.13, 900, 3200, 0.55, q=1.3, peak_at=0.55)
    return finish(mix([(0, sw), (0.095, wood(700, 0.55, 0.06))]), lp=7500, wet=0.1)


def s_next():
    return finish(mix([(0, swish(0.1, 1100, 2600, 0.5, q=1.5)), (0.075, wood(1180, 0.45, 0.05))]), lp=7500, wet=0.08)


def s_prev():
    return finish(mix([(0, swish(0.1, 2600, 1100, 0.5, q=1.5)), (0.075, wood(880, 0.45, 0.05))]), lp=7500, wet=0.08)


def s_open():
    return finish(mix([(0, swish(0.14, 500, 1900, 0.4, q=1.2)), (0.07, drop(880, 0.45, 0.025, 0.8, 0.09))]), lp=7000, wet=0.1)


def s_close():
    return finish(mix([(0, drop(1300, 0.45, 0.022, 0.8, 0.08, down=True)), (0.01, swish(0.13, 1900, 500, 0.4, q=1.2, peak_at=0.35))]), lp=7000, wet=0.1)


def toggle(f):
    return finish(mix([(0, drop(f, 0.35, 0.02, 1.0, 0.08)), (0, 0.4 * wood(f * 0.75, 0.6, 0.05))]), lp=8000, wet=0.08)


def s_on():
    return toggle(hz("A5"))


def s_off():
    return toggle(hz("E5"))


def s_pair():
    return finish(mix([(0, drop(hz("E6") * 0.66, 0.5, 0.02, 0.6, 0.08)), (0.012, bar(hz("E6"), 0.75, tau=0.11, length=0.35))]))


def s_ok():
    return finish(mix([
        (0, bar(hz("G5"), 0.82, tau=0.16, length=0.4)),
        (0.075, bar(hz("C6"), 1.0, tau=0.17, length=0.45)),
        (0.08, 0.13 * bar(hz("C7"), 0.7, tau=0.2, kind=GLOCK, mallet=0.3, length=0.45, body=0)),
    ]))


def s_bad():
    # muted, low and short: a soft fall, never a buzzer
    return finish(mix([
        (0, bar(hz("G4"), 0.7, tau=0.1, kind=MUTED, mallet=0.5, length=0.35)),
        (0.115, bar(hz("E4"), 0.62, tau=0.15, kind=MUTED, mallet=0.5, length=0.5)),
    ]), lp=3000, drive=1.1, wet=0.14)


def s_start():
    return finish(mix([
        (0, bar(hz("C5"), 0.65, tau=0.18, length=0.4)),
        (0.09, bar(hz("G5"), 0.8, tau=0.2, length=0.55)),
    ]))


def chord(names, at, vel, tau, spread=0.009, length=1.2):
    return [(at + k * spread, bar(hz(n), vel * (0.92 if k else 1.0), tau=tau, length=length)) for k, n in enumerate(names)]


def s_done():
    parts = [
        (0, bar(hz("C5"), 0.75, tau=0.14, length=0.4)),
        (0.085, bar(hz("E5"), 0.8, tau=0.14, length=0.4)),
        (0.17, bar(hz("G5"), 0.85, tau=0.15, length=0.4)),
    ] + chord(["C5", "E5", "G5", "C6"], 0.265, 0.62, 0.32)
    parts.append((0.27, 0.12 * bar(hz("C7"), 0.7, tau=0.4, kind=GLOCK, mallet=0.3, length=1.0, body=0)))
    return finish(mix(parts))


def s_perfect():
    parts = [
        (0, bar(hz("E5"), 0.75, tau=0.13, length=0.4)),
        (0.075, bar(hz("G5"), 0.8, tau=0.13, length=0.4)),
        (0.15, bar(hz("C6"), 0.85, tau=0.14, length=0.4)),
        (0.225, bar(hz("E6"), 0.9, tau=0.16, length=0.4)),
    ] + chord(["C5", "G5", "C6", "E6"], 0.32, 0.6, 0.33)
    for k, n in enumerate(["G6", "C7", "E7"]):
        parts.append((0.36 + 0.06 * k, (0.16 - 0.03 * k) * bar(hz(n), 0.7, tau=0.35, kind=GLOCK, mallet=0.3, length=0.9, body=0)))
    return finish(mix(parts))


def s_goal():
    # the biggest moment: a quick run up, a full chord, and a glockenspiel sparkle on top
    parts = [(0.065 * k, bar(hz(n), 0.72 + 0.06 * k, tau=0.13, length=0.4)) for k, n in enumerate(["C5", "E5", "G5", "C6"])]
    parts += chord(["C4", "G4", "C5", "E5", "G5", "C6", "E6"], 0.29, 0.6, 0.34, spread=0.007, length=1.15)
    for k, n in enumerate(["G6", "C7", "E7", "G7", "C7"]):
        parts.append((0.33 + 0.07 * k, (0.2 - 0.025 * k) * bar(hz(n), 0.7, tau=0.4, kind=GLOCK, mallet=0.25, length=0.9, body=0)))
    return finish(mix(parts), wet=0.22, trim_db=-44)


def s_streak():
    # a small sparkle that answers the right-answer sound at 3, 5 and 10 in a row
    parts = [(0.055 * k, (0.5 + 0.08 * k) * bar(hz(n), 0.7, tau=0.22, kind=GLOCK, mallet=0.3, length=0.6, body=0))
             for k, n in enumerate(["E6", "G6", "C7"])]
    parts.append((0.11, 0.5 * bar(hz("C6"), 0.7, tau=0.2, length=0.5)))
    return finish(mix(parts), lp=8500)


def s_stage():
    parts = [(0.055 * k, bar(hz(n), 0.7 + 0.05 * k, tau=0.12, length=0.35)) for k, n in enumerate(["C5", "D5", "E5", "G5"])]
    parts += chord(["E5", "G5", "C6"], 0.23, 0.75, 0.3)
    parts.append((0.24, 0.14 * bar(hz("C7"), 0.7, tau=0.35, kind=GLOCK, mallet=0.3, length=0.9, body=0)))
    return finish(mix(parts))


def s_over():
    # Climb ends: three soft notes walking down, warm and unhurried
    parts = [
        (0, bar(hz("G4"), 0.62, tau=0.2, kind=MUTED, mallet=0.5, length=0.5)),
        (0.16, bar(hz("E4"), 0.58, tau=0.22, kind=MUTED, mallet=0.5, length=0.5)),
        (0.32, bar(hz("C4"), 0.6, tau=0.36, kind=MUTED, mallet=0.5, length=0.9)),
    ]
    return finish(mix(parts), lp=3200, drive=1.1, wet=0.16)


def s_pet():
    return finish(mix([(0, chirp(720, 0.3)), (0.02, 0.25 * bar(hz("E6"), 0.5, tau=0.08, mallet=0.2, length=0.25, body=0))]), lp=6500, wet=0.1)


SOUNDS = {
    "tap": s_tap, "pick": s_pick, "flip": s_flip, "next": s_next, "prev": s_prev, "open": s_open, "close": s_close,
    "on": s_on, "off": s_off, "pair": s_pair, "ok": s_ok, "bad": s_bad, "start": s_start, "done": s_done,
    "perfect": s_perfect, "goal": s_goal, "streak": s_streak, "stage": s_stage, "over": s_over, "pet": s_pet,
}


def write_wav(path, y):
    pcm = np.clip(np.round(y * 32767), -32768, 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".mp3"):
            os.remove(os.path.join(OUT, f))
    keep_wav = "--wav" in sys.argv
    with tempfile.TemporaryDirectory() as tmp:
        for name, fn in SOUNDS.items():
            y = normalise(fn())
            wav = os.path.join(tmp, name + ".wav")
            write_wav(wav, y)
            if keep_wav:
                write_wav(os.path.join(OUT, name + ".wav"), y)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-ac", "1", "-ar", str(SR), "-codec:a", "libmp3lame",
                            "-b:a", BITRATE, "-map_metadata", "-1", "-id3v2_version", "0", "-write_id3v1", "0",
                            os.path.join(OUT, name + ".mp3")], check=True)
            print("%-8s %5.0f ms" % (name, 1000 * len(y) / SR))


if __name__ == "__main__":
    main()
