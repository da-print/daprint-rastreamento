import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Bloqueio financeiro por perfil (T6 autenticado — fecha a lacuna da Camada A).
// Editor/operador NÃO devem conseguir gravar/ver custo de MP da OS.
test.describe('Bloqueio financeiro por perfil', () => {
  test('editor não grava MP (gate sou_gestor) — vê aviso, sem sucesso', async ({ page }) => {
    test.skip(!creds('editor'), 'sem credenciais de editor');
    await confirmHomologTarget(page);
    await login(page, 'editor');
    // TODO(calibrar): tentar definir MP na OS 900003 como editor; esperar alerta
    // "Sem permissão"/"gravação PARCIAL" e NENHUM sucesso.
    test.fixme(true, 'depende de seletores/alerta a calibrar; equivalente ao E/T6 da Camada A');
  });

  test('operador não vê valores financeiros (ICMS/valor/m²) no painel/ficha', async ({ page }) => {
    test.skip(!creds('operador'), 'sem credenciais de operador');
    await confirmHomologTarget(page);
    await login(page, 'operador');
    // Reforço visual do RLS: nenhum valor financeiro de MP deve APARECER. Usa innerText
    // (só texto visível): o HTML traz rótulos estáticos ocultos de telas de outros perfis.
    const financeiro = /valor\/m²|ICMS|\bIPI\b|R\$|FORN-TESTE/i;
    // Espera os dados carregarem; sem isso a checagem passaria com a tela vazia.
    await expect(page.locator('#painel-view').getByText('900003-1')).toBeVisible({ timeout: 15_000 });
    expect(await page.locator('body').innerText()).not.toMatch(financeiro);
    // Ficha técnica (popup somente leitura).
    await page.getByRole('button', { name: /ações/i }).first().click();
    await page.locator('#modal-acoes').getByRole('button', { name: /ver ficha/i }).click();
    const ficha = page.locator('#modal-verficha');
    await expect(ficha.getByText('Largura substrato')).toBeVisible();
    expect(await ficha.innerText()).not.toMatch(financeiro);
  });
});
