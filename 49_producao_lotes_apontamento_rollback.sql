-- Rollback do 49_producao_lotes_apontamento.sql
-- Remove a RPC finalizar_lote. NÃO desfaz lotes já finalizados nem apontamentos gravados
-- (isso é dado de produção; para reverter um lote específico use excluir_ultimo_apontamento).
drop function if exists public.finalizar_lote(uuid);
