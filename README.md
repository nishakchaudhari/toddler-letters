# Letter Doodles 🖍️

A tracing game for toddlers. Your child picks a letter, follows the green dot along the dotted road to the star, and when the letter is done it cheers them on by name ("Yay, Leo! You did it! A, is for apple!") with a dancing letter, confetti and a shower of 🍎.

There's no login, no server, no ads and no tracking, and it works offline. It's just files.

## Run it

**Easiest:** double-click `index.html`, and it opens in your browser.

**On a tablet or phone** (recommended for little fingers): serve the folder on your Wi-Fi and open it from the tablet:

```bash
cd toddler-letters
python3 -m http.server 8000
# then on the tablet: http://<your-computer's-IP>:8000
```

On iPad/Android, use "Add to Home Screen" for a full-screen, app-like experience. In the grown-up settings, there's also a **Full screen** button.

## Add your child's name

1. On the letter screen, **press and hold the ⚙️ gear for 2 seconds** (toddlers won't hold that long) and type the name.
2. For the name to be spoken in the same voice as everything else, run this once:

   ```bash
   pip install kokoro-onnx soundfile praat-parselmouth        # one time
   python3 tools/make_voice.py --name "Leo"
   ```

   If the name sounds wrong, spell it the way it sounds: `--name "Siobhan" --say "Shiv awn"`.

Until you run step 2, the device's built-in voice says the name and the game's voice says everything else.

## How it plays

- **Green dot** = start here (numbered when a letter has several lines). **Star** = finish here. Arrows show the direction.
- A 👆 finger shows the way when a letter starts, after each line, after a few seconds of no activity, or when the 👆 button is tapped.
- The coloured line follows the finger only while it stays on the road, so random scribbles don't count. Wobbles are fine, lifting the finger keeps the progress made so far, and starting from the wrong end is OK too.
- Each line plays a rising tune while it's traced and gets a "ding!" and a cheer when it's finished. A finished letter gets a fanfare, big praise, its word ("B, is for bear!") and a silly sound ("Roooar! Big bear hug!") while the picture jumps, plus a random animation (bounce, spin, jelly, rocket, grow). Tapping the big letter or the picture makes it do more.
- The voice picks from 12 cheers, 12 praises (10 with your child's name) and 3 "next line" nudges at random, and never says the same one twice in a row.
- Finished letters get a ⭐ on the letter screen (saved in this browser).
- Settings include a **help level**. *Extra easy* (very wide roads) is the default for toddlers; switch to *Normal* or *Tricky* as they grow.

## Voice and credits

- Speech is pre-generated with **[Kokoro](https://github.com/hexgrad/kokoro)** (Apache 2.0), an open-source neural text-to-speech model, using its warm **"Heart"** voice (`af_heart`) through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT). All the clips live in `audio/` (about 1.1 MB), so no internet is needed while playing.
- Cheers and praise get an excited delivery: [Praat](https://www.fon.hum.uva.nl/praat/) (GPL, via [parselmouth](https://github.com/YannickJadoul/Parselmouth)) widens the voice's melody and lifts its pitch, the way people talk to excited toddlers. Tune it with `STYLES` in `tools/make_voice.py`.
- To try another voice: `python3 tools/make_voice.py --voice af_aoede` (others include `af_jessica`, `bf_alice`, `am_puck`). This regenerates every clip.
- Sound effects are synthesized live in the browser with the Web Audio API, so there are no sound files.
- Emoji are drawn by your device's emoji font.

## Files

```
index.html          screens: start, letter picker, drawing, celebration, settings
style.css           all the look and the animations
app.js              drawing engine, voice, sound effects, celebration
letters.js          the shape of every letter (strokes on a 100×100 grid) + word & emoji
audio/              Kokoro voice clips + manifest.js (list of clips, child's name)
tools/make_voice.py regenerates the clips / adds a name (downloads the voice model once, ~350 MB)
```

To change a word, picture or silly sound (e.g. "B is for ball ⚽", fun: 'Bounce, bounce!'), edit `letters.js`, then run `python3 tools/make_voice.py --all` so the voice matches.
