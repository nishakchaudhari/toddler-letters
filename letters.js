// Letter shapes on a 100 x 100 grid (x right, y down).
// Each letter is a list of strokes; each stroke is a list of connected segments.
//   L(x1, y1, x2, y2)             straight line
//   C(cx, cy, rx, ry, from, to)   elliptical arc, angles in degrees
//                                 (0 = right, 90 = down, -90 = up; to < from = counter-clockwise)
// The voice generator (tools/make_voice.py) reads the `word:` and `fun:` values from this file.

const L = (x1, y1, x2, y2) => ({ t: 'L', x1, y1, x2, y2 });
const C = (cx, cy, rx, ry, a0, a1) => ({ t: 'C', cx, cy, rx, ry, a0, a1 });

const O_ARC = C(50, 50, 32, 40, -90, -450);
const P_BOWL = [L(25, 10, 50, 10), C(50, 31, 22, 21, -90, 90), L(50, 52, 25, 52)];

const LETTERS = {
  A: { word: 'apple',     emoji: '🍎', fun: 'Crunch, crunch! Yummy!', strokes: [[L(50, 10, 20, 90)], [L(50, 10, 80, 90)], [L(32, 62, 68, 62)]] },
  B: { word: 'bear',      emoji: '🐻', fun: 'Roooar! Big bear hug!', strokes: [[L(25, 10, 25, 90)],
       [L(25, 10, 52, 10), C(52, 30, 20, 20, -90, 90), L(52, 50, 55, 50), C(55, 70, 22, 20, -90, 90), L(55, 90, 25, 90)]] },
  C: { word: 'cat',       emoji: '🐱', fun: 'Meow! Meow!', strokes: [[C(55, 50, 32, 40, -45, -315)]] },
  D: { word: 'dog',       emoji: '🐶', fun: 'Woof woof!', strokes: [[L(25, 10, 25, 90)], [L(25, 10, 42, 10), C(42, 50, 33, 40, -90, 90), L(42, 90, 25, 90)]] },
  E: { word: 'elephant',  emoji: '🐘', fun: 'Toot toot! Stomp, stomp!', strokes: [[L(28, 10, 28, 90)], [L(28, 10, 75, 10)], [L(28, 50, 66, 50)], [L(28, 90, 75, 90)]] },
  F: { word: 'fish',      emoji: '🐟', fun: 'Blub, blub, blub! Swim, swim!', strokes: [[L(30, 10, 30, 90)], [L(30, 10, 76, 10)], [L(30, 50, 68, 50)]] },
  G: { word: 'giraffe',   emoji: '🦒', fun: 'Wow, what a long neck!', strokes: [[C(55, 50, 32, 40, -45, -360), L(87, 50, 60, 50)]] },
  H: { word: 'horse',     emoji: '🐴', fun: 'Neigh! Clip clop, clip clop!', strokes: [[L(25, 10, 25, 90)], [L(75, 10, 75, 90)], [L(25, 50, 75, 50)]] },
  I: { word: 'ice cream', emoji: '🍦', fun: 'Mmm! Yummy, yummy!', strokes: [[L(50, 10, 50, 90)], [L(30, 10, 70, 10)], [L(30, 90, 70, 90)]] },
  J: { word: 'juice',     emoji: '🧃', fun: 'Slurrrp! Yum!', strokes: [[L(65, 10, 65, 65), C(45, 65, 20, 25, 0, 180)]] },
  K: { word: 'koala',     emoji: '🐨', fun: 'Hug the tree! Snuggle, snuggle!', strokes: [[L(27, 10, 27, 90)], [L(73, 10, 27, 56)], [L(42, 42, 76, 90)]] },
  L: { word: 'lion',      emoji: '🦁', fun: 'Roar! Roar!', strokes: [[L(30, 10, 30, 90), L(30, 90, 74, 90)]] },
  M: { word: 'monkey',    emoji: '🐵', fun: 'Ooh ooh, ah ah!', strokes: [[L(18, 90, 18, 10)], [L(18, 10, 50, 62), L(50, 62, 82, 10)], [L(82, 10, 82, 90)]] },
  N: { word: 'noodles',   emoji: '🍜', fun: 'Slurp, slurp, slurp!', strokes: [[L(23, 90, 23, 10)], [L(23, 10, 77, 90)], [L(77, 90, 77, 10)]] },
  O: { word: 'octopus',   emoji: '🐙', fun: 'Wiggle, wiggle, wiggle!', strokes: [[O_ARC]] },
  P: { word: 'penguin',   emoji: '🐧', fun: 'Waddle, waddle, waddle!', strokes: [[L(25, 10, 25, 90)], P_BOWL] },
  Q: { word: 'queen',     emoji: '👸', fun: 'Your majesty! Take a bow!', strokes: [[O_ARC], [L(60, 70, 84, 94)]] },
  R: { word: 'rabbit',    emoji: '🐰', fun: 'Hop, hop, hop!', strokes: [[L(25, 10, 25, 90)], P_BOWL, [L(46, 52, 76, 90)]] },
  S: { word: 'star',      emoji: '⭐', fun: 'Twinkle, twinkle!', strokes: [[C(50, 30, 25, 20, -30, -270), C(50, 70, 25, 20, -90, 150)]] },
  T: { word: 'tiger',     emoji: '🐯', fun: 'Grrrr! Pounce!', strokes: [[L(18, 10, 82, 10)], [L(50, 10, 50, 90)]] },
  U: { word: 'umbrella',  emoji: '☂️', fun: 'Pitter, patter! Splash!', strokes: [[L(25, 10, 25, 60), C(50, 60, 25, 30, 180, 0), L(75, 60, 75, 10)]] },
  V: { word: 'volcano',   emoji: '🌋', fun: 'Rumble, rumble! Ka-boom!', strokes: [[L(20, 10, 50, 90), L(50, 90, 80, 10)]] },
  W: { word: 'whale',     emoji: '🐳', fun: 'Splash! Splish, splash!', strokes: [[L(12, 10, 30, 90), L(30, 90, 50, 35), L(50, 35, 70, 90), L(70, 90, 88, 10)]] },
  X: { word: 'xylophone', emoji: '🎶', fun: 'Ding, ding, ding, ding!', strokes: [[L(24, 10, 76, 90)], [L(76, 10, 24, 90)]] },
  Y: { word: 'yo-yo',     emoji: '🪀', fun: 'Up and down, up and down!', strokes: [[L(22, 10, 50, 50)], [L(78, 10, 50, 50), L(50, 50, 50, 90)]] },
  Z: { word: 'zebra',     emoji: '🦓', fun: 'Gallop, gallop! Stripes!', strokes: [[L(22, 10, 78, 10), L(78, 10, 22, 90), L(22, 90, 78, 90)]] },
};

