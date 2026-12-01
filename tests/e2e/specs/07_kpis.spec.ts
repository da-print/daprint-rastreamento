import { test, expect, confirmHomologTarget } from '../support/fixtures';
import { login, creds } from '../support/auth';

// Camada C — aba KPIs (redesign premium). SOMENTE LEITURA: só abre a aba e inspeciona o
// render (cards/painéis/estado vazio) + a proteção financeira por perfil. Não grava nada.
// Homologação não tem apontamentos (ops sem evento) => os painéis caem em estado vazio;
// as asserções validam ESTRUTURA e PERMISSÃO, não números.
test.describe('Aba KPIs (redesign)', () => {
  test('gestor: cabeçalho, 6 cards, gráficos, matéria-prima financeira e exportar', async ({ page }) => {
    test.skip(!creds('gestor'), 'sem credenciais de gestor');
    await confirmHomologTarget(page);
    await login(page, 'gestor');
    await page.locator('[data-aba="kpis"]').first().click();
    const view = page.locator('#kpis-view');
    await expect(view).toBeVisible({ timeout: 15_000 });
    await expect(view.getByRole('heading', { name: /KPIs de Produção/ })).toBeVisible();
    // 6 cards premium
    await expect(page.locator('#kpi-cards .kcard')).toHaveCount(6, { timeout: 15_000 });
    // filtros e ações
    await expect(page.locator('#kpi-periodo')).toBeVisible();
    await expect(page.getByRole('button', { name: /Aplicar filtros/ })).toBeVisible();
    await expect(page.locator('#kpi-exportar')).toBeVisible();
    // os 3 painéis de gráfico
    await expect(view.getByText('Produção: Real vs. Previsto')).toBeVisible();
    await expect(view.getByText('Paradas por Motivo')).toBeVisible();
    await expect(view.getByText('Aproveitamento de Tempo')).toBeVisible();
    await expect(view.getByText('Desempenho por Máquina')).toBeVisible();
    // gestor (podeEditar) => painel de matéria-prima com rótulo de custo
    await expect(view.getByText(/Matéria-prima \(Custo de Produção\)/)).toBeVisible();
  });

  test('operador: visão pessoal e SEM valores financeiros expostos', async ({ page }) => {
    test.skip(!creds('operador'), 'sem credenciais de operador');
    await confirmHomologTarget(page);
    await login(page, 'operador');
    await page.locator('[data-aba="kpis"]').first().click();
    const view = page.locator('#kpis-view');
    await expect(view).toBeVisible({ timeout: 15_000 });
    // cards da visão pessoal do operador (renderKpiOperador)
    await expect(page.locator('#kpi-cards .kcard').first()).toBeVisible({ timeout: 15_000 });
    await expect(view.getByText('Minhas ordens')).toBeVisible();
    // filtros de gestor ficam ocultos para o operador
    await expect(page.locator('#kpi-grupo')).toBeHidden();
    await expect(page.locator('#kpi-cliente')).toBeHidden();
    // proteção financeira: nenhum valor de custo/MP visível na aba KPIs do operador
    const financeiro = /R\$|ICMS|\bIPI\b|valor\/m²|Custo de Produção/i;
    expect(await view.innerText()).not.toMatch(financeiro);
  });
});
