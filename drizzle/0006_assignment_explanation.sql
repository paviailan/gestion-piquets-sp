-- Durable migration for persisted generation explanations. Existing rows remain NULL.
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS generation_explanation jsonb;
