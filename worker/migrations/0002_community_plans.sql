-- Public community plans (Phase 1). price_tier is reserved for paid featured plans (Phase 2).

CREATE TABLE IF NOT EXISTS community_plans (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL,
  preview_json TEXT,
  published_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  featured INTEGER NOT NULL DEFAULT 0,
  price_tier INTEGER,
  report_count INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (creator_id) REFERENCES accounts(id)
);

CREATE INDEX IF NOT EXISTS community_plans_feed
  ON community_plans(visibility, published_at DESC);

CREATE INDEX IF NOT EXISTS community_plans_creator
  ON community_plans(creator_id, published_at DESC);

CREATE INDEX IF NOT EXISTS community_plans_featured
  ON community_plans(featured, visibility, published_at DESC)
  WHERE featured = 1 AND visibility = 'public';

CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  reporter_id TEXT,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (plan_id) REFERENCES community_plans(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS community_reports_unique
  ON community_reports(plan_id, reporter_id)
  WHERE reporter_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS community_reports_plan
  ON community_reports(plan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS community_blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id),
  FOREIGN KEY (blocker_id) REFERENCES accounts(id),
  FOREIGN KEY (blocked_id) REFERENCES accounts(id)
);