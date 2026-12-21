'use strict';
/* Letter Doodles: a tracing game for toddlers. No server, no tracking, no login. */

const $ = (s) => document.querySelector(s);
const ABC = Object.keys(LETTERS);
const NUMS = Object.keys(NUMBERS).sort((a, b) => a - b); // '0' ... '10'
const SHAPES = Object.assign({}, LETTERS, NUMBERS);
const isNum = (k) => k in NUMBERS;
const setOf = (k) => (isNum(k) ? NUMS : ABC);
// calm, muted accents: coral, mustard, sage, dusty blue, lavender, rose, teal, clay
const COLORS = ['#ee9c7e', '#ddb04a', '#7fb08f', '#7fa6c8', '#a99bd0', '#e3a1a8', '#6fb3b0', '#d4896a'];
const colorOf = (L) => COLORS[setOf(L).indexOf(L) % COLORS.length];
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* ------------------------------------------------------------------ settings */
const store = {
  get(k, d) { try { const v = localStorage.getItem('ld.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ld.' + k, JSON.stringify(v)); } catch {} },
};
const VOICE = window.VOICE || { ext: 'mp3', clips: {}, name: '' };
const settings = Object.assign({ name: '', voice: 'bundled', help: 'easy', sounds: true }, store.get('settings', {}));
if (settings.voice === 'piper') settings.voice = 'bundled'; // older saved setting
let stars = store.get('stars', {});
const norm = (s) => (s || '').trim().toLowerCase();
const childName = () => (settings.name || VOICE.name || '').trim();
const hasNameClips = () => !!childName() && norm(VOICE.name) === norm(childName()) && !!VOICE.clips.praise_name_1;

