"""Vedee voice step: 4-script.json -> narration takes + caption word timings (timeline.json).

One take per chapter: its sentences are read straight through, so the narration flows. Takes are
cached by hash(voice + text), so editing a line only re-synthesises that chapter.

Usage: python core/pipeline/voice.py <project-id> [--force [<chapter-id> ...]]
--force reads every chapter again, or only the chapters named after it.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import soundfile as sf
from channel_settings import read_channel

# Windows without Developer Mode cannot make the symlinks Hugging Face's cache prefers. It falls back to copies,
# which work, but warns on every model load; `vedee doctor` reports the disk space that the copies take instead.
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

# The workspace holding channels/ and projects/: VEDEE_WORKSPACE when the vedee command sets it, otherwise the
# folder Vedee is installed in (core/pipeline/paths.mjs explains the two roots).
WORKSPACE = Path(os.environ.get("VEDEE_WORKSPACE") or Path(__file__).resolve().parent.parent.parent).resolve()
SR_OUT = 48000
PAD = 0.06  # seconds of silence kept on each side of a clip


def norm(w: str) -> str:
    w = unicodedata.normalize("NFC", w).lower()
    return re.sub(r"[^\w]", "", w, flags=re.UNICODE)


def trim(wav: np.ndarray, sr: int) -> np.ndarray:
    """Cut leading/trailing silence so scene timing is tight."""
    win = int(sr * 0.02)
    n = len(wav) // win
    if n == 0:
        return wav
    rms = np.sqrt((wav[: n * win].reshape(n, win) ** 2).mean(axis=1))
    loud = np.where(rms > max(0.01, rms.max() * 0.04))[0]
    if len(loud) == 0:
        return wav
    a = max(0, loud[0] * win - int(PAD * sr))
    b = min(len(wav), (loud[-1] + 1) * win + int(PAD * sr))
    return wav[a:b]


def to16k(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32)


def heard_back(said: list, shown: list, heard: list) -> list:
    """For each word given to the voice, whether the recogniser heard it: as it was said, or as the caption writes it.

    A recogniser writes "Obama" where the voice was given "Ô-ba-ma", and "2016" for the year spelled out. So a stretch
    that is said otherwise than written counts as heard when every caption word it stands for was heard.
    """
    pairs = lambda x, y: SequenceMatcher(None, x, y, autojunk=False)
    ok = [False] * len(said)
    for blk in pairs(said, heard).get_matching_blocks():
        for k in range(blk.size):
            ok[blk.a + k] = True
    seen = {blk.a + k for blk in pairs(shown, heard).get_matching_blocks() for k in range(blk.size)}
    for tag, i1, i2, j1, j2 in pairs(said, shown).get_opcodes():
        if tag == "replace" and all(j in seen for j in range(j1, j2)):
            ok[i1:i2] = [True] * (i2 - i1)
    return ok


def match_score(said: list, credited: list) -> float:
    """The share of the words the recogniser heard back, leaving out respelled names ("Ô-ba-ma", joined by hyphens): it
    has no one way to write those, so a miss there says nothing. They stay on the owner's list to hear (ADR 0037)."""
    judged = [ok for w, ok in zip(said, credited) if "-" not in w.strip("-")]
    return sum(judged) / len(judged) if judged else 0.0


def align(asr, path: Path, text: str, duration: float, shown: str = ""):
    """Word timings for the *script* words, using ASR word timestamps as anchors.

    The match score is how much of the script the recogniser heard (match_score), or how much of the caption
    text (`shown`), which writes numbers as digits the way a recogniser does; the better of the two counts.
    """
    script = text.split()
    segs, _ = asr.transcribe(to16k(path), language="vi", word_timestamps=True, initial_prompt=text)
    heard = [w for s in segs for w in (s.words or []) if norm(w.word)]
    a, b = [norm(w) for w in script], [norm(w.word) for w in heard]
    times = [None] * len(script)
    for blk in SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            h = heard[blk.b + k]
            times[blk.a + k] = (float(h.start), float(h.end))
    # Words the recogniser did not hear back: where the owner listens twice (core/pipeline/spoken.mjs).
    credited = heard_back(a, [norm(w) for w in shown.split()], b)
    doubt = [i for i, ok in enumerate(credited) if not ok]
    score = match_score(script, credited)
    if shown:
        c = [norm(w) for w in shown.split()]
        hit = sum(blk.size for blk in SequenceMatcher(None, c, b, autojunk=False).get_matching_blocks())
        score = max(score, hit / max(len(c), 1))
    # Fill unmatched words by spreading them evenly between neighbouring anchors.
    i = 0
    while i < len(script):
        if times[i] is None:
            j = i
            while j < len(script) and times[j] is None:
                j += 1
            lo = times[i - 1][1] if i > 0 else 0.0
            hi = times[j][0] if j < len(script) else duration
            step = max(hi - lo, 0.0) / (j - i)
            for k in range(i, j):
                times[k] = (lo + step * (k - i), lo + step * (k - i + 1))
            i = j
        else:
            i += 1
    words = [
        {"w": w, "start": round(min(s, duration), 3), "end": round(min(e, duration), 3)}
        for w, (s, e) in zip(script, times)
    ]
    return words, score, doubt


