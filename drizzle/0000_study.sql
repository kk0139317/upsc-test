CREATE TABLE profile_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL,
 username TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE test_attempts (
 id TEXT PRIMARY KEY NOT NULL,
 username TEXT NOT NULL,
 set_id TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 submitted_at INTEGER,
 payload TEXT NOT NULL,
 result TEXT
);
--> statement-breakpoint
CREATE INDEX test_attempts_user_set ON test_attempts(username, set_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE extra_sets (
 set_id TEXT PRIMARY KEY NOT NULL,
 payload TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE login_limits (
 scope TEXT PRIMARY KEY NOT NULL,
 tries INTEGER NOT NULL,
 until_at INTEGER NOT NULL
);
