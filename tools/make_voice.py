#!/usr/bin/env python3
"""
Generate the spoken voice clips for Letter Doodles with Piper, an open-source
neural text-to-speech engine (https://github.com/rhasspy/piper).

Add your child's name (the usual case, takes a few seconds):

    python3 tools/make_voice.py --name "Leo"

If the name comes out sounding wrong, spell it the way it sounds:

    python3 tools/make_voice.py --name "Siobhan" --say "Shiv awn"

Rebuild every clip (letters, hints, praise) from scratch:

    python3 tools/make_voice.py --all

Requirements: Python 3.9+, `pip install piper-tts`, and ffmpeg for small .mp3
files (without ffmpeg, .wav files are written instead). The voice model
(~120 MB, LibriTTS, CC BY 4.0) is downloaded once into tools/voices/.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import tarfile
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO = ROOT / "audio"
VOICES = Path(__file__).resolve().parent / "voices"

VOICE_NAME = "en-us-libritts-high"
VOICE_URL = f"https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-{VOICE_NAME}.tar.gz"
DEFAULT_SPEAKER = 585  # a bright, lively, unhurried speaker
LENGTH_SCALE = 1.12  # >1 = a little slower (ffmpeg also slows to 90% for little ears)

BASE_PHRASES = {
    "hello": "Hi! Let's draw letters! Pick a letter!",
    "start_dot": "Start at the green dot!",
    "follow": "Follow the dots, all the way to the star!",
    "next_line": "Now this one!",
    "cheer_1": "Yes!",
    "cheer_2": "Great!",
    "cheer_3": "Super!",
    "cheer_4": "Wow!",
    "praise_1": "Yay! You did it!",
    "praise_2": "Great job!",
    "praise_3": "Hooray! You're a superstar!",
    "praise_4": "Wow! Amazing!",
}

NAME_PHRASES = {
    "hello_name": "Hi {n}! Let's draw letters!",
    "praise_name_1": "Yay, {n}! You did it!",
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
        out[f"done_{L}"] = f"You drew the letter {L}! {L}, is for {w}!"
        out[f"say_{L}"] = f"{L}!"
    return out


def ensure_voice():
    model = VOICES / f"{VOICE_NAME}.onnx"
    if model.exists():
        return model
    VOICES.mkdir(parents=True, exist_ok=True)
    tgz = VOICES / f"voice-{VOICE_NAME}.tar.gz"
    print(f"Downloading voice model (~120 MB, one time only)\n  {VOICE_URL}")
    urllib.request.urlretrieve(VOICE_URL, tgz)
    with tarfile.open(tgz) as t:
        t.extractall(VOICES)
    tgz.unlink()
    return model


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--name", help="child's name, shown on screen and spoken")
    ap.add_argument("--say", help="how to pronounce the name, if --name sounds wrong")
    ap.add_argument("--all", action="store_true", help="regenerate every clip, not only the name clips")
    ap.add_argument("--speaker", type=int, default=None, help=f"LibriTTS speaker id 0-903 (default {DEFAULT_SPEAKER})")
    args = ap.parse_args()

    try:
        from piper import PiperVoice, SynthesisConfig
    except ImportError:
        sys.exit("Piper is not installed. Run:  pip install piper-tts")

    manifest_path = AUDIO / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    speaker = args.speaker if args.speaker is not None else manifest.get("speaker", DEFAULT_SPEAKER)
    if args.speaker is not None and args.speaker != manifest.get("speaker"):
        args.all = True  # a new speaker means every clip must match

    ffmpeg = shutil.which("ffmpeg")
    ext = "mp3" if ffmpeg else "wav"
    if manifest.get("ext") and manifest["ext"] != ext:
        args.all = True

    jobs = {}
    clips = manifest.get("clips", {}) if not args.all else {}
    if args.all or not clips:
        jobs.update(BASE_PHRASES)
        jobs.update(letter_phrases())
    name = (args.name or manifest.get("name") or "").strip()
    spoken = (args.say or args.name or manifest.get("nameSpoken") or name).strip()
    if name and (args.name or args.all or not clips):
        jobs.update({k: v.format(n=spoken) for k, v in NAME_PHRASES.items()})
    if not jobs:
        sys.exit("Nothing to do. Use --name \"Name\" or --all.")

    voice = PiperVoice.load(str(ensure_voice()))
    cfg = SynthesisConfig(speaker_id=speaker, length_scale=LENGTH_SCALE, noise_scale=0.72, noise_w_scale=0.85)
    AUDIO.mkdir(exist_ok=True)
    for i, (cid, text) in enumerate(jobs.items(), 1):
        print(f"[{i}/{len(jobs)}] {cid}: {text}")
        wav = AUDIO / f"{cid}.wav"
        with wave.open(str(wav), "wb") as w:
            voice.synthesize_wav(text, w, syn_config=cfg)
        if ffmpeg:
            subprocess.run([ffmpeg, "-loglevel", "error", "-y", "-i", str(wav),
                            "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,atempo=0.9,loudnorm=I=-16:TP=-1.5",
                            "-ac", "1", "-b:a", "56k", str(AUDIO / f"{cid}.mp3")], check=True)
            wav.unlink()
        clips[cid] = text

    manifest = {"ext": ext, "speaker": speaker, "voice": VOICE_NAME, "name": name,
                "nameSpoken": spoken if name else "", "clips": clips}
    manifest_path.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    # A .js copy, so the page can load it straight from disk (file://) with no server.
    (AUDIO / "manifest.js").write_text("window.VOICE = " + json.dumps(manifest, ensure_ascii=False) + ";\n")
    print(f"\nDone: {len(jobs)} clip(s) in {AUDIO}" + (f"  (name: {name})" if name else ""))
    print("Reload the page to hear them.")


if __name__ == "__main__":
    main()
