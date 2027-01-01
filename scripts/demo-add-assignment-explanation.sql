-- Migration additive de la branche et du schéma de démonstration uniquement.
-- À exécuter avec piquets_demo_app sur preview/demo/mode-test.
ALTER TABLE demo.assignments ADD COLUMN IF NOT EXISTS generation_explanation jsonb;
