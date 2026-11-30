import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Inclusão / alteração / remoção de matéria-prima na OS (via Configurações da OS → gestor).
// Exercita, pela UI, o mesmo caminho que a Camada A testa no banco (RPC set_ordem_mp).
// SELETORES A CALIBRAR. Usa a OS fictícia 900003 (sem MP) para não afetar dados reais.
test.describe('Matéria-prima na OS (incluir/alterar/remover)', () => {
  test('gestor define, altera e remove a MP da OS 900003', async ({ page }) => {
    test.skip(!creds('gestor'), 'sem credenciais de gestor');
    await confirmHomologTarget(page);
    await login(page, 'gestor');
    // TODO(calibrar): abrir Configurações da OS 900003; selecionar MP (HOMOLOG-MP-A),
    // salvar; reabrir e trocar p/ HOMOLOG-MP-B; salvar; reabrir e remover; salvar.
    // Verificação: a OS reflete a MP escolhida; ao remover, volta a "sem MP".
    test.fixme(true, 'specs de CRUD de MP dependem de seletores a calibrar na 1ª execução');
  });
});
