DROP TRIGGER IF EXISTS `focus_session_progress_v1`;
--> statement-breakpoint
CREATE TRIGGER `focus_session_progress_v1`
AFTER INSERT ON `focus_sessions`
BEGIN
  UPDATE `players` SET
    `xp` = `xp` + NEW.`xp_earned`,
    `level` = CAST(floor(sqrt((`xp` + NEW.`xp_earned`) / 400.0)) AS INTEGER) + 1,
    `streak_days` = COALESCE((
      SELECT COUNT(*)
      FROM (
        SELECT
          `date_key`,
          ROW_NUMBER() OVER (ORDER BY `date_key` DESC) - 1 AS `day_offset`,
          MAX(`date_key`) OVER () AS `latest_date`
        FROM (
          SELECT DISTINCT `date_key`
          FROM `focus_sessions`
          WHERE `user_id` = NEW.`user_id`
        )
      )
      WHERE CAST(julianday(`latest_date`) - julianday(`date_key`) AS INTEGER) = `day_offset`
    ), 0),
    `longest_streak` = COALESCE((
      SELECT MAX(`run_length`)
      FROM (
        SELECT COUNT(*) AS `run_length`
        FROM (
          SELECT
            `date_key`,
            CAST(julianday(`date_key`) AS INTEGER) - ROW_NUMBER() OVER (ORDER BY `date_key`) AS `island_key`
          FROM (
            SELECT DISTINCT `date_key`
            FROM `focus_sessions`
            WHERE `user_id` = NEW.`user_id`
          )
        )
        GROUP BY `island_key`
      )
    ), 0),
    `total_sessions` = `total_sessions` + 1,
    `total_minutes` = `total_minutes` + NEW.`focus_minutes`,
    `total_details` = `total_details` + NEW.`details_built`,
    `last_session_date` = (
      SELECT MAX(`date_key`)
      FROM `focus_sessions`
      WHERE `user_id` = NEW.`user_id`
    ),
    `updated_at` = MAX(`updated_at`, NEW.`completed_at`)
  WHERE `user_id` = NEW.`user_id`;

  INSERT INTO `biome_progress` (`user_id`, `biome`, `sessions`, `minutes`, `details`, `updated_at`)
  VALUES (NEW.`user_id`, NEW.`biome`, 1, NEW.`focus_minutes`, NEW.`details_built`, NEW.`completed_at`)
  ON CONFLICT(`user_id`, `biome`) DO UPDATE SET
    `sessions` = `biome_progress`.`sessions` + 1,
    `minutes` = `biome_progress`.`minutes` + excluded.`minutes`,
    `details` = `biome_progress`.`details` + excluded.`details`,
    `updated_at` = MAX(`biome_progress`.`updated_at`, excluded.`updated_at`);
END;
