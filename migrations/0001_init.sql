-- Sigil initial schema.
-- records: current state of every task / area / setting, stored as JSON.
-- events:  append-only history (create, edit, complete, check-in, timer...). XP lives here.
-- rev:     a server-wide counter so devices can ask "what changed since rev N?".

CREATE TABLE IF NOT EXISTS records (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  data        TEXT NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted     INTEGER NOT NULL DEFAULT 0,
  rev         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_records_rev ON records(rev);

CREATE TABLE IF NOT EXISTS events (
  id       TEXT PRIMARY KEY,
  task_id  TEXT,
  type     TEXT NOT NULL,
  at       INTEGER NOT NULL,
  xp       INTEGER NOT NULL DEFAULT 0,
  data     TEXT,
  rev      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_rev ON events(rev);

CREATE TABLE IF NOT EXISTS meta (
  k  TEXT PRIMARY KEY,
  v  INTEGER NOT NULL
);
INSERT OR IGNORE INTO meta (k, v) VALUES ('rev', 0);
