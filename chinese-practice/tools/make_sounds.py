#!/usr/bin/env python3
"""Render the app's sound effects into sounds/*.mp3.

Every sound is synthesised here from scratch, in four families:
- squish: a soft, rounded press (a quick low "blup" with a little wet texture) for taps,
  chips, switches, sheets opening, pairs and petting the cat;
- knock: one soft muted knock, like a fingertip on a small wooden box, for page turns,
  card flips and sheets closing;
- chime: small melodic bell notes in C major for right answers and good moments;
- sad trumpet: a muted brass "wah wah" falling by semitones for a miss and for game over.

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
# a bar struck with a felt mallet and damped by the hand: the upper modes are weak and die fast
FELT = dict(ratios=(1.0, 3.93, 9.2), amps=(1.0, 0.2, 0.02), tdiv=(1.0, 4.5, 12.0))


def bar(f, vel=1.0, tau=0.15, length=None, body=0.15):
    """One muted bar note: decaying modes, a soft felt thud at the strike and a little resonator."""
    f *= 2 ** (rng.normal(0, 3) / 1200)  # a few cents of detune, like real tuning
    vel *= 1 + rng.normal(0, 0.04)
    n = int(SR * (length or tau * 5))
    t = secs(n)
    y = np.zeros(n)
    for r, a, d in zip(FELT["ratios"], FELT["amps"], FELT["tdiv"]):
        y += a * (1 if r == 1.0 else vel) * np.sin(2 * math.pi * f * r * t + rng.uniform(0, 0.3)) * np.exp(-t / (tau / d))
    if body:
        y += body * np.sin(2 * math.pi * f * 1.0006 * t) * (1 - np.exp(-t / 0.006)) * np.exp(-t / (tau * 1.1))
    y *= 1 - np.exp(-t / 0.0015)  # felt: a slightly soft attack
    m = min(n, int(SR * 0.012))
    thud = biquad(noise(m) * np.exp(-secs(m) / 0.0018), "lp", min(1800.0, f * 2.5), 0.6)
    y[:m] += 0.12 * vel * thud
    return end_fade(vel * y)


def knock(f, vel=1.0, length=0.06):
    """A soft muted knock, like a fingertip on a small wooden box. The base of every tap and button."""
    f *= 2 ** (rng.normal(0, 4) / 1200)
    n = int(SR * length)
    t = secs(n)
    y = np.sin(2 * math.pi * f * t) * np.exp(-t / 0.014)
    y += 0.12 * np.sin(2 * math.pi * f * 2.31 * t) * np.exp(-t / 0.005)
    y += 0.45 * np.sin(2 * math.pi * f * 0.5 * t) * np.exp(-t / 0.012)  # the box body
    y *= 1 - np.exp(-t / 0.0008)
    m = int(SR * 0.006)
    y[:m] += 0.12 * biquad(noise(m) * np.exp(-secs(m) / 0.0012), "lp", 1500, 0.6)
    return end_fade(vel * y, 15)


def squish(f, vel=1.0, length=0.085, drop=0.45):
    """A soft squishy press: a rounded low tone that sinks quickly in pitch, with a little wet texture."""
    f *= 2 ** (rng.normal(0, 4) / 1200)
    n = int(SR * length)
    t = secs(n)
    freq = f * (1 + drop * np.exp(-t / 0.011))
    ph = 2 * math.pi * np.cumsum(freq) / SR
    y = np.sin(ph) + 0.18 * np.sin(2 * ph)
    y *= (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.022)
    wet = biquad(noise(n), "bp", f * 1.6, 2.5) * (1 - np.exp(-t / 0.003)) * np.exp(-t / 0.012)
    y += 0.22 * wet / (np.max(np.abs(wet)) + 1e-12)
    return end_fade(vel * y, 20)


def chime(f, vel=1.0, tau=0.45):
    """A small melodic bell: mostly harmonic partials, a soft strike and a gently ringing tail."""
    f *= 2 ** (rng.normal(0, 2) / 1200)
    n = int(SR * tau * 4)
    t = secs(n)
    y = np.zeros(n)
    for r, a, d in ((1.0, 1.0, 1.0), (2.0, 0.32, 1.7), (3.0, 0.12, 2.6), (4.16, 0.07, 3.6), (5.43, 0.03, 5.0)):
        y += a * np.sin(2 * math.pi * f * r * t + rng.uniform(0, 0.3)) * np.exp(-t / (tau / d))
    y *= 1 - np.exp(-t / 0.0012)
    m = int(SR * 0.004)
    y[:m] += 0.06 * biquad(noise(m) * np.exp(-secs(m) / 0.0008), "hp", 3000, 0.7)
    return end_fade(vel * y, 60)


def trumpet(f, dur, vel=1.0, bend=0.0, vib=0.0):
    """A muted brass note: harmonics that brighten as the note speaks, a breathy edge,
    an optional sag in pitch at the end (bend, in semitones) and vibrato (depth in semitones)."""
    f *= 2 ** (rng.normal(0, 3) / 1200)
    n = int(SR * dur)
    t = secs(n)
    semis = bend * np.clip((t - dur * 0.45) / (dur * 0.55), 0, 1) ** 1.5
    semis = semis + vib * np.sin(2 * math.pi * 5.2 * t) * np.clip((t - 0.12) / 0.15, 0, 1)
    ph = 2 * math.pi * np.cumsum(f * 2 ** (semis / 12)) / SR
    att = 1 - np.exp(-t / 0.03)
    rel = np.clip((dur - t) / 0.08, 0, 1)
    bright = 0.25 + 0.45 * att * rel  # the mute opens as the note speaks and closes at the end: the "wah"
    y = np.zeros(n)
    for k in range(1, 13):
        y += (bright ** (k - 1)) / k ** 0.6 * np.sin(k * ph)
    y += 0.03 * biquad(noise(n), "bp", f * 3, 1.0)
    return end_fade(vel * y * att * rel, 30)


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
def soft(f, vel=1.0):
    return finish(squish(f, vel), lp=2600, wet=0, trim_db=-36)


def dull(f, vel=1.0, length=0.06):
    return finish(knock(f, vel, length), lp=1800, wet=0, trim_db=-36)


def s_tap():
    return soft(300)


def s_pick():
    return soft(340)


def s_on():
    return soft(380)


def s_off():
    return soft(270)


def s_open():
    return soft(320)


def s_pair():
    return finish(mix([(0, squish(340)), (0.07, squish(400, 0.9))]), lp=2600, wet=0, trim_db=-36)


def s_pet():
    return finish(mix([(0, squish(260, 1.0, 0.11, 0.6)), (0.12, squish(300, 0.85, 0.11, 0.6))]), lp=2600, wet=0, trim_db=-36)


def s_close():
    return dull(490)


def s_next():
    return dull(560)


def s_prev():
    return dull(470)


def s_flip():
    return dull(380, 1.0, 0.07)


def chimes(seq, lp=7000, wet=0.12, trim=-40):
    """seq: (start, note name or list of names struck together, velocity, decay)."""
    parts = []
    for start, names, vel, tau in seq:
        for n in (names if isinstance(names, list) else [names]):
            parts.append((start, chime(hz(n), vel, tau=tau)))
    return finish(mix(parts), lp=lp, drive=1.05, wet=wet, trim_db=trim)


def s_ok():
    return chimes([(0, "G5", 0.8, 0.16), (0.08, "C6", 1.0, 0.24)], trim=-34)


def s_start():
    return chimes([(0, "C5", 0.75, 0.16), (0.1, "G5", 0.85, 0.24)], trim=-34)


def s_done():
    return chimes([(0, "C5", 0.8, 0.3), (0.11, "E5", 0.85, 0.3), (0.22, "G5", 0.95, 0.5)])


def s_perfect():
    return chimes([(0, "C5", 0.8, 0.3), (0.1, "E5", 0.85, 0.3), (0.2, "G5", 0.9, 0.3), (0.3, "C6", 1.0, 0.6)])


def s_stage():
    return chimes([(0, "E5", 0.8, 0.3), (0.1, "G5", 0.9, 0.3), (0.2, "C6", 1.0, 0.5)])


def s_goal():
    return chimes([(0, "C5", 0.8, 0.3), (0.11, "E5", 0.85, 0.3), (0.22, "G5", 0.9, 0.3),
                   (0.36, ["E5", "G5", "C6"], 0.9, 0.7)])


def brass(seq, lp=3200):
    """seq: (start, note name, length, velocity, bend in semitones, vibrato depth)."""
    parts = [(st, trumpet(hz(n), d, v, b, vb)) for st, n, d, v, b, vb in seq]
    return finish(mix(parts), lp=lp, drive=1.2, wet=0.1, trim_db=-42)


def s_bad():
    # a short sad "wah wah": two muted notes falling a semitone, the second sagging
    return brass([(0, "D4", 0.2, 0.9, 0, 0), (0.22, "C#4", 0.38, 0.85, -0.6, 0.12)])


def s_over():
    # the full sad trumpet: four notes falling by semitones, the last one long and wobbling
    return brass([(0, "D4", 0.26, 0.9, 0, 0), (0.3, "C#4", 0.26, 0.88, 0, 0),
                  (0.6, "C4", 0.26, 0.86, 0, 0), (0.9, "B3", 0.85, 0.85, -0.5, 0.35)])


# combat sounds for Duel, in the same families: a thud for a hit, a deeper double thud for a heavy hit,
# a bright bell dyad for a parry, two short muted brass notes as the warning before a heavy attack
def s_hit():
    return finish(mix([(0, knock(170, 1.0, 0.09)), (0, squish(240, 0.6, 0.07))]), lp=2200, wet=0.05, trim_db=-36)


def s_slam():
    return finish(mix([(0, knock(95, 1.0, 0.16)), (0.03, knock(140, 0.7, 0.1))]), lp=1500, wet=0.12, trim_db=-36)


def s_parry():
    return chimes([(0, ["E6", "B6"], 1.0, 0.22)], trim=-34)


def s_warn():
    return brass([(0, "D4", 0.13, 0.9, 0, 0), (0.17, "D4", 0.13, 0.9, 0, 0)])


SOUNDS = {
    "hit": s_hit, "slam": s_slam, "parry": s_parry, "warn": s_warn,
    "tap": s_tap, "pick": s_pick, "flip": s_flip, "next": s_next, "prev": s_prev, "open": s_open, "close": s_close,
    "on": s_on, "off": s_off, "pair": s_pair, "ok": s_ok, "bad": s_bad, "start": s_start, "done": s_done,
    "perfect": s_perfect, "goal": s_goal, "stage": s_stage, "over": s_over, "pet": s_pet,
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