/* ------------------------------------------------------------------ sound effects (synthesized, no files) */
const Sfx = (() => {
  let ctx = null;
  const unlock = () => {
    // iOS 17+: play through the speaker even when the ring/silent switch is on
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  function tone(freq, dur = 0.15, { type = 'sine', vol = 0.18, at = 0, slide = 0 } = {}) {
    if (!ctx || !settings.sounds) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const NOTES = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5];
  return {
    unlock,
    get ctx() { return ctx; },
    pop: () => tone(660, 0.12, { type: 'triangle', slide: 500, vol: 0.2 }),
    tick: (f) => tone(NOTES[Math.min(7, Math.floor(f * 8))], 0.07, { type: 'sine', vol: 0.07 }),
    bloop: () => tone(330, 0.22, { type: 'sine', slide: -120, vol: 0.12 }),
    ding: (n = 0) => { [0, 2, 4].forEach((s, i) => tone(NOTES[(n + s) % 8] * (n + s >= 8 ? 2 : 1), 0.28, { type: 'triangle', at: i * 0.08 })); },
    boing: () => tone(220, 0.35, { type: 'square', slide: 440, vol: 0.06 }),
    fanfare: () => {
      [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(f, 0.32, { type: 'triangle', at: i * 0.12, vol: 0.2 }));
      [1046.5, 1318.5, 1568].forEach((f) => tone(f, 0.9, { type: 'triangle', at: 0.5, vol: 0.12 }));
      for (let i = 0; i < 10; i++) tone(1500 + Math.random() * 1500, 0.08, { at: 0.6 + i * 0.07, vol: 0.05 });
    },
  };
})();

/* ------------------------------------------------------------------ voice */
const Voice = (() => {
  let gen = 0, current = null;
  const synth = window.speechSynthesis;
  let deviceVoice = null;
  function pickDeviceVoice() {
    if (!synth) return;
    const vs = synth.getVoices().filter((v) => /^en/i.test(v.lang));
    const nice = /samantha|karen|moira|tessa|serena|jenny|aria|ana|zira|google us english|google uk english female|female/i;
    deviceVoice = vs.find((v) => nice.test(v.name)) || vs.find((v) => v.localService) || vs[0] || null;
  }
  if (synth) { pickDeviceVoice(); synth.onvoiceschanged = pickDeviceVoice; }

  const textOf = (it) => it.text || VOICE.clips[it.clip] || fallbackText(it.clip);
  function fallbackText(id = '') {
    const [kind, L] = id.split('_');
    if (kind === 'count') return `${['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][L]}!`;
    if (isNum(L)) {
      const w = NUMBERS[L].word;
      if (kind === 'intro') return `Let's draw the number ${w}!`;
      if (kind === 'done') return `You drew the number ${w}!`;
      if (kind === 'say') return `${w}!`;
      if (kind === 'fun') return NUMBERS[L].fun;
    }
    if (kind === 'intro') return `Let's draw the letter ${L}!`;
    if (kind === 'done') return `You drew the letter ${L}! ${L}, is for ${LETTERS[L].word}!`;
    if (kind === 'say') return `${L}!`;
    if (kind === 'fun') return SHAPES[L].fun;
    if (kind === 'next') return 'Now this one!';
    if (kind === 'cheer') return 'Yay!';
    return { hello: "Hi there! Let's draw some letters!", start_dot: 'Put your finger on the green dot!', follow: 'Follow the dots to the star!',
      next_line: 'Now this one!' }[id] || 'Yay!';
  }

  function speakText(text, g) {
    return new Promise((done) => {
      if (!synth || !text) return done();
      const u = new SpeechSynthesisUtterance(text);
      if (deviceVoice) u.voice = deviceVoice;
      u.pitch = 1.35; u.rate = 0.9; u.volume = 1;
      const t = setTimeout(done, 1500 + text.length * 110); // some browsers never fire 'end'
      u.onend = u.onerror = () => { clearTimeout(t); done(); };
      if (g === gen) synth.speak(u); else done();
    });
  }
  // Clips play through the same Web Audio context as the sound effects. iPhone/iPad only allow sound
  // that starts right after a tap; once the first tap unlocks the context, every later clip can play.
  // Opened straight from disk (file://), fetch() is not allowed, so one shared <audio> element is used.
  const url = (id) => `audio/${id}.${VOICE.ext || 'mp3'}` + (VOICE.version ? `?v=${VOICE.version}` : '');
  const canFetch = /^https?:/.test(location.protocol);
  const buffers = {};
  const player = new Audio();
  function load(id) {
    const ctx = Sfx.ctx;
    if (!canFetch || !ctx) return Promise.reject(new Error('no web audio'));
    return (buffers[id] = buffers[id] || fetch(url(id))
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((ok, bad) => ctx.decodeAudioData(ab, ok, bad)))
      .catch((e) => { delete buffers[id]; throw e; }));
  }
  function playBuffer(buf, g) {
    return new Promise((done) => {
      const ctx = Sfx.ctx;
      if (g !== gen) return done(true);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      const t = setTimeout(() => done(true), buf.duration * 1000 + 1500); // if 'ended' never comes
      src.onended = () => { clearTimeout(t); done(true); };
      current = { pause() { try { src.stop(); } catch {} } };
      src.start();
    });
  }
  let pending = null; // finishes the clip that is on the shared <audio> element right now
  function playElement(id, g) {
    return new Promise((done) => {
      if (pending) pending(true); // a new clip replaces the old one, which is then over
      const a = player;
      current = a;
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true; clearTimeout(t);
        if (pending === finish) { pending = null; a.onended = a.onerror = null; } // never touch a newer clip's handlers
        done(ok);
      };
      pending = finish;
      const t = setTimeout(() => finish(true), 9000);
      a.onended = () => finish(true);
      a.onerror = () => finish(false);
      if (g !== gen) return finish(true);
      a.src = url(id);
      const p = a.play();
      if (p && p.catch) p.catch(() => finish(false));
    });
  }
  async function playClip(id, g) {
    const ctx = Sfx.ctx;
    if (canFetch && ctx) {
      if (ctx.state !== 'running') { try { await ctx.resume(); } catch {} }
      try { return await playBuffer(await load(id), g); } catch {}
    }
    return playElement(id, g);
  }
  async function one(it, g) {
    if (g !== gen) return;
    const useClip = settings.voice === 'bundled' && it.clip && VOICE.clips[it.clip];
    if (useClip && (await playClip(it.clip, g))) return;
    await speakText(textOf(it), g);
  }
  return {
    stop() { gen++; if (current) { current.pause(); current = null; } if (pending) pending(true); if (synth) synth.cancel(); },
    /** say([{clip:'intro_A'}, {text:'Yay Leo!'}]) — replaces whatever is being said. */
    async say(items) {
      this.stop();
      const g = gen;
      for (const it of items) { if (g !== gen) return false; await one(it, g); }
      return g === gen;
    },
    preload(ids) {
      if (settings.voice !== 'bundled') return;
      ids.forEach((id) => { if (VOICE.clips[id]) load(id).catch(() => {}); });
    },
    /** Call from a tap: unlocks speech and the shared <audio> element on iPhone/iPad. */
    warmUp() {
      if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
      player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      const p = player.play(); if (p && p.catch) p.catch(() => {});
    },
  };
})();

