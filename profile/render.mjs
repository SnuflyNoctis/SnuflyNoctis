import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

const FONT_REG_PATH = path.join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files', 'jetbrains-mono-latin-400-normal.woff2');
const FONT_BOLD_PATH = path.join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files', 'jetbrains-mono-latin-700-normal.woff2');

const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
const [fontRegBuf, fontBoldBuf] = await Promise.all([
  fs.readFile(FONT_REG_PATH),
  fs.readFile(FONT_BOLD_PATH),
]);

// ---------- Helpers ----------

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function seededRandom(seed) {
  let h = crypto.createHash('sha256').update(String(seed)).digest().readUInt32BE(0);
  return () => {
    h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0);
    h = (Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function mixHex(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

function make7Shades(squares) {
  // Interpolate 5 palette stops into 7 smooth shades (index 0 = empty, 1..6 = increasing intensity)
  const stops = squares;
  const out = [stops[0]];
  for (let i = 1; i <= 6; i++) {
    const pos = (i / 6) * (stops.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(stops.length - 1, lo + 1);
    const t = pos - lo;
    out.push(mixHex(stops[lo], stops[hi], t));
  }
  return out;
}

function uniqueChars(text) {
  return [...new Set([...text])].join('');
}

async function fontFaceCss(text, { bold = true } = {}) {
  const chars = uniqueChars(text + ' ');
  const regSub = await subsetFont(fontRegBuf, chars, { targetFormat: 'woff2' });
  let css = `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${regSub.toString('base64')}) format('woff2');}`;
  if (bold) {
    const boldSub = await subsetFont(fontBoldBuf, chars, { targetFormat: 'woff2' });
    css += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:700;src:url(data:font/woff2;base64,${boldSub.toString('base64')}) format('woff2');}`;
  }
  return css;
}

function wrapText(text, maxChars) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + ' ' + w).length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Fallback line icons (24x24 viewBox) for icons not in simple-icons
const LINE_ICONS = {
  amazonaws: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 15.5h11a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 7.2 4 4 0 0 0 6.5 15.5Z"/><path d="M5 18.5c4.5 2.4 9.5 2.4 14 0"/><path d="M17.5 17.5l2 1-1 2"/></g>`,
  visualstudiocode: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 3.5 20.5 5.5v13l-4 2-9-8.5 9-8.5Z"/><path d="M3.5 8.5 7.5 12l-4 3.5"/><path d="M16.5 3.5v17"/></g>`,
  antigravity: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 20h3.6l1.7-4h4.4l1.7 4h3.6L12 3Z"/><path d="M10.7 13.2 12 9.8l1.3 3.4"/><circle cx="12" cy="5.5" r="1" fill="currentColor"/></g>`,
  linkedin: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v5"/><path d="M8 8v.01"/><path d="M12 16v-5"/><path d="M16 16v-3a2 2 0 0 0-4 0"/></g>`,
  globe: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/></g>`,
  mail: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></g>`,
  default: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/></g>`,
};

function getIconSvg(slug, size, color) {
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1);
  const si = simpleIcons[key];
  if (si?.path) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}"><path d="${si.path}"/></svg>`;
  }
  const line = LINE_ICONS[slug] ?? LINE_ICONS.default;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="color:${color}">${line}</svg>`;
}

// 5x7 pixel font for header name
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

function rasterizeName(text) {
  const chars = [...text.toUpperCase()];
  const rows = Array.from({ length: 7 }, () => []);
  chars.forEach((ch, idx) => {
    const glyph = PIXEL_FONT[ch] ?? PIXEL_FONT[' '];
    for (let r = 0; r < 7; r++) {
      for (const bit of glyph[r]) rows[r].push(bit === '1');
      if (idx < chars.length - 1) rows[r].push(false);
    }
  });
  return rows;
}

// ---------- Load GitHub data or deterministic sample data ----------

function buildSampleData() {
  const rng = seededRandom('snuflynoctis-sample-2026');
  const weeks = [];
  const end = new Date('2026-12-15T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());
  let total = 0;
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start);
      cur.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (cur > end) break;
      const iso = cur.toISOString().slice(0, 10);
      // Create a nice realistic streak around weeks 30-32
      let count = 0;
      if (w >= 30 && w <= 32) {
        count = 2 + Math.floor(rng() * 8);
      } else if (w === 52 && d <= 2) {
        count = 3 + Math.floor(rng() * 5);
      } else if (rng() > 0.38) {
        count = 1 + Math.floor(rng() * 9);
      }
      total += count;
      const level = count === 0 ? 'NONE'
        : count <= 2 ? 'FIRST_QUARTILE'
        : count <= 5 ? 'SECOND_QUARTILE'
        : count <= 8 ? 'THIRD_QUARTILE'
        : 'FOURTH_QUARTILE';
      days.push({ date: iso, contributionCount: count, contributionLevel: level });
    }
    if (days.length) weeks.push({ contributionDays: days });
  }
  return {
    isSample: true,
    stats: { commits: 412, prs: 28, issues: 19, stars: 46, repos: 24, followers: 18 },
    languages: [
      { name: 'TypeScript', size: 460000 },
      { name: 'JavaScript', size: 220000 },
      { name: 'CSS', size: 140000 },
      { name: 'HTML', size: 110000 },
      { name: 'Other', size: 70000 },
    ],
    calendar: { totalContributions: total, weeks },
  };
}

let ghData;
try {
  const raw = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
  ghData = { ...raw, isSample: false };
} catch {
  ghData = buildSampleData();
}

// ---------- Avatar 40x40 pixel matrix ----------

async function loadAvatarGrid(avatarRelPath) {
  const fullPath = path.resolve(ROOT, avatarRelPath);
  const { data } = await sharp(fullPath)
    .resize(40, 40, { fit: 'cover', position: 'attention' })
    .greyscale()
    .sharpen({ sigma: 0.8 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Flood-fill from top/left/right borders to mask bright outdoor/plain background
  const isBg = new Uint8Array(40 * 40);
  const queue = [];
  const tryPush = (x, y, refLum) => {
    const idx = y * 40 + x;
    if (isBg[idx]) return;
    const lum = data[idx];
    // Background connected to border: bright sky/wall/path or close to neighbor border lum
    if (lum >= 165 && Math.abs(lum - refLum) <= 45) {
      isBg[idx] = 1;
      queue.push([x, y, lum]);
    }
  };
  for (let x = 0; x < 40; x++) {
    if (data[x] >= 165) tryPush(x, 0, data[x]);
  }
  for (let y = 0; y < 34; y++) {
    if (data[y * 40] >= 165) tryPush(0, y, data[y * 40]);
    if (data[y * 40 + 39] >= 165) tryPush(39, y, data[y * 40 + 39]);
  }
  while (queue.length) {
    const [cx, cy, clum] = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < 40 && ny >= 0 && ny < 40) tryPush(nx, ny, clum);
    }
  }

  // Percentile normalization (p5..p95) on foreground pixels for strong facial contrast
  const fg = [];
  for (let i = 0; i < 1600; i++) {
    if (!isBg[i]) fg.push(data[i]);
  }
  fg.sort((a, b) => a - b);
  const minL = fg[Math.floor(fg.length * 0.05)] ?? 0;
  const maxL = fg[Math.floor(fg.length * 0.95)] ?? 255;
  const span = Math.max(1, maxL - minL);

  const grid = [];
  for (let y = 0; y < 40; y++) {
    const row = [];
    for (let x = 0; x < 40; x++) {
      const idx = y * 40 + x;
      if (isBg[idx]) {
        row.push({ bg: true, norm: 0 });
      } else {
        const rawNorm = Math.max(0, Math.min(1, (data[idx] - minL) / span));
        // Mild gamma lift so skin highlights pop clearly in dark mode
        const norm = Math.pow(rawNorm, 0.82);
        row.push({ bg: false, norm });
      }
    }
    grid.push(row);
  }
  return grid;
}

const avatarGrid = await loadAvatarGrid(config.avatar);

// ---------- Streak calculation ----------

function computeStreaks(calendar) {
  const days = [];
  for (const w of calendar.weeks) {
    for (const d of w.contributionDays) days.push(d);
  }
  let longest = { count: 0, start: null, end: null, dates: new Set() };
  let curCount = 0;
  let curStart = null;
  let curDates = [];

  for (const d of days) {
    if (d.contributionCount > 0) {
      if (curCount === 0) curStart = d.date;
      curCount++;
      curDates.push(d.date);
      if (curCount > longest.count) {
        longest = { count: curCount, start: curStart, end: d.date, dates: new Set(curDates) };
      }
    } else {
      curCount = 0;
      curStart = null;
      curDates = [];
    }
  }

  // Current streak (allowing today to be 0 if yesterday had contributions)
  let current = { count: 0, start: null, end: null };
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) idx--;
  if (idx >= 0 && days[idx].contributionCount > 0) {
    const endDate = days[idx].date;
    let startDate = endDate;
    let c = 0;
    while (idx >= 0 && days[idx].contributionCount > 0) {
      startDate = days[idx].date;
      c++;
      idx--;
    }
    current = { count: c, start: startDate, end: endDate };
  }

  return {
    total: calendar.totalContributions,
    firstDate: days[0]?.date ?? '',
    lastDate: days[days.length - 1]?.date ?? '',
    longest,
    current,
  };
}

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m) - 1]} ${Number(d)}, ${y}`;
}

function fmtNum(n) {
  return Number(n).toLocaleString('en-US');
}

// ---------- Card wrapper ----------

function cardShell(width, height, theme, styleCss, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <style>
    ${styleCss}
    text { font-family: 'JetBrains Mono', monospace; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
  ${body}
</svg>
`;
}

function sampleBadge(x, y, theme) {
  return `<g transform="translate(${x},${y})">
    <rect width="92" height="22" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="46" y="15" text-anchor="middle" font-size="10" fill="${theme.secondary}">Sample data</text>
  </g>`;
}

// ---------- Card 1: Header (1280x420) ----------

async function renderHeader(theme, mode) {
  const W = 1280;
  const H = 420;
  const shades = make7Shades(theme.squares);
  const textUsed = `${config.role} ${config.location} ${config.username} @`;
  const fontCss = await fontFaceCss(textUsed, { bold: true });

  // Left: 40x40 portrait
  const cell = 7.2;
  const gap = 1.4;
  const step = cell + gap;
  const pX = 44;
  const pY = Math.round((H - 40 * step + gap) / 2);

  const portraitRects = [];
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const px = avatarGrid[y][x];
      let fill = shades[0];
      if (!px.bg) {
        // Flip shades between light and dark mode so face always reads naturally
        const shadeIdx = mode === 'light'
          ? 1 + Math.round((1 - px.norm) * 5)
          : 1 + Math.round(px.norm * 5);
        fill = shades[Math.max(1, Math.min(6, shadeIdx))];
      }
      const rx = (pX + x * step).toFixed(1);
      const ry = (pY + y * step).toFixed(1);
      const delay = ((x + y) * 0.018).toFixed(2);
      const cls = px.bg ? 'sq-bg' : 'sq-pop';
      portraitRects.push(`<rect class="${cls}" x="${rx}" y="${ry}" width="${cell}" height="${cell}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s"/>`);
    }
  }

  // Right: 5x7 pixel font name on a contribution-graph grid
  const nameMatrix = rasterizeName(config.headerName);
  const nameCols = nameMatrix[0].length;
  const gridCols = Math.max(nameCols + 4, 42);
  const gridRows = 11;
  const colOff = Math.floor((gridCols - nameCols) / 2);
  const rowOff = 2;

  const gCell = 15;
  const gGap = 4;
  const gStep = gCell + gGap;
  const gX = 430;
  const gY = 48;

  const rng = seededRandom('header-grid-' + config.headerName);
  const nameRects = [];
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const nr = r - rowOff;
      const nc = c - colOff;
      const isName = nr >= 0 && nr < 7 && nc >= 0 && nc < nameCols && nameMatrix[nr][nc];
      const rx = gX + c * gStep;
      const ry = gY + r * gStep;
      const bgLevel = rng() < 0.55 ? 0 : (rng() < 0.7 ? 1 : 2);
      const bgFill = theme.squares[bgLevel];
      if (isName) {
        const delay = (0.4 + c * 0.035).toFixed(2);
        nameRects.push(`<rect x="${rx}" y="${ry}" width="${gCell}" height="${gCell}" rx="3" fill="${bgFill}"/>`);
        nameRects.push(`<rect class="nm-sq" x="${rx}" y="${ry}" width="${gCell}" height="${gCell}" rx="3" fill="${theme.squares[4]}" style="animation-delay:${delay}s"/>`);
      } else {
        const delay = ((c + r) * 0.015).toFixed(2);
        nameRects.push(`<rect class="bg-sq" x="${rx}" y="${ry}" width="${gCell}" height="${gCell}" rx="3" fill="${bgFill}" style="animation-delay:${delay}s"/>`);
      }
    }
  }

  const roleLines = wrapText(config.role, 54);
  const roleSvg = roleLines.map((line, i) =>
    `<text class="txt-in" x="${gX}" y="${296 + i * 26}" font-size="17" font-weight="700" fill="${theme.text}" style="animation-delay:${(0.9 + i * 0.12).toFixed(2)}s">${esc(line)}</text>`
  ).join('');

  const locY = 296 + roleLines.length * 26 + 18;
  const locSvg = `
    <g class="txt-in" style="animation-delay:1.2s">
      <rect x="${gX}" y="${locY - 11}" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
      <text x="${gX + 18}" y="${locY}" font-size="14" fill="${theme.secondary}">${esc(config.location)}  ·  @${esc(config.username)}</text>
    </g>
  `;

  const styleCss = `
    ${fontCss}
    .sq-pop { transform-box: fill-box; transform-origin: center; animation: sqPop 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .sq-bg { animation: bgFade 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .bg-sq { animation: bgFade 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .nm-sq { transform-box: fill-box; transform-origin: center; animation: nameLit 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .txt-in { animation: txtFade 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.75); }
      10%, 84% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.75); }
    }
    @keyframes bgFade {
      0%, 2% { opacity: 0.2; }
      10%, 84% { opacity: 1; }
      93%, 100% { opacity: 0.2; }
    }
    @keyframes nameLit {
      0%, 7% { opacity: 0; transform: scale(0.78); filter: brightness(1); }
      15% { opacity: 1; transform: scale(1.04); filter: brightness(1.2); }
      22%, 44% { opacity: 1; transform: scale(1); filter: brightness(1); }
      52% { opacity: 1; transform: scale(1.03); filter: brightness(1.3); }
      60%, 84% { opacity: 1; transform: scale(1); filter: brightness(1); }
      93%, 100% { opacity: 0; transform: scale(0.78); filter: brightness(1); }
    }
    @keyframes txtFade {
      0%, 5% { opacity: 0; transform: translateY(4px); }
      14%, 85% { opacity: 1; transform: translateY(0); }
      93%, 100% { opacity: 0; transform: translateY(4px); }
    }
  `;

  return cardShell(W, H, theme, styleCss, `${portraitRects.join('')}${nameRects.join('')}${roleSvg}${locSvg}`);
}

// ---------- Card 2: About (git log --graph, 1280x300) ----------

async function renderAbout(theme) {
  const W = 1280;
  const H = 300;
  const items = config.about;
  const headerText = '$ git log --graph --oneline';
  const badgeText = '(HEAD -> main)';

  const hashes = items.map((it) => shortHash(it.message));
  const allText = [headerText, badgeText, ...hashes, ...items.map((i) => i.message + ' ' + i.date)].join(' ');
  const fontCss = await fontFaceCss(allText, { bold: true });

  const startY = 98;
  const rowH = 52;
  const lineX = 56;
  const totalLineH = (items.length - 1) * rowH;

  const rows = items.map((it, idx) => {
    const y = startY + idx * rowH;
    const delay = (0.3 + idx * 0.28).toFixed(2);
    const hash = hashes[idx];
    const headTag = idx === 0
      ? `<text x="166" y="${y + 5}" font-size="13" font-weight="700" fill="${theme.squares[3]}">${esc(badgeText)}</text>`
      : '';
    const msgX = idx === 0 ? 292 : 166;
    return `
      <g class="row-in" style="animation-delay:${delay}s">
        <rect x="${lineX - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="${idx === 0 ? theme.squares[4] : theme.squares[3]}"/>
        <text x="84" y="${y + 5}" font-size="13" font-weight="700" fill="${theme.secondary}">${hash}</text>
        ${headTag}
        <text x="${msgX}" y="${y + 5}" font-size="14" fill="${theme.text}">${esc(it.message)}</text>
        <text x="${W - 44}" y="${y + 5}" text-anchor="end" font-size="13" fill="${theme.secondary}">${esc(it.date)}</text>
      </g>
    `;
  }).join('');

  const styleCss = `
    ${fontCss}
    .branch-line { stroke-dasharray: ${totalLineH}; stroke-dashoffset: 0; animation: drawLine 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .row-in { animation: rowPop 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    @keyframes drawLine {
      0%, 2% { stroke-dashoffset: ${totalLineH}; opacity: 0.25; }
      16%, 84% { stroke-dashoffset: 0; opacity: 1; }
      93%, 100% { stroke-dashoffset: ${totalLineH}; opacity: 0.25; }
    }
    @keyframes rowPop {
      0%, 2% { opacity: 0; transform: translateX(-8px); }
      10%, 84% { opacity: 1; transform: translateX(0); }
      93%, 100% { opacity: 0; transform: translateX(-8px); }
    }
  `;

  const body = `
    <rect x="44" y="34" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="66" y="45" font-size="14" font-weight="700" fill="${theme.secondary}">${esc(headerText)}</text>
    <line class="branch-line" x1="${lineX}" y1="${startY}" x2="${lineX}" y2="${startY + totalLineH}" stroke="${theme.squares[2]}" stroke-width="2.5" stroke-linecap="round"/>
    ${rows}
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 3: Stack (8 square tiles per row, 1280x360) ----------

async function renderStack(theme) {
  const W = 1280;
  const cols = 8;
  const tile = 132;
  const gap = 18;
  const rowsCount = Math.ceil(config.stack.length / cols);
  const gridW = cols * tile + (cols - 1) * gap;
  const startX = Math.round((W - gridW) / 2);
  const startY = 74;
  const H = startY + rowsCount * tile + (rowsCount - 1) * gap + 34;

  const title = 'STACK';
  const allText = [title, ...config.stack.map((s) => s.name)].join(' ');
  const fontCss = await fontFaceCss(allText, { bold: true });

  const tiles = config.stack.map((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = startX + c * (tile + gap);
    const y = startY + r * (tile + gap);
    const delay = (0.1 + idx * 0.08).toFixed(2);
    const iconSvg = getIconSvg(item.icon, 40, theme.squares[4]);
    return `
      <g transform="translate(${x},${y})">
        <g class="tile" style="animation-delay:${delay}s">
          <rect width="${tile}" height="${tile}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
          <g transform="translate(${Math.round((tile - 40) / 2)}, 28)">${iconSvg}</g>
          <text x="${tile / 2}" y="102" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.text}">${esc(item.name)}</text>
        </g>
      </g>
    `;
  }).join('');

  const styleCss = `
    ${fontCss}
    .tile { transform-box: fill-box; transform-origin: center; animation: flipIn 20s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    @keyframes flipIn {
      0%, 2% { opacity: 0; transform: scale(0.84); }
      10%, 84% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.84); }
    }
  `;

  const body = `
    <rect x="${startX}" y="32" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="${startX + 22}" y="43" font-size="14" font-weight="700" fill="${theme.secondary}">${title}</text>
    ${tiles}
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 4: Stats (half width 630x320) ----------

async function renderStats(theme) {
  const W = 630;
  const H = 320;
  const s = ghData.stats;
  const items = [
    { label: 'Commits', value: s.commits },
    { label: 'PRs', value: s.prs },
    { label: 'Issues', value: s.issues },
    { label: 'Stars', value: s.stars },
    { label: 'Repos', value: s.repos },
  ];

  const maxLog = Math.max(1, ...items.map((i) => Math.log10(i.value + 1)));
  const maxBlocks = 9;
  const blockW = 54;
  const blockH = 14;
  const blockGap = 4;
  const baseY = 262;
  const startX = 62;
  const colStep = 112;

  const allText = ['STATS', 'Sample data', ...items.map((i) => `${i.label} ${fmtNum(i.value)}`)].join(' ');
  const fontCss = await fontFaceCss(allText, { bold: true });

  const towers = items.map((it, colIdx) => {
    const cx = startX + colIdx * colStep;
    const count = it.value === 0 ? 1 : Math.max(1, Math.round((Math.log10(it.value + 1) / maxLog) * maxBlocks));
    const blocks = [];
    for (let b = 0; b < count; b++) {
      const y = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.5));
      const delay = (0.15 + colIdx * 0.14 + b * 0.06).toFixed(2);
      blocks.push(`<rect class="blk" x="${cx}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`);
    }
    const topY = baseY - count * (blockH + blockGap) - 10;
    const numDelay = (0.25 + colIdx * 0.14 + count * 0.06).toFixed(2);
    return `
      ${blocks.join('')}
      <text class="num" x="${cx + blockW / 2}" y="${topY}" text-anchor="middle" font-size="14" font-weight="700" fill="${theme.text}" style="animation-delay:${numDelay}s">${esc(fmtNum(it.value))}</text>
      <text x="${cx + blockW / 2}" y="286" text-anchor="middle" font-size="12" fill="${theme.secondary}">${esc(it.label)}</text>
    `;
  }).join('');

  const styleCss = `
    ${fontCss}
    .blk { animation: dropIn 19s ease-in-out infinite; }
    .num { animation: fadeNum 19s ease-in-out infinite; }
    @keyframes dropIn {
      0%, 2% { opacity: 0; transform: translateY(-28px); }
      10%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(12px); }
    }
    @keyframes fadeNum {
      0%, 4% { opacity: 0; }
      12%, 84% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <rect x="32" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="54" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">STATS</text>
    ${ghData.isSample ? sampleBadge(W - 120, 22, theme) : ''}
    ${towers}
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 5: Languages (10x10 grid = 100%, half width 630x320) ----------

async function renderLanguages(theme) {
  const W = 630;
  const H = 320;
  const raw = ghData.languages ?? [];
  const totalSize = raw.reduce((a, b) => a + b.size, 0) || 1;
  const top = raw.slice(0, 4).map((l) => ({ name: l.name, size: l.size }));
  const restSize = raw.slice(4).reduce((a, b) => a + b.size, 0);
  if (restSize > 0) top.push({ name: 'Other', size: restSize });

  // Convert to integer percentages summing to 100
  const pcts = top.map((l) => ({ name: l.name, exact: (l.size / totalSize) * 100 }));
  const ints = pcts.map((p) => Math.floor(p.exact));
  let rem = 100 - ints.reduce((a, b) => a + b, 0);
  const order = pcts.map((p, i) => ({ i, frac: p.exact - ints[i] })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem; k++) ints[order[k % order.length].i]++;

  const items = top.map((l, i) => ({
    name: l.name,
    pct: ints[i],
    color: theme.squares[Math.max(0, 4 - i)],
  })).filter((l) => l.pct > 0);

  const cellColors = [];
  for (const it of items) {
    for (let k = 0; k < it.pct; k++) cellColors.push(it.color);
  }
  while (cellColors.length < 100) cellColors.push(theme.squares[0]);

  const allText = ['LANGUAGES', 'Sample data', ...items.map((i) => `${i.name} ${i.pct}%`)].join(' ');
  const fontCss = await fontFaceCss(allText, { bold: true });

  const gX = 36;
  const gY = 66;
  const cell = 18;
  const gap = 4;
  const step = cell + gap;

  const squares = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gX + c * step;
    const y = gY + r * step;
    const delay = (0.1 + i * 0.016).toFixed(2);
    squares.push(`<rect class="lsq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3.5" fill="${cellColors[i]}" style="animation-delay:${delay}s"/>`);
  }

  const legend = items.map((it, idx) => {
    const y = 84 + idx * 40;
    const delay = (0.3 + idx * 0.14).toFixed(2);
    return `
      <g class="leg" style="animation-delay:${delay}s">
        <rect x="292" y="${y - 12}" width="14" height="14" rx="3" fill="${it.color}"/>
        <text x="316" y="${y}" font-size="14" font-weight="700" fill="${theme.text}">${esc(it.name)}</text>
        <text x="${W - 36}" y="${y}" text-anchor="end" font-size="14" fill="${theme.secondary}">${it.pct}%</text>
      </g>
    `;
  }).join('');

  const styleCss = `
    ${fontCss}
    .lsq { transform-box: fill-box; transform-origin: center; animation: sqPop 19s ease-in-out infinite; }
    .leg { animation: legIn 19s ease-in-out infinite; }
    @keyframes sqPop {
      0%, 2% { opacity: 0; transform: scale(0.3); }
      9%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes legIn {
      0%, 3% { opacity: 0; }
      11%, 84% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <rect x="32" y="28" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="54" y="39" font-size="14" font-weight="700" fill="${theme.secondary}">LANGUAGES</text>
    ${ghData.isSample ? sampleBadge(W - 120, 22, theme) : ''}
    ${squares.join('')}
    ${legend}
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 6: Streak (full year graph + longest streak highlight, 1280x320) ----------

async function renderStreak(theme) {
  const W = 1280;
  const H = 320;
  const st = computeStreaks(ghData.calendar);
  const weeks = ghData.calendar.weeks;

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const totalRange = `${fmtDate(st.firstDate)} – ${fmtDate(st.lastDate)}`;
  const curRange = st.current.count > 0 ? `${fmtDate(st.current.start)} – ${fmtDate(st.current.end)}` : 'No active streak';
  const longRange = st.longest.count > 0 ? `${fmtDate(st.longest.start)} – ${fmtDate(st.longest.end)}` : '—';

  const allText = [
    'CONTRIBUTIONS & STREAK', 'Sample data',
    'Total Contributions', fmtNum(st.total), totalRange,
    'Current Streak', `${st.current.count} days`, curRange,
    'Longest Streak', `${st.longest.count} days`, longRange,
  ].join(' ');
  const fontCss = await fontFaceCss(allText, { bold: true });

  // Left: 53x7 graph
  const gX = 44;
  const gY = 78;
  const cell = 13;
  const gap = 3.5;
  const step = cell + gap;

  let streakOrder = 0;
  const rects = [];
  weeks.forEach((w, wi) => {
    w.contributionDays.forEach((d, di) => {
      const x = (gX + wi * step).toFixed(1);
      const y = (gY + di * step).toFixed(1);
      const lvl = levelMap[d.contributionLevel] ?? 0;
      const inLongest = st.longest.dates.has(d.date);
      if (inLongest) {
        const delay = (0.7 + streakOrder * 0.06).toFixed(2);
        streakOrder++;
        rects.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[lvl]}"/>`);
        rects.push(`<rect class="st-hi" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1" style="animation-delay:${delay}s"/>`);
      } else {
        const delay = (wi * 0.014).toFixed(2);
        rects.push(`<rect class="st-sq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[lvl]}" style="animation-delay:${delay}s"/>`);
      }
    });
  });

  // Right: 3 stat blocks beside the graph
  const infoX = 954;
  const metrics = [
    { label: 'Total Contributions', value: fmtNum(st.total), sub: totalRange },
    { label: 'Current Streak', value: `${st.current.count} days`, sub: curRange },
    { label: 'Longest Streak', value: `${st.longest.count} days`, sub: longRange },
  ];

  const metricsSvg = metrics.map((m, i) => {
    const y = 78 + i * 74;
    const delay = (0.3 + i * 0.16).toFixed(2);
    return `
      <g class="m-in" style="animation-delay:${delay}s">
        <rect x="${infoX}" y="${y}" width="282" height="62" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${infoX + 16}" y="${y + 22}" font-size="11" fill="${theme.secondary}">${esc(m.label)}</text>
        <text x="${infoX + 16}" y="${y + 45}" font-size="18" font-weight="700" fill="${theme.text}">${esc(m.value)}</text>
        <text x="${infoX + 266}" y="${y + 44}" text-anchor="end" font-size="10" fill="${theme.secondary}">${esc(m.sub)}</text>
      </g>
    `;
  }).join('');

  const styleCss = `
    ${fontCss}
    .st-sq { animation: sqIn 22s ease-in-out infinite; }
    .st-hi { transform-box: fill-box; transform-origin: center; animation: streakLit 22s ease-in-out infinite; }
    .m-in { animation: mIn 22s ease-in-out infinite; }
    @keyframes sqIn {
      0%, 2% { opacity: 0.1; }
      10%, 84% { opacity: 1; }
      92%, 100% { opacity: 0.1; }
    }
    @keyframes streakLit {
      0%, 8% { opacity: 0; transform: scale(0.4); }
      16% { opacity: 1; transform: scale(1.15); }
      22%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes mIn {
      0%, 2% { opacity: 0; transform: translateY(8px); }
      10%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(8px); }
    }
  `;

  const body = `
    <rect x="44" y="32" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
    <text x="66" y="43" font-size="14" font-weight="700" fill="${theme.secondary}">CONTRIBUTIONS &amp; STREAK</text>
    ${ghData.isSample ? sampleBadge(W - 136, 26, theme) : ''}
    ${rects.join('')}
    ${metricsSvg}
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 7: Projects Header (1280x76) & Project Cards (630x220) ----------

async function renderProjectsHeader(theme) {
  const W = 1280;
  const H = 76;
  const title = 'PROJECTS';
  const sub = 'Selected repositories & web applications';
  const fontCss = await fontFaceCss(`${title} ${sub}`, { bold: true });

  const squares = Array.from({ length: 5 }, (_, i) => {
    const x = 44 + i * 16;
    const delay = (i * 0.08).toFixed(2);
    return `<rect class="psq" x="${x}" y="32" width="12" height="12" rx="3" fill="${theme.squares[i]}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const styleCss = `
    ${fontCss}
    .psq { transform-box: fill-box; transform-origin: center; animation: pop 18s ease-in-out infinite; }
    @keyframes pop {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      10%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
  `;

  const body = `
    ${squares}
    <text x="134" y="43" font-size="15" font-weight="700" fill="${theme.text}">${title}</text>
    <text x="${W - 44}" y="43" text-anchor="end" font-size="13" fill="${theme.secondary}">${esc(sub)}</text>
  `;
  return cardShell(W, H, theme, styleCss, body);
}

async function renderProjectCard(project, idx, theme) {
  const W = 630;
  const H = 220;
  const descLines = wrapText(project.description, 56);
  const allText = [project.name, project.description, project.language, ...project.tags, '↗'].join(' ');
  const fontCss = await fontFaceCss(allText, { bold: true });

  const descSvg = descLines.map((line, i) =>
    `<text x="34" y="${92 + i * 22}" font-size="13" fill="${theme.secondary}">${esc(line)}</text>`
  ).join('');

  // Tags as square pills
  let tagX = 34;
  const tagY = 166;
  const tagsSvg = project.tags.map((tag, ti) => {
    const tw = Math.max(58, tag.length * 8.2 + 22);
    const delay = (0.3 + ti * 0.1).toFixed(2);
    const el = `
      <g class="t-pop" style="animation-delay:${delay}s">
        <rect x="${tagX}" y="${tagY}" width="${tw.toFixed(0)}" height="26" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${(tagX + tw / 2).toFixed(1)}" y="${tagY + 17}" text-anchor="middle" font-size="11" font-weight="700" fill="${theme.text}">${esc(tag)}</text>
      </g>
    `;
    tagX += tw + 10;
    return el;
  }).join('');

  const langColor = project.language === 'TypeScript' ? theme.squares[4] : theme.squares[3];
  const styleCss = `
    ${fontCss}
    .p-in { animation: cardIn 20s ease-in-out infinite; }
    .t-pop { transform-box: fill-box; transform-origin: center; animation: tagPop 20s ease-in-out infinite; }
    @keyframes cardIn {
      0%, 2% { opacity: 0; transform: translateY(6px); }
      10%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(6px); }
    }
    @keyframes tagPop {
      0%, 4% { opacity: 0; transform: scale(0.75); }
      12%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.75); }
    }
  `;

  const body = `
    <g class="p-in" style="animation-delay:${(idx * 0.12).toFixed(2)}s">
      <rect x="34" y="34" width="12" height="12" rx="3" fill="${theme.squares[3]}"/>
      <text x="56" y="45" font-size="17" font-weight="700" fill="${theme.text}">${esc(project.name)}</text>
      <text x="${W - 34}" y="45" text-anchor="end" font-size="16" fill="${theme.secondary}">↗</text>
      ${descSvg}
      <rect x="${W - 150}" y="${tagY + 7}" width="10" height="10" rx="2.5" fill="${langColor}"/>
      <text x="${W - 132}" y="${tagY + 16}" font-size="12" font-weight="700" fill="${theme.secondary}">${esc(project.language)}</text>
    </g>
    ${tagsSvg}
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 8: Link Buttons (295x84) ----------

async function renderLinkCard(link, idx, theme) {
  const W = 295;
  const H = 84;
  const fontCss = await fontFaceCss(`${link.label} ↗`, { bold: true });
  const iconSvg = getIconSvg(link.icon, 26, theme.squares[4]);

  const styleCss = `
    ${fontCss}
    .lk { transform-box: fill-box; transform-origin: center; animation: lkPop 18s ease-in-out infinite; }
    @keyframes lkPop {
      0%, 2% { opacity: 0; transform: scale(0.92); }
      10%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.92); }
    }
  `;

  const body = `
    <g class="lk" style="animation-delay:${(idx * 0.12).toFixed(2)}s">
      <rect x="20" y="20" width="44" height="44" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      <g transform="translate(29,29)">${iconSvg}</g>
      <text x="80" y="47" font-size="16" font-weight="700" fill="${theme.text}">${esc(link.label)}</text>
      <text x="${W - 24}" y="47" text-anchor="end" font-size="15" fill="${theme.secondary}">↗</text>
    </g>
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Card 9: Footer (1280x110) ----------

async function renderFooter(theme) {
  const W = 1280;
  const H = 110;
  const cmd = '$ git push origin main';
  const done = 'Everything up-to-date';
  const fontCss = await fontFaceCss(`${cmd} ${done}`, { bold: true });

  const count = 24;
  const sq = 16;
  const gap = 5;
  const barX = 330;
  const barY = 47;

  const barRects = Array.from({ length: count }, (_, i) => {
    const x = barX + i * (sq + gap);
    const delay = (0.2 + i * 0.06).toFixed(2);
    const shade = theme.squares[1 + Math.min(3, Math.floor((i / count) * 4))];
    return `
      <rect x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3" fill="${theme.squares[0]}"/>
      <rect class="fsq" x="${x}" y="${barY}" width="${sq}" height="${sq}" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>
    `;
  }).join('');

  const styleCss = `
    ${fontCss}
    .fsq { transform-box: fill-box; transform-origin: center; animation: fillSq 20s ease-in-out infinite; }
    .done { animation: doneIn 20s ease-in-out infinite; }
    @keyframes fillSq {
      0%, 3% { opacity: 0; transform: scale(0.3); }
      10%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes doneIn {
      0%, 16% { opacity: 0; }
      24%, 84% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
  `;

  const body = `
    <text x="44" y="60" font-size="15" font-weight="700" fill="${theme.text}">${esc(cmd)}</text>
    ${barRects}
    <text class="done" x="${W - 44}" y="60" text-anchor="end" font-size="15" font-weight="700" fill="${theme.squares[4]}">${esc(done)}</text>
  `;
  return cardShell(W, H, theme, styleCss, body);
}

// ---------- Render all cards (dark only) ----------

await fs.mkdir(CARDS_DIR, { recursive: true });
for (const f of await fs.readdir(CARDS_DIR)) {
  if (f.endsWith('-light.svg')) {
    await fs.unlink(path.join(CARDS_DIR, f));
  }
}

const cardTasks = [
  { name: 'header', render: (t, m) => renderHeader(t, m) },
  { name: 'about', render: (t) => renderAbout(t) },
  { name: 'stack', render: (t) => renderStack(t) },
  { name: 'stats', render: (t) => renderStats(t) },
  { name: 'languages', render: (t) => renderLanguages(t) },
  { name: 'streak', render: (t) => renderStreak(t) },
  { name: 'projects-header', render: (t) => renderProjectsHeader(t) },
  ...config.projects.map((p, i) => ({
    name: `project-${i + 1}`,
    render: (t) => renderProjectCard(p, i, t),
  })),
  ...config.links.map((l, i) => ({
    name: `link-${i + 1}`,
    render: (t) => renderLinkCard(l, i, t),
  })),
  { name: 'footer', render: (t) => renderFooter(t) },
];

const darkTheme = config.themes.dark;
for (const task of cardTasks) {
  const svg = await task.render(darkTheme, 'dark');
  const out = path.join(CARDS_DIR, `${task.name}-dark.svg`);
  await fs.writeFile(out, svg, 'utf8');
}

// ---------- Generate README.md ----------

function pictureTag(name, alt, width) {
  return `<img alt="${esc(alt)}" src="profile/cards/${name}-dark.svg" width="${width}">`;
}

const projectPairs = [];
for (let i = 0; i < config.projects.length; i += 2) {
  const p1 = config.projects[i];
  const p2 = config.projects[i + 1];
  const a1 = `<a href="${p1.url}">${pictureTag(`project-${i + 1}`, `${p1.name} — ${p1.description}`, '49%')}</a>`;
  const a2 = p2 ? ` <a href="${p2.url}">${pictureTag(`project-${i + 2}`, `${p2.name} — ${p2.description}`, '49%')}</a>` : '';
  projectPairs.push(`<p align="center">\n  ${a1}${a2}\n</p>`);
}

const linkRow = config.links.map((l, i) =>
  `<a href="${l.url}">${pictureTag(`link-${i + 1}`, `${l.label} link`, '23%')}</a>`
).join(' ');

const readme = `<!-- Generated by profile/render.mjs — edit profile/config.json instead -->

<p align="center">
  ${pictureTag('header', `${config.headerName} — ${config.role}`, '100%')}
</p>

<p align="center">
  ${pictureTag('about', `About ${config.headerName} as a git log graph`, '100%')}
</p>

<p align="center">
  ${pictureTag('stack', `Technology stack of ${config.headerName}`, '100%')}
</p>

<p align="center">
  ${pictureTag('stats', `GitHub statistics for ${config.username}`, '49%')} ${pictureTag('languages', `Top programming languages for ${config.username}`, '49%')}
</p>

<p align="center">
  ${pictureTag('streak', `GitHub contribution calendar and streaks for ${config.username}`, '100%')}
</p>

<p align="center">
  ${pictureTag('projects-header', 'Projects section heading', '100%')}
</p>

${projectPairs.join('\n\n')}

<p align="center">
  ${linkRow}
</p>

<p align="center">
  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}
</p>
`;

await fs.writeFile(README_PATH, readme, 'utf8');
console.log(`Rendered ${cardTasks.length} dark SVG cards (${ghData.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`);
