CREATE TABLE `focus_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`duration_seconds` integer NOT NULL,
	`focus_minutes` integer NOT NULL,
	`xp_earned` integer NOT NULL,
	`details_built` integer DEFAULT 24 NOT NULL,
	`mode` text DEFAULT 'focus' NOT NULL,
	`date_key` text NOT NULL,
	`completed_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `players`(`user_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_focus_sessions_user_date` ON `focus_sessions` (`user_id`,`date_key`);--> statement-breakpoint
CREATE INDEX `idx_focus_sessions_user_completed` ON `focus_sessions` (`user_id`,`completed_at`);--> statement-breakpoint
CREATE TABLE `players` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`display_name` text,
	`xp` integer DEFAULT 0 NOT NULL,
	`level` integer DEFAULT 1 NOT NULL,
	`streak_days` integer DEFAULT 0 NOT NULL,
	`longest_streak` integer DEFAULT 0 NOT NULL,
	`total_sessions` integer DEFAULT 0 NOT NULL,
	`total_minutes` integer DEFAULT 0 NOT NULL,
	`total_details` integer DEFAULT 0 NOT NULL,
	`secrets_found` text DEFAULT '[]' NOT NULL,
	`last_session_date` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_players_email` ON `players` (`email`);