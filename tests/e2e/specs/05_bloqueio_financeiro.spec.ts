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
    // Reforço visual do RLS: nenhum valor financeiro de MP deve aparecer.
    await expect(page.getByText(/valor\/m²|ICMS|R\$\s*\/\s*m²/i)).toHaveCount(0);
  });
});
