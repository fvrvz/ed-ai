ALTER TABLE users ADD COLUMN avatar_key TEXT;
ALTER TABLE users ADD COLUMN date_of_birth TEXT;
ALTER TABLE users ADD COLUMN address TEXT;
ALTER TABLE users ADD COLUMN bio TEXT;

ALTER TABLE user_groups ADD COLUMN unit_type TEXT NOT NULL DEFAULT 'class';
ALTER TABLE user_groups ADD COLUMN parent_group_id TEXT;
ALTER TABLE user_groups ADD COLUMN head_user_id TEXT;
ALTER TABLE user_groups ADD COLUMN head_permissions_json TEXT NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  target_label TEXT,
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_client_created ON audit_logs(client_id, created_at DESC);
