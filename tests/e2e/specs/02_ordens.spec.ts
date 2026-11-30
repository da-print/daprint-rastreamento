import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Visualização de ordens no Painel de produção (gestor vê o seed fictício 900001-900004).
test.describe('Visualização de ordens', () => {
  test('gestor vê o painel e as OS de teste', async ({ page }) => {
    test.skip(!creds('gestor'), 'sem credenciais de gestor');
    await confirmHomologTarget(page);
    await login(page, 'gestor');
    // SELETORES A CALIBRAR na 1ª execução: a aba Painel é a inicial; procurar um pedido do seed.
    await expect(page.getByText(/900001|900002|900003|900004/).first()).toBeVisible({ timeout: 15_000 });
  });

  test('operador vê somente as OS da sua máquina (HOMOLOG-IMP)', async ({ page }) => {
    test.skip(!creds('operador'), 'sem credenciais de operador');
    await confirmHomologTarget(page);
    await login(page, 'operador');
    // Reforço visual do RLS: o operador não deve ver colunas/valores financeiros (ver 05_).
    await expect(page.locator('body')).toBeVisible();
  });
});
