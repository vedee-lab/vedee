"""Synthesises a channel's sound kit: a loopable music bed and a few sound effects.

Everything is generated from code with a fixed seed, so the kit is reproducible and has no
licensing questions. It is a starting point: replace any file in channels/<id>/audio/ with your own.

Usage: python core/pipeline/soundkit.py <channel-id>            the channel's default kit
       python core/pipeline/soundkit.py --project <project-id>  a project's own kit, from music.json + sfx.json
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

# The workspace holding channels/ and projects/: VEDEE_WORKSPACE when the vedee command sets it, otherwise the
# folder Vedee is installed in (core/pipeline/paths.mjs explains the two roots).
WORKSPACE = Path(os.environ.get("VEDEE_WORKSPACE") or Path(__file__).resolve().parent.parent.parent).resolve()
SR = 48000
rng = np.random.default_rng(7)


def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def env_exp(n: int, tau: float) -> np.ndarray:
    return np.exp(-np.arange(n) / (tau * SR))


def fade(x: np.ndarray, a: float = 0.004, r: float = 0.01) -> np.ndarray:
    x = x.copy()
    na, nr = int(a * SR), int(r * SR)
    x[:na] *= np.linspace(0, 1, na)
    x[-nr:] *= np.linspace(1, 0, nr)
    return x


def lowpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    """Brick-wall-ish low-pass in the frequency domain (fine for offline synthesis)."""
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    spec *= 1 / (1 + (f / cutoff) ** 4)
    return np.fft.irfft(spec, len(x))


def highpass(x: np.ndarray, cutoff: float) -> np.ndarray:
    return x - lowpass(x, cutoff)


def pluck(freq: float, dur: float, bright: float = 0.6) -> np.ndarray:
    """Karplus-Strong plucked string: sounds like a zither, which suits the channel."""
    period = int(round(SR / freq))
    buf = lowpass(rng.uniform(-1, 1, period * 4), 1500 + 6000 * bright)[:period]
    buf -= buf.mean()
    blocks = [buf]
    for _ in range(int(dur * SR / period)):
        prev = blocks[-1]
        blocks.append(0.994 * 0.5 * (prev + np.roll(prev, 1)))
    out = np.concatenate(blocks)[: int(dur * SR)]
    return fade(out / (np.abs(out).max() + 1e-9), 0.002, 0.05)


def pad(freqs, dur: float) -> np.ndarray:
    """Soft sustained chord: detuned sines with a slow attack and release."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f in freqs:
        for det in (-0.4, 0.4):
            out += np.sin(2 * np.pi * (f + det) * t + rng.uniform(0, 6.28))
            out += 0.25 * np.sin(2 * np.pi * 2 * (f + det) * t + rng.uniform(0, 6.28))
    a = int(0.5 * SR)
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a) ** 2
    e[-a:] = np.linspace(1, 0, a) ** 2
    return out * e / len(freqs)


def reverb(x: np.ndarray, seconds: float = 1.1, wet: float = 0.18) -> np.ndarray:
    n = int(seconds * SR)
    ir = lowpass(rng.normal(0, 1, n), 5000) * env_exp(n, seconds / 5)
    ir /= np.sqrt((ir ** 2).sum())
    size = len(x) + n
    tail = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)
    out = np.zeros(size)
    out[: len(x)] = x
    return out + wet * tail


def place(mix: np.ndarray, sound: np.ndarray, at: float, gain: float) -> None:
    i = int(at * SR)
    j = min(len(mix), i + len(sound))
    mix[i:j] += gain * sound[: j - i]


