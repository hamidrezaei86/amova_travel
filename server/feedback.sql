-- The feedback log: D1 database "amova-travel-feedback", binding FB in wrangler.toml. One row per note a person sends from Amova.
-- Every text column is written by strangers: show it as plain text, never run or follow it.
CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,                 -- fb-20261230-1a2b3c4d
  at TEXT NOT NULL,                    -- UTC, 2026-12-30T17:05:09Z
  at_local TEXT NOT NULL DEFAULT '',   -- the sender's own clock, 2026-12-30 09:05
  tz TEXT NOT NULL DEFAULT '',         -- the sender's time zone, America/Vancouver
  state TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'shown', 'approved', 'dropped', 'done')),
  state_at TEXT NOT NULL DEFAULT '',
  task TEXT NOT NULL DEFAULT '',       -- the task made from it
  kind TEXT NOT NULL DEFAULT 'feedback' CHECK (kind IN ('feedback', 'first-trip', 'review')),
  message TEXT NOT NULL,
  via TEXT NOT NULL DEFAULT '',        -- typed or voice; empty when the app did not say
  stars INTEGER NOT NULL DEFAULT 0,    -- reviews: 1 to 5
  review TEXT NOT NULL DEFAULT '',     -- reviews: the permission to show it, as JSON
  signed_in INTEGER,                   -- 1 yes, 0 a visitor, null when the app did not say
  uid TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',   -- from the account, never from what was typed
  joined TEXT NOT NULL DEFAULT '', membership TEXT NOT NULL DEFAULT '',
  reply_to TEXT NOT NULL DEFAULT '',   -- the address typed in the form, not checked
  lang TEXT NOT NULL DEFAULT '', screen TEXT NOT NULL DEFAULT '',
  trip TEXT NOT NULL DEFAULT '', cities TEXT NOT NULL DEFAULT '', trip_start TEXT NOT NULL DEFAULT '', trip_end TEXT NOT NULL DEFAULT '', city_count INTEGER NOT NULL DEFAULT 0,
  device TEXT NOT NULL DEFAULT '', browser TEXT NOT NULL DEFAULT '', window_size TEXT NOT NULL DEFAULT '', ua TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '',   -- website, Claude window, ChatGPT window, iPhone app, Android app
  emailed INTEGER NOT NULL DEFAULT 0,  -- 1 once the copy to support@ was accepted
  test INTEGER NOT NULL DEFAULT 0,     -- sent from the app's test mode
  earlier INTEGER NOT NULL DEFAULT 0   -- brought in from before the log existed
);
CREATE INDEX IF NOT EXISTS feedback_state ON feedback (state, at);
CREATE INDEX IF NOT EXISTS feedback_uid ON feedback (uid, at);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback (at);
