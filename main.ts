// The World Today — Friday 27 November 2026.
// A newspaper front page drawn entirely in code: my own pixel canvas, my own
// 5x7 bitmap type, my own PNG writer. No image files, no network, no clock,
// no randomness — the same bytes come out on every run.
//
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- PNG writer

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width: number, height: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // filter: none
    for (let i = 0; i < width * 3; i++) raw[rowStart + 1 + i] = rgb[y * width * 3 + i];
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------- canvas

type Rgb = [number, number, number];

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

const PAPER: Rgb = [247, 243, 231];
const INK: Rgb = [20, 18, 14];
const GREY: Rgb = [104, 99, 88];
const FAINT: Rgb = [196, 189, 168];
const ACCENT: Rgb = [122, 28, 24];
const SEABLUE: Rgb = [70, 96, 118];
const SEAGREY: Rgb = [168, 178, 184];

function fillAll(c: Rgb): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function dot(x: number, y: number, c: Rgb): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: Rgb): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) dot(xx, yy, c);
}

function line(x0: number, y0: number, x1: number, y1: number, c: Rgb, thick = 1): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    rect(x, y, thick, thick, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: Rgb): void {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    rect(cx - half, cy + y, half * 2 + 1, 1, c);
  }
}

function fillPoly(points: [number, number][], c: Rgb): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        xs.push(Math.round(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) rect(xs[i], y, xs[i + 1] - xs[i] + 1, 1, c);
  }
}

// ------------------------------------------------------------- bitmap type
// A 5x7 hand-drawn font. Each glyph is seven rows of five pixels.

