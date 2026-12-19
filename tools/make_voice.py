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

Requirements: Python 3.10+, `pip install kokoro-onnx soundfile`, and ffmpeg for
small, volume-matched .mp3 files (without ffmpeg, .wav files are written instead).
The voice model (~350 MB) is downloaded once into tools/voices/.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "audio"
VOICES = Path(__file__).resolve().parent / "voices"

ENGINE = "kokoro-v1.0"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
MODEL_FILES = ["kokoro-v1.0.onnx", "voices-v1.0.bin"]
DEFAULT_VOICE = "af_heart"  # warm, smooth American voice
SPEED = 0.95  # a touch slower than normal, easy for little ears

BASE_PHRASES = {
    "hello": "Hi there! Let's draw some letters! Pick a letter!",
    "start_dot": "Put your finger on the green dot!",
    "follow": "Follow the dots, all the way to the star!",
    "next_line": "Yay! Now this one!",
    "cheer_1": "Yes!",
    "cheer_2": "Woo-hoo!",
    "cheer_3": "Super!",
    "cheer_4": "Wow!",
    "praise_1": "Woo-hoo! You did it!",
    "praise_2": "Great job!",
    "praise_3": "Hooray! You're a superstar!",
    "praise_4": "Wow! Amazing!",
}

NAME_PHRASES = {
    "hello_name": "Hi {n}! Let's draw some letters!",
    "praise_name_1": "Woo-hoo, {n}! You did it!",
    "praise_name_2": "Great job, {n}!",
    "praise_name_3": "Wow, {n}! You're a superstar!",
    "praise_name_4": "Hooray for {n}!",
}


def letter_phrases():
    src = (ROOT / "letters.js").read_text(encoding="utf-8")
    words = dict(re.findall(r"^\s+([A-Z]): \{ word: '([^']+)'", src, re.M))
    assert len(words) == 26, f"expected 26 letters in letters.js, found {len(words)}"
    out = {}
    for L, w in sorted(words.items()):
        out[f"intro_{L}"] = f"Let's draw the letter {L}!"
        # "A, is for": the comma makes the engine say the letter's name, not "uh".
        out[f"done_{L}"] = f"You drew the letter {L}! {L}, is for {w}!"
        out[f"say_{L}"] = f"{L}!"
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
        import soundfile as sf
        from kokoro_onnx import Kokoro
    except ImportError:
        sys.exit("Kokoro is not installed. Run:  pip install kokoro-onnx soundfile")

    manifest_path = AUDIO / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    voice = args.voice or (manifest.get("voice") if manifest.get("engine") == ENGINE else None) or DEFAULT_VOICE
    # A different engine, voice or file format means every clip must be redone to match.
    if manifest.get("engine") != ENGINE or manifest.get("voice") != voice:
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
        samples, rate = tts.create(text, voice=voice, speed=SPEED, lang="en-us")
        wav = AUDIO / f"{cid}.wav"
        sf.write(str(wav), samples, rate)
        if ffmpeg:
            trim = "silenceremove=start_periods=1:start_threshold=-50dB"
            subprocess.run([ffmpeg, "-loglevel", "error", "-y", "-i", str(wav),
                            "-af", f"{trim},areverse,{trim},areverse,loudnorm=I=-16:TP=-1.5",
                            "-ac", "1", "-b:a", "56k", str(AUDIO / f"{cid}.mp3")], check=True)
            wav.unlink()
        clips[cid] = text

    manifest = {"ext": ext, "engine": ENGINE, "voice": voice, "name": name,
                "nameSpoken": spoken if name else "", "clips": clips}
    manifest_path.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    # A .js copy, so the page can load it straight from disk (file://) with no server.
    (AUDIO / "manifest.js").write_text("window.VOICE = " + json.dumps(manifest, ensure_ascii=False) + ";\n")
    print(f"\nDone: {len(jobs)} clip(s) in {AUDIO}" + (f"  (name: {name})" if name else ""))
    print("Reload the page to hear them.")


if __name__ == "__main__":
    main()
