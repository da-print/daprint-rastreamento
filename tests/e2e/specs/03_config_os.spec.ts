import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Configurações da OS (popup "Ações" → Configurações; só gestor/editor).
// SELETORES A CALIBRAR na 1ª execução (SPA renderiza dinamicamente).
test.describe('Configurações da OS', () => {
  test('gestor abre Ações → Configurações da OS de um item em produção', async ({ page }) => {
    test.skip(!creds('gestor'), 'sem credenciais de gestor');
    await confirmHomologTarget(page);
    await login(page, 'gestor');
    // Só abre e fecha: NÃO clica em "Salvar roteiro desta OS".
    const acoes = page.getByRole('button', { name: /ações/i }).first();
    await expect(acoes).toBeVisible({ timeout: 15_000 });
    await acoes.click();
    await page.locator('#modal-acoes').getByRole('button', { name: /configurações desta OS/i }).click();
    const config = page.locator('#osr-modal');
    await expect(config.getByText('Configurações desta OS', { exact: true })).toBeVisible();
    await expect(config.getByText(/pedido 90000\d-1/)).toBeVisible();
    await config.getByRole('button', { name: 'Cancelar' }).click();
    await expect(config).toBeHidden();
  });
});
