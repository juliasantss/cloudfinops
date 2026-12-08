-- Migração incremental: substitui os índices existentes por compostos.
-- PostgreSQL: índices de múltiplas colunas também atendem filtros pelo
-- prefixo à esquerda, logo [month,provider,category] cobre [month,provider].
-- A mesma ideia se aplica ao status das anomalias.
DROP INDEX IF EXISTS "charges_month_provider_idx";
CREATE INDEX IF NOT EXISTS "charges_month_provider_category_idx"
  ON "charges"("month", "provider", "serviceCategory");

DROP INDEX IF EXISTS "anomalies_status_idx";
CREATE INDEX IF NOT EXISTS "anomalies_status_severity_idx"
  ON "anomalies"("status", "severity");
