-- The installation itself: which upgrades it has had, who it is, and the maintenance work done on it.
-- Never edit this file once released: a change is a new, higher-numbered file.
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY CHECK (version >= 1),
  name TEXT NOT NULL,
  checksum TEXT NOT NULL CHECK (length(checksum) = 64),
  applied_at TEXT NOT NULL
) STRICT;

-- One row. writer_epoch goes up each time a writer opens the database; a writer whose number is no longer here may not save.
CREATE TABLE installation (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  installation_id TEXT NOT NULL,
  generation_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  writer_epoch INTEGER NOT NULL DEFAULT 0 CHECK (writer_epoch >= 0)
) STRICT;

-- Maintenance work (upgrades, imports, backups). The reason is a code: no names, chat, keys or saves are written here.
CREATE TABLE storage_jobs (
  job_id TEXT PRIMARY KEY,
  job TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('running', 'done', 'failed')),
  reason TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  CHECK ((state = 'running') = (finished_at IS NULL))
) STRICT;

CREATE INDEX storage_jobs_started ON storage_jobs (started_at);
