// tools/build.mjs — monta o app.html (arquivo ÚNICO p/ o deploy manual) a partir do shell
// (app.shell.html) + os módulos JS em src/. OBJETIVO: modularizar o código-fonte SEM mudar o
// artefato publicado — o app.html gerado é idêntico ao que vai pro ar.
//
//   node tools/build.mjs           -> gera/atualiza o app.html
//   node tools/build.mjs --check   -> NÃO escreve; falha se o app.html estiver fora de sincronia
//                                     (use em CI / antes de publicar)
//
// IMPORTANTE: com o build ativo, EDITE os arquivos em src/ (não o app.html direto) e rode o build.
// O app.html continua versionado (preview/testes/deploy leem ele), mas é GERADO.
import fs from 'node:fs';

const MARK = '/*__INJECT_APP_MAIN__*/';
const shellPath = new URL('../app.shell.html', import.meta.url);
const mainPath  = new URL('../src/app.main.js', import.meta.url);
const target    = new URL('../app.html', import.meta.url);

const shell = fs.readFileSync(shellPath, 'utf8');
const main  = fs.readFileSync(mainPath, 'utf8');

const parts = shell.split(MARK);
if (parts.length !== 2) {
  console.error('ERRO: marcador ' + MARK + ' ausente ou duplicado em app.shell.html');
  process.exit(1);
}
const out = parts[0] + main + parts[1]; // split/join evita o tratamento de $ do String.replace

if (process.argv.includes('--check')) {
  const cur = fs.readFileSync(target, 'utf8');
  if (cur !== out) {
    console.error('app.html está FORA DE SINCRONIA com src/. Rode: node tools/build.mjs');
    process.exit(1);
  }
  console.log('OK: app.html em sincronia com src/app.main.js (' + out.length + ' chars).');
} else {
  fs.writeFileSync(target, out, 'utf8');
  console.log('app.html gerado: ' + out.length + ' chars.');
}