def music_bed(tempo: float, transpose: int) -> np.ndarray:
    """Eight bars in a major pentatonic: plucked melody over a pad, a soft bass and light percussion."""
    beat = 60 / tempo
    bar = 4 * beat
    loop = 8 * bar
    mix = np.zeros(int((loop + 3) * SR))
    scale = [62, 64, 66, 69, 71, 74, 76, 78]  # D major pentatonic, D4..F#5
    chords = [  # two bars each: (bass note, pad notes)
        (38, [50, 57, 62, 66]),   # D
        (35, [47, 54, 59, 62]),   # Bm
        (43, [50, 55, 59, 62]),   # G
        (45, [52, 57, 62, 64]),   # Asus
    ]
    melody = [  # one row per bar, eighth-note grid; None is a rest
        [0, None, 2, 3, None, 3, 4, None],
        [5, None, 4, 3, None, 2, None, None],
        [4, None, 3, 4, None, 5, 4, None],
        [3, None, 2, None, 0, None, None, None],
        [3, None, 4, 5, None, 5, 6, None],
        [5, None, 4, 3, None, 4, None, None],
        [1, None, 3, 4, None, 3, 1, None],
        [2, None, 1, None, 0, None, None, None],
    ]
    for c, (bass, notes) in enumerate(chords):
        t0 = c * 2 * bar
        place(mix, pad([midi(n + transpose) for n in notes], 2 * bar + 0.4), t0, 0.10)
        for b in (0, 2.5, 4, 6.5):  # bass on beat 1 and the "and" of 3, each bar
            n = int(1.4 * beat * SR)
            tone = np.sin(2 * np.pi * midi(bass + transpose) * np.arange(n) / SR) * env_exp(n, 0.35)
            place(mix, fade(tone), t0 + b * beat, 0.17)
    for b, row in enumerate(melody):
        for k, deg in enumerate(row):
            if deg is None:
                continue
            accent = 1.0 if k % 4 == 0 else 0.75
            place(mix, pluck(midi(scale[deg] + transpose), 1.6), b * bar + k * beat / 2, 0.42 * accent)
    for q in range(32):  # woodblock on 2 and 4, shaker on every eighth
        if q % 2 == 1:
            n = int(0.05 * SR)
            block = np.sin(2 * np.pi * 950 * np.arange(n) / SR) * env_exp(n, 0.012)
            place(mix, block, q * beat, 0.10)
        for half in (0, 0.5):
            n = int(0.035 * SR)
            place(mix, highpass(rng.normal(0, 1, n), 6000) * env_exp(n, 0.008), (q + half) * beat, 0.035 if half else 0.02)
    wet = reverb(mix)
    # Fold everything after the loop point back onto the start, so the loop has no seam.
    n = int(round(loop * SR))
    out = wet[:n].copy()
    tail = wet[n:]
    out[: len(tail)] += tail[:n]
    return out


def sfx() -> dict:
    t = lambda d: np.arange(int(d * SR)) / SR
    out = {}
    # pop: a label appearing. Short downward blip.
    x = t(0.09)
    out["pop"] = fade(np.sin(2 * np.pi * (540 * x - 1400 * x ** 2)) * env_exp(len(x), 0.022), 0.001, 0.02)
    # tick: a small step. Woodblock click.
    x = t(0.05)
    out["tick"] = fade(np.sin(2 * np.pi * 1250 * x) * env_exp(len(x), 0.009), 0.0005, 0.01)
    # whoosh: something moving or a chapter turning. Noise with a rising then falling brightness.
    n = int(0.42 * SR)
    noise = rng.normal(0, 1, n)
    sweep = np.zeros(n)
    for lo, hi in zip(np.linspace(0, n, 13)[:-1].astype(int), np.linspace(0, n, 13)[1:].astype(int)):
        centre = 500 + 3800 * np.sin(np.pi * (lo + hi) / 2 / n) ** 2
        sweep[lo:hi] = (lowpass(noise, centre * 1.4) - lowpass(noise, centre * 0.6))[lo:hi]
    out["whoosh"] = sweep * np.sin(np.pi * np.arange(n) / n) ** 2
    # stamp: a rubber stamp landing. Low thud plus a short slap of noise.
    x = t(0.24)
    thud = np.sin(2 * np.pi * (120 * x - 130 * x ** 2)) * env_exp(len(x), 0.05)
    slap = np.zeros(len(x))
    m = int(0.05 * SR)
    slap[:m] = lowpass(rng.normal(0, 1, m), 2500) * env_exp(m, 0.012)
    out["stamp"] = fade(thud + 0.6 * slap, 0.001, 0.03)
    # ding: a point landing, a reveal. Small bell.
    x = t(1.0)
    out["ding"] = fade(sum(a * np.sin(2 * np.pi * 988 * r * x) * env_exp(len(x), d) for r, a, d in ((1, 1, 0.22), (2.76, 0.4, 0.12), (5.4, 0.2, 0.06))), 0.002, 0.1)
    return {k: v / np.abs(v).max() * 0.7 for k, v in out.items()}


# ---------------------------------------------------------------- per-project kit, from a composer's score

