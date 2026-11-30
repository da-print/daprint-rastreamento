import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';
import type { Papel } from '../support/auth';

const papeis: Papel[] = ['gestor', 'editor', 'operador', 'rep'];

test.describe('Login por perfil', () => {
  test.beforeAll(async () => { /* confirmação de alvo é feita em cada teste via página */ });

  for (const papel of papeis) {
    test('login ' + papel, async ({ page }) => {
      test.skip(!creds(papel), 'sem credenciais de ' + papel + ' (variáveis de ambiente)');
      await confirmHomologTarget(page);
      await login(page, papel);
      await expect(page).toHaveURL(/app\.html/);
      // app carregou (algum conteúdo do SPA visível)
      await expect(page.locator('body')).toBeVisible();
    });
  }
});
