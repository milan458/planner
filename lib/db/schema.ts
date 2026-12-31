// One row per brand everywhere: values from different brands are stored side by
// side and only chosen between when they are read (see lib/data/dataset.ts).
export const SCHEMA_VERSION = 3;

export const schema = `
CREATE TABLE daily (
  date TEXT NOT NULL, source TEXT NOT NULL,
  hrv REAL, resting_hr REAL, overnight_low REAL, breathing REAL, oxygen REAL, steps INTEGER,
  PRIMARY KEY (date, source)
) STRICT;

CREATE TABLE sleep (
  date TEXT NOT NULL, source TEXT NOT NULL,          -- filed under the wake-up date
  start TEXT NOT NULL, end TEXT NOT NULL,            -- local time with offset
  deep REAL, rem REAL, light REAL, awake REAL,       -- minutes
  asleep REAL,                                       -- total, for bands that give no stages
  PRIMARY KEY (date, source)
) STRICT;

CREATE TABLE workout (
  id TEXT PRIMARY KEY,                               -- "<source>:<the brand's own id>"
  source TEXT NOT NULL, date TEXT NOT NULL, start TEXT NOT NULL,
  type TEXT NOT NULL, name TEXT NOT NULL,
  duration_s REAL NOT NULL, distance_m REAL, ascent_m REAL,
  avg_hr REAL, max_hr REAL,
  route_state TEXT NOT NULL DEFAULT 'none'           -- none | wanted | unread | done
) STRICT;
CREATE INDEX workout_date ON workout(date);

CREATE TABLE route_point (
  workout_id TEXT NOT NULL REFERENCES workout(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
  t REAL NOT NULL,                                   -- seconds since the start
  ele REAL, pace REAL,                               -- metres, seconds per km
  PRIMARY KEY (workout_id, seq)
) STRICT, WITHOUT ROWID;

CREATE TABLE strength_set (
  id INTEGER PRIMARY KEY, date TEXT NOT NULL, workout_id TEXT,
  exercise TEXT NOT NULL, sets INTEGER NOT NULL, reps INTEGER NOT NULL, weight_kg REAL
) STRICT;
CREATE INDEX strength_date ON strength_set(date);

CREATE TABLE checkin (
  date TEXT PRIMARY KEY, water_ml INTEGER NOT NULL, protein_g INTEGER NOT NULL,
  supplements TEXT NOT NULL, cups TEXT NOT NULL,     -- JSON
  bedtime REAL NOT NULL, wake REAL NOT NULL,         -- hour of the day
  energy INTEGER                                     -- 1 to 5, null until answered
) STRICT;

CREATE TABLE plan_session (
  id INTEGER PRIMARY KEY, date TEXT NOT NULL, time REAL, type TEXT NOT NULL,
  title TEXT NOT NULL, note TEXT,
  distance_m REAL, duration_s REAL, target_hr INTEGER,
  workout_id TEXT,
  plan_id TEXT,                                      -- the generated plan it came from; null when added by hand
  kind TEXT,                                         -- easy | long | tempo | intervals | race | strength
  exercises TEXT                                     -- JSON, for strength
) STRICT;
CREATE INDEX plan_date ON plan_session(date);

CREATE TABLE plan (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL,
  start TEXT NOT NULL, end TEXT NOT NULL, answers TEXT NOT NULL
) STRICT;

CREATE TABLE body (date TEXT PRIMARY KEY, weight_kg REAL NOT NULL) STRICT;

CREATE TABLE source (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL,                               -- connected | reconnect | waiting
  connected_at TEXT NOT NULL, last_success TEXT, newest_reading TEXT, key_expiry TEXT,
  message TEXT, retry_after TEXT,
  progress TEXT                                      -- JSON: how far the first load has got
) STRICT;

CREATE TABLE calendar (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, added_at TEXT NOT NULL,
  last_success TEXT, message TEXT                    -- its link is in the private file, not here
) STRICT;
CREATE TABLE calendar_event (
  calendar_id TEXT NOT NULL REFERENCES calendar(id) ON DELETE CASCADE,
  date TEXT NOT NULL, start REAL, end REAL,          -- hours of that day; null when it lasts all day
  title TEXT NOT NULL, free INTEGER NOT NULL
) STRICT;
CREATE INDEX calendar_event_date ON calendar_event(date);

CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
`;

/** What brings an older file up to the next version, by the version it starts from. */
export const upgrades: Record<number, string> = {
  1: `
ALTER TABLE plan_session ADD COLUMN plan_id TEXT;
ALTER TABLE plan_session ADD COLUMN kind TEXT;
ALTER TABLE plan_session ADD COLUMN exercises TEXT;
CREATE TABLE plan (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL,
  start TEXT NOT NULL, end TEXT NOT NULL, answers TEXT NOT NULL
) STRICT;
CREATE TABLE body (date TEXT PRIMARY KEY, weight_kg REAL NOT NULL) STRICT;
`,
  2: `
CREATE TABLE calendar (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, added_at TEXT NOT NULL,
  last_success TEXT, message TEXT                    -- its link is in the private file, not here
) STRICT;
CREATE TABLE calendar_event (
  calendar_id TEXT NOT NULL REFERENCES calendar(id) ON DELETE CASCADE,
  date TEXT NOT NULL, start REAL, end REAL,          -- hours of that day; null when it lasts all day
  title TEXT NOT NULL, free INTEGER NOT NULL
) STRICT;
CREATE INDEX calendar_event_date ON calendar_event(date);
`,
};
