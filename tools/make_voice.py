#!/usr/bin/env python3
"""
Generate the spoken voice clips for Letter Doodles with Kokoro, an open-source
(Apache 2.0) neural text-to-speech model, using its "Heart" voice.

Add your child's name (the usual case, takes a few seconds):

    python3 tools/make_voice.py --name "Leo"

If the name comes out sounding wrong, spell it the way it sounds:

    python3 tools/make_voice.py --name "Siobhan" --say "Shiv awn"

Rebuild every clip (letters, hints, praise) from scratch:

    python3 tools/make_voice.py --all

Every clip gets a sing-song delivery: Praat (via parselmouth) re-sings it at a
brighter pitch with bigger ups and downs, the way people talk to toddlers.

Requirements: Python 3.10+, `pip install kokoro-onnx soundfile praat-parselmouth`, and ffmpeg for
small, volume-matched .mp3 files (without ffmpeg, .wav files are written instead).
The voice model (~350 MB) is downloaded once into tools/voices/.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "audio"
VOICES = Path(__file__).resolve().parent / "voices"

ENGINE = "kokoro-v1.0"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
MODEL_FILES = ["kokoro-v1.0.onnx", "voices-v1.0.bin"]
DEFAULT_VOICE = "af_heart"  # warm, smooth American voice

# Delivery styles: (Kokoro speed, target pitch in Hz, pitch-range factor).
# Praat re-sings each clip around the target pitch and multiplies its ups and downs by the factor:
# the warm, sing-song way people talk to toddlers. (Picked by ear: "sing-song" sample.)
STYLES = {
    "friendly": (0.95, 290, 1.9),  # hints and instructions: a touch slower
    "excited": (1.0, 290, 1.9),    # cheers and praise
}

BASE_PHRASES = {
    "hello": "Hi there! Let's draw some letters! Pick a letter!",
    "start_dot": "Put your finger on the green dot!",
    "follow": "Follow the dots, all the way to the star!",
}

# Short cheers after each line of a letter, and the "next line" nudge.
# The game picks among numbered clips at random and never repeats one twice in a row.
CHEERS = ["Yes!", "Woo-hoo!", "Super!", "Wowee!", "Yippee!", "Awesome!", "Nice one!", "Ka-pow!",
          "Boom!", "Ta-da!", "High five!", "Look at you go!"]
NEXT = ["Now this one!", "Next one! Let's go!", "Ooh, now this line!"]
# Big praise when a whole letter is done (without, and with, the child's name).
PRAISE = ["Woo-hoo! You did it!", "Great job!", "Hooray! You're a superstar!", "Wow! Amazing!",
          "Yippee! You did it!", "Hip hip hooray!", "Ka-boom! Awesome drawing!", "Look at that! Fantastic!",
          "High five! You're a drawing rockstar!", "Wowee! That's beautiful!", "You did it! Hooray!", "Yay! Super duper!"]
NAME_PRAISE = ["Woo-hoo, {n}! You did it!", "Great job, {n}!", "Wow, {n}! You're a superstar!", "Hooray for {n}!",
               "Yippee! {n} did it!", "Hip hip hooray for {n}!", "{n}, you're a drawing rockstar!", "High five, {n}!",
               "Look at that, {n}! Amazing!", "Wowee, {n}! Super duper!"]

for i, t in enumerate(CHEERS, 1):
    BASE_PHRASES[f"cheer_{i}"] = t
for i, t in enumerate(NEXT, 1):
    BASE_PHRASES[f"next_{i}"] = t
for i, t in enumerate(PRAISE, 1):
    BASE_PHRASES[f"praise_{i}"] = t

NAME_PHRASES = {"hello_name": "Hi {n}! Let's draw some letters!"}
for i, t in enumerate(NAME_PRAISE, 1):
    NAME_PHRASES[f"praise_name_{i}"] = t

EXCITED = ("cheer_", "next_", "praise_", "fun_", "hello", "count_")


def style_of(cid):
    return STYLES["excited" if cid.startswith(EXCITED) else "friendly"]


def singsong(samples, rate, pitch_hz, range_factor, floor_hz=130, ceiling_hz=600):
    """Move the voice to pitch_hz and widen its melody: the same mapping as Praat's "Change gender"
    (formants unchanged), but clamped, because the low creak at the end of a sentence would
    otherwise be pushed toward 0 Hz, which makes Praat's resynthesis hang."""
    import numpy as np
    import parselmouth
    from parselmouth.praat import call
    snd = parselmouth.Sound(np.asarray(samples, dtype=np.float64), rate)
    try:
        pitch = call(snd, "To Pitch", 0.0, 75, 600)
        median = call(pitch, "Get quantile", 0, 0, 0.5, "Hertz")
        if not median or median != median:
            return samples  # no voiced sound found
        m = call(snd, "To Manipulation", 0.01, 75, 600)
        tier = call(m, "Extract pitch tier")
        k = pitch_hz / median
        call(tier, "Formula", f"min({ceiling_hz}, max({floor_hz}, {pitch_hz} + (self * {k} - {pitch_hz}) * {range_factor}))")
        call([tier, m], "Replace pitch tier")
        return call(m, "Get resynthesis (overlap-add)").values[0]
    except parselmouth.PraatError:
        return samples