def spoken_text(beat: dict, pron: list) -> str:
    """What the voice reads for a beat: its `say` if given, else its text, with the pronunciation dictionary applied to
    either. Whole words only, the longest entry first, in one pass (spokenText in core/pipeline/spoken.mjs is the same)."""
    nfc = lambda s: unicodedata.normalize("NFC", s)
    text = nfc(beat["say"].strip() if beat.get("say", "").strip() else beat["text"])
    says = {}
    for p in pron:
        if p["write"].strip():
            says.setdefault(nfc(p["write"]).lower(), p["say"])
    if not says:
        return text
    writes = "|".join(re.escape(w) for w in sorted(says, key=len, reverse=True))
    return re.sub(rf"(?<!\w)(?:{writes})(?!\w)", lambda m: says[m.group(0).lower()], text, flags=re.IGNORECASE)


def caption_times(text: str, spoken: list) -> list:
    """Times for the caption words (`text`), given timed spoken words.

    Where caption and speech use the same words they share a time. Where they differ
    ("1913" on screen, "một chín một ba" spoken) the caption words spread over the span of the
    spoken words they stand for.
    """
    shown = text.split()
    a, b = [norm(w) for w in shown], [norm(w["w"]) for w in spoken]
    out = [None] * len(shown)
    for tag, i1, i2, j1, j2 in SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                out[i1 + k] = (spoken[j1 + k]["start"], spoken[j1 + k]["end"])
        elif i2 > i1:
            lo = spoken[j1]["start"] if j1 < len(spoken) and j2 > j1 else (spoken[j1 - 1]["end"] if j1 > 0 else spoken[0]["start"])
            hi = spoken[j2 - 1]["end"] if j2 > j1 else lo
            step = (hi - lo) / (i2 - i1)
            for k in range(i2 - i1):
                out[i1 + k] = (lo + step * k, lo + step * (k + 1))
    return [{"w": w, "start": round(s, 3), "end": round(e, 3)} for w, (s, e) in zip(shown, out)]


def tighten(wav: np.ndarray, sr: int, words: list, caps: dict, breath_after: dict):
    """Shorten the silences the voice leaves between words, so narration runs like speech, not like a list.

    The pause after the last word of a beat is cut down to that beat's breath (caps["breath"][none|short|long]);
    inside a beat, a pause after a comma is cut to caps["comma"] and any other to caps["other"].
    Only real silence is removed (from the middle of each quiet stretch); word times are shifted to match.
    `breath_after` maps a word index to the breath that follows it.
    """
    win = int(sr * 0.01)
    n = len(wav) // win
    rms = np.sqrt((wav[: n * win].reshape(n, win) ** 2).mean(axis=1))
    quiet = rms < max(0.006, rms.max() * 0.03)
    cuts = []  # (start_sample, end_sample) to remove
    for idx, (a, b) in enumerate(zip(words, words[1:])):
        lo = max(0, int((a["end"] - 0.12) * 100))
        hi = min(n, int((b["start"] + 0.12) * 100))
        # Longest quiet run between the two words.
        best, run = (0, 0), None
        for i in range(lo, hi + 1):
            if i < hi and quiet[i]:
                run = i if run is None else run
            elif run is not None:
                if i - run > best[1] - best[0]:
                    best = (run, i)
                run = None
        length = (best[1] - best[0]) / 100
        if idx in breath_after:
            cap = caps["breath"][breath_after[idx]]
        else:
            cap = caps["comma"] if a["w"][-1] in ",;:.?!…" else caps["other"]
        if length > cap + 0.03:
            mid = (best[0] + best[1]) / 2 * win
            half = (length - cap) / 2 * sr
            cuts.append((int(mid - half), int(mid + half)))
    if not cuts:
        return wav, words
    parts, pos = [], 0
    for c0, c1 in cuts:
        parts.append(wav[pos:c0])
        pos = c1
    parts.append(wav[pos:])
    removed = lambda t: sum((min(c1, int(t * sr)) - c0) / sr for c0, c1 in cuts if c0 < t * sr)
    out = [{"w": w["w"], "start": round(w["start"] - removed(w["start"]), 3), "end": round(w["end"] - removed(w["end"]), 3)} for w in words]
    return np.concatenate(parts), out