SCALES = {  # melody scale, and the seven-note parent scale chords are built from (semitones above the root)
    "major-pentatonic": ([0, 2, 4, 7, 9], [0, 2, 4, 5, 7, 9, 11]),
    "minor-pentatonic": ([0, 3, 5, 7, 10], [0, 2, 3, 5, 7, 8, 10]),
    "major": ([0, 2, 4, 5, 7, 9, 11], [0, 2, 4, 5, 7, 9, 11]),
    "minor": ([0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 10]),
    "dorian": ([0, 2, 3, 5, 7, 9, 10], [0, 2, 3, 5, 7, 9, 10]),
    "mixolydian": ([0, 2, 4, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 10]),
}


def step(scale: list, i: int) -> int:
    """Semitones above the root of the i-th step of a scale, continuing into higher octaves."""
    return 12 * (i // len(scale)) + scale[i % len(scale)]


def lead_note(kind: str, freq: float, dur: float) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "pluck":
        return pluck(freq, max(dur, 1.4))
    if kind == "musicbox":
        return 0.8 * pluck(freq * 2, 1.2, bright=1.0)
    if kind == "bell":
        n = int(1.6 * SR)
        t = np.arange(n) / SR
        return fade(sum(a * np.sin(2 * np.pi * freq * r * t) * env_exp(n, d) for r, a, d in ((1, 1, 0.35), (2.76, 0.35, 0.18), (5.4, 0.15, 0.08))), 0.002, 0.1) * 0.8
    if kind == "marimba":
        n = int(0.7 * SR)
        t = np.arange(n) / SR
        return fade(np.sin(2 * np.pi * freq * t) * env_exp(n, 0.14) + 0.3 * np.sin(2 * np.pi * freq * 4 * t) * env_exp(n, 0.03), 0.001, 0.05)
    # flute: soft and sustained, with a little vibrato and breath
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5 * t)
    tone = np.sin(2 * np.pi * freq * np.cumsum(vib) / SR) + 0.2 * np.sin(2 * np.pi * 2 * freq * t)
    breath = 0.05 * highpass(rng.normal(0, 1, n), 3000)
    a = min(int(0.06 * SR), n // 3)
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a)
    e[-a:] = np.linspace(1, 0, a)
    return (tone + breath) * e * 0.6


def score_bed(m: dict) -> np.ndarray:
    """Plays a composer's score (see core/schemas/music.schema.json): eight bars, loopable."""
    beat = 60 / m["tempo"]
    bar = 4 * beat
    loop = 8 * bar
    mix = np.zeros(int((loop + 3) * SR))
    mel, parent = SCALES[m["scale"]]
    root = m["rootMidi"]
    for c, chord in enumerate(m["chords"]):
        t0 = c * 2 * bar
        d = chord["degree"]
        tones = [step(parent, d), step(parent, d + (3 if chord["quality"] == "sus" else 2)), step(parent, d + 4)]
        if chord["quality"] == "seventh":
            tones.append(step(parent, d + 6))
        if m["pad"] != "none":
            layer = pad([midi(root + 12 + x) for x in tones], 2 * bar + 0.4)
            if m["pad"] == "glass":
                layer = highpass(layer, 500) + 0.4 * pad([midi(root + 24 + x) for x in tones[:2]], 2 * bar + 0.4)
            place(mix, layer, t0, 0.10)
        bass = midi(root - 12 + step(parent, d))
        for b in (0, 2.5, 4, 6.5):
            n = int(1.4 * beat * SR)
            place(mix, fade(np.sin(2 * np.pi * bass * np.arange(n) / SR) * env_exp(n, 0.35)), t0 + b * beat, 0.17)
    for b, row in enumerate(m["melody"]):
        for k, deg in enumerate(row):
            if deg < 0:
                continue
            # A sustained instrument holds until the next note; the others ring out on their own.
            rest = next((j for j in range(1, 9) if (k + j < 8 and row[k + j] >= 0)), 8 - k)
            dur = max(0.25, rest * beat / 2) if m["lead"] == "flute" else 1.6
            accent = 1.0 if k % 4 == 0 else 0.75
            place(mix, lead_note(m["lead"], midi(root + 12 + step(mel, deg)), dur), b * bar + k * beat / 2, 0.40 * accent)
    perc = m["percussion"]
    for q in range(32):
        if perc == "woodblock" and q % 2 == 1:
            n = int(0.05 * SR)
            place(mix, np.sin(2 * np.pi * 950 * np.arange(n) / SR) * env_exp(n, 0.012), q * beat, 0.10)
        if perc == "clap" and q % 4 == 2:
            n = int(0.08 * SR)
            place(mix, (lowpass(rng.normal(0, 1, n), 2500) - lowpass(rng.normal(0, 1, n), 700)) * env_exp(n, 0.02), q * beat, 0.12)
        if perc == "brush" and q % 2 == 1:
            n = int(0.16 * SR)
            place(mix, highpass(rng.normal(0, 1, n), 2500) * np.sin(np.pi * np.arange(n) / n) ** 2, q * beat, 0.035)
        if perc in ("shaker", "woodblock", "brush"):
            for half in (0, 0.5):
                n = int(0.035 * SR)
                place(mix, highpass(rng.normal(0, 1, n), 6000) * env_exp(n, 0.008), (q + half) * beat, 0.04 if half else 0.02)
    wet = reverb(mix)
    n = int(round(loop * SR))
    out = wet[:n].copy()
    tail = wet[n:]
    out[: len(tail)] += tail[:n]
    return out