// Turn a stroke into evenly spaced points (about `step` grid units apart).
function sampleStroke(segments, step = 1) {
  const pts = [];
  for (const s of segments) {
    let fine = [];
    if (s.t === 'L') {
      fine = [{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }];
    } else {
      const n = 200;
      for (let i = 0; i <= n; i++) {
        const a = ((s.a0 + (s.a1 - s.a0) * (i / n)) * Math.PI) / 180;
        fine.push({ x: s.cx + s.rx * Math.cos(a), y: s.cy + s.ry * Math.sin(a) });
      }
    }
    if (!pts.length) pts.push(fine[0]);
    for (let i = 1; i < fine.length; i++) {
      const a = pts[pts.length - 1], b = fine[i];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const k = Math.floor(d / step);
      for (let j = 1; j <= k; j++) {
        const t = (j * step) / d;
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
      // carry the remainder by re-basing from the last placed point on the next fine point
      if (i === fine.length - 1 && Math.hypot(b.x - pts[pts.length - 1].x, b.y - pts[pts.length - 1].y) > step * 0.3) pts.push(b);
    }
  }
  return pts;
}

// Numbers 0-10. `emoji` is what gets counted in the celebration ("One! Two! Three! Three ducks!").
const NUMBERS = {
  '0':  { word: 'zero',  emoji: '🍪', fun: 'Zero cookies! All gone! Yum, yum!', strokes: [[C(50, 50, 26, 40, -90, -450)]] },
  '1':  { word: 'one',   emoji: '☀️', fun: 'One big, sunny sun!', strokes: [[L(36, 24, 54, 10), L(54, 10, 54, 90)]] },
  '2':  { word: 'two',   emoji: '🐦', fun: 'Two little birds! Tweet, tweet!', strokes: [[C(50, 32, 22, 22, -160, 30), L(69, 43, 28, 90), L(28, 90, 74, 90)]] },
  '3':  { word: 'three', emoji: '🦆', fun: 'Three ducks! Quack, quack!', strokes: [[C(48, 30, 22, 20, -160, 90), C(48, 70, 24, 20, -90, 160)]] },
  '4':  { word: 'four',  emoji: '🐸', fun: 'Four frogs! Ribbit, ribbit!', strokes: [[L(52, 10, 22, 62), L(22, 62, 78, 62)], [L(62, 10, 62, 90)]] },
  '5':  { word: 'five',  emoji: '🍓', fun: 'Five strawberries! Yummy!', strokes: [[L(32, 10, 30, 46), C(48, 64, 24, 26, -140, 150)], [L(32, 10, 70, 10)]] },
  '6':  { word: 'six',   emoji: '🐝', fun: 'Six bees! Buzz, buzz, buzz!', strokes: [[C(56, 50, 26, 40, -70, -180), L(30, 50, 30, 68), C(52, 68, 22, 22, 180, -180)]] },
  '7':  { word: 'seven', emoji: '🐞', fun: 'Seven ladybugs! Crawl, crawl!', strokes: [[L(24, 10, 76, 10), L(76, 10, 42, 90)]] },
  '8':  { word: 'eight', emoji: '🐠', fun: 'Eight fish! Splish, splash!', strokes: [[C(50, 29, 19, 19, -90, -450)], [C(50, 69, 23, 21, -90, 270)]] },
  '9':  { word: 'nine',  emoji: '🎈', fun: 'Nine balloons! Pop, pop, pop!', strokes: [[C(48, 32, 20, 22, 0, -360), L(68, 32, 66, 90)]] },
  '10': { word: 'ten',   emoji: '🦋', fun: 'Ten butterflies! Flutter, flutter!', strokes: [[L(16, 24, 28, 10), L(28, 10, 28, 90)], [C(66, 50, 22, 40, -90, -450)]] },
};