def main():
    proj = WORKSPACE / "projects" / sys.argv[1]
    force = "--force" in sys.argv
    again = sys.argv[sys.argv.index("--force") + 1:] if force else []
    read = lambda p: json.loads(p.read_text(encoding="utf-8"))
    script = read(proj / "4-script.json")
    # Pauses and the shared pronunciation dictionary belong to the channel. The narrator is the art director's
    # choice among the channel's voices, else the channel's default (as projectVoice in phases.mjs).
    channel = read_channel(WORKSPACE / "channels" / read(proj / "project.json")["channel"])
    allowed = [v["name"] for v in channel.get("voices", [])] or [channel["voice"]]
    direction = read(proj / "5-direction.json") if (proj / "5-direction.json").exists() else {}
    voice = direction["voice"] if direction.get("voice") in allowed else channel["voice"]
    caps = channel["speech"]["pauses"]
    # The channel's entries come first: they are the owner's corrections, and win over the writer's guess.
    pron = channel.get("pronunciations", []) + script.get("pronunciations", [])
    out_dir = proj / "media" / "audio"
    out_dir.mkdir(parents=True, exist_ok=True)
    tl_path = proj / "timeline.json"
    old = read(tl_path) if tl_path.exists() else {}
    old_clips, old_beats = old.get("clips", {}), old.get("beats", {})

    tts = asr = None
    clips, beats = {}, {}
    for ch in script["chapters"]:
        # A chapter is narrated in one take, so sentences run into each other the way speech does.
        said = [spoken_text(b, pron) for b in ch["beats"]]
        text = " ".join(said)
        # Everything that changes the audio goes into the hash; caption text and highlights do not.
        key = json.dumps([voice, said, [b["breath"] for b in ch["beats"]], caps], ensure_ascii=False, sort_keys=True)
        h = hashlib.sha1(key.encode()).hexdigest()[:12]
        wav_path = out_dir / f"{ch['id']}.wav"
        prev = old_clips.get(ch["id"])
        forced = force and (not again or ch["id"] in again)
        if not forced and prev and prev.get("hash") == h and prev.get("match", 0) >= 0.9 and wav_path.exists() and "spoken" in prev:
            clips[ch["id"]] = prev
            print(f"cached  {ch['id']}")
        else:
            if tts is None:
                from vieneu import Vieneu
                from faster_whisper import WhisperModel
                tts = Vieneu()
                asr = WhisperModel("small", device="cpu", compute_type="int8")
            best = None
            for attempt in range(3):  # sampling is stochastic: retry if the read drifts from the script
                wav = trim(np.asarray(tts.infer(text, voice=voice), dtype=np.float32), SR_OUT)
                sf.write(wav_path, wav, SR_OUT)
                dur = len(wav) / SR_OUT
                words, score, doubt = align(asr, wav_path, text, dur, " ".join(b["text"] for b in ch["beats"]))
                if best is None or score > best[2]:
                    best = (wav, words, score, dur, doubt)
                if score >= 0.9:
                    break
            wav, words, score, dur, doubt = best
            # Index of the last spoken word of each beat (except the final one) -> the breath that follows.
            breath_after, k = {}, 0
            for b, t in zip(ch["beats"][:-1], said[:-1]):
                k += len(t.split())
                breath_after[k - 1] = b["breath"]
            wav, words = tighten(wav, SR_OUT, words, caps, breath_after)
            dur = len(wav) / SR_OUT
            sf.write(wav_path, wav, SR_OUT)
            clips[ch["id"]] = {"file": f"audio/{ch['id']}.wav", "hash": h, "duration": round(dur, 3), "match": round(score, 2), "spoken": words, **({"doubt": doubt} if doubt else {})}
            print(f"voiced  {ch['id']}  {dur:.2f}s  {len(ch['beats'])} beats  match={score:.2f}")
        # Caption timings are recomputed every run: they depend on the caption text, the audio does not.
        spoken, k = clips[ch["id"]]["spoken"], 0
        for b, t in zip(ch["beats"], said):
            n = len(t.split())
            w = spoken[k:k + n]
            k += n
            beats[b["id"]] = {"chapter": ch["id"], "start": w[0]["start"], "end": w[-1]["end"], "words": caption_times(b["text"], w)}

    # Drop clips of chapters that no longer exist.
    for f in out_dir.glob("*.wav"):
        if f.stem not in clips:
            f.unlink()
    # newline="\n": text mode on Windows writes CRLF, and the lock fingerprints this file by its bytes.
    tl_path.write_text(json.dumps({"voice": voice, "clips": clips, "beats": beats}, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")
    total = sum(v["duration"] for v in clips.values())
    low = [k for k, v in clips.items() if v["match"] < 0.9]
    print(f"\n{len(clips)} takes, {len(beats)} beats, {total:.1f}s of speech -> {tl_path.relative_to(WORKSPACE)}")
    if low:
        print("CHECK BY EAR (alignment below 0.9):", ", ".join(low))


if __name__ == "__main__":
    main()
