// serve-homolog.mjs — servidor estático ZERO-dependência da pasta ../../homolog,
// iniciado automaticamente pelo Playwright (webServer). Serve SÓ arquivos locais da
// pasta homolog/ (cujo config.js aponta para a branch jtbomdvnkilbsniatejs). Não faz
// proxy nem fala com produção. Porta: HOMOLOG_PORT ou 5500.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize, sep } from 'node:path';

const ROOT = fileURLToPath(new URL('../../homolog', import.meta.url));
const PORT = Number(process.env.HOMOLOG_PORT) || 5500;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (p === '/' || p === '') p = '/index.html';
    const full = normalize(join(ROOT, p));
    if (full !== ROOT && !full.startsWith(ROOT + sep)) { res.writeHead(403); return res.end('forbidden'); } // anti path-traversal
    const body = await readFile(full);
    res.writeHead(200, { 'content-type': TYPES[extname(full)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(PORT, '127.0.0.1', () => console.log(`[homolog] servidor estático em http://127.0.0.1:${PORT} (pasta homolog/)`));
