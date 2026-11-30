import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Apontamentos e movimentações produtivas (operador/gestor) pela UI.
// SELETORES A CALIBRAR. Exercita o fluxo que a Camada A (grupo G) cobre no banco.
test.describe('Apontamentos / movimentações produtivas', () => {
  test('fluxo setup → produção → parada → retomar (item em produção)', async ({ page }) => {
    test.skip(!creds('operador') && !creds('gestor'), 'sem credenciais');
    await confirmHomologTarget(page);
    await login(page, creds('operador') ? 'operador' : 'gestor');
    // TODO(calibrar): abrir o modal "Apontamento" de um item; Iniciar setup (máquina),
    // Finalizar setup, Iniciar produção, Lançar trecho, Parada (motivo), Retomar.
    // Verificar badges de status/cronômetro. Usar OS fictícia; não tocar OS reais.
    test.fixme(true, 'fluxo de apontamento depende de seletores a calibrar na 1ª execução');
  });
});