// Variety: draw from a shuffled "bag" of numbered clips (cheer_1, cheer_2, ...), refilling when empty,
// so every cheer gets its turn and the same one never plays twice in a row.
const bags = {}, lastPicked = {};
function pick(prefix, ids) {
  ids = ids || Object.keys(VOICE.clips).filter((k) => new RegExp(`^${prefix}_\\d+$`).test(k));
  if (!ids.length) return `${prefix}_1`;
  let bag = bags[prefix];
  if (!bag || !bag.length) {
    bag = bags[prefix] = ids.slice().sort(() => Math.random() - 0.5);
    if (bag.length > 1 && bag[0] === lastPicked[prefix]) bag.push(bag.shift());
  }
  return (lastPicked[prefix] = bag.shift());
}

// Name-aware phrases: bundled Kokoro clips if they were generated for this name, else the device voice says it.
const NAME_PRAISE = [(n) => `Woo-hoo, ${n}! You did it!`, (n) => `Great job, ${n}!`, (n) => `Wow, ${n}! You're a superstar!`,
  (n) => `Hooray for ${n}!`, (n) => `Yippee! ${n} did it!`, (n) => `Hip hip hooray for ${n}!`, (n) => `${n}, you're a drawing rockstar!`,
  (n) => `High five, ${n}!`, (n) => `Look at that, ${n}! Amazing!`, (n) => `Wowee, ${n}! Super duper!`];
function praiseItem() {
  const n = childName();
  if (!n) return { clip: pick('praise') };
  if (settings.voice === 'bundled' && hasNameClips()) return { clip: pick('praise_name') };
  return { text: NAME_PRAISE[pick('nametext', NAME_PRAISE.map((_, i) => i))](n) };
}
function helloItem() {
  const n = childName();
  if (!n) return { clip: 'hello' };
  if (settings.voice === 'bundled' && hasNameClips()) return { clip: 'hello_name' };
  return { text: `Hi ${n}! Let's draw some letters!` };
}

/* ------------------------------------------------------------------ screens */
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  Draw.running = id === 'draw';
  if (Draw.running) Draw.loop();
}

let homeTab = store.get('tab', 'abc'); // 'abc' or '123'
function buildGrid() {
  const g = $('#grid');
  g.innerHTML = '';
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === homeTab));
  g.classList.toggle('nums', homeTab === '123');
  (homeTab === '123' ? NUMS : ABC).forEach((L, i) => {
    const b = document.createElement('button');
    b.className = 'tile' + (L.length > 1 ? ' wide' : '');
    b.textContent = L;
    b.style.background = colorOf(L);
    b.style.animationDelay = i * 0.025 + 's';
    b.setAttribute('aria-label', (isNum(L) ? 'Number ' : 'Letter ') + L);
    if (stars[L]) { const s = document.createElement('span'); s.className = 'star'; s.textContent = '⭐'; b.appendChild(s); }
    b.onclick = () => { Sfx.pop(); Draw.start(L); };
    g.appendChild(b);
  });
}
function goHome(sayHello = false) {
  Voice.stop();
  buildGrid();
  show('home');
  if (sayHello) Voice.say([helloItem()]);
}

/* ------------------------------------------------------------------ drawing engine */
const HELP = { easy: 15, normal: 11, tricky: 7.5 }; // hit radius in grid units (letter box = 100)

