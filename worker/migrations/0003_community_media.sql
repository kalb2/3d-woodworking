-- Community plan preview images (R2 keys) and build photos.

ALTER TABLE community_plans ADD COLUMN preview_image_key TEXT;

CREATE TABLE IF NOT EXISTS community_plan_photos (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  object_key TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'public',
  report_count INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (plan_id) REFERENCES community_plans(id)
);

CREATE INDEX IF NOT EXISTS community_plan_photos_plan
  ON community_plan_photos(plan_id, sort_order);

ALTER TABLE community_reports ADD COLUMN photo_id TEXT;

CREATE INDEX IF NOT EXISTS community_reports_photo
  ON community_reports(photo_id)
  WHERE photo_id IS NOT NULL;