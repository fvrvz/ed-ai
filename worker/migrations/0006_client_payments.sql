CREATE TABLE IF NOT EXISTS client_payments (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  action TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_method TEXT DEFAULT 'manual',
  payment_ref TEXT,
  notes TEXT,
  period_days INTEGER NOT NULL DEFAULT 365,
  recorded_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_client_payments_client_id ON client_payments(client_id, created_at DESC);
