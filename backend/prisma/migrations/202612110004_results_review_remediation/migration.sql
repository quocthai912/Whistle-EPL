-- Widen only the derived projection; preserve frozen signed scoring rules and history.
ALTER TABLE club_season_stats ALTER COLUMN points TYPE BIGINT;
