CREATE TABLE IF NOT EXISTS domino_comparisons (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  title TEXT NOT NULL,
  comparison_status TEXT NOT NULL DEFAULT 'fair',
  payload JSONB NOT NULL
);
