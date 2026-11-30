// extract.mjs — extrai funções nomeadas do app.html SEM alterá-lo.
// Lê o texto, localiza `function NOME(` no nível superior e faz brace-matching
// pulando strings e comentários (as funções-alvo não têm chaves dentro de strings
// nem regex com chaves), devolvendo o código-fonte EXATO de cada função.
import { readFileSync } from 'node:fs';

function skipString(src, i, quote) {
  for (i++; i < src.length; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (src[i] === quote) return i;
  }
  return src.length;
}

function matchBrace(src, i) {
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(src, i, c); continue; }
    if (c === '/' && src[i + 1] === '/') { const n = src.indexOf('\n', i); i = n < 0 ? src.length : n; continue; }
    if (c === '/' && src[i + 1] === '*') { const n = src.indexOf('*/', i + 2); i = n < 0 ? src.length : n + 1; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i; }
  }
  throw new Error('chave nao fechada');
}

export function extractFunctions(appHtmlPath, names) {
  const src = readFileSync(appHtmlPath, 'utf8');
  const out = {};
  for (const name of names) {
    const re = new RegExp('(^|\\n)function\\s+' + name + '\\s*\\(');
    const m = re.exec(src);
    if (!m) throw new Error('funcao nao encontrada no app.html: ' + name);
    const start = m.index + (m[1] ? 1 : 0);
    const paramEnd = src.indexOf(')', start);
    const brace = src.indexOf('{', paramEnd);
    const end = matchBrace(src, brace);
    out[name] = src.slice(start, end + 1);
  }
  return out;
}
