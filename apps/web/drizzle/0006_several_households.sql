CREATE TABLE `__new_household_member` (
	`user_id` text NOT NULL,
	`household_id` text NOT NULL,
	`joined_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`opened_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `household_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_household_member`("user_id", "household_id", "joined_at", "opened_at") SELECT "user_id", "household_id", "joined_at", "joined_at" FROM `household_member`;--> statement-breakpoint
DROP TABLE `household_member`;--> statement-breakpoint
ALTER TABLE `__new_household_member` RENAME TO `household_member`;--> statement-breakpoint
CREATE INDEX `household_member_household_id_idx` ON `household_member` (`household_id`);