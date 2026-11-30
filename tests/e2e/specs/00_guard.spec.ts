import { test, expect, confirmHomologTarget, supabaseRefFromConfig, HOMOLOG_REF, PROD_REF } from '../support/fixtures';

// Guard obrigatório: confirma o projeto de destino ANTES de qualquer outro teste.
// Checa o SUPABASE_URL EFETIVO (não a mera presença das strings de ref, que o próprio
// config.js de homolog contém nas suas constantes de bloqueio).
test.describe('Guard de ambiente', () => {
  test('baseURL definida e SUPABASE_URL aponta para a branch de homolog (não produção)', async ({ page }) => {
    expect(process.env.E2E_BASE_URL, 'defina E2E_BASE_URL apontando para o frontend de homolog').toBeTruthy();
    await confirmHomologTarget(page); // lança se o ref efetivo for produção ou não-homolog
    const cfg = await page.evaluate(async () => (await fetch('/config.js')).text());
    const ref = supabaseRefFromConfig(cfg);
    expect(ref).toBe(HOMOLOG_REF);
    expect(ref).not.toBe(PROD_REF);
  });
});
