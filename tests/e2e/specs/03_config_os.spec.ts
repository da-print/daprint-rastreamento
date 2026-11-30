import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Configurações da OS (popup "Ações" → Configurações; só gestor/editor).
// SELETORES A CALIBRAR na 1ª execução (SPA renderiza dinamicamente).
test.describe('Configurações da OS', () => {
  test('gestor abre Ações → Configurações da OS de um item em produção', async ({ page }) => {
    test.skip(!creds('gestor'), 'sem credenciais de gestor');
    await confirmHomologTarget(page);
    await login(page, 'gestor');
    // TODO(calibrar): localizar a linha da OS e o botão "Ações"; abrir "Configurações da OS".
    const acoes = page.getByRole('button', { name: /ações/i }).first();
    await expect(acoes).toBeVisible({ timeout: 15_000 });
    await acoes.click();
    await expect(page.getByText(/configura(ções|coes) da OS/i)).toBeVisible();
  });
});