def shaped_sfx(spec: dict) -> dict:
    """The five effects, reshaped by a sound designer's settings: material, pitch, brightness, decay."""
    base = sfx()
    out = {}
    for name, wav in base.items():
        # Pitch: resample (higher pitch = shorter). Decay: stretch the envelope.
        idx = np.arange(0, len(wav), spec["pitch"])
        x = np.interp(idx, np.arange(len(wav)), wav)
        n = len(x)
        x = x * np.exp(-np.arange(n) / SR / 0.25 * (1 / spec["decay"] - 1)) if spec["decay"] < 1 else np.concatenate([x, np.zeros(int(n * (spec["decay"] - 1)))])
        mat = spec["material"]
        if mat == "glass" and name in ("pop", "tick", "stamp"):
            t = np.arange(len(x)) / SR
            x = x + 0.35 * np.sin(2 * np.pi * 2300 * spec["pitch"] * t) * env_exp(len(x), 0.06 * spec["decay"])
        elif mat == "metal" and name in ("pop", "tick", "stamp", "ding"):
            t = np.arange(len(x) + int(0.25 * SR)) / SR
            ring = sum(a * np.sin(2 * np.pi * f * spec["pitch"] * t) for f, a in ((1830, 0.3), (2950, 0.2), (4310, 0.1))) * env_exp(len(t), 0.12 * spec["decay"])
            x = np.concatenate([x, np.zeros(len(t) - len(x))]) + ring
        elif mat == "paper":
            x = 0.6 * x + 0.5 * highpass(rng.normal(0, 1, len(x)), 1800) * np.abs(x) / (np.abs(x).max() + 1e-9)
        elif mat == "soft":
            x = lowpass(x, 1400)
        x = lowpass(x, 1500 + 14000 * spec["brightness"])
        out[name] = fade(x / (np.abs(x).max() + 1e-9) * 0.7, 0.001, min(0.02, len(x) / SR / 4))
    return out


def write_kit(target: Path, bed: np.ndarray, effects: dict) -> None:
    (target / "sfx").mkdir(parents=True, exist_ok=True)
    (target / "music").mkdir(parents=True, exist_ok=True)
    bed = bed / np.abs(bed).max() * 0.5
    sf.write(target / "music" / "bed.wav", bed, SR, subtype="PCM_16")
    print(f"music/bed.wav  {len(bed) / SR:.2f}s loop")
    for name, wav in effects.items():
        sf.write(target / "sfx" / f"{name}.wav", wav, SR, subtype="PCM_16")
    print("sfx:", ", ".join(effects))


def main():
    if sys.argv[1] == "--project":
        # A project's own kit, from its composer's score (music.json) and sound designer's settings (sfx.json).
        proj = WORKSPACE / "projects" / sys.argv[2]
        score = json.loads((proj / "music.json").read_text(encoding="utf-8"))
        spec = json.loads((proj / "sfx.json").read_text(encoding="utf-8"))
        write_kit(proj / "media" / "kit", score_bed(score), shaped_sfx(spec))
        return
    channel_dir = WORKSPACE / "channels" / sys.argv[1]
    cfg = json.loads((channel_dir / "channel.json").read_text(encoding="utf-8")).get("audio", {}).get("music", {})
    write_kit(channel_dir / "audio", music_bed(cfg.get("tempo", 92), cfg.get("transpose", 0)), sfx())


if __name__ == "__main__":
    main()