const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '..#..', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '(': ['...##', '..#..', '.#...', '.#...', '.#...', '..#..', '...##'],
  ')': ['##...', '..#..', '...#.', '...#.', '...#.', '..#..', '##...'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '%': ['##..#', '##.#.', '....#', '...#.', '..#..', '.#...', '#.##.'],
  '$': ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '+': ['.....', '..#..', '..#..', '.###.', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '@': ['.###.', '#...#', '#.###', '#.#.#', '#.##.', '#....', '.###.'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  a: ['.....', '.....', '.####', '....#', '.####', '#...#', '.###.'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['.....', '.....', '.####', '#....', '#....', '#....', '.####'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.###.'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  f: ['..##.', '.#...', '.#...', '####.', '.#...', '.#...', '.#...'],
  g: ['.....', '.....', '.####', '#...#', '#...#', '.####', '####.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['..#..', '.....', '.##..', '..#..', '..#..', '..#..', '.###.'],
  j: ['..#..', '.....', '.###.', '...#.', '...#.', '#..#.', '.##..'],
  k: ['#....', '#....', '#..#.', '#.#..', '##...', '#.#..', '#..#.'],
  l: ['.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  m: ['.....', '.....', '##.#.', '#.#.#', '#.#.#', '#...#', '#...#'],
  n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['.....', '.....', '####.', '#...#', '#...#', '####.', '#....'],
  q: ['.....', '.....', '.####', '#...#', '#...#', '.####', '....#'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  t: ['.#...', '.#...', '####.', '.#...', '.#...', '.#..#', '..##.'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  v: ['.....', '.....', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '.....', '#...#', '#...#', '#...#', '.####', '....#'],
  z: ['.....', '.....', '#####', '...#.', '..#..', '.#...', '#####'],
};

// Curly quotes and dashes read as their straight forms.
function normalise(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[·•]/g, '.');
}

function textWidth(s: string, scale: number): number {
  return s.length === 0 ? 0 : s.length * 6 * scale - scale;
}

// Visible width of a string as drawText paints it, bold double-strike included.
function measure(s: string, scale: number, bold = false): number {
  const t = normalise(s);
  if (t.length === 0) return 0;
  const advance = 6 * scale + (bold ? scale : 0);
  return (t.length - 1) * advance + 5 * scale + (bold ? scale : 0);
}

function drawText(x: number, y: number, s: string, scale: number, c: Rgb, bold = false): void {
  const text = normalise(s);
  let cx = x;
  for (const ch of text) {
    const glyph = FONT[ch] ?? FONT[ch.toUpperCase()];
    if (glyph) {
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === '#') {
            rect(cx + col * scale, y + row * scale, scale, scale, c);
            if (bold) rect(cx + col * scale + scale, y + row * scale, scale, scale, c);
          }
        }
      }
    }
    cx += 6 * scale + (bold ? scale : 0);
  }
}

function drawCentered(y: number, s: string, scale: number, c: Rgb, bold = false): void {
  drawText(Math.round((W - measure(s, scale, bold)) / 2), y, s, scale, c, bold);
}

function wrapText(s: string, scale: number, maxWidth: number): string[] {
  const words = normalise(s).split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur === '' ? word : cur + ' ' + word;
    if (textWidth(trial, scale) <= maxWidth || cur === '') cur = trial;
    else { lines.push(cur); cur = word; }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// Draws wrapped text into a box; returns the y just past the last line.
function drawBody(x: number, y: number, w: number, s: string, scale: number, leading: number, c: Rgb): number {
  const lines = wrapText(s, scale, w);
  for (const ln of lines) { drawText(x, y, ln, scale, c); y += 7 * scale + leading; }
  return y;
}

// Flows wrapped text down a first column, then a second, inside one band.
function drawColumns(x1: number, x2: number, y: number, w: number, s: string, scale: number, leading: number, c: Rgb): number {
  const lines = wrapText(s, scale, w);
  const half = Math.ceil(lines.length / 2);
  let y1 = y;
  let y2 = y;
  lines.forEach((ln, i) => {
    if (i < half) { drawText(x1, y1, ln, scale, c); y1 += 7 * scale + leading; }
    else { drawText(x2, y2, ln, scale, c); y2 += 7 * scale + leading; }
  });
  return Math.max(y1, y2);
}

// ------------------------------------------------------------- illustration

// A freighter at sea, drawn from boxes, wedges and circles.
function drawShipScene(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, 2, INK);
  rect(x, y + h - 2, w, 2, INK);
  rect(x, y, 2, h, INK);
  rect(x + w - 2, y, 2, h, INK);
  const seaY = y + Math.round(h * 0.62);
  fillCircle(x + w - 62, y + 42, 17, FAINT);
  fillCircle(x + w - 62, y + 42, 12, SEAGREY);
  rect(x + 26, y + 30, 64, 7, FAINT);
  rect(x + 44, y + 22, 40, 7, FAINT);
  rect(x + 120, y + 44, 52, 6, FAINT);
  // sea
  rect(x + 2, seaY, w - 4, y + h - 2 - seaY, SEABLUE);
  for (let i = 0; i < 9; i++) {
    const wy = seaY + 10 + i * 6;
    const off = (i % 3) * 23;
    for (let wx = x + 14 + off; wx < x + w - 40; wx += 68) line(wx, wy, wx + 26, wy, SEAGREY, 2);
  }
  // hull and deck
  const hullY = seaY - 16;
  fillPoly([[x + 52, hullY], [x + w - 58, hullY], [x + w - 84, hullY + 24], [x + 76, hullY + 24]], INK);
  rect(x + 66, hullY - 8, w - 140, 8, INK);
  // container stacks
  const cols: Rgb[] = [ACCENT, GREY, INK, SEABLUE, ACCENT, GREY];
  for (let i = 0; i < 6; i++) {
    const cx = x + 84 + i * 30;
    rect(cx, hullY - 26, 27, 17, cols[i]);
    if (i % 2 === 0) rect(cx, hullY - 42, 27, 15, cols[(i + 3) % cols.length]);
  }
  // bridge tower and funnel
  rect(x + w - 118, hullY - 52, 34, 44, INK);
  rect(x + w - 112, hullY - 46, 9, 7, PAPER);
  rect(x + w - 98, hullY - 46, 9, 7, PAPER);
  rect(x + w - 140, hullY - 58, 13, 50, GREY);
  rect(x + w - 140, hullY - 58, 13, 5, ACCENT);
  // smoke puffs
  fillCircle(x + w - 136, hullY - 70, 6, FAINT);
  fillCircle(x + w - 126, hullY - 80, 8, FAINT);
  fillCircle(x + w - 112, hullY - 90, 10, FAINT);
  // bow wave
  line(x + w - 84, hullY + 22, x + w - 40, hullY + 28, PAPER, 2);
  line(x + 76, hullY + 22, x + 44, hullY + 28, PAPER, 2);
}

// ------------------------------------------------------------------- frame

function rule(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, INK);
}

function masthead(): void {
  rule(36, 24, 952, 2);
  drawCentered(38, 'The World Today', 8, INK, true);
  rule(36, 108, 952, 5);
  rule(36, 117, 952, 1);
  drawText(36, 126, 'FRIDAY 27 NOVEMBER 2026', 2, INK, true);
  const right = 'WORLD NEWS - PAGE ONE';
  drawText(W - 36 - measure(right, 2, true), 126, right, 2, INK, true);
  rule(36, 148, 952, 2);
}

function leadStory(): void {
  drawCentered(158, 'GULF OF OMAN - THE BLOCKADE', 2, ACCENT, true);
  drawCentered(180, 'U.S. STRIKES SHIP', 6, INK, true);
  drawCentered(232, 'DEFYING IRAN BLOCKADE', 6, INK, true);
  drawCentered(284, 'Tehran vows the Strait of Hormuz stays shut', 3, INK);
  rule(36, 318, 952, 2);
  drawShipScene(36, 332, 356, 140);
  drawBody(36, 482, 356, 'The freighter Pacific Archer, stopped in the Gulf of Oman. (Illustration)', 2, 3, GREY);
  const body =
    'GULF OF OMAN - The U.S. military said Friday its aircraft had disabled a ship running the U.S. blockade of Iran, striking it in the stern after it left Bandar Abbas. Central Command said the strike disabled the Palau-flagged freighter Pacific Archer; its civilian crew was unharmed. Tehran answered within hours. "Neither will the Strait of Hormuz be reopened, nor will we allow the blockade to remain in place," said Mohammad Mokhber, an adviser to Iran\'s supreme leader.';
  drawColumns(420, 706, 332, 282, body, 2, 3, INK);
  rule(36, 542, 952, 2);
}

// One mid-page story: bold headline lines, a byline, then body copy.
function story(x: number, y: number, w: number, headline: string[], byline: string, body: string): void {
  let yy = y;
  for (const ln of headline) { drawText(x, yy, ln, 3, INK, true); yy += 25; }
  drawText(x, yy + 2, byline, 2, GREY, true);
  drawBody(x, yy + 24, w, body, 2, 3, INK);
}

function middleRow(): void {
  story(36, 558, 460,
    ['UKRAINE OFFERS BLACK', 'SEA CEASEFIRE, AWAITS', 'MOSCOW ANSWER'],
    'By FRANCE 24 - KYIV',
    'KYIV - Ukraine on Friday offered a ceasefire in the Black Sea to reopen food exports, and said it awaited Russia\'s answer. "We are ready for a cease-fire," Foreign Minister Andrii Sybiha said, thanking India, Turkey and Egypt for mediating. Moscow wants its oil sector covered too; Kyiv says that needs a wider energy truce.');
  rect(508, 562, 2, 262, FAINT);
  story(528, 558, 460,
    ['DEAD FOUND ON MIGRANT', 'BOAT OFF CANARIES'],
    'By REUTERS - EL HIERRO',
    'EL HIERRO - At least eight migrants died aboard a boat carrying about 100 people off Spain\'s Canary Islands on Friday, the maritime rescue service said. Eight to ten bodies were found aboard, 39 nautical miles south of El Hierro; six people were airlifted to hospital, seriously hurt. Arrivals hit a record 2,100 in a single day on 25 November, days before Spain\'s general election.');
  rule(36, 840, 952, 2);
}

// One brief: a small bold headline over a few lines of copy.
function brief(x: number, y: number, w: number, headline: string[], body: string): void {
  let yy = y;
  for (const ln of headline) { drawText(x, yy, ln, 2, INK, true); yy += 16; }
  drawBody(x, yy + 6, w, body, 2, 1, INK);
}

function briefRow(): void {
  brief(36, 850, 296,
    ['SEARCH CALLED OFF AT', 'FLOODED GOLD MINE'],
    'JAKARTA - Rescuers called off the search for 14 miners missing since floods filled an unlicensed gold mine at Pongkor, West Java. 13 bodies were recovered.');
  rect(348, 854, 2, 130, FAINT);
  brief(364, 850, 296,
    ['MILITANTS KILL 13', 'SOLDIERS IN NIGER'],
    'NIAMEY - Militants killed 13 soldiers and wounded 20 attacking a National Guard post at Sanam on Thursday, the ministry said Friday. 11 more died in the east.');
  rect(676, 854, 2, 130, FAINT);
  brief(692, 850, 296,
    ['RUSSIAN CONVOY', 'TURNS BACK AT SEA'],
    'AT SEA - A Libya-bound Russian convoy turned around after Ukrainian drones sank a corvette at Benghazi on 22 November, sources told Reuters. A second turned back.');
}

function footer(): void {
  rule(36, 1008, 952, 1);
  drawCentered(1013, 'THE WORLD TODAY - FRIDAY 27 NOVEMBER 2026 - DRAWN AND SET IN CODE', 1, GREY);
}

fillAll(PAPER);
masthead();
leadStory();
middleRow();
briefRow();
footer();

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), encodePng(W, H, px));
