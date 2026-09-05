CREATE TABLE `world_mutations` (
	`user_id` text NOT NULL,
	`mutation_id` text NOT NULL,
	`revision` integer NOT NULL,
	`desired_state_json` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `mutation_id`),
	FOREIGN KEY (`user_id`) REFERENCES `players`(`user_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `guest_progress_imports` ADD `world_state_json` text;--> statement-breakpoint
ALTER TABLE `world_state` ADD `revision` integer DEFAULT 0 NOT NULL;