const Draw = {
  running: false,
  guide: $('#guide'), ink: $('#ink'),
  letter: 'A', strokes: [], cur: 0, idx: 0, locked: false,
  pointer: null, last: null, inkColor: '#ee9c7e',
  misses: 0, lastHint: 0, lastActivity: 0, lastTick: 0, touched: false,
  ghost: null, sparks: [], pulseUntil: 0, glowUntil: 0,

  get tol() { return HELP[settings.help] || HELP.easy; },

  layout() {
    const W = innerWidth, H = innerHeight, m = Math.min(W, H);
    const top = Math.max(70, m * 0.15), bottom = m * 0.05;
    const S = Math.min(W * 0.84, H - top - bottom);
    this.S = S; this.u = S / 100;
    this.ox = (W - S) / 2; this.oy = top + (H - top - bottom - S) / 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const c of [this.guide, this.ink]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  },
  toGrid(e) {
    const r = this.guide.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.ox) / this.u, y: (e.clientY - r.top - this.oy) / this.u };
  },
  sx(p) { return this.ox + p.x * this.u; },
  sy(p) { return this.oy + p.y * this.u; },

  start(L) {
    this.letter = L;
    this.strokes = SHAPES[L].strokes.map((s) => sampleStroke(s, 1));
    this.cur = 0; this.idx = 0; this.locked = false; this.misses = 0; this.touched = false;
    this.sparks = []; this.ghost = null; this.pointer = null;
    this.color = colorOf(L);
    this.layout();
    this.clearInk();
    this.renderDots();
    $('#peek').textContent = SHAPES[L].emoji;
    show('draw');
    this.lastActivity = performance.now();
    Voice.preload([`done_${L}`, `say_${L}`, `fun_${L}`]);
    Voice.say([{ clip: `intro_${L}` }]).then((ok) => { if (ok && !this.touched && this.letter === L) this.demo(); });
  },
  restart() { Sfx.pop(); this.start(this.letter); },

  renderDots() {
    const d = $('#strokes');
    d.innerHTML = '';
    this.strokes.forEach((_, i) => {
      const el = document.createElement('i');
      if (i < this.cur) el.className = 'done'; else if (i === this.cur) el.className = 'now';
      d.appendChild(el);
    });
  },
  clearInk() { const c = this.ink; c.getContext('2d').clearRect(0, 0, c.width, c.height); },

  demo() {
    if (this.locked) return;
    const pts = this.strokes[this.cur];
    this.ghost = { t0: performance.now(), dur: Math.max(1100, pts.length * 22), pts, from: this.idx };
  },

  /* ---- input ---- */
  down(e) {
    if (this.locked || this.pointer !== null || e.target.closest('button')) return;
    e.preventDefault();
    this.pointer = e.pointerId;
    try { this.guide.setPointerCapture(e.pointerId); } catch {}
    this.touched = true; this.ghost = null;
    this.lastActivity = performance.now();
    this.inkColor = rand(COLORS);
    const p = this.toGrid(e), s = this.strokes[this.cur];
    const near = this.tol * 1.45;
    if (dist(p, s[this.idx]) <= near) {
      // on the green dot (or where they left off)
    } else if (this.idx === 0 && dist(p, s[s.length - 1]) <= near) {
      this.strokes[this.cur] = s.slice().reverse(); // started from the other end: that's fine too
    } else {
      this.misses++;
      this.pulseUntil = performance.now() + 1500;
      Sfx.bloop();
      const now = performance.now();
      if (this.misses >= 2 && now - this.lastHint > 6000) {
        this.lastHint = now; this.misses = 0;
        Voice.say([{ clip: 'start_dot' }]);
        setTimeout(() => this.demo(), 300);
      }
    }
    this.last = p;
    this.dot(p);
    this.advance(p);
  },
  move(e) {
    if (e.pointerId !== this.pointer || this.locked) return;
    e.preventDefault();
    this.lastActivity = performance.now();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) {
      const p = this.toGrid(ev);
      this.line(this.last, p);
      const d = dist(this.last, p), steps = Math.max(1, Math.ceil(d / 1.5));
      for (let i = 1; i <= steps && !this.locked && this.pointer !== null; i++) {
        this.advance({ x: this.last.x + ((p.x - this.last.x) * i) / steps, y: this.last.y + ((p.y - this.last.y) * i) / steps });
      }
      this.last = p;
    }
  },
  up(e) { if (e.pointerId === this.pointer) this.pointer = null; },

  advance(q) {
    const s = this.strokes[this.cur];
    if (!s) return;
    const tol = this.tol, look = 14;
    let best = -1;
    for (let j = this.idx + 1; j <= Math.min(s.length - 1, this.idx + look); j++) if (dist(q, s[j]) <= tol) best = j;
    if (best <= this.idx) return;
    this.idx = best;
    const head = s[best];
    for (let k = 0; k < 2; k++) this.sparks.push({ x: head.x, y: head.y, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6, life: 1, c: rand(COLORS) });
    const now = performance.now();
    if (now - this.lastTick > 70) { this.lastTick = now; Sfx.tick(best / s.length); }
    if (best >= s.length - 3) this.strokeDone();
  },

  strokeDone() {
    this.cur++; this.idx = 0;
    Sfx.ding(this.cur * 2);
    this.clearInk();
    this.renderDots();
    for (let k = 0; k < 14; k++) {
      const p = this.strokes[this.cur - 1].at(-1);
      this.sparks.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 2.4, vy: (Math.random() - 0.5) * 2.4, life: 1, c: rand(COLORS) });
    }
    if (this.cur >= this.strokes.length) return this.finish();
    // a cheer for every line; on the first one also point to the next line
    Voice.say(this.cur === 1 ? [{ clip: pick('cheer') }, { clip: pick('next') }] : [{ clip: pick('cheer') }]);
    setTimeout(() => { if (!this.locked && this.idx === 0) this.demo(); }, 700);
  },

  async finish() {
    this.locked = true; this.pointer = null;
    this.glowUntil = performance.now() + 900;
    Sfx.fanfare();
    stars[this.letter] = true; store.set('stars', stars);
    await sleep(900);
    Party.show(this.letter);
  },

  /* ---- kid's crayon ---- */
  dot(p) {
    const c = this.ink.getContext('2d');
    c.fillStyle = this.inkColor; c.globalAlpha = 0.5;
    c.beginPath(); c.arc(this.sx(p), this.sy(p), this.u * 3, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
  },
  line(a, b) {
    const c = this.ink.getContext('2d');
    c.strokeStyle = this.inkColor; c.globalAlpha = 0.5; c.lineWidth = this.u * 6; c.lineCap = c.lineJoin = 'round';
    c.beginPath(); c.moveTo(this.sx(a), this.sy(a)); c.lineTo(this.sx(b), this.sy(b)); c.stroke();
    c.globalAlpha = 1;
  },

  /* ---- drawing the guide ---- */
  path(c, pts, from = 0, to = pts.length - 1) {
    c.beginPath();
    c.moveTo(this.sx(pts[from]), this.sy(pts[from]));
    for (let i = from + 1; i <= to; i++) c.lineTo(this.sx(pts[i]), this.sy(pts[i]));
  },
  star(c, x, y, r, rot) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  },
  loop() {
    if (!this.running || this._raf) return;
    const tick = () => {
      this._raf = null;
      if (!this.running) return;
      this.render(performance.now());
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  },
  render(now) {
    const c = this.guide.getContext('2d'), u = this.u, tol = this.tol;
    c.clearRect(0, 0, innerWidth, innerHeight);
    c.lineCap = c.lineJoin = 'round';
    const lane = Math.max(tol * 1.5, 12) * u;

    // idle helper: show the moving finger again
    if (!this.locked && !this.ghost && this.pointer === null && now - this.lastActivity > 7000) {
      this.lastActivity = now;
      this.demo();
      if (now - this.lastHint > 20000) { this.lastHint = now; Voice.say([{ clip: this.idx === 0 ? 'start_dot' : 'follow' }]); }
    }

    // the "road" for every line of the letter
    for (const s of this.strokes) { this.path(c, s); c.strokeStyle = '#e7dfd0'; c.lineWidth = lane + u * 3; c.stroke(); }
    for (const s of this.strokes) { this.path(c, s); c.strokeStyle = '#ffffff'; c.lineWidth = lane; c.stroke(); }

    const glow = this.glowUntil > now;
    this.strokes.forEach((s, i) => {
      if (i < this.cur) { // finished lines
        this.path(c, s);
        c.strokeStyle = glow ? COLORS[Math.floor(now / 120 + i) % COLORS.length] : this.color;
        c.lineWidth = lane * (glow ? 0.95 : 0.72);
        c.stroke();
      } else if (i > this.cur) { // later lines: faint dots
        c.fillStyle = '#ddd4c5';
        for (let k = 0; k < s.length; k += 5) { c.beginPath(); c.arc(this.sx(s[k]), this.sy(s[k]), u * 1.1, 0, 7); c.fill(); }
      }
    });

    // ghost finger showing the way (trail first, finger on top of everything)
    let finger = null;
    if (this.ghost && !this.locked) {
      const g = this.ghost, t = (now - g.t0) / g.dur;
      if (t > 1.25 || g.pts !== this.strokes[this.cur]) this.ghost = null;
      else {
        const pts = g.pts, i = Math.min(pts.length - 1, Math.floor(g.from + (pts.length - 1 - g.from) * Math.min(1, t)));
        this.path(c, pts, g.from, i); c.strokeStyle = 'rgba(47,58,86,.16)'; c.lineWidth = lane * 0.5; c.stroke();
        finger = pts[i];
      }
    }

    const s = this.strokes[this.cur];
    if (s && !this.locked) {
      const n = s.length, idx = this.idx;
      // dots ahead
      c.fillStyle = '#bfb3a0';
      for (let k = idx + 4; k < n - 4; k += 4) { c.beginPath(); c.arc(this.sx(s[k]), this.sy(s[k]), u * 1.4, 0, 7); c.fill(); }
      // arrows ahead, showing which way to go
      c.strokeStyle = '#a69a86'; c.lineWidth = u * 1.6;
      for (let k = idx + 12; k < n - 10; k += 18) {
        const a = s[k], b = s[Math.min(n - 1, k + 3)], ang = Math.atan2(b.y - a.y, b.x - a.x);
        const x = this.sx(a), y = this.sy(a), r = u * 3.2;
        c.beginPath();
        c.moveTo(x - Math.cos(ang - 0.6) * r, y - Math.sin(ang - 0.6) * r);
        c.lineTo(x, y);
        c.lineTo(x - Math.cos(ang + 0.6) * r, y - Math.sin(ang + 0.6) * r);
        c.stroke();
      }
      // traced part
      if (idx > 0) { this.path(c, s, 0, idx); c.strokeStyle = this.color; c.lineWidth = lane * 0.72; c.stroke(); }
      // goal star
      const e = s[n - 1];
      this.star(c, this.sx(e), this.sy(e), u * 7, now / 900);
      c.fillStyle = '#e8bf5a'; c.fill(); c.strokeStyle = '#c99c33'; c.lineWidth = u * 0.8; c.stroke();
      // green "start here" dot
      const h = s[idx], pulse = this.pulseUntil > now ? 0.3 : 0.1;
      const r = u * 7 * (1 + pulse * Math.sin(now / 120));
      c.fillStyle = 'rgba(111,174,140,.25)'; c.beginPath(); c.arc(this.sx(h), this.sy(h), r * 1.6, 0, 7); c.fill();
      c.fillStyle = '#6fae8c'; c.beginPath(); c.arc(this.sx(h), this.sy(h), r, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = u * 1.2; c.stroke();
      if (idx === 0 && this.strokes.length > 1) {
        c.fillStyle = '#fff'; c.font = `800 ${u * 8}px ${getComputedStyle(document.body).fontFamily}`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(this.cur + 1), this.sx(h), this.sy(h) + u * 0.4);
      }
    }

    if (finger) {
      const x = this.sx(finger), y = this.sy(finger);
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x, y, u * 4, 0, 7); c.fill();
      c.font = `${u * 13}px serif`; c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText('👆', x + u * 1, y - u * 1.5);
    }

    // sparkles
    this.sparks = this.sparks.filter((p) => (p.life -= 0.03) > 0);
    for (const p of this.sparks) {
      p.x += p.vx; p.y += p.vy;
      this.star(c, this.sx(p), this.sy(p), u * 2.2 * p.life, p.life * 4);
      c.fillStyle = p.c; c.globalAlpha = p.life; c.fill(); c.globalAlpha = 1;
    }
  },
};

