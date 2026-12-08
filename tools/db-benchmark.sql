-- Rodar somente num banco DE DESENVOLVIMENTO após db:seed.
-- Compara o plano com os índices compostos e sem eles, sem deixar a
-- remoção persistida. Os testes de exceção usam BEGIN/ROLLBACK.
-- Com 225 cobranças e 6 anomalias, seq scan pode ser mais eficiente:
-- neste tamanho, NÃO se deve prometer melhoria numérica automática.
\echo '===== COM OS ÍNDICES (estado atual) ====='
ANALYZE "charges";
ANALYZE "anomalies";
EXPLAIN (ANALYZE, BUFFERS)
SELECT "serviceCategory", SUM("billedCost")
FROM "charges" WHERE "month"='2026-09' AND "provider"='AWS'
GROUP BY "serviceCategory";
EXPLAIN (ANALYZE, BUFFERS)
SELECT "id", "severity", "detectedAt"
FROM "anomalies" WHERE "status"='OPEN'
ORDER BY "severity" ASC LIMIT 20;

\echo '===== SEM OS 2 ÍNDICES COMPOSTOS (DROP TRANSACIONAL) ====='
BEGIN;
DROP INDEX "charges_month_provider_category_idx";
DROP INDEX "anomalies_status_severity_idx";
EXPLAIN (ANALYZE, BUFFERS)
SELECT "serviceCategory", SUM("billedCost")
FROM "charges" WHERE "month"='2026-09' AND "provider"='AWS'
GROUP BY "serviceCategory";
EXPLAIN (ANALYZE, BUFFERS)
SELECT "id", "severity", "detectedAt"
FROM "anomalies" WHERE "status"='OPEN'
ORDER BY "severity" ASC LIMIT 20;
ROLLBACK;
\echo 'Índices originais restaurados pelo ROLLBACK.'
