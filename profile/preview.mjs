import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

const config = JSON.parse(await fs.readFile(path.join(__dirname, 'config.json'), 'utf8'));

function stackHtml(mode) {
  const img = (name, width, alt) =>
    `<img src="/profile/cards/${name}-${mode}.svg" alt="${alt}" style="width:${width};height:auto;display:inline-block;vertical-align:top;">`;

  const projectRows = [];
  for (let i = 0; i < config.projects.length; i += 2) {
    const p1 = config.projects[i];
    const p2 = config.projects[i + 1];
    projectRows.push(`
      <div class="row pair">
        <a href="${p1.url}" target="_blank" rel="noreferrer">${img(`project-${i + 1}`, '100%', p1.name)}</a>
        ${p2 ? `<a href="${p2.url}" target="_blank" rel="noreferrer">${img(`project-${i + 2}`, '100%', p2.name)}</a>` : ''}
      </div>
    `);
  }

  const links = config.links.map((l, i) =>
    `<a href="${l.url}" target="_blank" rel="noreferrer">${img(`link-${i + 1}`, '100%', l.label)}</a>`
  ).join('');

  return `
    <div class="readme ${mode}">
      <div class="row">${img('header', '100%', 'Header')}</div>
      <div class="row">${img('about', '100%', 'About')}</div>
      <div class="row">${img('stack', '100%', 'Stack')}</div>
      <div class="row pair">
        ${img('stats', '100%', 'Stats')}
        ${img('languages', '100%', 'Languages')}
      </div>
      <div class="row">${img('streak', '100%', 'Streak')}</div>
      <div class="row">${img('projects-header', '100%', 'Projects')}</div>
      ${projectRows.join('')}
      <div class="row links">${links}</div>
      <div class="row">${img('footer', '100%', 'Footer')}</div>
    </div>
  `;
}

const HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>SnuflyNoctis — GitHub Profile Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: #0d1117;
      color: #e6edf3;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      background: #161b22;
      border-bottom: 1px solid #30363d;
    }
    .tabs { display: flex; gap: 8px; }
    button {
      background: #21262d;
      color: #e6edf3;
      border: 1px solid #30363d;
      padding: 6px 14px;
      border-radius: 6px;
      cursor: pointer;
      font: inherit;
      font-size: 13px;
    }
    button.active { background: #26a641; border-color: #26a641; color: #fff; }
    main {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 28px;
      padding: 28px 16px 64px;
    }
    .pane { width: 100%; max-width: 896px; }
    .pane.hidden { display: none; }
    .pane h2 { font-size: 13px; margin: 0 0 10px; opacity: 0.8; }
    .readme {
      padding: 24px;
      border-radius: 12px;
      border: 1px solid #30363d;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .readme.light { background: #ffffff; border-color: #d0d7de; }
    .readme.dark { background: #0d1117; border-color: #30363d; }
    .row { width: 100%; }
    .row.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .row.links { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .row a { display: block; text-decoration: none; }
  </style>
</head>
<body>
  <header>
    <div><strong>SnuflyNoctis</strong> · GitHub README Preview (896px · Dark)</div>
  </header>
  <main>
    <section class="pane" id="pane-dark">
      ${stackHtml('dark')}
    </section>
  </main>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
    const filePath = path.join(ROOT, urlPath);
    try {
      const buf = await fs.readFile(filePath);
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(buf);
      return;
    } catch {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
  }
  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview running at http://127.0.0.1:${PORT}`);
});
