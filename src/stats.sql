-- One row for each shared playthrough. id is a keyed hash, day the date of the last update; everything else is in data (src/stats-api.mjs, clean).
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  hours REAL NOT NULL,
  cards INTEGER NOT NULL,
  data TEXT NOT NULL
) WITHOUT ROWID;
-- The finished statistics, so that a page view reads one row.
CREATE TABLE IF NOT EXISTS stats (one INTEGER PRIMARY KEY CHECK (one = 1), at INTEGER NOT NULL, data TEXT NOT NULL);
INSERT OR IGNORE INTO stats VALUES (1, 0, '');
-- How many new playthroughs came in on each day, for the daily limit.
CREATE TABLE IF NOT EXISTS added (day TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID;
