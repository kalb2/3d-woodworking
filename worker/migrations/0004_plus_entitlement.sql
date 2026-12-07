-- Workbench Plus entitlement (mirrors App Store purchases for cloud sync gating).
ALTER TABLE accounts ADD COLUMN plus_lifetime INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN plus_expires_at INTEGER;