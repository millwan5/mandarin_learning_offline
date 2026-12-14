#!/usr/bin/env python3
"""Render the app's sound effects into sounds/*.mp3.

Every sound is synthesised here from scratch, in five families:
- bubble: a small round "blup" whose pitch climbs as it pops, for taps,
  chips, switches, sheets opening, pairs and petting the cat;
- knock: one soft muted knock, like a fingertip on a small wooden box, for page turns,
  card flips and sheets closing;
- chime: small melodic bell notes in C major for right answers and good moments;
- sad trumpet: a muted brass "wah wah" falling by semitones for a miss and for game over.

- fight: the Duel's punches, swings, claws, beam, fire, thud and clang, round and cartoon-like.

Run inside chinese-practice:  python3 tools/make_sounds.py
With names (python3 tools/make_sounds.py punch swing) only those files are made.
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
def bubble(f, vel=1.0, length=0.09, rise=0.75):
    """A bubble: a round tone whose pitch climbs as it lets go, the way a drop of air under water sounds.
    Nothing buzzy in it: one soft partial, a breath of its octave, a slow attack and a quick natural decay."""
    f *= 2 ** (rng.normal(0, 5) / 1200)
    n = int(SR * length)
    t = secs(n)
    freq = f * (1 + rise * (t / length) ** 1.6)          # the upward "bloop"
    freq *= 1 + 0.012 * np.sin(2 * math.pi * 31 * t)     # a little wobble, like a skin of water
    ph = 2 * math.pi * np.cumsum(freq) / SR
    env = (1 - np.exp(-t / 0.006)) * np.exp(-t / (length * 0.34))
    y = (np.sin(ph) + 0.08 * np.sin(2 * ph)) * env
    return end_fade(vel * y, 25)


def tick(f, vel=1.0):
    """The touch itself: a very short soft thump, a fingertip landing, that gives a bubble something to start from."""
    n = int(SR * 0.03)
    t = secs(n)
    y = np.sin(2 * math.pi * f * (1 + 0.6 * np.exp(-t / 0.004)) * t) * np.exp(-t / 0.007) * (1 - np.exp(-t / 0.0005))
    m = int(SR * 0.005)
    y[:m] += 0.25 * biquad(noise(m) * np.exp(-secs(m) / 0.001), "lp", 2200, 0.6)
    return end_fade(vel * y, 8)


def soft(f, vel=1.0, length=0.09, rise=0.75):
    """One click: a small thump as the finger lands, then the bubble, with a tiny one just ahead of it."""
    y = mix([(0, tick(f * 0.42, 0.75 * vel)), (0, bubble(f * 1.9, 0.2 * vel, length * 0.45, 0.5)), (0.008, bubble(f, vel, length, rise))])
    return finish(y, lp=3200, drive=1.15, wet=0.07, trim_db=-36)


def dull(f, vel=1.0, length=0.06):
    return finish(knock(f, vel, length), lp=1800, wet=0, trim_db=-36)


def s_tap():
    return soft(470)


def s_pick():
    return soft(540)


def s_on():
    return soft(600, 1.0, 0.09, 0.9)


def s_off():
    return soft(520, 1.0, 0.09, -0.3)  # the one bubble that sinks


def s_open():
    return soft(430, 1.0, 0.11)


def s_pair():
    return finish(mix([(0, tick(220, 0.75)), (0, bubble(520)), (0.075, tick(280, 0.5)), (0.075, bubble(660, 0.9))]), lp=3200, drive=1.15, wet=0.07, trim_db=-36)


def s_pet():
    return finish(mix([(0, tick(170, 0.6)), (0, bubble(400, 1.0, 0.12, 0.9)), (0.1, bubble(480, 0.85, 0.11, 0.9)), (0.19, bubble(600, 0.6, 0.09, 0.9))]),
                  lp=3200, drive=1.0, wet=0.07, trim_db=-36)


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


# ---------------------------------------------------------------- the Duel
# Fighting sounds, drawn like the rest of the app: round and soft, a cartoon fight and not a recorded one.
def sweep(f0, f1, dur, tau):
    """Phase of a tone gliding from f0 to f1 (the glide has time constant tau)."""
    t = secs(int(SR * dur))
    return t, 2 * math.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t / tau)) / SR


def puff(bands, dur, q=1.4):
    """Breath of air: bands of noise, each (centre Hz, peak time, width, level), one after the other."""
    n = int(SR * dur)
    t = secs(n)
    y = np.zeros(n)
    for fc, at, wid, lvl in bands:
        b = biquad(noise(n), "bp", fc, q)
        y += lvl * b / (np.max(np.abs(b)) + 1e-12) * np.exp(-0.5 * ((t - at) / wid) ** 2)
    return end_fade(y, 20)


def s_punch():
    # "bop": a rubbery tone that drops fast, on a small knock, with a short slap of air
    t, ph = sweep(520, 170, 0.14, 0.022)
    y = (np.sin(ph) + 0.25 * np.sin(2 * ph)) * (1 - np.exp(-t / 0.002)) * np.exp(-t / 0.035)
    slap = puff([(1900, 0.004, 0.006, 0.5)], 0.05, 0.9)
    return finish(mix([(0, end_fade(y, 20)), (0, knock(140, 0.7, 0.1)), (0, slap)]), lp=3600, drive=1.6, wet=0.06, trim_db=-38)


def s_punch2():
    # "pow": the same bop an octave down with a long low body and a wider slap
    t, ph = sweep(330, 62, 0.34, 0.04)
    y = (np.sin(ph) + 0.3 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph)) * (1 - np.exp(-t / 0.002)) * np.exp(-t / 0.085)
    slap = puff([(1300, 0.006, 0.01, 0.7), (2800, 0.004, 0.006, 0.3)], 0.08, 0.8)
    return finish(mix([(0, end_fade(y, 40)), (0, knock(88, 0.9, 0.18)), (0, slap), (0.045, squish(150, 0.5, 0.12))]),
                  lp=3000, drive=2.0, wet=0.1, trim_db=-38)


def s_swing():
    # "fwip": air that rises and falls in pitch as an arm goes past
    y = puff([(700, 0.035, 0.022, 0.7), (1500, 0.07, 0.024, 1.0), (2600, 0.1, 0.02, 0.8), (1700, 0.13, 0.022, 0.4)], 0.2)
    return finish(y, lp=5200, drive=1.1, wet=0.04, trim_db=-34)


def s_slice():
    # "shff": claws, a quick bright rip that falls, with a faint ring
    y = puff([(6200, 0.012, 0.009, 1.0), (4200, 0.035, 0.014, 0.9), (2600, 0.065, 0.02, 0.6)], 0.16, 1.8)
    t = secs(int(SR * 0.16))
    y += 0.1 * np.sin(2 * math.pi * 3520 * t) * np.exp(-t / 0.03)
    return finish(y, lp=9000, drive=1.1, wet=0.05, trim_db=-34)


def s_beam():
    # the Citrus beam: a bright tone that swells up a fifth and shimmers, with air around it
    dur = 0.68
    t, ph = sweep(196, hz("G4"), dur, 0.06)
    trem = 1 + 0.22 * np.sin(2 * math.pi * 17 * t)
    y = np.zeros(len(t))
    for k, a in ((1, 1.0), (2, 0.5), (3, 0.28), (4, 0.14), (6, 0.06)):
        y += a * np.sin(k * ph + 0.004 * k * np.sin(2 * math.pi * 6 * t))
    y += 0.4 * np.sin(1.5 * ph) * np.clip(t / 0.12, 0, 1)  # the fifth joins as it opens
    env = (1 - np.exp(-t / 0.02)) * np.clip((dur - t) / 0.25, 0, 1) ** 1.5
    air = puff([(2400, 0.2, 0.2, 0.5), (4200, 0.3, 0.2, 0.3)], dur, 0.8)
    return finish(mix([(0, end_fade(y * trem * env, 40)), (0, 0.5 * air)]), lp=5200, drive=1.4, wet=0.14, trim_db=-40)


def s_fire():
    # fire breath: low rolling air that flutters
    dur = 0.95
    n = int(SR * dur)
    t = secs(n)
    flut = biquad(noise(n), "lp", 16, 0.7)
    flut = 0.6 + 0.4 * flut / (np.max(np.abs(flut)) + 1e-12)
    y = biquad(noise(n), "lp", 520, 0.8) + 0.5 * biquad(noise(n), "bp", 1100, 0.9) + 0.18 * biquad(noise(n), "bp", 2600, 1.0)
    env = (1 - np.exp(-t / 0.05)) * np.clip((dur - t) / 0.35, 0, 1) ** 1.3
    return finish(end_fade(y * flut * env, 60), lp=4200, drive=1.5, wet=0.1, trim_db=-40)


def s_thud():
    # something heavy lands: a low drum of a sound, no slap
    t, ph = sweep(120, 52, 0.3, 0.03)
    y = np.sin(ph) * (1 - np.exp(-t / 0.003)) * np.exp(-t / 0.075)
    dust = puff([(380, 0.012, 0.02, 0.5)], 0.12, 0.8)
    return finish(mix([(0, end_fade(y, 40)), (0, knock(70, 0.8, 0.2)), (0, dust)]), lp=1300, drive=1.8, wet=0.12, trim_db=-38)


def s_clang():
    # a block: a small struck pan, bright and short
    n = int(SR * 0.34)
    t = secs(n)
    y = np.zeros(n)
    for r, a, tau in ((1.0, 1.0, 0.09), (2.76, 0.6, 0.06), (5.4, 0.35, 0.035), (8.93, 0.15, 0.02)):
        y += a * np.sin(2 * math.pi * 620 * r * t + rng.uniform(0, 0.3)) * np.exp(-t / tau)
    y *= 1 - np.exp(-t / 0.0006)
    return finish(mix([(0, end_fade(y, 30)), (0, knock(310, 0.5, 0.05))]), lp=8000, drive=1.2, wet=0.12, trim_db=-38)


FIGHT = ("punch", "punch2", "swing", "slice", "beam", "fire", "thud", "clang")


def s_parry():
    return chimes([(0, ["E6", "B6"], 1.0, 0.22)], trim=-34)


def s_warn():
    return brass([(0, "D4", 0.13, 0.9, 0, 0), (0.17, "D4", 0.13, 0.9, 0, 0)])


SOUNDS = {
    "parry": s_parry, "warn": s_warn,
    "tap": s_tap, "pick": s_pick, "flip": s_flip, "next": s_next, "prev": s_prev, "open": s_open, "close": s_close,
    "on": s_on, "off": s_off, "pair": s_pair, "ok": s_ok, "bad": s_bad, "start": s_start, "done": s_done,
    "perfect": s_perfect, "goal": s_goal, "stage": s_stage, "over": s_over, "pet": s_pet,
    "punch": s_punch, "punch2": s_punch2, "swing": s_swing, "slice": s_slice, "beam": s_beam, "fire": s_fire,
    "thud": s_thud, "clang": s_clang,
}


def write_wav(path, y):
    pcm = np.clip(np.round(y * 32767), -32768, 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    global rng
    os.makedirs(OUT, exist_ok=True)
    only = [a for a in sys.argv[1:] if not a.startswith("--")]  # names given: make only those files
    if not only:
        for f in os.listdir(OUT):
            if f.endswith(".mp3"):
                os.remove(os.path.join(OUT, f))
    keep_wav = "--wav" in sys.argv
    with tempfile.TemporaryDirectory() as tmp:
        for name, fn in SOUNDS.items():
            if only and name not in only:
                continue
            if name in FIGHT:  # their own seed, so one can be remade alone and come out the same
                rng = np.random.default_rng(SEED + 1 + FIGHT.index(name))
            elif only:
                rng = np.random.default_rng(SEED + 100 + list(SOUNDS).index(name))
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
