-- Institution subscription, automatic disablement, and 2-month inactivity retention
ALTER TABLE clients ADD COLUMN subscription_status TEXT NOT NULL DEFAULT 'trial';
ALTER TABLE clients ADD COLUMN subscription_plan TEXT NOT NULL DEFAULT 'trial';
ALTER TABLE clients ADD COLUMN trial_ends_at TEXT;
ALTER TABLE clients ADD COLUMN subscription_ends_at TEXT;
ALTER TABLE clients ADD COLUMN disabled_at TEXT;
ALTER TABLE clients ADD COLUMN deletion_scheduled_at TEXT;
ALTER TABLE clients ADD COLUMN final_export_emailed_at TEXT;

UPDATE clients
SET trial_ends_at = datetime(created_at, '+14 days')
WHERE trial_ends_at IS NULL;