/* ------------------------------------------------------------------ celebration */
const Party = {
  confetti: [], raf: null,
  ANIMS: ['bounce', 'spin', 'jelly', 'rocket', 'grow'],
  show(L) {
    const info = SHAPES[L], n = childName(), num = isNum(L);
    this.L = L;
    const showId = (this.showId = (this.showId || 0) + 1); // a newer celebration cancels this one
    $('#party').classList.toggle('number', num);
    $('#party-letter').textContent = L;
    $('#party-emoji').textContent = num ? (L === '0' ? '🍽️' : '') : info.emoji;
    $('#party-count').innerHTML = '';
    $('#party-word').innerHTML = num ? info.word
      : `<span style="color:${colorOf(L)}">${info.word[0].toUpperCase()}</span>${info.word.slice(1)}`;
    const hurray = rand(['Yay', 'Woo-hoo', 'Hooray', 'Yippee', 'Wowee']);
    $('#party-name').textContent = n ? `${hurray}, ${n}! 🎉` : `${hurray}! 🎉`;
    $('#party-buttons').classList.remove('show');
    $('#party-word').classList.remove('show');
    show('party');
    this.animate(rand(this.ANIMS));
    $('#party-emoji').classList.add('dance');
    this.burst(innerWidth / 2, innerHeight * 0.45, 160, info.emoji);
    setTimeout(() => this.rain(info.emoji), 700);
    const showButtons = () => { if (showId === this.showId) $('#party-buttons').classList.add('show'); };
    const t = setTimeout(showButtons, num ? 6000 + +L * 900 : 4500); // in case the voice never finishes
    (async () => {
      if (!(await Voice.say([praiseItem()]))) return;
      $('#party-word').classList.add('show');
      if (!(await Voice.say([{ clip: `done_${L}` }]))) return;
      // numbers: the pictures pop in one by one while the voice counts "One! Two! Three!"
      for (let i = 1; num && i <= +L; i++) {
        if (showId !== this.showId) return;
        this.addCountItem(i);
        if (!(await Voice.say([{ clip: `count_${i}` }]))) return;
      }
      this.jump(); // the picture(s) hop while it makes its silly sound
      await Voice.say([{ clip: `fun_${L}` }]);
    })().then(() => { if (showId === this.showId) { clearTimeout(t); showButtons(); } });
  },
  addCountItem(i) {
    const el = document.createElement('button');
    el.className = 'count-item';
    el.textContent = SHAPES[this.L].emoji;
    el.setAttribute('aria-label', String(i));
    el.addEventListener('pointerdown', () => { // tap a picture: it says its number
      el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop');
      Sfx.pop(); Voice.say([{ clip: `count_${i}` }]);
    });
    $('#party-count').appendChild(el);
    Sfx.tick(Math.min(0.99, i / 10));
  },
  jump() {
    const items = isNum(this.L) && this.L !== '0' ? [...document.querySelectorAll('.count-item')] : [$('#party-emoji')];
    items.forEach((e, k) => setTimeout(() => { e.classList.remove('jump'); void e.offsetWidth; e.classList.add('jump'); }, k * 60));
    Sfx.boing();
    const r = (items[0] || $('#party-emoji')).getBoundingClientRect();
    this.burst(r.left + r.width / 2, r.top + r.height / 2, 50, SHAPES[this.L].emoji);
  },
  animate(cls) {
    const el = $('#party-letter');
    el.className = 'party-letter';
    void el.offsetWidth; // restart CSS animation
    el.classList.add(cls);
  },
  burst(x, y, count, emoji) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 12;
      this.confetti.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        size: 8 + Math.random() * 10, c: rand(COLORS), shape: i % 9 === 0 ? 'emoji' : i % 3 ? 'rect' : 'circle', emoji, life: 1,
      });
    }
    this.run();
  },
  rain(emoji) {
    for (let i = 0; i < 26; i++) {
      this.confetti.push({ x: Math.random() * innerWidth, y: -60 - Math.random() * innerHeight * 0.8, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
        r: 0, vr: (Math.random() - 0.5) * 0.1, size: 34 + Math.random() * 30, shape: 'emoji', emoji: i % 4 ? emoji : '⭐', life: 1, rain: true });
    }
    this.run();
  },
  run() {
    if (this.raf) return;
    const cv = $('#confetti'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const step = () => {
      c.clearRect(0, 0, innerWidth, innerHeight);
      this.confetti = this.confetti.filter((p) => p.y < innerHeight + 80 && p.life > 0);
      for (const p of this.confetti) {
        p.vy += p.rain ? 0.05 : 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (!p.rain) p.life -= 0.004;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.globalAlpha = Math.min(1, p.life * 2);
        if (p.shape === 'emoji') { c.font = `${p.size * (p.rain ? 1 : 2.6)}px serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.emoji, 0, 0); }
        else if (p.shape === 'rect') { c.fillStyle = p.c; c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); }
        else { c.fillStyle = p.c; c.beginPath(); c.arc(0, 0, p.size / 2.4, 0, 7); c.fill(); }
        c.restore();
      }
      this.raf = this.confetti.length && $('#party').classList.contains('active') ? requestAnimationFrame(step) : null;
      if (!this.raf) { this.confetti = []; c.clearRect(0, 0, innerWidth, innerHeight); }
    };
    this.raf = requestAnimationFrame(step);
  },
};

/* ------------------------------------------------------------------ wiring */
function wire() {
  const tap = (sel, fn) => $(sel).addEventListener('click', fn);

  tap('#play', async () => {
    Sfx.unlock(); Voice.warmUp();
    try { await navigator.wakeLock?.request('screen'); } catch {}
    goHome(true);
  });

  // drawing
  const g = $('#draw');
  g.addEventListener('pointerdown', (e) => Draw.down(e));
  g.addEventListener('pointermove', (e) => Draw.move(e));
  g.addEventListener('pointerup', (e) => Draw.up(e));
  g.addEventListener('pointercancel', (e) => Draw.up(e));
  tap('#btn-home', () => { Sfx.pop(); goHome(); });
  tap('#btn-show', () => { Sfx.pop(); Draw.demo(); Voice.say([{ clip: Draw.idx === 0 ? 'start_dot' : 'follow' }]); });
  tap('#btn-again', () => Draw.restart());

  // party
  tap('#p-home', () => { Sfx.pop(); goHome(); });
  tap('#p-again', () => { Sfx.pop(); Draw.start(Party.L); });
  tap('#p-next', () => { Sfx.pop(); const set = setOf(Party.L); Draw.start(set[(set.indexOf(Party.L) + 1) % set.length]); });
  $('#party-letter').addEventListener('pointerdown', (e) => {
    Sfx.boing(); Party.animate('tap');
    Party.burst(e.clientX, e.clientY, 40, SHAPES[Party.L].emoji);
    Voice.say([{ clip: `say_${Party.L}` }]);
  });
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    Sfx.pop(); homeTab = t.dataset.tab; store.set('tab', homeTab); buildGrid();
  }));
  $('#party-emoji').addEventListener('pointerdown', () => {
    Party.jump();
    Voice.say([{ clip: `fun_${Party.L}` }]);
  });

  // grown-up settings: press and hold the gear for 2 seconds
  const gear = $('#gear');
  let hold = null;
  const cancel = () => { clearTimeout(hold); gear.classList.remove('holding'); };
  gear.addEventListener('pointerdown', (e) => {
    e.preventDefault(); gear.classList.add('holding');
    hold = setTimeout(() => { cancel(); openSettings(); }, 2000);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => gear.addEventListener(t, cancel));
  gear.addEventListener('contextmenu', (e) => e.preventDefault());

  const dlg = $('#settings');
  const save = () => {
    settings.name = $('#set-name').value.trim();
    settings.voice = $('#set-voice').value;
    settings.help = $('#set-help').value;
    settings.sounds = $('#set-sounds').checked;
    store.set('settings', settings);
    nameNote();
  };
  ['input', 'change'].forEach((t) => dlg.addEventListener(t, save));
  dlg.addEventListener('close', () => { save(); showName(); });
  tap('#set-test', () => { save(); Sfx.unlock(); Voice.say([praiseItem(), { clip: 'done_A' }]); });
  let resetArmed = null; // tap twice to confirm (pop-up dialogs are blocked in some browsers/frames)
  tap('#set-reset', () => {
    const b = $('#set-reset');
    if (!resetArmed) { b.textContent = 'Tap again to clear'; resetArmed = setTimeout(() => { resetArmed = null; b.textContent = 'Clear stars'; }, 3000); return; }
    clearTimeout(resetArmed); resetArmed = null;
    stars = {}; store.set('stars', stars); buildGrid(); b.textContent = 'Stars cleared ✓';
  });
  tap('#set-full', () => {
    const d = document.documentElement;
    (document.fullscreenElement ? document.exitFullscreen() : (d.requestFullscreen || d.webkitRequestFullscreen).call(d))?.catch?.(() => {});
  });

  addEventListener('resize', () => { if (Draw.running) { Draw.layout(); Draw.clearInk(); } });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('pointerdown', () => Sfx.unlock(), true); // iOS pauses sound in the background
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // iOS pinch
  document.addEventListener('dblclick', (e) => e.preventDefault());
}

function openSettings() {
  $('#set-name').value = childName();
  $('#set-voice').value = settings.voice;
  $('#set-help').value = settings.help;
  $('#set-sounds').checked = settings.sounds;
  nameNote();
  $('#settings').showModal();
}
function nameNote() {
  const n = $('#set-name').value.trim(), el = $('#name-note');
  const safe = n.replace(/[^\p{L}\p{N} '\-]/gu, '');
  if (!n) el.textContent = 'Used to cheer them on: "Yay, Leo! You did it!"';
  else if (norm(VOICE.name) === norm(n) && VOICE.clips.praise_name_1) el.innerHTML = `✓ The game's voice already knows how to say “${safe}”.`;
  else el.innerHTML = `The device voice will say the name for now. To hear it in the game's own voice, run this in the project folder, then reload:<br><code>python3 tools/make_voice.py --name "${safe}"</code>`;
}
function showName() {
  const n = childName();
  $('#hello-name').textContent = n ? `Hi ${n}! 👋` : '';
}

wire();
showName();