def letter_phrases():
    src = (ROOT / "letters.js").read_text(encoding="utf-8")
    found = re.findall(r"^\s+([A-Z]): \{ word: '([^']+)',\s+emoji: '[^']+',\s+fun: '((?:[^'\\]|\\.)*)'", src, re.M)
    assert len(found) == 26, f"expected 26 letters with word/emoji/fun in letters.js, found {len(found)}"
    out = {}
    for L, w, fun in sorted(found):
        out[f"fun_{L}"] = fun.replace("\\'", "'")
        out[f"intro_{L}"] = f"Let's draw the letter {L}!"
        # "A, is for": the comma makes the engine say the letter's name, not "uh".
        out[f"done_{L}"] = f"You drew the letter {L}! {L}, is for {w}!"
        out[f"say_{L}"] = f"{L}!"
    return out


COUNT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]


def number_phrases():
    src = (ROOT / "letters.js").read_text(encoding="utf-8")
    found = re.findall(r"^\s+'(\d+)':\s+\{ word: '([^']+)',\s+emoji: '[^']+',\s+fun: '((?:[^'\\]|\\.)*)'", src, re.M)
    assert len(found) == 11, f"expected numbers 0-10 with word/emoji/fun in letters.js, found {len(found)}"
    out = {}
    for n, w, fun in found:
        out[f"intro_{n}"] = f"Let's draw the number {w}!"
        out[f"done_{n}"] = f"You drew the number {w}!"
        out[f"say_{n}"] = f"{w.capitalize()}!"
        out[f"fun_{n}"] = fun.replace("\\'", "'")
    for i in range(1, 11):  # counting in the celebration: "One! Two! Three!"
        out[f"count_{i}"] = f"{COUNT_WORDS[i].capitalize()}!"
    return out


def ensure_model():
    VOICES.mkdir(parents=True, exist_ok=True)
    for f in MODEL_FILES:
        p = VOICES / f
        if not p.exists():
            print(f"Downloading {f} (one time only)...")
            tmp = p.with_suffix(p.suffix + ".part")
            urllib.request.urlretrieve(MODEL_URL + f, tmp)
            tmp.rename(p)
    return [str(VOICES / f) for f in MODEL_FILES]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--name", help="child's name, shown on screen and spoken")
    ap.add_argument("--say", help="how to pronounce the name, if --name sounds wrong")
    ap.add_argument("--all", action="store_true", help="regenerate every clip, not only the name clips")
    ap.add_argument("--voice", help=f"Kokoro voice, e.g. af_heart, af_aoede, bf_alice (default {DEFAULT_VOICE})")
    args = ap.parse_args()

    try:
        import parselmouth  # noqa: F401
        import soundfile as sf
        from kokoro_onnx import Kokoro
    except ImportError:
        sys.exit("Missing tools. Run:  pip install kokoro-onnx soundfile praat-parselmouth")

    manifest_path = AUDIO / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    voice = args.voice or (manifest.get("voice") if manifest.get("engine") == ENGINE else None) or DEFAULT_VOICE
    # A different engine, voice or file format means every clip must be redone to match.
    if manifest.get("engine") != ENGINE or manifest.get("voice") != voice or manifest.get("styles") != json.loads(json.dumps(STYLES)):
        args.all = True
    ffmpeg = shutil.which("ffmpeg")
    ext = "mp3" if ffmpeg else "wav"
    if manifest.get("ext") and manifest["ext"] != ext:
        args.all = True

    jobs = {}
    clips = {} if args.all else manifest.get("clips", {})
    if args.all:
        jobs.update(BASE_PHRASES)
        jobs.update(letter_phrases())
        jobs.update(number_phrases())
    name = (args.name or manifest.get("name") or "").strip()
    spoken = (args.say or args.name or manifest.get("nameSpoken") or name).strip()
    if name and (args.name or args.all):
        jobs.update({k: v.format(n=spoken) for k, v in NAME_PHRASES.items()})
    if not jobs:
        sys.exit('Nothing to do. Use --name "Name" or --all.')

    tts = Kokoro(*ensure_model())
    AUDIO.mkdir(exist_ok=True)
    for i, (cid, text) in enumerate(jobs.items(), 1):
        print(f"[{i}/{len(jobs)}] {cid}: {text}")
        speed, pitch_hz, range_factor = style_of(cid)
        samples, rate = tts.create(text, voice=voice, speed=speed, lang="en-us")
        samples = singsong(samples, rate, pitch_hz, range_factor)
        wav = AUDIO / f"{cid}.wav"
        sf.write(str(wav), samples, rate)
        if ffmpeg:
            trim = "silenceremove=start_periods=1:start_threshold=-50dB"
            subprocess.run([ffmpeg, "-loglevel", "error", "-y", "-i", str(wav),
                            "-af", f"{trim},areverse,{trim},areverse,loudnorm=I=-16:TP=-1.5",
                            "-ac", "1", "-b:a", "56k", str(AUDIO / f"{cid}.mp3")], check=True)
            wav.unlink()
        clips[cid] = text

    # "version" changes on every run, so installed copies of the game fetch the new clips instead of cached ones.
    manifest = {"ext": ext, "engine": ENGINE, "voice": voice, "styles": STYLES, "version": int(time.time()), "name": name,
                "nameSpoken": spoken if name else "", "clips": clips}
    manifest_path.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    # A .js copy, so the page can load it straight from disk (file://) with no server.
    (AUDIO / "manifest.js").write_text("window.VOICE = " + json.dumps(manifest, ensure_ascii=False) + ";\n")
    print(f"\nDone: {len(jobs)} clip(s) in {AUDIO}" + (f"  (name: {name})" if name else ""))
    print("Reload the page to hear them.")


if __name__ == "__main__":
    main()
