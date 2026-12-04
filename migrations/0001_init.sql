-- ChimeraOps D1 schema. Apply with: npx wrangler d1 migrations apply chimeraops --remote
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  title TEXT NOT NULL,
  incident_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  role TEXT NOT NULL,
  handle TEXT,
  body TEXT NOT NULL,
  timestamp TEXT
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages (conversation_id, position);

CREATE INDEX IF NOT EXISTS idx_conversations_owner ON conversations (owner, updated_at);

CREATE TABLE IF NOT EXISTS incident_runs (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  incident_id TEXT NOT NULL,
  patched INTEGER NOT NULL,
  all_healthy INTEGER NOT NULL,
  probes_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispatch_receipts (
  dispatch_id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  external_url TEXT,
  detail TEXT,
  target TEXT,
  created_at TEXT NOT NULL
);
